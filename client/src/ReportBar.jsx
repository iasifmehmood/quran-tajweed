import { useState } from 'react';
import CartDialog from './CartDialog.jsx';

const today = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

export default function ReportBar({ selected, onRemove, onClear, onDownload, onDownloadJpg, dataVersion }) {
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
        <button className="cart-btn" onClick={() => setExpanded((v) => !v)} aria-haspopup="dialog">
          <span className="cart-badge">{selected.length}</span>
          <span className="cart-btn-text">
            <strong>group{selected.length === 1 ? '' : 's'} in report</strong>
            <small>Tap to view / remove</small>
          </span>
          <svg className="ico" viewBox="0 0 24 24" aria-hidden="true">
            <path d="M8 6h13M8 12h13M8 18h13M3.5 6h.01M3.5 12h.01M3.5 18h.01" />
          </svg>
        </button>
        <label className="date-chip">
          <svg className="ico" viewBox="0 0 24 24" aria-hidden="true">
            <path d="M5 4h14a2 2 0 0 1 2 2v13a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2zM3 10h18M8 2v4M16 2v4" />
          </svg>
          <span className="date-chip-text">
            <small>Report date</small>
            <input type="date" value={date} onChange={(e) => setDate(e.target.value)} />
          </span>
        </label>
        <div className="report-actions">
          <button className="clear-btn" onClick={onClear}>
            Clear
          </button>
          <button className="dl-btn dl-excel" onClick={download(onDownload)} disabled={busy}>
            <svg className="ico" viewBox="0 0 24 24" aria-hidden="true">
              <path d="M12 3v12m0 0l-4-4m4 4l4-4M4 17v3h16v-3" />
            </svg>
            {busy ? 'Preparing…' : 'Download Excel'}
          </button>
          <button className="dl-btn dl-jpg" onClick={download(onDownloadJpg)} disabled={busy}>
            <svg className="ico" viewBox="0 0 24 24" aria-hidden="true">
              <path d="M12 3v12m0 0l-4-4m4 4l4-4M4 17v3h16v-3" />
            </svg>
            {busy ? 'Preparing…' : 'Download JPG'}
          </button>
        </div>
      </div>
      {error && <div className="report-error">{error}</div>}
      {expanded && (
        <CartDialog
          selected={selected}
          dataVersion={dataVersion}
          onRemove={onRemove}
          onClear={() => {
            onClear();
            setExpanded(false);
          }}
          onClose={() => setExpanded(false)}
        />
      )}
    </aside>
  );
}
