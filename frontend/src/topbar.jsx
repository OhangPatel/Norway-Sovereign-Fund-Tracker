import React from 'react';
import { createPortal } from 'react-dom';
import { fmt, Icon, BrandMark, iconBtnStyle } from './format.jsx';
import { useAnchoredMenu } from './filters.jsx';
import { classicOffered, goClassic } from './classic.js';
import { PeriodPicker } from './period.jsx';
import { periodLabel } from './snapshot.js';
import { sectorOf } from './sectors.js';
import { navigate, DASHBOARD_HASH } from './router.js';

// Top navigation bar with brand, search, theme toggle, and the menu holding the
// controls that scope the whole page — reporting period and what changed in it.
// UI 2.0: the bar floats inset from the page edges and the ticker band below it
// carries the bottom corners, so nav + band read as one card.

export function TopBar({
  data, query, setQuery, theme, setTheme, onPick, lastFetched,
  manifest, period, onChangePeriod, changesActive, onOpenChanges, hasChanges,
}) {
  const [focused, setFocused] = React.useState(false);
  const [active, setActive] = React.useState(0);
  const [condensed, setCondensed] = React.useState(false);
  // Phone only (<=640px). The bar there is one row — brand, then a search toggle and
  // a menu button — and these two hold what that row no longer has space for. Both are
  // inert on wider screens, where CSS hides the buttons that set them.
  const [menuOpen, setMenuOpen] = React.useState(false);
  const [searchOpen, setSearchOpen] = React.useState(false);
  // The period picker is a second level of the menu rather than a popover of its own:
  // anchoring one panel to another that can close under it is how menus lose their
  // alignment. Reset whenever the menu closes, so it always reopens on the root list.
  const [periodOpen, setPeriodOpen] = React.useState(false);
  // The ticker loops for as long as the page is open, so it carries its own pause.
  const [tickPaused, setTickPaused] = React.useState(false);
  // The search results drop from the field but render into <body> (useAnchoredMenu):
  // inside the bar they were glass nested in the bar's own glass, which only blurs
  // what is inside the bar, so the page under the list showed through sharp.
  const resultsOpen = focused && !!query;
  const { anchorRef: wrapRef, setMenu: setResults } = useAnchoredMenu(resultsOpen, 'stretch');
  const navRef = React.useRef(null);

  const matches = React.useMemo(() => {
    if (!query) return [];
    const q = query.toLowerCase();
    const list = data
      .filter(c => (c.name||'').toLowerCase().includes(q) || (c.ticker||'').toLowerCase().includes(q) || (c.country||'').toLowerCase().includes(q))
      .slice(0, 8);
    return list;
  }, [query, data]);

  // Ticker band content — the biggest positions and their 24h move. Direction
  // comes from the same `change` field the table sorts on; no new data.
  const ticks = React.useMemo(() => {
    return data
      .filter(c => c.ticker && c.change != null)
      .sort((a, b) => b.mvUsd - a.mvUsd)
      .slice(0, 16);
  }, [data]);

  React.useEffect(() => { setActive(0); }, [query]);

  React.useEffect(() => {
    const onKey = (e) => {
      // Slash to focus search
      if (e.key === '/' && document.activeElement.tagName !== 'INPUT') {
        const el = wrapRef.current?.querySelector('input');
        if (el) { e.preventDefault(); el.focus(); }
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  // Dismiss the phone menu the two ways a menu is always expected to close:
  // Escape, and a tap anywhere outside it.
  React.useEffect(() => {
    if (!menuOpen) return;
    const onKey = (e) => { if (e.key === 'Escape') setMenuOpen(false); };
    const onDown = (e) => { if (!navRef.current?.contains(e.target)) setMenuOpen(false); };
    window.addEventListener('keydown', onKey);
    window.addEventListener('pointerdown', onDown);
    return () => {
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('pointerdown', onDown);
    };
  }, [menuOpen]);

  React.useEffect(() => {
    if (!menuOpen) setPeriodOpen(false);
  }, [menuOpen]);

  // Opening search from the icon should put the caret in the field — otherwise it
  // costs two taps to do one thing.
  React.useEffect(() => {
    if (searchOpen) wrapRef.current?.querySelector('input')?.focus();
  }, [searchOpen]);

  // Animation 4 — past ~64px the bar condenses and the band collapses to 0.
  //
  // Two thresholds, not one. The band lives inside a position:sticky header and
  // animates its height over 320ms, so collapsing it changes layout enough to
  // nudge scrollY back across a single boundary. That flips the state, which
  // restores the band, which flips it again — a feedback loop that reads as
  // flicker for the whole length of the transition. Condensing at 64 but only
  // expanding again below 24 leaves a 40px dead zone, wider than any shift the
  // collapse itself can cause, so the state cannot oscillate.
  //
  // Coalesced into one read per frame: scroll fires far faster than paint, and
  // re-evaluating mid-transition is what made the loop so easy to hit.
  React.useEffect(() => {
    let frame = 0;
    const read = () => {
      frame = 0;
      const y = window.scrollY;
      setCondensed(isCondensed => (isCondensed ? y > 24 : y > 64));
    };
    const onScroll = () => { if (!frame) frame = requestAnimationFrame(read); };
    read();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      window.removeEventListener('scroll', onScroll);
      if (frame) cancelAnimationFrame(frame);
    };
  }, []);

  const handleKey = (e) => {
    if (!matches.length) return;
    if (e.key === 'ArrowDown') { e.preventDefault(); setActive(a => (a + 1) % matches.length); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setActive(a => (a - 1 + matches.length) % matches.length); }
    else if (e.key === 'Enter') { e.preventDefault(); onPick(matches[active]); setQuery(''); }
    else if (e.key === 'Escape') { setQuery(''); e.target.blur(); }
  };

  return (
    // --page-max and the gutter sit on the HEADER, not on navRef, and both matter.
    // On the header they give the nav the same box model as <main> and the footer,
    // which put max-width and padding on one element — with the cap on navRef
    // instead, the nav card ran the full 1680px while the cards below it were
    // inset by the gutter, so above ~1724px the nav was 22px wider on each side
    // than everything it sat on top of.
    // Leaving navRef unpadded is what keeps the nav menu right: it is the menu's
    // containing block, and an absolutely positioned `right: 0` resolves against its
    // padding edge — pad it and the panel hangs a gutter's width off the card. (The
    // search results render into <body>; see resultsOpen.)
    <header style={{
      position: 'sticky', top: 0, zIndex: 50,
      maxWidth: 'var(--page-max)', margin: '0 auto',
      padding: '16px var(--gutter) 0',
    }}>
      <div ref={navRef} style={{ position: 'relative' }}>
        {/* Nav shell — top corners only; the band below carries the bottom. */}
        <div className="nav-shell" style={{
          '--nav-h': condensed ? '56px' : '68px',
          // Glass: the bar rides over the photograph, then over the slate below it.
          background: 'var(--nav-surface)',
          backdropFilter: 'blur(var(--glass-blur)) saturate(1.35)',
          WebkitBackdropFilter: 'blur(var(--glass-blur)) saturate(1.35)',
          boxShadow: 'var(--glass-hi)',
          border: '1px solid var(--nav-line)',
          borderBottom: condensed ? '1px solid var(--nav-line)' : 'none',
          borderRadius: condensed ? 'var(--r-lg)' : 'var(--r-lg) var(--r-lg) 0 0',
        }}>
          <div className={`r-topbar${searchOpen ? ' search-open' : ''}`} style={{
            height: '100%',
            padding: '0 18px',
            gap: 18,
          }}>
            {/* Brand — the existing mark, re-mounted with a hairline divider after it.
                A button, not a div: the mark and wordmark are the way back to the
                dashboard from the changes page, which is what a site's logo is
                expected to do. It stays .r-brand so the phone rules that shrink and
                truncate this block (index.html) keep matching it. */}
            <button
              type="button"
              className="r-brand"
              onClick={() => navigate(DASHBOARD_HASH)}
              aria-label="Sovereign Insights, go to the dashboard"
              style={{
                display:'flex', alignItems:'center', gap: 12,
                background:'none', border:'none', padding: 0,
                font:'inherit', color:'inherit', textAlign:'left', cursor:'pointer',
              }}
            >
              <BrandMark size={28}/>
              <div>
                <div className="display" style={{ fontSize: 17, lineHeight: 1, fontWeight: 600, color: 'var(--nav-ink)', whiteSpace: 'nowrap' }}>
                  Sovereign <span style={{ color: 'var(--nav-accent-text)' }}>Insights</span>
                </div>
                <div className="eyebrow" style={{
                  marginTop: 4, fontSize: 'var(--text-xs)', whiteSpace: 'nowrap', color: 'var(--nav-soft)',
                }}>
                  {lastFetched}
                </div>
              </div>
              <span className="r-hide-sm" style={{
                width: 1, height: 30, marginLeft: 6,
                background: 'var(--nav-line)', flexShrink: 0,
              }}/>
            </button>

            {/* Search */}
            <div ref={wrapRef} className="r-search" style={{ position: 'relative', width: '100%', justifySelf:'stretch' }}>
              <div className="r-field" style={{
                display:'flex', alignItems:'center', gap: 10,
                padding: '0 14px',
                background: 'var(--nav-field)',
                border: '1px solid var(--field-line)',
                borderRadius: 'var(--r-pill)', height: 'var(--control-h-lg)',
              }}>
                <Icon name="search" size={15} color="var(--nav-soft)"/>
                <input
                  value={query}
                  onChange={e => setQuery(e.target.value)}
                  onFocus={() => setFocused(true)}
                  onBlur={() => setTimeout(() => setFocused(false), 120)}
                  onKeyDown={handleKey}
                  placeholder="Search companies by name, ticker or country"
                  style={{
                    flex: 1, minWidth: 0, height: '100%',
                    border: 'none', outline: 'none', background: 'transparent',
                    color: 'var(--nav-ink)', fontFamily: 'var(--font-body)', fontSize: 'var(--text-sm)',
                  }}
                />
              </div>

              {resultsOpen && createPortal(
                <div ref={setResults} className="glass-float" style={{
                  position: 'fixed', zIndex: 'var(--z-dropdown)',
                  overflow: 'hidden auto',
                  animation: 'rise .12s ease-out',
                  ...(matches.length ? null : { padding: '16px', color: 'var(--soft)', fontSize: 12 }),
                }}>
                  {matches.length === 0 && <>No companies matched &ldquo;{query}&rdquo;. Try a ticker, country, or partial name.</>}
                  {matches.map((m, i) => (
                    <div key={m.id}
                      onMouseDown={() => { onPick(m); setQuery(''); }}
                      onMouseEnter={() => setActive(i)}
                      style={{
                        padding: '11px 16px',
                        display: 'grid', gridTemplateColumns: '1fr auto auto', alignItems:'center', gap: 12,
                        background: i === active ? 'var(--row-hover)' : 'transparent',
                        cursor: 'pointer',
                        borderBottom: i < matches.length - 1 ? '1px solid var(--line)' : 'none',
                      }}>
                      <div>
                        <div style={{ fontSize: 14, fontWeight: 600, color: 'var(--ink)' }}>{m.name}</div>
                        <div style={{ fontSize: 'var(--text-xs)', color: 'var(--soft)' }}>{m.country} · {sectorOf(m, 'n/a')}</div>
                      </div>
                      <span className="mono" style={{ fontSize: 'var(--text-xs)', color: 'var(--sub)' }}>{m.ticker}</span>
                      <span className="mono" style={{ fontSize: 'var(--text-xs)', color: 'var(--soft)' }}>{fmt.money(m.mvUsd, 'USD', 1)}</span>
                    </div>
                  ))}
                </div>,
                document.body
              )}
            </div>

            {/* Right actions. The menu holds what scopes the whole page — Period,
                What changed, Theme — at every width, so the bar reads the same on a
                phone and on a desktop. Only the search TOGGLE is width-dependent —
                above 640px the field itself is in the bar, so the icon would be a
                second way to reach what is already there. CSS owns that breakpoint
                (see index.html). */}
            <div className="r-nav-actions">
              <NavIconBtn
                className="r-nav-search-toggle"
                onClick={() => { setSearchOpen(o => !o); setMenuOpen(false); }}
                label={searchOpen ? 'Close search' : 'Search companies'}
                expanded={searchOpen}
              >
                <Icon name={searchOpen ? 'x' : 'search'} size={17}/>
              </NavIconBtn>
              <NavIconBtn
                onClick={() => { setMenuOpen(o => !o); setSearchOpen(false); }}
                label={menuOpen ? 'Close menu' : 'Open menu'}
                expanded={menuOpen}
              >
                <Icon name={menuOpen ? 'x' : 'menu'} size={17}/>
              </NavIconBtn>
            </div>
          </div>
        </div>

        {/* Nav menu — Period, What changed and Theme, at every width. Absolute so
            opening it never reflows the page behind the sticky header. Width and
            horizontal anchoring live in CSS (index.html) so the panel can hug the
            button on wide screens and go full-bleed on a phone. */}
        {menuOpen && (
          <div className="r-nav-menu glass-float" role="menu" style={{
            position: 'absolute', top: '100%', marginTop: 8,
            zIndex: 60,
            overflow: 'hidden auto',
            // A menu taller than the viewport cannot be scrolled to; the picker's
            // year pills are what can push it there on a short screen.
            maxHeight: 'min(70vh, 560px)',
            animation: 'rise .12s ease-out',
          }}>
            {manifest && (
              <>
                <MenuRow
                  icon="clock"
                  active={periodOpen}
                  hint={period ? periodLabel(period) : null}
                  expanded={periodOpen}
                  onClick={() => setPeriodOpen(o => !o)}
                >Period</MenuRow>
                {periodOpen && (
                  <div style={{
                    padding: '14px 16px',
                    borderBottom: '1px solid var(--line)',
                    background: 'var(--row-hover)',
                  }}>
                    <PeriodPicker
                      manifest={manifest}
                      period={period}
                      onChange={(p) => { onChangePeriod(p); setMenuOpen(false); }}
                    />
                  </div>
                )}
              </>
            )}
            {/* Opens the what-changed page (#/changes/<period>) — a route, so the
                row reads as active while that page is up. */}
            {hasChanges && (
              <MenuRow
                icon="compare"
                active={changesActive}
                hint={changesActive ? 'Viewing' : null}
                onClick={() => { setMenuOpen(false); onOpenChanges(); }}
              >What changed in {periodLabel(period)}</MenuRow>
            )}
            {classicOffered() && (
              <MenuRow icon="export" hint="Until 1 Dec"
                onClick={() => { setMenuOpen(false); goClassic(); }}
              >Classic design</MenuRow>
            )}
            <MenuRow
              icon={theme === 'dark' ? 'sun' : 'moon'}
              hint={theme === 'dark' ? 'Dark' : 'Light'}
              last
              onClick={() => { setMenuOpen(false); setTheme(theme === 'dark' ? 'light' : 'dark'); }}
            >Theme</MenuRow>
          </div>
        )}

        {/* Ticker band — one continuous marquee line; carries the bottom corners. */}
        <div className={`tick-band${tickPaused ? ' is-paused' : ''}`} style={{
          position: 'relative',
          height: condensed ? 0 : 27,
          opacity: condensed ? 0 : 1,
          background: 'var(--nav-band)',
          borderRadius: '0 0 var(--r-lg) var(--r-lg)',
          overflow: 'hidden',
        }}>
          {!condensed && (
            <button type="button" onClick={() => setTickPaused(p => !p)}
              aria-label={tickPaused ? 'Play the ticker' : 'Pause the ticker'}
              aria-pressed={tickPaused}
              style={{
                position: 'absolute', right: 0, top: 0, bottom: 0, zIndex: 1,
                width: 34, display: 'grid', placeItems: 'center',
                background: 'var(--nav-band)', color: 'var(--nav-band-ink)',
                border: 'none', borderLeft: '1px solid var(--foot-line)', cursor: 'pointer',
              }}>
              <Icon name={tickPaused ? 'play' : 'pause'} size={12}/>
            </button>
          )}
          <div className="tick-view">
            <div className="tick-track">
              {[0, 1].map(copy => (
                <div key={copy} aria-hidden={copy === 1 ? 'true' : undefined}
                  style={{ display: 'flex', gap: 28, paddingRight: 28, paddingLeft: copy === 0 ? 18 : 0 }}>
                  {ticks.map(t => <Tick key={t.id} row={t}/>)}
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </header>
  );
}

// One ticker cell: neutral symbol, then arrow + value sharing a single
// coloured span at weight 600.
function Tick({ row }) {
  const up = row.change >= 0;
  return (
    <span className="mono" style={{
      fontSize: 11, lineHeight: '27px', whiteSpace: 'nowrap',
      color: 'var(--nav-band-ink)',
    }}>
      {row.ticker}{' '}
      <span style={{ color: up ? 'var(--tick-up)' : 'var(--tick-down)', fontWeight: 600 }}>
        {up ? '▲' : '▼'} {fmt.signedPct(row.change)}
      </span>
    </span>
  );
}

// Square icon button for the phone bar. Same outline treatment as TopBtn, sized as a
// touch target rather than a pill, and with a real aria-label since it has no text.
function NavIconBtn({ children, onClick, label, expanded, className }) {
  return (
    <button
      className={className}
      onClick={onClick}
      aria-label={label}
      aria-expanded={expanded}
      title={label}
      style={{
        ...iconBtnStyle({ large: true }),
        position: 'relative',
        // The expanded fill is --nav-invert, not --nav-ink: --nav-ink is a TEXT
        // colour and follows the nav card, so on the dark theme it is white —
        // filling with it would put lime on white at 1.2:1. And the nav's own
        // --nav-* line/ink tokens, not iconBtnStyle's --line/--sub: the shell is
        // a self-contained surface (STYLE_GUIDE §2) and does not inherit them.
        background: expanded ? 'var(--nav-invert)' : 'transparent',
        color: expanded ? 'var(--nav-invert-ink)' : 'var(--nav-ink)',
        border: `1px solid ${expanded ? 'var(--nav-invert)' : 'var(--nav-line)'}`,
      }}
    >
      {children}
    </button>
  );
}

// One row of the menu: icon, label, an optional state hint on the right, and — for
// rows that open a second level in place — a chevron saying so.
function MenuRow({ children, icon, onClick, active, hint, last, expanded }) {
  return (
    <button
      onClick={onClick}
      role="menuitem"
      aria-expanded={expanded}
      style={{
        width: '100%', display: 'flex', alignItems: 'center', gap: 12,
        padding: '14px 16px',
        background: active ? 'var(--row-hover)' : 'transparent',
        border: 'none',
        borderBottom: last ? 'none' : '1px solid var(--line)',
        color: 'var(--ink)', cursor: 'pointer', textAlign: 'left',
        fontFamily: 'var(--font-body)', fontSize: 14, fontWeight: 500,
      }}
    >
      <Icon name={icon} size={16} color="var(--sub)"/>
      <span style={{ flex: 1 }}>{children}</span>
      {hint && (
        <span style={{ fontSize: 'var(--text-xs)', color: 'var(--soft)' }}>{hint}</span>
      )}
      {expanded !== undefined && (
        <Icon name={expanded ? 'chev-up' : 'chev-down'} size={14} color="var(--soft)"/>
      )}
    </button>
  );
}

// TopBtn (the mono/uppercase nav pill) lived here and rendered Columns, Compare and
// Theme. Those three moved into the menu at every width, and nothing else imported
// it, so it went with them rather than sitting unused.
