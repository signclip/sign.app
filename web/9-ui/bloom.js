// bloom.js — what every touch leaves where it lands, at once (17.12., user: „Animationen visuelles Feedback für jede Geste
//          … ausstehendes entwickeln“). One thin layer over the whole screen that never catches a finger.
//
// Purpose:   touch.js reads the fingers, swipe.js names what they did, gestures-take.js decides what it means. Until 17.12.
//            what I saw of a gesture depended on where it was: a chip darkened (touch.js "down"), some meanings moved the
//            words (flick, fresh, dropAway), most only vibrated – and Safari on iPhone and iPad has no vibration, so there a
//            hold, a catch at a mark, the step of a zoom showed nothing at all. bloom shows the gesture itself, the same
//            everywhere, before its meaning shows:
//              BLOOM          one row per gesture: what I see, how long, what I feel, what the code does next (the table
//                           below is the description; draw() reads its numbers, the test checks every gesture has its row)
//              haptic twin  every navigator.vibrate(…) of the app (≈ 250 calls) also shows as rings where the finger
//                           was: one ring per pulse, its size by the pulse's length; the two long equal pulses of a
//                           refusal ([40, 40, 40]) in coral. Where nothing vibrates (iPhone, iPad) the rings are what is felt.
//              far          a finger moving towards an edge shows its way before it lifts: a chevron once it is a swipe
//                           (28 px), a double chevron in coral past 45 % of the way to that edge – where ↓ a little and
//                           ↓ far mean different things on the button (context away · take anew), I see which one it is.
//              button       what a swipe from the button will do lights while the finger is on its way (BUTTON_BLOOM, one row per
//                           meaning of the button's table): coral = something lands (the take on the line, the words onto
//                           a line), veiled and dashed = it goes (the take anew, the words away), blue = it goes to others
//                           (who opens out of the button); far changes the meaning, the light changes with it; it beats
//                           once when the finger lifts and the meaning happens.
//            Channels (gesture-table.js CHANNELS): a voice or a hand that says a gesture shows it at the button (app.js),
//            and what it does lights there too.
//            Calm (user 13.12.: „dezenter“): grey and thin, 25–45 % opacity, ≤ 360 ms; colour only for far and refused,
//            and never alone (far = two chevrons and a solid line, refused = two large rings). With reduced motion: nothing grows or flies,
//            it only fades where it is.
// Depends:   browser (SVG, Element.animate); swipe.js (the numbers a gesture is read by)
// Test:      tests/touch.test.mjs (every gesture has its row, every meaning of the button its row, the rings of a vibration,
//            the hold ring's timing)
// Limits:    one layer, ≤ 2 fingers; ≤ 12 rings of a vibration at once (more pulses than that show as 12) · the twin shows at
//            the last finger while it was down or lifted < 1,200 ms ago, else at the button (home), else nowhere.

import { TAP_PX, SWIPE_PX, HOLD_MS, DOUBLE_MS, FAR } from './swipe.js';

/** When the hold ring begins to draw (a tap is over long before: ≈ 80–150 ms), and when it closes (= HOLD_MS, the hold). */
export const HOLD_SHOWS = 150;

/**
 * Every gesture swipe.js names (and the finger coming down): what I see, for how long (ms), what I feel, and what the
 * code does next. `then` names the function in gestures-take.js that decides; the meaning itself lives there and in
 * gesture-table.js (the button), never here.
 */
export const BLOOM = Object.freeze([
  { g: 'down', ms: HOLD_MS, see: 'the element under the finger darkens a little (touch.js "down"); held still, after 150 ms a thin grey ring begins to draw round the finger, clockwise from the top, and closes at 450 ms – the moment it becomes a hold', feel: 'nothing yet', then: 'nothing decides yet: touch.js waits – lifted before 450 ms and within 10 px = tap, still = hold, 10 px away = a move' },
  { g: 'tap', ms: 300, see: 'one ring grows out of the finger, 6 → 26 px, and fades; the darkened element lightens with it', feel: 'what the meaning gives (6–12 ms where something changed)', then: 'route(): the role under the finger decides – the button: start · pause · play (gesture-table BUTTON); an arc: that strand on or off; the row: write there; a card: seen single; the window: focus there' },
  { g: 'double', ms: 360, see: 'two rings, the second larger and 80 ms later, as two drops', feel: 'what the meaning gives', then: `two taps within ${DOUBLE_MS} ms on the same role: a part in the lines = laid once more · the window in the lines = both pictures · a card in the sharing menu = ambered ↔ readable · a direct bubble = a call` },
  { g: 'hold', ms: 180, see: 'the hold ring closes and beats once (1 → 1.18 → 1), then stays, thin and darker, under the finger while it is held', feel: '8–12 ms where something answers the hold', then: 'the map: rings of nearness, then drawn = areas marked · the lagoon: drawn = marked · an arc: its strand grabbed · the window: how far Similar looks · the open clip: drawn = the whole take shorter · a card in the sharing menu: carried = everything so far too · the button: the strands run as long as it is held, let go = kept (gestures-take.js heldButton) · the ground round the take: my colours bloom out of the finger (colour-ring.js); held on, a circle closes round the button and the app closes (closing.js)' },
  { g: 'drag', ms: 0, see: `a faint line from where the finger came down to where it is; once it is a swipe's way (${SWIPE_PX} px) a chevron at its end points the way; past ${Math.round(FAR * 100)} % of the way to that edge the line turns solid coral and the chevron doubles – far`, feel: '3–4 ms at each catch (a mark, a word, a rest of the sound, a hexagon, a letter)', then: 'what lies under the finger follows it: the line slides, the clip scrubs, a strand moves, a card is carried, the plane, the map and the globe move; nothing is kept until it lifts' },
  { g: 'swipe', ms: 220, see: 'the chevron flies on 18 px its way and fades; far: the double chevron flies 30 px', feel: 'what the meaning gives', then: 'its direction at its role means it: the button ← keep · → keep and play · ↓ a little context away · ↓ far take anew · ↑ sharing (gesture-table BUTTON); a card ↓ = it drops away; the row ↑ = Similar by date; the window ← → = the other camera' },
  { g: 'drag-end', ms: 160, see: 'the line runs back into where it began and fades', feel: 'what the move kept (10 ms when a take was written)', then: 'what moved stays where it was let go: the line rests on the nearest take, the plane glides on, a moved part or trim is written (A.take.saveLine)' },
  { g: 'release', ms: 160, see: 'the held ring draws back into the point under the finger', feel: 'nothing more: the hold was felt as it came', then: 'a hold lifted where it was held: the map fitted again, the rings of nearness run back in, a card held still in the sharing menu = new goes there' },
  { g: 'pinch', ms: 200, see: 'a dot under each finger, a dashed circle as large as they began, and a circle as large as they are now; it turns solid once they are 12 % further apart or closer – where most zooms take their step; at the end both fade into the solid one', feel: '6–10 ms where a step was taken', then: 'where the fingers came down decides: the take window = its form · the button = its clip, who (upright) · the lagoon = it zooms · a rail = its steps · the map = it moves and grows · above the take = Similar opens or shuts' },
  { g: 'cancel', ms: 120, see: 'everything of bloom fades at once', feel: 'nothing: what the finger began goes quietly', then: 'letGo() in gestures-take.js: a take changed under the finger goes back as it was, what was carried goes, the form, the clip and the map stand as before the fingers came' },
]);

const rowOf = (g) => BLOOM.find((r) => r.g === g);

/**
 * What a finger drawn from the button will do when it lifts – shown while it is drawn (17.12., user: „was im Code etwas
 * tut soll visuell erkennbar sein“). The button holds 21 meanings in five gestures (gesture-table.js BUTTON); which one
 * a swipe has depends on the moment (recording, a line chosen, words written …) and on how far it went. Here every
 * meaning says what it touches: as soon as the finger is a swipe's way from the button, that lights up, and when it
 * goes far and the meaning changes, the light changes with it. One row per meaning (the test holds every meaning of
 * BUTTON to a row: a new meaning says what it shows, or it fails).
 *   tone   into = something comes onto it (coral, solid) · out = it goes (veiled, dashed) · share = it goes to others
 *          (blue) · null = nothing lights: a tap, or the line already follows the finger and shows what comes
 *   on     next = where a take kept now lands (left of the button) · window · row (the words) · line (every take on it)
 *          · button · single (the element or the lagoon shown)
 */
export const BUTTON_BLOOM = Object.freeze({
  play: { tone: null, on: [], see: 'a tap: its ring; the button turns ▶ ↔ ❚❚, the take runs in the window' },
  'play-line': { tone: null, on: [], see: 'a tap: its ring; the button walks along the chosen line, take by take' },
  start: { tone: null, on: [], see: 'a tap: its ring; the button turns ● → ❚❚ with its running ring' },
  pause: { tone: null, on: [], see: 'a tap: its ring; the running ring stands still' },
  resume: { tone: null, on: [], see: 'a tap: its ring; the running ring runs again' },
  'take-held': { tone: null, on: [], see: 'held: ● turns to ❚❚ and fills while the finger stays, its ring drawn through; let go, the take glides onto the line' },
  'resume-held': { tone: null, on: [], see: 'held: the running ring runs again and fills while the finger stays; let go, it stands still' },
  'share-element': { tone: 'share', on: ['button', 'single'], see: 'the element shown single and the button ring blue: who opens out of the button to share it' },
  'share-lagoon': { tone: 'share', on: ['button', 'single'], see: 'the lagoon and the button ring blue: its question is what goes' },
  'share-line': { tone: 'share', on: ['button', 'line'], see: 'every take of the chosen line and the button ring blue: the line goes' },
  'photo-share': { tone: 'share', on: ['window', 'button'], see: 'the window and the button ring blue: one picture, straight to sharing' },
  share: { tone: 'share', on: ['button'], see: 'the button rings blue: who opens out of it' },
  'line-with': { tone: 'into', on: ['line'], see: 'every take of the chosen line lights coral: the words written now go onto each' },
  'line-without': { tone: 'out', on: ['line'], see: 'every take of the chosen line veils: the words written now come out of each' },
  with: { tone: 'into', on: ['single'], see: 'the element lights coral: the words go onto it' },
  without: { tone: 'out', on: ['single'], see: 'the element veils: the words come out of it' },
  anew: { tone: 'out', on: ['window'], see: 'the window veils: what is being taken goes, the words stay' },
  'anew-all': { tone: 'out', on: ['window', 'row'], see: 'window and words veil: both go' },
  fresh: { tone: 'out', on: ['row'], see: 'the words veil: they go, the button comes back to the live picture' },
  'clear-context': { tone: 'out', on: ['row'], see: 'the words veil: they go' },
  keep: { tone: 'into', on: ['window', 'next'], see: 'the window lights coral, and left of the button where the take lands on the line' },
  'words-out': { tone: 'out', on: ['row'], see: 'the words veil: the innermost goes (far: the whole nesting), nothing is kept' },
  photo: { tone: 'into', on: ['window', 'next'], see: 'the window lights coral, and left of the button where one picture lands' },
  next: { tone: null, on: [], see: 'the line follows the finger: the take that comes is the one it shows' },
  'next-nest': { tone: null, on: [], see: 'the line follows the finger: a whole nesting further' },
  'keep-play': { tone: 'into', on: ['window', 'next'], see: 'the window lights coral, and left of the button where it lands on the line – it plays at once' },
  before: { tone: null, on: [], see: 'the line follows the finger: the take before comes' },
  // the moon deciding about someone in the window (17.12., user: „weiß nicht, wie ich das bestätigen soll“): ↑ = on to the next
  // pile – for a hello: the sharing menu opens and a tap on join makes her account and her answer; ↓ = back, a hello aside (22.12.)
  'tide-up': { tone: 'share', on: ['window', 'button'], see: 'the person in the window and the button ring blue: on to the next pile – a hello: her account and her answer, a tap on join' },
  'tide-down': { tone: 'out', on: ['window'], see: 'the person in the window veils: back – a hello aside, a join to hello, aside, her device asked anew' },
  'tide-back': { tone: 'into', on: ['window'], see: 'the person in the window lights coral: a hello set aside waits again' }, // 22.12.
  'before-nest': { tone: null, on: [], see: 'the line follows the finger: the nesting before' },
});

/**
 * What lights up for a meaning (BUTTON_BLOOM) on the screen as it is: geometry G = { window: { d }, next: { d }, row: rect,
 * line: [{ d }], button: { x, y, r }, single: rect } (app.js reads it from the layout) → [{ shape, …, tone }].
 */
export function buttonBloomOf(meaning, G) {
  const a = meaning && BUTTON_BLOOM[meaning.do];
  if (!a?.tone || !G) return [];
  const out = [], pad = 6;
  for (const on of a.on) {
    if ((on === 'window' || on === 'next') && G[on]?.d) out.push({ shape: 'path', d: G[on].d, tone: a.tone });
    if (on === 'line') for (const s of G.line ?? []) if (s.d) out.push({ shape: 'path', d: s.d, tone: a.tone });
    if (on === 'button' && G.button) out.push({ shape: 'circle', x: G.button.x, y: G.button.y, r: G.button.r + 8, tone: a.tone });
    if ((on === 'row' || on === 'single') && G[on]?.w) { const b = G[on]; out.push({ shape: 'rect', x: b.x - pad, y: b.y - pad, w: b.w + 2 * pad, h: b.h + 2 * pad, tone: a.tone }); }
  }
  return out;
}

const SVG = 'http://www.w3.org/2000/svg';
export const MOST_RINGS = 12, TWIN_KEEPS = 1200;
const UNIT = { right: [1, 0], left: [-1, 0], down: [0, 1], up: [0, -1] }, AHEAD = 34; // the chevron stands 34 px ahead of the fingertip

/**
 * The rings a vibration shows: navigator.vibrate's pattern (a number, or on, off, on … in ms) → [{ at, r, refused }],
 * at = ms after it begins, r = the ring's largest radius (a 4 ms tick ≈ 10 px, 20 ms ≈ 18 px, ≥ 40 ms 28 px).
 * Two or more equal long pulses (≥ 30 ms each) are a refusal (the app's [40, 40, 40]): refused rings, coral.
 */
export function ringsOf(pattern) {
  const list = (Array.isArray(pattern) ? pattern : [pattern]).map(Number).filter((x) => Number.isFinite(x) && x >= 0);
  const out = [];
  let at = 0;
  for (let i = 0; i < list.length; i++) {
    if (i % 2 === 0 && list[i] > 0 && out.length < MOST_RINGS) out.push({ at, r: Math.round(8 + Math.min(20, list[i] * 0.5)) });
    at += list[i];
  }
  const on = list.filter((_, i) => i % 2 === 0);
  const refused = on.length >= 2 && on.every((x) => x === on[0] && x >= 30);
  return out.map((x) => ({ ...x, refused }));
}

/** How far the hold ring is drawn `ms` after the finger came down: 0 until HOLD_SHOWS, 1 at HOLD_MS. */
export const holdDrawn = (ms) => Math.max(0, Math.min(1, (ms - HOLD_SHOWS) / (HOLD_MS - HOLD_SHOWS)));

/** The chevron of a way: a path pointing `dir` at x, y; two of them = far. */
export function chevron(dir, x, y, far = false, size = 7) {
  const rot = { right: 0, down: 90, left: 180, up: 270 }[dir] ?? 0, a = (rot * Math.PI) / 180;
  const pt = (px, py) => `${(x + px * Math.cos(a) - py * Math.sin(a)).toFixed(1)},${(y + px * Math.sin(a) + py * Math.cos(a)).toFixed(1)}`;
  const one = (o) => `M${pt(o - size, -size)} L${pt(o, 0)} L${pt(o - size, size)}`;
  return far ? `${one(0)} ${one(-size - 3)}` : one(0);
}

/**
 * The layer: bloomOf(document.body, { home, meaning, geometry }) → { point(p), event(ev), at(ev, xy), pulse(pattern), clear() }.
 * point: touch.js onPoint · event: every swipe.js event, as gestures-take.js gets it · at: a gesture of another channel,
 * shown at xy (the button) · pulse: a vibration's rings at the last finger.
 * home() → { x, y } where a vibration with no finger shows · meaning({ role, dir, far }) → what a swipe from there would
 * mean now (app.js: the button's table, null where the line or the clip already follow the finger) · geometry() → what
 * buttonBloomOf lights (window, next, row, line, button, single).
 */
export function bloomOf(root, { home = () => null, meaning = () => null, geometry = () => null, reduce = Boolean(globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches), now = () => performance.now() } = {}) {
  const layer = document.createElementNS(SVG, 'svg');
  layer.id = 'bloom'; layer.setAttribute('aria-hidden', 'true');
  root.append(layer);
  const el = (tag, attrs, parent = layer) => { const x = document.createElementNS(SVG, tag); for (const [k, v] of Object.entries(attrs)) x.setAttribute(k, String(v)); parent.append(x); return x; };
  const play = (x, frames, ms, done = () => x.remove()) => { const a = x.animate?.(reduce ? frames.map((f) => ({ opacity: f.opacity ?? 1 })) : frames, { duration: ms, easing: 'ease-out', fill: 'forwards' }); if (a) a.onfinish = done; else done(); return a; };

  let last = null, liftedAt = -Infinity; // where a finger last was, and when the last one lifted
  const fingers = new Map(); // id → { x0, y0, t0, ring, line, way, held }
  let pinch = null; // { dots: [a, b], start, now, d0 }
  let shown = { key: null, els: [] }; // what a swipe from the button lights now, and for which meaning

  function drawButtonBloom(a) {
    const x = a.shape === 'path' ? el('path', { d: a.d }) : a.shape === 'circle' ? el('circle', { cx: a.x, cy: a.y, r: a.r }) : el('rect', { x: a.x, y: a.y, width: a.w, height: a.h, rx: 14 });
    x.setAttribute('class', `bloom-button ${a.tone}`);
    play(x, [{ opacity: 0 }, { opacity: 1 }], 140, () => {});
    return x;
  }
  /** What lights for this meaning (key = its name and step): changed = the old light fades, the new one comes. */
  function showButtonBloom(list, key) {
    if (key === shown.key) return;
    for (const x of shown.els) play(x, [{ opacity: 1 }, { opacity: 0 }], 120);
    shown = { key, els: list.map(drawButtonBloom) };
  }
  /** It happens: what lit beats once and fades (the meaning is done) – or only fades (dropped). */
  function endButtonBloom(happens) {
    const els = shown.els; shown = { key: null, els: [] };
    for (const x of els) {
      const b = x.getBBox?.(), o = b ? `${b.x + b.width / 2}px ${b.y + b.height / 2}px` : 'center';
      x.style.transformOrigin = o;
      play(x, happens ? [{ transform: 'scale(1)', opacity: 1 }, { transform: 'scale(1.06)', opacity: 0.9, offset: 0.35 }, { transform: 'scale(1.1)', opacity: 0 }] : [{ opacity: 1 }, { opacity: 0 }], happens ? 280 : 120);
    }
  }
  /** The finger on its way from the button: what it would mean if it lifted now. */
  function buttonBloomFor(role, reach) {
    if (role !== 'button' || !reach) return showButtonBloom([], null);
    const m = meaning?.({ role, dir: reach.dir, far: reach.far }) ?? null, key = m ? `${m.do}:${m.step ?? ''}:${m.what ?? ''}` : null;
    if (key === shown.key) return;
    showButtonBloom(key ? buttonBloomOf(m, geometry?.()) : [], key);
  }

  function ring(x, y, { r0 = 6, r1 = 26, ms = 300, cls = 'bloom-ring', delay = 0 } = {}) {
    const c = el('circle', { cx: x, cy: y, r: r1, class: cls });
    const go = () => play(c, [{ transform: `scale(${r0 / r1})`, opacity: 0.45 }, { transform: 'scale(1)', opacity: 0 }], ms);
    c.style.transformOrigin = `${x}px ${y}px`;
    if (delay && globalThis.setTimeout) { c.style.opacity = '0'; setTimeout(go, delay); } else go();
    return c;
  }
  function holdRing(f) { // drawn from HOLD_SHOWS to HOLD_MS, clockwise from the top
    const R = 22, L = 2 * Math.PI * R, c = el('circle', { cx: f.x0, cy: f.y0, r: R, class: 'bloom-hold', 'stroke-dasharray': L.toFixed(1), 'stroke-dashoffset': L.toFixed(1), transform: `rotate(-90 ${f.x0} ${f.y0})` });
    c.animate?.([{ strokeDashoffset: L }, { strokeDashoffset: 0 }], { duration: HOLD_MS - HOLD_SHOWS, delay: HOLD_SHOWS, easing: 'linear', fill: 'forwards' });
    return c;
  }
  const dropRing = (f) => { if (f?.ring) { const r = f.ring; f.ring = null; r.getAnimations?.().forEach((a) => a.cancel()); r.remove(); } };
  function wayOf(f, x, y, reach) {
    f.line ??= el('line', { class: 'bloom-line', x1: f.x0, y1: f.y0, x2: x, y2: y });
    f.way ??= el('path', { class: 'bloom-way', d: '' });
    f.line.setAttribute('x2', x); f.line.setAttribute('y2', y);
    f.line.classList.toggle('far', Boolean(reach?.far));
    const [ux, uy] = UNIT[reach?.dir] ?? [0, 0]; // ahead of the fingertip, where the finger does not cover it
    f.way.setAttribute('d', reach ? chevron(reach.dir, x + ux * AHEAD, y + uy * AHEAD, reach.far) : '');
    f.way.classList.toggle('far', Boolean(reach?.far));
    f.reach = reach;
  }
  function lift(f, how) { // how: 'swipe' | 'back' | 'still'
    dropRing(how === 'still' ? null : f);
    if (f.line) {
      const line = f.line, way = f.way;
      if (how === 'swipe' && f.reach) {
        const go = f.reach.far ? 30 : 18, d = { right: [go, 0], left: [-go, 0], down: [0, go], up: [0, -go] }[f.reach.dir];
        play(way, [{ transform: 'translate(0,0)', opacity: 1 }, { transform: `translate(${d[0]}px,${d[1]}px)`, opacity: 0 }], rowOf('swipe').ms);
        play(line, [{ opacity: 1 }, { opacity: 0 }], rowOf('swipe').ms);
      } else {
        way?.remove();
        play(line, [{ opacity: 1 }, { opacity: 0 }], rowOf('drag-end').ms);
      }
      f.line = null; f.way = null;
    }
  }

  return {
    layer,
    /** A raw point from touch.js (onPoint). */
    point(p) {
      if (p.phase === 'cancel') return this.clear();
      if (p.x != null) last = { x: p.x, y: p.y };
      if (p.phase === 'down') {
        const f = { x0: p.x, y0: p.y, t0: now(), ring: null, line: null, way: null, held: false };
        if (fingers.size >= 1) { for (const g of fingers.values()) dropRing(g); } else f.ring = holdRing(f); // a second finger: a pinch, no hold
        fingers.set(p.id, f);
        return;
      }
      const f = fingers.get(p.id);
      if (!f) return;
      if (p.phase === 'move') {
        if (f.held && f.ring) { for (const [k, v] of [['cx', p.x], ['cy', p.y]]) f.ring.setAttribute(k, v); f.ring.setAttribute('transform', `rotate(-90 ${p.x} ${p.y})`); f.ring.style.transformOrigin = `${p.x}px ${p.y}px`; return; } // held, then drawn: the ring rides with the finger – what it carries or marks shows itself (the app draws that trail)
        if (Math.hypot(p.x - f.x0, p.y - f.y0) >= TAP_PX) dropRing(f); // moving: it will be no hold
        if (fingers.size === 1 && Math.hypot(p.x - f.x0, p.y - f.y0) >= SWIPE_PX) wayOf(f, p.x, p.y, p.reach);
        if (fingers.size === 1) buttonBloomFor(p.role, p.reach); else showButtonBloom([], null);
        return;
      }
      if (p.phase === 'up') liftedAt = now();
    },
    /** A swipe.js event, as gestures-take.js gets it. */
    event(ev) {
      const f = [...fingers.values()].at(-1) ?? null, at = ev.x != null ? { x: ev.x, y: ev.y } : last;
      switch (ev.type) {
        case 'tap': dropRing(f); if (at) ring(at.x, at.y, { ms: rowOf('tap').ms }); break;
        case 'double': dropRing(f); if (at) { ring(at.x, at.y, { r1: 22, ms: 260 }); ring(at.x, at.y, { r1: 34, ms: 280, delay: 80 }); } break;
        case 'hold': if (f?.ring) { f.held = true; f.ring.classList.add('held'); f.ring.style.transformOrigin = `${f.x0}px ${f.y0}px`; play(f.ring, [{ transform: 'scale(1)' }, { transform: 'scale(1.18)' }, { transform: 'scale(1)' }], rowOf('hold').ms, () => {}); } break;
        case 'release': if (f?.ring) { const r = f.ring; f.ring = null; play(r, [{ transform: 'scale(1)', opacity: 1 }, { transform: 'scale(0)', opacity: 0 }], rowOf('release').ms); } break;
        case 'swipe': if (f) lift(f, 'swipe'); endButtonBloom(true); break;
        case 'drag-end': if (f) lift(f, 'back'); endButtonBloom(false); break;
        case 'pinch': endButtonBloom(false); return this.pinched(ev);
        case 'cancel': return this.clear();
        default: break;
      }
      if (['tap', 'double', 'release', 'swipe', 'drag-end'].includes(ev.type)) { for (const [id, g] of fingers) { dropRing(g); if (g.line) lift(g, 'back'); fingers.delete(id); } }
      return null;
    },
    /** Two fingers: a dot under each, a dashed circle as large as they began, a circle as large as they are. */
    pinched(ev) {
      if (!ev.now || !ev.at) return null;
      for (const g of fingers.values()) { dropRing(g); if (g.line) lift(g, 'back'); }
      const c = ev.centre, d = Math.hypot(ev.now[0].x - ev.now[1].x, ev.now[0].y - ev.now[1].y) / 2, d0 = Math.hypot(ev.at[0].x - ev.at[1].x, ev.at[0].y - ev.at[1].y) / 2;
      if (!pinch) pinch = { start: el('circle', { class: 'bloom-pinch start', cx: c.x, cy: c.y, r: d0 }), now: el('circle', { class: 'bloom-pinch', cx: c.x, cy: c.y, r: d }), dots: ev.now.map((p) => el('circle', { class: 'bloom-dot', cx: p.x, cy: p.y, r: 4 })) };
      pinch.now.setAttribute('cx', c.x); pinch.now.setAttribute('cy', c.y); pinch.now.setAttribute('r', d.toFixed(1));
      pinch.start.setAttribute('cx', c.x); pinch.start.setAttribute('cy', c.y);
      ev.now.forEach((p, i) => { pinch.dots[i].setAttribute('cx', p.x); pinch.dots[i].setAttribute('cy', p.y); });
      pinch.now.classList.toggle('step', Math.abs(ev.scale - 1) >= 0.12);
      if (ev.phase === 'end') {
        const p = pinch; pinch = null;
        for (const x of [p.start, ...p.dots]) play(x, [{ opacity: 1 }, { opacity: 0 }], rowOf('pinch').ms);
        play(p.now, [{ opacity: 1 }, { opacity: 0 }], rowOf('pinch').ms);
        fingers.clear(); liftedAt = now();
      }
      return null;
    },
    /** A gesture of another channel (a voice, a hand): shown at xy, as a finger there would show it. */
    at(ev, xy) {
      if (!xy) return null;
      if (ev.type === 'swipe') { const m = meaning?.({ role: 'button', dir: ev.dir, far: Boolean(ev.far) }); if (m) { showButtonBloom(buttonBloomOf(m, geometry?.()), 'said'); setTimeout(() => endButtonBloom(true), 180); } } // said by a voice or shown by a hand: what it does lights as it does it
      if (ev.type === 'swipe') { const w = el('path', { class: `bloom-way${ev.far ? ' far' : ''}`, d: chevron(ev.dir, xy.x, xy.y, ev.far) }); const go = ev.far ? 30 : 18, d = { right: [go, 0], left: [-go, 0], down: [0, go], up: [0, -go] }[ev.dir] ?? [0, 0]; play(w, [{ transform: 'translate(0,0)', opacity: 1 }, { transform: `translate(${d[0]}px,${d[1]}px)`, opacity: 0 }], rowOf('swipe').ms); return null; }
      if (ev.type === 'tap' || ev.type === 'double') ring(xy.x, xy.y, { ms: rowOf('tap').ms });
      return null;
    },
    /** A vibration's rings (the haptic twin): at the finger while it is down or just lifted, else at home. */
    pulse(pattern) {
      const xy = fingers.size || now() - liftedAt < TWIN_KEEPS ? last : home?.();
      if (!xy) return;
      for (const r of ringsOf(pattern)) ring(xy.x, xy.y, { r0: 3, r1: r.r, ms: 220, cls: r.refused ? 'bloom-twin refused' : 'bloom-twin', delay: r.at });
    },
    /** Everything of bloom fades at once (a touch lost). */
    clear() {
      for (const x of [...layer.children]) { const o = Number(globalThis.getComputedStyle?.(x)?.opacity ?? 1); x.getAnimations?.().forEach((a) => a.cancel()); play(x, [{ opacity: Number.isFinite(o) ? o : 1 }, { opacity: 0 }], rowOf('cancel').ms); }
      fingers.clear(); pinch = null; shown = { key: null, els: [] };
      return null;
    },
  };
}

/**
 * The haptic twin: navigator.vibrate keeps doing what it did (where there is one) and every pattern also goes to
 * bloom.pulse – so each of the ≈ 250 vibrations of the app shows, unchanged where it is called. → the vibrate that answers now.
 */
export function twinVibrate(nav, bloom) {
  const own = typeof nav?.vibrate === 'function' ? nav.vibrate.bind(nav) : null;
  const twin = (pattern) => { try { bloom.pulse(pattern); } catch { /* a ring is never worth an error */ } return own ? own(pattern) : false; };
  try { Object.defineProperty(nav, 'vibrate', { value: twin, configurable: true, writable: true }); } catch { return own; }
  return twin;
}
