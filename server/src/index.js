import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { openDb } from './db.js';
import { importWorkbook } from './import.js';
import { search, getGroups, stats, roots } from './repo.js';
import { buildReport, dateParts } from './report.js';
import { xlsxToJpg } from './jpg.js';
import { updateGroup, EditError } from './edit.js';
import { keyMatches } from './upload.js';
import { uploadRouter } from './upload.js';

const PORT = Number(process.env.PORT) || 3000;
const CLIENT_DIST = process.env.CLIENT_DIST || path.resolve(import.meta.dirname, '../../client/dist');

await importWorkbook();
const db = openDb();

const app = express();
// Behind an HTTPS reverse proxy: trust X-Forwarded-* so req.protocol/ip are correct.
app.set('trust proxy', 1);
app.use('/api/admin', uploadRouter(db));
app.use(express.json({ limit: '1mb' }));

app.get('/api/health', (_req, res) => res.json({ ok: true }));

app.get('/api/stats', (_req, res) => res.json({ ...stats(db), uploadEnabled: Boolean(process.env.UPLOAD_KEY) }));

app.get('/api/search', (req, res) => {
  const q = String(req.query.q ?? '').slice(0, 200);
  const type = String(req.query.type ?? 'all');
  res.json(search(db, { q, type }));
});

app.get('/api/roots', (_req, res) => res.json(roots(db)));

app.get('/api/groups/:id', (req, res) => {
  const [group] = getGroups(db, [Number(req.params.id)]);
  if (!group) return res.status(404).json({ error: 'Group not found' });
  res.json(group);
});

// Save edits to a card. Protected by the same key as "Update data".
app.put('/api/groups/:id', (req, res, next) => {
  try {
    if (!process.env.UPLOAD_KEY) return res.status(503).json({ error: 'Editing is disabled: UPLOAD_KEY is not set on the server.' });
    if (!keyMatches(req.get('x-upload-key'))) return res.status(401).json({ error: 'The edit key is incorrect.' });
    const id = Number(req.params.id);
    updateGroup(db, id, req.body ?? {});
    const [group] = getGroups(db, [id]);
    res.json(group);
  } catch (err) {
    if (err instanceof EditError) return res.status(400).json({ error: err.message });
    next(err);
  }
});

// Body: { groupIds: number[], date?: "YYYY-MM-DD", dataVersion? }. Groups
// appear in the order given, numbered 1..n like the formatted sample.
// Returns { ordered, date }, or sends an error response and returns null.
function resolveReport(req, res) {
  const ids = Array.isArray(req.body?.groupIds)
    ? req.body.groupIds.map(Number).filter(Number.isInteger)
    : [];
  if (!ids.length) return void res.status(400).json({ error: 'Select at least one word group.' });
  if (ids.length > 1000) return void res.status(400).json({ error: 'Too many groups.' });
  // Group ids are reassigned when the data is replaced, so a selection made
  // before an upload must not be applied to the new data.
  const { dataVersion } = req.body;
  if (dataVersion && dataVersion !== stats(db).importedAt) {
    return void res.status(409).json({ error: 'The word data was updated after you made this selection. Please reload and select again.' });
  }

  const byId = new Map(getGroups(db, ids).map((g) => [g.id, g]));
  const ordered = ids.map((id) => byId.get(id)).filter(Boolean);

  let date = new Date();
  if (typeof req.body.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(req.body.date)) {
    const [y, m, d] = req.body.date.split('-').map(Number);
    date = new Date(y, m - 1, d);
  }
  return { ordered, date };
}

app.post('/api/report', async (req, res, next) => {
  try {
    const r = resolveReport(req, res);
    if (!r) return;
    const buffer = await buildReport(r.ordered, { date: r.date });
    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.setHeader('Content-Disposition', 'attachment; filename="Comparison_of_Words.xlsx"');
    res.send(Buffer.from(buffer));
  } catch (err) {
    next(err);
  }
});

// The Excel report printed by LibreOffice and returned as one JPG.
app.post('/api/report/jpg', async (req, res, next) => {
  try {
    const r = resolveReport(req, res);
    if (!r) return;
    const jpg = await xlsxToJpg(Buffer.from(await buildReport(r.ordered, { date: r.date })));
    res.setHeader('Content-Type', 'image/jpeg');
    res.setHeader('Content-Disposition', 'attachment; filename="Comparison_of_Words.jpg"');
    res.send(jpg);
  } catch (err) {
    next(err);
  }
});

// Same selection as the Excel report, as JSON, for the report cart preview.
app.post('/api/report/data', (req, res) => {
  const r = resolveReport(req, res);
  if (!r) return;
  res.json({ date: dateParts(r.date), groups: r.ordered.map((g) => ({ id: g.id, serial: g.serial, word_urdu: g.word_urdu, words: g.words })) });
});

if (fs.existsSync(CLIENT_DIST)) {
  app.use(express.static(CLIENT_DIST));
  app.get(/^(?!\/api\/).*/, (_req, res) => res.sendFile(path.join(CLIENT_DIST, 'index.html')));
}

app.use((err, _req, res, _next) => {
  console.error(err);
  res.status(500).json({ error: 'Internal server error' });
});

app.listen(PORT, () => console.log(`Quran Words server listening on http://localhost:${PORT}`));
