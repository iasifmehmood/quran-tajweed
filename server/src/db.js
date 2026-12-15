import { DatabaseSync } from 'node:sqlite';
import fs from 'node:fs';
import path from 'node:path';

export const DATA_DIR = process.env.DATA_DIR || path.resolve(import.meta.dirname, '../../data');
export const DB_PATH = process.env.DB_PATH || path.join(DATA_DIR, 'words.db');
export const XLSX_PATH =
  process.env.XLSX_PATH || path.join(DATA_DIR, 'Comparative Study of Words Database.xlsx');

const SCHEMA = `
CREATE TABLE IF NOT EXISTS meta (
  key   TEXT PRIMARY KEY,
  value TEXT
);

-- One row per numbered word group ("Serial#" row in the sheet).
-- Text columns hold the cell text exactly as Excel displays it.
CREATE TABLE IF NOT EXISTS groups (
  id            INTEGER PRIMARY KEY,
  serial        TEXT,
  word_english  TEXT,
  word_urdu     TEXT,
  assigned_to   TEXT,
  date_assigned TEXT,
  sheet_row     INTEGER NOT NULL,
  english_norm  TEXT,
  urdu_norm     TEXT
);

-- One row per Arabic word row inside a group.
CREATE TABLE IF NOT EXISTS words (
  id               INTEGER PRIMARY KEY,
  group_id         INTEGER NOT NULL REFERENCES groups(id),
  position         INTEGER NOT NULL,
  sheet_row        INTEGER NOT NULL,
  arabic           TEXT,
  root             TEXT,
  reference        TEXT,
  translation_urdu TEXT,
  translation_eng  TEXT,
  raw_json         TEXT NOT NULL,   -- every non-empty cell A..Z of the row, verbatim
  arabic_norm      TEXT,
  root_norm        TEXT,
  refs_norm        TEXT,            -- ",2:67,3:4," for exact reference lookups
  trans_norm       TEXT
);

CREATE INDEX IF NOT EXISTS idx_words_group ON words(group_id, position);
`;

// Adds a column to an existing database created before the column existed.
function ensureColumn(db, table, column, type) {
  const cols = db.prepare(`PRAGMA table_info(${table})`).all();
  if (!cols.some((c) => c.name === column)) db.exec(`ALTER TABLE ${table} ADD COLUMN ${column} ${type}`);
}

// Replacing the data discards manual edits, so if any exist keep a copy of
// the database first (data/backups/words-<time>.db).
export function backupEditedDb(db) {
  const edited =
    db.prepare('SELECT (SELECT COUNT(*) FROM groups WHERE edited_at IS NOT NULL) + (SELECT COUNT(*) FROM words WHERE edited_at IS NOT NULL) AS n').get().n;
  if (!edited) return null;
  db.exec('PRAGMA wal_checkpoint(TRUNCATE);');
  const dir = path.join(DATA_DIR, 'backups');
  fs.mkdirSync(dir, { recursive: true });
  const file = path.join(dir, `words-${new Date().toISOString().replace(/[:.]/g, '-')}.db`);
  fs.copyFileSync(DB_PATH, file);
  return file;
}

export function openDb() {
  fs.mkdirSync(path.dirname(DB_PATH), { recursive: true });
  const db = new DatabaseSync(DB_PATH);
  db.exec('PRAGMA journal_mode = WAL;');
  db.exec(SCHEMA);
  // ISO timestamp of the last manual edit; NULL when never edited.
  ensureColumn(db, 'groups', 'edited_at', 'TEXT');
  ensureColumn(db, 'words', 'edited_at', 'TEXT');
  return db;
}
