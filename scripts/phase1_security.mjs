import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { randomBytes } from 'node:crypto';
import vm from 'node:vm';
import { setTimeout as delay } from 'node:timers/promises';

const root = process.cwd();
const workDir = fs.mkdtempSync(path.join(os.tmpdir(), 'quizgo-phase1-'));
const dbPath = path.join(workDir, 'phase1.sqlite');
const port = 31000 + Math.floor(Math.random() * 20000);
const baseUrl = `http://127.0.0.1:${port}`;
const apiBase = 'https://quizgo-qiipppp-cxawbrbqbvhgedhc.eastasia-01.azurewebsites.net';
const testSigningKey = `phase1-test-${randomBytes(32).toString('hex')}`;
const tsxCli = path.join(root, 'node_modules', 'tsx', 'dist', 'cli.mjs');
const child = spawn(process.execPath, [tsxCli, 'server.ts'], {
  cwd: root,
  env: {
    ...process.env,
    PORT: String(port),
    NODE_ENV: 'test',
    QUIZGO_SQLITE_PATH: dbPath,
    QUIZGO_SECRET_KEY: testSigningKey,
    QUIZGO_ENABLE_TEST_DICE: '',
  },
  stdio: ['ignore', 'pipe', 'pipe'],
});

let serverOutput = '';
child.stdout.on('data', (chunk) => { serverOutput += String(chunk); });
child.stderr.on('data', (chunk) => { serverOutput += String(chunk); });

let passed = 0;
let hostSocket = null;
let guestSocket = null;
let outsiderSocket = null;
let unauthenticatedSocket = null;
let invalidTokenSocket = null;
async function check(name, run) {
  await run();
  passed += 1;
  console.log(`PASS ${name}`);
}

function cryptoRandom() {
  return randomBytes(12).toString('hex');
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
  let data;
  try {
    data = await response.json();
  } catch {
    data = null;
  }
  return { response, data };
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

class SocketProbe {
  constructor() {
    this.socket = null;
    this.events = [];
    this.waiters = [];
  }

  connect(token, timeoutMs = 3000) {
    return new Promise((resolve, reject) => {
      const timeout = setTimeout(() => reject(new Error('Socket handshake timed out')), timeoutMs);
      this.socket = new WebSocket(`ws://127.0.0.1:${port}/socket.io/?EIO=4&transport=websocket`);
      this.socket.addEventListener('message', (message) => {
        const packet = String(message.data);
        if (packet.startsWith('0')) {
          this.socket.send(`40${JSON.stringify(token ? { token } : {})}`);
        } else if (packet.startsWith('40')) {
          clearTimeout(timeout);
          resolve();
        } else if (packet.startsWith('44')) {
          clearTimeout(timeout);
          reject(new Error('Socket handshake rejected'));
        } else if (packet.startsWith('42')) {
          const [event, payload] = JSON.parse(packet.slice(2));
          this.events.push({ event, payload });
          const waiterIndex = this.waiters.findIndex((waiter) => waiter.event === event);
          if (waiterIndex !== -1) {
            const [waiter] = this.waiters.splice(waiterIndex, 1);
            clearTimeout(waiter.timeout);
            waiter.resolve(payload);
          }
        } else if (packet === '2') {
          this.socket.send('3');
        }
      });
      this.socket.addEventListener('error', () => {
        clearTimeout(timeout);
        reject(new Error('Socket transport failed'));
      }, { once: true });
      this.socket.addEventListener('close', () => {
        clearTimeout(timeout);
      });
    });
  }

  emit(event, payload) {
    this.socket.send(`42${JSON.stringify([event, payload])}`);
  }

  waitFor(event, timeoutMs = 4000) {
    const existingIndex = this.events.findIndex((item) => item.event === event);
    if (existingIndex !== -1) return Promise.resolve(this.events.splice(existingIndex, 1)[0].payload);
    return new Promise((resolve, reject) => {
      const waiter = {
        event,
        resolve,
        timeout: setTimeout(() => {
          this.waiters = this.waiters.filter((item) => item !== waiter);
          reject(new Error(`Timed out waiting for Socket.IO event: ${event}`));
        }, timeoutMs),
      };
      this.waiters.push(waiter);
    });
  }

  async close() {
    if (!this.socket || this.socket.readyState >= WebSocket.CLOSING) return;
    await new Promise((resolve) => {
      this.socket.addEventListener('close', resolve, { once: true });
      this.socket.close();
    });
  }
}

function evaluateApiResolver(location, winApi, storedApi) {
  const html = fs.readFileSync(path.join(root, 'templates', 'index.html'), 'utf8');
  const start = html.indexOf('const IS_STATIC_GITHUB_PAGES');
  const end = html.indexOf('\n    let API_BASE =', start);
  assert.ok(start >= 0 && end > start, 'Could not extract the actual frontend API resolver');
  const resolverSource = html.slice(start, end);
  return vm.runInNewContext(`${resolverSource}\nresolveInitialApiBase()`, {
    URL,
    URLSearchParams,
    location,
    window: { QUIZGO_API_BASE: winApi },
    localStorage: { getItem: () => storedApi, setItem() { } },
  });
}

try {
  await waitForServer();

  await check('health endpoint is available in isolated local environment', async () => {
    const response = await fetch(`${baseUrl}/health`);
    assert.equal(response.status, 200);
    assert.equal((await response.json()).ok, true);
  });

  const suffix = cryptoRandom().replace(/[^a-z0-9]/gi, '').slice(-10);
  const hostReg = await api('/api/auth/register', 'POST', {
    username: `p1host${suffix}`,
    password: 'LocalTestPass!123',
    nickname: 'Phase1 Host',
  });
  assert.equal(hostReg.response.status, 201);
  const guestReg = await api('/api/auth/register', 'POST', {
    username: `p1guest${suffix}`,
    password: 'LocalTestPass!123',
    nickname: 'Phase1 Guest',
  });
  assert.equal(guestReg.response.status, 201);
  const outsiderReg = await api('/api/auth/register', 'POST', {
    username: `p1other${suffix}`,
    password: 'LocalTestPass!123',
    nickname: 'Phase1 Other',
  });
  assert.equal(outsiderReg.response.status, 201);
  const hostLogin = await api('/api/auth/login', 'POST', {
    username: hostReg.data.user.username,
    password: 'LocalTestPass!123',
  });
  assert.equal(hostLogin.response.status, 200);

  const host = { ...hostLogin.data.user, token: hostLogin.data.token };
  const guest = { ...guestReg.data.user, token: guestReg.data.token };
  const outsider = { ...outsiderReg.data.user, token: outsiderReg.data.token };

  await check('REST rejects anonymous, invalid-token, and spoofed room creation', async () => {
    const anonymous = await api('/api/rooms', 'POST', { selected_city: 0 });
    assert.equal(anonymous.response.status, 401);
    const invalid = await api('/api/rooms', 'POST', { selected_city: 0 }, 'invalid-token');
    assert.equal(invalid.response.status, 401);
    const spoof = await api('/api/rooms', 'POST', {
      player_id: guest.player_id,
      selected_city: 0,
    }, host.token);
    assert.equal(spoof.response.status, 403);
  });

  const created = await api('/api/rooms', 'POST', {
    player_id: host.player_id,
    selected_city: 0,
    selected_character: 0,
  }, host.token);
  assert.equal(created.response.status, 201);
  const roomCode = created.data.room.room_code;
  const joined = await api('/api/rooms/join', 'POST', {
    room_code: roomCode,
    player_id: guest.player_id,
  }, guest.token);
  assert.equal(joined.response.status, 200);

  await check('REST room reads and game reads enforce authentication and membership', async () => {
    const roomAnon = await api(`/api/rooms/${roomCode}`);
    const roomMember = await api(`/api/rooms/${roomCode}`, 'GET', undefined, host.token);
    const roomOutsider = await api(`/api/rooms/${roomCode}`, 'GET', undefined, outsider.token);
    assert.equal(roomAnon.response.status, 401);
    assert.equal(roomMember.response.status, 200);
    assert.equal(roomOutsider.response.status, 403);
  });

  await check('REST rejects body identity spoofing and unauthenticated room actions', async () => {
    const anonymous = await api(`/api/rooms/${roomCode}/ready`, 'POST', {
      player_id: host.player_id,
      is_ready: true,
    });
    const spoof = await api(`/api/rooms/${roomCode}/ready`, 'POST', {
      player_id: guest.player_id,
      is_ready: true,
    }, host.token);
    assert.equal(anonymous.response.status, 401);
    assert.equal(spoof.response.status, 403);
  });

  hostSocket = new SocketProbe();
  guestSocket = new SocketProbe();
  outsiderSocket = new SocketProbe();
  unauthenticatedSocket = new SocketProbe();
  invalidTokenSocket = new SocketProbe();
  await assert.rejects(() => unauthenticatedSocket.connect('', 2500));
  await assert.rejects(() => invalidTokenSocket.connect('not-a-valid-token', 2500));
  await hostSocket.connect(host.token);
  await guestSocket.connect(guest.token);
  await outsiderSocket.connect(outsider.token);

  await check('Socket.IO authenticates handshake and authorizes room membership', async () => {
    hostSocket.emit('join_room_channel', { room_code: roomCode });
    guestSocket.emit('join_room_channel', { room_code: roomCode });
    const [hostRoom, guestRoom] = await Promise.all([
      hostSocket.waitFor('room_state'),
      guestSocket.waitFor('room_state'),
    ]);
    assert.equal(hostRoom.room_code, roomCode);
    assert.equal(guestRoom.room_code, roomCode);
    outsiderSocket.emit('join_room_channel', { room_code: roomCode });
    const rejected = await outsiderSocket.waitFor('room_error');
    assert.match(rejected.error, /不是此房間的成員/);
  });

  await check('Socket.IO rejects a claimed player identity that differs from the token', async () => {
    hostSocket.emit('join_room_channel', {
      room_code: roomCode,
      player_id: guest.player_id,
    });
    const rejected = await hostSocket.waitFor('room_error');
    assert.match(rejected.error, /與登入帳號不符/);
  });

  const guestCharacter = await api(`/api/rooms/${roomCode}/character`, 'POST', {
    player_id: guest.player_id,
    char_id: 1,
  }, guest.token);
  assert.equal(guestCharacter.response.status, 200);
  const hostReady = await api(`/api/rooms/${roomCode}/ready`, 'POST', {
    player_id: host.player_id,
    is_ready: true,
  }, host.token);
  const guestReady = await api(`/api/rooms/${roomCode}/ready`, 'POST', {
    player_id: guest.player_id,
    is_ready: true,
  }, guest.token);
  assert.equal(hostReady.response.status, 200);
  assert.equal(guestReady.response.status, 200);
  const started = await api(`/api/rooms/${roomCode}/start`, 'POST', {
    player_id: host.player_id,
  }, host.token);
  assert.equal(started.response.status, 200);
  const game = started.data.game;
  const actingPlayer = game.players[game.current_turn_idx];
  const actingUser = actingPlayer.player_id === host.player_id ? host : guest;

  await check('REST protects game state and rejects client-controlled dice', async () => {
    const anonymous = await api(`/api/games/${roomCode}`);
    const outsiderRead = await api(`/api/games/${roomCode}`, 'GET', undefined, outsider.token);
    const spoofedRoll = await api(`/api/games/${roomCode}/roll`, 'POST', {
      player_id: actingPlayer.player_id,
    }, actingUser.token === host.token ? guest.token : host.token);
    const fixedRoll = await api(`/api/games/${roomCode}/roll`, 'POST', {
      player_id: actingPlayer.player_id,
      fixed_steps: 1,
    }, actingUser.token);
    assert.equal(anonymous.response.status, 401);
    assert.equal(outsiderRead.response.status, 403);
    assert.equal(spoofedRoll.response.status, 403);
    assert.equal(fixedRoll.response.status, 400);
  });

  await check('legal authenticated game start and server-generated dice still work', async () => {
    const roll = await api(`/api/games/${roomCode}/roll`, 'POST', {
      player_id: actingPlayer.player_id,
    }, actingUser.token);
    assert.equal(roll.response.status, 200);
    assert.ok(roll.data.game.last_dice.dice >= 1 && roll.data.game.last_dice.dice <= 6);
  });

  await check('GitHub Pages API origin ignores query, window, and localStorage overrides', async () => {
    const resolved = evaluateApiResolver({
      hostname: 'tuki0527.github.io',
      protocol: 'https:',
      origin: 'https://tuki0527.github.io',
      search: `?api=${encodeURIComponent('https://attacker.invalid')}`,
    }, 'https://window-override.invalid', 'https://storage-override.invalid');
    assert.equal(resolved, apiBase);
  });

  await check('local development override works while hosted non-Pages ignores overrides', async () => {
    const localResolved = evaluateApiResolver({
      hostname: 'localhost',
      protocol: 'http:',
      origin: 'http://localhost:3000',
      search: `?api=${encodeURIComponent('http://127.0.0.1:3100')}`,
    }, 'https://window-override.invalid', '');
    const hostedResolved = evaluateApiResolver({
      hostname: 'quizgo.example.test',
      protocol: 'https:',
      origin: 'https://quizgo.example.test',
      search: '?api=https%3A%2F%2Fattacker.invalid',
    }, 'https://window-override.invalid', 'https://storage-override.invalid');
    assert.equal(localResolved, 'http://127.0.0.1:3100');
    assert.equal(hostedResolved, 'https://quizgo.example.test');
  });

  console.log(`Phase 1 security checks passed: ${passed}`);
} finally {
  await Promise.all([
    hostSocket?.close(),
    guestSocket?.close(),
    outsiderSocket?.close(),
    unauthenticatedSocket?.close(),
    invalidTokenSocket?.close(),
  ]);
  await delay(200);
  await stopServer();
  let removed = false;
  for (let attempt = 0; attempt < 20 && !removed; attempt += 1) {
    try {
      fs.rmSync(workDir, { recursive: true, force: true });
      removed = true;
    } catch (error) {
      if (error.code !== 'EBUSY' || attempt === 19) throw error;
      await delay(100);
    }
  }
}
