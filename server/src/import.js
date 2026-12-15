// Imports the "Comparative Study of Words Database" workbook into SQLite.
//
// The spreadsheet is the source of truth. Every value is stored exactly as
// Excel displays it, including inconsistencies; only the separate *_norm
// columns are normalized, and only for searching.
//
// Usage: node src/import.js [--force]
//   Without --force it only re-imports when the xlsx is newer than the last import.

import fs from 'node:fs';
import path from 'node:path';
import ExcelJS from 'exceljs';
import { openDb, XLSX_PATH, backupEditedDb } from './db.js';
import { cellText } from './cellText.js';
import { normalizeArabic, normalizeRoot, extractRefs } from './normalize.js';

const COL = {
  serial: 1, english: 2, urdu: 3, arabic: 4, root: 5,
  reference: 6, assignedTo: 7, date: 8, transUrdu: 9, transEng: 10,
};
const WORD_COLS = [COL.arabic, COL.root, COL.reference, COL.transUrdu, COL.transEng];
const LAST_COL = 26;

export const EXPECTED_HEADERS = [
  'Serial#', 'Word English', 'Word Urdu', 'Arabic Words', 'Root',
  'Reference', 'Assigned to', 'Date Assigned', 'Translation Urdu', 'Translation English',
];

export class WorkbookError extends Error {}

// A merged range repeats the master's value in every cell through exceljs.
// Only the top-left cell really holds the value, so slaves read as empty.
function ownText(cell) {
  if (cell.isMerged && cell.master && cell.master.address !== cell.address) return null;
  return cellText(cell);
}

const isBlank = (t) => t == null || t === '';
const headerKey = (t) => String(t ?? '').replace(/\s+/g, ' ').trim().toLowerCase();

/**
 * Reads a workbook (file path or Buffer) into word groups without touching
 * the database. Throws WorkbookError if it is not in the expected layout.
 */
export async function parseWorkbook(source) {
  const wb = new ExcelJS.Workbook();
  try {
    if (Buffer.isBuffer(source)) await wb.xlsx.load(source);
    else await wb.xlsx.readFile(source);
  } catch {
    throw new WorkbookError('The file could not be read as an Excel (.xlsx) workbook.');
  }
  const ws = wb.worksheets[0];
  if (!ws) throw new WorkbookError('The workbook has no sheets.');

  const header = ws.getRow(1);
  const wrong = EXPECTED_HEADERS
    .map((name, i) => ({ name, col: String.fromCharCode(65 + i), found: ownText(header.getCell(i + 1)) }))
    .filter((h) => headerKey(h.found) !== headerKey(h.name));
  if (wrong.length) {
    throw new WorkbookError(
      `The first sheet's header row does not match the database layout. ` +
        wrong.map((h) => `Column ${h.col} should be "${h.name}" but is "${h.found ?? ''}"`).join('; ') + '.',
    );
  }

  const groups = [];
  let current = null;

  for (let r = 2; r <= ws.rowCount; r++) {
    const row = ws.getRow(r);
    const text = {};
    const raw = {};
    for (let c = 1; c <= LAST_COL; c++) {
      const cell = row.getCell(c);
      const t = ownText(cell);
      text[c] = t;
      if (!isBlank(t)) raw[cell.address.replace(/\d+$/, '')] = t;
    }
    if (Object.keys(raw).length === 0) continue;

    if (!isBlank(text[COL.serial])) {
      current = {
        sheetRow: r,
        serial: text[COL.serial],
        english: text[COL.english],
        urdu: text[COL.urdu],
        assignedTo: text[COL.assignedTo],
        date: text[COL.date],
        words: [],
      };
      groups.push(current);
    } else if (!current) {
      // Data before the first numbered row: keep it in an unnumbered group.
      current = { sheetRow: r, serial: null, english: null, urdu: null, assignedTo: null, date: null, words: [] };
      groups.push(current);
    } else {
      // Group-level columns filled on a continuation row are kept on the
      // group if the group's own cell is empty; either way raw_json keeps them.
      for (const [key, c] of [['english', COL.english], ['urdu', COL.urdu], ['assignedTo', COL.assignedTo], ['date', COL.date]]) {
        if (isBlank(current[key]) && !isBlank(text[c])) current[key] = text[c];
      }
    }

    // Any row with content becomes a word row, even if only extra columns are
    // filled, so nothing in the sheet is dropped.
    const hasWordData = WORD_COLS.some((c) => !isBlank(text[c]));
    const hasExtra = Object.keys(raw).some((k) => !['A', 'B', 'C', 'G', 'H'].includes(k));
    if (hasWordData || hasExtra) {
      current.words.push({
        sheetRow: r,
        arabic: text[COL.arabic],
        root: text[COL.root],
        reference: text[COL.reference],
        transUrdu: text[COL.transUrdu],
        transEng: text[COL.transEng],
        raw,
      });
    }
  }

  if (!groups.length) throw new WorkbookError('The workbook contains no word groups.');
  const words = groups.reduce((n, g) => n + g.words.length, 0);
  return { groups, counts: { groups: groups.length, words } };
}

/**
 * Replaces all groups and words with the parsed workbook in one transaction:
 * either the whole new data set is saved, or the old data stays untouched.
 */
export function replaceData(db, parsed, { mtime, sourceFile }) {
  const saved = backupEditedDb(db);
  if (saved) console.log(`Manual edits exist; database copy saved to ${saved} before replacing the data.`);
  db.exec('BEGIN');
  try {
    db.exec('DELETE FROM words; DELETE FROM groups;');
    const insG = db.prepare(`INSERT INTO groups
      (serial, word_english, word_urdu, assigned_to, date_assigned, sheet_row, english_norm, urdu_norm)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)`);
    const insW = db.prepare(`INSERT INTO words
      (group_id, position, sheet_row, arabic, root, reference, translation_urdu, translation_eng,
       raw_json, arabic_norm, root_norm, refs_norm, trans_norm)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`);

    for (const g of parsed.groups) {
      const { lastInsertRowid: gid } = insG.run(
        g.serial, g.english, g.urdu, g.assignedTo, g.date, g.sheetRow,
        normalizeArabic(g.english), normalizeArabic(g.urdu),
      );
      g.words.forEach((w, i) => {
        const refs = extractRefs(w.reference);
        insW.run(
          gid, i, w.sheetRow, w.arabic, w.root, w.reference, w.transUrdu, w.transEng,
          JSON.stringify(w.raw),
          normalizeArabic(w.arabic), normalizeRoot(w.root),
          refs.length ? `,${refs.join(',')},` : '',
          normalizeArabic(`${w.transUrdu ?? ''} ${w.transEng ?? ''}`),
        );
      });
    }

    const setMeta = db.prepare('INSERT OR REPLACE INTO meta (key, value) VALUES (?, ?)');
    setMeta.run('xlsx_mtime', mtime);
    setMeta.run('imported_at', new Date().toISOString());
    setMeta.run('source_file', sourceFile);
    db.exec('COMMIT');
    return parsed.counts;
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
}

export const fileMtime = (file) => String(fs.statSync(file).mtimeMs);

export async function importWorkbook({ force = false, log = console.log } = {}) {
  if (!fs.existsSync(XLSX_PATH)) {
    throw new Error(`Workbook not found: ${XLSX_PATH}`);
  }
  const db = openDb();
  try {
    const mtime = fileMtime(XLSX_PATH);
    const last = db.prepare("SELECT value FROM meta WHERE key = 'xlsx_mtime'").get();
    if (!force && last?.value === mtime) {
      log('Database is up to date with the workbook; skipping import.');
      return null;
    }
    const parsed = await parseWorkbook(XLSX_PATH);
    const counts = replaceData(db, parsed, { mtime, sourceFile: path.basename(XLSX_PATH) });
    log(`Imported ${counts.groups} groups and ${counts.words} word rows from ${path.basename(XLSX_PATH)}.`);
    return counts;
  } finally {
    db.close();
  }
}

if (process.argv[1]?.endsWith('import.js')) {
  importWorkbook({ force: process.argv.includes('--force') }).catch((err) => {
    console.error(err.message);
    process.exit(1);
  });
}
