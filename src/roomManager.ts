import { DbClient, getDb, runExclusive } from './db.js';
import { GameConfig, loadGameConfig, RoomPlayerRecord, RoomRecord } from './store.js';

const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

export class RoomError extends Error {
  statusCode: number;
  constructor(message: string, statusCode = 400) {
    super(message);
    this.message = message;
    this.statusCode = statusCode;
  }
}

export interface RoomPlayerView {
  player_id: string;
  player_name: string;
  selected_character: number | null;
  character_name: string | null;
  character_emoji: string | null;
  character_color: string | null;
  is_ready: boolean;
  is_online: boolean;
  is_host: boolean;
  joined_at: number;
}

export interface RoomStateView {
  room_id: number;
  room_code: string;
  host_player_id: string;
  selected_city: number;
  city_name: string;
  room_status: string;
  current_player_count: number;
  min_players: number;
  max_players: number;
  city_locked: boolean;
  all_ready: boolean;
  can_start: boolean;
  fill_bots: boolean;
  idle_warned: boolean;
  idle_remaining_seconds: number;
  insufficient_deadline: number | null;
  insufficient_remaining_seconds: number | null;
  players: RoomPlayerView[];
  occupied_characters: Record<number, string>;
}

export interface StartedGamePayload {
  game_id: number;
  room_code: string;
  city_id: number;
  round: number;
  max_rounds: number;
  turn_order: string[];
  current_turn_idx: number;
  players: Array<{
    player_id: string;
    player_name: string;
    char_id: number;
    pos: number;
    coins: number;
    score: number;
    is_host: boolean;
  }>;
}

export interface TimerEvent {
  type: 'room_idle_warning' | 'room_closed';
  room_code: string;
  reason?: string;
  message: string;
}

function mapRoomRow(row: Record<string, unknown>): RoomRecord {
  return {
    room_id: Number(row.room_id),
    room_code: String(row.room_code),
    host_player_id: String(row.host_player_id),
    selected_city: Number(row.selected_city),
    room_status: String(row.room_status) as RoomRecord['room_status'],
    current_player_count: Number(row.current_player_count),
    max_players: Number(row.max_players),
    idle_warned: Number(row.idle_warned),
    insufficient_deadline:
      row.insufficient_deadline === null || row.insufficient_deadline === undefined
        ? null
        : Number(row.insufficient_deadline),
    created_at: Number(row.created_at),
    last_active_at: Number(row.last_active_at),
  };
}

function mapRoomPlayerRow(row: Record<string, unknown>): RoomPlayerRecord {
  return {
    id: Number(row.id),
    room_id: Number(row.room_id),
    player_id: String(row.player_id),
    player_name: String(row.player_name),
    selected_character:
      row.selected_character === null || row.selected_character === undefined
        ? null
        : Number(row.selected_character),
    is_ready: Number(row.is_ready),
    is_online: Number(row.is_online),
    is_host: Number(row.is_host),
    joined_at: Number(row.joined_at),
  };
}

export class RoomManager {
  gameConfig: GameConfig;
  rules: GameConfig['configurable_rules'];
  characters: GameConfig['characters'];
  cities: GameConfig['cities'];

  // 開啟「電腦遞補」的房號（僅存記憶體，伺服器重啟後需重新勾選）
  private botFillRooms = new Set<string>();

  constructor() {
    this.gameConfig = loadGameConfig();
    this.rules = this.gameConfig.configurable_rules;
    this.characters = this.gameConfig.characters;
    this.cities = this.gameConfig.cities;
  }

  private async generateUniqueCode(db: DbClient): Promise<string> {
    for (let attempt = 0; attempt < 30; attempt++) {
      let code = '';
      for (let i = 0; i < 6; i++) {
        code += CODE_ALPHABET[Math.floor(Math.random() * CODE_ALPHABET.length)];
      }
      if (!(await db.get('SELECT 1 AS found FROM game_rooms WHERE room_code = ?', [code]))) {
        return code;
      }
    }
    throw new RoomError('無法產生唯一房號，請稍後再試', 500);
  }

  private async getRoomRow(roomCode: string, db: DbClient = getDb()): Promise<RoomRecord | undefined> {
    const row = await db.get('SELECT * FROM game_rooms WHERE room_code = ?', [
      (roomCode || '').trim().toUpperCase(),
    ]);
    return row ? mapRoomRow(row) : undefined;
  }

  private async getRoomPlayers(roomId: number, db: DbClient = getDb()): Promise<RoomPlayerRecord[]> {
    const rows = await db.all(
      'SELECT * FROM room_players WHERE room_id = ? ORDER BY joined_at ASC, id ASC',
      [roomId],
    );
    return rows.map(mapRoomPlayerRow);
  }

  private buildRoomState(room: RoomRecord, players: RoomPlayerRecord[], now?: number): RoomStateView {
    const ts = now ?? Date.now() / 1000;
    const minP = Number(this.rules.min_players);
    const maxP = Number(room.max_players);
    const idleDissolve = Number(this.rules.room_idle_dissolve_seconds);
    const cityLocked = players.some((p) => Boolean(p.is_ready));
    const allReady =
      players.length >= minP &&
      players.every((p) => Boolean(p.is_ready) && p.selected_character !== null);

    const occupied: Record<number, string> = {};
    for (const p of players) {
      if (p.selected_character !== null) {
        occupied[p.selected_character] = p.player_id;
      }
    }

    const idleElapsed = Math.max(0, ts - Number(room.last_active_at));
    const idleRemaining = Math.max(0, Math.round(idleDissolve - idleElapsed));
    let insuffRemaining: number | null = null;
    if (room.insufficient_deadline !== null) {
      insuffRemaining = Math.max(0, Math.round(Number(room.insufficient_deadline) - ts));
    }

    const formattedPlayers: RoomPlayerView[] = players.map((p) => {
      const charObj =
        p.selected_character !== null &&
        p.selected_character >= 0 &&
        p.selected_character < this.characters.length
          ? this.characters[p.selected_character]
          : null;
      return {
        player_id: p.player_id,
        player_name: p.player_name,
        selected_character: p.selected_character,
        character_name: charObj ? charObj.name : null,
        character_emoji: charObj ? charObj.emoji : null,
        character_color: charObj ? charObj.color : null,
        is_ready: Boolean(p.is_ready),
        is_online: Boolean(p.is_online),
        is_host: Boolean(p.is_host),
        joined_at: p.joined_at,
      };
    });

    return {
      room_id: room.room_id,
      room_code: room.room_code,
      fill_bots: this.botFillRooms.has(room.room_code),
      host_player_id: room.host_player_id,
      selected_city: Number(room.selected_city),
      city_name: this.cities[Number(room.selected_city)]?.name || '臺北市',
      room_status: room.room_status,
      current_player_count: players.length,
      min_players: minP,
      max_players: maxP,
      city_locked: cityLocked,
      all_ready: allReady,
      can_start: allReady && room.room_status === 'waiting',
      idle_warned: Boolean(room.idle_warned),
      idle_remaining_seconds: idleRemaining,
      insufficient_deadline: room.insufficient_deadline,
      insufficient_remaining_seconds: insuffRemaining,
      players: formattedPlayers,
      occupied_characters: occupied,
    };
  }

  createRoom(
    playerId: string,
    playerNameRaw: string,
    selectedCity = 0,
    selectedCharacter: number | null = null,
    now?: number,
  ): Promise<RoomStateView> {
    const playerName = (playerNameRaw || '').trim() || '冒險旅人';
    if (!Number.isInteger(selectedCity) || selectedCity < 0 || selectedCity >= this.cities.length) {
      return Promise.reject(new RoomError('無效的城市編號'));
    }
    if (selectedCharacter !== null && selectedCharacter !== undefined) {
      if (
        !Number.isInteger(selectedCharacter) ||
        selectedCharacter < 0 ||
        selectedCharacter >= this.characters.length
      ) {
        return Promise.reject(new RoomError('無效的角色編號'));
      }
    }

    return runExclusive(async () => {
      const db = getDb();
      const ts = now ?? Date.now() / 1000;
      const maxP = Number(this.rules.max_players);
      const code = await this.generateUniqueCode(db);
      const cleanName = playerName.slice(0, 32);

      const roomId = await db.transaction(async (tx) => {
        const newRoomId = await tx.insert(
          `INSERT INTO game_rooms
           (room_code, host_player_id, selected_city, room_status, current_player_count, max_players, idle_warned, insufficient_deadline, created_at, last_active_at)
           VALUES (?, ?, ?, 'waiting', 1, ?, 0, NULL, ?, ?)`,
          [code, playerId, selectedCity, maxP, ts, ts],
        );
        await tx.run(
          `INSERT INTO room_players
           (room_id, player_id, player_name, selected_character, is_ready, is_online, is_host, joined_at)
           VALUES (?, ?, ?, ?, 0, 1, 1, ?)`,
          [newRoomId, playerId, cleanName, selectedCharacter ?? null, ts],
        );
        return newRoomId;
      });

      const room = (await this.getRoomRow(code))!;
      const players = await this.getRoomPlayers(roomId);
      return this.buildRoomState(room, players, ts);
    });
  }

  getRoomState(roomCode: string, now?: number): Promise<RoomStateView> {
    return runExclusive(async () => {
      const ts = now ?? Date.now() / 1000;
      const room = await this.getRoomRow(roomCode);
      if (!room) {
        throw new RoomError('找不到此房間，請確認房號是否正確', 404);
      }
      const players = await this.getRoomPlayers(room.room_id);
      return this.buildRoomState(room, players, ts);
    });
  }

  joinRoom(roomCode: string, playerId: string, playerNameRaw: string, now?: number): Promise<RoomStateView> {
    return runExclusive(async () => {
      const playerName = ((playerNameRaw || '').trim() || '冒險旅人').slice(0, 32);
      const ts = now ?? Date.now() / 1000;
      const db = getDb();
      const room = await this.getRoomRow(roomCode);
      if (!room) {
        throw new RoomError('找不到此房間，請確認房號或邀請連結', 404);
      }
      if (room.room_status === 'closed') {
        throw new RoomError('此房間已解散或關閉', 410);
      }

      const playersList = await this.getRoomPlayers(room.room_id);
      const existing = playersList.find((p) => p.player_id === playerId);

      if (existing) {
        await db.run('UPDATE room_players SET is_online = 1, player_name = ? WHERE id = ?', [
          playerName,
          existing.id,
        ]);
        await db.run('UPDATE game_rooms SET last_active_at = ?, idle_warned = 0 WHERE room_id = ?', [
          ts,
          room.room_id,
        ]);
      } else {
        if (room.room_status !== 'waiting') {
          throw new RoomError('遊戲已開始，不允許新玩家中途加入', 403);
        }
        if (playersList.length >= Number(room.max_players)) {
          throw new RoomError('房間人數已滿（最多 4 位玩家）', 403);
        }

        await db.transaction(async (tx) => {
          await tx.run(
            `INSERT INTO room_players
             (room_id, player_id, player_name, selected_character, is_ready, is_online, is_host, joined_at)
             VALUES (?, ?, ?, NULL, 0, 1, 0, ?)`,
            [room.room_id, playerId, playerName, ts],
          );

          const newCount = playersList.length + 1;
          const newInsuff =
            newCount >= Number(this.rules.min_players) ? null : room.insufficient_deadline;
          await tx.run(
            `UPDATE game_rooms
             SET current_player_count = ?, insufficient_deadline = ?, last_active_at = ?, idle_warned = 0
             WHERE room_id = ?`,
            [newCount, newInsuff, ts, room.room_id],
          );
        });
      }

      const refreshedRoom = (await this.getRoomRow(room.room_code))!;
      return this.buildRoomState(
        refreshedRoom,
        await this.getRoomPlayers(refreshedRoom.room_id),
        ts,
      );
    });
  }

  markPlayerOnline(roomCode: string, playerId: string): Promise<RoomStateView | null> {
    return runExclusive(async () => {
      const db = getDb();
      const room = await this.getRoomRow(roomCode);
      if (!room) return null;
      await db.run('UPDATE room_players SET is_online = 1 WHERE room_id = ? AND player_id = ?', [
        room.room_id,
        playerId,
      ]);
      return this.buildRoomState(room, await this.getRoomPlayers(room.room_id));
    });
  }

  selectCharacter(roomCode: string, playerId: string, charId: number, now?: number): Promise<RoomStateView> {
    if (!Number.isInteger(charId) || charId < 0 || charId >= this.characters.length) {
      return Promise.reject(new RoomError('無效的角色編號'));
    }
    return runExclusive(async () => {
      const ts = now ?? Date.now() / 1000;
      const db = getDb();
      const room = await this.getRoomRow(roomCode);
      if (!room || room.room_status !== 'waiting') {
        throw new RoomError('房間目前無法變更角色', 400);
      }
      const players = await this.getRoomPlayers(room.room_id);
      const me = players.find((p) => p.player_id === playerId);
      if (!me) {
        throw new RoomError('你不在此房間中', 404);
      }
      const conflict = players.find(
        (p) => p.player_id !== playerId && p.selected_character === charId,
      );
      if (conflict) {
        throw new RoomError(
          `「${this.characters[charId].name}」已被 ${conflict.player_name} 選擇，請換其他角色`,
          409,
        );
      }

      await db.run('UPDATE room_players SET selected_character = ? WHERE id = ?', [charId, me.id]);
      await db.run('UPDATE game_rooms SET last_active_at = ?, idle_warned = 0 WHERE room_id = ?', [
        ts,
        room.room_id,
      ]);

      const refreshed = (await this.getRoomRow(room.room_code))!;
      return this.buildRoomState(refreshed, await this.getRoomPlayers(room.room_id), ts);
    });
  }

  setReady(roomCode: string, playerId: string, isReady: boolean, now?: number): Promise<RoomStateView> {
    return runExclusive(async () => {
      const ts = now ?? Date.now() / 1000;
      const db = getDb();
      const room = await this.getRoomRow(roomCode);
      if (!room || room.room_status !== 'waiting') {
        throw new RoomError('房間目前無法變更準備狀態', 400);
      }
      const players = await this.getRoomPlayers(room.room_id);
      const me = players.find((p) => p.player_id === playerId);
      if (!me) {
        throw new RoomError('你不在此房間中', 404);
      }
      if (isReady && me.selected_character === null) {
        throw new RoomError('請先選擇一位角色後再按下準備', 400);
      }

      await db.run('UPDATE room_players SET is_ready = ? WHERE id = ?', [isReady ? 1 : 0, me.id]);
      await db.run('UPDATE game_rooms SET last_active_at = ?, idle_warned = 0 WHERE room_id = ?', [
        ts,
        room.room_id,
      ]);

      const refreshed = (await this.getRoomRow(room.room_code))!;
      return this.buildRoomState(refreshed, await this.getRoomPlayers(room.room_id), ts);
    });
  }

  /** 滿員倒數結束：補上未選的角色並設為準備，回傳房主 ID */
  readyAllIfFull(roomCode: string): Promise<string | null> {
    return runExclusive(async () => {
      const db = getDb();
      const room = await this.getRoomRow(roomCode);
      if (!room || room.room_status !== 'waiting') return null;
      const players = await this.getRoomPlayers(room.room_id);
      if (players.length < Number(room.max_players)) return null;
      const used = new Set(players.map((p) => p.selected_character));
      for (const p of players) {
        let c = p.selected_character;
        if (c === null) {
          c = this.characters.findIndex((_, i) => !used.has(i));
          used.add(c);
        }
        await db.run('UPDATE room_players SET selected_character = ?, is_ready = 1 WHERE id = ?', [c, p.id]);
      }
      return room.host_player_id;
    });
  }

  setFillBots(roomCode: string, playerId: string, enabled: boolean): Promise<RoomStateView> {
    return runExclusive(async () => {
      const db = getDb();
      const room = await this.getRoomRow(roomCode);
      if (!room || room.room_status !== 'waiting') {
        throw new RoomError('房間目前無法變更設定', 400);
      }
      if (room.host_player_id !== playerId) {
        throw new RoomError('僅房主可以設定電腦遞補', 403);
      }
      if (enabled) this.botFillRooms.add(room.room_code);
      else this.botFillRooms.delete(room.room_code);
      // 規則改變後，所有人需重新按準備
      await db.run('UPDATE room_players SET is_ready = 0 WHERE room_id = ?', [room.room_id]);
      await db.run('UPDATE game_rooms SET last_active_at = ?, idle_warned = 0 WHERE room_id = ?', [
        Date.now() / 1000,
        room.room_id,
      ]);
      return this.buildRoomState(room, await this.getRoomPlayers(room.room_id));
    });
  }

  selectCity(roomCode: string, playerId: string, cityId: number, now?: number): Promise<RoomStateView> {
    if (!Number.isInteger(cityId) || cityId < 0 || cityId >= this.cities.length) {
      return Promise.reject(new RoomError('無效的城市編號'));
    }
    return runExclusive(async () => {
      const ts = now ?? Date.now() / 1000;
      const db = getDb();
      const room = await this.getRoomRow(roomCode);
      if (!room || room.room_status !== 'waiting') {
        throw new RoomError('房間目前無法切換城市', 400);
      }
      if (room.host_player_id !== playerId) {
        throw new RoomError('僅房主可以選擇冒險城市', 403);
      }
      const players = await this.getRoomPlayers(room.room_id);
      if (players.some((p) => Boolean(p.is_ready))) {
        throw new RoomError('已有玩家按下準備，需全員取消準備後才可更換城市', 409);
      }

      await db.run(
        'UPDATE game_rooms SET selected_city = ?, last_active_at = ?, idle_warned = 0 WHERE room_id = ?',
        [cityId, ts, room.room_id],
      );

      const refreshed = (await this.getRoomRow(room.room_code))!;
      return this.buildRoomState(refreshed, players, ts);
    });
  }

  touchInvite(roomCode: string, playerId: string, now?: number): Promise<RoomStateView> {
    return runExclusive(async () => {
      const ts = now ?? Date.now() / 1000;
      const db = getDb();
      const room = await this.getRoomRow(roomCode);
      if (!room || room.room_status !== 'waiting') {
        throw new RoomError('房間不存在或已開始', 400);
      }
      const players = await this.getRoomPlayers(room.room_id);
      if (!players.some((p) => p.player_id === playerId)) {
        throw new RoomError('你不在此房間中', 404);
      }
      await db.run('UPDATE game_rooms SET last_active_at = ?, idle_warned = 0 WHERE room_id = ?', [
        ts,
        room.room_id,
      ]);
      const refreshed = (await this.getRoomRow(room.room_code))!;
      return this.buildRoomState(refreshed, players, ts);
    });
  }

  leaveRoom(
    roomCode: string,
    playerId: string,
    now?: number,
  ): Promise<{ room: RoomStateView | null; notice: string | null }> {
    return runExclusive(async () => {
      const ts = now ?? Date.now() / 1000;
      const db = getDb();
      const room = await this.getRoomRow(roomCode);
      if (!room) {
        return { room: null, notice: null };
      }
      const players = await this.getRoomPlayers(room.room_id);
      const leaving = players.find((p) => p.player_id === playerId);
      if (!leaving) {
        return { room: this.buildRoomState(room, players, ts), notice: null };
      }

      const remaining = players.filter((p) => p.player_id !== playerId);

      if (remaining.length === 0) {
        await db.transaction(async (tx) => {
          await tx.run('DELETE FROM room_players WHERE id = ?', [leaving.id]);
          await tx.run(
            "UPDATE game_rooms SET room_status = 'closed', current_player_count = 0, last_active_at = ? WHERE room_id = ?",
            [ts, room.room_id],
          );
        });
        const closedRoom = (await this.getRoomRow(room.room_code))!;
        return {
          room: this.buildRoomState(closedRoom, [], ts),
          notice: '所有玩家已離開，房間已關閉',
        };
      }

      let notice: string | null = null;
      await db.transaction(async (tx) => {
        await tx.run('DELETE FROM room_players WHERE id = ?', [leaving.id]);

        let newHostId = room.host_player_id;
        if (Boolean(leaving.is_host) || room.host_player_id === playerId) {
          const onlineCandidates = remaining.filter((p) => Boolean(p.is_online));
          const newHost = onlineCandidates.length > 0 ? onlineCandidates[0] : remaining[0];
          newHostId = newHost.player_id;
          await tx.run('UPDATE room_players SET is_host = 0 WHERE room_id = ?', [room.room_id]);
          await tx.run('UPDATE room_players SET is_host = 1 WHERE id = ?', [newHost.id]);
          notice = `原房主已離開，房主已自動轉交給 ${newHost.player_name}`;
        }

        let insuffDeadline = room.insufficient_deadline;
        if (room.room_status === 'waiting' && remaining.length < Number(this.rules.min_players)) {
          if (insuffDeadline === null) {
            insuffDeadline = ts + Number(this.rules.insufficient_player_countdown_seconds);
          }
        } else {
          insuffDeadline = null;
        }

        await tx.run(
          `UPDATE game_rooms
           SET host_player_id = ?, current_player_count = ?, insufficient_deadline = ?, last_active_at = ?, idle_warned = 0
           WHERE room_id = ?`,
          [newHostId, remaining.length, insuffDeadline, ts, room.room_id],
        );
      });

      const refreshed = (await this.getRoomRow(room.room_code))!;
      return {
        room: this.buildRoomState(refreshed, await this.getRoomPlayers(room.room_id), ts),
        notice,
      };
    });
  }

  handleDisconnect(
    roomCode: string,
    playerId: string,
    now?: number,
  ): Promise<{ room: RoomStateView | null; notice: string | null }> {
    return runExclusive(async () => {
      const ts = now ?? Date.now() / 1000;
      const db = getDb();
      const room = await this.getRoomRow(roomCode);
      if (!room || room.room_status === 'closed') {
        return { room: null, notice: null };
      }
      const players = await this.getRoomPlayers(room.room_id);
      const me = players.find((p) => p.player_id === playerId);
      if (!me) {
        return { room: null, notice: null };
      }

      await db.run('UPDATE room_players SET is_online = 0 WHERE id = ?', [me.id]);

      let notice: string | null = null;
      if (room.host_player_id === playerId) {
        const othersOnline = players.filter(
          (p) => p.player_id !== playerId && Boolean(p.is_online),
        );
        if (othersOnline.length > 0) {
          const newHost = othersOnline[0];
          await db.transaction(async (tx) => {
            await tx.run('UPDATE room_players SET is_host = 0 WHERE id = ?', [me.id]);
            await tx.run('UPDATE room_players SET is_host = 1 WHERE id = ?', [newHost.id]);
            await tx.run('UPDATE game_rooms SET host_player_id = ? WHERE room_id = ?', [
              newHost.player_id,
              room.room_id,
            ]);
          });
          notice = `原房主斷線，房主已自動轉交給 ${newHost.player_name}`;
        }
      }

      if (room.room_status !== 'waiting' && !notice) {
        return { room: null, notice: null };
      }

      const refreshed = (await this.getRoomRow(room.room_code))!;
      return {
        room: this.buildRoomState(refreshed, await this.getRoomPlayers(room.room_id), ts),
        notice,
      };
    });
  }

  startGame(
    roomCode: string,
    playerId: string,
    now?: number,
  ): Promise<{ room: RoomStateView; gameState: StartedGamePayload }> {
    return runExclusive(async () => {
      const ts = now ?? Date.now() / 1000;
      const db = getDb();
      const room = await this.getRoomRow(roomCode);
      if (!room) {
        throw new RoomError('找不到此房間', 404);
      }
      if (room.room_status !== 'waiting') {
        throw new RoomError('遊戲已經開始或房間已關閉', 400);
      }
      if (room.host_player_id !== playerId) {
        throw new RoomError('僅房主可以開始遊戲', 403);
      }
      const players = await this.getRoomPlayers(room.room_id);
      if (players.length < Number(this.rules.min_players)) {
        throw new RoomError(`至少需要 ${this.rules.min_players} 位真人玩家才能開始遊戲`, 400);
      }
      if (players.some((p) => p.selected_character === null || !p.is_ready)) {
        throw new RoomError('需所有玩家皆選擇角色並按下「準備」才可開始遊戲', 400);
      }

      const cityId = Number(room.selected_city);
      const initialState = {
        room_code: room.room_code,
        city_id: cityId,
        round: 1,
        max_rounds: Number(this.rules.max_rounds),
        turn_order: players.map((p) => p.player_id),
        current_turn_idx: 0,
        players: players.map((p) => ({
          player_id: p.player_id,
          player_name: p.player_name,
          char_id: p.selected_character as number,
          pos: 0,
          coins: Number(this.gameConfig.economy.initial_coins),
          score: 0,
          is_host: Boolean(p.is_host),
        })),
      };

      if (this.botFillRooms.has(room.room_code)) {
        const used = new Set(initialState.players.map((p) => p.char_id));
        const names = ['電腦小安', '電腦小美', '電腦阿豪'];
        for (let n = 0; initialState.players.length < Number(room.max_players); n++) {
          const charId = this.characters.findIndex((_, i) => !used.has(i));
          used.add(charId);
          const botId = `bot:${n + 1}`;
          initialState.players.push({
            player_id: botId,
            player_name: names[n],
            char_id: charId,
            pos: 0,
            coins: Number(this.gameConfig.economy.initial_coins),
            score: 0,
            is_host: false,
          });
          initialState.turn_order.push(botId);
        }
      }

      const gameId = await db.transaction(async (tx) => {
        await tx.run(
          "UPDATE game_rooms SET room_status = 'playing', insufficient_deadline = NULL, last_active_at = ? WHERE room_id = ?",
          [ts, room.room_id],
        );
        return tx.insert(
          `INSERT INTO games
           (room_id, city_id, game_status, current_round, current_player_id, state_json, seq, started_at, ended_at)
           VALUES (?, ?, 'playing', 1, ?, ?, 1, ?, NULL)`,
          [room.room_id, cityId, players[0].player_id, JSON.stringify(initialState), ts],
        );
      });

      const refreshedRoom = (await this.getRoomRow(room.room_code))!;
      return {
        room: this.buildRoomState(refreshedRoom, players, ts),
        gameState: { game_id: gameId, ...initialState },
      };
    });
  }

  tickTimers(now?: number): Promise<TimerEvent[]> {
    return runExclusive(async () => {
      const ts = now ?? Date.now() / 1000;
      const db = getDb();
      const events: TimerEvent[] = [];
      const idleWarn = Number(this.rules.room_idle_warn_seconds);
      const idleDissolve = Number(this.rules.room_idle_dissolve_seconds);

      const rows = await db.all("SELECT * FROM game_rooms WHERE room_status = 'waiting'");

      for (const raw of rows) {
        const room = mapRoomRow(raw);
        const code = room.room_code;

        if (room.insufficient_deadline !== null && ts >= Number(room.insufficient_deadline)) {
          await db.run("UPDATE game_rooms SET room_status = 'closed' WHERE room_id = ?", [
            room.room_id,
          ]);
          events.push({
            type: 'room_closed',
            room_code: code,
            reason: 'insufficient_players',
            message: '人數不足等待倒數結束，房間已自動關閉。',
          });
          continue;
        }

        const elapsed = ts - Number(room.last_active_at);
        if (elapsed >= idleDissolve) {
          await db.run("UPDATE game_rooms SET room_status = 'closed' WHERE room_id = ?", [
            room.room_id,
          ]);
          events.push({
            type: 'room_closed',
            room_code: code,
            reason: 'idle_timeout',
            message: '房間已連續閒置超過 10 分鐘，系統已自動解散房間。',
          });
        } else if (!Boolean(room.idle_warned) && elapsed >= idleWarn) {
          await db.run('UPDATE game_rooms SET idle_warned = 1 WHERE room_id = ?', [room.room_id]);
          events.push({
            type: 'room_idle_warning',
            room_code: code,
            message: '房間將於 1 分鐘後自動解散。',
          });
        }
      }

      return events;
    });
  }
}
