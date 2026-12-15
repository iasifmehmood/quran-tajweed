// "Update data" upload: replaces every group and word with the uploaded
// workbook. Protected by UPLOAD_KEY; the previous workbook is kept in
// data/backups so an upload can always be undone by restoring that file.

import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import express from 'express';
import { DATA_DIR, XLSX_PATH } from './db.js';
import { parseWorkbook, replaceData, fileMtime, WorkbookError } from './import.js';
import { stats } from './repo.js';

const MAX_BYTES = 25 * 1024 * 1024;
const BACKUP_DIR = path.join(DATA_DIR, 'backups');

export function keyMatches(given) {
  const expected = process.env.UPLOAD_KEY;
  if (!expected || typeof given !== 'string') return false;
  const a = crypto.createHash('sha256').update(given).digest();
  const b = crypto.createHash('sha256').update(expected).digest();
  return crypto.timingSafeEqual(a, b);
}

const stamp = () => new Date().toISOString().replace(/[:.]/g, '-');

function originalName(req) {
  try {
    const n = decodeURIComponent(String(req.get('x-file-name') || ''));
    return path.basename(n).slice(0, 200) || 'upload.xlsx';
  } catch {
    return 'upload.xlsx';
  }
}

export function uploadRouter(db) {
  const router = express.Router();
  let busy = false;

  router.post(
    '/upload',
    (req, res, next) => {
      if (!process.env.UPLOAD_KEY) {
        return res.status(503).json({ error: 'Uploading is disabled: UPLOAD_KEY is not set on the server.' });
      }
      if (!keyMatches(req.get('x-upload-key'))) {
        return res.status(401).json({ error: 'The upload key is incorrect.' });
      }
      next();
    },
    express.raw({ type: () => true, limit: MAX_BYTES }),
    async (req, res, next) => {
      const dryRun = req.query.dryRun === '1';
      if (!Buffer.isBuffer(req.body) || !req.body.length) {
        return res.status(400).json({ error: 'No file was uploaded.' });
      }
      if (busy) return res.status(409).json({ error: 'Another upload is in progress. Try again shortly.' });
      busy = true;

      let tmp = null;
      try {
        const parsed = await parseWorkbook(req.body);
        const before = stats(db);
        const summary = {
          fileName: originalName(req),
          current: { groups: before.groups, words: before.words },
          incoming: parsed.counts,
        };
        if (dryRun) return res.json({ ...summary, applied: false });

        // 1. Write the new workbook beside the live one.
        tmp = path.join(DATA_DIR, `.upload-${stamp()}.xlsx`);
        fs.writeFileSync(tmp, req.body);

        // 2. Swap the data in a single transaction (old data stays on failure).
        replaceData(db, parsed, { mtime: fileMtime(tmp), sourceFile: summary.fileName });

        // 3. Back up the previous workbook, then make the upload the live file
        //    so restarts keep the new data.
        let backup = null;
        if (fs.existsSync(XLSX_PATH)) {
          fs.mkdirSync(BACKUP_DIR, { recursive: true });
          backup = path.join(BACKUP_DIR, `${path.basename(XLSX_PATH, '.xlsx')} ${stamp()}.xlsx`);
          fs.copyFileSync(XLSX_PATH, backup);
        }
        fs.renameSync(tmp, XLSX_PATH);
        tmp = null;

        console.log(
          `Data replaced from upload "${summary.fileName}": ` +
            `${summary.current.groups}→${parsed.counts.groups} groups, ${summary.current.words}→${parsed.counts.words} words.` +
            (backup ? ` Previous workbook saved to ${path.relative(DATA_DIR, backup)}.` : ''),
        );
        res.json({ ...summary, applied: true, backup: backup && path.relative(DATA_DIR, backup), stats: stats(db) });
      } catch (err) {
        if (err instanceof WorkbookError) res.status(400).json({ error: err.message });
        else next(err);
      } finally {
        if (tmp) fs.rmSync(tmp, { force: true });
        busy = false;
      }
    },
  );

  router.use((err, _req, res, next) => {
    if (err.type === 'entity.too.large') {
      return res.status(413).json({ error: `The file is larger than ${MAX_BYTES / 1024 / 1024} MB.` });
    }
    next(err);
  });

  return router;
}
