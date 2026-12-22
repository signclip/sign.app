// similar-lagoon.js — Similar as a lagoon of likeness: the whole view of Embedding Atlas, in Sign's way (04.12., user:
//            „Wolkenansicht entwickeln vollständig“; chosen: zoom in the lagoon · hold, then draw round · three dimensions).
//
// Purpose:   Embedding Atlas shows every item as a point where alike lies near, its density as a soft ground, the names
//            of its heaps (more of them the nearer one zooms), lets one move, zoom and draw round a group, and every view
//            beside it shows what was drawn round. Here the same with Sign's elements:
//              points    every take of the lagoon is a point where it lands on the map of likeness (7-similar/alike.js, three
//                        numbers each), in the colour of its age (age.js); a take with no vector on a faint ring outside
//              turned    the map is turned by yaw and pitch and seen from the front: what is nearer is drawn later and a
//                        little larger (turned)
//              zoom      1 = the whole lagoon in the box, up to ZOOM_MAX: as the points come apart, cards come in
//                        for them – a card where nothing chosen lands within a card's width, the best match first (semantic
//                        zoom: from far a planet of points, near the takes themselves)
//              density   each heap of Embedding Atlas (clustersOf) a soft glow of its tone under its points; the cards
//                        of a heap on its pastel ground (similar-alike.js TONES)
//              names     at the middle of a heap's points, the heap with more takes first; a name that would lie on one
//                        set before it waits – nearer in, the heaps spread and more names fit (Embedding Atlas sets
//                        its names per zoom the same way, by priority and overlap)
//              touch     (04.12., user: „auseinander, zueinander zoomen und zusammen bewegen verschieben“) two fingers
//                        spread or squeezed = zoom · moved together = move, as everywhere in Similar · turned round each
//                        other (≥ TWIST°) = the lagoon turns about its upright axis as much as the fingers, without steps
//                        (twisted) · tilting up and down has no touch: the lagoon is seen from the side it was laid
//              by hand   the hand channel (channels.js) steers the lagoon like fingers; a hand held and turned like a knob
//                        turns it as much as the hand, without steps, once it turned 45° (air.js: below that a held hand
//                        that only moves would turn by chance) – outside the lagoon the knob still steps through the senses
//              the take  the take in the button (its vector, ANCHOR) a coral ring: where it lands in the lagoon
//              lasso     held, then swiped over (04.12., user: „Bei Lasso halten und drüber wischen ist markieren“, as on
//                        the map): every point within BRUSH of the finger's way is marked – the first one met decides,
//                        unmarked = marking, marked = unmarking (underStroke) – their numbers stand on the rails
//            The scene is pure (lagoonPlane, kept per entries, map and view); the drawing of points and glows goes to one
//            canvas (drawLagoon), the cards and names stay elements as before (paint-similar.js).
// In / out:  turned(p, yaw, pitch) → [x, y, z] · lagoonPlane(entries, map, { box, view, s, heaps, k }) → { lagoon, points,
//            range, dots, labels, anchor, tones, box } | null · underStroke(C, pan, a, b, r) → [i] · twisted(view, yaw0, deg) → view ·
//            drawLagoon(canvas, C, opts)
// Depends:   age.js, similar-alike.js (ANCHOR, TONES), 7-similar/alike.js (LEAST)
// Test:      tests/alike.test.mjs ("lagoon")
// Limits:    the scene: n points projected (≈ 1 µs each) and cards chosen on a grid of card-wide cells (each point looks
//            at 9 cells): 3,000 takes ≈ 2–3 ms in Node · the canvas: n circles per paint, 3,000 ≈ 3 ms on a desktop,
//            a phone ≈ 3–5 × (estimate) · ZOOM_MAX = 24 · pitch held within ±1.4 (≈ ±80°: never upside down) · names
//            ≤ 3 words of the heap, two shown; a name box guessed from its letters (7.5 px each) · the heaps are found
//            on the map's first two numbers: two heaps that differ only in the third look like one.

import { ageInk } from './age.js';
import { worn } from './colours.js';
import { ANCHOR, TONES } from './similar-alike.js';
import { LEAST } from '../7-similar/alike.js';

export const TWIST = 10; // degrees two fingers turn round each other before the lagoon turns with them (below: a spread or a move)
export const ZOOM_MAX = 24, PITCH_MAX = 1.4, RING = 1.18, FILL = 0.45, BRUSH = 18; // BRUSH: px either side of the finger (× k)
const GLOWS = ['#1D9E75', '#A67C00', '#8fb6e0', '#c9b79c']; // the heaps' tones as glows on the canvas, in the order of TONES
const GLOW_OF = { '#1D9E75': 'sharing', '#A67C00': 'context', '#8fb6e0': 'similar', '#c9b79c': 'context' }; // whose tone each glow wears (22.12., colours.js)
const CORAL = '#D85A30', DOT = 3;

/** A point of the map turned: first round the upright axis (yaw), then round the lying one (pitch). */
export function turned([x, y, z = 0], yaw = 0, pitch = 0) {
  const cy = Math.cos(yaw), sy = Math.sin(yaw), x1 = x * cy + z * sy, z1 = -x * sy + z * cy;
  const cp = Math.cos(pitch), sp = Math.sin(pitch);
  return [x1, y * cp - z1 * sp, y * sp + z1 * cp];
}

const scenes = new WeakMap(); // entries → { id, out }: a paint, a move and the pictures ask for the same

/**
 * The lagoon of these takes on this map, seen this way (see Purpose). view: { zoom, yaw, pitch } · s: a card's width ·
 * heaps: [{ keys, words }] → null when fewer than LEAST of the takes land on the map.
 */
export function lagoonPlane(entries, map, { box, view = {}, s = 52, heaps = null, k = 1 } = {}) {
  if (!map || !box || !entries?.length) return null;
  const zoom = Math.max(1, Math.min(ZOOM_MAX, view.zoom ?? 1)), yaw = view.yaw ?? 0, pitch = Math.max(-PITCH_MAX, Math.min(PITCH_MAX, view.pitch ?? 0));
  const id = `${box.x}|${box.y}|${box.w}|${box.h}|${zoom}|${yaw}|${pitch}|${s}`, kept = scenes.get(entries);
  if (kept && kept.id === id && kept.map === map && kept.heaps === heaps) return kept.out;
  const on = entries.map((e) => map.get(e.key) ?? null);
  if (on.filter(Boolean).length < LEAST) return null;
  const scale = zoom * FILL * Math.min(box.w, box.h), mid = { x: box.x + box.w / 2, y: box.y + box.h / 2 };
  const missing = on.filter((p) => !p).length;
  let m = 0;
  const onScreen = (p) => { const [x, y, z] = turned(p, yaw, pitch); return { x: mid.x + x * scale, y: mid.y - y * scale, z }; };
  const dots = entries.map((e, i) => {
    const p = on[i] ?? (() => { const a = (2 * Math.PI * m++) / Math.max(1, missing); return [RING * Math.cos(a), RING * Math.sin(a), 0]; })();
    return { i, ...onScreen(p), vec: Boolean(on[i]) };
  });
  // cards where there is room: the best match first (the entries come ordered), none within a card's width of another
  const cell = s * 0.92, grid = new Map(), keyOf = (gx, gy) => `${gx}:${gy}`, points = [];
  for (const d of dots) {
    const gx = Math.floor(d.x / cell), gy = Math.floor(d.y / cell);
    let free = true;
    for (let ox = -1; ox <= 1 && free; ox++) for (let oy = -1; oy <= 1 && free; oy++) for (const o of grid.get(keyOf(gx + ox, gy + oy)) ?? []) if (Math.abs(o.x - d.x) < cell && Math.abs(o.y - d.y) < cell) { free = false; break; }
    if (!free) continue;
    const point = { i: d.i, x: d.x, y: d.y, s };
    points.push(point);
    grid.set(keyOf(gx, gy), [...(grid.get(keyOf(gx, gy)) ?? []), point]);
  }
  const xs = dots.map((d) => d.x), ys = dots.map((d) => d.y);
  const span = (lo, hi, from, size) => (hi - lo + s <= size ? [0, 0] : [from + size - (hi + s / 2), from - (lo - s / 2)].sort((a, b) => a - b)); // the lagoon's edge may come to the box's edge, no further
  const range = { x: span(Math.min(...xs), Math.max(...xs), box.x, box.w), y: span(Math.min(...ys), Math.max(...ys), box.y, box.h) };
  // the heaps: each card its heap's tone; each name at its heap's middle, the larger heap first, none over another
  const index = new Map(entries.map((e, i) => [e.key, i])), tones = new Array(entries.length).fill(null), glows = new Array(entries.length).fill(null), labels = [], boxes = [];
  (heaps ?? []).forEach((h, j) => {
    const members = h.keys.map((key) => index.get(key)).filter((i) => i != null);
    if (members.length < 2) return;
    for (const i of members) { tones[i] = TONES[j % TONES.length]; glows[i] = GLOWS[j % GLOWS.length]; }
    const name = h.words?.slice(0, 2).join(' ');
    if (!name) return;
    const x = members.reduce((a, i) => a + dots[i].x, 0) / members.length, y = members.reduce((a, i) => a + dots[i].y, 0) / members.length;
    const w = (22 + name.length * 7.5) * k, b = { x0: x - w / 2, x1: x + w / 2, y0: y - 12 * k, y1: y + 12 * k };
    if (boxes.some((o) => b.x0 < o.x1 && b.x1 > o.x0 && b.y0 < o.y1 && b.y1 > o.y0)) return;
    boxes.push(b);
    labels.push({ x, y, name, tone: TONES[j % TONES.length], n: members.length });
  });
  const a = map.get(ANCHOR), anchor = a ? onScreen(a) : null;
  const out = { lagoon: true, points, range, dots, labels, anchor, tones, glows, box, scale, zoom, s };
  scenes.set(entries, { id, map, heaps, out });
  return out;
}

const spare = new WeakMap(); // canvas → a second canvas of its size for the glows
function glowCanvas(canvas, w, h) {
  let off = spare.get(canvas);
  if (!off) { off = canvas.ownerDocument?.createElement?.('canvas') ?? null; if (!off) return null; spare.set(canvas, off); }
  if (off.width !== w || off.height !== h) { off.width = w; off.height = h; }
  return off;
}

/** The takes under a finger's way from a to b (screen points, the lagoon moved by pan), within r of it → their indices. */
/** Turned by deg degrees from yaw0 (two fingers turned around each other, a hand turned like a knob) → the view, about the upright axis. */
export function twisted(view = {}, yaw0 = 0, deg = 0) {
  return { zoom: 1, pitch: 0, ...view, yaw: yaw0 + (deg * Math.PI) / 180 };
}

export function underStroke(C, pan, a, b, r) {
  if (!C?.dots || !a || !b) return [];
  const px = pan?.x ?? 0, py = pan?.y ?? 0, dx = b.x - a.x, dy = b.y - a.y, len2 = dx * dx + dy * dy, out = [];
  for (const d of C.dots) {
    const x = d.x + px, y = d.y + py, t = len2 ? Math.max(0, Math.min(1, ((x - a.x) * dx + (y - a.y) * dy) / len2)) : 0;
    if (Math.hypot(x - (a.x + t * dx), y - (a.y + t * dy)) <= r) out.push(d.i);
  }
  return out;
}

/**
 * The points, the glows of the heaps, the take's ring and a line being drawn, on the canvas over the box. entries: for
 * the age · marked: keys · lasso: screen points while drawing · pan: how far the lagoon moved.
 */
export function drawLagoon(canvas, C, { entries = [], marked = null, lasso = null, pan = { x: 0, y: 0 }, now = Date.now(), dpr = globalThis.devicePixelRatio ?? 1, k = 1 } = {}) {
  const ctx = canvas?.getContext?.('2d');
  if (!ctx || !C?.dots) return;
  const b = C.box, w = Math.round(b.w * dpr), h = Math.round(b.h * dpr);
  if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, b.w, b.h);
  ctx.translate(pan.x - b.x, pan.y - b.y);
  const inSight = (d, r) => d.x + pan.x > b.x - r && d.x + pan.x < b.x + b.w + r && d.y + pan.y > b.y - r && d.y + pan.y < b.y + b.h + r;
  const order = [...C.dots].sort((p, q) => p.z - q.z); // far first
  // the density of each heap: its points' circles merged into one shape (drawn whole on a second canvas, then laid on
  // softly and blurred) – circles laid one over another would only grow darker where many are
  const glow = Math.max(14 * k, Math.min(44 * k, C.scale * 0.16)), tones = [...new Set(C.glows.filter(Boolean))];
  const off = tones.length ? glowCanvas(canvas, w, h) : null, octx = off?.getContext?.('2d');
  for (const tone of tones) {
    if (!octx) break;
    octx.setTransform(dpr, 0, 0, dpr, 0, 0); octx.clearRect(0, 0, b.w, b.h); octx.translate(pan.x - b.x, pan.y - b.y);
    octx.fillStyle = worn(tone, GLOW_OF[tone]); octx.beginPath();
    for (const d of order) if (C.glows[d.i] === tone && inSight(d, glow)) { octx.moveTo(d.x + glow, d.y); octx.arc(d.x, d.y, glow, 0, 2 * Math.PI); }
    octx.fill();
    ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalAlpha = 0.2; ctx.filter = `blur(${Math.round(6 * k * dpr)}px)`; ctx.drawImage(off, 0, 0); ctx.restore();
  }
  const mine = worn(CORAL, 'take');
  for (const d of order) {
    if (!inSight(d, 8)) continue;
    const e = entries[d.i], r = DOT * k * (1 + 0.35 * d.z);
    ctx.globalAlpha = d.vec ? 0.55 + 0.4 * (d.z + 1) / 2 : 0.35;
    ctx.fillStyle = ageInk(e?.t, now);
    ctx.beginPath(); ctx.arc(d.x, d.y, Math.max(1.2, r), 0, 2 * Math.PI); ctx.fill();
    if (marked?.has(e?.key)) { ctx.globalAlpha = 1; ctx.strokeStyle = mine; ctx.lineWidth = 1.5 * k; ctx.beginPath(); ctx.arc(d.x, d.y, r + 3 * k, 0, 2 * Math.PI); ctx.stroke(); }
  }
  ctx.globalAlpha = 1;
  if (C.anchor) { ctx.strokeStyle = mine; ctx.lineWidth = 2.5 * k; ctx.beginPath(); ctx.arc(C.anchor.x, C.anchor.y, 8 * k, 0, 2 * Math.PI); ctx.stroke(); }
  if (lasso?.length > 1) { // the way of the finger, as wide as it marks
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.translate(-b.x, -b.y);
    ctx.globalAlpha = 0.16; ctx.strokeStyle = mine; ctx.lineWidth = 2 * BRUSH * k; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    ctx.beginPath(); lasso.forEach((p, j) => (j ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y))); ctx.stroke(); ctx.globalAlpha = 1;
  }
}
