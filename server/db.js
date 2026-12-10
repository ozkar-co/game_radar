import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import initSqlJs from 'sql.js';
import bcrypt from 'bcryptjs';

const require = createRequire(import.meta.url);
const __dirname = path.dirname(fileURLToPath(import.meta.url));
export const ROOT = path.resolve(__dirname, '..');
export const DATA_DIR = path.join(ROOT, 'data');
const DB_PATH = path.join(DATA_DIR, 'radar.db');

/** @type {SqlJsDb | null} */
let db = null;

export function getDb() {
  if (!db) throw new Error('DB no inicializada');
  return db;
}

export function withTransaction(fn) {
  return getDb().transaction(fn)();
}

export async function initDb() {
  fs.mkdirSync(DATA_DIR, { recursive: true });

  const sqlJsDir = path.dirname(require.resolve('sql.js'));
  const SQL = await initSqlJs({
    locateFile: (file) => path.join(sqlJsDir, file),
  });

  const fileBuf = fs.existsSync(DB_PATH) ? fs.readFileSync(DB_PATH) : null;
  const raw = fileBuf ? new SQL.Database(fileBuf) : new SQL.Database();
  db = new SqlJsDb(raw, DB_PATH);

  db.exec('PRAGMA foreign_keys = ON');
  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      username TEXT NOT NULL UNIQUE COLLATE NOCASE,
      password_hash TEXT NOT NULL,
      display_name TEXT NOT NULL,
      is_superadmin INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS games (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      title TEXT NOT NULL,
      platform TEXT NOT NULL CHECK (platform IN ('switch1', 'switch2')),
      cover_path TEXT,
      owner_user_id INTEGER REFERENCES users(id),
      assigned_at TEXT,
      original_owner_user_id INTEGER REFERENCES users(id),
      created_by INTEGER NOT NULL REFERENCES users(id),
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS ownership_history (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      game_id INTEGER NOT NULL REFERENCES games(id) ON DELETE CASCADE,
      owner_user_id INTEGER NOT NULL REFERENCES users(id),
      assigned_by INTEGER NOT NULL REFERENCES users(id),
      assigned_at TEXT NOT NULL DEFAULT (datetime('now')),
      kind TEXT NOT NULL DEFAULT 'possession'
    );

    CREATE INDEX IF NOT EXISTS idx_games_owner ON games(owner_user_id);
    CREATE INDEX IF NOT EXISTS idx_games_title ON games(title);
    CREATE INDEX IF NOT EXISTS idx_history_game ON ownership_history(game_id, id);
  `);

  migrateSchema();
  bootstrapAdmin();
  db.persist();
  return db;
}

function tableHasColumn(table, column) {
  const cols = db.prepare(`PRAGMA table_info(${table})`).all();
  return cols.some((c) => c.name === column);
}

function migrateSchema() {
  if (!tableHasColumn('games', 'original_owner_user_id')) {
    db.exec(
      'ALTER TABLE games ADD COLUMN original_owner_user_id INTEGER REFERENCES users(id)'
    );
  }
  if (!tableHasColumn('ownership_history', 'kind')) {
    db.exec(
      "ALTER TABLE ownership_history ADD COLUMN kind TEXT NOT NULL DEFAULT 'possession'"
    );
  }
}

function bootstrapAdmin() {
  const count = db.prepare('SELECT COUNT(*) AS n FROM users').get()?.n ?? 0;
  if (count > 0) return;

  const username = process.env.ADMIN_USERNAME;
  const password = process.env.ADMIN_PASSWORD;
  const displayName = process.env.ADMIN_DISPLAY_NAME || username;

  if (!username || !password) {
    throw new Error('DB vacía: define ADMIN_USERNAME y ADMIN_PASSWORD en .env');
  }

  const passwordHash = bcrypt.hashSync(password, 10);
  db.prepare(
    `INSERT INTO users (username, password_hash, display_name, is_superadmin)
     VALUES (?, ?, ?, 1)`
  ).run(username, passwordHash, displayName);

  console.log(`Super Admin creado: ${username}`);
}

export function publicUser(row) {
  if (!row) return null;
  return {
    id: row.id,
    username: row.username,
    displayName: row.display_name,
    isSuperadmin: !!row.is_superadmin,
  };
}

/** Thin better-sqlite3-like API over sql.js (no native addon). */
class SqlJsDb {
  constructor(raw, filePath) {
    this.raw = raw;
    this.filePath = filePath;
    this._txDepth = 0;
  }

  persist() {
    if (this._txDepth > 0) return;
    const data = this.raw.export();
    fs.writeFileSync(this.filePath, Buffer.from(data));
  }

  exec(sql) {
    this.raw.exec(sql);
    this.persist();
  }

  prepare(sql) {
    const self = this;
    return {
      get(...params) {
        const stmt = self.raw.prepare(sql);
        try {
          if (params.length) stmt.bind(params);
          if (!stmt.step()) return undefined;
          return stmt.getAsObject();
        } finally {
          stmt.free();
        }
      },
      all(...params) {
        const stmt = self.raw.prepare(sql);
        const rows = [];
        try {
          if (params.length) stmt.bind(params);
          while (stmt.step()) rows.push(stmt.getAsObject());
          return rows;
        } finally {
          stmt.free();
        }
      },
      run(...params) {
        self.raw.run(sql, params);
        const changes = self.raw.getRowsModified();
        const idStmt = self.raw.prepare('SELECT last_insert_rowid() AS id');
        let lastInsertRowid = 0;
        try {
          if (idStmt.step()) {
            lastInsertRowid = Number(idStmt.getAsObject().id) || 0;
          }
        } finally {
          idStmt.free();
        }
        self.persist();
        return { changes, lastInsertRowid };
      },
    };
  }

  transaction(fn) {
    return () => {
      this.raw.run('BEGIN');
      this._txDepth++;
      try {
        const result = fn();
        this.raw.run('COMMIT');
        this._txDepth--;
        this.persist();
        return result;
      } catch (err) {
        try {
          this.raw.run('ROLLBACK');
        } catch {
          /* ignore */
        }
        this._txDepth = Math.max(0, this._txDepth - 1);
        throw err;
      }
    };
  }
}
