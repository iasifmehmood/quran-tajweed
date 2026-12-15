// Builds the "Comparison of Words" Excel report. Layout, colours, fonts,
// borders, widths and heights mirror reference/Comparison_of_Words_Formatted.xlsx.

import ExcelJS from 'exceljs';

const URDU_MONTHS = ['جنوری', 'فروری', 'مارچ', 'اپریل', 'مئی', 'جون', 'جولائی', 'اگست', 'ستمبر', 'اکتوبر', 'نومبر', 'دسمبر'];
const TITLE = 'Comparison of Words - الفاظ کا تقابلی جائزہ';
const HEADERS = ['نمبر', 'اردو کا لفظ', 'عربی کا لفظ', 'ریفرنس', 'روٹ ورڈ'];

export const COLOR = {
  date: 'FFFE9001',
  title: 'FF013676',
  header: 'FFDA0202',
  white: 'FFFFFFFF',
};

// Each word group is shaded in one of these colours, cycling pink, yellow,
// green. `number` is the slightly stronger tone used for the number column.
export const GROUP_COLORS = [
  { number: 'FFFEC3CE', body: 'FFFDD3DD' },
  { number: 'FFFEEC95', body: 'FFFFF0AA' },
  { number: 'FFC7EDC5', body: 'FFD1F0D0' },
];

// Family names exactly as embedded in the font files (see client/public/fonts).
export const FONT = { latin: 'Calibri', urdu: 'Jameel Noori Nastaleeq', arabic: 'noorehuda' };

const fill = (argb) => ({ type: 'pattern', pattern: 'solid', fgColor: { argb } });
const center = { horizontal: 'center', vertical: 'middle' };
// Text is shrunk to fit its cell rather than wrapped or cropped.
const centerFit = { ...center, shrinkToFit: true };
const side = (style) => (style ? { style } : undefined);
const border = (left, right, top, bottom) => ({
  left: side(left), right: side(right), top: side(top), bottom: side(bottom),
});

// Matches the sample's title cell, e.g. "2026 29ستمبر  ".
export function urduDateLabel(date) {
  return `${date.getFullYear()} ${date.getDate()}${URDU_MONTHS[date.getMonth()]}  `;
}

// Same label split into the digits (Calibri) and the Urdu month (Nastaleeq).
export function dateParts(date) {
  return { day: String(date.getDate()), month: URDU_MONTHS[date.getMonth()], year: String(date.getFullYear()) };
}

export { TITLE, HEADERS };

const formatReference = (ref) => (ref == null || ref === '' ? '' : `(${ref})`);

/**
 * @param {Array<{word_urdu:string, words:Array<{arabic,reference,root}>}>} groups
 * @param {{date?: Date}} options
 */
export async function buildReport(groups, { date = new Date() } = {}) {
  const wb = new ExcelJS.Workbook();
  wb.creator = 'Quran Words';
  wb.created = new Date();
  const ws = wb.addWorksheet('Comparison of Words', {
    views: [{ rightToLeft: true, showGridLines: false }],
  });

  // exceljs omits a width of exactly 9 (its own default), which Excel would
  // then render at 8.43, so column C is nudged imperceptibly above 9.
  ws.columns = [
    { width: 0.7109375 }, { width: 0.7109375 }, { width: 8.000001 }, { width: 16 },
    { width: 22 }, { width: 13 }, { width: 16 }, { width: 0.7109375 },
  ];

  ws.getRow(1).height = 2.45;

  const banner = (rowNo, height, value, color, bottom) => {
    ws.getRow(rowNo).height = height;
    // Each cell keeps its own border, as in the sample, so styles are applied
    // before merging and the merge must not copy the master's style over them.
    for (let col = 3; col <= 7; col++) {
      ws.getCell(rowNo, col).border = border(
        col === 3 ? 'thick' : null, col === 7 ? 'thick' : null,
        rowNo === 2 ? 'thick' : null, bottom,
      );
    }
    const c = ws.getCell(rowNo, 3);
    c.value = value;
    c.font = { name: FONT.latin, size: 20, bold: true, color: { argb: COLOR.white } };
    c.fill = fill(color);
    c.alignment = center;
    ws.mergeCellsWithoutStyle(rowNo, 3, rowNo, 7);
  };
  const font = (name) => ({ name, size: 20, bold: true, color: { argb: COLOR.white } });
  const dp = dateParts(date);
  // Displays as: day (right), month name, year (left), i.e. 15 دسمبر 2026 read
  // right to left. The runs are stored in left-to-right display order.
  banner(2, 38, { richText: [
    { font: font(FONT.latin), text: `${dp.year} ` },
    { font: font(FONT.urdu), text: dp.month },
    { font: font(FONT.latin), text: `‎ ${dp.day}` }, // LRM keeps the day to the right of the month
  ] }, COLOR.date, 'medium');
  banner(3, 38, { richText: [{ font: font(FONT.latin), text: 'Comparison of Words - ' }, { font: font(FONT.urdu), text: 'الفاظ کا تقابلی جائزہ' }] }, COLOR.title, 'medium');

  ws.getRow(4).height = 38;
  HEADERS.forEach((h, i) => {
    const col = 3 + i;
    const c = ws.getCell(4, col);
    c.value = h;
    c.font = { name: FONT.urdu, size: 20, bold: true, color: { argb: COLOR.white } };
    c.fill = fill(COLOR.header);
    c.alignment = center;
    c.border = border(col === 3 ? 'thick' : 'medium', col === 7 ? 'thick' : 'medium', 'medium', 'medium');
  });

  let rowNo = 5;
  groups.forEach((g, gi) => {
    const words = g.words.length ? g.words : [{ arabic: null, reference: null, root: null }];
    const palette = GROUP_COLORS[gi % GROUP_COLORS.length];
    const first = rowNo;
    const last = rowNo + words.length - 1;

    words.forEach((w, wi) => {
      const r = rowNo + wi;
      // Row heights follow the fonts' own line heights (Excel crops anything taller):
      // noorehuda 1.86 x 20pt = 37pt, Jameel Noori Nastaleeq 1.69 x 20pt = 34pt.
      ws.getRow(r).height = 40;
      const top = r === first ? 'medium' : 'thin';
      const bottom = r === last ? (gi === groups.length - 1 ? 'thick' : 'medium') : 'thin';

      const put = (col, value, fontName, color) => {
        const c = ws.getCell(r, col);
        if (value != null) c.value = value;
        c.font = { name: fontName, size: 20, bold: true };
        c.fill = fill(color);
        c.alignment = centerFit;
        c.border = border(col === 3 ? 'thick' : 'medium', col === 7 ? 'thick' : 'medium', top, bottom);
      };

      put(3, wi === 0 ? gi + 1 : null, FONT.latin, palette.number);
      put(4, wi === 0 ? g.word_urdu : null, FONT.urdu, palette.body);
      put(5, w.arabic, FONT.arabic, palette.body);
      put(6, formatReference(w.reference), FONT.latin, palette.body);
      put(7, w.root, FONT.arabic, palette.body);
    });

    if (last > first) {
      ws.mergeCellsWithoutStyle(first, 3, last, 3);
      ws.mergeCellsWithoutStyle(first, 4, last, 4);
    }
    rowNo = last + 1;
  });

  ws.getRow(rowNo).height = 3.6;
  ws.pageSetup = { orientation: 'portrait', fitToPage: true, fitToWidth: 1, fitToHeight: 0, paperSize: 9, horizontalCentered: true, margins: { left: 0.2, right: 0.2, top: 0.3, bottom: 0.3, header: 0, footer: 0 } };
  ws.pageSetup.printArea = `B1:H${rowNo}`;

  return wb.xlsx.writeBuffer();
}
