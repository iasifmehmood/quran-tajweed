import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { openDb } from './db.js';
import { importWorkbook } from './import.js';
import { search, getGroups, stats, roots } from './repo.js';
import { buildReport } from './report.js';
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

// Body: { groupIds: number[], date?: "YYYY-MM-DD" }. Groups appear in the
// order given, numbered 1..n like the formatted sample.
app.post('/api/report', async (req, res, next) => {
  try {
    const ids = Array.isArray(req.body?.groupIds)
      ? req.body.groupIds.map(Number).filter(Number.isInteger)
      : [];
    if (!ids.length) return res.status(400).json({ error: 'Select at least one word group.' });
    if (ids.length > 1000) return res.status(400).json({ error: 'Too many groups.' });
    // Group ids are reassigned when the data is replaced, so a selection made
    // before an upload must not be applied to the new data.
    const { dataVersion } = req.body;
    if (dataVersion && dataVersion !== stats(db).importedAt) {
      return res.status(409).json({ error: 'The word data was updated after you made this selection. Please reload and select again.' });
    }

    const byId = new Map(getGroups(db, ids).map((g) => [g.id, g]));
    const ordered = ids.map((id) => byId.get(id)).filter(Boolean);

    let date = new Date();
    if (typeof req.body.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(req.body.date)) {
      const [y, m, d] = req.body.date.split('-').map(Number);
      date = new Date(y, m - 1, d);
    }

    const buffer = await buildReport(ordered, { date });
    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.setHeader('Content-Disposition', 'attachment; filename="Comparison_of_Words.xlsx"');
    res.send(Buffer.from(buffer));
  } catch (err) {
    next(err);
  }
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
