// colour-ring.js — my colours: the ground held opens a ring of pastel tones where the finger is, and beside it the app as a
//                  sketch that shows which tone lies where.
//
// Purpose:   22.12. (user: „Farb Auswahlen öffnen, rund schön Pastelltöne · Mit schematischer appskizze wo welcher Farbton“;
//            first by the button held – „halten ist doch solange aufnehmen … Welche Geste sonst“ –, since then by the ground
//            held, the free surface round the take: „Halten auf freie fläche“). What I hold gets the tone: one
//            touch – held (0.45 s) the tones bloom out of the finger, it glides onto one and lifts = the ground wears it.
//            Lifted at once the ring stays: a thing tapped in the sketch, then a tone, as often as I like; the middle or
//            beside the ring tapped = it goes.
//              round   the hue, all of them: the dots are where a finger may rest, between two lies every tone between
//              outward stronger, from grey in the middle to full pastel at the edge
//              bead    where each of the six things is on the ring, with its sign: tapped = that thing, drawn along the
//                      ring = its tone; the chosen one is tied to the sketch by a thread, its name stands in the middle
//              home    a small open circle: the tone look.css gave the thing; within 9 px of it the finger catches there
//            While a finger is on the ring the app and its sketch wear the tone at once: I see it before I lift.
//            The sketch is this screen's own layout, Similar open, each thing where it lies in the app: similar over the
//            take · in the rail at the button first its sharing points, then its swarm (user: „Mit Sharingpoints und swarm ist
//            unklar wenn das neben similar liegt“ · „Sharingpoint und swarm in der Leiste an Button“) · context under it.
//            Held on, the app closes: closing.js.
// Depends:   browser (SVG); colours.js (tones), layout.js (the layout, the rail at the button), form.js
// Test:      tests/colours.test.mjs (where the ring and the sketch lie on 14 screens, wherever I hold; what lies under a finger)
// Limits:    54 dots, one SVG of ≈ 130 shapes · the ring 302 px across on a 390 px phone, never under 190; the sketch's short
//            side ≥ 84 px · the first 30 px round where I hold choose nothing.

import { has } from '../1-model/has.js';
import { THINGS, ORIGINAL, toneNow, tonesOf, pastel, deeper, applyTones, MOST } from './colours.js';
import { takeLayout, whoRailBox } from './layout.js';
import { outline, curve } from './form.js';

export const ROWS = Object.freeze([0.2, 0.6, 1]), EACH = 18; // the strengths of the three rows, dots per row
const IN = 60, OUT = 132, EDGE = 151, DOT = [8.5, 12.5, 17], BEAD = 13; // px at k = 1: where strength is 0 and 1, the ring's outer edge, the dots, a bead
const LEAST_K = 0.63, LEAST_SKETCH = 84, MOST_SKETCH = 0.46, GAP = 12, MARGIN = 8, START = 30; // START: px round where the finger came down that choose nothing
const BOTTOM = 88; // the hue at the bottom of the ring: yellow – as the context lies at the bottom of the screen
const f1 = (n) => Number(n).toFixed(1);
const rad = (d) => (d * Math.PI) / 180;
const wrap = (h) => ((h % 360) + 360) % 360;

/**
 * Where the ring and the sketch lie. screen { w, h } · at { x, y }: where I hold (a voice: the button) · k the layout's scale ·
 * edges: what the phone keeps for itself (safe.js). The ring lies round the finger, as near as the screen lets it be whole;
 * the sketch in the largest free side of it. Of all sizes the one that leaves both large: k × √f.
 * → { x, y, k, sketch: { x, y, w, h, f } } (f: the sketch's scale)
 */
export function ringAt({ w, h }, at, k = 1, edges = {}) {
  const a = { x0: MARGIN + (edges.left ?? 0), y0: MARGIN + (edges.top ?? 0), x1: w - MARGIN - (edges.right ?? 0), y1: h - MARGIN - (edges.bottom ?? 0) }, put = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
  const fit = (b) => { const f = Math.max(0, Math.min((b.x1 - b.x0) / w, (b.y1 - b.y0) / h, MOST_SKETCH)); return { x: (b.x0 + b.x1) / 2 - (w * f) / 2, y: (b.y0 + b.y1) / 2 - (h * f) / 2, w: w * f, h: h * f, f }; };
  const out = [];
  for (let s = Math.max(LEAST_K, Math.min(1.3, k)); s >= LEAST_K - 0.001; s -= 0.02) {
    const R = EDGE * s, g = GAP * s, x = put(at.x, a.x0 + R, a.x1 - R), y = put(at.y, a.y0 + R, a.y1 - R);
    if (s > LEAST_K + 0.02 && 2 * R > Math.min(a.x1 - a.x0, a.y1 - a.y0)) continue; // it would not be whole
    out.push({ x, y, k: s, sketch: [{ ...a, y0: y + R + g }, { ...a, y1: y - R - g }, { ...a, x0: x + R + g }, { ...a, x1: x - R - g }].map(fit).sort((p, q) => q.f - p.f)[0] });
  }
  const large = out.filter((r) => Math.min(r.sketch.w, r.sketch.h) >= LEAST_SKETCH);
  return (large.length ? large : out).sort((p, q) => q.k * Math.sqrt(q.sketch.f) - p.k * Math.sqrt(p.sketch.f))[0];
}

/** The angle of a hue (0 = up, clockwise) and back: yellow lies at the bottom, green and blue rise on the right. */
export const angleOf = (h) => wrap(180 + BOTTOM - h);
export const hueAt = (deg) => wrap(180 + BOTTOM - deg);
/** Where a tone lies on the ring. */
export function pointOf(R, { h, s }) {
  const d = (IN + (OUT - IN) * Math.min(MOST, s)) * R.k, a = rad(angleOf(h));
  return { x: R.x + d * Math.sin(a), y: R.y - d * Math.cos(a) };
}
/** The dots: three rows, each half a step on from the one inside it. → [{ x, y, r, h, s, row, i }] */
export function dotsOf(R) {
  return ROWS.flatMap((s, row) => Array.from({ length: EACH }, (_, i) => {
    const h = hueAt((360 / EACH) * (i + (row % 2) / 2));
    return { ...pointOf(R, { h, s }), r: DOT[row] * R.k, h, s, row, i };
  }));
}
/**
 * What lies under a finger: { on: 'tone', tone } on the ring · { on: 'middle' } · { on: 'thing', thing } in the
 * sketch · { on: 'beside' }. thing: the one being coloured – near its home the finger catches there: tone null, home true.
 */
export function under(R, x, y, thing = 'ground') {
  const d = Math.hypot(x - R.x, y - R.y) / R.k;
  if (d < IN - 14) return { on: 'middle' };
  if (d <= EDGE + 10) {
    const home = pointOf(R, ORIGINAL[thing]);
    if (Math.hypot(x - home.x, y - home.y) < 9 * R.k) return { on: 'tone', tone: null, home: true };
    return { on: 'tone', tone: { h: hueAt((Math.atan2(x - R.x, R.y - y) * 180) / Math.PI), s: Math.min(MOST, Math.max(0, (d - IN) / (OUT - IN))) } };
  }
  const S = R.sketch;
  if (x < S.x - 10 || x > S.x + S.w + 10 || y < S.y - 10 || y > S.y + S.h + 10) return { on: 'beside' };
  return { on: 'thing', thing: thingAt(R, (x - S.x) / S.f, (y - S.y) / S.f) };
}

// ---------- the sketch: this screen as it is laid out, Similar open, small ----------
const BUBBLES = [[0.17, 0.44, 0.25], [0.45, 0.27, 0.17], [0.47, 0.76, 0.19], [0.75, 0.56, 0.24], [0.92, 0.2, 0.09], [0.2, 0.9, 0.08], [0.94, 0.9, 0.07]]; // the lagoon's bubbles, no two alike: x, y, radius as shares
const TALL = 0.5; // the rail at the button in the sketch: so much higher than in the app
const SIGNS = has('map') ? [0, 1, 2] : [0, 2]; // the metadata's signs that are there (1-model/has.js)
const signAt = (b, i, k) => [b.x + [26 * k, b.w / 2, b.w - 26 * k][i], b.y + 22 * k]; // A · ◎ · ▮ over it
/** The parts of the sketch in the screen's own px: takeLayout with Similar open → the boxes a finger means. size { w, h }, form: the window's. */
export function partsOf({ w, h }, form) {
  const L = takeLayout({ w, h, keyboard: 0, keyboardSeen: 0 }, 'many', form ?? { round: 0, aspect: 1 }), k = L.k, b = L.button, box = L.similarBox;
  // who's rail over the button, as it stands there once something is chosen at who: first the sharing points, then the swarm – here one
  // of each, over the button, and the rail half as high again as it is: small as the sketch is, a tone is seen and a finger meets it
  const own = whoRailBox(L), rail = { ...own, y: own.y - own.h * TALL, h: own.h * (1 + TALL) }, mid = rail.x + rail.w / 2, cw = Math.min(136 * k, rail.w / 2 - 13 * k), chip = (x) => ({ x, y: rail.y + 6 * k, w: cw, h: rail.h - 12 * k }), point = chip(mid - 5 * k - cw), swarm = chip(mid + 5 * k);
  const band = { y: rail.y - 6 * k, h: rail.h + (L.wide ? 14 : 24) * k, w: rail.w / 2 + 4 * k }; // a finger's room at the rail: its left half, its right half, a little over it and beside the button under it
  const g = { x: box.x, y: box.y + 30 * k, w: box.w, h: Math.max(1, rail.y - 8 * k - box.y - 30 * k) }, u = Math.min(g.w, g.h * 1.1); // the lagoon between its three signs and the rail
  const bubbles = BUBBLES.map(([x, y, r]) => ({ x: g.x + Math.max(u * r, Math.min(g.w - u * r, g.w * x)), y: g.y + Math.max(u * r, Math.min(g.h - u * r, g.h * y)), r: u * r }));
  const x0 = L.cx - L.rx - 26 * k, x1 = L.cx + L.rx + 26 * k, nest = { x: L.cx, y: L.queueY + 7 * k, w: 236 * k, h: 48 * k }, row = { x: nest.x - nest.w / 2 - 14 * k, y: nest.y - 34 * k, w: nest.w + 28 * k, h: 76 * k }; // the bracket under the window, and a finger's room round it: left and right of it lies the ground
  return { L, lagoon: box, bubbles, rail, point, swarmAt: swarm, nest, row, sharing: { ...band, x: rail.x - 4 * k }, swarm: { ...band, x: mid }, take: { x: x0, y: b.y - b.r * 1.4, w: x1 - x0, h: L.cy + L.ry + 12 * k - (b.y - b.r * 1.4) } };
}
const inBox = (b, x, y) => x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h;
function thingAt(R, x, y) {
  const p = R.parts;
  if (!p) return 'ground';
  if (SIGNS.some((i) => { const [sx, sy] = signAt(p.lagoon, i, p.L.k); return Math.hypot(x - sx, y - sy) < 24 * p.L.k; })) return 'context'; // the metadata's signs wear the context's sand
  if (Math.hypot(x - p.L.button.x, y - p.L.button.y) < p.L.button.r * 1.2) return 'take'; // the button itself, close under the rail
  return inBox(p.sharing, x, y) ? 'sharing' : inBox(p.swarm, x, y) ? 'swarm' : inBox(p.lagoon, x, y) ? 'similar' : inBox(p.take, x, y) ? 'take' : inBox(p.row, x, y) ? 'context' : 'ground';
}
/** Where a thread ends on its thing, in the screen's px: { left: [x, y], right: [x, y], top?, low? } – its edge on the side the thread comes from. */
function holdOf(R, thing, size) {
  const p = R.parts, { L } = p, k = L.k, near = (v, o, end) => Math.max(64 * k, Math.min(end - 64 * k, (v - o) / R.sketch.f)), low = near(R.y, R.sketch.y, size.h), side = (a, b = a, top = null, foot = null) => ({ left: a, right: b, top, low: foot }), first = p.bubbles[0], last = p.bubbles[3];
  const chip = (c) => side([c.x, c.y + c.h / 2], [c.x + c.w, c.y + c.h / 2], [c.x + c.w / 2, c.y], L.wide ? [c.x + c.w / 2, c.y + c.h] : null); // in the rail: from its side, from above, where the rail lies lowest from below
  return { take: side([L.cx - L.rx - 16 * k, L.cy], [L.cx + L.rx + 16 * k, L.cy]), similar: side([first.x - first.r, first.y], [last.x + last.r, last.y]),
    sharing: chip(p.point), swarm: chip(p.swarmAt),
    context: side([p.nest.x - p.nest.w / 2, p.nest.y], [p.nest.x + p.nest.w / 2, p.nest.y], null, [p.nest.x, p.nest.y + p.nest.h / 2]), ground: side([0, low], [size.w, low], [near(R.x, R.sketch.x, size.w), 0]) }[thing]; // the ground is all round: where it lies nearest to the ring
}

/** The sketch as SVG text in the screen's own px (the caller scales it): every part in the variables of look.css, so it wears what the app wears. */
export function sketchSvg(p, { w, h }) {
  const L = p.L, k = L.k, o = [], t = (thing, inner) => o.push(`<g class="sk sk-${thing}">${inner}</g>`), screen = (cls) => `<rect class="${cls}" x="0" y="0" width="${f1(w)}" height="${f1(h)}" rx="${f1(46 * k)}"/>`;
  t('ground', `${screen('sk-screen')}<clipPath id="sk-in">${screen('')}</clipPath>`);
  t('similar', p.bubbles.map((b) => `<circle class="sk-lagoon" cx="${f1(b.x)}" cy="${f1(b.y)}" r="${f1(b.r)}"/>`).join('')); // similar: the lagoon as bubbles, over the take
  // take: the line through the button, the window, its three arcs, the word now
  const line = curve(L, -58, 58, L.lineOff, 24), pts = (list) => `M${list.map(([x, y]) => `${f1(x)} ${f1(y)}`).join('L')}`;
  const arc = (a, b) => `<path class="sk-arc" stroke-width="${f1(13 * k)}" d="${pts(curve(L, a, b, 9 * k, 24))}"/>`;
  const head = L.ry * 0.24;
  t('take', `<path class="sk-line" stroke-width="${f1(4 * k)}" clip-path="url(#sk-in)" d="${pts(line)}"/><path class="sk-window" d="${outline(L)}"/>`
    + `<g class="sk-someone"><circle cx="${f1(L.cx)}" cy="${f1(L.cy - L.ry * 0.3)}" r="${f1(head)}"/><path d="M${f1(L.cx - L.rx * 0.46)} ${f1(L.cy + L.ry * 0.42)}C${f1(L.cx - L.rx * 0.46)} ${f1(L.cy - L.ry * 0.06)} ${f1(L.cx + L.rx * 0.46)} ${f1(L.cy - L.ry * 0.06)} ${f1(L.cx + L.rx * 0.46)} ${f1(L.cy + L.ry * 0.42)}Z"/></g>`
    + arc(66, 134) + arc(146, 214) + arc(226, 294)
    + `<rect class="sk-now" x="${f1(L.cx - 56 * k)}" y="${f1(L.cy + L.ry - 58 * k)}" width="${f1(112 * k)}" height="${f1(38 * k)}" rx="${f1(19 * k)}"/>`
    + `<circle class="sk-button" stroke-width="${f1(7 * k)}" cx="${f1(L.button.x)}" cy="${f1(L.button.y)}" r="${f1(L.button.r * 1.15)}"/><circle class="sk-dot" cx="${f1(L.button.x)}" cy="${f1(L.button.y)}" r="${f1(L.button.r * 0.42)}"/>`);
  // who's rail at the button: its edge in the sand of the metadata, in it a sharing point – a folder (rx = a fifth of the height) – and a swarm, round, three together
  const { rail: q, point: a, swarmAt: s } = p, mark = (c, inner) => `<g class="sk-mark" transform="translate(${f1(c.x + c.w / 2)} ${f1(c.y + c.h / 2)}) scale(${(2.3 * k).toFixed(3)})">${inner}</g>`, box = (cls, c, rx) => `<rect class="${cls}" x="${f1(c.x)}" y="${f1(c.y)}" width="${f1(c.w)}" height="${f1(c.h)}" rx="${f1(rx)}"/>`;
  t('context', box('sk-rail', q, 15 * k));
  t('sharing', box('sk-folder', a, a.h / 5) + mark(a, '<rect x="-4.6" y="-3.4" width="9.2" height="6.8" rx="1.4"/>'));
  t('swarm', box('sk-one', s, s.h / 2) + mark(s, '<circle cx="-2.7" cy="1.7" r="2.4"/><circle cx="2.7" cy="1.7" r="2.4"/><circle cy="-2.5" r="2.4"/>'));
  // context: its bracket, two chips in it (their fill is the take's: what is written); the metadata's signs at the top
  const { x: cx, y: cy, w: bw, h: bh } = p.nest;
  t('context', `<rect class="sk-nest" stroke-width="${f1(5 * k)}" x="${f1(cx - bw / 2)}" y="${f1(cy - bh / 2)}" width="${f1(bw)}" height="${f1(bh)}" rx="${f1(bh / 2)}"/>`
    + [['next', -55], ['later', 55]].map(([c, x]) => `<rect class="sk-chip ${c}" x="${f1(cx + (x - 48) * k)}" y="${f1(cy - 16 * k)}" width="${f1(96 * k)}" height="${f1(32 * k)}" rx="${f1(16 * k)}"/>`).join('')
    + SIGNS.map((i) => signAt(p.lagoon, i, k)).map(([x, y]) => `<circle class="sk-sense" stroke-width="${f1(4 * k)}" cx="${f1(x)}" cy="${f1(y)}" r="${f1(15 * k)}"/>`).join(''));
  return o.join('');
}

/** The sign of a thing round (0, 0), 24 px across: the button's dot · bubbles · a word in its bracket · a folder · two people · the screen. */
export const signOf = (thing) => ({
  take: '<circle class="full" r="5.2"/>',
  similar: '<circle class="full" cx="-3.2" cy="1.4" r="4.4"/><circle class="full" cx="4.4" cy="-3" r="2.9"/><circle class="full" cx="4" cy="4.6" r="1.9"/>',
  context: '<path d="M-5.6 -6.2A9.4 9.4 0 0 0 -5.6 6.2M5.6 -6.2A9.4 9.4 0 0 1 5.6 6.2"/><rect class="full" x="-4.2" y="-2.5" width="8.4" height="5" rx="2.5"/>',
  sharing: '<rect class="full" x="-6" y="-5" width="12" height="10" rx="2"/>',
  swarm: '<circle class="full" cx="-2.6" cy="-3" r="2.8"/><path class="full" d="M-7.8 5.4C-7.8 -0.4 2.6 -0.4 2.6 5.4Z"/><path d="M2.6 -5.4A2.6 2.6 0 0 1 2.6 -0.6M4.4 1C6.6 1.6 7.6 3.2 7.6 5.4"/>',
  ground: '<rect x="-4.4" y="-7" width="8.8" height="14" rx="2.4"/><path d="M-4.4 3.4H4.4"/>',
}[thing] ?? '');

/** The beads: each thing on its tone; two that would lie on one another move apart along the ring. → [{ thing, x, y, tone }] */
export function beadsOf(R, tones) {
  const out = THINGS.map((thing) => { const tone = toneNow(thing, tones); return { thing, tone, a: angleOf(tone.h), d: (IN + (OUT - IN) * Math.min(MOST, tone.s)) * R.k }; });
  const at = (b) => ({ x: R.x + b.d * Math.sin(rad(b.a)), y: R.y - b.d * Math.cos(rad(b.a)) }), need = 2 * BEAD * R.k + 2;
  for (let n = 0; n < 60; n++) { // a few steps settle six of them
    let moved = false;
    for (let i = 0; i < out.length; i++) for (let j = i + 1; j < out.length; j++) {
      const p = at(out[i]), q = at(out[j]);
      if (Math.hypot(p.x - q.x, p.y - q.y) >= need) continue;
      const turn = ((out[j].a - out[i].a + 540) % 360) - 180 >= 0 ? 1 : -1;
      out[i].a = wrap(out[i].a - turn * 2); out[j].a = wrap(out[j].a + turn * 2); moved = true;
    }
    if (!moved) break;
  }
  return out.map((b) => ({ thing: b.thing, tone: b.tone, ...at(b) }));
}

/**
 * The thread from the chosen thing's bead to the thing itself: out of the ring, round its edge as far as it helps, then in a bow
 * to the side of the sketch where the thing lies – a cord laid round a disc, with a little slack. Of all ways (from the left,
 * the right, above or below, round either way, 0 … 3 rad) the shortest one wins, px over other things of the sketch or under the ring
 * counted four times; no bow leaves the screen. → { d, x, y } its path, its end
 */
export function threadOf(R, bead, size) {
  const S = R.sketch, hold = holdOf(R, bead.thing, size), Ro = (EDGE + 6) * R.k, a0 = Math.atan2(bead.x - R.x, R.y - bead.y); // from up, clockwise, in radians
  const on = (a) => [R.x + Ro * Math.sin(a), R.y - Ro * Math.cos(a)], inX = (x) => Math.max(5, Math.min(size.w - 5, x)), inY = (y) => Math.max(5, Math.min(size.h - 5, y));
  let best = null;
  for (const [sx, sy, to] of [[-1, 0, hold.left], [1, 0, hold.right], [0, -1, hold.top], [0, 1, hold.low]]) for (const dir of to ? [1, -1] : []) for (let turn = 0; turn <= 3.01; turn += 0.2) {
    const end = S.x + to[0] * S.f, y1 = S.y + to[1] * S.f, x = sx < 0 ? S.x - 9 : sx > 0 ? S.x + S.w + 9 : end, y = sy < 0 ? S.y - 9 : sy > 0 ? S.y + S.h + 9 : y1, a1 = a0 + dir * turn, [ex, ey] = on(a1), len = Math.hypot(x - ex, y - ey);
    const tx = turn ? dir * Math.cos(a1) : Math.sin(a1), ty = turn ? dir * Math.sin(a1) : -Math.cos(a1); // the way it goes on where it leaves the ring: along its edge, or straight out
    const c = [ex, ey, inX(ex + tx * len * 0.45), inY(ey + ty * len * 0.45), inX(x + sx * len * 0.22), inY(y + sy * len * 0.22), end, y1], at = (t, k) => (1 - t) ** 3 * c[k] + 3 * t * (1 - t) ** 2 * c[2 + k] + 3 * t * t * (1 - t) * c[4 + k] + t ** 3 * c[6 + k];
    let way = turn * Ro, px = ex, py = ey;
    for (let n = 1; n <= 20; n++) {
      const x2 = at(n / 20, 0), y2 = at(n / 20, 1), step = Math.hypot(x2 - px, y2 - py), over = inBox(S, x2, y2) && Math.hypot(x2 - end, y2 - y1) > 14, under = Math.hypot(x2 - R.x, y2 - R.y) < Ro - 3;
      way += step * (over || under ? 4 : 1); px = x2; py = y2;
    }
    if (!best || way < best.way) best = { way, dir, turn, c };
  }
  const { dir, turn } = best, c = best.c.map(f1), [bx, by] = on(a0).map(f1), [ax, ay] = on(a0 + dir * Math.min(turn, 0.22)).map(f1);
  const start = turn > 0.22 ? `Q${bx} ${by} ${ax} ${ay}A${f1(Ro)} ${f1(Ro)} 0 0 ${dir > 0 ? 1 : 0} ${c[0]} ${c[1]}` : turn ? `Q${bx} ${by} ${c[0]} ${c[1]}` : `L${c[0]} ${c[1]}`;
  return { d: `M${f1(bead.x)} ${f1(bead.y)}${start}C${c.slice(2).join(' ')}`, x: best.c[6], y: best.c[7] };
}

/** The dots as they stand, blooming out of the middle as the ring opens (look.css cr-out). */
export const dotsSvg = (R) => dotsOf(R).map((d) => `<circle class="cr-tone" style="--dx:${f1(R.x - d.x)}px;--dy:${f1(R.y - d.y)}px;--i:${d.row * 4 + d.i}" cx="${f1(d.x)}" cy="${f1(d.y)}" r="${f1(d.r)}" fill="${pastel(d)}"/>`).join('');
/** How large a dot is under a finger: up to 1.42 times, falling off within ≈ 60 px. */
export const swollen = (d, finger, k) => (finger ? d.r * (1 + 0.42 * Math.exp(-(((d.x - finger.x) ** 2 + (d.y - finger.y) ** 2) / (2 * (30 * k) ** 2)))) : d.r);

/** What follows the finger, over and under the dots: { under, over } – the thread, the chosen thing's home, the beads, the middle with its name. */
export function liveSvg(R, { thing = 'ground', tones = {}, name = '' } = {}, size) {
  const beads = beadsOf(R, tones), k = R.k, chosen = beads.find((b) => b.thing === thing), th = threadOf(R, chosen, size), S = R.sketch, line = deeper(chosen.tone), home = pointOf(R, ORIGINAL[thing]);
  const bead = (b) => { const on = b.thing === thing; return `<g class="cr-bead${on ? ' on' : ''}" transform="translate(${f1(b.x)} ${f1(b.y)}) scale(${((on ? 1.25 : 0.92) * k).toFixed(3)})"><circle r="${BEAD}" fill="${pastel({ ...b.tone, s: Math.max(0.25, b.tone.s) })}" stroke="${deeper(b.tone)}"/>${signOf(b.thing)}</g>`; };
  return {
    under: `<path class="cr-thread" d="${th.d}" stroke="${line}"/>`,
    over: `<clipPath id="cr-over"><rect x="${f1(S.x - 4)}" y="${f1(S.y)}" width="${f1(S.w + 8)}" height="${f1(S.h)}"/></clipPath><path class="cr-thread" d="${th.d}" stroke="${line}" clip-path="url(#cr-over)"/><circle class="cr-end" cx="${f1(th.x)}" cy="${f1(th.y)}" r="${f1(4.5 * Math.min(1, k))}" fill="${line}"/>` // over the sketch, to its thing
      + (tones[thing] ? `<circle class="cr-home" cx="${f1(home.x)}" cy="${f1(home.y)}" r="${f1(7 * k)}"/>` : '')
      + beads.filter((b) => b.thing !== thing).map(bead).join('') + bead(chosen)
      + `<g class="cr-middle of-${thing}" transform="translate(${f1(R.x)} ${f1(R.y)}) scale(${k.toFixed(3)})"><circle r="31"/><g transform="scale(2)">${signOf(thing)}</g></g>${name ? `<text class="cr-name" x="${f1(R.x)}" y="${f1(R.y + 48 * k)}" font-size="${f1(12.5 * k)}">${name}</text>` : ''}`, // the thing as the app wears it: the take = the button itself
  };
}

/**
 * The ring in the app: A.colours. show(at) opens it (the ground held at { x, y }, gestures-take.js; null = a voice), gesture(ev)
 * gets every touch while it is open, shut() closes it. What a finger rests on is worn at once; lifted on a tone it is kept
 * (settings.colours).
 */
export function coloursOf(A, { box = document.querySelector('#colours'), size = () => ({ w: innerWidth, h: innerHeight }) } = {}) {
  let R = null, dots = [], stood = '', at = null, thing = 'ground', live, finger = null, stroke = null, shutting = 0; // stood: the screen it was laid out for · at: where I held · live: the tone under the finger (undefined = none, null = home) · stroke: { held } this touch is the one that opened it
  const S = A.settings, kept = () => S.colours ?? {};
  const tones = () => { const t = { ...kept() }; if (live === null) delete t[thing]; else if (live) t[thing] = live; return t; };
  const wear = () => { applyTones(tones()); A.paint?.(); };
  box.setAttribute('role', 'group'); box.setAttribute('aria-label', A.t?.('colours.title') ?? '');

  const now = () => { const { w, h } = size(); return `${w}:${h}`; };
  /** All of it anew: opened, or the screen turned. */
  function build() {
    const { w, h } = size();
    R = ringAt({ w, h }, at ?? A.L.button, A.L.k, A.edges?.() ?? {});
    R.parts = partsOf({ w, h }, A.st.form); dots = dotsOf(R); stood = now();
    const k = R.sketch;
    box.innerHTML = `<svg><g id="cr-under"></g><g>${dotsSvg(R)}</g><g class="cr-sketch" transform="translate(${f1(k.x)} ${f1(k.y)}) scale(${k.f.toFixed(4)})"><g class="cr-rise">${sketchSvg(R.parts, { w, h })}</g></g><g id="cr-live"></g></svg>`;
    draw();
  }
  function draw() {
    const { under: u, over } = liveSvg(R, { thing, tones: tones(), name: A.t?.(`colours.${thing}`) ?? thing }, size());
    box.querySelector('#cr-under').innerHTML = u; box.querySelector('#cr-live').innerHTML = over;
    box.querySelectorAll('.cr-tone').forEach((el, i) => el.setAttribute('r', f1(swollen(dots[i], finger, R.k))));
  }
  /** at: where the finger lies that holds the ground – what it holds gets the tone; none (a voice): at the button, for the take. */
  function show(where = null) {
    if (R) return;
    A.endTyping?.();
    clearTimeout(shutting); at = where; thing = at ? 'ground' : 'take'; live = undefined; finger = null; stroke = at ? { held: true } : null;
    box.hidden = false; box.className = '';
    build();
    void box.offsetWidth; box.classList.add('open');
    navigator.vibrate?.(10);
  }
  function shut() {
    if (!R) return;
    const was = live !== undefined;
    R = null; live = undefined; finger = null; stroke = null;
    if (was) wear(); // let go beside the ring: as it was
    box.classList.remove('open'); box.classList.add('shuts');
    shutting = setTimeout(() => { box.hidden = true; box.innerHTML = ''; }, 260);
  }
  /** After every paint (app.js): the screen turned, the ring is laid out for it. */
  function follow() { if (R && stood !== now()) { box.classList.add('still'); build(); } }
  /** A bead of another thing under x, y: that thing is meant. → true when it was not the chosen one */
  function grab(x, y) {
    const b = beadsOf(R, tones()).find((o) => o.thing !== thing && Math.hypot(o.x - x, o.y - y) < (BEAD + 3) * R.k);
    if (b) { thing = b.thing; navigator.vibrate?.(4); }
    return Boolean(b);
  }
  /** The finger is over x, y: what it rests on is worn, chosen, or let go. */
  function over(x, y) {
    finger = { x, y };
    const u = under(R, x, y, thing), was = live;
    if (u.on === 'tone') { live = u.tone; if ((live === null) !== (was === null) && live === null) navigator.vibrate?.(4); } // caught at home
    else {
      live = undefined;
      if (u.on === 'thing' && u.thing !== thing) { thing = u.thing; navigator.vibrate?.(4); }
    }
    if (live !== was) wear();
    draw();
    return u;
  }
  /** Lifted: a tone under it is kept. */
  function keep() {
    if (live === undefined) return false;
    S.colours = tonesOf(tones()); live = undefined; A.keepSettings?.();
    navigator.vibrate?.(8);
    return true;
  }
  /** Nothing under the finger counts (yet): what it wore goes back. */
  function idle() { const was = live !== undefined; live = undefined; finger = null; if (was) wear(); draw(); }
  /** The touch is lost, or a second finger came: nothing is kept. */
  function drop() { stroke = null; idle(); }
  function gesture(ev) {
    if (!R) return null;
    if (ev.type === 'cancel') return drop();
    if (ev.type === 'pinch') return ev.phase === 'end' && ev.scale < 0.75 ? shut() : drop(); // squeezed = away, as the sharing menu
    if (ev.type === 'drag') {
      if (!stroke) { stroke = { held: false }; grab(ev.x - ev.dx, ev.y - ev.dy); } // a bead drawn along the ring takes its thing with it
      if (stroke.held && Math.hypot(ev.dx, ev.dy) < START * R.k) return idle(); // still where it was held: a finger that lies there trembles
      over(ev.x, ev.y); return null;
    }
    if (ev.type === 'swipe' || ev.type === 'drag-end') { // the finger that moved lifts
      const u = finger ? under(R, finger.x, finger.y, thing) : { on: 'start' }, one = stroke?.held, did = keep();
      finger = null; stroke = null;
      if (one && (did || u.on === 'beside')) return shut(); // held, glided onto a tone, lifted: one touch, done · lifted beside it: let go
      return draw();
    }
    if (ev.type === 'release') { if (finger) keep(); finger = null; stroke = null; return draw(); } // let go where it was held: the ring stays
    if (ev.type === 'hold') { const u = under(R, ev.x, ev.y, thing); if (u.on === 'middle' || u.on === 'beside') A.closing?.begin(); else if (u.on === 'tone' && !grab(ev.x, ev.y)) over(ev.x, ev.y); return null; } // the middle, or beside it: held on, the app closes, here too
    if (ev.type === 'tap' || ev.type === 'double') {
      const before = thing, u = under(R, ev.x, ev.y, thing);
      if (u.on === 'middle' || u.on === 'beside') return shut();
      if (u.on === 'tone' && grab(ev.x, ev.y)) return draw(); // a bead tapped = its thing is chosen
      over(ev.x, ev.y); finger = null;
      if (u.on === 'tone') keep();
      else if (u.thing === before) again();
      return draw();
    }
    return null;
  }
  /** The chosen thing tapped again: its own tone ↔ the one I gave it. */
  let gave = {};
  function again() {
    const t = { ...kept() };
    if (t[thing]) { gave[thing] = t[thing]; delete t[thing]; } else if (gave[thing]) t[thing] = gave[thing]; else return;
    S.colours = tonesOf(t); A.keepSettings?.(); navigator.vibrate?.(8); wear();
  }
  globalThis.document?.addEventListener?.('keydown', (e) => { if (R && e.key === 'Escape') shut(); });
  return { show, shut, gesture, follow, get open() { return Boolean(R); }, get thing() { return thing; } };
}
