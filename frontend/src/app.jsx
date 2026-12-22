import React from 'react';
import { Icon, btn } from './format.jsx';
import { TopBar } from './topbar.jsx';
import { Summary } from './summary.jsx';
import { DataTable } from './table.jsx';
import { Detail } from './detail.jsx';
import { CompareDock, CompareModal } from './compare.jsx';
import { ChatWidget } from './chat.jsx';
import { useSession } from './auth.jsx';
import { PeriodBar } from './period.jsx';
import { ChangesPage, hasPreviousPeriod } from './changes.jsx';
import { useRoute, navigate, changesHash } from './router.js';
import { Footer } from './footer.jsx';
import { MARKET_FIELDS, assertSplit } from './origin.js';
import { snapshotDate, formatSnapshot, periodLabel } from './snapshot.js';
import { sectorOf } from './sectors.js';

// ── Pipeline Controls ─────────────────────────────────────────────────────────

// Base URL for the data/pipeline API (FastAPI). Set VITE_PIPELINE_API to the deployed
// HTTPS URL at build time (see .env.production); falls back to localhost for `npm run dev`.
export var PIPELINE_API = import.meta.env.VITE_PIPELINE_API || 'http://127.0.0.1:8000';

// Shared secret for POST /api/pipeline/*, matching PIPELINE_ADMIN_TOKEN in the repo-root
// .env. Lives in frontend/.env.development.local (gitignored) and has NO production
// counterpart on purpose — a secret inlined into a public bundle is not a secret.
export var ADMIN_TOKEN = import.meta.env.VITE_PIPELINE_ADMIN_TOKEN || '';

// The pipeline tools (Refresh Holdings / Update Prices) trigger local scrape + merge jobs.
// Two independent ways to reveal them:
//   * VITE_ENABLE_PIPELINE=true — the local dev build (.env.development), no sign-in needed.
//   * an admin Supabase session — see auth.jsx, used on the deployed build.
// Both only control VISIBILITY. Authorisation lives server-side in backend/app/main.py,
// which requires PIPELINE_ADMIN_TOKEN and 404s without it. Revealing a button has never
// been the same as being allowed to press it.
export var PIPELINE_ENABLED = import.meta.env.VITE_ENABLE_PIPELINE === 'true';

// One cache-busting value per page load. At module scope rather than in a ref so it is
// genuinely constant for the session: re-running the loader effect (when the manifest
// arrives, say) must reuse the same URL, or the browser refetches data.json instead of
// serving it from cache.
var LOAD_ID = Date.now();

// Identity is `id`, not `ticker`. Unlisted holdings legitimately have no ticker, so
// keying rows or the pin/compare Sets off it would make every tickerless company the
// same company — the bug that used to alias George Weston with Canada Packers, just
// via null instead of a collision.
const withIds = (rows) => rows.map((row, i) => ({ ...row, id: `${row.ticker || 'x'}#${i}` }));

// Cache key for one period's rows. dataKey is part of it so that the bump a finished
// pipeline run makes retires every row cached under the files it has just rewritten.
const cacheKey = (dataKey, p) => `${dataKey}:${p ?? '__latest__'}`;

// A single row inside the Data Tools dropdown: icon tile · title + caption · chip.
export function ToolRow(props) {
  var disabled = props.disabled;
  return (
    <button
      onClick={disabled ? undefined : props.onClick}
      disabled={disabled}
      style={{
        display: 'flex', alignItems: 'center', gap: 13, width: '100%', textAlign: 'left',
        padding: '11px 12px', background: 'transparent', border: 'none', borderRadius: 'var(--r-md)',
        cursor: disabled ? 'not-allowed' : 'pointer', opacity: disabled ? 0.55 : 1,
        transition: 'background-color var(--dur-micro) var(--ease-out)',
      }}
      onMouseEnter={(e) => { if (!disabled) e.currentTarget.style.background = 'var(--row-hover)'; }}
      onMouseLeave={(e) => { e.currentTarget.style.background = 'transparent'; }}
    >
      <span style={{
        width: 38, height: 38, borderRadius: 'var(--r-sm)', flexShrink: 0,
        display: 'grid', placeItems: 'center',
        background: 'var(--row-hover)', border: '1px solid var(--line)', color: 'var(--ink)',
      }}>{props.icon}</span>
      <span style={{ flex: 1, minWidth: 0 }}>
        <span style={{ display: 'block', fontSize: 'var(--text-sm)', fontWeight: 600, color: 'var(--ink)' }}>{props.title}</span>
        <span style={{ display: 'block', fontSize: 'var(--text-xs)', color: 'var(--soft)', marginTop: 3 }}>{props.caption}</span>
      </span>
      {props.chip || null}
    </button>
  );
}

export function PipelineControls(props) {
  var defaultStatus = {
    is_running: false, job_type: null, step: '', progress: 0,
    message: 'Idle', started_at: null, completed_at: null, error: null,
    rate_limit: { metrics_runs_today: 0, max_per_day: 2, can_run: true },
  };

  var statusState  = React.useState(defaultStatus);
  var status       = statusState[0];
  var setStatus    = statusState[1];

  var onlineState  = React.useState(false);
  var online       = onlineState[0];
  var setOnline    = onlineState[1];

  var elapsedState = React.useState(0);
  var elapsed      = elapsedState[0];
  var setElapsed   = elapsedState[1];

  var prevRunning  = React.useRef(false);

  var openState    = React.useState(false);
  var open         = openState[0];
  var setOpen      = openState[1];
  var menuRef      = React.useRef(null);

  // Close the Data Tools menu on outside click
  React.useEffect(function() {
    if (!open) return;
    function onDown(e) { if (menuRef.current && !menuRef.current.contains(e.target)) setOpen(false); }
    window.addEventListener('mousedown', onDown);
    return function() { window.removeEventListener('mousedown', onDown); };
  }, [open]);

  // Poll every 3 s
  React.useEffect(function() {
    function poll() {
      fetch(PIPELINE_API + '/api/pipeline/status')
        .then(function(res) { return res.json(); })
        .then(function(d) {
          // Detect running → done transition
          if (prevRunning.current && !d.is_running && !d.error && d.completed_at) {
            if (props.onComplete) props.onComplete();
          }
          prevRunning.current = d.is_running;
          setStatus(d);
          setOnline(true);
        })
        .catch(function() { setOnline(false); });
    }
    poll();
    var id = setInterval(poll, 3000);
    return function() { clearInterval(id); };
  }, []);

  // Elapsed tick
  React.useEffect(function() {
    if (!status.is_running || !status.started_at) return;
    var t0 = new Date(status.started_at).getTime();
    var id = setInterval(function() {
      setElapsed(Math.floor((Date.now() - t0) / 1000));
    }, 1000);
    return function() { clearInterval(id); };
  }, [status.is_running, status.started_at]);

  function fmtTime(s) {
    return s >= 60 ? (Math.floor(s / 60) + 'm ' + (s % 60) + 's') : (s + 's');
  }

  // All clock/calendar parts are rendered in Winnipeg time, regardless of the
  // viewer's own timezone. Age is an absolute difference, so it's tz-agnostic.
  var TZ = 'America/Winnipeg';
  function fmtAt(iso) {
    if (!iso) return '';
    var d = new Date(iso);
    var ageMs = Date.now() - d.getTime();
    var DAY = 86400000, YEAR = 365 * DAY;

    // Less than a day old → "today at 11:27 PM" (12-hour clock).
    if (ageMs < DAY) {
      var time = new Intl.DateTimeFormat('en-US', {
        timeZone: TZ, hour: 'numeric', minute: '2-digit', hour12: true,
      }).format(d);
      return 'today at ' + time;
    }
    // Within the last year → day and month, e.g. "21 Jun".
    if (ageMs < YEAR) {
      return new Intl.DateTimeFormat('en-GB', {
        timeZone: TZ, day: 'numeric', month: 'short',
      }).format(d);
    }
    // Older than a year → month and year, e.g. "Jun 2024".
    return new Intl.DateTimeFormat('en-US', {
      timeZone: TZ, month: 'short', year: 'numeric',
    }).format(d);
  }

  function trigger(endpoint) {
    setOpen(false);
    fetch(PIPELINE_API + '/api/pipeline/' + endpoint, {
      method: 'POST',
      // Set only in .env.development.local (gitignored), so the public bundle sends
      // nothing and the deployed API keeps refusing. Signing in with Google reveals
      // these buttons but is NOT authorisation — the server only accepts this header.
      headers: ADMIN_TOKEN ? { 'x-admin-token': ADMIN_TOKEN } : {},
    })
      .then(function(res) {
        return res.json().then(function(data) {
          if (!res.ok) {
            // The gate answers 404 {"detail": ...} when no token is configured server-side,
            // which has no `error` key — without this branch it surfaced as a bare
            // "Failed to start pipeline" that said nothing about the actual cause.
            if (res.status === 404) {
              alert('The pipeline is local-only. These tools run against a backend on your '
                  + 'own machine and are disabled on the deployed API.');
              return;
            }
            alert(data.error || ('Failed to start pipeline (HTTP ' + res.status + ')'));
            return;
          }
          prevRunning.current = true;
          setElapsed(0);
          setStatus(function(s) {
            return Object.assign({}, s, {
              is_running: true, error: null, progress: 0,
              job_type: endpoint === 'fetch-clean' ? 'fetch_clean' : 'metrics_merge',
              started_at: new Date().toISOString(), completed_at: null,
            });
          });
        });
      })
      .catch(function() {
        alert('Cannot reach backend at ' + PIPELINE_API + '. Is uvicorn running?');
      });
  }

  var isRunning = status.is_running;
  var rl        = status.rate_limit;
  var pct       = status.progress;
  var isError   = !!status.error;
  var showBar   = isRunning || isError;
  var barColor  = isError ? 'var(--signal-2-text)' : 'var(--accent)';
  var displayElapsed = elapsed;

  var estLeft = null;
  if (isRunning && pct > 5 && displayElapsed > 0) {
    estLeft = Math.max(0, Math.round(((100 - pct) / pct) * displayElapsed));
  }

  var runsLeft = Math.max(0, rl.max_per_day - rl.metrics_runs_today);

  // Plain-language freshness headline for the status card — what a real user
  // wants to know: is this current, is it updating, or is the source down.
  var stateColor, headline;
  if (!online) {
    // -text, not the fill: stateColor draws a 1.5px border and tints the headline
    // beside it, and #F87171 is 2.52:1 on the light field — under the 3:1 WCAG asks
    // of a border you are meant to read as a state.
    stateColor = 'var(--signal-2-text)';
    headline = 'Source offline';
  } else if (isError) {
    stateColor = 'var(--signal-2-text)';
    headline = 'Update failed';
  } else if (isRunning) {
    stateColor = 'var(--accent)';
    headline = (status.job_type === 'fetch_clean' ? 'Refreshing holdings' : 'Updating prices') +
      '… ' + fmtTime(displayElapsed) + (estLeft !== null ? ' · ~' + fmtTime(estLeft) + ' left' : '');
  } else if (status.completed_at) {
    stateColor = 'var(--accent)';
    headline = 'Updated ' + fmtAt(status.completed_at);
  } else {
    stateColor = 'var(--accent)';
    headline = 'Current as of ' + (props.lastFetched || 'n/a');
  }

  // Pill chip styling for the menu rows: gold (ok), neutral with a firmer edge (limit reached), dim grey (soon).
  function chip(kind) {
    var warn = kind === 'warn', soon = kind === 'soon';
    return {
      fontFamily: 'var(--font-body)', fontSize: 'var(--text-xs)', fontWeight: 500, flexShrink: 0,
      padding: '2px 9px', borderRadius: 'var(--r-pill)',
      border: '1px solid ' + (warn ? 'color-mix(in srgb, var(--signal-2) 60%, transparent)'
        : soon ? 'var(--line)'
        : 'color-mix(in srgb, var(--accent) 45%, transparent)'),
      color: warn ? 'var(--signal-2-text)' : soon ? 'var(--soft)' : 'var(--accent-text)',
    };
  }
  var spinner = <span style={{ display: 'inline-flex', animation: 'spin 1s linear infinite', color: 'var(--accent-text)' }}><Icon name="refresh" size={17}/></span>;

  return (
    // No rule under it: the strip sits on the photograph, and a hairline across a
    // landscape reads as a crease in the picture.
    <div style={{ background: 'transparent' }}>
      <div style={{
        maxWidth: 'var(--page-max)', margin: '0 auto',
        padding: '16px var(--gutter) 0',
        display: 'flex', flexDirection: 'column', gap: 12,
      }}>

        {/* Status card + Data Tools menu */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 16, flexWrap: 'wrap' }}>

          {/* Left: live data status, a live role="status" chip on one line */}
          <div role="status" style={{
            display: 'inline-flex', alignItems: 'baseline', gap: 'var(--space-xs)',
            border: '1px solid ' + stateColor,
            // Opaque, so its words hold their contrast over any part of the sky.
            background: 'var(--surface)',
            borderRadius: 'var(--r-pill)', padding: '6px 16px',
            transition: 'border-color var(--dur-short) var(--ease-out)',
          }}>
            <span className="eyebrow" style={{ fontSize: 'var(--text-xs)', color: 'var(--sub)' }}>Live data</span>
            <span style={{ fontSize: 'var(--text-sm)', fontWeight: 500, whiteSpace: 'nowrap', color: (!online || isError) ? stateColor : undefined }}>
              {headline}
            </span>
          </div>

          {/* Right — Data Tools dropdown */}
          <div ref={menuRef} style={{ marginLeft: 'auto', position: 'relative' }}>
            <button
              onClick={() => setOpen(o => !o)}
              style={{ ...btn({ variant: open ? 'solid' : 'ghost', shape: 'pill' }), ...(open ? {} : { background: 'var(--nav-surface)', backdropFilter: 'blur(var(--glass-blur))' }) }}
              onMouseEnter={(e) => { if (!open) { e.currentTarget.style.background = 'var(--ink)'; e.currentTarget.style.color = 'var(--bg)'; } }}
              onMouseLeave={(e) => { if (!open) { e.currentTarget.style.background = 'var(--nav-surface)'; e.currentTarget.style.color = 'var(--ink)'; } }}
            >
              <Icon name="sliders" size={15}/>
              <span>Data tools</span>
              <span style={{ display: 'inline-flex', transition: 'transform var(--dur-short) var(--ease-in-out)', transform: open ? 'rotate(180deg)' : 'none' }}>
                <Icon name="chev-down" size={14}/>
              </span>
            </button>

            {open && (
              <div className="glass-float" style={{
                position: 'absolute', top: 'calc(100% + 10px)', right: 0, width: 344, zIndex: 60,
                padding: 8,
                animation: 'rise .12s ease-out',
              }}>
                <ToolRow
                  icon={isRunning && status.job_type === 'fetch_clean' ? spinner : <Icon name="download" size={17}/>}
                  title="Refresh holdings"
                  caption="Newest fund positions"
                  disabled={isRunning || !online}
                  onClick={() => trigger('fetch-clean')}
                />
                <ToolRow
                  icon={isRunning && status.job_type === 'metrics_merge' ? spinner : <Icon name="refresh" size={17}/>}
                  title="Update prices"
                  caption="Live prices · resets midnight"
                  disabled={isRunning || !rl.can_run || !online}
                  onClick={() => trigger('metrics-merge')}
                  chip={<span style={chip(runsLeft === 0 ? 'warn' : 'ok')}>{runsLeft} left</span>}
                />
                <ToolRow
                  icon={<Icon name="sparkle" size={17}/>}
                  title="AI report"
                  caption="Auto portfolio analysis"
                  disabled={true}
                  chip={<span style={chip('soon')}>soon</span>}
                />
              </div>
            )}
          </div>
        </div>

        {/* Progress bar */}
        {showBar && (
          <div style={{ animation: 'rise .2s ease-out' }}>
            <div style={{
              display: 'flex', justifyContent: 'space-between', alignItems: 'center',
              marginBottom: 4, fontSize: 'var(--text-xs)',
            }}>
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 7, color: isError ? 'var(--signal-2-text)' : 'var(--sub)' }}>
                {!isError && <span style={{ display: 'inline-flex', animation: 'spin 1s linear infinite', color: 'var(--accent-text)' }}><Icon name="refresh" size={12}/></span>}
                {isError ? status.error : (status.step || status.message)}
              </span>
              <span className="mono" style={{ fontSize: 'var(--text-xs)', color: 'var(--soft)', fontWeight: 600 }}>
                {pct}%
              </span>
            </div>
            <div style={{ height: 4, borderRadius: 'var(--r-pill)', background: 'var(--track)', overflow: 'hidden', position: 'relative' }}>
              <div style={{
                position: 'absolute', left: 0, top: 0, bottom: 0, width: '100%',
                transform: `scaleX(${pct / 100})`, transformOrigin: 'left', background: barColor,
                transition: 'transform var(--dur-long) var(--ease-out)',
              }}/>
              {isRunning && !isError && (
                <div style={{
                  position: 'absolute', top: 0, bottom: 0,
                  left: (pct * 0.5) + '%', width: '20%',
                  background: 'linear-gradient(90deg, transparent, var(--sheen), transparent)',
                  animation: 'pipeShimmer 1.6s ease-in-out infinite',
                }}/>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

// ── Main app composition ──────────────────────────────────────────────────────

export function App() {
  // Reveals the pipeline tools on the deployed build; see the note on PIPELINE_ENABLED.
  const { isAdmin } = useSession();
  const [data, setData] = React.useState(null);
  const [err, setErr] = React.useState(null);
  const [dataKey, setDataKey] = React.useState(0);
  const [theme, setTheme] = React.useState(() => localStorage.getItem('sov-theme') || 'dark');
  const [query, setQuery] = React.useState('');
  const [filters, setFilters] = React.useState({
    countries: [], sectors: [], recs: [],
    ownMin: 0, ownMax: 100,
    pinned: false,
  });
  // mvUsd, not mvNok. There is no NOK column, so a default of 'mvNok' left every
  // header showing the neutral ⇅ glyph while the caption under the title read
  // "Sorted by mvNok ↓" — the table asserted a sort no control could express and no
  // click could return to. USD value is the column that IS on screen, and it orders
  // the holdings identically.
  const [sort, setSort] = React.useState({ key: 'mvUsd', dir: 'desc' });
  const [pinned, setPinned] = React.useState(() => {
    try { return new Set(JSON.parse(localStorage.getItem('sov-pinned-v2') || '[]')); }
    catch { return new Set(); }
  });
  const [selected, setSelected] = React.useState(null);
  const [compareOn, setCompareOn] = React.useState(false);
  const [compared, setCompared] = React.useState(new Set());
  const [compareModal, setCompareModal] = React.useState(false);
  const [showColumns, setShowColumns] = React.useState(false);
  // Phone filter sheet. Lives here because the trigger is in the ledger header
  // (table.jsx) while the sheet renders at app level, clear of the ledger card's
  // overflow:hidden.
  const [filtersOpen, setFiltersOpen] = React.useState(false);
  // On a phone there is no width for 13 columns, so start with the four that
  // answer "what does the fund own and how much of it" — the rest stay one tap
  // away in the Columns menu or in the detail drawer. Evaluated once at mount:
  // a later resize must not clobber a choice the user has since made.
  const [columns, setColumns] = React.useState(() => {
    const wide = window.innerWidth > 640;
    return {
      rank:      { label: 'Rank',           visible: wide },
      name:      { label: 'Company',        visible: true },
      ticker:    { label: 'Ticker',         visible: wide },
      country:   { label: 'Country',        visible: wide },
      sector:    { label: 'Sector',         visible: wide },
      price:     { label: 'Price',          visible: wide },
      change:    { label: '24h change',     visible: true },
      range:     { label: '52-week range',  visible: wide },
      mvUsd:     { label: 'USD value',      visible: true },
      ownership: { label: 'Ownership %',    visible: true },
      rec:       { label: 'Analyst rec',    visible: wide },
      pe:        { label: 'P/E ratio',      visible: false },
      pin:       { label: 'Favourites',     visible: true },
    };
  });

  // cacheKey -> promise of rows. Switching back to a period already seen costs nothing,
  // and nothing survives the dataKey bump that follows a pipeline run.
  const cacheRef = React.useRef(new Map());
  // metrics.json is shared by every period, so it is fetched at most once per dataKey —
  // the pipeline's metrics_merge job rewrites it, so a run must not replay the old one.
  const metricsRef = React.useRef({ key: null, data: null });

  // Which reporting period is on screen. null until periods.json loads, and null
  // forever on a deploy that predates it — in which case the app behaves exactly as
  // it did before: one data.json, no picker.
  const [manifest, setManifest] = React.useState(null);
  const [period, setPeriod] = React.useState(null);
  const [switching, setSwitching] = React.useState(false);
  // Which page is on screen. What-changed is a route rather than a panel so it has a
  // URL of its own — see router.js.
  const route = useRoute();

  React.useEffect(() => {
    fetch('periods.json?v=' + LOAD_ID)
      .then(r => (r.ok ? r.json() : null))
      .then(m => { if (m?.periods?.length) { setManifest(m); setPeriod(m.latest); } })
      .catch(() => { /* no manifest: single-period site, nothing to select */ });
  }, []);

  // One loader for a period's joined rows, shared by the dashboard and the what-changed
  // page — which needs the rows of BOTH periods it compares, to open a removed company
  // in the drawer. The cache holds promises, so two callers asking for the same period
  // at the same moment share one request; a failed request is dropped so the next ask
  // retries instead of replaying the error.
  const loadRows = React.useCallback((p) => {
    const key = cacheKey(dataKey, p);
    const hit = cacheRef.current.get(key);
    if (hit) return hit;
    const bust = dataKey === 0 ? LOAD_ID : dataKey;
    const latest = !manifest || !p || p === manifest.latest;
    let req;
    if (latest) {
      // data.json is already joined, so the first paint is one request — exactly as
      // fast as before any of this existed.
      req = fetch('data.json?v=' + bust)
        .then(r => { if (!r.ok) throw new Error(`data.json returned ${r.status}`); return r.json(); })
        .then(rows => withIds(rows));
    } else {
      // A past period: NBIM's figures come from its own file, market data from the one
      // shared metrics.json. Joining here is what keeps the current price in a single
      // place instead of copied into all six period files.
      const holdings = fetch(`data-${p}.json?v=${bust}`)
        .then(r => { if (!r.ok) throw new Error(`data-${p}.json returned ${r.status}`); return r.json(); });
      const metrics = metricsRef.current.key === dataKey
        ? Promise.resolve(metricsRef.current.data)
        : fetch('metrics.json?v=' + bust)
            .then(r => { if (!r.ok) throw new Error(`metrics.json returned ${r.status}`); return r.json(); });
      req = Promise.all([holdings, metrics]).then(([hold, mets]) => {
        metricsRef.current = { key: dataKey, data: mets };
        assertSplit(hold[0]);
        return withIds(hold.map(h => {
          const m = mets[h.ticker] || {};
          const row = { ...h };
          // Every market field is set even when Yahoo has nothing, so a period row has
          // the identical shape to a data.json row and no component needs to care
          // which path loaded it.
          for (const f of MARKET_FIELDS) row[f] = m[f] ?? null;
          return row;
        }));
      });
    }
    cacheRef.current.set(key, req);
    req.catch(() => cacheRef.current.delete(key));
    return req;
  }, [dataKey, manifest]);

  // Load (or reload) data — re-runs when dataKey increments after pipeline completes,
  // and when the visitor picks a different period.
  React.useEffect(() => {
    const latest = !manifest || !period || period === manifest.latest;
    let cancelled = false;
    // Only a past period that is not yet cached shows the loading line: the latest one
    // is on screen from first paint, and a cached period resolves before it could show.
    if (!latest && !cacheRef.current.has(cacheKey(dataKey, period))) setSwitching(true);
    loadRows(period)
      .then(rows => { if (!cancelled) { setData(rows); setSwitching(false); } })
      .catch(e => { if (!cancelled) setErr(e.message); });
    return () => { cancelled = true; };
  }, [period, loadRows, manifest, dataKey]);

  // The switching screen (public/boot.js) holds until the page has its data and the
  // hour's photograph, so it lifts on the finished page rather than a half-drawn one.
  // An error lifts it too: the screen must never sit over the error state.
  React.useEffect(() => {
    if ((!data && !err) || !window.__bootDone) return;
    const img = document.querySelector('.r-hour img');
    const ready = img && !img.complete ? img.decode().catch(() => {}) : Promise.resolve();
    ready.then(() => window.__bootDone());
  }, [data, err]);

  // Theme effect
  React.useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
    localStorage.setItem('sov-theme', theme);
  }, [theme]);

  // Persist pinned to sov-pinned-v2, matching the key this reads from at mount.
  // Previously it wrote to 'sov-pinned'
  // and read from 'sov-pinned-v2', so a pin has never survived a reload since the key
  // was bumped — you pinned a company, refreshed, and it was gone with nothing to say
  // why. Safe to restore: an id is `${ticker}#${index}`, so a stale entry can only
  // fail to match a row, never match the wrong one.
  React.useEffect(() => {
    localStorage.setItem('sov-pinned-v2', JSON.stringify([...pinned]));
  }, [pinned]);

  // The ownership slider's ceiling is derived from the loaded data, so it has to be
  // recalibrated when the period changes. Leaving one period's ceiling in place while
  // showing another silently drops every holding above it: 2022's largest position is
  // 25.74% against 2025's 25.19%, so one company vanished from the table with no filter
  // chip to explain it — a filter that hides rows without saying so is worse than none.
  //
  // Only an untouched ceiling is moved. Once the visitor has dragged the slider, that is
  // their filter and switching period must not overwrite it.
  const autoOwnMax = React.useRef(null);
  React.useEffect(() => {
    if (!data || !data.length) return;
    const max = Math.max(...data.map(d => d.ownership || 0));
    const prevAuto = autoOwnMax.current;
    autoOwnMax.current = max;
    setFilters(f => (f.ownMax === 100 || f.ownMax === prevAuto ? { ...f, ownMax: max } : f));
  }, [data]);

  // Ownership-histogram bar selection ({ lo, hi, last } | null) — narrows the
  // table only, while the histogram itself keeps showing the full distribution.
  const [ownSel, setOwnSel] = React.useState(null);

  // Every filter as one check, so the sector chart can apply all of them but its own
  // (sectorBase) without a second copy of the rules drifting from this one.
  const passes = React.useCallback((c, skipSector = false) => {
    const q = query.toLowerCase();
    if (filters.countries.length && !filters.countries.includes(c.country)) return false;
    if (!skipSector && filters.sectors.length && !filters.sectors.includes(sectorOf(c))) return false;
    if (filters.recs.length && !filters.recs.includes(c.rec)) return false;
    const o = c.ownership || 0;
    if (o < filters.ownMin || o > filters.ownMax) return false;
    if (filters.pinned && !pinned.has(c.id)) return false;
    if (q && !((c.name || '').toLowerCase().includes(q) || (c.ticker || '').toLowerCase().includes(q))) return false;
    return true;
  }, [filters, pinned, query]);

  // Filter + sort (base set — drives the summary charts, excludes the histogram pick)
  const baseFiltered = React.useMemo(() => {
    if (!data) return [];
    let arr = data.filter(c => passes(c));
    // sort
    const k = sort.key, dir = sort.dir === 'desc' ? -1 : 1;
    arr.sort((a, b) => {
      const va = a[k], vb = b[k];
      if (va == null && vb == null) return 0;
      if (va == null) return 1;
      if (vb == null) return -1;
      if (typeof va === 'string') return va.localeCompare(vb) * dir;
      return (va - vb) * dir;
    });
    return arr;
  }, [data, passes, sort]);

  // The sector chart's set: every filter except the sector pick. Like the ownership
  // histogram below, the chart keeps showing the whole distribution and marks the
  // pick, rather than shrinking to the one sector at 100%.
  const sectorBase = React.useMemo(() => (data ? data.filter(c => passes(c, true)) : []), [data, passes]);

  // Table set — base set narrowed to the selected ownership-histogram bin.
  const filtered = React.useMemo(() => {
    if (!ownSel) return baseFiltered;
    return baseFiltered.filter(c => {
      const o = c.ownership || 0;
      // The chart leaves out companies at 0%, so a band must too or its table outgrows its count.
      return o > 0 && o >= ownSel.lo && o < ownSel.hi;
    });
  }, [baseFiltered, ownSel]);

  // Stable max ownership for bars
  const maxOwn = React.useMemo(() => (data && data.length) ? Math.max(...data.map(d => d.ownership || 0)) : 1, [data]);

  // Badge on the phone's Filters trigger. Counted the same way the pills count
  // theirs, so the collapsed badge and the open sheet never disagree.
  const activeFilterCount =
    filters.countries.length + filters.sectors.length + filters.recs.length +
    (filters.ownMin > 0 || filters.ownMax < maxOwn ? 1 : 0) +
    (filters.pinned ? 1 : 0);

  const togglePin = (ticker) => {
    setPinned(prev => {
      const s = new Set(prev);
      if (s.has(ticker)) s.delete(ticker); else s.add(ticker);
      return s;
    });
  };
  const toggleCompare = (ticker) => {
    setCompared(prev => {
      const s = new Set(prev);
      if (s.has(ticker)) s.delete(ticker);
      else if (s.size < 6) s.add(ticker);
      return s;
    });
  };
  const clearCompare = () => { setCompared(new Set()); setCompareOn(false); };

  const comparedRows = React.useMemo(() => {
    if (!data) return [];
    return data.filter(d => compared.has(d.id));
  }, [data, compared]);

  // When the MARKET data was fetched — not the reporting period. Derived in snapshot.js
  // so this cannot drift from the static pages or the assistant.
  const marketAsOf = React.useMemo(() => (data ? snapshotDate(data) : null), [data]);
  const lastFetched = React.useMemo(() => formatSnapshot(marketAsOf), [marketAsOf]);

  // The what-changed page carries its period in the URL, independent of the dashboard's
  // picker, so a link to it means the same thing whoever opens it. A bare #/changes, or
  // a period the manifest does not know, resolves to the latest.
  const onChangesPage = route.name === 'changes' && !!manifest;
  const changesPeriod = onChangesPage
    ? (manifest.periods.some(p => p.period === route.period) ? route.period : manifest.latest)
    : null;
  // The nav menu's period row, and the label under the brand, follow whichever page is up.
  const navPeriod = onChangesPage ? changesPeriod : period;

  // The header must follow the picker. Showing the fetch date there instead would put
  // "Aug 2026" above a table of 2022 holdings — the same class of mismatch that has
  // already produced three date bugs in this project.
  const headerDate = navPeriod ? periodLabel(navPeriod) : lastFetched;

  // A new page starts at the top. Skipped on mount, where the browser's own scroll
  // restoration is the right behaviour.
  const firstRoute = React.useRef(true);
  React.useEffect(() => {
    if (firstRoute.current) { firstRoute.current = false; return; }
    window.scrollTo(0, 0);
  }, [route.name]);

  if (err) {
    return <ErrorState message={err}/>;
  }

  if (!data) {
    return <LoadingState/>;
  }

  return (
    <>
      <Hour banner={onChangesPage} theme={theme}/>
      <TopBar
        data={data}
        query={query} setQuery={setQuery}
        theme={theme} setTheme={setTheme}
        onPick={(c) => setSelected(c)}
        lastFetched={headerDate}
        manifest={manifest}
        period={navPeriod}
        onChangePeriod={onChangesPage ? (p) => navigate(changesHash(p)) : setPeriod}
        changesActive={onChangesPage}
        onOpenChanges={() => navigate(changesHash(
          // The dashboard's period, unless it is the oldest on file and so has nothing
          // before it to compare against — then the latest.
          hasPreviousPeriod(manifest, period) ? period : manifest.latest
        ))}
        hasChanges={!!manifest && manifest.periods.length > 1}
      />

      {(PIPELINE_ENABLED || isAdmin) && (
        <PipelineControls onComplete={() => setDataKey(k => k + 1)} lastFetched={lastFetched} />
      )}

      {onChangesPage ? (
        <ChangesPage
          manifest={manifest}
          period={changesPeriod}
          loadRows={loadRows}
          pinned={pinned} togglePin={togglePin}
          lastFetched={lastFetched}
        />
      ) : (
      // Full width, so the ledger's closing photograph can run edge to edge; the
      // rest sits in the page container (.r-page, index.html).
      <main style={{
        // The bottom pad used to be 120px, holding the page clear of the chat
        // launcher. The footer band sits under here now and carries that job.
        padding: '22px 0 0',
        // minmax(0, 1fr): no section's content width can widen the page; a wide
        // ledger scrolls inside its own panel instead.
        display: 'grid', gridTemplateColumns: 'minmax(0, 1fr)', gap: 'var(--gap)',
      }}>
        <div className="r-page">
        <PeriodBar
          manifest={manifest}
          period={period}
          loading={switching}
          marketAsOf={marketAsOf}
        />

        <Summary
          data={data}
          filtered={baseFiltered}
          sectorBase={sectorBase}
          onPickCompany={setSelected}
          onSetFilter={({ sector }) => setFilters(f => ({ ...f, sectors: [sector] }))}
          activeSectors={filters.sectors}
          onClearSectors={() => setFilters(f => ({ ...f, sectors: [] }))}
          onOwnSelect={setOwnSel}
          periodInfo={manifest?.periods.find(p => p.period === period)}
        />
        </div>

        {/* The ledger closes the page over a second photograph, the one the
            What-changed page opens on: its sky behind the last rows, its land below. */}
        <section id="ledger" className="r-band" style={{
          '--band-img': 'url("/photos/austnesfjorden-lofoten-wide-1789.jpg")', '--band-pos': '50% 72%',
          scrollMarginTop: 'var(--space-3xl)',
        }}>
          <div className="r-page" style={{ paddingTop: 'var(--space-3xl)', gap: 16 }}>
          <DataTable
            data={filtered}
            allData={data}
            filters={filters}
            setFilters={setFilters}
            filtersOpen={filtersOpen}
            setFiltersOpen={setFiltersOpen}
            totalRows={data.length}
            columns={columns}
            setColumns={setColumns}
            showColumns={showColumns}
            setShowColumns={setShowColumns}
            activeFilterCount={activeFilterCount}
            sort={sort} setSort={setSort}
            pinned={pinned} togglePin={togglePin}
            compareOn={compareOn}
            setCompareOn={(v) => { setCompareOn(v); if (!v) setCompared(new Set()); }}
            compared={compared} toggleCompare={toggleCompare}
            onOpen={setSelected}
            maxOwnership={maxOwn}
          />

          {/* Footnote.
              Caveats live down here rather than beside the chart they describe.
              Inline, they read as part of the reading — three lines of hedging
              under the treemap looked like a result. The marker in the panel
              title ("Sector weight*") is what carries the reference. */}
          {/* It sits on the closing photograph, so it takes the type set on pictures. */}
          <p className="on-photo" style={{
            fontSize: 'var(--text-xs)', color: 'var(--hero-sub)', lineHeight: 1.5,
            padding: '4px 6px', margin: '0 0 2px', maxWidth: '75ch',
          }}>
            * Sector weight tile areas are approximate: the smallest sectors are
            enlarged so they stay clickable. Hover any tile for its true share;
            click one to filter.
          </p>
          </div>
        </section>
      </main>
      )}

      <Footer
        positions={data.length}
        period={navPeriod}
        pricesAsOf={lastFetched}
        hasChanges={!!manifest && manifest.periods.length > 1}
        onPhoto={!onChangesPage}
      />

      {selected && (
        <Detail
          company={selected}
          allData={data}
          onClose={() => setSelected(null)}
          onPickCompany={setSelected}
          pinned={pinned} togglePin={togglePin}
          lastFetched={lastFetched}
          period={period}
          isLatestPeriod={!manifest || period === manifest.latest}
        />
      )}

      {compareOn && compared.size > 0 && (
        <CompareDock
          companies={comparedRows}
          onRemove={(t) => setCompared(prev => { const s = new Set(prev); s.delete(t); return s; })}
          onClear={clearCompare}
          onExpand={() => setCompareModal(true)}
          onOpenCompany={(c) => setSelected(c)}
        />
      )}

      {compareModal && (
        <CompareModal
          companies={comparedRows}
          onClose={() => setCompareModal(false)}
          allData={data}
        />
      )}

      <ChatWidget theme={theme} />
    </>
  );
}

// One pulsing placeholder. Radius 18 and a --line border, so it is the same object
// the real card will be — a skeleton block that does not match the card replacing it
// is just a second layout.
/**
 * The hour: Dusk's photograph of land at the turn of the light behind the head. The
 * dashboard opens on an overcast sunset over Husøy in Senja; the What-changed page on
 * a cirrus front over Austnesfjorden in Lofoten. Both by Ximonic (Simo Räsänen),
 * Wikimedia Commons, CC BY-SA, credited in the footer. Served from public/photos,
 * because the production CSP allows same-origin images only. It sits under every
 * section (.r-hour, index.html) and is the page's largest paint, so it loads first.
 *
 * Under the glass finish glass.js draws the picture, and the light theme opens on
 * Lofoten too. This <img> then carries the alt text and fetches the one file it needs.
 */
const HOURS = {
  // Anchored right: the mountains on the left fall partly out of frame, which keeps
  // the dark mass off the head and the sunset band in view. Edited: mist added.
  page: { file: 'husoy-senja-mist', sizes: [960, 1280, 1561], w: 1561, h: 1008, pos: '100% 50%',
    alt: 'Husøy village on its island in Senja, Norway, under an overcast sunset, mist on the fjord' },
  // Edited: widened on both sides.
  banner: { file: 'austnesfjorden-lofoten-wide', sizes: [960, 1280, 1789], w: 1789, h: 879, pos: '50% 60%',
    alt: 'A cirrus cloud front over Austnesfjorden in Lofoten, Norway, in evening light' },
};

export function Hour({ banner = false, theme }) {
  const glass = document.documentElement.dataset.finish === 'glass';
  const hour = HOURS[banner || (glass && theme === 'light') ? 'banner' : 'page'];
  const src = (w) => `/photos/${hour.file}-${w}.jpg`;
  const largest = hour.sizes[hour.sizes.length - 1];
  return (
    <div className={`r-hour${banner ? ' is-banner' : ''}`} data-slot="hour"
      data-alt="A Norwegian landscape at the turn of the light, open sky across the top, 2400px wide or more">
      <img
        src={src(largest)}
        srcSet={glass ? undefined : hour.sizes.map(w => `${src(w)} ${w}w`).join(', ')}
        sizes="100vw" width={hour.w} height={hour.h} fetchPriority="high"
        style={{ objectPosition: hour.pos }}
        alt={hour.alt}/>
    </div>
  );
}

function Skel({ height, className = '', delay = 0, style = {} }) {
  return (
    <div className={className} style={{
      height,
      background: 'var(--surface)',
      border: '1px solid var(--line)',
      borderRadius: 'var(--r-xl)',
      animation: 'pulse 1.6s ease-in-out infinite',
      animationDelay: `${delay}s`,
      ...style,
    }}/>
  );
}

/**
 * The wait before data.json lands. It mirrors the page it is standing in for rather
 * than describing it: the old version sat on a 80px/32px gutter under a 48px headline
 * and laid out four equal cards, none of which is what arrives — so the whole page
 * jumped sideways and reflowed the moment the fetch resolved.
 *
 * Same gutter as <main>, same .r-hero grid and photograph, so it collapses with the
 * viewport exactly as the real thing does and there is one shape on screen from
 * first paint to last.
 */
export function LoadingState() {
  return (
    <div
      role="status" aria-live="polite" aria-busy="true"
      style={{
        maxWidth: 'var(--page-max)', margin: '0 auto',
        padding: '22px var(--gutter) 32px',
        display: 'grid', gridTemplateColumns: 'minmax(0, 1fr)', gap: 'var(--gap)',
      }}>
      <Hour theme={document.documentElement.dataset.theme}/>
      <span className="sr-only">Loading holdings…</span>
      <div className="r-hero" aria-hidden="true">
        <Skel height={220} delay={0} style={{ border: 'none', background: 'var(--glass)' }}/>
        <Skel height={480} delay={0.06} className="glass" style={{ border: 'none' }}/>
      </div>
      <Skel height={104} delay={0.12} className="glass" style={{ border: 'none' }}/>
      <div className="r-duo r-sec" aria-hidden="true">
        <Skel height={520} delay={0.3} style={{ border: 'none', background: 'var(--track)', opacity: 0.5 }}/>
        <Skel height={520} delay={0.36} className="glass" style={{ border: 'none' }}/>
      </div>
    </div>
  );
}

/**
 * data.json did not load. The page has no fallback content — there is nothing to show
 * but the failure — so this says what broke, what it means, and offers the one action
 * that can help, instead of dropping a bare stack trace on a red heading at 2.5:1.
 */
export function ErrorState({ message }) {
  return (
    <div style={{
      maxWidth: 'var(--page-max)', margin: '0 auto',
      padding: '22px var(--gutter) 32px',
    }}>
      <div className="card" role="alert" style={{ padding: 'clamp(24px, 4vw, 40px)', maxWidth: 640 }}>
        <h1 className="display" style={{
          fontSize: 'var(--text-2xl)', lineHeight: 1.15, margin: 0,
        }}>The holdings data did not load.</h1>
        <p style={{ fontSize: 14, lineHeight: 1.6, color: 'var(--sub)', margin: '10px 0 0' }}>
          This is usually a dropped connection or a deploy in progress. Reloading is
          the fastest thing to try; every holding is also readable without JavaScript
          at <a href="/holdings/" style={{ color: 'var(--accent-text)' }}>/holdings/</a>.
        </p>
        {/* overflowWrap, not a <pre>: an unbroken URL in the message used to push the
            page sideways on a phone. */}
        <div className="mono" style={{
          marginTop: 16, padding: '10px 12px',
          background: 'var(--row-hover)', border: '1px solid var(--line)', borderRadius: 'var(--r-md)',
          fontSize: 'var(--text-xs)', color: 'var(--soft)', overflowWrap: 'anywhere',
        }}>{message}</div>
        <button
          onClick={() => window.location.reload()}
          style={{ ...btn({ variant: 'primary', shape: 'pill' }), marginTop: 18 }}>
          Reload the page
        </button>
      </div>
    </div>
  );
}

