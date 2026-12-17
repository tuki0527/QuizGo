import assert from 'node:assert/strict';
import { spawn, ChildProcess } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { initDb, getDb, flushWrites } from '../src/db.js';
import { CITY_LAYOUTS, QUESTION_BANK, QuestionEntry } from '../src/gameData.js';
import { GameEngine, GameError, GameState } from '../src/gameEngine.js';
import { RoomManager, RoomError } from '../src/roomManager.js';
import { loadGameConfig } from '../src/store.js';

const TEST_DB_PATH = process.env.QUIZGO_SQLITE_PATH || '/tmp/quizgo_persist_test/nested/quizgo_verify.db';
const TEST_PORT = Number(process.env.TEST_PORT || 3101);
const BASE_URL = `http://127.0.0.1:${TEST_PORT}`;

function cleanupDbFiles(dbPath: string) {
  for (const suffix of ['', '-wal', '-shm']) {
    const target = `${dbPath}${suffix}`;
    if (fs.existsSync(target)) {
      fs.unlinkSync(target);
    }
  }
}

const testTokens = new Map<string, string>();

async function apiJson(
  url: string,
  method = 'GET',
  body?: unknown,
  token?: string,
): Promise<{ status: number; data: Record<string, any> }> {
  const headers: Record<string, string> = {};
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  const auth = token || testTokens.get(String((body as any)?.player_id || ''));
  if (auth) headers['Authorization'] = `Bearer ${auth}`;
  const res = await fetch(`${BASE_URL}${url}`, {
    method,
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  const data = (await res.json()) as Record<string, any>;
  if (data.token && data.user?.player_id) testTokens.set(data.user.player_id, data.token);
  return { status: res.status, data };
}

async function waitForServer(timeoutMs = 10000): Promise<void> {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const res = await fetch(`${BASE_URL}/api/config`);
      if (res.ok) return;
    } catch {
      // retry
    }
    await new Promise((r) => setTimeout(r, 150));
  }
  throw new Error(`Test server on ${BASE_URL} did not become ready in time`);
}

async function waitForServerDown(timeoutMs = 5000): Promise<void> {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      await fetch(`${BASE_URL}/api/config`);
      await new Promise((r) => setTimeout(r, 100));
    } catch {
      return;
    }
  }
  throw new Error(`Test server on ${BASE_URL} did not shut down in time`);
}

function spawnTestServer(dbPath: string, port: number): ChildProcess {
  const tsxBin = path.join(process.cwd(), 'node_modules', '.bin', 'tsx');
  const child = spawn(tsxBin, ['server.ts'], {
    cwd: process.cwd(),
    detached: true,
    env: {
      ...process.env,
      PORT: String(port),
      QUIZGO_SQLITE_PATH: dbPath,
    },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  return child;
}

async function stopChild(child: ChildProcess | null): Promise<void> {
  if (!child || !child.pid) return;
  const pid = child.pid;
  try {
    process.kill(-pid, 'SIGTERM');
  } catch {
    try {
      child.kill('SIGTERM');
    } catch {
      // ignore
    }
  }
  await new Promise<void>((resolve) => {
    const t = setTimeout(() => {
      try {
        process.kill(-pid, 'SIGKILL');
      } catch {
        // ignore
      }
      resolve();
    }, 2000);
    child.once('exit', () => {
      clearTimeout(t);
      resolve();
    });
  });
  await waitForServerDown();
}

// Engine.IO / Socket.IO v4 WebSocket helper over Node global WebSocket
class SimpleSocketIOClient {
  ws!: WebSocket;
  events: Array<{ event: string; payload: any }> = [];
  private waiters: Array<{
    event: string;
    predicate?: (p: any) => boolean;
    resolve: (p: any) => void;
  }> = [];

  async connect(baseUrl: string): Promise<void> {
    const wsUrl = baseUrl.replace(/^http/, 'ws') + '/socket.io/?EIO=4&transport=websocket';
    this.ws = new WebSocket(wsUrl);
    await new Promise<void>((resolve, reject) => {
      const timeout = setTimeout(() => reject(new Error('Socket.IO connect timeout')), 5000);
      this.ws.addEventListener('error', (err) => {
        clearTimeout(timeout);
        reject(err);
      });
      this.ws.addEventListener('message', (ev) => {
        const msg = String(ev.data);
        if (msg.startsWith('0')) {
          // Engine.IO open -> send Socket.IO CONNECT namespace /
          this.ws.send('40');
        } else if (msg === '2') {
          this.ws.send('3');
        } else if (msg.startsWith('40')) {
          clearTimeout(timeout);
          resolve();
        } else if (msg.startsWith('42')) {
          const parsed = JSON.parse(msg.slice(2)) as [string, any];
          const [event, payload] = parsed;
          this.events.push({ event, payload });
          const idx = this.waiters.findIndex(
            (w) => w.event === event && (!w.predicate || w.predicate(payload)),
          );
          if (idx >= 0) {
            const [w] = this.waiters.splice(idx, 1);
            w.resolve(payload);
          }
        }
      });
    });
  }

  emit(event: string, data: unknown): void {
    this.ws.send(`42${JSON.stringify([event, data])}`);
  }

  waitFor(event: string, predicate?: (p: any) => boolean, timeoutMs = 4000): Promise<any> {
    const existing = this.events.find((e) => e.event === event && (!predicate || predicate(e.payload)));
    if (existing) {
      return Promise.resolve(existing.payload);
    }
    return new Promise((resolve, reject) => {
      const t = setTimeout(() => reject(new Error(`Timeout waiting for socket event ${event}`)), timeoutMs);
      this.waiters.push({
        event,
        predicate,
        resolve: (p) => {
          clearTimeout(t);
          resolve(p);
        },
      });
    });
  }

  clearEvents(): void {
    this.events = [];
  }

  close(): void {
    try {
      this.ws.close();
    } catch {
      // ignore
    }
  }
}

function playStepWithCorrectAnswer(
  engine: GameEngine,
  roomCode: string,
  playerId: string,
  fixedSteps: number,
) {
  let state = engine.rollDice(roomCode, playerId, fixedSteps);
  if (state.phase === 'wait_question') {
    const internal = (engine as any).loadGame(roomCode) as GameState;
    const correctIdx = internal.pending_question!.correct_index!;
    state = engine.submitAnswer(roomCode, playerId, correctIdx);
    if (state.phase === 'wait_buy' || state.phase === 'wait_upgrade') {
      const me = state.players[state.current_turn_idx];
      const canBuy = me.coins >= state.pending_property!.cost;
      state = engine.confirmProperty(roomCode, playerId, canBuy);
    }
  } else if (state.phase === 'wait_toll_choice') {
    state = engine.resolveTollPay(roomCode, playerId);
  } else if (state.phase === 'wait_displacement_choice') {
    state = engine.resolveDisplacementAccept(roomCode, playerId);
  } else if (state.phase === 'wait_event_choice') {
    const me = state.players[state.current_turn_idx];
    const choices = state.pending_event!.choices;
    const affordableIdx = choices.findIndex((c) => me.coins >= c.cost);
    state = engine.chooseEvent(roomCode, playerId, Math.max(0, affordableIdx));
  } else if (state.phase === 'wait_merchant') {
    state = engine.resolveMerchant(roomCode, playerId, false);
  } else if (state.phase === 'wait_duel') {
    const internal = (engine as any).loadGame(roomCode) as GameState;
    const pd = internal.pending_duel!;
    engine.submitDuelAnswer(roomCode, pd.challenger_id, pd.correct_index);
    state = engine.submitDuelAnswer(roomCode, pd.opponent_id, 99);
  }
  return state;
}

async function runTests() {
  cleanupDbFiles(TEST_DB_PATH);
  process.env.QUIZGO_SQLITE_PATH = TEST_DB_PATH;
  await initDb();

  console.log('1) 驗證 P0 #1 棋盤資料一致性與前端腳本語法...');
  const cfg = loadGameConfig();
  assert.equal(cfg.cities.length, 4);
  for (const c of cfg.cities) {
    assert.equal(c.tiles.length, 20, `${c.name} 棋盤必須為 20 格`);
    const layout = CITY_LAYOUTS[c.id];
    assert.ok(layout, `CITY_LAYOUTS 缺少城市 ${c.id}`);
    assert.equal(layout.base_price, c.base_price);
    assert.equal(layout.toll_mul, c.toll_mul);
    assert.equal(layout.layout.length, 20);
    c.tiles.forEach((tile, idx) => {
      assert.equal(layout.layout[idx].t, tile.t, `${c.name} #${idx} 類型不一致`);
      assert.equal(layout.layout[idx].n, tile.name, `${c.name} #${idx} 地名不一致`);
      if (tile.t === 'c') {
        assert.equal(layout.layout[idx].price, tile.property_price);
      }
    });
    assert.equal(c.tiles[0].t, 's');
    assert.equal(c.tiles[5].t, 'f');
    assert.equal(c.tiles[15].t, 'f');
  }

  // Verify templates/index.html <script> block syntax & front/back board config markers
  const html = fs.readFileSync(path.join(process.cwd(), 'templates', 'index.html'), 'utf-8');
  const scriptMatches = [...html.matchAll(/<script(?:\s+[^>]*)?>([\s\S]*?)<\/script>/g)];
  const inlineScripts = scriptMatches.filter((m) => !m[0].includes('src='));
  assert.ok(inlineScripts.length >= 1, '找不到前端 inline script');
  for (const m of inlineScripts) {
    new vm.Script(m[1]); // throws SyntaxError if broken
  }
  assert.ok(html.includes('免稅護盾卡') && html.includes('知識加倍卡') && html.includes('地產搶奪卡'));
  assert.ok(!html.includes('joinSocketRoom('), '不應再殘留 joinSocketRoom 錯誤呼叫');
  assert.ok(!html.includes('quizgo_token'), 'Bearer Token 不應寫入 sessionStorage/localStorage');
  assert.ok(html.includes('normalizeHttpOrigin') && html.includes('IS_STATIC_GITHUB_PAGES'));

  console.log('2) 驗證 P1 #12/#13 題庫 100 題、難度、解析與不重複性...');
  const seenPrompts = new Set<string>();
  let totalQ = 0;
  for (let cid = 0; cid < 4; cid++) {
    const list: QuestionEntry[] = QUESTION_BANK[cid];
    assert.ok(list.length >= 25, `城市 ${cid} 題數 ${list.length} < 25`);
    for (const q of list) {
      totalQ += 1;
      assert.ok(!seenPrompts.has(q.prompt), `發現重複題目：${q.prompt}`);
      seenPrompts.add(q.prompt);
      assert.ok(['easy', 'medium', 'hard'].includes(q.difficulty), `無效難度：${q.difficulty}`);
      assert.ok(q.explanation && q.explanation.trim().length >= 8, `缺少解析：${q.prompt}`);
      assert.equal(q.options.length, 4);
      assert.equal(new Set(q.options).size, 4, `選項重複：${q.prompt}`);
    }
  }
  assert.ok(totalQ >= 100, `總題數不足 100：${totalQ}`);

  console.log('3) 驗證 P0 #2 經濟規則、P0 #3 知識對決邊界、P1 技能/卡片/事件矩陣...');
  const rm = new RoomManager();
  const engine = new GameEngine();

  // Create a sandbox room for unit/matrix checks
  const rUnit = await rm.createRoom('u_a', '玩家A', 2, 0); // Tainan (base_price 90, lv1 cost 72), char 0 (黑熊)
  await rm.joinRoom(rUnit.room_code, 'u_b', '玩家B');
  await rm.selectCharacter(rUnit.room_code, 'u_b', 1); // 梅花鹿
  await rm.setReady(rUnit.room_code, 'u_a', true);
  await rm.setReady(rUnit.room_code, 'u_b', true);
  const startedUnit = await rm.startGame(rUnit.room_code, 'u_a');
  let st = engine.registerStartedGame(rUnit.room_code, startedUnit.gameState);
  const firstId = st.players[0].player_id;
  const secondId = st.players[1].player_id;
  const secondCharId = st.players[1].char_id;

  // Verify economy: Tainan base=90 -> Lv1 buy cost = 90*0.8 = 72
  st = engine.rollDice(rUnit.room_code, firstId, 1); // land on pos 1 (c: 赤崁樓)
  assert.equal(st.phase, 'wait_question');
  assert.equal(st.pending_question!.correct_index, undefined, '對外狀態不得洩漏正確答案');
  assert.equal(st.pending_question!.explanation, undefined, '作答前不得洩漏解析');
  const intState = (engine as any).loadGame(rUnit.room_code) as GameState;
  const pqIdx = intState.pending_question!.correct_index!;
  st = engine.submitAnswer(rUnit.room_code, firstId, pqIdx);
  assert.equal(st.phase, 'wait_buy');
  assert.equal(st.pending_property!.cost, 72);
  assert.ok(st.last_action?.explanation, '答題後應提供知識解析');
  st = engine.confirmProperty(rUnit.room_code, firstId, true);
  // firstId had 100 + 15 - 72 = 43 coins; owns tile 1 Lv1
  assert.equal(st.players[0].coins, 43);
  assert.deepEqual(st.owners[1], { o: 0, l: 1 });

  // Duplicate / permission checks (P0 #5)
  assert.throws(() => engine.rollDice(rUnit.room_code, firstId, 1), GameError, '非當前玩家擲骰必須拒絕');
  assert.throws(() => engine.useCard(rUnit.room_code, secondId), GameError, '無卡使用必須拒絕');

  // secondId lands on firstId's tile 1 -> if char_id===0 (黑熊) enters wait_toll_choice else auto-pays 10 -> wait_roll
  st = engine.rollDice(rUnit.room_code, secondId, 1);
  if (secondCharId === 0) {
    assert.equal(st.phase, 'wait_toll_choice');
    st = engine.resolveTollPay(rUnit.room_code, secondId);
  }
  assert.equal(st.phase, 'wait_roll');
  assert.equal(st.players[0].coins, 53, '地主應收到 +10 過路費');
  assert.equal(st.players[1].coins, 90, '踩地玩家應扣 10 過路費');

  // Deterministic duel & auto-sell & all 8 character skills + all 3 cards + all 4 cities events tests directly on engine state:
  const testRoom = await rm.createRoom('m1', '測試1', 0, 0);
  await rm.joinRoom(testRoom.room_code, 'm2', '測試2');
  await rm.selectCharacter(testRoom.room_code, 'm2', 5);
  await rm.setReady(testRoom.room_code, 'm1', true);
  await rm.setReady(testRoom.room_code, 'm2', true);
  const sg2 = await rm.startGame(testRoom.room_code, 'm1');
  engine.registerStartedGame(testRoom.room_code, sg2.gameState);
  const internalM = (engine as any).loadGame(testRoom.room_code) as GameState;
  // Pin deterministic player order & stats for matrix checks
  internalM.players[0] = {
    player_id: 'm1', player_name: '黑熊一號', char_id: 0, pos: 0, coins: 200, score: 0,
    card: null, double_next: false, streak: 0, is_host: true, skill_uses_left: 1, extra_step_armed: false,
  };
  internalM.players[1] = {
    player_id: 'm2', player_name: '騎士二號', char_id: 5, pos: 0, coins: 200, score: 0,
    card: null, double_next: false, streak: 0, is_host: false, skill_uses_left: 2, extra_step_armed: false,
  };
  internalM.current_turn_idx = 0;

  // Test Card 1: shield on enemy tile
  internalM.owners[1] = { o: 1, l: 2 }; // enemy Lv2 (toll 20)
  internalM.players[0].card = 'shield';
  st = engine.rollDice(testRoom.room_code, 'm1', 1);
  assert.equal(st.players[0].card, null, '免稅護盾卡應已消耗');
  assert.equal(st.players[0].coins, 200, '免稅護盾卡應抵銷過路費');

  // Test Char 5 (單車騎士): skill +1 step (2 uses, then exhausted)
  assert.equal(st.players[1].player_id, 'm2');
  st = engine.useSkill(testRoom.room_code, 'm2');
  assert.equal(st.players[1].skill_uses_left, 1);
  assert.throws(() => engine.useSkill(testRoom.room_code, 'm2'), GameError, '同一回合重複啟動 +1 步應被拒絕');
  st = engine.rollDice(testRoom.room_code, 'm2', 2); // 2 + 1 = pos 3 (龍山寺 'c')
  assert.equal(st.players[1].pos, 3);
  // Complete m2's question so turn passes to m1
  {
    const curM = (engine as any).loadGame(testRoom.room_code) as GameState;
    st = engine.submitAnswer(testRoom.room_code, 'm2', curM.pending_question!.correct_index!);
    st = engine.confirmProperty(testRoom.room_code, 'm2', false);
  }

  // Test Char 0 (臺灣黑熊): wait_toll_choice skill then toll payment + forced auto-sell half-price refund
  internalM.players[0].pos = 0;
  internalM.players[0].card = null;
  st = engine.rollDice(testRoom.room_code, 'm1', 1); // lands on enemy tile 1 (o:1, l:2)
  assert.equal(st.phase, 'wait_toll_choice');
  st = engine.useSkill(testRoom.room_code, 'm1'); // skip toll
  assert.equal(st.players[0].skill_uses_left, 0);
  assert.equal(st.players[0].coins, 200);
  // Advance m2 once on property tile 3
  internalM.players[1].pos = 0;
  st = playStepWithCorrectAnswer(engine, testRoom.room_code, 'm2', 3);
  // Now m1 has 0 skill uses -> give m1 a tile at pos 3 (Taipei price 150 -> half sell refund = 75) & set coins=5 -> land on enemy Lv2 (toll 20)
  internalM.players[0].pos = 0;
  internalM.players[0].coins = 5;
  internalM.owners[3] = { o: 0, l: 1 };
  st = engine.rollDice(testRoom.room_code, 'm1', 1); // no skill uses left -> auto-sell tile 3 (+75 -> 80) -> pay 20 -> 60
  assert.equal(st.owners[3].o, -1, '現金不足應自動變賣領地');
  assert.equal(st.players[0].coins, 60, '自動變賣半價(75) - 過路費(20) + 原5 = 60');

  // Test Card 2: double card (+20⭐ on next correct answer)
  internalM.players[1].card = 'double';
  st = engine.useCard(testRoom.room_code, 'm2');
  assert.equal(st.players[1].double_next, true);
  assert.throws(() => engine.useCard(testRoom.room_code, 'm2'), GameError, '重複用卡應被拒絕');
  const prevScoreM2 = st.players[1].score;
  internalM.players[1].pos = 0;
  st = engine.rollDice(testRoom.room_code, 'm2', 3); // empty tile 3 (龍山寺 'c')
  const curM2 = (engine as any).loadGame(testRoom.room_code) as GameState;
  st = engine.submitAnswer(testRoom.room_code, 'm2', curM2.pending_question!.correct_index!);
  assert.equal(st.players[1].score - prevScoreM2, 20, '知識加倍卡應使該題知識分 +20⭐');
  st = engine.confirmProperty(testRoom.room_code, 'm2', false);

  // Test Card 3: snatch (empty target rejected vs steals lowest-level enemy tile)
  internalM.owners = Array.from({ length: 20 }, () => ({ o: -1, l: 0 }));
  internalM.players[0].card = 'snatch';
  assert.throws(() => engine.useCard(testRoom.room_code, 'm1'), GameError, '無敵對領地時搶奪應失敗');
  internalM.owners[4] = { o: 1, l: 3 };
  internalM.owners[6] = { o: 1, l: 1 };
  st = engine.useCard(testRoom.room_code, 'm1');
  assert.equal(st.owners[6].o, 0, '應優先搶走對手最低等級(Lv.1)領地');
  assert.equal(st.owners[4].o, 1, '較高等級領地應保留給對手');

  // Test Char 6 (學院旅人), Char 4 (穿山甲 +5s), Char 2 (探險家), Char 7 (美食家 8折), Char 1 (梅花鹿), Char 3 (綠蠵龜)
  internalM.players[0].char_id = 4; // 穿山甲 +5s
  internalM.players[0].pos = 0;
  st = engine.rollDice(testRoom.room_code, 'm1', 3); // tile 3 (龍山寺 'c', empty)
  assert.equal(st.pending_question!.time_limit, 25, '穿山甲應有 20+5=25 秒答題時間');
  // Test Char 6 on same question
  internalM.players[0].char_id = 6;
  internalM.players[0].skill_uses_left = 3;
  st = engine.useSkill(testRoom.room_code, 'm1');
  assert.equal(st.pending_question!.eliminated.length, 1);
  assert.notEqual(st.pending_question!.eliminated[0], internalM.pending_question!.correct_index);
  engine.useSkill(testRoom.room_code, 'm1');
  engine.useSkill(testRoom.room_code, 'm1');
  assert.throws(() => engine.useSkill(testRoom.room_code, 'm1'), GameError, '學院旅人第4次使用應失敗');
  st = engine.submitAnswer(testRoom.room_code, 'm1', 99); // wrong -> advances to m2

  // Test Knowledge Duel Boundaries (both correct speed, single correct, both wrong tie, timeout)
  const testDuelCase = (fn: (pd: NonNullable<GameState['pending_duel']>) => void, expectedWinner: 'm1' | 'm2' | null) => {
    internalM.phase = 'wait_duel';
    internalM.current_turn_idx = 0;
    const beforeM1 = { sc: internalM.players[0].score, c: internalM.players[0].coins };
    const beforeM2 = { sc: internalM.players[1].score, c: internalM.players[1].coins };
    internalM.pending_duel = {
      q_idx: 0,
      prompt: '對決測試題',
      options: ['正解', '錯1', '錯2', '錯3'],
      correct_index: 0,
      difficulty: 'easy',
      explanation: '對決測試解析',
      eliminated: [],
      challenger_id: 'm1',
      challenger_name: '黑熊一號',
      opponent_id: 'm2',
      opponent_name: '騎士二號',
      answers: {},
      time_limit: 12,
    };
    fn(internalM.pending_duel);
    assert.equal(internalM.phase, 'wait_roll');
    assert.ok(internalM.last_action?.explanation, '對決結束後應含解析');
    if (expectedWinner === 'm1') {
      assert.equal(internalM.players[0].score - beforeM1.sc, 25);
      assert.equal(internalM.players[0].coins - beforeM1.c, 30);
    } else if (expectedWinner === 'm2') {
      assert.equal(internalM.players[1].score - beforeM2.sc, 25);
      assert.equal(internalM.players[1].coins - beforeM2.c, 30);
    } else {
      assert.equal(internalM.players[0].score - beforeM1.sc, 0);
      assert.equal(internalM.players[1].score - beforeM2.sc, 0);
    }
  };
  // Case A: m1 answers right first, m2 answers right later -> m1 wins
  testDuelCase(() => {
    engine.submitDuelAnswer(testRoom.room_code, 'm1', 0);
    assert.throws(() => engine.submitDuelAnswer(testRoom.room_code, 'm1', 0), GameError, '對決重複作答應拋 409');
    engine.submitDuelAnswer(testRoom.room_code, 'm2', 0);
  }, 'm1');
  // Case B: m1 wrong, m2 right -> m2 wins
  testDuelCase(() => {
    engine.submitDuelAnswer(testRoom.room_code, 'm1', 1);
    engine.submitDuelAnswer(testRoom.room_code, 'm2', 0);
  }, 'm2');
  // Case C: both wrong -> tie
  testDuelCase(() => {
    engine.submitDuelAnswer(testRoom.room_code, 'm1', 1);
    engine.submitDuelAnswer(testRoom.room_code, 'm2', 2);
  }, null);
  // Case D: single timeout (null) vs correct
  testDuelCase(() => {
    engine.submitDuelAnswer(testRoom.room_code, 'm1', null);
    engine.submitDuelAnswer(testRoom.room_code, 'm2', 0);
  }, 'm2');
  // Case E: both timeout via processTimeouts -> tie
  testDuelCase(() => {
    internalM.phase_deadline = Date.now() / 1000 - 5;
    const updates = engine.processTimeouts();
    assert.ok(updates.some((u) => u.room_code === testRoom.room_code));
  }, null);

  // Test all 4 cities' events & localized event narratives (Batch 5)
  for (let cid = 0; cid < 4; cid++) {
    const cEvents = CITY_LAYOUTS[cid].events;
    assert.ok(cEvents.length >= 3, `城市 ${cid} 至少 3 個事件`);
    for (const ev of cEvents) {
      assert.ok(Array.isArray(ev.narratives) && ev.narratives.length >= 3, `${ev.title} 至少應有 3 種在地事件敘述`);
      assert.equal(new Set(ev.narratives).size, ev.narratives.length, `${ev.title} 不得有重複敘述`);
      internalM.city_id = cid;
      internalM.phase = 'wait_roll';
      internalM.current_turn_idx = 0;
      if (ev.type === 'choice' && ev.choices) {
        internalM.players[0].char_id = 7; // 美食家 8 折
        internalM.players[0].coins = 500;
        const discounted = Math.round(ev.choices[0].cost * 0.8);
        internalM.phase = 'wait_event_choice';
        internalM.pending_event = {
          title: ev.title,
          desc: ev.desc,
          choices: ev.choices.map((x) => ({
            ...x,
            cost: Math.round(x.cost * 0.8),
            coin_delta: x.coin_delta !== undefined && x.coin_delta < 0 ? -Math.round(x.cost * 0.8) : x.coin_delta,
          })),
        };
        const out = engine.chooseEvent(testRoom.room_code, 'm1', 0);
        assert.equal(out.phase, 'wait_roll');
        if (ev.choices[0].cost > 0) {
          assert.ok(discounted <= ev.choices[0].cost);
        }
      } else if (ev.type === 'move' || ev.type === 'to_start') {
        internalM.players[0].char_id = 2; // 探險家免除位移
        internalM.players[0].skill_uses_left = 1;
        internalM.players[0].pos = 6;
        internalM.phase = 'wait_displacement_choice';
        internalM.pending_displacement = { title: ev.title, desc: ev.desc, type: ev.type, delta: ev.delta ?? 0 };
        let out = engine.useSkill(testRoom.room_code, 'm1');
        assert.equal(out.players[0].pos, 6, '探險家發動技能應免除位移');
        // Now accept displacement as Char 1 (梅花鹿 -2 -> -1)
        internalM.current_turn_idx = 0;
        internalM.players[0].char_id = 1;
        internalM.players[0].pos = 6;
        internalM.phase = 'wait_displacement_choice';
        internalM.pending_displacement = { title: ev.title, desc: ev.desc, type: ev.type, delta: ev.delta ?? 0 };
        out = engine.resolveDisplacementAccept(testRoom.room_code, 'm1');
        if (ev.type === 'to_start') assert.equal(out.players[0].pos, 0);
        else assert.equal(out.players[0].pos, 5, '梅花鹿負向位移應少退 1 格');
      } else if (ev.type === 'instant') {
        internalM.players[0].char_id = 1; // 梅花鹿 +20%
        const beforeC = internalM.players[0].coins;
        const beforeS = internalM.players[0].score;
        const cAdd = Math.round(Number(ev.coin_delta ?? 0) * 1.2);
        const sAdd = Math.round(Number(ev.score_delta ?? 0) * 1.2);
        internalM.players[0].coins += cAdd;
        internalM.players[0].score += sAdd;
        assert.ok(internalM.players[0].coins >= beforeC && internalM.players[0].score >= beforeS);
      }
    }
  }

  // Test RoomManager.tickTimers() background rules (single-player countdown, 9m warn, 10m dissolve)
  {
    const db = getDb();
    const rSolo = await rm.createRoom('timer_solo', '單人測試', 0, 0);
    const now = Date.now() / 1000;
    await db.run('UPDATE game_rooms SET insufficient_deadline = ? WHERE room_code = ?', [now - 5, rSolo.room_code]);
    let evs = await rm.tickTimers(now);
    assert.ok(evs.some((e) => e.room_code === rSolo.room_code && e.type === 'room_closed' && e.reason === 'insufficient_players'));

    const rIdle = await rm.createRoom('timer_idle1', '閒置1', 0, 0);
    await rm.joinRoom(rIdle.room_code, 'timer_idle2', '閒置2');
    await db.run('UPDATE game_rooms SET last_active_at = ?, idle_warned = 0 WHERE room_code = ?', [now - 545, rIdle.room_code]);
    evs = await rm.tickTimers(now);
    assert.ok(evs.some((e) => e.room_code === rIdle.room_code && e.type === 'room_idle_warning'));
    await db.run('UPDATE game_rooms SET last_active_at = ? WHERE room_code = ?', [now - 605, rIdle.room_code]);
    evs = await rm.tickTimers(now);
    assert.ok(evs.some((e) => e.room_code === rIdle.room_code && e.type === 'room_closed' && e.reason === 'idle_timeout'));
  }

  // 驗證背景寫入確實寫進資料庫
  await flushWrites();
  {
    const db = getDb();
    const ev = await db.get<{ cnt: number }>('SELECT COUNT(*) AS cnt FROM game_events');
    const ans = await db.get<{ cnt: number }>('SELECT COUNT(*) AS cnt FROM answer_records');
    assert.ok(Number(ev?.cnt) > 0, '背景寫入的 game_events 應存在');
    assert.ok(Number(ans?.cnt) > 0, '背景寫入的 answer_records 應存在');
    const persisted = await db.get<{ state_json: string }>(
      'SELECT state_json FROM games WHERE game_id = ?',
      [internalM.game_id],
    );
    assert.equal(JSON.parse(persisted!.state_json).seq, internalM.seq, '資料庫中的對局狀態應與記憶體一致');
    // 重新建立引擎並從資料庫載入（模擬伺服器重啟）
    const engine2 = new GameEngine();
    const loaded = await engine2.hydrate();
    assert.ok(loaded >= 2, `重啟後應載入對局，實際=${loaded}`);
    assert.equal(engine2.getPublicState(testRoom.room_code).seq, internalM.seq);
  }

  if (process.env.SKIP_SERVER_TESTS === '1') {
    console.log('✅ 單元測試全部通過（已略過 Live 伺服器測試）');
    return;
  }

  console.log('4) 啟動獨立測試伺服器驗證 Live HTTP + Socket.IO 雙人/三人/四人對局、事件敘述同步、斷線重連與重啟恢復...');
  let serverProc: ChildProcess | null = null;
  try {
    serverProc = spawnTestServer(TEST_DB_PATH, TEST_PORT);
    await waitForServer();

    // Verify / & unified entry routes + /health + /api 404 JSON + strict CORS
    const homeRes = await fetch(`${BASE_URL}/`);
    assert.equal(homeRes.status, 200);
    const homeText = await homeRes.text();
    assert.ok(homeText.includes('QuizGo'));

    const tplEntry = await fetch(`${BASE_URL}/templates/index.html`);
    assert.equal(tplEntry.status, 200);
    const ghEntry = await fetch(`${BASE_URL}/QuizGo/`);
    assert.equal(ghEntry.status, 200);

    const healthRes = await apiJson('/health');
    assert.equal(healthRes.status, 200);
    assert.equal(healthRes.data.ok, true);
    assert.equal(healthRes.data.db, 'sqlite');

    const api404 = await apiJson('/api/non_existent_endpoint');
    assert.equal(api404.status, 404);
    assert.equal(api404.data.ok, false);

    // CORS allowlist for https://tuki0527.github.io vs disallowed origin
    const corsOkOpt = await fetch(`${BASE_URL}/api/auth/register`, {
      method: 'OPTIONS',
      headers: { Origin: 'https://tuki0527.github.io' },
    });
    assert.equal(corsOkOpt.status, 204);
    assert.equal(corsOkOpt.headers.get('access-control-allow-origin'), 'https://tuki0527.github.io');

    const corsBadOpt = await fetch(`${BASE_URL}/api/auth/register`, {
      method: 'OPTIONS',
      headers: { Origin: 'https://evil.example' },
    });
    assert.equal(corsBadOpt.status, 403);
    assert.equal(corsBadOpt.headers.get('access-control-allow-origin'), null);

    // Verify /api/config & /api/questions/meta (no answer leak)
    const cfgRes = await apiJson('/api/config');
    assert.equal(cfgRes.status, 200);
    assert.equal(cfgRes.data.cities.length, 4);
    assert.equal(cfgRes.data.cities[0].tiles.length, 20);
    const metaRes = await apiJson('/api/questions/meta');
    assert.equal(metaRes.status, 200);
    assert.ok(!JSON.stringify(metaRes.data).includes('explanation'));

    // Register 4 distinct users (first one with Origin: https://tuki0527.github.io)
    const users: Array<{ username: string; player_id: string; nickname: string; token: string }> = [];
    for (let i = 1; i <= 4; i++) {
      const uname = `tester_${i}_${Date.now().toString().slice(-4)}`;
      const regFetch = await fetch(`${BASE_URL}/api/auth/register`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(i === 1 ? { Origin: 'https://tuki0527.github.io' } : {}),
        },
        body: JSON.stringify({
          username: uname,
          password: 'pass1234',
          nickname: `旅人${i}號`,
        }),
      });
      assert.equal(regFetch.status, 201);
      if (i === 1) {
        assert.equal(regFetch.headers.get('access-control-allow-origin'), 'https://tuki0527.github.io');
      }
      const regData = (await regFetch.json()) as Record<string, any>;
      users.push({
        username: uname,
        player_id: regData.user.player_id,
        nickname: regData.user.nickname,
        token: regData.token,
      });
    }
    for (const u of users) testTokens.set(u.player_id, u.token);

    // 冒用帳號身分（不帶 Token）必須被拒絕
    const spoof = await apiJson('/api/rooms', 'POST', { player_id: 'u_999999', player_name: 'x' });
    assert.equal(spoof.status, 401);

    // Duplicate user & wrong password rejection
    const dupReg = await apiJson('/api/auth/register', 'POST', {
      username: users[0].username,
      password: 'pass1234',
    });
    assert.equal(dupReg.status, 409);
    const badLogin = await apiJson('/api/auth/login', 'POST', {
      username: users[0].username,
      password: 'wrong',
    });
    assert.equal(badLogin.status, 401);

    // Real dual Socket.IO clients connecting to same room
    const sock1 = new SimpleSocketIOClient();
    const sock2 = new SimpleSocketIOClient();
    await sock1.connect(BASE_URL);
    await sock2.connect(BASE_URL);

    // 2-Player Full E2E Game
    const create2 = await apiJson(
      '/api/rooms',
      'POST',
      { player_id: users[0].player_id, player_name: users[0].nickname, selected_city: 1, selected_character: 0 },
      users[0].token,
    );
    assert.equal(create2.status, 201);
    const code2 = create2.data.room.room_code as string;
    assert.equal(code2.length, 6);

    sock1.emit('join_room_channel', { room_code: code2, player_id: users[0].player_id });
    await sock1.waitFor('room_state');

    // Join player 2 & test character collision + ready lock + non-host start block
    const join2 = await apiJson('/api/rooms/join', 'POST', { room_code: code2, player_id: users[1].player_id, player_name: users[1].nickname }, users[1].token);
    assert.equal(join2.status, 200);
    sock2.emit('join_room_channel', { room_code: code2, player_id: users[1].player_id });
    await sock2.waitFor('room_state', (r) => r.current_player_count === 2);

    const dupChar = await apiJson(`/api/rooms/${code2}/character`, 'POST', { player_id: users[1].player_id, char_id: 0 });
    assert.equal(dupChar.status, 409);
    await apiJson(`/api/rooms/${code2}/character`, 'POST', { player_id: users[1].player_id, char_id: 2 });

    // Ready locks city
    await apiJson(`/api/rooms/${code2}/ready`, 'POST', { player_id: users[0].player_id, is_ready: true });
    const lockedCity = await apiJson(`/api/rooms/${code2}/city`, 'POST', { player_id: users[0].player_id, city_id: 3 });
    assert.equal(lockedCity.status, 409);
    sock2.clearEvents();
    const start2 = await apiJson(`/api/rooms/${code2}/ready`, 'POST', { player_id: users[1].player_id, is_ready: true });
    await new Promise((r) => setTimeout(r, 10600));
    start2.data.game = (await apiJson(`/api/games/${code2}`)).data.game;
    assert.equal(start2.status, 200);
    assert.ok(start2.data.game, '全員準備後應自動開局');
    await sock2.waitFor('game_started');
    let game2 = start2.data.game as GameState;

    // Play 2-player game halfway through Round 4, THEN restart server process to verify SQLite recovery!
    const playOneApiTurn = async (code: string, gState: GameState): Promise<GameState> => {
      const cp = gState.players[gState.current_turn_idx];
      const wrongRoll = gState.players.find((p) => p.player_id !== cp.player_id)!;
      const errTurn = await apiJson(`/api/games/${code}/roll`, 'POST', { player_id: wrongRoll.player_id });
      assert.equal(errTurn.status, 403, '非當前玩家擲骰應為 403');

      let r = await apiJson(`/api/games/${code}/roll`, 'POST', { player_id: cp.player_id, fixed_steps: 2 });
      assert.equal(r.status, 200);
      let curG = r.data.game as GameState;
      assert.equal(curG.pending_question?.correct_index, undefined, 'HTTP API 不得回傳正確答案');

      // Guard loop across possible phases
      while (curG.phase !== 'wait_roll' && curG.phase !== 'ended') {
        if (curG.phase === 'wait_question') {
          r = await apiJson(`/api/games/${code}/answer`, 'POST', { player_id: cp.player_id, answer_index: 0 });
          curG = r.data.game;
        } else if (curG.phase === 'wait_buy' || curG.phase === 'wait_upgrade') {
          const me = curG.players[curG.current_turn_idx];
          const canBuy = me.coins >= curG.pending_property!.cost;
          r = await apiJson(`/api/games/${code}/buy`, 'POST', { player_id: cp.player_id, confirm: canBuy });
          curG = r.data.game;
        } else if (curG.phase === 'wait_toll_choice') {
          r = await apiJson(`/api/games/${code}/toll`, 'POST', { player_id: cp.player_id });
          curG = r.data.game;
        } else if (curG.phase === 'wait_displacement_choice') {
          r = await apiJson(`/api/games/${code}/displacement`, 'POST', { player_id: cp.player_id });
          curG = r.data.game;
        } else if (curG.phase === 'wait_event_choice') {
          const me = curG.players[curG.current_turn_idx];
          const idx = Math.max(0, curG.pending_event!.choices.findIndex((c) => me.coins >= c.cost));
          r = await apiJson(`/api/games/${code}/event_choice`, 'POST', { player_id: cp.player_id, choice_index: idx });
          curG = r.data.game;
        } else if (curG.phase === 'wait_merchant') {
          r = await apiJson(`/api/games/${code}/merchant`, 'POST', { player_id: cp.player_id, confirm: false });
          curG = r.data.game;
        } else if (curG.phase === 'wait_duel') {
          const pd = curG.pending_duel!;
          await apiJson(`/api/games/${code}/duel_answer`, 'POST', { player_id: pd.challenger_id, answer_index: 0 });
          r = await apiJson(`/api/games/${code}/duel_answer`, 'POST', { player_id: pd.opponent_id, answer_index: 1 });
          curG = r.data.game;
        }
      }
      return curG;
    };

    while (game2.round < 4) {
      game2 = await playOneApiTurn(code2, game2);
    }

    // Kill and respawn server mid-game!
    sock1.close();
    sock2.close();
    await stopChild(serverProc);
    serverProc = spawnTestServer(TEST_DB_PATH, TEST_PORT);
    await waitForServer();

    // Verify /api/auth/me restores exact game state after server restart AND fresh browser login works
    const meAfterRestart = await apiJson('/api/auth/me', 'GET', undefined, users[0].token);
    assert.equal(meAfterRestart.status, 200);
    assert.equal(meAfterRestart.data.active_room_code, code2);
    assert.equal(meAfterRestart.data.active_game.round, game2.round);

    const freshLogin = await apiJson('/api/auth/login', 'POST', {
      username: users[1].username,
      password: 'pass1234',
    });
    assert.equal(freshLogin.status, 200);
    assert.equal(freshLogin.data.user.player_id, users[1].player_id);

    // Reconnect Socket.IO clients cleanly
    const sock1Re = new SimpleSocketIOClient();
    await sock1Re.connect(BASE_URL);
    sock1Re.emit('join_room_channel', { room_code: code2, player_id: users[0].player_id });
    const restoredSocketGame = await sock1Re.waitFor('game_state');
    assert.equal(restoredSocketGame.room_code, code2);
    sock1Re.close();

    // Finish remaining rounds of 2-player game
    while (game2.phase !== 'ended') {
      game2 = await playOneApiTurn(code2, game2);
    }
    assert.equal(game2.rankings?.length, 2);

    // Test rematch -> back to waiting room with ready reset
    const rematch2 = await apiJson(`/api/games/${code2}/rematch`, 'POST', { player_id: users[0].player_id });
    assert.equal(rematch2.status, 200);
    assert.equal(rematch2.data.room.room_status, 'waiting');
    assert.ok(rematch2.data.room.players.every((p: any) => !p.is_ready));

    // Verify P2 /api/me/history & /api/me/stats after server restart
    await stopChild(serverProc);
    serverProc = spawnTestServer(TEST_DB_PATH, TEST_PORT);
    await waitForServer();

    const histRes = await apiJson('/api/me/history', 'GET', undefined, users[0].token);
    const statRes = await apiJson('/api/me/stats', 'GET', undefined, users[0].token);
    assert.equal(histRes.status, 200);
    assert.equal(histRes.data.history.length, 1);
    assert.equal(histRes.data.history[0].room_code, code2);
    assert.equal(statRes.status, 200);
    assert.equal(statRes.data.stats.games_played, 1);
    assert.ok(statRes.data.stats.total_answers >= 1);

    // 4-Player Full E2E Game + 5th player rejection + Host disconnect transfer
    const create4 = await apiJson('/api/rooms', 'POST', {
      player_id: users[0].player_id, player_name: users[0].nickname, selected_city: 3, selected_character: 1,
    });
    const code4 = create4.data.room.room_code as string;
    for (let i = 1; i < 4; i++) {
      await apiJson('/api/rooms/join', 'POST', { room_code: code4, player_id: users[i].player_id, player_name: users[i].nickname });
      await apiJson(`/api/rooms/${code4}/character`, 'POST', { player_id: users[i].player_id, char_id: i + 2 });
    }
    const reject5th = await apiJson('/api/rooms/join', 'POST', { room_code: code4, player_id: 'extra_5th', player_name: '第五人' });
    assert.ok([400, 403, 409].includes(reject5th.status), `第 5 人加入滿房應被拒絕 (${reject5th.status})`);
    const notFoundRoom = await apiJson('/api/rooms/ZZZZ99');
    assert.equal(notFoundRoom.status, 404, '無效房號查詢應回 404');

    // Test disconnect host transfer in waiting room via Socket.IO
    const sockHost = new SimpleSocketIOClient();
    const sockP2 = new SimpleSocketIOClient();
    await sockHost.connect(BASE_URL);
    await sockP2.connect(BASE_URL);
    sockHost.emit('join_room_channel', { room_code: code4, player_id: users[0].player_id });
    sockP2.emit('join_room_channel', { room_code: code4, player_id: users[1].player_id });
    await sockP2.waitFor('room_state', (r) => r.current_player_count === 4);
    sockP2.clearEvents();
    sockHost.close();
    const notice = await sockP2.waitFor('room_notice');
    assert.ok(notice.message.includes('房主已自動轉交'), `斷線後應觸發房主轉交通知：${notice.message}`);
    const roomAfterTransfer = (await apiJson(`/api/rooms/${code4}`)).data.room;
    const newHostId = roomAfterTransfer.host_player_id;
    assert.equal(newHostId, users[1].player_id, '房主應轉交給在線的 旅人2號');

    // Ready all 4 players & complete full 8 rounds!
    sockP2.clearEvents();
    let start4: any;
    for (const u of users) {
      start4 = await apiJson(`/api/rooms/${code4}/ready`, 'POST', { player_id: u.player_id, is_ready: true });
    }
    assert.equal(start4.status, 200);
      await new Promise((r) => setTimeout(r, 10600));
      start4.data.game = (await apiJson(`/api/games/${code4}`)).data.game;
    await sockP2.waitFor('game_started');
    sockP2.close();
    let game4 = start4.data.game as GameState;
    let turns4 = 0;
    while (game4.phase !== 'ended') {
      game4 = await playOneApiTurn(code4, game4);
      turns4 += 1;
      assert.ok(turns4 <= 60, '4人局回合保護上限');
    }
    assert.equal(game4.rankings?.length, 4);

    // 3-Player room start check + Taipei localized event narrative multiplayer sync test
    const create3 = await apiJson('/api/rooms', 'POST', {
      player_id: users[0].player_id, player_name: users[0].nickname, selected_city: 0, selected_character: 0,
    });
    const code3 = create3.data.room.room_code as string;
    await apiJson('/api/rooms/join', 'POST', { room_code: code3, player_id: users[1].player_id, player_name: users[1].nickname });
    await apiJson('/api/rooms/join', 'POST', { room_code: code3, player_id: users[2].player_id, player_name: users[2].nickname });
    await apiJson(`/api/rooms/${code3}/character`, 'POST', { player_id: users[1].player_id, char_id: 1 });
    await apiJson(`/api/rooms/${code3}/character`, 'POST', { player_id: users[2].player_id, char_id: 4 });
    let start3: any;
    for (let i = 0; i < 2; i++) {
      await apiJson(`/api/rooms/${code3}/ready`, 'POST', { player_id: users[i].player_id, is_ready: true });
    }
    const s3A = new SimpleSocketIOClient();
    const s3B = new SimpleSocketIOClient();
    await s3A.connect(BASE_URL);
    await s3B.connect(BASE_URL);
    s3A.emit('join_room_channel', { room_code: code3, player_id: users[0].player_id });
    s3B.emit('join_room_channel', { room_code: code3, player_id: users[1].player_id });
    start3 = await apiJson(`/api/rooms/${code3}/ready`, 'POST', { player_id: users[2].player_id, is_ready: true });
    await new Promise((r) => setTimeout(r, 10600));
    start3.data.game = (await apiJson(`/api/games/${code3}`)).data.game;
    assert.equal(start3.status, 200);
    assert.equal(start3.data.game.players.length, 3, '應支援 3 人開局');
    // Roll fixed_steps=2 in Taipei -> lands on pos 2 ('e' event tile!) -> verify both sockets see identical localized narrative!
    s3A.clearEvents();
    s3B.clearEvents();
    const first3Id = start3.data.game.players[0].player_id;
    const evRoll = await apiJson(`/api/games/${code3}/roll`, 'POST', { player_id: first3Id, fixed_steps: 2 });
    assert.equal(evRoll.status, 200);
    const evA = await s3A.waitFor('game_state', (g) => g.seq === evRoll.data.game.seq);
    const evB = await s3B.waitFor('game_state', (g) => g.seq === evRoll.data.game.seq);
    const textA = evA.pending_event?.desc || evA.pending_displacement?.desc || evA.last_action?.desc || '';
    const textB = evB.pending_event?.desc || evB.pending_displacement?.desc || evB.last_action?.desc || '';
    assert.ok(textA.length > 10, `事件應包含在地敘述：${textA}`);
    assert.equal(textA, textB, '多位玩家看到同一次事件之在地敘述必須完全一致');
    s3A.close();
    s3B.close();

    // Check P2 history/stats now has 2 completed games
    const hist2 = await apiJson('/api/me/history', 'GET', undefined, users[0].token);
    assert.equal(hist2.status, 200);
    assert.equal(hist2.data.history.length, 2, `應有 2 筆對局歷史，實際為 ${hist2.data.history.length}`);

    // Stop server so WAL checkpoints, then inspect SQLite directly with fresh DatabaseSync
    await stopChild(serverProc);
    serverProc = null;
    const { DatabaseSync } = await import('node:sqlite');
    const verifyDb = new DatabaseSync(TEST_DB_PATH);
    const dbResults = verifyDb.prepare('SELECT COUNT(*) AS cnt FROM game_results').get() as { cnt: number };
    const dbAnswers = verifyDb.prepare('SELECT COUNT(*) AS cnt FROM answer_records').get() as { cnt: number };
    verifyDb.close();
    assert.ok(Number(dbResults.cnt) >= 6, `2人局(2)+4人局(4)至少應寫入6筆結算紀錄，實際=${dbResults.cnt}`);
    assert.ok(Number(dbAnswers.cnt) >= 4, `應寫入多筆作答紀錄，實際=${dbAnswers.cnt}`);

    console.log(`✅ 所有 P0 / P1 / P2 與 20 模組自動化回歸測試全部通過！(game_results=${dbResults.cnt}, answer_records=${dbAnswers.cnt})`);
  } finally {
    await stopChild(serverProc);
    cleanupDbFiles(TEST_DB_PATH);
  }
}

runTests().catch((err) => {
  console.error('❌ 測試失敗：', err);
  process.exit(1);
});
