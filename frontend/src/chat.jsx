import React from 'react';
import { Icon } from './format.jsx';
import { BirkAvatar } from './birk.jsx';
import { useIsPhone } from './filters.jsx';

// The chatbot backend runs as its own service (see /chatbot folder). The API key
// is held server-side there — it is never entered in, or stored by, the browser.
// In production, point this at your deployed chatbot URL via VITE_CHAT_API.
export var CHAT_API = import.meta.env.VITE_CHAT_API || 'http://127.0.0.1:8001';

// Shows an answer as plain text until answer.jsx is here to format it. That is fetched when
// the chat opens rather than with the page, as most visitors never need it. Not React.lazy:
// it would show the raw Markdown for 0.3s first, even with the file already loaded.
var Answer = function ({ text }) { return text; };
function loadAnswer() {
  import('./answer.jsx').then(function (m) { Answer = m.default; }, function () { /* stays plain */ });
}

var STARTERS = ['Biggest position?', 'Largest sector?'];

export function ChatWidget({ theme }) {
  var [open, setOpen] = React.useState(false);
  var [available, setAvailable] = React.useState(null); // null = unknown, then bool
  var [remaining, setRemaining] = React.useState(null);
  var [messages, setMessages] = React.useState([]);
  var [input, setInput] = React.useState('');
  var [busy, setBusy] = React.useState(false);
  var [offline, setOffline] = React.useState(false);
  var [beat, setBeat] = React.useState(null); // an expression that passes: 'reading' or 'happy'
  var scrollRef = React.useRef(null);
  var isPhone = useIsPhone();

  function refreshHealth() {
    fetch(CHAT_API + '/api/chat/health')
      .then(function (r) { return r.json(); })
      .then(function (d) {
        setAvailable(!!d.key_configured);
        setRemaining(d.requests_remaining_today);
      })
      .catch(function () { setOffline(true); });
  }

  // Check backend status the first time the panel opens.
  React.useEffect(function () {
    if (open && available === null) refreshHealth();
  }, [open]);

  // Keep the message list pinned to the latest.
  React.useEffect(function () {
    if (scrollRef.current) scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
  }, [messages, busy, open]);

  // 'reading' gives way to thinking, 'happy' to the resting face.
  React.useEffect(function () {
    if (!beat) return;
    var timer = setTimeout(function () { setBeat(null); }, beat === 'reading' ? 1500 : 2600);
    return function () { clearTimeout(timer); };
  }, [beat]);

  function send(question) {
    var text = question.trim();
    if (!text || busy || !available) return;

    var history = messages
      .slice(-10)
      .map(function (m) { return { role: m.role, text: m.text }; });

    var next = messages.concat([{ role: 'user', text: text }]);
    setMessages(next);
    setInput('');
    setBusy(true);
    setBeat('reading');

    fetch(CHAT_API + '/api/chat', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ message: text, history: history }),
    })
      .then(function (r) { return r.json().then(function (d) { return { ok: r.ok, d: d }; }); })
      .then(function (res) {
        if (!res.ok) {
          setBeat(null);
          setMessages(function (m) { return m.concat([{ role: 'model', error: true, text: res.d.error || 'Something went wrong.' }]); });
          return;
        }
        if (typeof res.d.requests_remaining_today === 'number') setRemaining(res.d.requests_remaining_today);
        setMessages(function (m) { return m.concat([{ role: 'model', text: res.d.reply }]); });
        setBeat('happy');
      })
      .catch(function () {
        setBeat(null);
        setMessages(function (m) { return m.concat([{ role: 'model', error: true, text: 'Cannot reach the assistant right now. Please try again later.' }]); });
      })
      .finally(function () { setBusy(false); });
  }

  function onKeyDown(e) {
    if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send(input); }
  }

  var statusText = offline
    ? 'assistant offline'
    : available === false
      ? 'assistant unavailable'
      : available
        ? 'Powered by Gemini' + (remaining == null ? '' : ' · ' + remaining + ' left today')
        : 'connecting…';

  var down = offline || available === false;
  var notice = offline
    ? 'Cannot reach the assistant service right now. Please try again later.'
    : 'The assistant is temporarily unavailable. Please try again later.';

  // Birk's ring runs whenever the server is being waited on: the first connection
  // (a sleeping Render instance takes up to a minute to wake) and every answer.
  var connecting = open && !down && available === null;
  var waiting = connecting || busy;

  var last = messages[messages.length - 1];
  var mood = down ? 'asleep'
    : busy ? (beat === 'reading' ? 'reading' : 'thinking')
      : beat === 'happy' ? 'happy'
        : input.trim() ? 'listening'
          : last && last.error ? 'sorry'
            : 'curious';

  function openPanel() {
    setOffline(false); // reopening after a failed connection tries again, so show it connecting
    setOpen(true);
    loadAnswer();
  }

  // ── Launcher button (collapsed) ──────────────────────────────────────────
  if (!open) {
    return (
      <button
        onClick={openPanel}
        title="Chat with Birk" aria-label="Chat with Birk, the assistant"
        style={{
          position: 'fixed', right: 24, bottom: 24, zIndex: 1000,
          width: 54, height: 54, padding: 0, borderRadius: 'var(--r-pill)',
          background: 'none', border: 'none', cursor: 'pointer',
          boxShadow: 'var(--shadow-pop)',
        }}
      >
        <BirkAvatar size={54} theme={theme} mood={mood} ring={waiting} />
      </button>
    );
  }

  // ── Open panel ───────────────────────────────────────────────────────────
  return (
    <div className={'glass-float r-chat' + (last ? ' is-talking' : '')}>
      <div style={{ position: 'absolute', top: 10, right: 10, zIndex: 1 }}>
        <IconButton title="Close" onClick={function () { setOpen(false); }}>
          <Icon name="x" size={18} />
        </IconButton>
      </div>

      {/* Before the first question: Birk at full size, with an introduction. */}
      {!last && (
        <div style={{ minHeight: 0, overflowY: 'auto', padding: isPhone ? '34px 24px 12px' : '50px 24px 12px', display: 'flex', flexDirection: 'column', alignItems: 'center', textAlign: 'center' }}>
          <BirkAvatar size={isPhone ? 72 : 114} theme={theme} mood={mood} disc={connecting} ring={connecting} />
          <h2 style={{ margin: '8px 0 0', fontSize: 'var(--text-xl)', fontWeight: 600, lineHeight: 1.2 }}>Hi! I&apos;m Birk.</h2>
          <p role={down ? 'status' : undefined} style={{ margin: '10px 0 0', fontSize: 14, lineHeight: 1.5 }}>
            {down ? notice : 'Your Sovereign Insights assistant. Ask me about companies, sectors, or valuation metrics like P/E and market cap.'}
          </p>
          <div style={{ marginTop: 8, fontSize: 'var(--text-xs)', color: 'var(--soft)' }}>{statusText}</div>
          {!down && (
            <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'center', gap: 8, marginTop: 28 }}>
              {STARTERS.map(function (q) {
                return <button key={q} className="r-chat-starter" disabled={!available} onClick={function () { send(q); }}>{q}</button>;
              })}
            </div>
          )}
        </div>
      )}

      {last && (
        <div style={{
          display: 'flex', alignItems: 'center', gap: 14,
          padding: '9px 52px 9px 16px', borderBottom: '1px solid var(--line)',
        }}>
          <BirkAvatar size={46} theme={theme} mood={mood} ring={waiting} />
          <div style={{ flex: 1, minWidth: 0 }}>
            <div style={{ fontSize: 'var(--text-md)', fontWeight: 600, lineHeight: 1.3 }}>Birk</div>
            <div style={{ fontSize: 'var(--text-xs)', color: 'var(--soft)' }}>{statusText}</div>
          </div>
        </div>
      )}

      {/* Unavailable / offline notice */}
      {last && down && (
        <div role="status" style={{ padding: '10px 14px', borderBottom: '1px solid var(--line)', background: 'var(--row-hover)', fontSize: 'var(--text-xs)', color: 'var(--soft)', lineHeight: 1.5 }}>
          {notice}
        </div>
      )}

      {/* Messages */}
      {last && <div ref={scrollRef} style={{ flex: 1, minHeight: 0, overflowY: 'auto', padding: 14, display: 'flex', flexDirection: 'column', gap: 10 }}>
        {messages.map(function (m, i) {
          var isUser = m.role === 'user';
          return (
            <div key={i} style={{ alignSelf: isUser ? 'flex-end' : 'flex-start', maxWidth: isUser ? '85%' : '100%' }}>
              <div style={{
                padding: '9px 12px', borderRadius: 'var(--r-md)',
                borderBottomRightRadius: isUser ? 4 : 13,
                borderBottomLeftRadius: isUser ? 13 : 4,
                background: isUser ? 'var(--accent)' : 'var(--row-hover)',
                color: isUser ? 'var(--accent-ink)' : m.error ? 'var(--bear-text)' : 'var(--ink)',
                border: isUser ? 'none' : `1px solid ${m.error ? 'color-mix(in srgb, var(--bear) 45%, transparent)' : 'var(--line)'}`,
                fontSize: 13, lineHeight: 1.5, whiteSpace: 'pre-wrap', overflowWrap: 'anywhere',
              }}>{isUser || m.error ? m.text : <Answer text={m.text} />}</div>
            </div>
          );
        })}
        {busy && (
          <div style={{ alignSelf: 'flex-start' }}>
            <div role="status" style={{ padding: '9px 12px', borderRadius: 'var(--r-md)', background: 'var(--row-hover)', border: '1px solid var(--line)', color: 'var(--soft)', fontSize: 'var(--text-xs)' }}>thinking…</div>
          </div>
        )}
      </div>}

      {/* Composer */}
      <div style={{ padding: 12, borderTop: '1px solid var(--line)', display: 'flex', gap: 8, alignItems: 'flex-end' }}>
        <textarea
          value={input}
          onChange={function (e) { setInput(e.target.value); }}
          onKeyDown={onKeyDown}
          aria-label="Your question for Birk"
          placeholder={down ? 'Assistant unavailable' : 'Ask Birk something…'}
          rows={1}
          disabled={busy || !available}
          style={{
            flex: 1, minWidth: 0, boxSizing: 'border-box', height: 44, resize: 'none', maxHeight: 96, padding: '11px 12px', borderRadius: 'var(--r-md)',
            border: '1px solid var(--field-line)', background: 'var(--surface)', color: 'var(--ink)',
            fontFamily: 'var(--font-body)', fontSize: 14, lineHeight: 1.4,
          }}
        />
        <button onClick={function () { send(input); }} disabled={busy || !input.trim() || !available} title="Send" style={{
          ...primaryBtn, width: 44, height: 44, padding: 0, display: 'grid', placeItems: 'center',
          opacity: busy || !input.trim() || !available ? 0.55 : 1, cursor: busy || !input.trim() || !available ? 'not-allowed' : 'pointer',
        }}>
          <Icon name="arrow-up" size={17} color="var(--accent-ink)" />
        </button>
      </div>

      {/* The assistant is also told to append a disclaimer to any answer that ranks or
          allocates, but a model can drop an instruction. This line cannot, so it is the
          one that actually guarantees the notice is on screen. */}
      <div style={{
        padding: '0 12px 10px', fontSize: 'var(--text-xs)', lineHeight: 1.4, color: 'var(--soft)', textAlign: 'center',
      }}>
        Not financial advice · figures are a historical snapshot of NBIM&apos;s disclosed holdings
        {/* The assistant reads data.json, which is always the newest period. Someone
            browsing 2022 who asks about it would get 2025 answers, so the limit is
            stated here rather than left to be discovered. */}
        {last && <><br/>The assistant always answers from the latest period, whichever one the page is showing.</>}
      </div>
    </div>
  );
}

var primaryBtn = {
  background: 'var(--accent)', color: 'var(--accent-ink)', border: 'none', borderRadius: 'var(--r-md)',
  padding: '8px 14px', fontFamily: 'var(--font-body)', fontSize: 12, fontWeight: 600,
  cursor: 'pointer', flexShrink: 0,
};

function IconButton({ children, onClick, title }) {
  return (
    <button
      onClick={onClick} title={title} aria-label={title}
      style={{
        width: 40, height: 40, borderRadius: 'var(--r-sm)', flexShrink: 0,
        display: 'grid', placeItems: 'center', cursor: 'pointer',
        background: 'transparent', border: 'none', color: 'var(--ink)',
      }}
      onMouseEnter={function (e) { e.currentTarget.style.background = 'var(--row-hover)'; }}
      onMouseLeave={function (e) { e.currentTarget.style.background = 'transparent'; }}
    >{children}</button>
  );
}
