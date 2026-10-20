// Builds the "Comparison of Words" Excel report. Layout, colours, fonts,
// borders, widths and heights mirror reference/Comparison_of_Words_Formatted.xlsx.

import ExcelJS from 'exceljs';

const URDU_MONTHS = ['جنوری', 'فروری', 'مارچ', 'اپریل', 'مئی', 'جون', 'جولائی', 'اگست', 'ستمبر', 'اکتوبر', 'نومبر', 'دسمبر'];
const TITLE = 'Comparison of Words - الفاظ کا تقابلی جائزہ';
const HEADERS = ['نمبر', 'اردو کا لفظ', 'عربی کا لفظ', 'ریفرنس', 'روٹ ورڈ'];

const COLOR = {
  date: 'FFE67E22',
  title: 'FF17365D',
  header: 'FFD00000',
  number: 'FFE7E6E6',
  urdu: 'FFF4E1E1',
  arabic: 'FFFFF2CC',
  reference: 'FFFFF2CC',
  root: 'FFE2F0D9',
  white: 'FFFFFFFF',
};

const fill = (argb) => ({ type: 'pattern', pattern: 'solid', fgColor: { argb } });
const center = { horizontal: 'center', vertical: 'middle' };
const centerWrap = { ...center, wrapText: true };
const side = (style) => (style ? { style } : undefined);
const border = (left, right, top, bottom) => ({
  left: side(left), right: side(right), top: side(top), bottom: side(bottom),
});

// Matches the sample's title cell, e.g. "2026 29ستمبر  ".
export function urduDateLabel(date) {
  return `${date.getFullYear()} ${date.getDate()}${URDU_MONTHS[date.getMonth()]}  `;
}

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
    { width: 0.7109375 }, { width: 1.7109375 }, { width: 9.000001 }, { width: 18 },
    { width: 25 }, { width: 15 }, { width: 18 }, { width: 1.7109375 },
  ];

  ws.getRow(1).height = 2.45;

  const banner = (rowNo, height, text, color, bottom) => {
    ws.getRow(rowNo).height = height;
    // Each cell keeps its own border, as in the sample, so styles are applied
    // before merging and the merge must not copy the master's style over them.
    for (let col = 3; col <= 7; col++) {
      ws.getCell(rowNo, col).border = border(
        col === 3 ? 'medium' : null, col === 7 ? 'medium' : null,
        rowNo === 2 ? 'medium' : null, bottom,
      );
    }
    const c = ws.getCell(rowNo, 3);
    c.value = text;
    c.font = { name: 'Calibri', size: 18, bold: true, color: { argb: COLOR.white } };
    c.fill = fill(color);
    c.alignment = center;
    ws.mergeCellsWithoutStyle(rowNo, 3, rowNo, 7);
  };
  banner(2, 28.15, urduDateLabel(date), COLOR.date, 'thin');
  banner(3, 34.15, TITLE, COLOR.title, 'medium');

  ws.getRow(4).height = 24;
  HEADERS.forEach((h, i) => {
    const col = 3 + i;
    const c = ws.getCell(4, col);
    c.value = h;
    c.font = { name: 'Calibri', size: 18, bold: true, color: { argb: COLOR.white } };
    c.fill = fill(COLOR.header);
    c.alignment = center;
    c.border = border(col === 3 ? 'medium' : 'thin', col === 7 ? 'medium' : 'thin', 'medium', 'medium');
  });

  let rowNo = 5;
  groups.forEach((g, gi) => {
    const words = g.words.length ? g.words : [{ arabic: null, reference: null, root: null }];
    const first = rowNo;
    const last = rowNo + words.length - 1;

    words.forEach((w, wi) => {
      const r = rowNo + wi;
      ws.getRow(r).height = 30;
      const top = r === first ? 'medium' : 'thin';
      const bottom = r === last ? 'medium' : 'thin';

      const put = (col, value, fontName, color) => {
        const c = ws.getCell(r, col);
        if (value != null) c.value = value;
        c.font = { name: fontName, size: 18, bold: true };
        c.fill = fill(color);
        c.alignment = centerWrap;
        c.border = border(col === 3 ? 'medium' : 'thin', col === 7 ? 'medium' : 'thin', top, bottom);
      };

      put(3, wi === 0 ? gi + 1 : null, 'Calibri', COLOR.number);
      put(4, wi === 0 ? g.word_urdu : null, 'Arial', COLOR.urdu);
      put(5, w.arabic, 'Arial', COLOR.arabic);
      put(6, formatReference(w.reference), 'Calibri', COLOR.reference);
      put(7, w.root, 'Arial', COLOR.root);
    });

    if (last > first) {
      ws.mergeCellsWithoutStyle(first, 3, last, 3);
      ws.mergeCellsWithoutStyle(first, 4, last, 4);
    }
    rowNo = last + 1;
  });

  ws.getRow(rowNo).height = 3.6;
  ws.pageSetup = { orientation: 'portrait', fitToPage: true, fitToWidth: 1, fitToHeight: 0, paperSize: 9 };
  ws.pageSetup.printArea = `B1:H${rowNo}`;

  return wb.xlsx.writeBuffer();
}
