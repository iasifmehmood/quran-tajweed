import { useState } from 'react';

const today = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

export default function ReportBar({ selected, onRemove, onClear, onDownload, onDownloadJpg }) {
  const [date, setDate] = useState(today);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const [expanded, setExpanded] = useState(false);

  if (!selected.length) return null;

  const download = (fn) => async () => {
    setBusy(true);
    setError(null);
    try {
      await fn(date);
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <aside className="report-bar" aria-label="Report">
      <div className="report-inner">
        <button className="report-count" onClick={() => setExpanded((v) => !v)} aria-expanded={expanded}>
          <strong>{selected.length}</strong> group{selected.length === 1 ? '' : 's'} in report {expanded ? '▾' : '▴'}
        </button>
        <label className="date-field">
          Report date
          <input type="date" value={date} onChange={(e) => setDate(e.target.value)} />
        </label>
        <div className="report-actions">
          <button className="ghost" onClick={onClear}>
            Clear
          </button>
          <button className="primary" onClick={download(onDownload)} disabled={busy}>
            {busy ? 'Preparing…' : 'Download Excel'}
          </button>
          <button className="primary" onClick={download(onDownloadJpg)} disabled={busy}>
            {busy ? 'Preparing…' : 'Download JPG'}
          </button>
        </div>
      </div>
      {error && <div className="report-error">{error}</div>}
      {expanded && (
        <ol className="report-list" dir="rtl">
          {selected.map((s) => (
            <li key={s.id}>
              <span className="ur">{s.label}</span>
              <button onClick={() => onRemove(s.id)} aria-label={`Remove ${s.label}`}>
                ×
              </button>
            </li>
          ))}
        </ol>
      )}
    </aside>
  );
}
