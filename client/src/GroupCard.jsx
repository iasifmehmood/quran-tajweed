import { useState } from 'react';

// Only cells that are a clean "surah:ayah" get a quran.com link; every value
// is still displayed exactly as stored.
function quranLink(ref) {
  const m = /^\s*(\d{1,3})\s*:\s*(\d{1,3})\s*$/.exec(ref ?? '');
  if (!m) return null;
  const s = Number(m[1]);
  const a = Number(m[2]);
  return s >= 1 && s <= 114 ? `https://quran.com/${s}/${a}` : null;
}

const editedLabel = (iso) =>
  new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });

export default function GroupCard({ group, matched, selected, onToggle, onSearch, onEdit }) {
  const [open, setOpen] = useState(false);
  const hasExplanations = group.words.some((w) => w.translation_urdu || w.translation_eng);

  return (
    <article className={`card ${selected ? 'selected' : ''}`}>
      <header className="card-head">
        <div className="serial" title="Serial# in the database">
          {group.serial ?? '—'}
        </div>
        <div className="titles">
          <div className="urdu-word ur">{group.word_urdu}</div>
          <div className="english-word">{group.word_english}</div>
        </div>
        {onEdit && (
          <button className="edit-btn" onClick={onEdit} title="Edit this card" aria-label="Edit card">
            <svg className="ico" viewBox="0 0 24 24" aria-hidden="true">
              <path d="M12 20h9M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z" />
            </svg>
            Edit
          </button>
        )}
        <label className="pick">
          <input type="checkbox" checked={selected} onChange={onToggle} />
          <span>{selected ? 'In report' : 'Add to report'}</span>
        </label>
      </header>

      <table className="words" dir="rtl">
        <thead>
          <tr>
            <th>عربی کا لفظ</th>
            <th>ریفرنس</th>
            <th>روٹ ورڈ</th>
          </tr>
        </thead>
        <tbody>
          {group.words.map((w) => {
            const link = quranLink(w.reference);
            return (
              <tr key={w.id} className={matched.has(w.id) ? 'hit' : ''}>
                <td className="ar">
                  <button className="cell-btn ar" onClick={() => onSearch(w.arabic ?? '', 'arabic')} disabled={!w.arabic}>
                    {w.arabic}
                  </button>
                </td>
                <td className="ref" dir="ltr">
                  {w.reference && (
                    <>
                      <button className="cell-btn" onClick={() => onSearch(w.reference, 'reference')}>
                        ({w.reference})
                      </button>
                      {link && (
                        <a className="ext" href={link} target="_blank" rel="noreferrer" title="Open ayah on quran.com">
                          ↗
                        </a>
                      )}
                    </>
                  )}
                </td>
                <td className="root ar">
                  <button className="cell-btn ar" onClick={() => onSearch(w.root ?? '', 'root')} disabled={!w.root}>
                    {w.root}
                  </button>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>

      <footer className="card-foot">
        <span className="meta">
          {group.assigned_to && <>Assigned to {group.assigned_to}</>}
          {group.date_assigned && <> · {group.date_assigned}</>}
          {group.edited_at && (
            <span className="edited" title={new Date(group.edited_at).toLocaleString()}>
              {(group.assigned_to || group.date_assigned) && ' · '}Edited on {editedLabel(group.edited_at)}
            </span>
          )}
        </span>
        {hasExplanations && (
          <button className="link-btn" onClick={() => setOpen((v) => !v)} aria-expanded={open}>
            {open ? 'Hide explanations' : 'Study explanations'}
          </button>
        )}
      </footer>

      {open && (
        <div className="explanations">
          {group.words.map((w) => (
            <div key={w.id} className="expl">
              <div className="expl-head">
                <span className="ar">{w.arabic}</span>
                {w.root && <span className="chip ar">{w.root}</span>}
                {w.reference && <span className="chip" dir="ltr">{w.reference}</span>}
              </div>
              {w.translation_urdu && (
                <p className="ur expl-ur" dir="rtl">
                  {w.translation_urdu}
                </p>
              )}
              {w.translation_eng && <p className="expl-en">{w.translation_eng}</p>}
              {Object.entries(w.raw)
                .filter(([col]) => col > 'J')
                .map(([col, v]) => (
                  <p key={col} className="expl-extra">
                    Column {col}: {v}
                  </p>
                ))}
            </div>
          ))}
        </div>
      )}
    </article>
  );
}
