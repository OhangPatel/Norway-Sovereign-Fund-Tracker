import './glass.css';
import { SCENE, PANE } from './glass-shaders.js';
import { parseRoute } from './router.js';

// THE GLASS. One WebGL2 context draws the photograph behind the page and every pane on
// top of it. A pane is not a blur over the page: its shader traces a ray through a
// rounded slab and looks up where that ray lands in the photograph, so the whole pane
// bends what is behind it, strongest at the edge and easing off with no seam.
//
// It bends the photographs only: a shader cannot read the page, so an open menu shows the
// scenery through it and never the rows beneath.
//
// public/boot.js puts data-finish="glass" on <html> before first paint when the browser
// has WebGL2. If the glass then cannot start, giveUp() takes it off again, and the page
// is the plain Dusk design in index.html, which glass.css never touches.

const root = document.documentElement;
const glCanvas = document.createElement('canvas');
const gl = glCanvas.getContext('webgl2', { alpha: true, premultipliedAlpha: true, antialias: false, powerPreference: 'high-performance' });
const MARGIN = 160;     // how far past the screen a pane is drawn, so a fast scroll never shows a bare edge
const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
const mix = (a, b, t) => a + (b - a) * t;
const ease = (t) => t * t * (3 - 2 * t);

// ── The material, per theme and per kind of pane ──
// ink 0: light type, so bright parts of the scene are held down to `cap`.
// ink 1: dark type, so dark parts are lifted instead. Everything else is lens geometry, in CSS px.
const base = { depth: 104, rise: 40, bezel: 40, ior: 1.5, bulge: 34, zoom: 0.03, frost: 2, disperse: 0.14, cap: 0.42, gain: 0.85, sat: 1.08, stain: [1.05, 0.96, 0.97], warm: [1.55, 0.86, 0.46], tint: [0.05, 0.06, 0.10, 0.12], ink: 0, rim: 1, sheen: 0.09 };
const bar = { depth: 58, rise: 28, bezel: 28, bulge: 10, zoom: 0, frost: 1.8 }, slim = { ...bar, depth: 30, bezel: 14, rise: 14, frost: 1.2 };
const action = { ...bar, bezel: 22, rise: 22, cap: 1, gain: 1.1, ink: 1 };
const KINDS = [
  ['.nav-shell', 'bar'], ['.tick-band', 'slim'],
  ['.r-hero-actions button', 'action'], ['.r-foot-pill', 'slim'],
  ['.glass-float, .r-sheet', 'float'],
  ['#ledger .glass', 'sheet'], ['.glass', 'pane'],
];
const cut = (pane, sheet, floating, key) => ({
  pane, bar: { ...pane, ...bar }, slim: { ...pane, ...slim }, action: { ...pane, ...action, tint: key },
  sheet: { ...pane, ...sheet }, float: { ...pane, ...floating },
});
const day = { ...base, cap: 0.465, gain: 1.1, sat: 0.92, stain: [0.91, 1.0, 1.05], warm: [0.86, 1.02, 1.26], tint: [0.08, 0.28, 0.50, 0.12] };
// A sticky head shows its own part of the pane it sits on, so rows pass out of sight beneath it with no seam.
const HEADS = '.r-thead, .r-chg-thead, .r-detail-head';
const LOOK = {
  dark: cut(base, { frost: 5, cap: 0.32, tint: [0.05, 0.06, 0.10, 0.30] }, { frost: 9, cap: 0.28, tint: [0.06, 0.07, 0.11, 0.40] }, [0.98, 0.94, 0.86, 0.84]),
  light: cut(day, { frost: 5, cap: 0.42, tint: [0.05, 0.21, 0.37, 0.28] }, { frost: 9, cap: 0.38, tint: [0.05, 0.20, 0.35, 0.40] }, [1, 1, 1, 0.80]),
};

// Over the blue photograph even night glass takes the sky's hue, not the sunset's.
const tone = (m, key, blue) => m[key].map((v, i) => mix(v, day[key][i], blue));

// ── GL plumbing ──
const VERT = '#version 300 es\nvoid main(){ gl_Position = vec4(vec2(gl_VertexID % 2, gl_VertexID / 2) * 4. - 1., 0., 1.); }';
function program(frag) {
  const p = gl.createProgram();
  for (const [type, src] of [[gl.VERTEX_SHADER, VERT], [gl.FRAGMENT_SHADER, frag]]) {
    const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
    gl.attachShader(p, s);
  }
  gl.linkProgram(p);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
  const at = {};
  for (let i = 0; i < gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i++) { const u = gl.getActiveUniform(p, i); at[u.name] = [gl.getUniformLocation(p, u.name), u.type]; }
  const put = (values) => { for (const k in values) if (at[k]) { const [loc, type] = at[k], v = values[k];
    if (type === gl.SAMPLER_2D) gl.uniform1i(loc, v); else if (type === gl.FLOAT) gl.uniform1f(loc, v);
    else if (type === gl.FLOAT_VEC2) gl.uniform2fv(loc, v); else if (type === gl.FLOAT_VEC3) gl.uniform3fv(loc, v); else gl.uniform4fv(loc, v); } };
  return { use: () => gl.useProgram(p), put };
}
// 0 is dusk, the dark theme's hero. 1 is daylight: the light theme, the What-changed page
// and, in both themes, the ledger and the footer. Same files as HOURS in app.jsx, so the
// browser fetches each once.
const PHOTOS = [
  { src: '/photos/husoy-senja-mist-1561.jpg', w: 1561, h: 1008, ready: false },
  { src: '/photos/austnesfjorden-lofoten-wide-1789.jpg', w: 1789, h: 879, ready: false },
];
async function photograph(unit) {
  const img = new Image(); img.src = PHOTOS[unit].src; await img.decode();
  gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img);
  gl.generateMipmap(gl.TEXTURE_2D);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.MIRRORED_REPEAT);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.MIRRORED_REPEAT);
  PHOTOS[unit].ready = true;
}

// ── The camera. The photograph stays sharp for the whole page: the view starts on the
//    full frame, rises into the sky while the figures scroll by, and comes back down. ──
const CAM = {
  dusk: { top: [1, 1, 0.5], mid: [1.4, 0.62, 0.20], end: [1.2, 0.6, 0.3] },
  day: { top: [1, 0.5, 0.6], mid: [1.7, 0.52, 0.06], end: [1, 0.5, 0.72] },
};
function place(photo, cam, head, foot, W, H, drift) {
  const at = [0, 1, 2].map((i) => mix(mix(cam.mid[i] + (i === 1 ? drift : 0), cam.top[i], head), cam.end[i], foot));
  const s = Math.max(W / photo.w, H / photo.h) * at[0], w = photo.w * s, h = photo.h * s;
  // Like object-position: 0 puts the photograph's own edge on the screen's edge.
  return [(W - w) * clamp(at[1]), (H - h) * clamp(at[2]), w, h];
}

let ready = false, sceneProg, paneProg, env, edge;
const panes = new Map();       // element -> { ctx, kind, scrolls, host }
const light = { now: -2.2, want: -2.2, x: -9999, y: -9999 };
let awake = 0, frame = 0;
const wake = (ms = 0) => { awake = Math.max(awake, performance.now() + ms); if (!frame && ready) frame = requestAnimationFrame(draw); };

function sceneNow(W, H) {
  const y = scrollY, isLight = root.dataset.theme === 'light';
  const top = (sel) => { const el = document.querySelector(sel); return el ? el.getBoundingClientRect().top : Infinity; };
  const banner = !!document.querySelector('.r-hour.is-banner');
  const head = ease(clamp(1 - y / (H * 0.95)));
  const ledger = ease(clamp((H - top('#ledger')) / (H * 1.1)));
  const foot = ease(clamp((H * 0.9 - top('.r-foot-stage')) / (H * 0.6)));
  const legal = clamp((H - top('.r-foot-bar')) / (H * 0.35));
  const rest = (1 - head) * (1 - foot), drift = 0.16 * Math.sin(y / 1700);
  const blue = !PHOTOS[1].ready ? 0 : !PHOTOS[0].ready || isLight || banner ? 1 : ledger;
  return {
    uView: [W, H], uA: 0, uB: 1, uTexA: [PHOTOS[0].w, PHOTOS[0].h], uTexB: [PHOTOS[1].w, PHOTOS[1].h],
    uFitA: place(PHOTOS[0], CAM.dusk, head, foot, W, H, drift), uFitB: place(PHOTOS[1], CAM.day, head, foot, W, H, drift),
    uMix: blue, uKnee: Math.max(rest, legal),
    uVeil: isLight ? [0.05, 0.17, 0.36, Math.max(rest * 0.04, legal * 0.34)] : [0.05, 0.05, 0.09, Math.max(rest * 0.48, legal * 0.72, blue * 0.42)],
  };
}

// Every piece of a frame is drawn on one sheet, the GL canvas, and only then copied out.
// Safari re-reads the whole canvas for the first copy after any drawing, so drawing and
// copying piece by piece took it to 15 frames a second.
let sheet = [];
const piece = (prog, uniforms, w, h, ctx, px) => sheet.push({ prog, uniforms, ctx, w: Math.round(w * px), h: Math.round(h * px) });
function print() {
  // Tallest first, left to right in rows.
  sheet.sort((a, b) => b.h - a.h);
  const W = Math.max(...sheet.map((s) => s.w)); let x = 0, y = 0, H = 0;
  for (const s of sheet) { if (x + s.w > W) { x = 0; y = H; } s.x = x; s.y = y; x += s.w; H = Math.max(H, y + s.h); }
  // The whole canvas is what a copy costs, so it is kept close to what the frame needs.
  const c = glCanvas, ch = Math.ceil(H / 256) * 256;
  if (c.width !== W || c.height < H || c.height > ch * 1.5) { c.width = W; c.height = ch; }
  gl.viewport(0, 0, c.width, c.height); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
  for (const { prog, uniforms, x, y, w, h } of sheet) {
    const up = c.height - y - h;                     // GL counts from the bottom
    gl.viewport(x, up, w, h); prog.use(); prog.put({ ...uniforms, uAt: [x, up] }); gl.drawArrays(gl.TRIANGLES, 0, 3);
  }
  for (const { ctx, x, y, w, h } of sheet) {
    const to = ctx.canvas;
    if (to.width !== w || to.height !== h) { to.width = w; to.height = h; } else ctx.clearRect(0, 0, w, h);
    ctx.drawImage(c, x, y, w, h, 0, 0, w, h);
  }
  sheet = [];
}

const style = (c, want) => { const had = c._style ??= {}; for (const k in want) if (had[k] !== want[k]) c.style[k] = had[k] = want[k]; };

// A device that cannot keep up gets a coarser picture while the page is moving, and the
// full one as soon as it stops. `pace` is the running time between frames of a scroll, in ms.
let scrolled = 0, before = 0, pace = 16, slow = false;

function draw(now) {
  frame = 0;
  if (!ready) return;
  const moving = now - scrolled < 140;
  if (moving) {
    if (now - before < 200) pace += (now - before - pace) * 0.12;
    if (pace > 20) slow = true;
    if (slow) awake = Math.max(awake, now + 200);
  }
  before = now;
  const W = innerWidth, H = innerHeight, px = Math.min(devicePixelRatio || 1, slow && moving ? 1.25 : 2);
  light.now += (light.want - light.now) * 0.12;
  if (Math.abs(light.want - light.now) > 0.004) awake = Math.max(awake, now + 40);
  const look = LOOK[root.dataset.theme === 'light' ? 'light' : 'dark'], dir = [Math.cos(light.now), Math.sin(light.now)];
  // Measure everything first and draw second: mixing the two makes the browser lay the page out again for each pane.
  const scene = sceneNow(W, H), nav = document.querySelector('.tick-band') ?? document.querySelector('.nav-shell');
  const strip = nav ? Math.round(Math.max(0, nav.getBoundingClientRect().bottom) + 34) : 0, seen = [];
  for (const [el, pane] of panes) {
    if (!el.isConnected) { panes.delete(el); sizes.unobserve(el); continue; }
    const r = el.getBoundingClientRect(), w = el.offsetWidth, h = el.offsetHeight;
    if (w < 8 || h < 8 || r.bottom < -MARGIN || r.top > H + MARGIN) continue;
    const s = getComputedStyle(el), whole = pane.host ?? el, b = pane.host ? whole.getBoundingClientRect() : r, bw = whole.offsetWidth, bh = whole.offsetHeight;
    seen.push({ pane, r, w, h, b, bw, bh, round: Math.min(parseFloat((pane.host ? getComputedStyle(whole) : s).borderTopLeftRadius) || 0, bw / 2, bh / 2), pad: pane.scrolls && [parseFloat(s.paddingTop), parseFloat(s.paddingLeft)] });
  }
  // The photographs hold about 1.2 dots per CSS px, so drawing the page's ground any finer adds nothing.
  const ground = Math.min(px, slow && moving ? 1 : 1.25);
  piece(sceneProg, { ...scene, uPx: ground, uSize: [W, H], uFade: 0 }, W, H, env, ground);
  // Content melts into the photograph before it reaches the bar, as it does on iOS.
  if (strip) { style(edge.canvas, { height: `${strip}px` }); piece(sceneProg, { ...scene, uPx: ground, uSize: [W, strip], uFade: 44 }, W, strip, edge, ground); }
  for (const { pane, r, w, h, b, bw, bh, round, pad } of seen) {
    // A tall pane is drawn only where it can be seen.
    const ch = pane.scrolls ? h : Math.min(h, H + MARGIN * 2), off = pane.scrolls ? 0 : clamp(-r.top - MARGIN, 0, h - ch);
    const m = look[pane.kind];
    style(pane.ctx.canvas, { height: `${ch}px`, width: `${w}px`, transform: off ? `translateY(${off}px)` : 'none', ...(pad && { margin: `${-pad[0]}px 0 ${pad[0] - ch}px ${-pad[1]}px` }) });
    // Thin glass bends less than thick: a low strip gets a shallower lens than a tall pane.
    const thick = m.bezel < 30 ? 1 : clamp(bh / 420, 0.5, 1);
    piece(paneProg, {
      ...scene, uPx: px, uSize: [w, ch], uOrigin: [r.left, r.top + off], uBox: [b.left, b.top, bw, bh], uRound: round,
      uBezel: Math.min(m.bezel * thick, Math.max(round, 6), bh * 0.48), uDepth: m.depth * thick, uRise: m.rise * thick, uIor: m.ior, uBulge: m.bulge * thick * thick, uZoom: m.zoom,
      uFrost: m.frost, uDisperse: m.disperse, uCap: m.cap, uGain: m.gain, uSat: m.sat, uTint: m.tint, uStain: tone(m, 'stain', scene.uMix), uWarm: tone(m, 'warm', scene.uMix), uInk: m.ink, uRim: m.rim, uSheen: m.sheen,
      uLight: dir, uPoint: [light.x, light.y],
    }, w, ch, pane.ctx, px);
  }
  print();
  if (performance.now() < awake) wake();
}

const layer = (cls) => { const c = document.createElement('canvas'); c.className = cls; c.setAttribute('aria-hidden', 'true'); return c.getContext('2d'); };
const sizes = new ResizeObserver(() => wake());
let scan = 0;
function attach() {
  scan = 0;
  for (const [sel, kind] of KINDS) document.querySelectorAll(sel).forEach((el) => {
    const had = panes.get(el);
    if (had) { if (had.ctx.canvas.parentNode !== el) had.scrolls ? el.prepend(had.ctx.canvas) : el.append(had.ctx.canvas); return; }
    const scrolls = /auto|scroll/.test(getComputedStyle(el).overflowY), ctx = layer(scrolls ? 'g-pane is-stuck' : 'g-pane');
    scrolls ? el.prepend(ctx.canvas) : el.append(ctx.canvas); panes.set(el, { ctx, kind, scrolls }); sizes.observe(el);
  });
  document.querySelectorAll(HEADS).forEach((el) => {
    const host = [...panes.keys()].find((p) => p !== el && p.contains(el)), had = panes.get(el);
    if (had) { if (had.ctx.canvas.parentNode !== el) el.append(had.ctx.canvas); return; }
    if (host) { const ctx = layer('g-pane'); el.append(ctx.canvas); panes.set(el, { ctx, kind: panes.get(host).kind, host, scrolls: false }); sizes.observe(el); }
  });
  const header = document.querySelector('header');
  if (header && edge.canvas.parentNode !== header) header.append(edge.canvas);
  wake(700);
}

// ── Start, and stop ──
async function setup() {
  sceneProg = program(SCENE); paneProg = program(PANE);
  const first = root.dataset.theme === 'light' || parseRoute(location.hash).name === 'changes' ? 1 : 0;
  await photograph(first);
  ready = true; root.dataset.glass = 'ready'; attach();
  photograph(1 - first).then(() => wake(300), () => {});     // without it the page keeps the first
}
function giveUp() {
  ready = false; delete root.dataset.finish; delete root.dataset.glass;
}

function start() {
  env = layer('g-env'); edge = layer('g-edge'); document.body.prepend(env.canvas);
  // A phone may take the context back while the tab is hidden. What was drawn stays on
  // screen meanwhile; if the context has not returned soon after the tab has, stop.
  let lost = 0;
  const check = () => { clearTimeout(lost); if (!ready && gl.isContextLost() && !document.hidden) lost = setTimeout(giveUp, 4000); };
  glCanvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); ready = false; PHOTOS.forEach((p) => { p.ready = false; }); check(); });
  glCanvas.addEventListener('webglcontextrestored', () => { clearTimeout(lost); setup().catch(giveUp); });
  document.addEventListener('visibilitychange', check);

  new MutationObserver(() => { if (ready && !scan) scan = requestAnimationFrame(attach); }).observe(document.body, { childList: true, subtree: true });
  new MutationObserver(() => wake(300)).observe(root, { attributes: true, attributeFilter: ['data-theme'] });
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  // The light hangs up and to the left, and leans with the page and the pointer.
  const aim = () => { if (!still) light.want = -2.2 + (light.x > -999 ? (light.x / innerWidth - 0.5) * 1.1 : 0) + 0.35 * Math.sin(scrollY / 420); };
  addEventListener('scroll', () => { scrolled = performance.now(); aim(); wake(); }, { passive: true });
  addEventListener('resize', () => wake());
  if (!still && matchMedia('(hover: hover)').matches) addEventListener('pointermove', (e) => { light.x = e.clientX; light.y = e.clientY; aim(); wake(); }, { passive: true });
  setup().catch(giveUp);
}
if (gl && root.dataset.finish === 'glass') start(); else giveUp();
