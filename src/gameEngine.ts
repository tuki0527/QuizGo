import { enqueueWrite, getDb, getDbIdentity, runExclusive } from './db.js';
import { CITY_LAYOUTS, CityEventChoice, pickEventNarrative, QUESTION_BANK } from './gameData.js';
import { StartedGamePayload } from './roomManager.js';
import { GameConfig, loadGameConfig } from './store.js';

export const CARDS_META = {
  shield: {
    id: 'shield',
    name: '免稅護盾卡',
    icon: '🛡️',
    desc: '踩到對手領地時自動抵銷 1 次過路費',
  },
  double: {
    id: 'double',
    name: '知識加倍卡',
    icon: '⚡',
    desc: '回合前使用，下一次答題得分加倍 (+20⭐)',
  },
  snatch: {
    id: 'snatch',
    name: '地產搶奪卡',
    icon: '🏴‍☠️',
    desc: '回合前使用，搶奪對手 1 座最低階領地',
  },
} as const;

export class GameError extends Error {
  status: number;
  constructor(message: string, status = 400) {
    super(message);
    this.message = message;
    this.status = status;
  }
}

interface GamePlayerState {
  player_id: string;
  player_name: string;
  char_id: number;
  pos: number;
  coins: number;
  score: number;
  streak: number;
  is_host: boolean;
  skill_uses_left: number;
  extra_step_armed: boolean;
  card: keyof typeof CARDS_META | null;
  double_next: boolean;
}

interface OwnerCell {
  o: number;
  l: number;
}

interface PendingQuestion {
  q_idx: number;
  prompt: string;
  options: string[];
  correct_index?: number;
  difficulty?: string;
  explanation?: string;
  eliminated: number[];
  tile_index: number;
  tile_name: string;
  is_upgrade: boolean;
  time_limit: number;
}

interface PendingProperty {
  tile_index: number;
  tile_name: string;
  current_level: number;
  next_level: number;
  cost: number;
  next_toll: number;
}

interface PendingToll {
  tile_index: number;
  tile_name: string;
  owner_idx: number;
  owner_name: string;
  fee: number;
}

interface PendingEvent {
  title: string;
  desc: string;
  choices: CityEventChoice[];
}

interface PendingDisplacement {
  title: string;
  desc: string;
  type: 'move' | 'to_start' | 'choice' | 'instant';
  delta: number;
}

interface PendingDuel {
  q_idx: number;
  prompt: string;
  options: string[];
  correct_index?: number;
  difficulty?: string;
  explanation?: string;
  eliminated: number[];
  challenger_id: string;
  challenger_name: string;
  opponent_id: string;
  opponent_name: string;
  answers: Record<string, { ok: boolean; ts: number }>;
  time_limit: number;
}

interface PendingMerchant {
  cost: number;
  cards: Array<(typeof CARDS_META)[keyof typeof CARDS_META]>;
}

interface RankingRow {
  player_id: string;
  player_name: string;
  char_id: number;
  score: number;
  land_pts: number;
  asset_pts: number;
  coins: number;
  total: number;
  rank?: number;
  title_name?: string;
}

export interface GameState {
  game_id: number;
  room_code: string;
  city_id: number;
  round: number;
  max_rounds: number;
  current_turn_idx: number;
  phase:
    | 'wait_roll'
    | 'wait_question'
    | 'wait_buy'
    | 'wait_upgrade'
    | 'wait_toll_choice'
    | 'wait_event_choice'
    | 'wait_displacement_choice'
    | 'wait_duel'
    | 'wait_merchant'
    | 'ended';
  seq: number;
  last_dice: { player_id: string; dice: number; extra: number; total: number } | null;
  players: GamePlayerState[];
  owners: OwnerCell[];
  used_q_indices: number[];
  pending_question: PendingQuestion | null;
  pending_property: PendingProperty | null;
  pending_toll: PendingToll | null;
  pending_event: PendingEvent | null;
  pending_displacement: PendingDisplacement | null;
  pending_duel: PendingDuel | null;
  pending_merchant: PendingMerchant | null;
  phase_deadline: number | null;
  rankings: RankingRow[] | null;
  logs: string[];
  last_action: Record<string, unknown> | null;
}

function shuffleArray<T>(arr: T[]): void {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
}

export class GameEngine {
  cfg: GameConfig;
  rules: GameConfig['configurable_rules'];
  economy: GameConfig['economy'];
  chars: Record<number, GameConfig['characters'][number]>;
  private games = new Map<string, GameState>();

  constructor() {
    this.cfg = loadGameConfig();
    this.rules = this.cfg.configurable_rules;
    this.economy = this.cfg.economy;
    this.chars = {};
    for (const c of this.cfg.characters) {
      this.chars[c.id] = c;
    }
  }

  private cacheKey(roomCode: string): string {
    return `${getDbIdentity()}::${roomCode.toUpperCase()}`;
  }

  registerStartedGame(roomCodeRaw: string, gamePayload: StartedGamePayload): GameState {
    const roomCode = roomCodeRaw.toUpperCase();
    const cityId = Number(gamePayload.city_id);
    const city = CITY_LAYOUTS[cityId];

    const players: GamePlayerState[] = gamePayload.players.map((p) => {
      const chId = Number(p.char_id);
      const chCfg = this.chars[chId];
      const ab = chCfg?.ability;
      return {
        player_id: p.player_id,
        player_name: p.player_name,
        char_id: chId,
        pos: 0,
        coins: Number(this.economy.initial_coins),
        score: 0,
        streak: 0,
        is_host: Boolean(p.is_host),
        skill_uses_left: ab && ab.trigger === 'active' ? Number(ab.max_uses ?? 0) : -1,
        extra_step_armed: false,
        card: null,
        double_next: false,
      };
    });

    const state: GameState = {
      game_id: gamePayload.game_id,
      room_code: roomCode,
      city_id: cityId,
      round: 1,
      max_rounds: Number(this.rules.max_rounds),
      current_turn_idx: 0,
      phase: 'wait_roll',
      seq: 1,
      last_dice: null,
      players,
      owners: Array.from({ length: 20 }, () => ({ o: -1, l: 0 })),
      used_q_indices: [],
      pending_question: null,
      pending_property: null,
      pending_toll: null,
      pending_event: null,
      pending_displacement: null,
      pending_duel: null,
      pending_merchant: null,
      phase_deadline: null,
      rankings: null,
      logs: [
        `🎉 多人連線對局開始！城市：${city.name}（${city.theme}），共 ${players.length} 位真人玩家參戰！`,
      ],
      last_action: null,
    };

    this.setDeadline(state);
    this.games.set(this.cacheKey(roomCode), state);
    this.persistState(state);
    return this.getPublicState(roomCode);
  }

  /**
   * 伺服器啟動時呼叫：把資料庫中仍可能被讀取的對局載入記憶體快取。
   * （進行中的對局，以及每個未關閉房間的最新一場對局）
   * 之後遊戲邏輯只讀快取，資料庫寫入在背景依序執行。
   */
  async hydrate(): Promise<number> {
    const rows = await runExclusive(() =>
      getDb().all<{ game_id: number; state_json: string; room_code: string }>(
        `SELECT g.game_id, g.state_json, r.room_code
         FROM games g
         JOIN game_rooms r ON r.room_id = g.room_id
         WHERE g.game_status = 'playing'
            OR (r.room_status <> 'closed'
                AND g.game_id = (SELECT MAX(g2.game_id) FROM games g2 WHERE g2.room_id = g.room_id))
         ORDER BY g.game_id ASC`,
      ),
    );
    let loaded = 0;
    for (const row of rows) {
      const parsed = this.parseStateRow(row);
      if (parsed) {
        this.games.set(this.cacheKey(row.room_code), parsed);
        loaded += 1;
      }
    }
    return loaded;
  }

  private parseStateRow(row: {
    game_id: number;
    state_json: string;
    room_code: string;
  }): GameState | null {
    try {
      const parsed = JSON.parse(row.state_json) as GameState;
      if (parsed && Array.isArray(parsed.owners)) {
        if (!parsed.game_id) parsed.game_id = Number(row.game_id);
        if (!parsed.room_code) parsed.room_code = row.room_code;
        return parsed;
      }
    } catch {
      // ignore malformed rows
    }
    return null;
  }

  private loadGame(roomCodeRaw: string): GameState {
    const roomCode = (roomCodeRaw || '').trim().toUpperCase();
    const cached = this.games.get(this.cacheKey(roomCode));
    if (cached) return cached;
    throw new GameError('找不到進行中的對局', 404);
  }

  private persistState(state: GameState): void {
    const curPlayer = state.players[state.current_turn_idx]?.player_id ?? null;
    const status = state.phase === 'ended' ? 'ended' : 'playing';
    const params = [status, state.round, curPlayer, JSON.stringify(state), state.seq, state.game_id];
    enqueueWrite('persistState', (db) =>
      db.run(
        `UPDATE games
         SET game_status = ?, current_round = ?, current_player_id = ?, state_json = ?, seq = ?
         WHERE game_id = ?`,
        params,
      ),
    );
  }

  private recordEvent(
    state: GameState,
    playerId: string | null,
    eventType: string,
    text: string,
  ): void {
    state.logs.unshift(text);
    state.logs = state.logs.slice(0, 40);
    const params = [state.game_id, playerId, eventType, text, Date.now() / 1000];
    enqueueWrite('recordEvent', (db) =>
      db.run(
        `INSERT INTO game_events (game_id, player_id, event_type, event_result, created_at)
         VALUES (?, ?, ?, ?, ?)`,
        params,
      ),
    );
  }

  private recordAnswer(
    state: GameState,
    playerId: string,
    tileIndex: number,
    tileName: string,
    qIdx: number,
    prompt: string,
    difficulty: string,
    isCorrect: boolean,
    isDuel: boolean,
  ): void {
    const params = [
      state.game_id,
      state.room_code,
      state.city_id,
      playerId,
      tileIndex,
      tileName,
      qIdx,
      prompt,
      difficulty || 'medium',
      isCorrect ? 1 : 0,
      isDuel ? 1 : 0,
      Date.now() / 1000,
    ];
    enqueueWrite('recordAnswer', (db) =>
      db.run(
        `INSERT INTO answer_records
         (game_id, room_code, city_id, player_id, tile_index, tile_name, question_idx, question_prompt, difficulty, is_correct, is_duel, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        params,
      ),
    );
  }

  private curPlayer(state: GameState): GamePlayerState {
    return state.players[state.current_turn_idx];
  }

  private requireTurn(state: GameState, playerId: string): GamePlayerState {
    if (state.phase === 'ended') {
      throw new GameError('本局遊戲已結束', 400);
    }
    const cp = this.curPlayer(state);
    if (cp.player_id !== playerId) {
      throw new GameError('目前不是你的回合', 403);
    }
    return cp;
  }

  private pickQuestion(state: GameState) {
    const pool = QUESTION_BANK[state.city_id];
    const used = new Set(state.used_q_indices);
    let avail = pool.map((_, i) => i).filter((i) => !used.has(i));
    if (avail.length === 0) {
      state.used_q_indices = [];
      avail = pool.map((_, i) => i);
    }
    const qIdx = avail[Math.floor(Math.random() * avail.length)];
    state.used_q_indices.push(qIdx);
    const entry = pool[qIdx];
    const opts = entry.options.map((txt, i) => ({ txt, ok: i === 0 }));
    shuffleArray(opts);
    const correctIdx = opts.findIndex((o) => o.ok);
    return {
      q_idx: qIdx,
      prompt: entry.prompt,
      options: opts.map((o) => o.txt),
      correct_index: correctIdx,
      difficulty: entry.difficulty,
      explanation: entry.explanation,
      eliminated: [] as number[],
    };
  }

  private computeRankings(state: GameState): RankingRow[] {
    const tp = this.economy.scoring.territory_points;
    const div = Number(this.economy.scoring.coin_bonus_divisor);
    const cap = Number(this.economy.scoring.coin_bonus_cap);

    const rows: RankingRow[] = state.players.map((p, idx) => {
      const landPts = state.owners.reduce(
        (sum, o) => (o.o === idx && o.l > 0 ? sum + Number(tp[String(o.l)] ?? 0) : sum),
        0,
      );
      const assetPts = Math.min(Math.floor(p.coins / div), cap);
      const total = p.score + landPts + assetPts;
      return {
        player_id: p.player_id,
        player_name: p.player_name,
        char_id: p.char_id,
        score: p.score,
        land_pts: landPts,
        asset_pts: assetPts,
        coins: p.coins,
        total,
      };
    });

    rows.sort((a, b) => b.total - a.total || b.score - a.score || b.coins - a.coins);
    const maxLand = rows.reduce((m, x) => Math.max(m, x.land_pts), 0);
    const maxCoins = rows.reduce((m, x) => Math.max(m, x.coins), 0);

    rows.forEach((r, idx) => {
      const rank = idx + 1;
      r.rank = rank;
      if (rank === 1) {
        r.title_name = '城市知識領主';
      } else if (rank === 2) {
        if (r.land_pts > 0 && r.land_pts === maxLand) {
          r.title_name = '城市地產大亨';
        } else if (r.coins > 0 && r.coins === maxCoins) {
          r.title_name = '黃金大旅商';
        } else {
          r.title_name = '博學冒險家';
        }
      } else if (rank === 3) {
        r.title_name = '城市探索菁英';
      } else {
        r.title_name = '潛力新星旅人';
      }
    });

    return rows;
  }

  private setDeadline(state: GameState, now?: number): void {
    const ts = now ?? Date.now() / 1000;
    const ph = state.phase;
    if (ph === 'ended') {
      state.phase_deadline = null;
    } else if (ph === 'wait_roll') {
      state.phase_deadline = ts + 25;
    } else if (ph === 'wait_question' && state.pending_question) {
      state.phase_deadline = ts + Number(state.pending_question.time_limit || 15) + 2;
    } else if (ph === 'wait_duel' && state.pending_duel) {
      state.phase_deadline = ts + Number(state.pending_duel.time_limit || 12) + 2;
    } else {
      state.phase_deadline = ts + 20;
    }
  }

  private advanceTurn(state: GameState): void {
    state.pending_question = null;
    state.pending_property = null;
    state.pending_toll = null;
    state.pending_event = null;
    state.pending_displacement = null;
    state.pending_duel = null;
    state.pending_merchant = null;

    // 城市幣歸零且沒有任何可變賣的領地 → 破產出局
    state.players.forEach((p: any, i) => {
      if (!p.out && p.coins <= 0 && !state.owners.some((o) => o.o === i && o.l > 0)) {
        p.out = true;
        this.recordEvent(state, p.player_id, 'bankrupt', `💥 ${p.player_name} 破產出局！`);
        p.player_name += '（出局）';
      }
    });
    const n = state.players.length;
    let nxt = state.current_turn_idx;
    do {
      nxt = (nxt + 1) % n;
      if (nxt === 0) state.round += 1;
    } while ((state.players[nxt] as any).out && state.players.some((p: any) => !p.out));
    if (state.round > state.max_rounds || state.players.filter((p: any) => !p.out).length <= 1) {
      state.phase = 'ended';
      state.phase_deadline = null;
      state.rankings = this.computeRankings(state);
      const gone = new Set(state.players.filter((p: any) => p.out).map((p) => p.player_id));
      state.rankings.sort((a, b) => Number(gone.has(a.player_id)) - Number(gone.has(b.player_id)));
      state.rankings.forEach((r, i) => (r.rank = i + 1));
      this.saveResults(state);
      return;
    }
    state.current_turn_idx = nxt;
    state.phase = 'wait_roll';
    this.setDeadline(state);
  }

  private saveResults(state: GameState): void {
    const endedAt = Date.now() / 1000;
    const gameId = state.game_id;
    const rows = (state.rankings || []).map((r) => [
      gameId,
      r.player_id,
      r.score,
      r.land_pts,
      r.asset_pts,
      r.total,
      r.rank ?? 1,
      r.title_name || (r.rank === 1 ? '城市知識領主' : '城市旅人'),
    ]);
    enqueueWrite('saveResults', (db) =>
      db.transaction(async (tx) => {
        await tx.run("UPDATE games SET game_status = 'ended', ended_at = ? WHERE game_id = ?", [
          endedAt,
          gameId,
        ]);
        const existing = await tx.get<{ cnt: number }>(
          'SELECT COUNT(*) AS cnt FROM game_results WHERE game_id = ?',
          [gameId],
        );
        if (!existing || Number(existing.cnt) === 0) {
          for (const params of rows) {
            await tx.run(
              `INSERT INTO game_results
               (game_id, player_id, knowledge_points, territory_points, asset_points, total_score, rank_no, title_name, final_status)
               VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'finished')`,
              params,
            );
          }
        }
      }),
    );
  }

  private applyTollPayment(
    state: GameState,
    payerIdx: number,
    ownerIdx: number,
    fee: number,
    tileName: string,
  ): void {
    const payer = state.players[payerIdx];
    const owner = state.players[ownerIdx];

    while (payer.coins < fee) {
      const ownedTiles = state.owners
        .map((o, i) => ({ o, i }))
        .filter((x) => x.o.o === payerIdx && x.o.l > 0)
        .map((x) => x.i);
      if (ownedTiles.length === 0) break;
      const sellIdx = ownedTiles[0];
      const city = CITY_LAYOUTS[state.city_id];
      const basePrice = city.layout[sellIdx].price || city.base_price;
      const refund = Math.round(basePrice * Number(this.economy.sell_refund_ratio));
      state.owners[sellIdx] = { o: -1, l: 0 };
      payer.coins += refund;
      const tname = city.layout[sellIdx].n;
      this.recordEvent(
        state,
        payer.player_id,
        'auto_sell',
        `🏚️ ${payer.player_name} 因城市幣不足，變賣「${tname}」換得 ${refund}💰`,
      );
    }

    const paid = Math.min(fee, payer.coins);
    payer.coins -= paid;
    owner.coins += paid;
    const msg = `💸 ${payer.player_name} 在「${tileName}」支付給 ${owner.player_name} 過路費 ${paid}💰`;
    this.recordEvent(state, payer.player_id, 'toll', msg);
    state.last_action = { type: 'toll', message: msg, paid };
  }

  getPublicState(roomCode: string): GameState {
    const state = this.loadGame(roomCode);
    const pub = JSON.parse(JSON.stringify(state)) as GameState;
    if (pub.pending_question) {
      delete pub.pending_question.correct_index;
      delete pub.pending_question.explanation;
    }
    if (pub.pending_duel) {
      delete pub.pending_duel.correct_index;
      delete pub.pending_duel.explanation;
    }
    return pub;
  }

  rollDice(roomCode: string, playerId: string, fixedSteps?: number | null): GameState {
    const state = this.loadGame(roomCode);
    const cp = this.requireTurn(state, playerId);
    if (state.phase !== 'wait_roll') {
      throw new GameError('目前不在擲骰階段', 400);
    }

    const validFixed =
      fixedSteps !== undefined &&
      fixedSteps !== null &&
      [1, 2, 3, 4, 5, 6].includes(Number(fixedSteps));
    const baseRoll = validFixed ? Number(fixedSteps) : Math.floor(Math.random() * 6) + 1;
    const extra = cp.extra_step_armed ? 1 : 0;
    cp.extra_step_armed = false;
    const steps = baseRoll + extra;
    state.last_dice = { player_id: playerId, dice: baseRoll, extra, total: steps };

    const oldPos = cp.pos;
    const passedStart = oldPos + steps >= 20;
    cp.pos = (oldPos + steps) % 20;
    if (passedStart) {
      const bonus = Number(this.economy.start_pass_bonus);
      cp.coins += bonus;
      this.recordEvent(
        state,
        playerId,
        'pass_start',
        `🏁 ${cp.player_name} 經過起點，領取 +${bonus}💰！`,
      );
    }

    const city = CITY_LAYOUTS[state.city_id];
    const tile = city.layout[cp.pos];
    const tileName = tile.n;
    const pIdx = state.current_turn_idx;
    const ow = state.owners[cp.pos];

    if (tile.t === 's') {
      const msg = `🏁 ${cp.player_name} 擲出 ${steps} 點抵達起點！`;
      this.recordEvent(state, playerId, 'land_start', msg);
      state.last_action = { type: 'start', message: msg };
      this.advanceTurn(state);
    } else if (tile.t === 'c') {
      if (ow.o >= 0 && ow.o !== pIdx) {
        const fee = Number(this.economy.fixed_toll_amount[String(ow.l)]);
        const ownerP = state.players[ow.o];
        if (cp.card === 'shield') {
          cp.card = null;
          const msg = `🛡️ ${cp.player_name} 觸發「免稅護盾卡」，抵銷了「${tileName}」過路費 ${fee}💰！`;
          this.recordEvent(state, playerId, 'card_shield', msg);
          state.last_action = { type: 'card', message: msg };
          this.advanceTurn(state);
        } else if (cp.char_id === 0 && cp.skill_uses_left > 0) {
          state.phase = 'wait_toll_choice';
          state.pending_toll = {
            tile_index: cp.pos,
            tile_name: tileName,
            owner_idx: ow.o,
            owner_name: ownerP.player_name,
            fee,
          };
          state.last_action = {
            type: 'toll_choice',
            message: `🐻 ${cp.player_name} 踩到 ${ownerP.player_name} 的「${tileName}」`,
          };
        } else {
          this.applyTollPayment(state, pIdx, ow.o, fee, tileName);
          this.advanceTurn(state);
        }
      } else if (ow.o === pIdx && ow.l >= 3) {
        const msg = `🏯 ${cp.player_name} 巡視自己的最高等級城堡「${tileName}」！`;
        this.recordEvent(state, playerId, 'max_castle', msg);
        state.last_action = { type: 'info', message: msg };
        this.advanceTurn(state);
      } else {
        const q = this.pickQuestion(state);
        const sec = Number(this.rules.answer_seconds) + (cp.char_id === 4 ? 5 : 0);
        state.phase = 'wait_question';
        state.pending_question = {
          ...q,
          tile_index: cp.pos,
          tile_name: tileName,
          is_upgrade: ow.o === pIdx,
          time_limit: sec,
        };
        state.last_action = {
          type: 'question',
          message: `📍 ${cp.player_name} 抵達「${tileName}」，開始答題！`,
        };
      }
    } else if (tile.t === 'e') {
      const ev = city.events[Math.floor(Math.random() * city.events.length)];
      const chosenNarrative = pickEventNarrative(ev);
      if (ev.type === 'choice' && ev.choices) {
        const discount = cp.char_id === 7 ? 0.8 : 1.0;
        const choices = ev.choices.map((chOpt) => {
          const cCopy: CityEventChoice = { ...chOpt };
          cCopy.cost = Math.round(chOpt.cost * discount);
          if (cCopy.coin_delta !== undefined && cCopy.coin_delta < 0) {
            cCopy.coin_delta = -cCopy.cost;
          }
          return cCopy;
        });
        state.phase = 'wait_event_choice';
        state.pending_event = { title: ev.title, desc: chosenNarrative, choices };
        state.last_action = {
          type: 'event_choice',
          title: ev.title,
          desc: chosenNarrative,
          message: `🎪 ${cp.player_name} 觸發「${ev.title}」`,
        };
      } else if (ev.type === 'instant') {
        let coinD = Number(ev.coin_delta ?? 0);
        let scoreD = Number(ev.score_delta ?? 0);
        if (cp.char_id === 1) {
          if (coinD > 0) coinD = Math.round(coinD * 1.2);
          if (scoreD > 0) scoreD = Math.round(scoreD * 1.2);
        }
        if (cp.char_id === 3 && coinD < 0) {
          coinD = -Math.round(Math.abs(coinD) * 0.85);
        }
        cp.coins = Math.max(0, cp.coins + coinD);
        cp.score += scoreD;
        const msg = `🎪 ${cp.player_name} 觸發「${ev.title}」（${coinD > 0 ? `+${coinD}💰 ` : ''}${scoreD > 0 ? `+${scoreD}⭐` : ''}）`;
        this.recordEvent(state, playerId, 'event_instant', `${msg} — ${chosenNarrative}`);
        state.last_action = {
          type: 'event_result',
          title: ev.title,
          desc: chosenNarrative,
          message: msg,
        };
        this.advanceTurn(state);
      } else {
        if (cp.char_id === 2 && cp.skill_uses_left > 0) {
          state.phase = 'wait_displacement_choice';
          state.pending_displacement = {
            title: ev.title,
            desc: chosenNarrative,
            type: ev.type,
            delta: Number(ev.delta ?? 0),
          };
          state.last_action = {
            type: 'displacement_choice',
            title: ev.title,
            desc: chosenNarrative,
            message: `🧭 ${cp.player_name} 遭遇「${ev.title}」`,
          };
        } else {
          this.applyDisplacement(
            state,
            cp,
            ev.type,
            Number(ev.delta ?? 0),
            ev.title,
            chosenNarrative,
          );
          this.advanceTurn(state);
        }
      }
    } else if (tile.t === 'f') {
      const opponents = state.players.filter((p: any, i) => i !== pIdx && !p.out);
      if (!cp.card && Math.random() < 0.45) {
        state.phase = 'wait_merchant';
        state.pending_merchant = { cost: 50, cards: Object.values(CARDS_META) };
        const msg = `🧳 ${cp.player_name} 遇見神秘旅商，可花費 50💰 抽取特殊道具卡！`;
        this.recordEvent(state, playerId, 'merchant', msg);
        state.last_action = { type: 'merchant', message: msg };
      } else if (opponents.length === 0) {
        cp.coins += 35;
        const msg = `🏗️ ${cp.player_name} 獲得觀光補助 +35💰`;
        this.recordEvent(state, playerId, 'chance', msg);
        state.last_action = { type: 'info', message: msg };
        this.advanceTurn(state);
      } else {
        const op = opponents[Math.floor(Math.random() * opponents.length)];
        const q = this.pickQuestion(state);
        state.phase = 'wait_duel';
        state.pending_duel = {
          ...q,
          challenger_id: cp.player_id,
          challenger_name: cp.player_name,
          opponent_id: op.player_id,
          opponent_name: op.player_name,
          answers: {},
          time_limit: Number(this.rules.duel_seconds),
        };
        const msg = `⚔️ ${cp.player_name} 與 ${op.player_name} 展開知識搶答對決！`;
        this.recordEvent(state, playerId, 'duel_start', msg);
        state.last_action = { type: 'duel', message: msg };
      }
    }

    this.setDeadline(state);
    state.seq += 1;
    this.persistState(state);
    return this.getPublicState(roomCode);
  }

  private applyDisplacement(
    state: GameState,
    cp: GamePlayerState,
    evType: string,
    delta: number,
    title: string,
    desc?: string,
  ): void {
    if (evType === 'to_start') {
      cp.pos = 0;
      const msg = `🏮 ${cp.player_name} 遭遇「${title}」，退回起點！`;
      this.recordEvent(state, cp.player_id, 'displacement', desc ? `${msg} — ${desc}` : msg);
      state.last_action = { type: 'event_result', title, desc, message: msg };
    } else {
      let d = delta;
      if (cp.char_id === 1 && d < 0) {
        d = Math.min(0, d + 1);
      }
      cp.pos = (cp.pos + 20 + d) % 20;
      const msg = `🚧 ${cp.player_name} 遭遇「${title}」，移動 ${d} 格！`;
      this.recordEvent(state, cp.player_id, 'displacement', desc ? `${msg} — ${desc}` : msg);
      state.last_action = { type: 'event_result', title, desc, message: msg };
    }
  }

  useSkill(roomCode: string, playerId: string): GameState {
    const state = this.loadGame(roomCode);
    const cp = this.requireTurn(state, playerId);
    if (cp.skill_uses_left <= 0) {
      throw new GameError('本局技能次數已用完或此角色為被動技能', 400);
    }

    const chId = cp.char_id;
    if (chId === 5 && state.phase === 'wait_roll') {
      if (cp.extra_step_armed) {
        throw new GameError('已啟用本次多走 1 步', 400);
      }
      cp.skill_uses_left -= 1;
      cp.extra_step_armed = true;
      const msg = `🚴 ${cp.player_name} 啟動「多走 1 步」技能！（剩餘 ${cp.skill_uses_left} 次）`;
      this.recordEvent(state, playerId, 'skill', msg);
      state.last_action = { type: 'skill', message: msg };
    } else if (chId === 6 && state.phase === 'wait_question' && state.pending_question) {
      const pq = state.pending_question;
      const wrongIndices = [0, 1, 2, 3].filter(
        (i) => i !== pq.correct_index && !pq.eliminated.includes(i),
      );
      if (wrongIndices.length === 0) {
        throw new GameError('沒有可排除的選項', 400);
      }
      cp.skill_uses_left -= 1;
      pq.eliminated.push(wrongIndices[Math.floor(Math.random() * wrongIndices.length)]);
      const msg = `🎀 ${cp.player_name} 使用「排除錯誤選項」技能！（剩餘 ${cp.skill_uses_left} 次）`;
      this.recordEvent(state, playerId, 'skill', msg);
      state.last_action = { type: 'skill', message: msg };
    } else if (chId === 0 && state.phase === 'wait_toll_choice' && state.pending_toll) {
      cp.skill_uses_left -= 1;
      const tname = state.pending_toll.tile_name;
      const msg = `🐻 ${cp.player_name} 發動「免除過路費」技能，免付「${tname}」過路費！（剩餘 ${cp.skill_uses_left} 次）`;
      this.recordEvent(state, playerId, 'skill', msg);
      state.last_action = { type: 'skill', message: msg };
      this.advanceTurn(state);
    } else if (chId === 2 && state.phase === 'wait_displacement_choice' && state.pending_displacement) {
      cp.skill_uses_left -= 1;
      const title = state.pending_displacement.title;
      const msg = `🧭 ${cp.player_name} 發動「免除位移」技能，抵擋了「${title}」！（剩餘 ${cp.skill_uses_left} 次）`;
      this.recordEvent(state, playerId, 'skill', msg);
      state.last_action = { type: 'skill', message: msg };
      this.advanceTurn(state);
    } else {
      throw new GameError('目前時機無法使用此角色技能', 400);
    }

    this.setDeadline(state);
    state.seq += 1;
    this.persistState(state);
    return this.getPublicState(roomCode);
  }

  resolveTollPay(roomCode: string, playerId: string): GameState {
    const state = this.loadGame(roomCode);
    this.requireTurn(state, playerId);
    if (state.phase !== 'wait_toll_choice' || !state.pending_toll) {
      throw new GameError('目前不在過路費選擇階段', 400);
    }
    const pt = state.pending_toll;
    this.applyTollPayment(state, state.current_turn_idx, pt.owner_idx, pt.fee, pt.tile_name);
    this.advanceTurn(state);
    this.setDeadline(state);
    state.seq += 1;
    this.persistState(state);
    return this.getPublicState(roomCode);
  }

  resolveDisplacementAccept(roomCode: string, playerId: string): GameState {
    const state = this.loadGame(roomCode);
    const cp = this.requireTurn(state, playerId);
    if (state.phase !== 'wait_displacement_choice' || !state.pending_displacement) {
      throw new GameError('目前不在位移事件選擇階段', 400);
    }
    const pd = state.pending_displacement;
    this.applyDisplacement(state, cp, pd.type, pd.delta, pd.title, pd.desc);
    this.advanceTurn(state);
    this.setDeadline(state);
    state.seq += 1;
    this.persistState(state);
    return this.getPublicState(roomCode);
  }

  submitAnswer(roomCode: string, playerId: string, answerIndex: number | null | undefined): GameState {
    const state = this.loadGame(roomCode);
    const cp = this.requireTurn(state, playerId);
    if (state.phase !== 'wait_question' || !state.pending_question) {
      throw new GameError('目前不在答題階段', 400);
    }

    const pq = state.pending_question;
    const isOk =
      answerIndex !== null &&
      answerIndex !== undefined &&
      Number(answerIndex) === pq.correct_index;
    const city = CITY_LAYOUTS[state.city_id];
    const basePrice = Number(city.layout[pq.tile_index]?.price || city.base_price);
    const pos = pq.tile_index;
    const ow = state.owners[pos];
    const correctTxt = pq.options[pq.correct_index ?? 0];

    this.recordAnswer(
      state,
      playerId,
      pq.tile_index,
      pq.tile_name,
      pq.q_idx,
      pq.prompt,
      pq.difficulty || 'medium',
      isOk,
      false,
    );

    if (isOk) {
      cp.streak += 1;
      const bonus = cp.streak >= 2 ? 10 : 0;
      const doubleNext = Boolean(cp.double_next);
      cp.double_next = false;
      const pts = doubleNext ? 20 : 10;
      cp.score += pts;
      cp.coins += 15 + bonus;
      const msg = `✅ ${cp.player_name} 在「${pq.tile_name}」答對${doubleNext ? '（知識加倍!）' : ''}！+${pts}⭐ +${15 + bonus}💰`;
      this.recordEvent(state, playerId, 'answer_ok', msg);

      if (ow.l < 3) {
        let cost: number;
        if (ow.o === -1) {
          cost = Math.round(basePrice * Number(this.economy.correct_answer_discount));
          state.phase = 'wait_buy';
        } else {
          const ratioKey = ow.l === 1 ? '1_to_2' : '2_to_3';
          cost = Math.round(basePrice * Number(this.economy.upgrade_cost_ratio[ratioKey]));
          state.phase = 'wait_upgrade';
        }
        state.pending_property = {
          tile_index: pos,
          tile_name: pq.tile_name,
          current_level: ow.l,
          next_level: ow.l + 1,
          cost,
          next_toll: Number(this.economy.fixed_toll_amount[String(ow.l + 1)]),
        };
        state.pending_question = null;
        state.last_action = {
          type: 'answer_result',
          ok: true,
          message: msg,
          difficulty: pq.difficulty || 'medium',
          correct_option: correctTxt,
          explanation: pq.explanation || '',
        };
      } else {
        state.last_action = {
          type: 'answer_result',
          ok: true,
          message: msg,
          difficulty: pq.difficulty || 'medium',
          correct_option: correctTxt,
          explanation: pq.explanation || '',
        };
        this.advanceTurn(state);
      }
    } else {
      cp.streak = 0;
      const msg = `❌ ${cp.player_name} 在「${pq.tile_name}」答錯了`;
      this.recordEvent(state, playerId, 'answer_wrong', msg);
      state.last_action = {
        type: 'answer_result',
        ok: false,
        message: msg,
        difficulty: pq.difficulty || 'medium',
        correct_option: correctTxt,
        explanation: pq.explanation || '',
      };
      this.advanceTurn(state);
    }

    this.setDeadline(state);
    state.seq += 1;
    this.persistState(state);
    return this.getPublicState(roomCode);
  }

  confirmProperty(roomCode: string, playerId: string, confirm: boolean): GameState {
    const state = this.loadGame(roomCode);
    const cp = this.requireTurn(state, playerId);
    if (
      (state.phase !== 'wait_buy' && state.phase !== 'wait_upgrade') ||
      !state.pending_property
    ) {
      throw new GameError('目前不在購地或升級階段', 400);
    }

    const pp = state.pending_property;
    const pos = pp.tile_index;
    const cost = Number(pp.cost);

    if (confirm) {
      if (cp.coins < cost) {
        throw new GameError('城市幣不足，無法購買或升級', 400);
      }
      cp.coins -= cost;
      state.owners[pos] = { o: state.current_turn_idx, l: pp.next_level };
      const act = pp.current_level > 0 ? '升級' : '買下';
      const msg = `🚩 ${cp.player_name} 花費 ${cost}💰 ${act}了「${pp.tile_name}」(Lv.${pp.next_level})！`;
      this.recordEvent(state, playerId, 'property', msg);
      state.last_action = { type: 'property', message: msg };
    } else {
      const msg = `💼 ${cp.player_name} 選擇保留現金，未建設「${pp.tile_name}」`;
      this.recordEvent(state, playerId, 'skip_property', msg);
      state.last_action = { type: 'info', message: msg };
    }

    this.advanceTurn(state);
    this.setDeadline(state);
    state.seq += 1;
    this.persistState(state);
    return this.getPublicState(roomCode);
  }

  chooseEvent(roomCode: string, playerId: string, choiceIndex: number): GameState {
    const state = this.loadGame(roomCode);
    const cp = this.requireTurn(state, playerId);
    if (state.phase !== 'wait_event_choice' || !state.pending_event) {
      throw new GameError('目前不在事件選擇階段', 400);
    }

    const pe = state.pending_event;
    const idx = Number(choiceIndex);
    if (!Number.isInteger(idx) || idx < 0 || idx >= pe.choices.length) {
      throw new GameError('無效的事件選項', 400);
    }
    const ch = pe.choices[idx];
    const cost = Number(ch.cost || 0);
    if (cp.coins < cost) {
      throw new GameError('城市幣不足', 400);
    }

    let msg: string;
    if (ch.gamble) {
      cp.coins -= cost;
      const win = Math.random() < 0.5;
      const reward = win ? ch.gamble[0] : ch.gamble[1];
      cp.coins += reward;
      msg = `🛍️ ${cp.player_name} 花費 ${cost}💰 抽福袋，${win ? `抽中大獎 +${reward}💰！` : '銘謝惠顧！'}`;
    } else {
      cp.coins = Math.max(0, cp.coins + Number(ch.coin_delta ?? 0));
      const scAdd = Number(ch.score ?? 0);
      cp.score += scAdd;
      msg = `🎪 ${cp.player_name} 選擇「${ch.label}」${scAdd > 0 ? `（+${scAdd}⭐）` : ''}`;
    }

    this.recordEvent(state, playerId, 'event_choice', msg);
    state.last_action = { type: 'event_result', title: pe.title, message: msg };
    this.advanceTurn(state);
    this.setDeadline(state);
    state.seq += 1;
    this.persistState(state);
    return this.getPublicState(roomCode);
  }

  submitDuelAnswer(
    roomCode: string,
    playerId: string,
    answerIndex: number | null | undefined,
  ): GameState {
    const state = this.loadGame(roomCode);
    if (state.phase !== 'wait_duel' || !state.pending_duel) {
      throw new GameError('目前沒有進行中的搶答對決', 400);
    }

    const pd = state.pending_duel;
    if (playerId !== pd.challenger_id && playerId !== pd.opponent_id) {
      throw new GameError('你不是本次搶答對決的參賽者', 403);
    }
    if (pd.answers[playerId]) {
      throw new GameError('你已經作答過本題，請等待對手', 409);
    }

    const isOk =
      answerIndex !== null &&
      answerIndex !== undefined &&
      Number(answerIndex) === pd.correct_index;
    pd.answers[playerId] = { ok: isOk, ts: Date.now() / 1000 };

    this.recordAnswer(
      state,
      playerId,
      5,
      '知識對決',
      pd.q_idx,
      pd.prompt,
      pd.difficulty || 'medium',
      isOk,
      true,
    );

    if (Object.keys(pd.answers).length >= 2) {
      const a1 = pd.answers[pd.challenger_id];
      const a2 = pd.answers[pd.opponent_id];
      const p1 = state.players.find((p) => p.player_id === pd.challenger_id)!;
      const p2 = state.players.find((p) => p.player_id === pd.opponent_id)!;

      let winner: GamePlayerState | null = null;
      if (a1.ok && a2.ok) {
        winner = a1.ts <= a2.ts ? p1 : p2;
      } else if (a1.ok) {
        winner = p1;
      } else if (a2.ok) {
        winner = p2;
      }

      let msg: string;
      if (winner) {
        winner.score += 25;
        winner.coins += 30;
        msg = `⚔️ 搶答對決結束！${winner.player_name} 搶先答對獲得 +25⭐ +30💰！`;
      } else {
        msg = '⚔️ 搶答對決雙方皆未答對，平手收場！';
      }
      this.recordEvent(state, winner ? winner.player_id : null, 'duel_end', msg);
      state.last_action = {
        type: 'duel_result',
        message: msg,
        correct_option: pd.options[pd.correct_index ?? 0],
        explanation: pd.explanation || '',
      };
      this.advanceTurn(state);
    }

    this.setDeadline(state);
    state.seq += 1;
    this.persistState(state);
    return this.getPublicState(roomCode);
  }

  rematch(roomCodeRaw: string, playerId: string): { ok: true; room_code: string } {
    const roomCode = roomCodeRaw.toUpperCase();
    const state = this.loadGame(roomCode);
    if (state.phase !== 'ended') {
      throw new GameError('對局尚未結束，無法發起再來一局', 400);
    }
    if (!state.players.some((p) => p.player_id === playerId)) {
      throw new GameError('你不在此對局中', 403);
    }
    // 已結束的對局狀態保留在快取中（與資料庫內容相同），新對局開始時會被覆蓋。

    const ts = Date.now() / 1000;
    enqueueWrite('rematch', async (db) => {
      const room = await db.get<{ room_id: number }>(
        'SELECT room_id FROM game_rooms WHERE room_code = ?',
        [roomCode],
      );
      if (!room) return;
      await db.transaction(async (tx) => {
        await tx.run(
          "UPDATE game_rooms SET room_status = 'waiting', last_active_at = ?, idle_warned = 0 WHERE room_id = ?",
          [ts, room.room_id],
        );
        await tx.run('UPDATE room_players SET is_ready = 0 WHERE room_id = ?', [room.room_id]);
      });
    });
    return { ok: true, room_code: roomCode };
  }

  resolveMerchant(roomCode: string, playerId: string, confirm: boolean): GameState {
    const state = this.loadGame(roomCode);
    const cp = this.requireTurn(state, playerId);
    if (state.phase !== 'wait_merchant' || !state.pending_merchant) {
      throw new GameError('目前不在旅商購買階段', 400);
    }
    const cost = Number(state.pending_merchant.cost || 50);
    if (confirm) {
      if (cp.coins < cost) {
        throw new GameError('城市幣不足，無法購買道具卡', 400);
      }
      cp.coins -= cost;
      const keys = Object.keys(CARDS_META) as Array<keyof typeof CARDS_META>;
      const cid = keys[Math.floor(Math.random() * keys.length)];
      cp.card = cid;
      const cinfo = CARDS_META[cid];
      const msg = `🧳 ${cp.player_name} 花費 ${cost}💰 購得【${cinfo.icon} ${cinfo.name}】！`;
      this.recordEvent(state, playerId, 'merchant_buy', msg);
      state.last_action = { type: 'card', message: msg };
    } else {
      const msg = `🧳 ${cp.player_name} 婉拒了神秘旅商，保留現金。`;
      this.recordEvent(state, playerId, 'merchant_skip', msg);
      state.last_action = { type: 'info', message: msg };
    }
    this.advanceTurn(state);
    this.setDeadline(state);
    state.seq += 1;
    this.persistState(state);
    return this.getPublicState(roomCode);
  }

  useCard(roomCode: string, playerId: string, targetPlayerId?: string | null): GameState {
    const state = this.loadGame(roomCode);
    const cp = this.requireTurn(state, playerId);
    if (state.phase !== 'wait_roll') {
      throw new GameError('只能在擲骰前使用道具卡', 400);
    }
    const cid = cp.card;
    if (!cid || !(cid in CARDS_META)) {
      throw new GameError('目前沒有可用的道具卡', 400);
    }
    if (cid === 'shield') {
      throw new GameError('免稅護盾卡會在踩到對手領地時自動觸發', 400);
    }
    const pIdx = state.current_turn_idx;
    if (cid === 'double') {
      cp.card = null;
      cp.double_next = true;
      const msg = `⚡ ${cp.player_name} 使用「知識加倍卡」，下次答對得分翻倍 (+20⭐)！`;
      this.recordEvent(state, playerId, 'card_double', msg);
      state.last_action = { type: 'card', message: msg };
    } else if (cid === 'snatch') {
      let enemyTiles = state.owners
        .map((o, i) => ({ idx: i, level: o.l, owner: o.o }))
        .filter((x) => x.owner >= 0 && x.owner !== pIdx && x.level > 0);
      if (enemyTiles.length === 0) {
        throw new GameError('場上目前沒有可搶奪的對手領地', 400);
      }
      if (targetPlayerId) {
        const tIdx = state.players.findIndex(
          (pl, idx) => pl.player_id === targetPlayerId && idx !== pIdx,
        );
        if (tIdx >= 0) {
          const filtered = enemyTiles.filter((t) => t.owner === tIdx);
          if (filtered.length > 0) {
            enemyTiles = filtered;
          }
        }
      }
      enemyTiles.sort((a, b) => a.level - b.level || a.idx - b.idx);
      const tileIdx = enemyTiles[0].idx;
      const oldOwnerName = state.players[state.owners[tileIdx].o].player_name;
      state.owners[tileIdx].o = pIdx;
      const tname = CITY_LAYOUTS[state.city_id].layout[tileIdx].n;
      cp.card = null;
      const msg = `🏴‍☠️ ${cp.player_name} 使用「地產搶奪卡」，從 ${oldOwnerName} 手中搶走「${tname}」！`;
      this.recordEvent(state, playerId, 'card_snatch', msg);
      state.last_action = { type: 'card', message: msg };
    }

    this.setDeadline(state);
    state.seq += 1;
    this.persistState(state);
    return this.getPublicState(roomCode);
  }

  async findActiveGameForPlayer(
    playerId: string,
  ): Promise<{ roomCode: string | null; game: GameState | null }> {
    if (!playerId) return { roomCode: null, game: null };

    const rows = await runExclusive(() =>
      getDb().all<{ game_id: number; state_json: string; room_code: string }>(
        `SELECT g.game_id, g.state_json, r.room_code
         FROM games g
         JOIN game_rooms r ON r.room_id = g.room_id
         WHERE g.game_status = 'playing' AND r.room_status = 'playing'
         ORDER BY g.game_id DESC`,
      ),
    );

    for (const row of rows) {
      // 記憶體快取中的狀態永遠是最新的；資料庫只用來找出「哪些房間正在對局」
      const key = this.cacheKey(row.room_code);
      const parsed = this.games.get(key) ?? this.parseStateRow(row);
      if (
        parsed &&
        parsed.phase !== 'ended' &&
        parsed.players.some((p) => p.player_id === playerId)
      ) {
        if (!this.games.has(key)) this.games.set(key, parsed);
        return { roomCode: row.room_code, game: this.getPublicState(row.room_code) };
      }
    }
    return { roomCode: null, game: null };
  }

  /** 電腦玩家行動：每次呼叫、每一局最多做一個動作 */
  private autoPlayers = new Set<string>();
  private waiting = new Map<string, { seq: number; since: number }>();

  setAuto(roomCode: string, playerId: string, enabled: boolean): GameState {
    const state = this.loadGame(roomCode);
    const key = `${state.room_code}|${playerId}`;
    if (enabled) this.autoPlayers.add(key);
    else this.autoPlayers.delete(key);
    this.waiting.delete(state.room_code);
    (state as any).auto_players = state.players
      .map((p) => p.player_id)
      .filter((id) => this.autoPlayers.has(`${state.room_code}|${id}`));
    state.seq += 1;
    return this.getPublicState(roomCode);
  }

  /** 回傳剛結束、尚未啟動結算倒數的對局（每局只回傳一次） */
  takeNewlyEnded(): { code: string; playerIds: string[] }[] {
    const prefix = `${getDbIdentity()}::`;
    const out: { code: string; playerIds: string[] }[] = [];
    for (const [key, st] of this.games) {
      if (!key.startsWith(prefix) || st.phase !== 'ended' || (st as any).end_handled) continue;
      (st as any).end_handled = true;
      out.push({ code: st.room_code, playerIds: st.players.map((p) => p.player_id) });
    }
    return out;
  }

  processBots(): GameState[] {
    const updated: GameState[] = [];
    const prefix = `${getDbIdentity()}::`;
    const isBotIn = (code: string, id: string) =>
      id.startsWith('bot:') || this.autoPlayers.has(`${code}|${id}`);
    for (const [key, cached] of this.games) {
      if (!key.startsWith(prefix) || cached.phase === 'ended') continue;
      const code = key.slice(prefix.length);
      const st = this.loadGame(code);
      const isBot = (id: string) => isBotIn(st.room_code, id);
      // 擲骰前閒置超過 10 秒 → 自動代打
      const w = this.waiting.get(st.room_code);
      if (!w || w.seq !== st.seq) {
        this.waiting.set(st.room_code, { seq: st.seq, since: Date.now() });
      } else if (st.phase === 'wait_roll' && Date.now() - w.since >= 10000) {
        const idle = this.curPlayer(st).player_id;
        if (!isBot(idle)) updated.push(this.setAuto(code, idle, true));
      }
      const guess = () => Math.floor(Math.random() * 4);
      try {
        if (st.phase === 'wait_duel' && st.pending_duel) {
          const pd = st.pending_duel;
          const bot = [pd.challenger_id, pd.opponent_id].find((id) => isBot(id) && !pd.answers[id]);
          if (bot) {
            this.submitDuelAnswer(code, bot, guess());
            updated.push(this.getPublicState(code));
          }
          continue;
        }
        const cp = this.curPlayer(st);
        const pid = cp.player_id;
        if (!isBot(pid)) continue;
        if (st.phase === 'wait_roll') {
          updated.push(this.rollDice(code, pid));
        } else if (st.phase === 'wait_question' && st.pending_question) {
          // 電腦答對率約 50%
          const c = st.pending_question.correct_index ?? 0;
          const right = Math.random() < 0.5 ? c : (c + 1 + Math.floor(Math.random() * 3)) % 4;
          updated.push(this.submitAnswer(code, pid, right));
        } else if (st.phase === 'wait_buy' || st.phase === 'wait_upgrade') {
          const cost = Number(st.pending_property?.cost ?? 0);
          updated.push(this.confirmProperty(code, pid, cp.coins >= cost));
        } else if (st.phase === 'wait_toll_choice') {
          updated.push(this.resolveTollPay(code, pid));
        } else if (st.phase === 'wait_displacement_choice') {
          updated.push(this.resolveDisplacementAccept(code, pid));
        } else if (st.phase === 'wait_event_choice' && st.pending_event) {
          const i = st.pending_event.choices.findIndex((c) => cp.coins >= c.cost);
          updated.push(this.chooseEvent(code, pid, Math.max(0, i)));
        } else if (st.phase === 'wait_merchant') {
          updated.push(this.resolveMerchant(code, pid, false));
        }
      } catch (err) {
        console.warn('Bot action failed:', err);
      }
    }
    return updated;
  }

  processTimeouts(now?: number): GameState[] {
    const ts = now ?? Date.now() / 1000;
    const updated: GameState[] = [];
    const prefix = `${getDbIdentity()}::`;
    const codes: string[] = [];
    for (const [key, st] of this.games) {
      if (key.startsWith(prefix) && st.phase !== 'ended') {
        codes.push(key.slice(prefix.length));
      }
    }

    for (const code of codes) {
      const st = this.loadGame(code);
      const ph = st.phase;
      const dl = st.phase_deadline;
      if (ph === 'ended' || !dl || ts < dl) continue;

      const cp = this.curPlayer(st);
      const pid = cp.player_id;
      try {
        if (ph === 'wait_roll') {
          updated.push(this.rollDice(code, pid));
        } else if (ph === 'wait_question') {
          updated.push(this.submitAnswer(code, pid, null));
        } else if (ph === 'wait_buy' || ph === 'wait_upgrade') {
          updated.push(this.confirmProperty(code, pid, false));
        } else if (ph === 'wait_toll_choice') {
          updated.push(this.resolveTollPay(code, pid));
        } else if (ph === 'wait_displacement_choice') {
          updated.push(this.resolveDisplacementAccept(code, pid));
        } else if (ph === 'wait_event_choice') {
          updated.push(this.chooseEvent(code, pid, 0));
        } else if (ph === 'wait_merchant') {
          updated.push(this.resolveMerchant(code, pid, false));
        } else if (ph === 'wait_duel' && st.pending_duel) {
          const pd = st.pending_duel;
          for (const uid of [pd.challenger_id, pd.opponent_id]) {
            if (!pd.answers[uid] && st.phase === 'wait_duel') {
              this.submitDuelAnswer(code, uid, null);
            }
          }
          updated.push(this.getPublicState(code));
        }
      } catch (err) {
        if (err instanceof GameError) {
          this.setDeadline(st, ts);
          this.persistState(st);
        }
      }
    }

    return updated;
  }
}
