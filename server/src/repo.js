import { normalizeArabic, normalizeRoot, extractRefs } from './normalize.js';

const SEARCH_TYPES = ['all', 'arabic', 'root', 'reference', 'urdu', 'english', 'translation'];

function likeEscape(s) {
  return s.replace(/[\\%_]/g, (m) => `\\${m}`);
}

// Returns the group ids whose words or group fields match the query.
function matchingGroupIds(db, q, type) {
  const clauses = [];
  const params = [];
  const like = (s) => `%${likeEscape(s)}%`;

  const norm = normalizeArabic(q);
  const rootNorm = normalizeRoot(q);
  const refs = extractRefs(q);
  const surahOnly = /^\s*\d+\s*:?\s*$/.test(q) ? String(Number(q.replace(/\D/g, ''))) : null;

  const want = (t) => type === 'all' || type === t;

  if (want('arabic') && norm) {
    clauses.push("w.arabic_norm LIKE ? ESCAPE '\\'");
    params.push(like(norm));
  }
  if (want('root') && rootNorm) {
    clauses.push("w.root_norm LIKE ? ESCAPE '\\'");
    params.push(like(rootNorm));
  }
  if (want('reference')) {
    for (const ref of refs) {
      clauses.push("w.refs_norm LIKE ? ESCAPE '\\'");
      params.push(`%,${ref},%`);
    }
    if (surahOnly) {
      clauses.push("w.refs_norm LIKE ? ESCAPE '\\'");
      params.push(`%,${surahOnly}:%`);
    }
    // Falls back to the literal cell text so odd values ("-", "14:24") are findable.
    if (type === 'reference' && q.trim() && !refs.length && !surahOnly) {
      clauses.push("w.reference LIKE ? ESCAPE '\\'");
      params.push(like(q.trim()));
    }
  }
  if (want('urdu') && norm) {
    clauses.push("g.urdu_norm LIKE ? ESCAPE '\\'");
    params.push(like(norm));
  }
  if (want('english') && norm) {
    clauses.push("g.english_norm LIKE ? ESCAPE '\\'");
    params.push(like(norm));
  }
  if (type === 'translation' && norm) {
    clauses.push("w.trans_norm LIKE ? ESCAPE '\\'");
    params.push(like(norm));
  }
  if (!clauses.length) return { ids: [], wordIds: new Set() };

  const rows = db
    .prepare(`SELECT DISTINCT g.id AS gid, w.id AS wid FROM groups g
              LEFT JOIN words w ON w.group_id = g.id
              WHERE ${clauses.map((c) => `(${c})`).join(' OR ')}`)
    .all(...params);

  // Word ids matched directly (used by the UI to highlight the hit); a match
  // on a group-level field highlights nothing.
  const wordIds = new Set();
  const groupIds = new Set();
  for (const r of rows) groupIds.add(r.gid);
  if (type !== 'urdu' && type !== 'english') {
    const wordRows = db
      .prepare(`SELECT w.id AS wid FROM words w JOIN groups g ON g.id = w.group_id
                WHERE ${clauses.map((c) => `(${c})`).join(' OR ')}`)
      .all(...params);
    for (const r of wordRows) wordIds.add(r.wid);
  }
  return { ids: [...groupIds], wordIds };
}

export function getGroups(db, ids) {
  if (!ids.length) return [];
  const ph = ids.map(() => '?').join(',');
  const groups = db.prepare(`SELECT * FROM groups WHERE id IN (${ph}) ORDER BY sheet_row`).all(...ids);
  const words = db.prepare(`SELECT * FROM words WHERE group_id IN (${ph}) ORDER BY group_id, position`).all(...ids);
  const byGroup = new Map(groups.map((g) => [g.id, { ...shapeGroup(g), words: [] }]));
  for (const w of words) byGroup.get(w.group_id).words.push(shapeWord(w));
  return groups.map((g) => {
    const out = byGroup.get(g.id);
    // The card shows the most recent edit made to the group or any of its words.
    out.edited_at = [out.edited_at, ...out.words.map((w) => w.edited_at)].filter(Boolean).sort().pop() ?? null;
    return out;
  });
}

function shapeGroup(g) {
  return {
    id: g.id,
    serial: g.serial,
    word_english: g.word_english,
    word_urdu: g.word_urdu,
    assigned_to: g.assigned_to,
    date_assigned: g.date_assigned,
    sheet_row: g.sheet_row,
    edited_at: g.edited_at,
  };
}

function shapeWord(w) {
  return {
    id: w.id,
    sheet_row: w.sheet_row,
    arabic: w.arabic,
    root: w.root,
    reference: w.reference,
    translation_urdu: w.translation_urdu,
    translation_eng: w.translation_eng,
    edited_at: w.edited_at,
    raw: JSON.parse(w.raw_json),
  };
}

export function search(db, { q = '', type = 'all' } = {}) {
  if (!SEARCH_TYPES.includes(type)) type = 'all';
  if (!q.trim()) {
    const ids = db.prepare('SELECT id FROM groups ORDER BY sheet_row').all().map((r) => r.id);
    return { groups: getGroups(db, ids), matchedWordIds: [] };
  }
  const { ids, wordIds } = matchingGroupIds(db, q, type);
  return { groups: getGroups(db, ids), matchedWordIds: [...wordIds] };
}

export function stats(db) {
  const g = db.prepare('SELECT COUNT(*) AS n FROM groups').get().n;
  const w = db.prepare('SELECT COUNT(*) AS n FROM words').get().n;
  const meta = Object.fromEntries(db.prepare('SELECT key, value FROM meta').all().map((r) => [r.key, r.value]));
  return { groups: g, words: w, importedAt: meta.imported_at ?? null, sourceFile: meta.source_file ?? null };
}

// Roots for the browse view, with the number of words using each.
export function roots(db) {
  return db
    .prepare(`SELECT root, root_norm, COUNT(*) AS count FROM words
              WHERE root IS NOT NULL AND root <> '' GROUP BY root_norm ORDER BY root_norm`)
    .all();
}
