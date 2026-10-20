// Search-only normalization. The original text is never modified; these
// helpers produce extra columns used for matching so that a search works with
// or without harakat and across Arabic/Urdu letter variants.

const DIACRITICS = /[ؐ-ًؚ-ٰٟۖ-ۭـ]/g;

const LETTER_MAP = {
  'أ': 'ا', 'إ': 'ا', 'آ': 'ا', 'ٱ': 'ا',
  'ى': 'ي', 'ی': 'ي', 'ې': 'ي', 'ئ': 'ي', 'ے': 'ي',
  'ؤ': 'و',
  'ة': 'ه', 'ہ': 'ه', 'ھ': 'ه', 'ۃ': 'ه',
  'ک': 'ك', 'ڪ': 'ك',
  'گ': 'گ',
  '٠': '0', '١': '1', '٢': '2', '٣': '3', '٤': '4',
  '٥': '5', '٦': '6', '٧': '7', '٨': '8', '٩': '9',
  '۰': '0', '۱': '1', '۲': '2', '۳': '3', '۴': '4',
  '۵': '5', '۶': '6', '۷': '7', '۸': '8', '۹': '9',
};

export function normalizeArabic(text) {
  if (text == null) return '';
  return String(text)
    .normalize('NFC')
    .replace(DIACRITICS, '')
    .replace(/[​-‏‪-‮]/g, '')
    .replace(/./gu, (ch) => LETTER_MAP[ch] ?? ch)
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
}

// Roots are written with spaces between letters ("ع و ذ"); users may type
// them with or without spaces, so matching ignores whitespace entirely.
export function normalizeRoot(text) {
  return normalizeArabic(text).replace(/[\s\-–،,]/g, '');
}

// Pulls every "surah:ayah" pair out of a reference cell, e.g. "2:67, 3:4".
export function extractRefs(text) {
  if (text == null) return [];
  const s = normalizeArabic(text).replace(/[٫؛]/g, ':');
  return [...s.matchAll(/(\d+)\s*[:.]\s*(\d+)/g)].map((m) => `${Number(m[1])}:${Number(m[2])}`);
}
