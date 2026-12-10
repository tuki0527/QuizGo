import fs from 'fs';
import path from 'path';
import { DatabaseSync } from 'node:sqlite';

let dbInstance: DatabaseSync | null = null;
let currentDbPath: string | null = null;

export function getSqlitePath(): string {
  return process.env.QUIZGO_SQLITE_PATH || path.join(process.cwd(), 'quizgo.db');
}

export function getDb(): DatabaseSync {
  const targetPath = getSqlitePath();
  if (dbInstance && currentDbPath === targetPath) {
    return dbInstance;
  }
  if (dbInstance) {
    try {
      dbInstance.close();
    } catch {
      // ignore close errors
    }
  }
  if (targetPath !== ':memory:') {
    fs.mkdirSync(path.dirname(path.resolve(targetPath)), { recursive: true });
  }
  dbInstance = new DatabaseSync(targetPath);
  currentDbPath = targetPath;
  dbInstance.exec('PRAGMA journal_mode = WAL; PRAGMA busy_timeout = 5000;');
  initSchema(dbInstance);
  return dbInstance;
}

export function initSchema(db: DatabaseSync): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS app_meta (
      meta_key TEXT PRIMARY KEY,
      meta_value TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS users (
      user_id INTEGER PRIMARY KEY AUTOINCREMENT,
      username TEXT NOT NULL UNIQUE,
      password_hash TEXT NOT NULL,
      nickname TEXT NOT NULL,
      created_at REAL NOT NULL
    );
    CREATE TABLE IF NOT EXISTS game_rooms (
      room_id INTEGER PRIMARY KEY AUTOINCREMENT,
      room_code TEXT NOT NULL UNIQUE,
      host_player_id TEXT NOT NULL,
      selected_city INTEGER NOT NULL DEFAULT 0,
      room_status TEXT NOT NULL DEFAULT 'waiting',
      current_player_count INTEGER NOT NULL DEFAULT 1,
      max_players INTEGER NOT NULL DEFAULT 4,
      idle_warned INTEGER NOT NULL DEFAULT 0,
      insufficient_deadline REAL NULL,
      created_at REAL NOT NULL,
      last_active_at REAL NOT NULL
    );
    CREATE TABLE IF NOT EXISTS room_players (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      room_id INTEGER NOT NULL,
      player_id TEXT NOT NULL,
      player_name TEXT NOT NULL,
      selected_character INTEGER NULL,
      is_ready INTEGER NOT NULL DEFAULT 0,
      is_online INTEGER NOT NULL DEFAULT 1,
      is_host INTEGER NOT NULL DEFAULT 0,
      joined_at REAL NOT NULL,
      UNIQUE(room_id, player_id)
    );
    CREATE TABLE IF NOT EXISTS games (
      game_id INTEGER PRIMARY KEY AUTOINCREMENT,
      room_id INTEGER NOT NULL,
      city_id INTEGER NOT NULL,
      game_status TEXT NOT NULL DEFAULT 'playing',
      current_round INTEGER NOT NULL DEFAULT 1,
      current_player_id TEXT NULL,
      state_json TEXT NOT NULL,
      seq INTEGER NOT NULL DEFAULT 1,
      started_at REAL NOT NULL,
      ended_at REAL NULL
    );
    CREATE TABLE IF NOT EXISTS game_events (
      event_id INTEGER PRIMARY KEY AUTOINCREMENT,
      game_id INTEGER NOT NULL,
      player_id TEXT NULL,
      event_type TEXT NOT NULL,
      event_result TEXT NOT NULL,
      created_at REAL NOT NULL
    );
    CREATE TABLE IF NOT EXISTS game_results (
      result_id INTEGER PRIMARY KEY AUTOINCREMENT,
      game_id INTEGER NOT NULL,
      player_id TEXT NOT NULL,
      knowledge_points INTEGER NOT NULL,
      territory_points INTEGER NOT NULL,
      asset_points INTEGER NOT NULL,
      total_score INTEGER NOT NULL,
      rank_no INTEGER NOT NULL,
      title_name TEXT NULL,
      final_status TEXT NOT NULL DEFAULT 'finished'
    );
    CREATE TABLE IF NOT EXISTS answer_records (
      record_id INTEGER PRIMARY KEY AUTOINCREMENT,
      game_id INTEGER NOT NULL,
      room_code TEXT NOT NULL,
      city_id INTEGER NOT NULL,
      player_id TEXT NOT NULL,
      tile_index INTEGER NOT NULL,
      tile_name TEXT NOT NULL,
      question_idx INTEGER NOT NULL,
      question_prompt TEXT NOT NULL,
      difficulty TEXT NOT NULL,
      is_correct INTEGER NOT NULL,
      is_duel INTEGER NOT NULL DEFAULT 0,
      created_at REAL NOT NULL
    );
  `);
}

export function initDb(): void {
  getDb();
}
