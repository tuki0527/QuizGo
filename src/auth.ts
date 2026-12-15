import crypto from 'crypto';
import bcrypt from 'bcryptjs';
import { getDb, runExclusive } from './db.js';
import { UserRecord } from './store.js';

let cachedSigningKey: string | null = null;

/**
 * 啟動時呼叫一次：準備登入 token 的簽章金鑰。
 * 優先使用環境變數 QUIZGO_SECRET_KEY；沒有設定時從資料庫 app_meta 讀取，
 * 資料庫也沒有就隨機產生一組並存起來（重啟後登入狀態不會失效）。
 */
export async function initAuth(): Promise<void> {
  cachedSigningKey = null;
  const envKey = (process.env.QUIZGO_SECRET_KEY || '').trim();
  if (envKey) return;

  cachedSigningKey = await runExclusive(async () => {
    const db = getDb();
    const existing = await db.get<{ meta_value: string }>(
      'SELECT meta_value FROM app_meta WHERE meta_key = ?',
      ['auth_signing_secret'],
    );
    if (existing && existing.meta_value) {
      return existing.meta_value;
    }
    const generated = crypto.randomBytes(32).toString('hex');
    try {
      await db.run('INSERT INTO app_meta (meta_key, meta_value) VALUES (?, ?)', [
        'auth_signing_secret',
        generated,
      ]);
    } catch {
      // 若同時有其他程序寫入（主鍵重複），改讀取已存在的值
    }
    const row = await db.get<{ meta_value: string }>(
      'SELECT meta_value FROM app_meta WHERE meta_key = ?',
      ['auth_signing_secret'],
    );
    return row?.meta_value || generated;
  });
}

function getSigningKey(): string {
  const envKey = (process.env.QUIZGO_SECRET_KEY || '').trim();
  if (envKey) return envKey;
  if (cachedSigningKey) return cachedSigningKey;
  throw new Error('簽章金鑰尚未初始化，請先呼叫 await initAuth()');
}

export class AuthError extends Error {
  statusCode: number;
  constructor(message: string, statusCode = 400) {
    super(message);
    this.message = message;
    this.statusCode = statusCode;
  }
}

export interface AuthUser {
  user_id: number;
  player_id: string;
  username: string;
  nickname: string;
}

interface TokenPayload {
  user_id: number;
  username: string;
  nickname: string;
  exp: number;
}

function signPayload(payloadB64: string): string {
  return crypto
    .createHmac('sha256', `${getSigningKey()}:quizgo-auth-v1`)
    .update(payloadB64)
    .digest('base64url');
}

export function issueToken(user: AuthUser): string {
  const payload: TokenPayload = {
    user_id: user.user_id,
    username: user.username,
    nickname: user.nickname,
    exp: Math.floor(Date.now() / 1000) + 86400 * 7,
  };
  const payloadB64 = Buffer.from(JSON.stringify(payload), 'utf-8').toString('base64url');
  const sig = signPayload(payloadB64);
  return `${payloadB64}.${sig}`;
}

export function verifyToken(token: string | undefined | null): AuthUser | null {
  if (!token) return null;
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [payloadB64, sig] = parts;
  const expectedSig = signPayload(payloadB64);
  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return null;
  }
  try {
    const data = JSON.parse(Buffer.from(payloadB64, 'base64url').toString('utf-8')) as TokenPayload;
    if (!data.exp || Math.floor(Date.now() / 1000) > data.exp) {
      return null;
    }
    return {
      user_id: data.user_id,
      player_id: `u_${data.user_id}`,
      username: data.username,
      nickname: data.nickname,
    };
  } catch {
    return null;
  }
}

export async function registerUser(
  usernameRaw: string,
  passwordRaw: string,
  nicknameRaw = '',
): Promise<{ user: AuthUser; token: string }> {
  const username = (usernameRaw || '').trim();
  const nickname = ((nicknameRaw || '').trim() || username).slice(0, 24);
  if (username.length < 3 || username.length > 24) {
    throw new AuthError('帳號長度須為 3～24 個字元');
  }
  if (!passwordRaw || passwordRaw.length < 4) {
    throw new AuthError('密碼長度至少須為 4 個字元');
  }

  const pwHash = await bcrypt.hash(passwordRaw, 10);
  const now = Date.now() / 1000;
  const userId = await runExclusive(async () => {
    const db = getDb();
    const existing = await db.get<{ user_id: number }>(
      'SELECT user_id FROM users WHERE username = ?',
      [username],
    );
    if (existing) {
      throw new AuthError('此帳號已被註冊，請改用其他帳號或直接登入', 409);
    }
    return db.insert(
      'INSERT INTO users (username, password_hash, nickname, created_at) VALUES (?, ?, ?, ?)',
      [username, pwHash, nickname, now],
    );
  });

  const userInfo: AuthUser = {
    user_id: userId,
    player_id: `u_${userId}`,
    username,
    nickname,
  };
  return { user: userInfo, token: issueToken(userInfo) };
}

export async function loginUser(
  usernameRaw: string,
  passwordRaw: string,
): Promise<{ user: AuthUser; token: string }> {
  const username = (usernameRaw || '').trim();
  if (!username || !passwordRaw) {
    throw new AuthError('請輸入帳號與密碼');
  }

  const row = await runExclusive(() =>
    getDb().get<UserRecord>('SELECT * FROM users WHERE username = ?', [username]),
  );
  if (!row || !(await bcrypt.compare(passwordRaw, row.password_hash))) {
    throw new AuthError('帳號或密碼錯誤', 401);
  }
  const nickname = row.nickname || row.username;
  const userInfo: AuthUser = {
    user_id: Number(row.user_id),
    player_id: `u_${row.user_id}`,
    username: row.username,
    nickname,
  };
  return { user: userInfo, token: issueToken(userInfo) };
}
