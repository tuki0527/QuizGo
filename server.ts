import http from 'http';
import path from 'path';
import express, { NextFunction, Request, Response } from 'express';
import { Server as SocketIOServer } from 'socket.io';
import { AuthError, AuthUser, loginUser, registerUser, verifyToken } from './src/auth.js';
import { getDb, initDb } from './src/db.js';
import { CITY_EVENTS, QUESTION_BANK } from './src/gameData.js';
import { GameEngine, GameError } from './src/gameEngine.js';
import { RoomError, RoomManager } from './src/roomManager.js';

initDb();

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

const sidMap = new Map<string, { roomCode: string; playerId: string }>();
let bgStarted = false;

function ensureBackgroundLoop(): void {
  if (bgStarted) return;
  bgStarted = true;
  setInterval(() => {
    try {
      const events = roomManager.tickTimers();
      for (const ev of events) {
        const code = ev.room_code;
        if (ev.type === 'room_idle_warning') {
          io.to(code).emit('room_idle_warning', ev);
        } else if (ev.type === 'room_closed') {
          io.to(code).emit('room_closed', ev);
        }
      }
      for (const pubGame of gameEngine.processTimeouts()) {
        io.to(pubGame.room_code).emit('game_state', pubGame);
      }
    } catch (err) {
      console.warn('Timer loop error:', err);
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
  return bodyPid;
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
    db: 'sqlite',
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

app.get('/api/auth/me', (req: Request, res: Response) => {
  const user = currentUserFromHeader(req);
  if (!user) {
    res.status(401).json({ ok: false, error: '尚未登入或登入已過期' });
    return;
  }
  const { roomCode, game } = gameEngine.findActiveGameForPlayer(user.player_id);
  res.json({
    ok: true,
    user,
    active_room_code: roomCode,
    active_game: game,
  });
});

app.get('/api/me/history', (req: Request, res: Response) => {
  const user = currentUserFromHeader(req);
  if (!user) {
    res.status(401).json({ ok: false, error: '請先登入後再查詢歷史對局' });
    return;
  }
  const db = getDb();
  const rows = db
    .prepare(
      `SELECT gr.result_id, gr.game_id, gr.knowledge_points, gr.territory_points,
              gr.asset_points, gr.total_score, gr.rank_no, gr.title_name, gr.final_status,
              g.city_id, g.current_round, g.started_at, g.ended_at,
              r.room_code,
              (SELECT COUNT(*) FROM game_results gr2 WHERE gr2.game_id = gr.game_id) AS player_count
       FROM game_results gr
       JOIN games g ON g.game_id = gr.game_id
       JOIN game_rooms r ON r.room_id = g.room_id
       WHERE gr.player_id = ?
       ORDER BY COALESCE(g.ended_at, g.started_at) DESC, gr.result_id DESC
       LIMIT 30`,
    )
    .all(user.player_id) as Array<Record<string, unknown>>;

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
});

app.get('/api/me/stats', (req: Request, res: Response) => {
  const user = currentUserFromHeader(req);
  if (!user) {
    res.status(401).json({ ok: false, error: '請先登入後再查詢答題統計' });
    return;
  }
  const db = getDb();

  const gameAgg = db
    .prepare(
      `SELECT COUNT(*) AS games_played,
              SUM(CASE WHEN rank_no = 1 THEN 1 ELSE 0 END) AS wins,
              MAX(total_score) AS best_score,
              AVG(total_score) AS avg_score
       FROM game_results
       WHERE player_id = ?`,
    )
    .get(user.player_id) as Record<string, unknown>;

  const ansAgg = db
    .prepare(
      `SELECT COUNT(*) AS total_answers,
              SUM(CASE WHEN is_correct = 1 THEN 1 ELSE 0 END) AS correct_answers,
              SUM(CASE WHEN is_duel = 1 THEN 1 ELSE 0 END) AS duel_total,
              SUM(CASE WHEN is_duel = 1 AND is_correct = 1 THEN 1 ELSE 0 END) AS duel_correct
       FROM answer_records
       WHERE player_id = ?`,
    )
    .get(user.player_id) as Record<string, unknown>;

  const totalAnswers = Number(ansAgg.total_answers || 0);
  const correctAnswers = Number(ansAgg.correct_answers || 0);
  const duelTotal = Number(ansAgg.duel_total || 0);
  const duelCorrect = Number(ansAgg.duel_correct || 0);

  const cityRows = db
    .prepare(
      `SELECT city_id,
              COUNT(*) AS total,
              SUM(CASE WHEN is_correct = 1 THEN 1 ELSE 0 END) AS correct
       FROM answer_records
       WHERE player_id = ?
       GROUP BY city_id
       ORDER BY city_id ASC`,
    )
    .all(user.player_id) as Array<Record<string, unknown>>;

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

  const diffRows = db
    .prepare(
      `SELECT difficulty,
              COUNT(*) AS total,
              SUM(CASE WHEN is_correct = 1 THEN 1 ELSE 0 END) AS correct
       FROM answer_records
       WHERE player_id = ?
       GROUP BY difficulty`,
    )
    .all(user.player_id) as Array<Record<string, unknown>>;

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

  const recentRows = db
    .prepare(
      `SELECT city_id, tile_name, question_prompt, difficulty, is_correct, is_duel, created_at
       FROM answer_records
       WHERE player_id = ?
       ORDER BY created_at DESC, record_id DESC
       LIMIT 15`,
    )
    .all(user.player_id) as Array<Record<string, unknown>>;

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

app.post('/api/rooms', (req: Request, res: Response, next: NextFunction) => {
  try {
    ensureBackgroundLoop();
    const data = req.body || {};
    const authUser = currentUserFromHeader(req);
    const playerId = authUser ? authUser.player_id : String(data.player_id || '').trim();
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
    const room = roomManager.createRoom(playerId, playerName, selectedCity, selectedCharacter);
    res.status(201).json({ ok: true, room });
  } catch (err) {
    next(err);
  }
});

app.post('/api/rooms/join', (req: Request, res: Response, next: NextFunction) => {
  try {
    ensureBackgroundLoop();
    const data = req.body || {};
    const roomCode = String(data.room_code || '')
      .trim()
      .toUpperCase();
    const authUser = currentUserFromHeader(req);
    const playerId = authUser ? authUser.player_id : String(data.player_id || '').trim();
    const playerName = authUser ? authUser.nickname : String(data.player_name || '').trim();
    if (!roomCode || !playerId) {
      res.status(400).json({ ok: false, error: '請輸入房號與玩家識別碼' });
      return;
    }
    const room = roomManager.joinRoom(roomCode, playerId, playerName);
    io.to(room.room_code).emit('room_state', room);
    res.json({ ok: true, room });
  } catch (err) {
    next(err);
  }
});

app.get('/api/rooms/:roomCode', (req: Request, res: Response, next: NextFunction) => {
  try {
    const room = roomManager.getRoomState(String(req.params.roomCode || ''));
    res.json({ ok: true, room });
  } catch (err) {
    next(err);
  }
});

app.post('/api/rooms/:roomCode/character', (req: Request, res: Response, next: NextFunction) => {
  try {
    const data = req.body || {};
    const playerId = resolveAuthorizedPlayerId(req, data.player_id);
    if (data.char_id === undefined || data.char_id === null) {
      res.status(400).json({ ok: false, error: '缺少角色編號' });
      return;
    }
    const charId = Number(data.char_id);
    const room = roomManager.selectCharacter(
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

app.post('/api/rooms/:roomCode/ready', (req: Request, res: Response, next: NextFunction) => {
  try {
    const data = req.body || {};
    const playerId = resolveAuthorizedPlayerId(req, data.player_id);
    const isReady = Boolean(data.is_ready ?? true);
    const room = roomManager.setReady(String(req.params.roomCode || ''), playerId, isReady);
    io.to(room.room_code).emit('room_state', room);
    res.json({ ok: true, room });
  } catch (err) {
    next(err);
  }
});

app.post('/api/rooms/:roomCode/city', (req: Request, res: Response, next: NextFunction) => {
  try {
    const data = req.body || {};
    const playerId = resolveAuthorizedPlayerId(req, data.player_id);
    if (data.city_id === undefined || data.city_id === null) {
      res.status(400).json({ ok: false, error: '缺少城市編號' });
      return;
    }
    const cityId = Number(data.city_id);
    const room = roomManager.selectCity(String(req.params.roomCode || ''), playerId, cityId);
    io.to(room.room_code).emit('room_state', room);
    res.json({ ok: true, room });
  } catch (err) {
    next(err);
  }
});

app.post('/api/rooms/:roomCode/touch_invite', (req: Request, res: Response, next: NextFunction) => {
  try {
    const data = req.body || {};
    const playerId = resolveAuthorizedPlayerId(req, data.player_id);
    const room = roomManager.touchInvite(String(req.params.roomCode || ''), playerId);
    io.to(room.room_code).emit('room_state', room);
    res.json({ ok: true, room });
  } catch (err) {
    next(err);
  }
});

app.post('/api/rooms/:roomCode/leave', (req: Request, res: Response, next: NextFunction) => {
  try {
    const data = req.body || {};
    const playerId = resolveAuthorizedPlayerId(req, data.player_id);
    const { room, notice } = roomManager.leaveRoom(String(req.params.roomCode || ''), playerId);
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

app.post('/api/rooms/:roomCode/start', (req: Request, res: Response, next: NextFunction) => {
  try {
    const data = req.body || {};
    const playerId = resolveAuthorizedPlayerId(req, data.player_id);
    const { room, gameState } = roomManager.startGame(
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

app.post('/api/games/:roomCode/rematch', (req: Request, res: Response, next: NextFunction) => {
  try {
    const data = req.body || {};
    const playerId = resolveAuthorizedPlayerId(req, data.player_id);
    const roomCode = String(req.params.roomCode || '');
    const result = gameEngine.rematch(roomCode, playerId);
    const room = roomManager.getRoomState(roomCode);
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

  socket.on('join_room_channel', (data: { room_code?: string; player_id?: string } = {}) => {
    const roomCode = String(data.room_code || '')
      .trim()
      .toUpperCase();
    const playerId = String(data.player_id || '').trim();
    if (!roomCode || !playerId) return;

    socket.join(roomCode);
    sidMap.set(socket.id, { roomCode, playerId });
    try {
      const updated = roomManager.markPlayerOnline(roomCode, playerId);
      const room = updated || roomManager.getRoomState(roomCode);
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

  socket.on('disconnect', () => {
    const info = sidMap.get(socket.id);
    sidMap.delete(socket.id);
    if (!info) return;
    const { room, notice } = roomManager.handleDisconnect(info.roomCode, info.playerId);
    if (room) {
      io.to(room.room_code).emit('room_state', room);
      if (notice) {
        io.to(room.room_code).emit('room_notice', {
          room_code: room.room_code,
          message: notice,
        });
      }
    }
  });
});

const port = Number(process.env.PORT || 3000);
httpServer.listen(port, '0.0.0.0', () => {
  ensureBackgroundLoop();
  console.log(`QuizGo server listening on http://0.0.0.0:${port}`);
});
