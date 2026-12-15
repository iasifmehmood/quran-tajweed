import { useEffect, useRef, useState } from 'react';
import { saveGroup } from './api.js';

const KEY_STORAGE = 'quran-words-upload-key';

const readKey = () => {
  try {
    return sessionStorage.getItem(KEY_STORAGE) || '';
  } catch {
    return '';
  }
};

// Same layout as the card: header (serial, Urdu, English), the words table,
// then the explanations and assignment details, each as an editable field.
export default function EditDialog({ group, onClose, onSaved }) {
  const dialogRef = useRef(null);
  const [key, setKey] = useState(readKey);
  const [g, setG] = useState(() => ({
    serial: group.serial ?? '',
    word_urdu: group.word_urdu ?? '',
    word_english: group.word_english ?? '',
    assigned_to: group.assigned_to ?? '',
    date_assigned: group.date_assigned ?? '',
  }));
  const [words, setWords] = useState(() =>
    group.words.map((w) => ({
      id: w.id,
      arabic: w.arabic ?? '',
      reference: w.reference ?? '',
      root: w.root ?? '',
      translation_urdu: w.translation_urdu ?? '',
      translation_eng: w.translation_eng ?? '',
      extra: Object.fromEntries(Object.entries(w.raw).filter(([col]) => col > 'J')),
    })),
  );
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);

  useEffect(() => {
    const el = dialogRef.current;
    el?.showModal();
    return () => el?.open && el.close();
  }, []);

  const setWord = (i, patch) => setWords((cur) => cur.map((w, j) => (j === i ? { ...w, ...patch } : w)));

  const save = async () => {
    setBusy(true);
    setError(null);
    try {
      const updated = await saveGroup(group.id, { group: g, words }, key);
      try {
        sessionStorage.setItem(KEY_STORAGE, key);
      } catch {
        /* not critical */
      }
      onSaved(updated);
      onClose();
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <dialog ref={dialogRef} className="dialog edit-dialog" onClose={onClose} onCancel={onClose}>
      <div className="dialog-head">
        <h2>Edit card</h2>
        <button className="icon-btn" onClick={onClose} aria-label="Close">
          ×
        </button>
      </div>

      <div className="edit-body">
        <div className="edit-head">
          <label className="edit-field edit-serial">
            <span>Serial#</span>
            <input value={g.serial} onChange={(e) => setG({ ...g, serial: e.target.value })} />
          </label>
          <label className="edit-field edit-grow">
            <span>Word Urdu</span>
            <input className="ur" dir="rtl" value={g.word_urdu} onChange={(e) => setG({ ...g, word_urdu: e.target.value })} />
          </label>
          <label className="edit-field edit-grow">
            <span>Word English</span>
            <input value={g.word_english} onChange={(e) => setG({ ...g, word_english: e.target.value })} />
          </label>
        </div>

        <div className="edit-words">
          <div className="edit-words-head" dir="rtl">
            <span>عربی کا لفظ</span>
            <span>ریفرنس</span>
            <span>روٹ ورڈ</span>
          </div>
          {words.map((w, i) => (
            <div key={w.id} className="edit-word">
              <div className="edit-word-row" dir="rtl">
                <input className="ar" dir="rtl" aria-label="Arabic word" value={w.arabic} onChange={(e) => setWord(i, { arabic: e.target.value })} />
                <input dir="ltr" aria-label="Reference" value={w.reference} onChange={(e) => setWord(i, { reference: e.target.value })} />
                <input className="ar" dir="rtl" aria-label="Root" value={w.root} onChange={(e) => setWord(i, { root: e.target.value })} />
              </div>
              <label className="edit-field">
                <span>Explanation (Urdu)</span>
                <textarea
                  className="ur"
                  dir="rtl"
                  rows={2}
                  value={w.translation_urdu}
                  onChange={(e) => setWord(i, { translation_urdu: e.target.value })}
                />
              </label>
              <label className="edit-field">
                <span>Explanation (English)</span>
                <textarea rows={2} value={w.translation_eng} onChange={(e) => setWord(i, { translation_eng: e.target.value })} />
              </label>
              {Object.entries(w.extra).map(([col, v]) => (
                <label key={col} className="edit-field">
                  <span>Column {col}</span>
                  <textarea
                    rows={2}
                    value={v}
                    onChange={(e) => setWord(i, { extra: { ...w.extra, [col]: e.target.value } })}
                  />
                </label>
              ))}
            </div>
          ))}
        </div>

        <div className="edit-head">
          <label className="edit-field edit-grow">
            <span>Assigned to</span>
            <input value={g.assigned_to} onChange={(e) => setG({ ...g, assigned_to: e.target.value })} />
          </label>
          <label className="edit-field edit-grow">
            <span>Date assigned</span>
            <input value={g.date_assigned} onChange={(e) => setG({ ...g, date_assigned: e.target.value })} />
          </label>
        </div>

        <label className="edit-field">
          <span>Edit key</span>
          <input type="password" autoComplete="off" value={key} onChange={(e) => setKey(e.target.value)} placeholder="Same key as “Update data”" />
        </label>
        {error && <div className="notice error">{error}</div>}
      </div>

      <div className="dialog-actions edit-actions">
        <button className="ghost" onClick={onClose}>
          Cancel
        </button>
        <button className="primary" onClick={save} disabled={busy || !key}>
          {busy ? 'Saving…' : 'Save changes'}
        </button>
      </div>
    </dialog>
  );
}
