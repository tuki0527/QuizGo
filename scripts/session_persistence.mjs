import assert from 'node:assert/strict';
import { createHmac, randomBytes } from 'node:crypto';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import vm from 'node:vm';
import { setTimeout as delay } from 'node:timers/promises';

const root = process.cwd();
const workDir = fs.mkdtempSync(path.join(os.tmpdir(), 'quizgo-session-'));
const dbPath = path.join(workDir, 'session.sqlite');
const port = 31000 + Math.floor(Math.random() * 20000);
const baseUrl = `http://127.0.0.1:${port}`;
const signingKey = `session-test-${randomBytes(32).toString('hex')}`;
const tsxCli = path.join(root, 'node_modules', 'tsx', 'dist', 'cli.mjs');
const child = spawn(process.execPath, [tsxCli, 'server.ts'], {
  cwd: root,
  env: {
    ...process.env,
    PORT: String(port),
    NODE_ENV: 'test',
    QUIZGO_SQLITE_PATH: dbPath,
    QUIZGO_SECRET_KEY: signingKey,
    QUIZGO_ENABLE_TEST_DICE: '',
    AZURE_SQL_CONNECTION_STRING: '',
  },
  stdio: ['ignore', 'pipe', 'pipe'],
});

let serverOutput = '';
child.stdout.on('data', (chunk) => { serverOutput += String(chunk); });
child.stderr.on('data', (chunk) => { serverOutput += String(chunk); });

const expectedChecks = 11;
let passed = 0;
async function check(name, run) {
  await run();
  passed += 1;
  console.log(`PASS ${name}`);
}

async function waitForServer() {
  const deadline = Date.now() + 15000;
  while (Date.now() < deadline) {
    if (child.exitCode !== null) throw new Error(`Test server exited early: ${serverOutput}`);
    try {
      const response = await fetch(`${baseUrl}/health`);
      if (response.ok) return;
    } catch { }
    await delay(100);
  }
  throw new Error(`Test server did not become ready: ${serverOutput}`);
}

async function stopServer() {
  if (child.exitCode !== null) return;
  const exited = new Promise((resolve) => child.once('exit', resolve));
  child.kill('SIGTERM');
  const stopped = await Promise.race([exited.then(() => true), delay(5000).then(() => false)]);
  if (!stopped && child.exitCode === null) {
    child.kill('SIGKILL');
    await exited;
  }
}

async function api(url, method = 'GET', body, token) {
  const headers = {};
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  if (token) headers.Authorization = `Bearer ${token}`;
  const response = await fetch(`${baseUrl}${url}`, {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  let data = null;
  try { data = await response.json(); } catch { }
  return { response, data };
}

function signedToken(payload) {
  const payloadB64 = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const signature = createHmac('sha256', `${signingKey}:quizgo-auth-v1`)
    .update(payloadB64)
    .digest('base64url');
  return `${payloadB64}.${signature}`;
}

function extractBlock(source, startMarker, endMarker) {
  const start = source.indexOf(startMarker);
  const end = source.indexOf(endMarker, start);
  assert.ok(start >= 0 && end > start, `Could not extract frontend source between ${startMarker} and ${endMarker}`);
  return source.slice(start, end);
}

function createFrontendContext(storedToken, fetchImpl, storageOptions = {}) {
  const storage = new Map();
  if (storedToken) storage.set('quizgo_auth_token', storedToken);
  const localStorage = {
    getItem(key) {
      if (storageOptions.failRead) throw new Error('storage read blocked');
      return storage.get(key) || null;
    },
    setItem(key, value) {
      if (storageOptions.failWrite) throw new Error('storage write blocked');
      storage.set(key, value);
    },
    removeItem(key) {
      if (storageOptions.failRemove) throw new Error('storage removal blocked');
      storage.delete(key);
    },
  };
  const context = {
    localStorage,
    fetch: fetchImpl,
    AbortController,
    setTimeout,
    clearTimeout,
    hasLiveBackend: () => true,
    apiUrl: (url) => url,
    flowStage: 'intro',
    started: false,
    mpSocket: null,
    myPlayerId: 'guest-player',
    myName: 'Guest',
    roomCode: '',
    isOnline: false,
    renderCount: 0,
    renderIntroAuth() { context.renderCount += 1; },
    getMyPlayerId: () => 'guest-player',
    ensureSocket() {},
    joinSocketChannel() {},
    enterMultiplayerMatch() {},
    addLog() {},
  };
  vm.createContext(context);
  return { context, storage };
}

const html = fs.readFileSync(path.join(root, 'templates', 'index.html'), 'utf8');
const storageSource = extractBlock(
  html,
  '    const AUTH_TOKEN_STORAGE_KEY',
  '    function getMyPlayerId()',
);
const authSource = extractBlock(
  html,
  '    function setAuthSession(user, token)',
  '    async function openRecordsModal(',
);

try {
  await waitForServer();

  await check('isolated SQLite health, registration, and login', async () => {
    const suffix = randomBytes(8).toString('hex');
    const registered = await api('/api/auth/register', 'POST', {
      username: `session${suffix}`,
      password: `Test-${suffix}!`,
      nickname: 'Session Test',
    });
    assert.equal(registered.response.status, 201);
    const login = await api('/api/auth/login', 'POST', {
      username: registered.data.user.username,
      password: `Test-${suffix}!`,
    });
    assert.equal(login.response.status, 200);
    assert.ok(login.data.token);
    globalThis.sessionTestUser = login.data.user;
    globalThis.sessionTestToken = login.data.token;
  });

  await check('valid persisted bearer token is verified by /api/auth/me', async () => {
    const { response, data } = await api('/api/auth/me', 'GET', undefined, globalThis.sessionTestToken);
    assert.equal(response.status, 200);
    assert.equal(data.user.user_id, globalThis.sessionTestUser.user_id);
    assert.equal(data.user.nickname, 'Session Test');
  });

  await check('expired signed token is rejected by /api/auth/me', async () => {
    const expiredToken = signedToken({
      user_id: globalThis.sessionTestUser.user_id,
      username: globalThis.sessionTestUser.username,
      nickname: globalThis.sessionTestUser.nickname,
      exp: Math.floor(Date.now() / 1000) - 60,
    });
    const { response } = await api('/api/auth/me', 'GET', undefined, expiredToken);
    assert.equal(response.status, 401);
  });

  await check('tampered token is rejected by /api/auth/me', async () => {
    const token = globalThis.sessionTestToken;
    const tampered = `${token.slice(0, -1)}${token.endsWith('a') ? 'b' : 'a'}`;
    const { response } = await api('/api/auth/me', 'GET', undefined, tampered);
    assert.equal(response.status, 401);
  });

  await check('frontend reload reads token but does not trust a cached user', async () => {
    const { context } = createFrontendContext(globalThis.sessionTestToken, async () => {
      throw new Error('fetch should not run during script initialization');
    });
    vm.runInContext(storageSource, context);
    assert.equal(vm.runInContext('authToken', context), globalThis.sessionTestToken);
    assert.equal(vm.runInContext('authUser', context), null);
    assert.equal(vm.runInContext('authSessionStatus', context), 'checking');
  });

  await check('valid /api/auth/me response restores only the server user', async () => {
    const { context } = createFrontendContext(globalThis.sessionTestToken, async (url, options) => {
      assert.equal(url, '/api/auth/me');
      assert.equal(options.headers.Authorization, `Bearer ${globalThis.sessionTestToken}`);
      return {
        ok: true,
        status: 200,
        text: async () => JSON.stringify({ ok: true, user: globalThis.sessionTestUser }),
      };
    });
    vm.runInContext(storageSource, context);
    vm.runInContext(authSource, context);
    await vm.runInContext('restoreAuthSession()', context);
    assert.equal(vm.runInContext('authSessionStatus', context), 'authenticated');
    assert.equal(vm.runInContext('authUser.nickname', context), 'Session Test');
    assert.equal(context.localStorage.getItem('quizgo_auth_token'), globalThis.sessionTestToken);
  });

  await check('401 clears an expired persisted token and prompts for login', async () => {
    const { context } = createFrontendContext(globalThis.sessionTestToken, async () => ({
      ok: false,
      status: 401,
      text: async () => JSON.stringify({ ok: false }),
    }));
    vm.runInContext(storageSource, context);
    vm.runInContext(authSource, context);
    await vm.runInContext('restoreAuthSession()', context);
    assert.equal(vm.runInContext('authToken', context), '');
    assert.equal(vm.runInContext('authSessionStatus', context), 'expired');
    assert.match(vm.runInContext('authSessionMessage', context), /重新登入/);
    assert.equal(context.localStorage.getItem('quizgo_auth_token'), null);
  });

  await check('401 clears a tampered persisted token and prompts for login', async () => {
    const { context } = createFrontendContext('tampered-token', async () => ({
      ok: false,
      status: 401,
      text: async () => JSON.stringify({ ok: false }),
    }));
    vm.runInContext(storageSource, context);
    vm.runInContext(authSource, context);
    await vm.runInContext('restoreAuthSession()', context);
    assert.equal(vm.runInContext('authSessionStatus', context), 'expired');
    assert.equal(context.localStorage.getItem('quizgo_auth_token'), null);
  });

  await check('network and server errors preserve token and allow retry', async () => {
    let responseMode = 'network';
    const { context } = createFrontendContext(globalThis.sessionTestToken, async () => {
      if (responseMode === 'network') throw new TypeError('network unavailable');
      if (responseMode === 'server') {
        return { ok: false, status: 503, text: async () => 'temporarily unavailable' };
      }
      return {
        ok: true,
        status: 200,
        text: async () => JSON.stringify({ ok: true, user: globalThis.sessionTestUser }),
      };
    });
    vm.runInContext(storageSource, context);
    vm.runInContext(authSource, context);
    await vm.runInContext('restoreAuthSession()', context);
    assert.equal(vm.runInContext('authSessionStatus', context), 'unavailable');
    assert.equal(vm.runInContext('authToken', context), globalThis.sessionTestToken);
    assert.equal(context.localStorage.getItem('quizgo_auth_token'), globalThis.sessionTestToken);
    responseMode = 'server';
    await vm.runInContext('restoreAuthSession()', context);
    assert.equal(vm.runInContext('authSessionStatus', context), 'unavailable');
    assert.equal(vm.runInContext('authToken', context), globalThis.sessionTestToken);
    assert.equal(context.localStorage.getItem('quizgo_auth_token'), globalThis.sessionTestToken);
    responseMode = 'success';
    await vm.runInContext('restoreAuthSession()', context);
    assert.equal(vm.runInContext('authSessionStatus', context), 'authenticated');
  });

  await check('logout clears persisted credentials and reload stays anonymous', async () => {
    const { context, storage } = createFrontendContext(globalThis.sessionTestToken, async () => {
      throw new Error('not used');
    });
    vm.runInContext(storageSource, context);
    vm.runInContext(authSource, context);
    vm.runInContext('setAuthSession({ user_id: 1, player_id: "u_1", nickname: "Session Test" }, authToken)', context);
    assert.equal(vm.runInContext('logoutAuthSession()', context), true);
    assert.equal(vm.runInContext('authSessionStatus', context), 'anonymous');
    assert.equal(storage.get('quizgo_auth_token'), undefined);
    const reloaded = createFrontendContext(storage.get('quizgo_auth_token'), async () => {
      throw new Error('fetch should not run without a token');
    });
    vm.runInContext(storageSource, reloaded.context);
    assert.equal(vm.runInContext('authToken', reloaded.context), '');
    assert.equal(vm.runInContext('authSessionStatus', reloaded.context), 'anonymous');
  });

  await check('storage failures are surfaced and do not claim logout succeeded', async () => {
    const unreadable = createFrontendContext('', async () => {
      throw new Error('not used');
    }, { failRead: true });
    vm.runInContext(storageSource, unreadable.context);
    assert.equal(vm.runInContext('authToken', unreadable.context), '');
    assert.equal(vm.runInContext('authStorageWarning.length > 0', unreadable.context), true);

    const { context } = createFrontendContext(globalThis.sessionTestToken, async () => {
      throw new Error('not used');
    }, { failRemove: true, failWrite: true });
    vm.runInContext(storageSource, context);
    vm.runInContext(authSource, context);
    assert.equal(vm.runInContext('authStorageWarning.length > 0', context), false);
    assert.equal(vm.runInContext('persistAuthToken("new-token")', context), false);
    vm.runInContext('setAuthSession({ user_id: 1, player_id: "u_1", nickname: "Session Test" }, authToken)', context);
    assert.equal(vm.runInContext('logoutAuthSession()', context), false);
    assert.equal(vm.runInContext('authSessionStatus', context), 'authenticated');
    assert.match(vm.runInContext('authSessionMessage', context), /尚未登出/);
  });

  assert.equal(passed, expectedChecks);
  console.log(`Session persistence checks passed: ${passed}/${expectedChecks}`);
} catch (error) {
  console.error(error);
  console.error(serverOutput);
  process.exitCode = 1;
} finally {
  await stopServer();
  await delay(200);
  let removed = false;
  for (let attempt = 0; attempt < 20 && !removed; attempt += 1) {
    try {
      fs.rmSync(workDir, { recursive: true, force: true });
      removed = true;
    } catch (error) {
      if (error.code !== 'EBUSY' || attempt === 19) {
        console.error(`Could not clean isolated test directory: ${error.message}`);
        process.exitCode = 1;
        break;
      }
      await delay(100);
    }
  }
  delete globalThis.sessionTestUser;
  delete globalThis.sessionTestToken;
}
