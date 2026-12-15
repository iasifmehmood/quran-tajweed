import { useEffect, useRef, useState } from 'react';
import { uploadWorkbook } from './api.js';

const KEY_STORAGE = 'quran-words-upload-key';

function readKey() {
  try {
    return sessionStorage.getItem(KEY_STORAGE) || '';
  } catch {
    return '';
  }
}

// Two steps: "Check file" validates the workbook and shows what will change;
// only "Replace all data" actually deletes the old data and saves the new.
export default function UploadDialog({ stats, onClose, onReplaced }) {
  const [file, setFile] = useState(null);
  const [key, setKey] = useState(readKey);
  const [preview, setPreview] = useState(null);
  const [result, setResult] = useState(null);
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  const dialogRef = useRef(null);

  useEffect(() => {
    const el = dialogRef.current;
    el?.showModal();
    return () => el?.open && el.close();
  }, []);

  const remember = () => {
    try {
      sessionStorage.setItem(KEY_STORAGE, key);
    } catch {
      /* not critical */
    }
  };

  const run = async (dryRun) => {
    if (!file || !key) return;
    setBusy(true);
    setError(null);
    try {
      const r = await uploadWorkbook(file, key, { dryRun });
      remember();
      if (dryRun) setPreview(r);
      else {
        setResult(r);
        onReplaced(r.stats);
      }
    } catch (e) {
      setError(e.message);
      if (dryRun) setPreview(null);
    } finally {
      setBusy(false);
    }
  };

  const delta = (a, b) => {
    const d = b - a;
    return d === 0 ? 'no change' : d > 0 ? `+${d}` : `${d}`;
  };

  return (
    <dialog ref={dialogRef} className="dialog" onClose={onClose} onCancel={onClose}>
      <div className="dialog-head">
        <h2>Update data from Excel</h2>
        <button className="icon-btn" onClick={onClose} aria-label="Close">
          ×
        </button>
      </div>

      {result ? (
        <div className="dialog-body">
          <div className="notice success">
            Data replaced from <strong>{result.fileName}</strong>: now {result.incoming.groups} word groups and{' '}
            {result.incoming.words} Arabic words.
          </div>
          {result.backup && (
            <p className="muted small">
              The previous workbook was saved on the server as <code>data/{result.backup.replace(/\\/g, '/')}</code>.
            </p>
          )}
          <div className="dialog-actions">
            <button className="primary" onClick={onClose}>
              Done
            </button>
          </div>
        </div>
      ) : (
        <div className="dialog-body">
          <p className="muted small">
            Upload the full <em>Comparative Study of Words Database</em> workbook. All current data
            {stats ? ` (${stats.groups} groups, ${stats.words} words)` : ''} will be deleted and replaced with the
            contents of the file, exactly as entered. Any cards edited in the app are replaced too (a copy of the database is kept in data/backups first). The first sheet must keep the same header row.
          </p>

          <label className="field">
            <span>Excel file (.xlsx)</span>
            <input
              type="file"
              accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
              onChange={(e) => {
                setFile(e.target.files?.[0] ?? null);
                setPreview(null);
                setError(null);
              }}
            />
          </label>

          <label className="field">
            <span>Upload key</span>
            <input
              type="password"
              value={key}
              autoComplete="off"
              onChange={(e) => {
                setKey(e.target.value);
                setPreview(null);
              }}
            />
          </label>

          {error && <div className="notice error">{error}</div>}

          {preview && (
            <div className="preview">
              <div className="preview-title">
                <strong>{preview.fileName}</strong> is valid. Replacing will change:
              </div>
              <table>
                <thead>
                  <tr>
                    <th></th>
                    <th>Now</th>
                    <th>After upload</th>
                    <th></th>
                  </tr>
                </thead>
                <tbody>
                  <tr>
                    <td>Word groups</td>
                    <td>{preview.current.groups}</td>
                    <td>{preview.incoming.groups}</td>
                    <td className="muted">{delta(preview.current.groups, preview.incoming.groups)}</td>
                  </tr>
                  <tr>
                    <td>Arabic words</td>
                    <td>{preview.current.words}</td>
                    <td>{preview.incoming.words}</td>
                    <td className="muted">{delta(preview.current.words, preview.incoming.words)}</td>
                  </tr>
                </tbody>
              </table>
            </div>
          )}

          <div className="dialog-actions">
            <button className="ghost" onClick={onClose}>
              Cancel
            </button>
            {preview ? (
              <button className="primary" onClick={() => run(false)} disabled={busy}>
                {busy ? 'Replacing…' : 'Replace all data'}
              </button>
            ) : (
              <button className="primary" onClick={() => run(true)} disabled={busy || !file || !key}>
                {busy ? 'Checking…' : 'Check file'}
              </button>
            )}
          </div>
        </div>
      )}
    </dialog>
  );
}
