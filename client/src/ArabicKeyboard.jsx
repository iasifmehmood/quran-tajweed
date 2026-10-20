const ROWS = [
  ['ض', 'ص', 'ث', 'ق', 'ف', 'غ', 'ع', 'ه', 'خ', 'ح', 'ج', 'د'],
  ['ش', 'س', 'ي', 'ب', 'ل', 'ا', 'ت', 'ن', 'م', 'ك', 'ط', 'ذ'],
  ['ئ', 'ء', 'ؤ', 'ر', 'ى', 'ة', 'و', 'ز', 'ظ', 'أ', 'إ', 'آ'],
];

export default function ArabicKeyboard({ onKey }) {
  return (
    <div className="keyboard" dir="rtl" aria-label="Arabic keyboard">
      {ROWS.map((row, i) => (
        <div className="kb-row" key={i}>
          {row.map((k) => (
            <button key={k} type="button" className="ar" onMouseDown={(e) => e.preventDefault()} onClick={() => onKey(k)}>
              {k}
            </button>
          ))}
        </div>
      ))}
      <div className="kb-row">
        <button type="button" className="wide" onMouseDown={(e) => e.preventDefault()} onClick={() => onKey(' ')}>
          space
        </button>
        <button type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => onKey('\b')} aria-label="Backspace">
          ⌫
        </button>
      </div>
    </div>
  );
}
