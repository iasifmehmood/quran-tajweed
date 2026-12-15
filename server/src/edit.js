// Editing a word group (card) in place. Edits live in the SQLite database in
// the data volume, with an edited_at timestamp on every changed group / word.

import { normalizeArabic, normalizeRoot, extractRefs } from './normalize.js';

const GROUP_FIELDS = ['serial', 'word_english', 'word_urdu', 'assigned_to', 'date_assigned'];
// word field -> the spreadsheet column kept in raw_json
const WORD_FIELDS = { arabic: 'D', root: 'E', reference: 'F', translation_urdu: 'I', translation_eng: 'J' };
const MAX_LEN = 5000;

export class EditError extends Error {}

function clean(v, label) {
  if (v == null) return null;
  if (typeof v !== 'string') throw new EditError(`${label} must be text.`);
  if (v.length > MAX_LEN) throw new EditError(`${label} is too long.`);
  const t = v.trim();
  return t === '' ? null : t;
}

export function updateGroup(db, id, body) {
  const group = db.prepare('SELECT * FROM groups WHERE id = ?').get(id);
  if (!group) throw new EditError('Group not found.');
  const words = db.prepare('SELECT * FROM words WHERE group_id = ?').all(id);
  const byId = new Map(words.map((w) => [w.id, w]));
  const now = new Date().toISOString();

  db.exec('BEGIN');
  try {
    // ---- group-level fields ----
    if (body.group && typeof body.group === 'object') {
      const next = {};
      for (const f of GROUP_FIELDS) if (f in body.group) next[f] = clean(body.group[f], f);
      const changed = Object.keys(next).some((f) => (group[f] ?? null) !== next[f]);
      if (changed) {
        const merged = { ...group, ...next };
        db.prepare(`UPDATE groups SET serial=?, word_english=?, word_urdu=?, assigned_to=?, date_assigned=?,
                    english_norm=?, urdu_norm=?, edited_at=? WHERE id=?`).run(
          merged.serial, merged.word_english, merged.word_urdu, merged.assigned_to, merged.date_assigned,
          normalizeArabic(merged.word_english), normalizeArabic(merged.word_urdu), now, id,
        );
      }
    }

    // ---- word rows ----
    for (const edit of Array.isArray(body.words) ? body.words : []) {
      const w = byId.get(Number(edit?.id));
      if (!w) throw new EditError('A word row does not belong to this group.');
      const next = {};
      for (const f of Object.keys(WORD_FIELDS)) if (f in edit) next[f] = clean(edit[f], f);
      const raw = JSON.parse(w.raw_json);
      let changed = Object.keys(next).some((f) => (w[f] ?? null) !== next[f]);

      // Extra spreadsheet columns (K..Z) that already exist on the row.
      const extras = {};
      if (edit.extra && typeof edit.extra === 'object') {
        for (const [col, v] of Object.entries(edit.extra)) {
          if (!/^[K-Z]$/.test(col) || !(col in raw)) continue;
          extras[col] = clean(v, `Column ${col}`);
          if ((raw[col] ?? null) !== extras[col]) changed = true;
        }
      }
      if (!changed) continue;

      const m = { ...w, ...next };
      for (const [f, col] of Object.entries(WORD_FIELDS)) {
        if (m[f] == null) delete raw[col];
        else raw[col] = m[f];
      }
      for (const [col, v] of Object.entries(extras)) {
        if (v == null) delete raw[col];
        else raw[col] = v;
      }
      const refs = extractRefs(m.reference);
      db.prepare(`UPDATE words SET arabic=?, root=?, reference=?, translation_urdu=?, translation_eng=?,
                  raw_json=?, arabic_norm=?, root_norm=?, refs_norm=?, trans_norm=?, edited_at=? WHERE id=?`).run(
        m.arabic, m.root, m.reference, m.translation_urdu, m.translation_eng,
        JSON.stringify(raw),
        normalizeArabic(m.arabic), normalizeRoot(m.root),
        refs.length ? `,${refs.join(',')},` : '',
        normalizeArabic(`${m.translation_urdu ?? ''} ${m.translation_eng ?? ''}`),
        now, w.id,
      );
    }
    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
}
