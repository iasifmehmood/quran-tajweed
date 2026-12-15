// Turns the Excel report into a JPG by letting LibreOffice print the very same
// .xlsx to PDF (so fonts, colours, borders and cell sizes are Excel's), then
// rasterising the pages and joining them into one tall image.

import { execFile } from 'node:child_process';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { promisify } from 'node:util';
import sharp from 'sharp';

const run = promisify(execFile);
const DPI = 250;
const MAX_HEIGHT = 60000;

// LibreOffice cannot run two conversions on one profile at once.
let queue = Promise.resolve();

async function convert(xlsx) {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'report-'));
  try {
    const file = path.join(dir, 'report.xlsx');
    await fs.writeFile(file, xlsx);
    await run(
      'soffice',
      [
        '--headless', '--norestore', '--nolockcheck',
        `-env:UserInstallation=file://${path.join(os.tmpdir(), 'lo-profile')}`,
        '--convert-to', 'pdf', '--outdir', dir, file,
      ],
      { timeout: 90_000, env: { ...process.env, HOME: os.tmpdir() } },
    );
    await run('pdftoppm', ['-r', String(DPI), '-png', path.join(dir, 'report.pdf'), path.join(dir, 'page')], {
      timeout: 60_000,
    });
    const names = (await fs.readdir(dir)).filter((n) => /^page-\d+\.png$/.test(n)).sort();
    if (!names.length) throw new Error('No pages were produced.');

    // Crop the white paper margin from every page, then stack them.
    const pages = [];
    for (const n of names) {
      const { data, info } = await sharp(path.join(dir, n)).trim({ threshold: 12 }).toBuffer({ resolveWithObject: true });
      pages.push({ data, width: info.width, height: info.height });
    }
    // JPEG cannot be taller than 65535 px; very long reports are scaled down.
    const total = pages.reduce((n, p) => n + p.height, 0);
    const scale = Math.min(1, MAX_HEIGHT / total);
    if (scale < 1) {
      for (const p of pages) {
        const w = Math.round(p.width * scale);
        const { data, info } = await sharp(p.data).resize({ width: w }).toBuffer({ resolveWithObject: true });
        Object.assign(p, { data, width: info.width, height: info.height });
      }
    }
    const width = Math.max(...pages.map((p) => p.width));
    const height = pages.reduce((a, p) => a + p.height, 0);
    let top = 0;
    const layers = pages.map((p) => {
      const l = { input: p.data, left: 0, top };
      top += p.height;
      return l;
    });
    return await sharp({ create: { width, height, channels: 3, background: '#ffffff' } })
      .composite(layers)
      .jpeg({ quality: 92 })
      .toBuffer();
  } finally {
    await fs.rm(dir, { recursive: true, force: true });
  }
}

export function xlsxToJpg(xlsx) {
  const job = queue.then(() => convert(xlsx));
  queue = job.catch(() => {});
  return job;
}
