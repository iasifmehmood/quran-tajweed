import { useEffect, useMemo, useRef, useState } from 'react';
import { searchGroups, fetchStats, downloadReport, downloadReportJpg } from './api.js';
import ArabicKeyboard from './ArabicKeyboard.jsx';
import GroupCard from './GroupCard.jsx';
import ReportBar from './ReportBar.jsx';
import UploadDialog from './UploadDialog.jsx';
import EditDialog from './EditDialog.jsx';

const TYPES = [
  { id: 'all', label: 'All', hint: 'Search everywhere' },
  { id: 'arabic', label: 'Arabic word', hint: 'e.g. اعوذ — harakat optional' },
  { id: 'root', label: 'Root', hint: 'e.g. ع و ذ or عوذ' },
  { id: 'reference', label: 'Reference', hint: 'e.g. 2:67, or 2 for a whole surah' },
  { id: 'urdu', label: 'Urdu word', hint: 'e.g. پناہ' },
  { id: 'english', label: 'English word', hint: 'e.g. Refuge' },
  { id: 'translation', label: 'Explanation', hint: 'Search inside the Urdu / English explanations' },
];

const STORAGE_KEY = 'quran-words-report';

function readInitialParams() {
  const p = new URLSearchParams(window.location.search);
  const type = p.get('type');
  return { q: p.get('q') ?? '', type: TYPES.some((t) => t.id === type) ? type : 'all' };
}

// The selection is saved with the data version (import time) it belongs to,
// because group ids change when the data is replaced by an upload.
function loadSelection() {
  try {
    const v = JSON.parse(localStorage.getItem(STORAGE_KEY) || 'null');
    if (v && typeof v === 'object' && Array.isArray(v.items)) return v;
  } catch {
    /* fall through */
  }
  return { version: null, items: [] };
}

export default function App() {
  const initial = useMemo(readInitialParams, []);
  const [query, setQuery] = useState(initial.q);
  const [type, setType] = useState(initial.type);
  const [result, setResult] = useState({ groups: [], matchedWordIds: [] });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [stats, setStats] = useState(null);
  const [showKeyboard, setShowKeyboard] = useState(false);
  const [showUpload, setShowUpload] = useState(false);
  const [editing, setEditing] = useState(null);
  const [reloadToken, setReloadToken] = useState(0);
  const initialSelection = useMemo(loadSelection, []);
  const [selectionVersion, setSelectionVersion] = useState(initialSelection.version);
  // Ordered list of { id, label } so the report keeps the order groups were picked in.
  const [selected, setSelected] = useState(initialSelection.items);
  const inputRef = useRef(null);

  const applyStats = (s) => {
    setStats(s);
    setSelectionVersion((v) => {
      if (v && v !== s.importedAt) setSelected([]);
      return s.importedAt;
    });
  };

  useEffect(() => {
    fetchStats().then(applyStats).catch(() => {});
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify({ version: selectionVersion, items: selected }));
    } catch {
      /* storage unavailable; selection just won't persist */
    }
  }, [selected, selectionVersion]);

  useEffect(() => {
    const p = new URLSearchParams();
    if (query) p.set('q', query);
    if (type !== 'all') p.set('type', type);
    const qs = p.toString();
    window.history.replaceState(null, '', qs ? `?${qs}` : window.location.pathname);

    const ctrl = new AbortController();
    setLoading(true);
    const t = setTimeout(() => {
      searchGroups(query, type, ctrl.signal)
        .then((r) => {
          setResult(r);
          setError(null);
        })
        .catch((e) => e.name !== 'AbortError' && setError(e.message))
        .finally(() => !ctrl.signal.aborted && setLoading(false));
    }, 220);
    return () => {
      clearTimeout(t);
      ctrl.abort();
    };
  }, [query, type, reloadToken]);

  const matched = useMemo(() => new Set(result.matchedWordIds), [result]);
  const selectedIds = useMemo(() => new Set(selected.map((s) => s.id)), [selected]);

  const toggle = (g) =>
    setSelected((cur) =>
      cur.some((s) => s.id === g.id)
        ? cur.filter((s) => s.id !== g.id)
        : [...cur, { id: g.id, label: g.word_urdu ?? g.word_english ?? `#${g.serial}` }],
    );

  const addAllResults = () =>
    setSelected((cur) => {
      const have = new Set(cur.map((s) => s.id));
      const extra = result.groups
        .filter((g) => !have.has(g.id))
        .map((g) => ({ id: g.id, label: g.word_urdu ?? g.word_english ?? `#${g.serial}` }));
      return [...cur, ...extra];
    });

  // Swap the saved card into the results and keep its report label current.
  const applyEdited = (g) => {
    setResult((r) => ({ ...r, groups: r.groups.map((x) => (x.id === g.id ? g : x)) }));
    setSelected((cur) =>
      cur.map((s) => (s.id === g.id ? { ...s, label: g.word_urdu ?? g.word_english ?? `#${g.serial}` } : s)),
    );
  };

  const searchFor = (q, t) => {
    setQuery(q);
    setType(t);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const insertText = (text) => {
    const el = inputRef.current;
    if (!el) return setQuery((q) => q + text);
    const start = el.selectionStart ?? query.length;
    const end = el.selectionEnd ?? query.length;
    const next =
      text === '\b'
        ? start === end
          ? query.slice(0, Math.max(0, start - 1)) + query.slice(end)
          : query.slice(0, start) + query.slice(end)
        : query.slice(0, start) + text + query.slice(end);
    setQuery(next);
    const caret = text === '\b' ? (start === end ? Math.max(0, start - 1) : start) : start + text.length;
    requestAnimationFrame(() => {
      el.focus();
      el.setSelectionRange(caret, caret);
    });
  };

  const activeType = TYPES.find((t) => t.id === type);

  return (
    <div className="app">
      <header className="masthead">
        <div className="masthead-inner">
          <div>
            <h1>
              Comparison of Words <span className="ur">الفاظ کا تقابلی جائزہ</span>
            </h1>
            {stats && (
              <p className="sub">
                {stats.groups} word groups · {stats.words} Arabic words
              </p>
            )}
          </div>
          {stats?.uploadEnabled && (
            <button className="masthead-btn" onClick={() => setShowUpload(true)}>
              Update data
            </button>
          )}
        </div>
      </header>

      {editing && <EditDialog group={editing} onClose={() => setEditing(null)} onSaved={applyEdited} />}

      {showUpload && (
        <UploadDialog
          stats={stats}
          onClose={() => setShowUpload(false)}
          onReplaced={(s) => {
            applyStats(s);
            setReloadToken((t) => t + 1);
          }}
        />
      )}

      <main className="container">
        <section className="search-panel" aria-label="Search">
          <div className="type-tabs" role="tablist">
            {TYPES.map((t) => (
              <button
                key={t.id}
                role="tab"
                aria-selected={type === t.id}
                className={type === t.id ? 'active' : ''}
                onClick={() => setType(t.id)}
              >
                {t.label}
              </button>
            ))}
          </div>
          <div className="search-row">
            <input
              ref={inputRef}
              type="search"
              dir="auto"
              value={query}
              placeholder={activeType.hint}
              onChange={(e) => setQuery(e.target.value)}
              aria-label="Search query"
              autoFocus
            />
            <button
              className={`kbd-toggle ${showKeyboard ? 'on' : ''}`}
              onClick={() => setShowKeyboard((v) => !v)}
              title="Arabic keyboard"
              aria-pressed={showKeyboard}
            >
              ا ب ت
            </button>
          </div>
          {showKeyboard && <ArabicKeyboard onKey={insertText} />}
        </section>

        <div className="results-head">
          <span>
            {loading
              ? 'Searching…'
              : error
                ? ''
                : query.trim()
                  ? `${result.groups.length} group${result.groups.length === 1 ? '' : 's'} found`
                  : `All ${result.groups.length} groups`}
          </span>
          {!loading && result.groups.length > 0 && (
            <button className="link-btn" onClick={addAllResults}>
              Add all {result.groups.length} to report
            </button>
          )}
        </div>

        {error && <div className="notice error">{error}</div>}
        {!loading && !error && result.groups.length === 0 && (
          <div className="notice">No words match “{query}”. Try another search type or fewer letters.</div>
        )}

        <div className="results">
          {result.groups.map((g) => (
            <GroupCard
              key={g.id}
              group={g}
              matched={matched}
              selected={selectedIds.has(g.id)}
              onToggle={() => toggle(g)}
              onSearch={searchFor}
              onEdit={stats?.uploadEnabled ? () => setEditing(g) : undefined}
            />
          ))}
        </div>
      </main>

      <ReportBar
        selected={selected}
        onRemove={(id) => setSelected((cur) => cur.filter((s) => s.id !== id))}
        onClear={() => setSelected([])}
        onDownloadJpg={(date) => downloadReportJpg(selected.map((s) => s.id), date, selectionVersion)}
        dataVersion={selectionVersion}
        onDownload={(date) => downloadReport(selected.map((s) => s.id), date, selectionVersion)}
      />
    </div>
  );
}
