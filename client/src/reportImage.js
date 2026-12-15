// Draws the "Comparison of Words" report onto a canvas so it can be saved as a
// JPG with the same layout, colours and fonts as the Excel report.
// Keep the palette and font names in sync with server/src/report.js.

const COLOR = { date: '#FF9900', title: '#0B3C7D', header: '#CC0000', white: '#FFFFFF', line: '#000000' };
const GROUP_COLORS = [
  { number: '#FFC0D0', body: '#FFD6E0' },
  { number: '#FFEB99', body: '#FFF2BF' },
  { number: '#C9EBC3', body: '#D9F2D4' },
];

// Installed fonts come first; the web fonts loaded by index.html are fallbacks.
const F = {
  latin: "Calibri, Carlito, 'Segoe UI', sans-serif",
  urdu: "'Noori Nastaleeq', 'Jameel Noori Nastaleeq', 'Noto Nastaliq Urdu', serif",
  arabic: "'Noor e Huda', 'Noorehuda', 'Amiri', serif",
};
F.mixed = `Calibri, Carlito, 'Noori Nastaleeq', 'Jameel Noori Nastaleeq', 'Noto Nastaliq Urdu', sans-serif`;

const HEADERS = ['نمبر', 'اردو کا لفظ', 'عربی کا لفظ', 'ریفرنس', 'روٹ ورڈ'];
const TITLE = 'Comparison of Words - الفاظ کا تقابلی جائزہ';
// Compact layout with large text so it reads well on a phone.
// Column widths in px, right to left: number, Urdu, Arabic, reference, root.
const COL_W = [98, 225, 307, 190, 232];
const SCALE = 2; // render at 2x for a sharp image
const ROW = { date: 66, title: 72, header: 88, word: 68 };
const SIZE = 46;
// Border widths (px): thin lines inside a group, grid lines, outer frame.
const LW = { thin: 2, grid: 3, frame: 6 };

const font = (family, size = SIZE) => `bold ${size}px ${family}`;

async function loadFonts() {
  if (!document.fonts) return;
  const sample = 'Aa ابج';
  await Promise.all(
    [F.latin, F.urdu, F.arabic].map((fam) => document.fonts.load(font(fam), sample).catch(() => {})),
  );
  await document.fonts.ready;
}

export async function renderReportJpg({ date, groups }) {
  await loadFonts();

  const colW = COL_W;
  const tableW = colW.reduce((a, b) => a + b, 0);
  const pad = LW.frame / 2;
  const rowCount = groups.reduce((n, g) => n + Math.max(1, g.words.length), 0);
  const height = ROW.date + ROW.title + ROW.header + rowCount * ROW.word;

  const canvas = document.createElement('canvas');
  canvas.width = Math.ceil((tableW + pad * 2) * SCALE);
  canvas.height = Math.ceil((height + pad * 2) * SCALE);
  const ctx = canvas.getContext('2d');
  ctx.scale(SCALE, SCALE);
  ctx.fillStyle = COLOR.white;
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.translate(pad, pad);
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'center';
  ctx.direction = 'rtl';
  ctx.lineJoin = 'miter';

  // x origin of each column, right to left.
  const colX = [];
  let x = tableW;
  for (const w of colW) {
    x -= w;
    colX.push(x);
  }

  const rect = (rx, ry, w, h, fill, lw = LW.thin) => {
    ctx.fillStyle = fill;
    ctx.fillRect(rx, ry, w, h);
    ctx.strokeStyle = COLOR.line;
    ctx.lineWidth = lw;
    ctx.strokeRect(rx, ry, w, h);
  };
  const text = (str, cx, cy, family, color = '#000', size = SIZE) => {
    if (str == null || str === '') return;
    ctx.fillStyle = color;
    ctx.font = font(family, size);
    ctx.fillText(String(str), cx, cy);
  };

  let y = 0;
  rect(0, y, tableW, ROW.date, COLOR.date, LW.grid);
  text(`${date.digits} ${date.month}`.trim(), tableW / 2, y + ROW.date / 2 + 3, F.mixed, COLOR.white, 52);
  y += ROW.date;
  rect(0, y, tableW, ROW.title, COLOR.title, LW.grid);
  text(TITLE, tableW / 2, y + ROW.title / 2 + 3, F.mixed, COLOR.white, 52);
  y += ROW.title;

  HEADERS.forEach((h, i) => {
    rect(colX[i], y, colW[i], ROW.header, COLOR.header, LW.grid);
    text(h, colX[i] + colW[i] / 2, y + ROW.header / 2 + 2, F.urdu, COLOR.white, 46);
  });
  y += ROW.header;

  groups.forEach((g, gi) => {
    const pal = GROUP_COLORS[gi % GROUP_COLORS.length];
    const words = g.words.length ? g.words : [{ arabic: '', reference: '', root: '' }];
    const gh = words.length * ROW.word;
    rect(colX[0], y, colW[0], gh, pal.number, LW.grid);
    rect(colX[1], y, colW[1], gh, pal.body, LW.grid);
    text(gi + 1, colX[0] + colW[0] / 2, y + gh / 2, F.latin, '#000', 54);
    text(g.word_urdu, colX[1] + colW[1] / 2, y + gh / 2 + 2, F.urdu, '#000', 58);
    words.forEach((w, wi) => {
      const wy = y + wi * ROW.word;
      [2, 3, 4].forEach((c) => rect(colX[c], wy, colW[c], ROW.word, pal.body, LW.thin));
      text(w.arabic, colX[2] + colW[2] / 2, wy + ROW.word / 2 + 2, F.arabic, '#000', 50);
      text(w.reference ? `(${w.reference})` : '', colX[3] + colW[3] / 2, wy + ROW.word / 2, F.latin, '#000', 50);
      text(w.root ? String(w.root).replace(/ /g, '  ') : '', colX[4] + colW[4] / 2, wy + ROW.word / 2 + 2, F.arabic, '#000', 48);
    });
    // Medium border round the whole group.
    ctx.strokeStyle = COLOR.line;
    ctx.lineWidth = LW.grid;
    ctx.strokeRect(0, y, tableW, gh);
    y += gh;
  });

  // Heavy frame round the whole table.
  ctx.strokeStyle = COLOR.line;
  ctx.lineWidth = LW.frame;
  ctx.strokeRect(0, 0, tableW, y);

  return new Promise((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('Could not create image.'))), 'image/jpeg', 0.95),
  );
}
