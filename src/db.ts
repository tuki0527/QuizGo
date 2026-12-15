import fs from 'fs';
import path from 'path';
import { AsyncLocalStorage } from 'node:async_hooks';
import { DatabaseSync } from 'node:sqlite';

/**
 * QuizGo 資料庫存取層
 *
 * 支援兩種後端，依環境變數自動選擇：
 *   - AZURE_SQL_CONNECTION_STRING 有設定 → Azure SQL Database（mssql 套件）
 *   - 沒有設定                         → 本機 SQLite（node:sqlite，路徑由 QUIZGO_SQLITE_PATH 決定）
 *
 * 所有 SQL 一律使用 `?` 當參數佔位符，Azure SQL 會自動轉成 @p0、@p1…。
 *
 * 為了保留原本同步 SQLite 版本「一個操作做完才換下一個」的行為，
 * 所有資料庫操作都透過 runExclusive() 依序排隊執行（單一伺服器程序內）。
 */

export type SqlParam = string | number | null;
export type DbDialect = 'sqlite' | 'mssql';

export interface DbClient {
  readonly dialect: DbDialect;
  get<T = Record<string, unknown>>(sql: string, params?: SqlParam[]): Promise<T | undefined>;
  all<T = Record<string, unknown>>(sql: string, params?: SqlParam[]): Promise<T[]>;
  run(sql: string, params?: SqlParam[]): Promise<{ changes: number }>;
  /** 執行 INSERT 並回傳自動遞增的新主鍵值 */
  insert(sql: string, params?: SqlParam[]): Promise<number>;
  /** 在交易中執行 fn；fn 內的讀寫都必須使用傳入的 tx */
  transaction<T>(fn: (tx: DbClient) => Promise<T>): Promise<T>;
  close(): Promise<void>;
}

// ---------------------------------------------------------------------------
// 依序執行（取代原本同步 SQLite 天然的原子性）
// ---------------------------------------------------------------------------

const lockContext = new AsyncLocalStorage<boolean>();
let chain: Promise<unknown> = Promise.resolve();

/**
 * 讓 fn 獨占資料庫執行：前一個操作完成後才開始。
 * 已經在 runExclusive 內部時（重入）直接執行，避免自己等自己。
 */
export function runExclusive<T>(fn: () => Promise<T>): Promise<T> {
  if (lockContext.getStore()) {
    return fn();
  }
  const task = chain.then(() => lockContext.run(true, fn));
  chain = task.catch(() => undefined);
  return task;
}

/**
 * 背景寫入：排到佇列尾端，不等待結果（遊戲引擎的紀錄與狀態保存使用）。
 * 之後排進來的 runExclusive 讀取一定會看到這筆寫入。
 */
export function enqueueWrite(label: string, fn: (db: DbClient) => Promise<unknown>): void {
  const task = chain.then(() =>
    lockContext.run(true, async () => {
      await fn(getDb());
    }),
  );
  chain = task.catch((err) => {
    console.error(`[db] 背景寫入失敗（${label}）：`, err);
  });
}

/** 等待目前佇列中的所有寫入完成 */
export function flushWrites(): Promise<void> {
  return runExclusive(async () => undefined);
}

// ---------------------------------------------------------------------------
// SQLite 後端
// ---------------------------------------------------------------------------

class SqliteClient implements DbClient {
  readonly dialect = 'sqlite' as const;
  private inTx = false;

  constructor(private readonly db: DatabaseSync) {}

  async get<T>(sql: string, params: SqlParam[] = []): Promise<T | undefined> {
    return this.db.prepare(sql).get(...params) as T | undefined;
  }

  async all<T>(sql: string, params: SqlParam[] = []): Promise<T[]> {
    return this.db.prepare(sql).all(...params) as T[];
  }

  async run(sql: string, params: SqlParam[] = []): Promise<{ changes: number }> {
    const res = this.db.prepare(sql).run(...params);
    return { changes: Number(res.changes) };
  }

  async insert(sql: string, params: SqlParam[] = []): Promise<number> {
    const res = this.db.prepare(sql).run(...params);
    return Number(res.lastInsertRowid);
  }

  async transaction<T>(fn: (tx: DbClient) => Promise<T>): Promise<T> {
    if (this.inTx) return fn(this);
    this.db.exec('BEGIN IMMEDIATE');
    this.inTx = true;
    try {
      const result = await fn(this);
      this.db.exec('COMMIT');
      return result;
    } catch (err) {
      this.db.exec('ROLLBACK');
      throw err;
    } finally {
      this.inTx = false;
    }
  }

  async close(): Promise<void> {
    this.db.close();
  }

  exec(sql: string): void {
    this.db.exec(sql);
  }
}

// ---------------------------------------------------------------------------
// Azure SQL（mssql）後端
// ---------------------------------------------------------------------------

/* eslint-disable @typescript-eslint/no-explicit-any */
function toNamedParams(sql: string): string {
  let i = 0;
  return sql.replace(/\?/g, () => `@p${i++}`);
}

class MssqlClient implements DbClient {
  readonly dialect = 'mssql' as const;

  constructor(
    private readonly mssql: any,
    private readonly pool: any,
    private readonly tx: any = null,
  ) {}

  private request(params: SqlParam[]): any {
    const req = new this.mssql.Request(this.tx ?? this.pool);
    params.forEach((value, idx) => {
      req.input(`p${idx}`, value);
    });
    return req;
  }

  async get<T>(sql: string, params: SqlParam[] = []): Promise<T | undefined> {
    const res = await this.request(params).query(toNamedParams(sql));
    return (res.recordset && res.recordset[0]) as T | undefined;
  }

  async all<T>(sql: string, params: SqlParam[] = []): Promise<T[]> {
    const res = await this.request(params).query(toNamedParams(sql));
    return (res.recordset || []) as T[];
  }

  async run(sql: string, params: SqlParam[] = []): Promise<{ changes: number }> {
    const res = await this.request(params).query(toNamedParams(sql));
    const affected = Array.isArray(res.rowsAffected)
      ? res.rowsAffected.reduce((a: number, b: number) => a + b, 0)
      : 0;
    return { changes: affected };
  }

  async insert(sql: string, params: SqlParam[] = []): Promise<number> {
    const res = await this.request(params).query(
      `${toNamedParams(sql)};\nSELECT CAST(SCOPE_IDENTITY() AS INT) AS new_id;`,
    );
    const row = res.recordset && res.recordset[0];
    if (!row || row.new_id === null || row.new_id === undefined) {
      throw new Error('無法取得新增資料的 ID（SCOPE_IDENTITY 為空）');
    }
    return Number(row.new_id);
  }

  async transaction<T>(fn: (tx: DbClient) => Promise<T>): Promise<T> {
    if (this.tx) return fn(this);
    const tx = new this.mssql.Transaction(this.pool);
    await tx.begin();
    try {
      const result = await fn(new MssqlClient(this.mssql, this.pool, tx));
      await tx.commit();
      return result;
    } catch (err) {
      try {
        await tx.rollback();
      } catch {
        // 交易可能已被伺服器中止，忽略回滾錯誤
      }
      throw err;
    }
  }

  async close(): Promise<void> {
    await this.pool.close();
  }

  async exec(sql: string): Promise<void> {
    await new this.mssql.Request(this.pool).batch(sql);
  }
}
/* eslint-enable @typescript-eslint/no-explicit-any */

// ---------------------------------------------------------------------------
// 連線管理
// ---------------------------------------------------------------------------

let client: DbClient | null = null;
let clientIdentity: string | null = null;

export function getSqlitePath(): string {
  return process.env.QUIZGO_SQLITE_PATH || path.join(process.cwd(), 'quizgo.db');
}

function getAzureConnectionString(): string {
  return (process.env.AZURE_SQL_CONNECTION_STRING || '').trim();
}

/** 目前設定的資料庫識別字串（用來區分快取） */
export function getDbIdentity(): string {
  const conn = getAzureConnectionString();
  if (conn) {
    // 不把密碼放進識別字串
    return `mssql::${conn.replace(/(password|pwd)\s*=[^;]*/gi, '')}`;
  }
  return `sqlite::${getSqlitePath()}`;
}

export function getDbDialect(): DbDialect {
  return getAzureConnectionString() ? 'mssql' : 'sqlite';
}

/** 取得已初始化的資料庫連線（必須先呼叫 await initDb()） */
export function getDb(): DbClient {
  if (!client || clientIdentity !== getDbIdentity()) {
    throw new Error('資料庫尚未初始化，請先呼叫 await initDb()');
  }
  return client;
}

/** 建立連線並自動建立資料表；設定改變時會重新連線 */
export async function initDb(): Promise<DbClient> {
  const identity = getDbIdentity();
  if (client && clientIdentity === identity) {
    return client;
  }
  if (client) {
    try {
      await client.close();
    } catch {
      // ignore close errors
    }
    client = null;
    clientIdentity = null;
  }

  const conn = getAzureConnectionString();
  if (conn) {
    if (/\{your_password\}/i.test(conn)) {
      throw new Error(
        'AZURE_SQL_CONNECTION_STRING 裡還是 {your_password}，請換成建立 SQL 伺服器時設定的密碼',
      );
    }
    // Portal 給的 ADO.NET 字串是「Server=tcp:xxx.database.windows.net,1433」，去掉 tcp: 前綴
    const normalized = conn.replace(/(^|;)\s*(server|data source)\s*=\s*tcp:/i, '$1$2=');
    const mod = await import('mssql');
    const mssql = mod.default ?? mod;
    const pool = new mssql.ConnectionPool(normalized);
    try {
      await pool.connect();
    } catch (err) {
      console.error(
        '[db] 無法連線 Azure SQL。請確認：(1) 連接字串的帳號密碼正確 ' +
          '(2) SQL 伺服器「網路」已勾選「允許 Azure 服務和資源存取此伺服器」 ' +
          '(3) 資料庫名稱（Initial Catalog）正確',
      );
      throw err;
    }
    const c = new MssqlClient(mssql, pool);
    await c.exec(MSSQL_SCHEMA);
    client = c;
    console.log('[db] 已連線 Azure SQL Database');
  } else {
    const targetPath = getSqlitePath();
    if (targetPath !== ':memory:') {
      fs.mkdirSync(path.dirname(path.resolve(targetPath)), { recursive: true });
    }
    const raw = new DatabaseSync(targetPath);
    raw.exec('PRAGMA journal_mode = WAL; PRAGMA busy_timeout = 5000;');
    const c = new SqliteClient(raw);
    c.exec(SQLITE_SCHEMA);
    client = c;
    console.log(`[db] 已開啟 SQLite：${targetPath}`);
  }
  clientIdentity = identity;
  return client;
}

/** 等待背景寫入完成後關閉連線 */
export async function closeDb(): Promise<void> {
  await flushWrites();
  if (client) {
    await client.close();
    client = null;
    clientIdentity = null;
  }
}

// ---------------------------------------------------------------------------
// 資料表定義
// ---------------------------------------------------------------------------

const SQLITE_SCHEMA = `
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
`;

// Azure SQL（T-SQL）版本：欄位與 SQLite 版一一對應
//   INTEGER PRIMARY KEY AUTOINCREMENT → INT IDENTITY(1,1) PRIMARY KEY
//   TEXT → NVARCHAR(n)（需要索引／唯一的欄位）或 NVARCHAR(MAX)
//   REAL → FLOAT
const MSSQL_SCHEMA = `
IF OBJECT_ID(N'dbo.app_meta', N'U') IS NULL
CREATE TABLE dbo.app_meta (
  meta_key NVARCHAR(100) NOT NULL PRIMARY KEY,
  meta_value NVARCHAR(MAX) NOT NULL
);

IF OBJECT_ID(N'dbo.users', N'U') IS NULL
CREATE TABLE dbo.users (
  user_id INT IDENTITY(1,1) NOT NULL PRIMARY KEY,
  username NVARCHAR(64) NOT NULL UNIQUE,
  password_hash NVARCHAR(255) NOT NULL,
  nickname NVARCHAR(64) NOT NULL,
  created_at FLOAT NOT NULL
);

IF OBJECT_ID(N'dbo.game_rooms', N'U') IS NULL
CREATE TABLE dbo.game_rooms (
  room_id INT IDENTITY(1,1) NOT NULL PRIMARY KEY,
  room_code NVARCHAR(16) NOT NULL UNIQUE,
  host_player_id NVARCHAR(200) NOT NULL,
  selected_city INT NOT NULL DEFAULT 0,
  room_status NVARCHAR(16) NOT NULL DEFAULT 'waiting',
  current_player_count INT NOT NULL DEFAULT 1,
  max_players INT NOT NULL DEFAULT 4,
  idle_warned INT NOT NULL DEFAULT 0,
  insufficient_deadline FLOAT NULL,
  created_at FLOAT NOT NULL,
  last_active_at FLOAT NOT NULL
);

IF OBJECT_ID(N'dbo.room_players', N'U') IS NULL
CREATE TABLE dbo.room_players (
  id INT IDENTITY(1,1) NOT NULL PRIMARY KEY,
  room_id INT NOT NULL,
  player_id NVARCHAR(200) NOT NULL,
  player_name NVARCHAR(64) NOT NULL,
  selected_character INT NULL,
  is_ready INT NOT NULL DEFAULT 0,
  is_online INT NOT NULL DEFAULT 1,
  is_host INT NOT NULL DEFAULT 0,
  joined_at FLOAT NOT NULL,
  CONSTRAINT UQ_room_players_room_player UNIQUE (room_id, player_id)
);

IF OBJECT_ID(N'dbo.games', N'U') IS NULL
CREATE TABLE dbo.games (
  game_id INT IDENTITY(1,1) NOT NULL PRIMARY KEY,
  room_id INT NOT NULL,
  city_id INT NOT NULL,
  game_status NVARCHAR(16) NOT NULL DEFAULT 'playing',
  current_round INT NOT NULL DEFAULT 1,
  current_player_id NVARCHAR(200) NULL,
  state_json NVARCHAR(MAX) NOT NULL,
  seq INT NOT NULL DEFAULT 1,
  started_at FLOAT NOT NULL,
  ended_at FLOAT NULL
);

IF OBJECT_ID(N'dbo.game_events', N'U') IS NULL
CREATE TABLE dbo.game_events (
  event_id INT IDENTITY(1,1) NOT NULL PRIMARY KEY,
  game_id INT NOT NULL,
  player_id NVARCHAR(200) NULL,
  event_type NVARCHAR(64) NOT NULL,
  event_result NVARCHAR(MAX) NOT NULL,
  created_at FLOAT NOT NULL
);

IF OBJECT_ID(N'dbo.game_results', N'U') IS NULL
CREATE TABLE dbo.game_results (
  result_id INT IDENTITY(1,1) NOT NULL PRIMARY KEY,
  game_id INT NOT NULL,
  player_id NVARCHAR(200) NOT NULL,
  knowledge_points INT NOT NULL,
  territory_points INT NOT NULL,
  asset_points INT NOT NULL,
  total_score INT NOT NULL,
  rank_no INT NOT NULL,
  title_name NVARCHAR(64) NULL,
  final_status NVARCHAR(16) NOT NULL DEFAULT 'finished'
);

IF OBJECT_ID(N'dbo.answer_records', N'U') IS NULL
CREATE TABLE dbo.answer_records (
  record_id INT IDENTITY(1,1) NOT NULL PRIMARY KEY,
  game_id INT NOT NULL,
  room_code NVARCHAR(16) NOT NULL,
  city_id INT NOT NULL,
  player_id NVARCHAR(200) NOT NULL,
  tile_index INT NOT NULL,
  tile_name NVARCHAR(100) NOT NULL,
  question_idx INT NOT NULL,
  question_prompt NVARCHAR(MAX) NOT NULL,
  difficulty NVARCHAR(16) NOT NULL,
  is_correct INT NOT NULL,
  is_duel INT NOT NULL DEFAULT 0,
  created_at FLOAT NOT NULL
);

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'IX_games_room_id')
  CREATE INDEX IX_games_room_id ON dbo.games (room_id);
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'IX_game_results_player_id')
  CREATE INDEX IX_game_results_player_id ON dbo.game_results (player_id);
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'IX_answer_records_player_id')
  CREATE INDEX IX_answer_records_player_id ON dbo.answer_records (player_id);
`;
