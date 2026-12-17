import http from 'http';
import path from 'path';
import express, { NextFunction, Request, Response } from 'express';
import { Server as SocketIOServer } from 'socket.io';
import { AuthError, AuthUser, initAuth, loginUser, registerUser, verifyToken } from './src/auth.js';
import { closeDb, getDb, getDbDialect, initDb, runExclusive } from './src/db.js';
import { CITY_EVENTS, QUESTION_BANK } from './src/gameData.js';
import { GameEngine, GameError } from './src/gameEngine.js';
import { RoomError, RoomManager } from './src/roomManager.js';

await initDb();
await initAuth();

const DEFAULT_ALLOWED_ORIGINS = ['https://tuki0527.github.io'];

function normalizeOrigin(raw: string | undefined | null): string | null {
  if (!raw) return null;
  try {
    const u = new URL(raw.trim());
    if (u.protocol !== 'http:' && u.protocol !== 'https:') return null;
    return u.origin;
  } catch {
    return null;
  }
}

function getConfiguredAllowedOrigins(): Set<string> {
  const set = new Set<string>(DEFAULT_ALLOWED_ORIGINS);
  const extra = [
    process.env.ALLOWED_ORIGINS || '',
    process.env.PUBLIC_URL || '',
    process.env.RENDER_EXTERNAL_URL || '',
  ].join(',');
  for (const item of extra.split(',')) {
    const norm = normalizeOrigin(item);
    if (norm) set.add(norm);
  }
  return set;
}

function isAllowedOrigin(
  originHeader: string | undefined,
  headers: http.IncomingHttpHeaders,
): boolean {
  const normOrigin = normalizeOrigin(originHeader);
  if (!normOrigin) return false;
  const parsed = new URL(normOrigin);
  if (
    (parsed.protocol === 'http:' || parsed.protocol === 'https:') &&
    (parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1')
  ) {
    return true;
  }
  if (getConfiguredAllowedOrigins().has(normOrigin)) {
    return true;
  }
  const fwdHost = String(headers['x-forwarded-host'] || headers.host || '')
    .split(',')[0]
    .trim()
    .toLowerCase();
  if (fwdHost && parsed.host.toLowerCase() === fwdHost) {
    return true;
  }
  return false;
}

const app = express();
app.set('trust proxy', 1);
const httpServer = http.createServer(app);
const io = new SocketIOServer(httpServer, {
  cors: (req, callback) => {
    const originHeader = typeof req.headers.origin === 'string' ? req.headers.origin : undefined;
    const norm = normalizeOrigin(originHeader);
    if (!originHeader) {
      callback(null, { origin: false });
      return;
    }
    if (norm && isAllowedOrigin(norm, req.headers)) {
      callback(null, {
        origin: norm,
        methods: ['GET', 'POST'],
        allowedHeaders: ['Content-Type', 'Authorization'],
      });
      return;
    }
    callback(null, { origin: false });
  },
  allowRequest: (req, callback) => {
    const originHeader = typeof req.headers.origin === 'string' ? req.headers.origin : undefined;
    if (!originHeader || isAllowedOrigin(originHeader, req.headers)) {
      callback(null, true);
      return;
    }
    callback('來源網域未授權', false);
  },
});

app.use((_req: Request, res: Response, next: NextFunction) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  next();
});

app.use('/api', (req: Request, res: Response, next: NextFunction) => {
  const originHeader = typeof req.headers.origin === 'string' ? req.headers.origin : undefined;
  const norm = normalizeOrigin(originHeader);
  if (originHeader) {
    if (norm && isAllowedOrigin(norm, req.headers)) {
      res.setHeader('Access-Control-Allow-Origin', norm);
      res.setHeader('Vary', 'Origin');
      res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
      res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
      res.setHeader('Access-Control-Max-Age', '86400');
    } else if (req.method === 'OPTIONS') {
      res.status(403).json({ ok: false, error: '來源網域未授權' });
      return;
    }
  }
  if (req.method === 'OPTIONS') {
    res.status(204).end();
    return;
  }
  next();
});

app.use(express.json());

const roomManager = new RoomManager();
const gameEngine = new GameEngine();
const hydratedGames = await gameEngine.hydrate();
if (hydratedGames > 0) {
  console.log(`[db] 已從資料庫載入 ${hydratedGames} 場對局狀態`);
}

const sidMap = new Map<string, { roomCode: string; playerId: string }>();
let bgStarted = false;

function ensureBackgroundLoop(): void {
  if (bgStarted) return;
  bgStarted = true;
  let tickRunning = false;
  setInterval(async () => {
    if (tickRunning) return;
    tickRunning = true;
    try {
      const events = await roomManager.tickTimers();
      for (const ev of events) {
        const code = ev.room_code;
        if (ev.type === 'room_idle_warning') {
          io.to(code).emit('room_idle_warning', ev);
        } else if (ev.type === 'room_closed') {
          io.to(code).emit('room_closed', ev);
        }
      }
      for (const ended of gameEngine.takeNewlyEnded()) openEndWindow(ended.code, ended.playerIds);
      for (const pubGame of [...gameEngine.processBots(), ...gameEngine.processTimeouts()]) {
        io.to(pubGame.room_code).emit('game_state', pubGame);
      }
    } catch (err) {
      console.warn('Timer loop error:', err);
    } finally {
      tickRunning = false;
    }
  }, 2000);
}

function currentUserFromHeader(req: Request): AuthUser | null {
  const auth = req.headers.authorization || '';
  if (auth.startsWith('Bearer ')) {
    return verifyToken(auth.slice(7).trim());
  }
  return null;
}

/** 帳號（u_N）與電腦玩家（bot:N）的識別碼，不接受未帶 Token 的請求自行宣稱 */
function guestPlayerId(raw: unknown): string {
  const pid = String(raw || '').trim();
  if (/^(u_\d+|bot:)/.test(pid)) {
    throw new AuthError('此玩家身分需要登入驗證', 401);
  }
  return pid;
}

function resolveAuthorizedPlayerId(req: Request, rawBodyPlayerId: unknown): string {
  const authHeader = req.headers.authorization || '';
  const bodyPid = String(rawBodyPlayerId || '').trim();
  if (authHeader.startsWith('Bearer ')) {
    const authUser = verifyToken(authHeader.slice(7).trim());
    if (!authUser) {
      throw new AuthError('登入已過期或權杖無效，請重新登入', 401);
    }
    if (bodyPid && bodyPid !== authUser.player_id) {
      throw new AuthError('玩家識別碼與登入帳號不符', 403);
    }
    return authUser.player_id;
  }
  return guestPlayerId(bodyPid);
}

const INDEX_HTML_PATH = path.join(process.cwd(), 'templates', 'index.html');
const serveGameEntry = (_req: Request, res: Response) => {
  ensureBackgroundLoop();
  res.sendFile(INDEX_HTML_PATH);
};

app.get(['/', '/index.html', '/templates/index.html', '/QuizGo', '/QuizGo/'], serveGameEntry);

app.get('/health', (_req: Request, res: Response) => {
  res.json({
    ok: true,
    db: getDbDialect(),
    uptime_sec: Math.round(process.uptime()),
  });
});

app.post('/api/auth/register', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const data = req.body || {};
    const { user, token } = await registerUser(
      data.username || '',
      data.password || '',
      data.nickname || '',
    );
    res.status(201).json({ ok: true, user, token });
  } catch (err) {
    next(err);
  }
});

app.post('/api/auth/login', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const data = req.body || {};
    const { user, token } = await loginUser(data.username || '', data.password || '');
    res.json({ ok: true, user, token });
  } catch (err) {
    next(err);
  }
});

app.get('/api/auth/me', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const user = currentUserFromHeader(req);
    if (!user) {
      res.status(401).json({ ok: false, error: '尚未登入或登入已過期' });
      return;
    }
    const { roomCode, game } = await gameEngine.findActiveGameForPlayer(user.player_id);
    res.json({
      ok: true,
      user,
      active_room_code: roomCode,
      active_game: game,
    });
  } catch (err) {
    next(err);
  }
});

app.get('/api/me/history', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const user = currentUserFromHeader(req);
    if (!user) {
      res.status(401).json({ ok: false, error: '請先登入後再查詢歷史對局' });
      return;
    }
    const isMssql = getDbDialect() === 'mssql';
    const rows = await runExclusive(() =>
      getDb().all(
        `SELECT ${isMssql ? 'TOP 30 ' : ''}gr.result_id, gr.game_id, gr.knowledge_points, gr.territory_points,
                gr.asset_points, gr.total_score, gr.rank_no, gr.title_name, gr.final_status,
                g.city_id, g.current_round, g.started_at, g.ended_at,
                r.room_code,
                (SELECT COUNT(*) FROM game_results gr2 WHERE gr2.game_id = gr.game_id) AS player_count
         FROM game_results gr
         JOIN games g ON g.game_id = gr.game_id
         JOIN game_rooms r ON r.room_id = g.room_id
         WHERE gr.player_id = ?
         ORDER BY COALESCE(g.ended_at, g.started_at) DESC, gr.result_id DESC
         ${isMssql ? '' : 'LIMIT 30'}`,
        [user.player_id],
      ),
    );

    const history = rows.map((row) => {
      const cityId = Number(row.city_id ?? 0);
      const cityName = roomManager.cities[cityId]?.name || '臺北市';
      return {
        result_id: Number(row.result_id),
        game_id: Number(row.game_id),
        room_code: String(row.room_code),
        city_id: cityId,
        city_name: cityName,
        player_count: Number(row.player_count || 2),
        rounds: Number(row.current_round || 8),
        knowledge_points: Number(row.knowledge_points),
        territory_points: Number(row.territory_points),
        asset_points: Number(row.asset_points),
        total_score: Number(row.total_score),
        rank_no: Number(row.rank_no),
        title_name: row.title_name ? String(row.title_name) : '城市旅人',
        final_status: String(row.final_status || 'finished'),
        started_at: Number(row.started_at),
        ended_at: row.ended_at ? Number(row.ended_at) : null,
      };
    });

    res.json({ ok: true, history });
  } catch (err) {
    next(err);
  }
});

app.get('/api/me/stats', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const user = currentUserFromHeader(req);
    if (!user) {
      res.status(401).json({ ok: false, error: '請先登入後再查詢答題統計' });
      return;
    }
    const isMssql = getDbDialect() === 'mssql';
    const pid = user.player_id;
    const { gameAgg, ansAgg, cityRows, diffRows, recentRows } = await runExclusive(async () => {
      const db = getDb();

      const gameAgg = (await db.get(
          `SELECT COUNT(*) AS games_played,
                  SUM(CASE WHEN rank_no = 1 THEN 1 ELSE 0 END) AS wins,
                  MAX(total_score) AS best_score,
                  AVG(CAST(total_score AS FLOAT)) AS avg_score
           FROM game_results
           WHERE player_id = ?`,
        [pid],
      )) as Record<string, unknown>;
      const ansAgg = (await db.get(
          `SELECT COUNT(*) AS total_answers,
                  SUM(CASE WHEN is_correct = 1 THEN 1 ELSE 0 END) AS correct_answers,
                  SUM(CASE WHEN is_duel = 1 THEN 1 ELSE 0 END) AS duel_total,
                  SUM(CASE WHEN is_duel = 1 AND is_correct = 1 THEN 1 ELSE 0 END) AS duel_correct
           FROM answer_records
           WHERE player_id = ?`,
        [pid],
      )) as Record<string, unknown>;
      const cityRows = await db.all(
          `SELECT city_id,
                  COUNT(*) AS total,
                  SUM(CASE WHEN is_correct = 1 THEN 1 ELSE 0 END) AS correct
           FROM answer_records
           WHERE player_id = ?
           GROUP BY city_id
           ORDER BY city_id ASC`,
        [pid],
      );
      const diffRows = await db.all(
          `SELECT difficulty,
                  COUNT(*) AS total,
                  SUM(CASE WHEN is_correct = 1 THEN 1 ELSE 0 END) AS correct
           FROM answer_records
           WHERE player_id = ?
           GROUP BY difficulty`,
        [pid],
      );
      const recentRows = await db.all(
          `SELECT ${isMssql ? 'TOP 15 ' : ''}city_id, tile_name, question_prompt, difficulty, is_correct, is_duel, created_at
           FROM answer_records
           WHERE player_id = ?
           ORDER BY created_at DESC, record_id DESC
           ${isMssql ? '' : 'LIMIT 15'}`,
        [pid],
      );
      return { gameAgg, ansAgg, cityRows, diffRows, recentRows };
    });

    const totalAnswers = Number(ansAgg.total_answers || 0);
    const correctAnswers = Number(ansAgg.correct_answers || 0);
    const duelTotal = Number(ansAgg.duel_total || 0);
    const duelCorrect = Number(ansAgg.duel_correct || 0);

    const byCityMap = new Map<number, { total: number; correct: number }>();
    for (const r of cityRows) {
      byCityMap.set(Number(r.city_id), {
        total: Number(r.total || 0),
        correct: Number(r.correct || 0),
      });
    }

    const by_city = roomManager.cities.map((c) => {
      const stat = byCityMap.get(c.id) || { total: 0, correct: 0 };
      return {
        city_id: c.id,
        city_name: c.name,
        total: stat.total,
        correct: stat.correct,
        accuracy_rate: stat.total > 0 ? Math.round((stat.correct / stat.total) * 1000) / 10 : 0,
      };
    });

    const diffMap = new Map<string, { total: number; correct: number }>();
    for (const r of diffRows) {
      diffMap.set(String(r.difficulty || 'medium'), {
        total: Number(r.total || 0),
        correct: Number(r.correct || 0),
      });
    }

    const by_difficulty = (['easy', 'medium', 'hard'] as const).map((d) => {
      const stat = diffMap.get(d) || { total: 0, correct: 0 };
      return {
        difficulty: d,
        total: stat.total,
        correct: stat.correct,
        accuracy_rate: stat.total > 0 ? Math.round((stat.correct / stat.total) * 1000) / 10 : 0,
      };
    });

    const recent_answers = recentRows.map((r) => {
      const cid = Number(r.city_id ?? 0);
      return {
        city_id: cid,
        city_name: roomManager.cities[cid]?.name || '臺北市',
        tile_name: String(r.tile_name),
        question_prompt: String(r.question_prompt),
        difficulty: String(r.difficulty || 'medium'),
        is_correct: Boolean(r.is_correct),
        is_duel: Boolean(r.is_duel),
        created_at: Number(r.created_at),
      };
    });

    res.json({
      ok: true,
      stats: {
        games_played: Number(gameAgg.games_played || 0),
        wins: Number(gameAgg.wins || 0),
        best_score: Number(gameAgg.best_score || 0),
        avg_score: gameAgg.avg_score ? Math.round(Number(gameAgg.avg_score) * 10) / 10 : 0,
        total_answers: totalAnswers,
        correct_answers: correctAnswers,
        accuracy_rate: totalAnswers > 0 ? Math.round((correctAnswers / totalAnswers) * 1000) / 10 : 0,
        duel_total: duelTotal,
        duel_correct: duelCorrect,
        duel_accuracy_rate: duelTotal > 0 ? Math.round((duelCorrect / duelTotal) * 1000) / 10 : 0,
        by_city,
        by_difficulty,
        recent_answers,
      },
    });
  } catch (err) {
    next(err);
  }
});

app.get('/api/config', (_req: Request, res: Response) => {
  res.json({
    ok: true,
    configurable_rules: roomManager.rules,
    economy: roomManager.gameConfig.economy,
    characters: roomManager.characters,
    cities: roomManager.cities.map((c) => ({
      id: c.id,
      name: c.name,
      theme: c.theme,
      desc: c.desc,
      base_price: c.base_price,
      toll_mul: c.toll_mul,
      tiles: c.tiles,
      events: (CITY_EVENTS[c.id] || []).map((ev) => ({
        id: ev.id,
        title: ev.title,
        type: ev.type,
        tag: ev.tag,
        narratives: ev.narratives,
      })),
    })),
  });
});

app.get('/api/questions/meta', (_req: Request, res: Response) => {
  const difficulties: Record<number, Record<string, string>> = {};
  for (const [cid, list] of Object.entries(QUESTION_BANK)) {
    const map: Record<string, string> = {};
    for (const q of list) {
      map[q.prompt] = q.difficulty;
    }
    difficulties[Number(cid)] = map;
  }
  res.json({ ok: true, difficulties });
});

app.post('/api/questions/explanation', (req: Request, res: Response) => {
  const data = req.body || {};
  const cityId = Number(data.city_id ?? 0);
  const prompt = String(data.prompt || '');
  const list = QUESTION_BANK[cityId] || [];
  const found = list.find((q) => q.prompt === prompt);
  res.json({
    ok: true,
    difficulty: found?.difficulty || 'medium',
    explanation: found?.explanation || '',
  });
});

app.post('/api/rooms', async (req: Request, res: Response, next: NextFunction) => {
  try {
    ensureBackgroundLoop();
    const data = req.body || {};
    const authUser = currentUserFromHeader(req);
    const playerId = authUser ? authUser.player_id : guestPlayerId(data.player_id);
    const playerName = authUser ? authUser.nickname : String(data.player_name || '').trim();
    if (!playerId) {
      res.status(400).json({ ok: false, error: '缺少 player_id' });
      return;
    }
    const selectedCity = Number(data.selected_city ?? 0);
    const selectedCharacter =
      data.selected_character !== undefined && data.selected_character !== null
        ? Number(data.selected_character)
        : null;
    const room = await roomManager.createRoom(playerId, playerName, selectedCity, selectedCharacter);
    res.status(201).json({ ok: true, room });
  } catch (err) {
    next(err);
  }
});

app.post('/api/rooms/join', async (req: Request, res: Response, next: NextFunction) => {
  try {
    ensureBackgroundLoop();
    const data = req.body || {};
    const roomCode = String(data.room_code || '')
      .trim()
      .toUpperCase();
    const authUser = currentUserFromHeader(req);
    const playerId = authUser ? authUser.player_id : guestPlayerId(data.player_id);
    const playerName = authUser ? authUser.nickname : String(data.player_name || '').trim();
    if (!roomCode || !playerId) {
      res.status(400).json({ ok: false, error: '請輸入房號與玩家識別碼' });
      return;
    }
    const room = await roomManager.joinRoom(roomCode, playerId, playerName);
    io.to(room.room_code).emit('room_state', room);
    setTimeout(() => startCountdownIfFull(room.room_code, room.current_player_count, room.max_players), 800);
    res.json({ ok: true, room });
  } catch (err) {
    next(err);
  }
});

app.get('/api/rooms/:roomCode', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const room = await roomManager.getRoomState(String(req.params.roomCode || ''));
    res.json({ ok: true, room });
  } catch (err) {
    next(err);
  }
});

app.post('/api/rooms/:roomCode/character', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const data = req.body || {};
    const playerId = resolveAuthorizedPlayerId(req, data.player_id);
    if (data.char_id === undefined || data.char_id === null) {
      res.status(400).json({ ok: false, error: '缺少角色編號' });
      return;
    }
    const charId = Number(data.char_id);
    const room = await roomManager.selectCharacter(
      String(req.params.roomCode || ''),
      playerId,
      charId,
    );
    io.to(room.room_code).emit('room_state', room);
    res.json({ ok: true, room });
  } catch (err) {
    next(err);
  }
});

app.post('/api/rooms/:roomCode/ready', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const data = req.body || {};
    const playerId = resolveAuthorizedPlayerId(req, data.player_id);
    const isReady = Boolean(data.is_ready ?? true);
    const room = await roomManager.setReady(String(req.params.roomCode || ''), playerId, isReady);
    io.to(room.room_code).emit('room_state', room);
    // 全員準備完成（至少 2 位真人）→ 倒數 10 秒後開局；有人取消準備則中止倒數
    if (room.all_ready) startCountdown(room.room_code, false);
    else if (!isReady) cancelCountdown(room.room_code);
    res.json({ ok: true, room });
  } catch (err) {
    next(err);
  }
});

app.post('/api/games/:roomCode/auto', (req: Request, res: Response, next: NextFunction) => {
  try {
    const playerId = resolveAuthorizedPlayerId(req, req.body?.player_id);
    const game = gameEngine.setAuto(String(req.params.roomCode || ''), playerId, Boolean(req.body?.enabled));
    io.to(game.room_code).emit('game_state', game);
    res.json({ ok: true, game });
  } catch (err) {
    next(err);
  }
});

/** 結算頁 20 秒內沒有按任何按鈕的玩家移出房間；全部沒按則房間解散 */
const endWindows = new Map<string, { responded: Set<string>; rematched: boolean }>();
function openEndWindow(code: string, playerIds: string[]): void {
  const win = { responded: new Set<string>(), rematched: false };
  endWindows.set(code, win);
  setTimeout(async () => {
    if (endWindows.get(code) !== win) return;
    endWindows.delete(code);
    for (const pid of playerIds) {
      if (pid.startsWith('bot:') || win.responded.has(pid)) continue;
      try {
        const { room } = await roomManager.leaveRoom(code, pid);
        if (!room) continue;
        if (room.room_status === 'closed') {
          io.to(code).emit('room_closed', { room_code: code, reason: 'idle', message: '結算逾時，房間已解散' });
        } else {
          io.to(code).emit('room_state', room);
        }
      } catch (err) {
        console.warn('End window cleanup failed:', err);
      }
    }
  }, 22000);
}

const countdowns = new Map<string, { timer: NodeJS.Timeout; full: boolean }>();
function cancelCountdown(code: string): void {
  const cd = countdowns.get(code);
  // 滿 4 人的倒數不因取消準備而中止
  if (!cd || cd.full) return;
  clearTimeout(cd.timer);
  countdowns.delete(code);
  io.to(code).emit('countdown_cancel', {});
}

function startCountdown(code: string, full: boolean): void {
  const running = countdowns.get(code);
  if (running) {
    running.full = running.full || full;
    return;
  }
  const timer = setTimeout(async () => {
    const isFull = countdowns.get(code)?.full;
    countdowns.delete(code);
    try {
      if (isFull) await roomManager.readyAllIfFull(code);
      const state = await roomManager.getRoomState(code);
      if (state.room_status !== 'waiting' || !state.all_ready) {
        io.to(code).emit('countdown_cancel', {});
        return;
      }
      const started = await roomManager.startGame(code, state.host_player_id);
      const game = gameEngine.registerStartedGame(code, started.gameState);
      io.to(code).emit('room_state', started.room);
      io.to(code).emit('game_started', { room: started.room, game });
    } catch (err) {
      console.warn('Countdown start failed:', err);
    }
  }, 10000);
  countdowns.set(code, { timer, full });
  io.to(code).emit('start_countdown', { seconds: 10, full });
}

function startCountdownIfFull(code: string, count: number, max: number): void {
  if (count >= max) startCountdown(code, true);
}

app.post('/api/rooms/:roomCode/fill_bots', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const data = req.body || {};
    const playerId = resolveAuthorizedPlayerId(req, data.player_id);
    const room = await roomManager.setFillBots(String(req.params.roomCode || ''), playerId, Boolean(data.enabled));
    io.to(room.room_code).emit('room_state', room);
    res.json({ ok: true, room });
  } catch (err) {
    next(err);
  }
});

app.post('/api/rooms/:roomCode/city', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const data = req.body || {};
    const playerId = resolveAuthorizedPlayerId(req, data.player_id);
    if (data.city_id === undefined || data.city_id === null) {
      res.status(400).json({ ok: false, error: '缺少城市編號' });
      return;
    }
    const cityId = Number(data.city_id);
    const room = await roomManager.selectCity(String(req.params.roomCode || ''), playerId, cityId);
    io.to(room.room_code).emit('room_state', room);
    res.json({ ok: true, room });
  } catch (err) {
    next(err);
  }
});

app.post('/api/rooms/:roomCode/touch_invite', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const data = req.body || {};
    const playerId = resolveAuthorizedPlayerId(req, data.player_id);
    const room = await roomManager.touchInvite(String(req.params.roomCode || ''), playerId);
    io.to(room.room_code).emit('room_state', room);
    res.json({ ok: true, room });
  } catch (err) {
    next(err);
  }
});

app.post('/api/rooms/:roomCode/leave', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const data = req.body || {};
    const playerId = resolveAuthorizedPlayerId(req, data.player_id);
    endWindows.get(String(req.params.roomCode || '').toUpperCase())?.responded.add(playerId);
    const { room, notice } = await roomManager.leaveRoom(String(req.params.roomCode || ''), playerId);
    if (room) {
      if (room.room_status === 'closed') {
        io.to(room.room_code).emit('room_closed', {
          room_code: room.room_code,
          reason: 'empty',
          message: notice || '房間已關閉',
        });
      } else {
        io.to(room.room_code).emit('room_state', room);
        if (notice) {
          io.to(room.room_code).emit('room_notice', {
            room_code: room.room_code,
            message: notice,
          });
        }
      }
    }
    res.json({ ok: true, room, notice });
  } catch (err) {
    next(err);
  }
});

app.post('/api/rooms/:roomCode/start', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const data = req.body || {};
    const playerId = resolveAuthorizedPlayerId(req, data.player_id);
    const { room, gameState } = await roomManager.startGame(
      String(req.params.roomCode || ''),
      playerId,
    );
    const pubGame = gameEngine.registerStartedGame(room.room_code, gameState);
    io.to(room.room_code).emit('room_state', room);
    io.to(room.room_code).emit('game_started', { room, game: pubGame });
    res.json({ ok: true, room, game: pubGame });
  } catch (err) {
    next(err);
  }
});

app.get('/api/games/:roomCode', (req: Request, res: Response, next: NextFunction) => {
  try {
    const game = gameEngine.getPublicState(String(req.params.roomCode || ''));
    res.json({ ok: true, game });
  } catch (err) {
    next(err);
  }
});

app.post('/api/games/:roomCode/roll', (req: Request, res: Response, next: NextFunction) => {
  try {
    const data = req.body || {};
    const playerId = resolveAuthorizedPlayerId(req, data.player_id);
    const fixedSteps = data.fixed_steps;
    const game = gameEngine.rollDice(String(req.params.roomCode || ''), playerId, fixedSteps);
    io.to(game.room_code).emit('game_state', game);
    res.json({ ok: true, game });
  } catch (err) {
    next(err);
  }
});

app.post('/api/games/:roomCode/skill', (req: Request, res: Response, next: NextFunction) => {
  try {
    const data = req.body || {};
    const playerId = resolveAuthorizedPlayerId(req, data.player_id);
    const game = gameEngine.useSkill(String(req.params.roomCode || ''), playerId);
    io.to(game.room_code).emit('game_state', game);
    res.json({ ok: true, game });
  } catch (err) {
    next(err);
  }
});

app.post('/api/games/:roomCode/toll', (req: Request, res: Response, next: NextFunction) => {
  try {
    const data = req.body || {};
    const playerId = resolveAuthorizedPlayerId(req, data.player_id);
    const game = gameEngine.resolveTollPay(String(req.params.roomCode || ''), playerId);
    io.to(game.room_code).emit('game_state', game);
    res.json({ ok: true, game });
  } catch (err) {
    next(err);
  }
});

app.post('/api/games/:roomCode/displacement', (req: Request, res: Response, next: NextFunction) => {
  try {
    const data = req.body || {};
    const playerId = resolveAuthorizedPlayerId(req, data.player_id);
    const game = gameEngine.resolveDisplacementAccept(String(req.params.roomCode || ''), playerId);
    io.to(game.room_code).emit('game_state', game);
    res.json({ ok: true, game });
  } catch (err) {
    next(err);
  }
});

app.post('/api/games/:roomCode/answer', (req: Request, res: Response, next: NextFunction) => {
  try {
    const data = req.body || {};
    const playerId = resolveAuthorizedPlayerId(req, data.player_id);
    const answerIndex = data.answer_index;
    const game = gameEngine.submitAnswer(String(req.params.roomCode || ''), playerId, answerIndex);
    io.to(game.room_code).emit('game_state', game);
    res.json({ ok: true, game });
  } catch (err) {
    next(err);
  }
});

app.post('/api/games/:roomCode/buy', (req: Request, res: Response, next: NextFunction) => {
  try {
    const data = req.body || {};
    const playerId = resolveAuthorizedPlayerId(req, data.player_id);
    const confirm = Boolean(data.confirm ?? true);
    const game = gameEngine.confirmProperty(String(req.params.roomCode || ''), playerId, confirm);
    io.to(game.room_code).emit('game_state', game);
    res.json({ ok: true, game });
  } catch (err) {
    next(err);
  }
});

app.post('/api/games/:roomCode/event_choice', (req: Request, res: Response, next: NextFunction) => {
  try {
    const data = req.body || {};
    const playerId = resolveAuthorizedPlayerId(req, data.player_id);
    const choiceIndex = Number(data.choice_index ?? 0);
    const game = gameEngine.chooseEvent(String(req.params.roomCode || ''), playerId, choiceIndex);
    io.to(game.room_code).emit('game_state', game);
    res.json({ ok: true, game });
  } catch (err) {
    next(err);
  }
});

app.post('/api/games/:roomCode/duel_answer', (req: Request, res: Response, next: NextFunction) => {
  try {
    const data = req.body || {};
    const playerId = resolveAuthorizedPlayerId(req, data.player_id);
    const answerIndex = data.answer_index;
    const game = gameEngine.submitDuelAnswer(
      String(req.params.roomCode || ''),
      playerId,
      answerIndex,
    );
    io.to(game.room_code).emit('game_state', game);
    res.json({ ok: true, game });
  } catch (err) {
    next(err);
  }
});

app.post('/api/games/:roomCode/merchant', (req: Request, res: Response, next: NextFunction) => {
  try {
    const data = req.body || {};
    const playerId = resolveAuthorizedPlayerId(req, data.player_id);
    const confirm = Boolean(data.confirm ?? false);
    const game = gameEngine.resolveMerchant(String(req.params.roomCode || ''), playerId, confirm);
    io.to(game.room_code).emit('game_state', game);
    res.json({ ok: true, game });
  } catch (err) {
    next(err);
  }
});

app.post('/api/games/:roomCode/card', (req: Request, res: Response, next: NextFunction) => {
  try {
    const data = req.body || {};
    const playerId = resolveAuthorizedPlayerId(req, data.player_id);
    const targetPlayerId = String(data.target_player_id || '').trim() || null;
    const game = gameEngine.useCard(String(req.params.roomCode || ''), playerId, targetPlayerId);
    io.to(game.room_code).emit('game_state', game);
    res.json({ ok: true, game });
  } catch (err) {
    next(err);
  }
});

app.post('/api/games/:roomCode/rematch', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const data = req.body || {};
    const playerId = resolveAuthorizedPlayerId(req, data.player_id);
    const roomCode = String(req.params.roomCode || '');
    const win = endWindows.get(roomCode.toUpperCase());
    win?.responded.add(playerId);
    // 只有第一位按「再來一局」的人需要重置房間，避免蓋掉別人已按的準備
    const result = win?.rematched
      ? { ok: true as const, room_code: roomCode.toUpperCase() }
      : gameEngine.rematch(roomCode, playerId);
    if (win) win.rematched = true;
    const room = await roomManager.getRoomState(roomCode);
    io.to(room.room_code).emit('room_state', room);
    io.to(room.room_code).emit('game_rematch', { room });
    res.json({ ...result, room });
  } catch (err) {
    next(err);
  }
});

app.use('/api', (_req: Request, res: Response) => {
  res.status(404).json({ ok: false, error: '找不到指定的 API 端點' });
});

app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
  if (err instanceof RoomError || err instanceof AuthError) {
    res.status(err.statusCode).json({ ok: false, error: err.message });
    return;
  }
  if (err instanceof GameError) {
    res.status(err.status).json({ ok: false, error: err.message });
    return;
  }
  console.error('Unhandled error:', err);
  res.status(500).json({ ok: false, error: '伺服器內部錯誤' });
});

io.on('connection', (socket) => {
  ensureBackgroundLoop();

  socket.on('join_room_channel', async (data: { room_code?: string; player_id?: string } = {}) => {
    const roomCode = String(data.room_code || '')
      .trim()
      .toUpperCase();
    const playerId = String(data.player_id || '').trim();
    if (!roomCode || !playerId) return;

    socket.join(roomCode);
    sidMap.set(socket.id, { roomCode, playerId });
    try {
      const updated = await roomManager.markPlayerOnline(roomCode, playerId);
      const room = updated || (await roomManager.getRoomState(roomCode));
      socket.emit('room_state', room);
      socket.to(roomCode).emit('room_state', room);
      if (room.room_status === 'playing') {
        try {
          const game = gameEngine.getPublicState(roomCode);
          socket.emit('game_state', game);
        } catch {
          // ignore if no game yet
        }
      }
    } catch (err) {
      if (err instanceof RoomError) {
        socket.emit('room_error', { error: err.message });
      } else {
        console.error('join_room_channel error:', err);
      }
    }
  });

  socket.on('leave_room_channel', (data: { room_code?: string } = {}) => {
    const roomCode = String(data.room_code || '')
      .trim()
      .toUpperCase();
    if (roomCode) {
      socket.leave(roomCode);
    }
    sidMap.delete(socket.id);
  });

  socket.on('disconnect', async () => {
    const info = sidMap.get(socket.id);
    sidMap.delete(socket.id);
    if (!info) return;
    setTimeout(() => {
      const back = [...sidMap.values()].some((v) => v.roomCode === info.roomCode && v.playerId === info.playerId);
      if (back) return;
      try {
        io.to(info.roomCode).emit('game_state', gameEngine.setAuto(info.roomCode, info.playerId, true));
      } catch (_) {
        // 房間尚未開局，不需代打
      }
    }, 10000);
    try {
      const { room, notice } = await roomManager.handleDisconnect(info.roomCode, info.playerId);
      if (room) {
        io.to(room.room_code).emit('room_state', room);
        if (notice) {
          io.to(room.room_code).emit('room_notice', {
            room_code: room.room_code,
            message: notice,
          });
        }
      }
    } catch (err) {
      console.error('disconnect handler error:', err);
    }
  });
});

const port = Number(process.env.PORT || 3000);
httpServer.listen(port, '0.0.0.0', () => {
  ensureBackgroundLoop();
  console.log(`QuizGo server listening on http://0.0.0.0:${port}`);
});

// 收到關閉訊號（例如 App Service 重新啟動）時，先把背景寫入寫完再結束
let shuttingDown = false;
async function gracefulShutdown(signal: string): Promise<void> {
  if (shuttingDown) return;
  shuttingDown = true;
  console.log(`收到 ${signal}，正在儲存資料並關閉伺服器…`);
  const forceExit = setTimeout(() => process.exit(1), 10000);
  forceExit.unref();
  try {
    io.close();
    await closeDb();
  } catch (err) {
    console.error('關閉時發生錯誤：', err);
  }
  process.exit(0);
}
process.on('SIGTERM', () => void gracefulShutdown('SIGTERM'));
process.on('SIGINT', () => void gracefulShutdown('SIGINT'));
