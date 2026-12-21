import { useEffect, useRef } from 'react';

// Birk, the assistant's character: a small bird in a knitted beanie and round glasses.
// Drawn from the owner's design file (Birk.dc.html, "Expressions"), so the colours below
// are the illustration's own rather than page tokens. The hat and glasses swap between
// the themes so they read on slate and on bone.
const COLORS = {
  dark: { b1: '#8894c4', b2: '#4e5a8c', b3: '#262e54', s1: '#f0cb7c', s2: '#a9792c', lid: '#6470a3', h1: '#fffaf0', h2: '#eadfc8', h3: '#b5a583', rib: '#8f7e5a', pin: '#0f1113', pc: '#f7f6f2', pg: '#c9a227', g1: '#ffeab8', g2: '#efc876', g3: '#b0822f' },
  light: { b1: '#5a679c', b2: '#313c69', b3: '#161c3a', s1: '#dba94c', s2: '#8a5f1c', lid: '#465287', h1: '#4a5470', h2: '#262d3f', h3: '#10141e', rib: '#b9c3dd', pin: '#f7f2e6', pc: '#16181b', pg: '#c39236', g1: '#f3cf7d', g2: '#c39236', g3: '#8a621d' },
};

// One row per expression. eyes: where the pupils rest. lid: how far the eyelids are down.
// flaps: how far the hat's left and right flaps move. mouth: which of MOUTHS is drawn.
const MOODS = {
  curious: { eyes: [-6, 2], lid: 0, flaps: ['0px, 0px', '0px, 0px'], tilt: 0, pupil: 1, mouth: 'flat' },
  listening: { eyes: [0, 0], lid: 0, flaps: ['0px, -26px', '0px, -26px'], tilt: 0, pupil: 1.12, mouth: 'flat' },
  reading: { eyes: [-26, 14], lid: 0, flaps: ['0px, 6px', '0px, 6px'], tilt: 0, pupil: 0.86, mouth: 'flat' },
  thinking: { eyes: [18, -14], lid: 0.2, flaps: ['0px, 10px', '0px, -34px'], tilt: 5, pupil: 1, mouth: 'hmm' },
  happy: { eyes: [0, 0], lid: 1, flaps: ['0px, -16px', '0px, -16px'], tilt: 0, pupil: 1, mouth: 'smile' },
  sorry: { eyes: [0, 22], lid: 0.26, flaps: ['4px, 22px', '-4px, 22px'], tilt: -4, pupil: 1, mouth: 'sad' },
  asleep: { eyes: [0, 0], lid: 1, flaps: ['0px, 12px', '0px, 12px'], tilt: 0, pupil: 1, mouth: 'flat' },
};

const MOUTHS = {
  flat: 'M230 424Q280 406 332 424',
  smile: 'M230 414Q280 448 332 414',
  sad: 'M238 432Q280 408 324 432',
  hmm: 'M240 426Q284 416 322 420',
};

// Where the eyes wander while nobody moves the pointer.
const GLANCES = [[0.35, 0.05], [-0.8, 0.1], [0.8, -0.1], [-0.5, -0.5], [0.2, 0.6]];

const SPRING = 'cubic-bezier(.2,1.4,.4,1)';
const shift = ([x, y]) => `translate(${x}px, ${y}px)`;

// The bird alone, as wide as its container. Decorative: the words beside it carry the state.
function Birk({ theme, mood }) {
  const root = useRef(null);
  const body = useRef(null);
  const pupils = useRef(null);
  const lids = useRef(null);
  const c = COLORS[theme];
  const m = MOODS[mood];
  const id = 'birk-' + theme + '-';

  useEffect(() => {
    const eyes = pupils.current;
    // aim() writes to the element directly, so put the eyes back where this mood rests them.
    eyes.style.transition = '';
    eyes.style.transform = shift(MOODS[mood].eyes);
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

    const running = [];
    const loop = (el, frames, duration) => running.push(el.animate(frames, { duration, iterations: Infinity, easing: 'ease-in-out' }));
    if (mood === 'reading') {
      loop(eyes, [
        { transform: 'translate(-30px,14px)' }, { transform: 'translate(-8px,15px)', offset: 0.24 }, { transform: 'translate(12px,15px)', offset: 0.48 },
        { transform: 'translate(32px,14px)', offset: 0.76 }, { transform: 'translate(32px,14px)', offset: 0.86 }, { transform: 'translate(-30px,14px)' },
      ], 1500);
    }
    if (mood === 'thinking') {
      loop(eyes, [{ transform: 'translate(20px,-14px)' }, { transform: 'translate(-20px,-14px)' }, { transform: 'translate(20px,-14px)' }], 3000);
      loop(body.current, [{ transform: 'rotate(5deg)' }, { transform: 'rotate(-5deg)' }, { transform: 'rotate(5deg)' }], 3000);
    }
    if (mood === 'happy') {
      running.push(body.current.animate([
        { transform: 'translateY(0)' }, { transform: 'translateY(-7%)' }, { transform: 'translateY(0)' }, { transform: 'translateY(-3%)' }, { transform: 'translateY(0)' },
      ], { duration: 620, easing: 'ease-out' }));
    }

    const aim = (x, y, ms) => {
      eyes.style.transition = `transform ${ms}ms cubic-bezier(.2,.8,.2,1)`;
      eyes.style.transform = shift([x * 34, y * 34]);
    };

    let lastLook = 0;
    const look = (e) => {
      const r = root.current.getBoundingClientRect();
      const dx = e.clientX - (r.left + r.width / 2);
      const dy = e.clientY - (r.top + r.height * 0.55);
      const d = Math.hypot(dx, dy) || 1;
      const k = Math.min(1, d / (r.width * 1.2));
      lastLook = Date.now();
      aim(dx / d * k, dy / d * k, 90);
    };
    const follows = mood === 'curious' || mood === 'listening';
    if (follows) window.addEventListener('pointermove', look);

    const timer = setInterval(() => {
      if (mood === 'happy' || mood === 'asleep') return;
      if (Math.random() < 0.55) {
        const open = `scaleY(${MOODS[mood].lid})`;
        lids.current.animate([{ transform: open }, { transform: 'scaleY(1)' }, { transform: open }], { duration: 190, easing: 'ease-in-out' });
      }
      if (mood === 'curious' && Date.now() - lastLook > 2600) {
        const [x, y] = GLANCES[Math.floor(Math.random() * GLANCES.length)];
        aim(x, y, 260);
      }
    }, 1700);

    return () => {
      running.forEach((a) => a.cancel());
      window.removeEventListener('pointermove', look);
      clearInterval(timer);
    };
  }, [mood]);

  const flap = (i) => ({ transform: `translate(${m.flaps[i]})`, transition: `transform 0.35s ${SPRING}` });
  const pupil = { transformBox: 'fill-box', transformOrigin: '50% 50%', transform: `scale(${m.pupil})` };

  return (
    <span ref={root} style={{ display: 'block', position: 'relative', width: '100%', aspectRatio: '544 / 630' }}>
      <span ref={body} style={{ display: 'block', position: 'absolute', inset: 0, transformOrigin: '50% 100%', transform: `rotate(${m.tilt}deg)`, transition: `transform 0.4s ${SPRING}` }}>
        <svg viewBox="0 0 544 630" aria-hidden="true" focusable="false" style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', overflow: 'visible' }}>
          <defs>
            <linearGradient id={id + 'body'} x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor={c.b1} /><stop offset="0.5" stopColor={c.b2} /><stop offset="1" stopColor={c.b3} /></linearGradient>
            <linearGradient id={id + 'collar'} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor={c.s1} /><stop offset="1" stopColor={c.s2} /></linearGradient>
            <radialGradient id={id + 'dome'} cx=".36" cy=".25" r=".85"><stop offset="0" stopColor={c.h1} /><stop offset="0.55" stopColor={c.h2} /><stop offset="1" stopColor={c.h3} /></radialGradient>
            <linearGradient id={id + 'fold'} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor={c.h1} /><stop offset="1" stopColor={c.h3} /></linearGradient>
            <linearGradient id={id + 'bridge'} x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor={c.g1} /><stop offset="0.5" stopColor={c.g2} /><stop offset="1" stopColor={c.g3} /></linearGradient>
            <linearGradient id={id + 'beak'} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#ffc56a" /><stop offset="1" stopColor="#d0672a" /></linearGradient>
            <radialGradient id={id + 'eye'} cx=".5" cy=".45" r=".55"><stop offset="0" stopColor="#ffffff" /><stop offset="0.72" stopColor="#f6f3ee" /><stop offset="1" stopColor="#cfd2de" /></radialGradient>
            <clipPath id={id + 'lenses'}><circle cx="143" cy="345" r="86" /><circle cx="418" cy="345" r="86" /></clipPath>
          </defs>

          {/* Body, collar, and the shadow the hat drops on the face */}
          <path d="M72 232L72 480C70 540 52 566 44 600Q280 634 516 600C508 566 490 540 488 480L488 232Z" fill={`url(#${id}body)`} />
          <path d="M56 536Q280 574 504 536C508 560 512 580 516 600Q280 634 44 600C48 580 52 560 56 536Z" fill={`url(#${id}collar)`} />
          <path d="M76 250H484V284Q280 256 76 284Z" fill="#0c1020" opacity=".3" />

          {/* Beanie: dome, bobble, ribs, fold, crown pin, flaps */}
          <path d="M76 206C84 104 160 26 280 26C400 26 476 104 484 206Z" fill={`url(#${id}dome)`} />
          <circle cx="280" cy="24" r="17" fill={c.h2} />
          <path d="M280 46V168M238 48Q214 100 212 168M322 48Q346 100 348 168M198 62Q156 110 148 168M362 62Q404 110 412 168" fill="none" stroke={c.rib} strokeOpacity=".34" strokeWidth="8" strokeLinecap="round" />
          <rect x="56" y="168" width="448" height="84" rx="26" fill={`url(#${id}fold)`} />
          <path d="M150 186V234M190 186V234M370 186V234M410 186V234" stroke={c.rib} strokeOpacity=".32" strokeWidth="8" strokeLinecap="round" />
          <rect x="238" y="172" width="84" height="76" rx="16" fill={c.pin} />
          <g transform="translate(280 222) scale(0.36)">
            <path d="M-78 0V-74L-40 -36L0 -92L40 -36L78 -74V0Z" fill={c.pc} stroke={c.pc} strokeWidth="10" strokeLinejoin="round" />
            <rect x="-83" y="10" width="166" height="20" rx="6" fill={c.pg} />
          </g>
          <g style={flap(0)}><path d="M18 190C18 150 68 142 104 148C134 154 140 192 126 208C112 222 92 206 68 208C42 212 18 222 18 190Z" fill={`url(#${id}fold)`} /></g>
          <g style={flap(1)}><path d="M542 190C542 150 492 142 456 148C426 154 420 192 434 208C448 222 468 206 492 208C518 212 542 222 542 190Z" fill={`url(#${id}fold)`} /></g>

          {/* Glasses and eyes */}
          <path d="M236 338Q280 300 325 338" fill="none" stroke={`url(#${id}bridge)`} strokeWidth="14" />
          <circle cx="143" cy="345" r="92" fill={`url(#${id}eye)`} stroke={c.g2} strokeWidth="13" />
          <circle cx="418" cy="345" r="92" fill={`url(#${id}eye)`} stroke={c.g2} strokeWidth="13" />
          <path d="M66 300A92 92 0 0 1 180 261M341 300A92 92 0 0 1 455 261" fill="none" stroke={c.g1} strokeWidth="5" strokeLinecap="round" />
          <g ref={pupils} style={{ transform: shift(m.eyes) }}>
            <g style={pupil}><circle cx="143" cy="345" r="48" fill="#13161d" /><circle cx="126" cy="326" r="13" fill="#ffffff" /></g>
            <g style={pupil}><circle cx="418" cy="345" r="48" fill="#13161d" /><circle cx="401" cy="326" r="13" fill="#ffffff" /></g>
          </g>
          <g clipPath={`url(#${id}lenses)`}>
            <g ref={lids} fill={c.lid} stroke="#13161d" strokeWidth={mood === 'thinking' || mood === 'sorry' ? 14 : 0} style={{ transformBox: 'fill-box', transformOrigin: '50% 0%', transform: `scaleY(${m.lid})` }}>
              <path d="M46 248H240V434H46Z" /><path d="M321 248H515V434H321Z" />
            </g>
          </g>
          {mood === 'happy' && <path d="M94 366Q143 299 192 366M369 366Q418 299 467 366" fill="none" stroke="#13161d" strokeWidth="17" strokeLinecap="round" />}
          {mood === 'asleep' && <path d="M94 349Q143 398 192 349M369 349Q418 398 467 349" fill="none" stroke="#13161d" strokeWidth="17" strokeLinecap="round" />}

          {/* Beak */}
          <path d="M224 424C232 384 256 352 280 352C304 352 330 384 338 424C330 452 304 466 280 466C256 466 232 452 224 424Z" fill={`url(#${id}beak)`} />
          <path d={MOUTHS[m.mouth]} fill="none" stroke="#7c3413" strokeOpacity=".65" strokeWidth="7" strokeLinecap="round" />
        </svg>
      </span>
    </span>
  );
}

// Birk on a gold disc, `size` across, with the hat and flaps standing clear of it.
// `ring` runs a half circle round the disc while the server is being waited on.
// Without `disc` Birk stands alone in exactly the same place, so nothing jumps when it goes.
export function BirkAvatar({ size, theme, mood, disc = true, ring = false }) {
  const px = (n) => +(size * n).toFixed(2);
  const ringWidth = Math.max(2, Math.round(size * 0.03));
  return (
    <span style={{ position: 'relative', display: 'block', flex: 'none', width: size, height: size }}>
      {ring && (
        <span style={{
          position: 'absolute', inset: -2 * ringWidth, borderRadius: '50%', boxSizing: 'border-box',
          borderWidth: ringWidth, borderStyle: 'solid', borderColor: 'var(--accent-text) transparent transparent var(--accent-text)',
          animation: 'spin 1.1s linear infinite',
        }} />
      )}
      {disc && <span style={{ position: 'absolute', inset: 0, borderRadius: '50%', background: 'radial-gradient(circle at 50% 38%, #ffe7ae, #efc06a 58%, #d9923c)' }} />}
      {/* The box is wider and taller than the disc; its clip follows the disc's lower half
          and leaves everything above the middle open for the hat. */}
      <span style={{
        position: 'absolute', left: px(-0.15), bottom: 0, width: px(1.3), height: px(1.5),
        clipPath: disc ? `path('M0 0H${px(1.3)}V${px(1)}H${px(1.15)}A${px(0.5)} ${px(0.5)} 0 0 1 ${px(0.15)} ${px(1)}H0Z')` : 'none',
      }}>
        <span style={{ position: 'absolute', left: px(0.14), top: px(0.36), width: px(1.02) }}>
          <Birk theme={theme} mood={mood} />
        </span>
      </span>
    </span>
  );
}
