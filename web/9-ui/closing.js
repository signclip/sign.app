// closing.js — the ground held on: the app draws itself into the button and closes.
//
// Purpose:   22.12. (user: „Wenn ich sehr lange … halte soll sich die App schließen · Mit animation“; the button held takes, so
//            it is the ground, the free surface round the take). Held 0.45 s my colours open (colour-ring.js); held on, from
//            1.2 s a circle closes round the button, its edge four rings in the tones of the app, outside it the calm ground.
//            At 3 s it has reached the button and the app is closed. Lifted or moved before: the circle runs back out,
//            everything as it was – I see how far it is, so nothing closes that I did not mean: only drawn time counts. While the
//            page stands still (after a take the engine for faces is loaded, up to 4 s without a GPU) the circle stands too.
//              closingAt  how far it is, ms held (0 … 1)
//              irisAt     the circle at that moment
//              leave      Android: the app ends itself (@capacitor/app exitApp) · a page: window.close where the browser
//                         lets it, else at rest (rest.js)
//            Nothing is lost: a take that runs is kept first (as ←), what is being written is written to its end; what a
//            sharing point still waits for goes on at the next opening (2-storage/sending.js).
// Depends:   browser; swipe.js (HOLD_MS), rest.js, take-flow.js (keep)
// Test:      tests/closing.test.mjs
// Limits:    one path and four circles a frame, only while it runs · a frame counts ≤ 50 ms: under 20 pictures a second it closes
//            later than 3 s · an iPhone never lets an app close itself: there it rests.

import { HOLD_MS } from './swipe.js';
import { toRest } from './rest.js';

export const SHOWS = 1200, CLOSES = 3000; // ms after the finger came down: the circle appears · the app is closed
export const BACK_MS = 260, SNAP_MS = 320; // it runs back out · the rings go into the point
export const STEP_MS = 50; // the most one frame counts of the time held: what I did not see did not happen
const TONES = ['--rc', '--meta-on', '--mint-now', '--heap-blue']; // take · context · sharing · similar, from the button outward

const clamp = (f) => Math.max(0, Math.min(1, f));
/** How far the closing is, held for ms. */
export const closingAt = (ms) => clamp((ms - SHOWS) / (CLOSES - SHOWS));
/**
 * The circle at f. screen { w, h } · button { x, y, r } → { r, band }: its open radius – at 0 beyond the farthest corner,
 * at 1 on the button's ring – and how wide each of the four rings round it is. It begins and ends softly.
 */
export function irisAt(f, { w, h }, { x, y, r }) {
  const far = Math.max(...[[0, 0], [w, 0], [0, h], [w, h]].map(([a, b]) => Math.hypot(a - x, b - y))), e = clamp(f) ** 2 * (3 - 2 * clamp(f)), near = r * 1.16;
  return { r: far + 2 + (near - far - 2) * e, band: Math.max(3, r * 0.5 * (1 - e) + r * 0.17 * e) };
}
/** What is drawn: the ground with a hole, the rings along its edge. */
export function irisSvg({ r, band }, { w, h }, { x, y }) {
  const R = Math.max(0, r + band * TONES.length), f1 = (n) => n.toFixed(1);
  return `<path class="cl-ground" fill-rule="evenodd" d="M-9 -9H${w + 9}V${h + 9}H-9Z M${f1(x + R)} ${f1(y)}A${f1(R)} ${f1(R)} 0 1 0 ${f1(x - R)} ${f1(y)}A${f1(R)} ${f1(R)} 0 1 0 ${f1(x + R)} ${f1(y)}Z"/>`
    + TONES.map((t, i) => `<circle cx="${f1(x)}" cy="${f1(y)}" r="${f1(Math.max(0, r + band * (i + 0.5)))}" stroke="var(${t})" stroke-width="${f1(band + 0.6)}"/>`).join('');
}

/** Android's app ends itself; elsewhere the page closes where it may, else rests. → 'app' | 'page' | 'rest' (tests) */
export async function leave(look, { cap = globalThis.Capacitor, win = globalThis, rest = toRest, wait = (ms) => new Promise((go) => setTimeout(go, ms)) } = {}) {
  if (cap?.isNativePlatform?.() && cap.getPlatform?.() === 'android') {
    const gone = await Promise.resolve(cap.Plugins?.App?.exitApp?.()).then(() => true, () => false);
    if (gone) { await wait(1500); if (win.document?.visibilityState === 'hidden') return 'app'; }
  } else {
    try { win.close?.(); } catch { /* not allowed */ }
    await wait(400);
    if (win.closed) return 'page';
  }
  rest(look);
  return 'rest';
}

const SVG = 'http://www.w3.org/2000/svg';
export function closingOf(A, { now = () => performance.now(), frame = (f) => requestAnimationFrame(f), go = leave } = {}) {
  let el = null, held = null, last = 0, f = 0, back = null, ended = false; // held: ms the finger was seen to stay, null = no finger
  const size = () => ({ w: innerWidth, h: innerHeight }), button = () => A.L.button, still = () => Boolean(globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches);
  const layer = () => { if (!el) { el = document.createElementNS(SVG, 'svg'); el.id = 'closing'; el.setAttribute('aria-hidden', 'true'); document.body.append(el); } return el; };
  /** Drawn at g; with reduced motion nothing grows: the ground only comes over it. */
  const draw = (g) => {
    if (g <= 0) { el?.remove(); el = null; return; }
    layer().innerHTML = still() ? `<rect class="cl-ground" width="100%" height="100%" opacity="${g.toFixed(2)}"/>` : irisSvg(irisAt(g, size(), button()), size(), button());
  };
  function step() {
    if (ended) return;
    if (held != null) {
      const t = now(); held += Math.min(t - last, STEP_MS); last = t;
      f = closingAt(held);
      draw(f);
      if (f >= 1) return void end();
      return frame(step);
    }
    if (!back) return;
    const g = back.from * (1 - clamp((now() - back.t0) / BACK_MS)) ** 2;
    f = g; draw(g);
    if (g > 0.001) return frame(step);
    back = null; f = 0; draw(0);
  }
  /** The ground is held (or the middle of my colours): it counts from when the finger came down. */
  function begin(from = HOLD_MS) { if (ended || held != null) return; held = from; last = now(); back = null; frame(step); }
  /** The finger lifted, moved or was taken away: back out. */
  function stop() { if (ended || held == null) return; held = null; if (f > 0) { back = { from: f, t0: now() }; frame(step); } }
  const writing = () => A.take?.busy || A.st.lines.some((l) => l.takes.some((x) => x.saving));
  const wait = (ms) => new Promise((done) => setTimeout(done, ms));
  /** Closed: the rings go into the point, what runs is kept and written, then it leaves. */
  async function end() {
    if (ended) return;
    ended = true; held = null; back = null;
    navigator.vibrate?.([14, 40, 24]);
    const b = button(), r = b.r * 0.36, from = irisAt(1, size(), b), tone = (n) => getComputedStyle(document.documentElement).getPropertyValue(n).trim();
    layer().classList.add('whole'); // from here on it takes every touch
    const began = now();
    const snap = new Promise((done) => {
      const s = () => {
        const g = still() ? 1 : clamp((now() - began) / SNAP_MS), e = g * g;
        layer().innerHTML = irisSvg({ r: from.r * (1 - e) - from.band * 4 * e, band: from.band * (1 - e) }, size(), b) + `<circle class="cl-point" cx="${b.x.toFixed(1)}" cy="${b.y.toFixed(1)}" r="${r.toFixed(1)}"/>`;
        if (g < 1) frame(s); else done();
      };
      s();
    });
    A.endTyping?.();
    if (A.st.rec !== 'idle') await Promise.resolve(A.take?.keep?.('inner')).catch(() => {}); // a take that runs: kept, as ←
    A.player?.stop?.();
    await snap;
    while (writing()) await wait(100); // to its end, however long: the point breathes meanwhile (look.css)
    return go({ x: Math.round(b.x), y: Math.round(b.y), r: Math.round(r), ground: tone('--rest'), point: tone('--rc-stroke') });
  }
  return { begin: () => begin(), stop, close: () => begin(SHOWS), get on() { return ended || held != null || Boolean(back); }, get far() { return f; } };
}

/** The app opens out of the point it rested in: the same circle, the other way (boot.js, after rest.js). */
export function openFrom(look, { doc = globalThis.document, frame = (f) => requestAnimationFrame(f), now = () => performance.now(), ms = 520 } = {}) {
  if (!look?.el || !doc) return;
  const el = doc.createElementNS(SVG, 'svg'), b = { x: look.x, y: look.y, r: look.r / 0.36 }, size = () => ({ w: innerWidth, h: innerHeight });
  el.id = 'closing'; el.setAttribute('aria-hidden', 'true');
  const show = () => {
    doc.body.append(el); el.innerHTML = irisSvg(irisAt(1, size(), b), size(), b); look.el.remove();
    if (globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return el.remove();
    const t0 = now(), step = () => { const g = 1 - clamp((now() - t0) / ms); el.innerHTML = irisSvg(irisAt(g, size(), b), size(), b); if (g > 0) frame(step); else el.remove(); };
    frame(step);
  };
  if (doc.body.classList.contains('ready')) return show();
  const seen = new MutationObserver(() => { if (doc.body.classList.contains('ready')) { seen.disconnect(); show(); } });
  seen.observe(doc.body, { attributes: true, attributeFilter: ['class'] });
}
