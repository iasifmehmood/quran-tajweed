import { useEffect, useRef, useState } from 'react';
import { fetchSelectedGroups } from './api.js';

// "Cart" view of the report: every selected word group with its Arabic words,
// references and roots, so items can be reviewed and removed before download.
export default function CartDialog({ selected, dataVersion, onRemove, onClear, onClose }) {
  const dialogRef = useRef(null);
  const [details, setDetails] = useState(() => new Map());
  const [error, setError] = useState(null);

  useEffect(() => {
    const el = dialogRef.current;
    el?.showModal();
    return () => el?.open && el.close();
  }, []);

  // Fetched once when the cart opens; removals are applied locally.
  useEffect(() => {
    fetchSelectedGroups(selected.map((s) => s.id), dataVersion)
      .then((groups) => setDetails(new Map(groups.map((g) => [g.id, g]))))
      .catch((e) => setError(e.message));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!selected.length) onClose();
  }, [selected.length, onClose]);

  return (
    <dialog ref={dialogRef} className="dialog cart" onClose={onClose} onCancel={onClose}>
      <div className="dialog-head">
        <h2>
          Report cart ({selected.length} group{selected.length === 1 ? '' : 's'})
        </h2>
        <button className="icon-btn" onClick={onClose} aria-label="Close">
          ×
        </button>
      </div>
      <div className="cart-body">
        {error && <div className="report-error">{error}</div>}
        <ol className="cart-list">
          {selected.map((s, i) => {
            const g = details.get(s.id);
            return (
              <li key={s.id} className="cart-item">
                <div className="cart-head">
                  <span className="cart-no">{i + 1}</span>
                  <span className="ur cart-title">{s.label}</span>
                  <button className="cart-remove" onClick={() => onRemove(s.id)} aria-label={`Remove ${s.label}`}>
                    Remove
                  </button>
                </div>
                {g ? (
                  <ul className="cart-words" dir="rtl">
                    {g.words.map((w) => (
                      <li key={w.id}>
                        <span className="ar">{w.arabic}</span>
                        <span className="cart-ref">{w.reference ? `(${w.reference})` : ''}</span>
                        <span className="ar cart-root">{w.root}</span>
                      </li>
                    ))}
                  </ul>
                ) : (
                  !error && <div className="cart-loading">Loading…</div>
                )}
              </li>
            );
          })}
        </ol>
      </div>
      <div className="dialog-actions cart-actions">
        <button className="ghost" onClick={onClear}>
          Remove all
        </button>
        <button className="primary" onClick={onClose}>
          Done
        </button>
      </div>
    </dialog>
  );
}
