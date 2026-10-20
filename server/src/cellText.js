// Turns an exceljs cell value into the text Excel displays for it, so values
// are stored exactly as the team sees them in the spreadsheet. Nothing is
// trimmed or corrected.

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const pad = (n) => String(n).padStart(2, '0');

function formatDate(d, numFmt = '') {
  const isDuration = /\[h+\]/i.test(numFmt);
  const fmt = numFmt.replace(/\[[^\]]*\]/g, '').toLowerCase();
  const hasDate = /[dy]/.test(fmt) || /m{3,}/.test(fmt);
  const hasTime = isDuration || /h/.test(fmt);

  // Excel serial dates carry no timezone; exceljs returns them as UTC.
  const Y = d.getUTCFullYear(), M = d.getUTCMonth(), D = d.getUTCDate();
  const h = d.getUTCHours(), m = d.getUTCMinutes(), s = d.getUTCSeconds();

  if (hasTime && !hasDate) {
    // Duration formats like [h]:mm count whole hours past the 1899-12-30 epoch.
    if (isDuration) {
      const total = Math.round((d.getTime() - Date.UTC(1899, 11, 30)) / 1000);
      const hm = `${Math.floor(total / 3600)}:${pad(Math.floor(total / 60) % 60)}`;
      return fmt.includes(':ss') ? `${hm}:${pad(total % 60)}` : hm;
    }
    return fmt.includes(':ss') ? `${h}:${pad(m)}:${pad(s)}` : `${h}:${pad(m)}`;
  }
  if (fmt.includes('mmm')) {
    const yy = fmt.includes('yyyy') ? String(Y) : pad(Y % 100);
    const sep = fmt.includes('/') ? '/' : '-';
    return `${D}${sep}${MONTHS[M]}${sep}${yy}`;
  }
  return `${Y}-${pad(M + 1)}-${pad(D)}`;
}

export function cellText(cell) {
  const v = cell.value;
  if (v == null) return null;
  if (v instanceof Date) return formatDate(v, cell.numFmt);
  if (typeof v === 'object') {
    if (v.richText) return v.richText.map((r) => r.text).join('');
    if ('result' in v) return v.result == null ? null : String(v.result);
    if (v.text != null) return String(v.text);
    if (v.error) return String(v.error);
    return JSON.stringify(v);
  }
  return String(v);
}
