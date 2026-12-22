// similar-arrange.js — the lagoon arranged by one or two senses, sizes that say how many (28.11., user).
//
// Purpose:   Similar finds by likeness (the strands); the four senses – letters, date, dune, who – then either
//            narrow what was found (a value chosen on a rail, at the button for who) or arrange it (user: "konkrete
//            Metadatenauswahl: Einschränkung oder Sortierung"). Several narrow at once; up to two arrange at once
//            (similar-zoom.js: group, cross), because a screen has two directions:
//              none      the cards as found, the best match nearest the take (similar-view.js lagoonPoints)
//              one       bubbles in the sense's order, each as large as it holds takes (bubblePoints)
//              two       a grid: one sense upright (rows), one across (columns), in every cell a bubble as large as
//                        it holds takes (gridOf, gridPoints). Upright is the earlier of letters · who · date – a time
//                        runs across, from left (earlier) to right (later); the arrow of its rail turns it
//              dune      the map fills the lagoon: every area a bubble where it lies, as large as it holds takes; a
//                        second sense lies over it as small bubbles round each area (areasOnMap)
//              three, four  a graph by nearness in all of them at once (user: "Anordnung als Graph nach Nähe in mehreren
//                        Hinsichten"): every node = the takes alike in every sense at its step, as large as it
//                        holds takes; two nodes lie the nearer, the less they differ – letters and dates by how far
//                        apart they stand in their order, dunes by the way between them on the map, who by same or
//                        not; a line joins every node to the one or two nearest (graphOf, nearOf, graphPoints)
//            Another arrangement than before: the lagoon turns (turnOf says round which axis; turn.js moves it).
//            Turned on purpose (28.11., user: „multidimensionale Drehung, auch durch Handdrehung“; f.turn, turned()): a grid
//            swaps what stands upright and what runs across; a graph of three or four brings the next sense to the
//            front – the two in front weigh full, the others BEHIND (0.35) – so the same takes lie as seen from another
//            side of the four dimensions. By voice „Sign drehen“, by a hand turned while it holds (channels.js).
//            A bubble, a cell, a row, a column, an area tapped = only what is in it, one by one (similar-zoom.js
//            openCell); squeezed = the arrangement again. That is the nesting: arrange → open → arrange again.
// In / out:  arrange(entries, f, box, { k, shapes, near }) → what paint-similar.js draws and gestures-take.js opens
// Depends:   similar-zoom.js (ladders, keys), dune-map.js (mapView), similar-view.js (MANY)
// Test:      tests/ui.test.mjs
// Limits:    a graph: ≤ 40 nodes (MANY, the 40th holds the rest), 60 rounds of placing + ≤ 80 of moving apart =
//            ≈ 0.2 million steps (measured: < 10 ms for 40 nodes in Node) – placed again at every paint; nodes that
//            still overlap after that shrink, never below 22 px; the lines are ≤ 2 per node · 
//            ≤ 40 bubbles (MANY); a grid cell ≥ 26 px: phone upright ≈ 10 rows × 12 columns, the last row and column
//            hold the rest ("…"); an area's bubble 24–52 px, ≤ 4 small bubbles round it (the 4th holds the rest);
//            ≤ 60 areas (dune-map.js); takes without a dune lie in one dashed bubble at the map's upper left corner;
//            a screen has two directions: three and four senses are nearness, not axes.

import { LADDERS, bundleKey, bundlesOf, bundled, backwards, railsOpen, JOIN } from './similar-zoom.js';
import { linesOf, KINDS as LINE_KINDS } from './graph-lines.js';
import { axesOf, space, project, axisEnd, rotate, fitOf, DEPTH } from './graph-space.js';
import { mapView, NO_DUNE } from './dune-map.js';
import { MANY, lagoonParts } from './similar-view.js';

// of two senses the earlier one lies upright – the date first (18.12., user: „Wenn Datum und Context Anfangsbuchstabe offen dann
// in der Mitte die Dimensionen so dass vertikal rechts Datum und unten horizontal die Contexte stehen“): the date upright, its
// names at the right as its rail stands there; what runs across has its names at the bottom (before, 28.11.: letters upright, time across)
export const UPRIGHT_FIRST = ['date', 'initial', 'who', 'dune'];
/** Where a grid's names stand: the rows' on the side of their rail (the date right, the others left), the columns' at the bottom. */
export const sidesOf = (rowsBy) => ({ rowSide: rowsBy === 'date' ? 'right' : 'left', colSide: 'bottom' });
export const CELL = 26, COL_LABEL = 16, PARTS = 4;
export const BEHIND = 0.35; // a sense behind the two in front still counts this much in the graph's nearness
/** The lagoon turned one step on through its senses (+1) or back (−1): a grid swaps its directions, a graph brings the next sense to the front. → filters */
export const turned = (f, by = 1) => ({ ...f, turn: (f.turn ?? 0) + by });
const ROW_LABEL = { letter: 22, two: 28, word: 64, sharing: 58, person: 58, decade: 36, year: 34, month: 42, day: 38, hour: 40, minute: 40, second: 40 }; // the date upright (18.12.): room for „16.12.“, „Sep ’26“

/** The step a group stands at (dune: the map's areas – region, surroundings). */
export const stepOf = (g) => (g.by === 'dune' ? `area${Math.max(0, Math.min(2, g.level))}` : LADDERS[g.by]?.[g.level]);

/**
 * How the lagoon is arranged. across / upright: the sense that runs in each direction (what a turn compares).
 * → { kind: 'cards' } | { kind: 'bundles', by } | { kind: 'grid', rows, cols } | { kind: 'map', dune, other } |
 *   { kind: 'graph', by: [group, cross, …more] }
 */
export function arrangementOf(f) {
  const g = bundled(f?.group) ? f.group : null, c = g && bundled(f.cross) && f.cross.by !== g.by ? f.cross : null;
  if (!g) return { kind: 'cards', across: null, upright: null };
  const more = c && g.by !== 'template' ? (f.more ?? []).filter((m) => LADDERS[m.by] && ![g.by, c.by].includes(m.by)) : [];
  if (more.length) { // three or four: turned through the senses (28.11., user: „multidimensionale Drehung“) – the two in front weigh full, the others less
    const all = [g, c, ...more], k = ((f.turn ?? 0) % all.length + all.length) % all.length, by = [...all.slice(k), ...all.slice(0, k)];
    return { kind: 'graph', by, weights: by.map((_, i) => (i < 2 ? 1 : BEHIND)), across: by[0].by, upright: by[1].by };
  }
  const dune = [g, c].find((x) => x?.by === 'dune');
  if (g.by === 'template' || (!c && !dune)) return { kind: 'bundles', by: g.by, across: g.by, upright: null };
  if (dune) return { kind: 'map', dune, other: (g === dune ? c : g) ?? null, across: 'dune', upright: 'dune' };
  const sorted = [g, c].sort((a, b) => UPRIGHT_FIRST.indexOf(a.by) - UPRIGHT_FIRST.indexOf(b.by)), [rows, cols] = (f.turn ?? 0) % 2 ? sorted.reverse() : sorted; // turned once: what stood upright runs across
  return { kind: 'grid', rows, cols, across: cols.by, upright: rows.by };
}

/** Round which axis the lagoon turns when its arrangement changes: 'y' (what runs across changed), 'x' (what stands upright), 'yx' (both), or null. */
export function turnOf(before, after) {
  if (!before || !after) return null;
  return ((before.across !== after.across ? 'y' : '') + (before.upright !== after.upright ? 'x' : '')) || null;
}

/** The values of one sense among entries, in its order, with what lies in each; no value ("–") last. timeline: across, time runs left → right. */
export function keysIn(entries, g, f, { timeline = false } = {}) {
  const step = stepOf(g), m = new Map();
  for (const e of entries) { const key = bundleKey(e, g.by, step, f); if (!m.has(key)) m.set(key, []); m.get(key).push(e); }
  const down = timeline && g.by === 'date' ? !backwards(f, 'date') : backwards(f, g.by);
  return [...m].map(([key, list]) => ({ key, entries: list, n: list.length }))
    .sort((a, b) => (a.key === '–') - (b.key === '–') || (down ? -1 : 1) * a.key.localeCompare(b.key, 'de', { numeric: true }));
}

/** At most max: the last one holds the rest. */
function capped(list, max) {
  if (list.length <= max) return list;
  const rest = list.slice(max - 1);
  return [...list.slice(0, max - 1), { key: '…', keys: rest.map((x) => x.key), entries: rest.flatMap((x) => x.entries), n: rest.reduce((a, x) => a + x.n, 0) }];
}
const partOf = (g, x) => ({ by: g.by, step: stepOf(g), ...(x.keys ? { keys: x.keys } : { key: x.key }) });

/** Two senses: rows × columns. → { rows, cols: [{ key, n, entries, part }], cells: [{ r, c, n, entries }], most } */
export function gridOf(entries, f, rowsG, colsG, { maxRows = 10, maxCols = 12 } = {}) {
  const rows = capped(keysIn(entries, rowsG, f), maxRows), cols = capped(keysIn(entries, colsG, f, { timeline: true }), maxCols);
  const colOf = new Map(), stepC = stepOf(colsG), cells = [];
  cols.forEach((c, i) => (c.keys ?? [c.key]).forEach((key) => colOf.set(key, i)));
  let most = 1;
  rows.forEach((r, ri) => {
    const by = new Map();
    for (const e of r.entries) { const ci = colOf.get(bundleKey(e, colsG.by, stepC, f)); if (ci == null) continue; if (!by.has(ci)) by.set(ci, []); by.get(ci).push(e); }
    for (const [ci, list] of by) { cells.push({ r: ri, c: ci, n: list.length, entries: list }); most = Math.max(most, list.length); }
  });
  return { rows: rows.map((x) => ({ ...x, part: partOf(rowsG, x) })), cols: cols.map((x) => ({ ...x, part: partOf(colsG, x) })), cells, most };
}

/** How many rows and columns a box holds (a cell ≥ 26 px, k = 1). */
export function gridFits(box, k = 1, rowLabel = 30) {
  return { rows: Math.max(2, Math.floor((box.h - COL_LABEL * k) / (CELL * k))), cols: Math.max(2, Math.floor((box.w - rowLabel * k) / (CELL * k))) };
}

/**
 * Where a grid lies in a box: the names of the rows at the left or right (rowSide), of the columns on top or at the bottom
 * (colSide), a cell at most 96 px, the whole centred. A cell's bubble: its area by how many it holds – the most = the
 * whole cell, never under 34 % of it across.
 * → { cells: [{ …cell, x, y, s }], rows: [{ …, x, y, w, h, side }], cols: […], cell: { w, h }, box }
 */
export function gridPoints(grid, box, { k = 1, rowLabel = 30, rowSide = 'left', colSide = 'top' } = {}) {
  const lw = rowLabel * k, lh = COL_LABEL * k, nR = Math.max(1, grid.rows.length), nC = Math.max(1, grid.cols.length);
  const cw = Math.min(96 * k, (box.w - lw) / nC), ch = Math.min(96 * k, (box.h - lh) / nR), d0 = Math.max(8 * k, Math.min(cw, ch) - 4 * k);
  const gw = lw + cw * nC, gh = lh + ch * nR, x0 = box.x + (box.w - gw) / 2, y0 = box.y + (box.h - gh) / 2;
  const cx0 = x0 + (rowSide === 'right' ? 0 : lw), cy0 = y0 + (colSide === 'bottom' ? 0 : lh); // where the cells begin
  return {
    cell: { w: cw, h: ch }, box: { x: x0, y: y0, w: gw, h: gh },
    cells: grid.cells.map((c) => ({ ...c, x: cx0 + (c.c + 0.5) * cw, y: cy0 + (c.r + 0.5) * ch, s: d0 * Math.max(0.34, Math.sqrt(c.n / grid.most)) })),
    rows: grid.rows.map((r, i) => ({ ...r, x: rowSide === 'right' ? cx0 + cw * nC : x0, y: cy0 + i * ch, w: lw, h: ch, side: rowSide })),
    cols: grid.cols.map((c, i) => ({ ...c, x: cx0 + i * cw, y: colSide === 'bottom' ? cy0 + ch * nR : y0, w: cw, h: lh, side: colSide })),
  };
}

/**
 * One sense: bubbles in its order, row by row, each as large as it holds takes (side = S · (0.55 + 0.45 · √(n / most)):
 * the most takes = S, one take of many ≈ 0.55 S). S is the largest of 56 … 150 px at which all fit; when even the
 * smallest do not all fit, as many as do. counts: how many in each · → [{ i, x, y, s }] (middles)
 */
export function bubblePoints(counts, box, { k = 1 } = {}) {
  const n = Math.min(counts.length, MANY);
  if (!n || box.w <= 0 || box.h <= 0) return [];
  const most = Math.max(1, ...counts.slice(0, n)), gap = 8 * k, rel = counts.slice(0, n).map((c) => 0.55 + 0.45 * Math.sqrt(Math.max(0, c) / most));
  const lay = (S, upTo) => {
    const rows = [];
    let row = [], w = 0;
    for (let i = 0; i < upTo; i++) { const s = S * rel[i]; if (row.length && w + s > box.w) { rows.push(row); row = []; w = 0; } row.push({ i, s }); w += s + gap; }
    if (row.length) rows.push(row);
    return rows.reduce((a, r) => a + Math.max(...r.map((x) => x.s)) + gap, -gap) <= box.h ? rows : null;
  };
  let lo = Math.min(56 * k, box.w, box.h), hi = Math.min(150 * k, box.w, box.h), rows = null, upTo = n;
  while (upTo > 0 && !(rows = lay(lo, upTo))) upTo--;
  if (!rows) return [];
  if (upTo === n) for (let step = 0; step < 14 && hi - lo > 0.5; step++) { const mid = (lo + hi) / 2, r = lay(mid, n); if (r) { rows = r; lo = mid; } else hi = mid; }
  const total = rows.reduce((a, r) => a + Math.max(...r.map((x) => x.s)) + gap, -gap), out = [];
  let y = box.y + (box.h - total) / 2;
  for (const r of rows) {
    const rh = Math.max(...r.map((x) => x.s)), rw = r.reduce((a, x) => a + x.s + gap, -gap);
    let x = box.x + (box.w - rw) / 2;
    for (const b of r) { out.push({ i: b.i, x: x + b.s / 2, y: y + rh / 2, s: b.s }); x += b.s + gap; }
    y += rh + gap;
  }
  return out;
}

const lists = new Map(); // the shapes that hold takes, one list per set of ids: paint-over.js keeps a map per list
/**
 * The dune arranges: every area where it lies on the map, as large as it holds takes (24 … 52 px); a second sense
 * as ≤ 4 small bubbles round it (15 … 24 px, the 4th holds the rest). shapes: [{ id, n, poly }] at the dune's step ·
 * box: the lagoon (w, h) · → { areas: [{ id, x, y, s, n, entries, part, parts: [{ key, n, x, y, s, entries, part }] }],
 * none (takes without a dune, or null), shapes (those drawn), min, pad, room } – x, y inside the box
 */
export function areasOnMap(entries, f, duneG, otherG, shapes, box, { k = 1 } = {}) {
  const step = stepOf(duneG), by = new Map();
  for (const e of entries) { const key = bundleKey(e, 'dune', step, f); if (!by.has(key)) by.set(key, []); by.get(key).push(e); }
  // a period chosen (29.11., user: „Zeitverlauf sichtbar, indem ich durch Zeit scrolle“ – on the date's rail): the map stays where it is –
  // every area that holds takes at any time is drawn, a bubble lies only where takes of this time are
  const still = Boolean(f?.on?.date && f.value?.date);
  const held = (shapes ?? []).filter((s) => still || by.has(s.id)), id = held.map((s) => s.id).join();
  if (lists.get('last')?.id !== id || lists.get('last').from !== shapes) lists.set('last', { id, from: shapes, list: held });
  const drawn = lists.get('last').list, most = Math.max(1, ...drawn.map((s) => by.get(s.id)?.length ?? 0));
  const room = (otherG ? 46 : 28) * k, pad = 12 * k, min = 17 * k, view = mapView(drawn, { x: 0, y: 0, w: box.w, h: box.h }, pad, min, room);
  const areas = view.hexes.filter((h) => by.has(h.id)).map((h) => {
    const list = by.get(h.id) ?? [], s = k * (24 + 28 * Math.sqrt(list.length / most));
    const keys = otherG ? capped(keysIn(list, otherG, f), PARTS) : [], top = Math.max(1, ...keys.map((x) => x.n));
    const parts = keys.map((x, i) => {
      const m = k * (15 + 9 * Math.sqrt(x.n / top)), a = -Math.PI / 2 + (i * 2 * Math.PI) / Math.max(keys.length, 3), r = s / 2 + m / 2 - 2 * k;
      return { key: x.key, n: x.n, entries: x.entries, x: h.x + r * Math.cos(a), y: h.y + r * Math.sin(a), s: m, part: partOf(otherG, x) };
    });
    return { id: h.id, x: h.x, y: h.y, s, n: list.length, entries: list, part: { by: 'dune', step, key: h.id }, parts };
  });
  const lost = by.get('–') ?? [];
  const none = lost.length ? { id: '–', x: 22 * k, y: 22 * k, s: 30 * k, n: lost.length, entries: lost, part: { by: 'dune', step, key: '–' } } : null; // top left, a dashed bubble with their number, no sign (29.11., user: „ohne dieses Symbol, verwende freien Bereich links oder oben“)
  return { areas, none, shapes: drawn, min, pad, room };
}

/**
 * Three or four senses: the nodes of the graph. Every node = the takes alike in every sense at its step.
 * → { nodes: [{ key, keys: [one per sense], n, entries, part }], orders: [[keys of a sense, in its order]] }
 * part: one part over all senses (similar-zoom.js openCell, inCell). More than max: the last node holds the rest.
 */
export function graphOf(entries, f, senses, { max = MANY } = {}) {
  const steps = senses.map(stepOf), by = senses.map((g) => g.by), m = new Map();
  for (const e of entries) {
    const keys = senses.map((g, i) => bundleKey(e, g.by, steps[i], f)), key = keys.join(JOIN);
    if (!m.has(key)) m.set(key, { key, keys, entries: [] });
    m.get(key).entries.push(e);
  }
  const all = [...m.values()].map((x) => ({ ...x, n: x.entries.length })).sort((a, b) => b.n - a.n || (a.key < b.key ? -1 : 1));
  const kept = all.slice(0, all.length > max ? max - 1 : max), rest = all.slice(kept.length);
  const nodes = kept.map((x) => ({ ...x, part: { by, step: steps, keys: [x.key] } }));
  if (rest.length) nodes.push({ key: '…', keys: null, n: rest.reduce((a, x) => a + x.n, 0), entries: rest.flatMap((x) => x.entries), part: { by, step: steps, keys: rest.map((x) => x.key) } });
  const orders = senses.map((g, i) => [...new Set(nodes.flatMap((x) => (x.keys ? [x.keys[i]] : [])))].filter((k) => k !== '–').sort((a, b) => a.localeCompare(b, 'de', { numeric: true })));
  return { nodes, orders };
}

/**
 * How far two nodes are apart: one number per pair, the sum over the senses, each 0 (alike) … 1 (as far as it gets).
 *   letters, date   how many steps apart in the order of what is there, by the longest way
 *   dune            the way between the two areas on the map, by the longest way (no shapes: same or not)
 *   who             same or not
 * No value ("–") and the rest node ("…") are 1 from everything. → { d: [[…]], most: how many senses }
 */
export function nearOf(nodes, senses, { shapes = null, weights = null } = {}) {
  const n = nodes.length, d = Array.from({ length: n }, () => new Array(n).fill(0));
  senses.forEach((g, r) => {
    const keys = nodes.map((x) => x.keys?.[r] ?? null);
    let at = null; // key → a point on a line (letters, date) or on the map (dune)
    if (g.by === 'dune') {
      const where = new Map((shapes ?? []).map((sh) => [sh.id, sh]));
      const pts = [...new Set(keys)].filter((key) => where.has(key));
      if (pts.length > 1) { const v = mapView(pts.map((key) => where.get(key)), { x: 0, y: 0, w: 1, h: 1 }, 0, 0, 0); at = new Map(v.hexes.map((h) => [h.id, [h.x, h.y]])); }
    } else if (g.by !== 'who') {
      const order = [...new Set(keys.filter((key) => key && key !== '–'))].sort((a, b) => a.localeCompare(b, 'de', { numeric: true }));
      at = new Map(order.map((key, i) => [key, [i, 0]]));
    }
    let far = 0; const raw = Array.from({ length: n }, () => new Array(n).fill(-1));
    for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) {
      const a = keys[i], b = keys[j];
      if (a == null || b == null || a === '–' || b === '–') continue; // 1, below
      if (a === b) { raw[i][j] = 0; continue; }
      const p = at?.get(a), q = at?.get(b);
      if (p && q) { raw[i][j] = Math.hypot(p[0] - q[0], p[1] - q[1]); far = Math.max(far, raw[i][j]); }
    }
    for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) {
      const x = raw[i][j] < 0 ? 1 : raw[i][j] === 0 ? 0 : far ? Math.max(0.15, raw[i][j] / far) : 1; // different = at least a little apart
      const w = weights?.[r] ?? 1;
      d[i][j] += w * x; d[j][i] += w * x;
    }
  });
  return { d, most: weights ? weights.reduce((a, w) => a + w, 0) : senses.length };
}

/**
 * The graph in a box: nodes placed so that their distances on the screen follow their nearness (stress, 60 rounds from
 * a fixed start – the same takes lie the same way every time), stretched to the box, moved apart until none overlap.
 * → { points: [{ i, x, y, s }], lines: [{ a, b, w }] } · w 0…1: how near (drawn stronger)
 */
export function graphPoints(nodes, near, box, { k = 1, rounds = 60 } = {}) {
  const n = nodes.length, { d, most } = near;
  if (!n) return { points: [], lines: [] };
  const top = Math.max(1, ...nodes.map((x) => x.n)), gap = 6 * k;
  let S = Math.max(34 * k, Math.min(104 * k, Math.sqrt((box.w * box.h * 0.32) / n) * 1.7)); // large enough for two or three names; too tight = smaller (below)
  const size = (i) => S * (0.5 + 0.5 * Math.sqrt(nodes[i].n / top));
  // start: on a circle in the order of the nodes (largest first) – fixed, and no two on one point
  let P = nodes.map((_, i) => { const a = (i * 2.399963) % (2 * Math.PI), r = 0.2 + 0.8 * Math.sqrt((i + 0.5) / n); return [r * Math.cos(a), r * Math.sin(a)]; });
  for (let it = 0; it < rounds && n > 1; it++) { // SMACOF: every node to the mean of where the others would have it
    const Q = P.map(() => [0, 0]);
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
      if (i === j) continue;
      const dx = P[i][0] - P[j][0], dy = P[i][1] - P[j][1], len = Math.hypot(dx, dy) || 1e-6, want = d[i][j] / most;
      Q[i][0] += P[j][0] + (want * dx) / len; Q[i][1] += P[j][1] + (want * dy) / len;
    }
    P = Q.map(([x, y]) => [x / (n - 1), y / (n - 1)]);
  }
  // stretched to the box (both directions used: a phone upright is narrow), the largest node's half kept free
  const xs = P.map((p) => p[0]), ys = P.map((p) => p[1]), x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
  const laid = () => { const pad = S / 2 + 2 * k; return P.map(([x, y], i) => ({ i, s: size(i), x: box.x + pad + ((x - x0) / (x1 - x0 || 1)) * Math.max(1, box.w - 2 * pad), y: box.y + pad + ((y - y0) / (y1 - y0 || 1)) * Math.max(1, box.h - 2 * pad) })); };
  const apart = (points) => { // moved apart, kept inside; → how many pairs still overlap
    let left = 0;
    for (let it = 0; it < 80; it++) {
      left = 0;
      for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) {
        const a = points[i], b = points[j], need = (a.s + b.s) / 2 + gap;
        let dx = b.x - a.x, dy = b.y - a.y, len = Math.hypot(dx, dy);
        if (len >= need) continue;
        left++;
        if (len < 0.01) { const t = (i * 7 + j * 13) % 360 * (Math.PI / 180); dx = Math.cos(t); dy = Math.sin(t); len = 1; }
        const push = (need - len) / 2 + 0.5;
        a.x -= (dx / len) * push; a.y -= (dy / len) * push; b.x += (dx / len) * push; b.y += (dy / len) * push;
      }
      for (const p of points) { p.x = Math.max(box.x + p.s / 2, Math.min(box.x + box.w - p.s / 2, p.x)); p.y = Math.max(box.y + p.s / 2, Math.min(box.y + box.h - p.s / 2, p.y)); }
      if (!left) break;
    }
    return left;
  };
  let points = laid();
  while (apart(points) && S > 22 * k) { S = Math.max(22 * k, S * 0.88); points = laid(); } // too tight: every node smaller, laid out again
  // the lines: every node to its nearest, and to the second nearest when that one is nearly as near
  const seen = new Set(), lines = [];
  for (let i = 0; i < n; i++) {
    const order = [...Array(n).keys()].filter((j) => j !== i).sort((a, b) => d[i][a] - d[i][b] || a - b);
    order.slice(0, 2).forEach((j, at) => {
      if (at && d[i][j] > d[i][order[0]] + 0.34) return;
      const id = i < j ? `${i}:${j}` : `${j}:${i}`;
      if (!seen.has(id)) { seen.add(id); lines.push({ a: Math.min(i, j), b: Math.max(i, j), w: Math.max(0, 1 - d[i][j] / most) }); }
    });
  }
  return { points, lines };
}

/** The view a graph opens with: a little from the left and from above, so depth is seen. */
export const TURN = { yaw: -22, pitch: 14, roll: 0 };
/**
 * Which lines the graph shows (10.12., user: „die Zeichen weg · durch Hinterlegen in UI von visuell, context, line oder
 * auch audio strands sichtbar, wonach welche Verbindungen angezeigt“): the strands that are on at the take say it –
 * context = shared words (terms) · audio = near by the whole sound (sound) · visual = near by the picture (model) · a line chosen
 * = joined on purpose (links). strands: { v, x, a } · lineChosen: a line is outlined → [kind]
 */
export const strandLines = (strands = {}, lineChosen = false) => [strands.x && 'terms', strands.a && 'sound', strands.v && 'model', lineChosen && 'links'].filter(Boolean);
export const LINES_FIRST = ['terms', 'links', 'model'];
let kept = null; // the last space: turning only projects it again
/**
 * Three or four senses (28.11., user: graph in space): nodes laid on two or three axes of metadata, pulled
 * together by their lines (graph-lines.js), projected by the turn. Kept while nodes, lines and axes stay the same.
 */
export function graphInSpace(entries, f, senses, box, { k = 1, turn = TURN, linksOf = null, vecOf = null, soundOf = null, view = null, vectorsAt = 0 } = {}) { // vectorsAt (10.12., review): how many vectors the device knows – more = the space laid anew; counted by the caller, not per card on every paint
  const graph = graphOf(entries, f, senses), kinds = (f.lines ?? LINES_FIRST).filter((x) => LINE_KINDS.includes(x));
  const order = (r) => (r.by === 'template' ? (f.value.template ?? []).map((t) => t.key ?? t) : null);
  const id = [graph.nodes.map((x) => `${x.key}:${x.n}`).join(','), kinds.join(), vectorsAt, senses.map((r) => `${r.by}${r.level}${r.by !== 'date' && backwards(f, r.by) ? '-' : ''}`).join()].join('|');
  if (kept?.id !== id) {
    const lines = linesOf(graph.nodes, { kinds, linksOf, vecOf, soundOf });
    const axes = axesOf(graph.nodes, senses, { backwards: (r) => (r.by === 'date' ? false : backwards(f, r.by)), order }); // time runs early → late, as in the grid
    kept = { id, lines, axes, points: space(graph.nodes, axes, lines) };
  }
  const n = graph.nodes.length, top = Math.max(1, ...graph.nodes.map((x) => x.n));
  const S = Math.max(24 * k, Math.min(92 * k, Math.sqrt((box.w * box.h * 0.22) / Math.max(1, n)) * 1.5, box.h / 3.5));
  const pad = Math.min(S / 2 + 4 * k, box.h / 5, box.w / 5), ends = [[1.2, 0, 0], [0, 1.2, 0], [0, 0, 1.2]].slice(0, kept.axes.length);
  const raw = [...kept.points, ...ends, [0, 0, 0]].map((p, i) => { const [X, Y, Z] = rotate(p, turn), persp = DEPTH / (DEPTH - Z); return { i, X: X * persp, Y: -Y * persp }; });
  const fit = fitOf(raw, box, pad); // nodes and the ends of the axes fitted together: the axes stay inside too
  const points = project(kept.points, turn, box, { pad, fit }).map((p) => ({ ...p, s: Math.max(22 * k, S * (0.5 + 0.5 * Math.sqrt(graph.nodes[p.i].n / top)) * p.s) }));
  // zoomed and moved by two hands (10.12., user: „mit beiden Händen zoomen, drehen, schieben“): view = { zoom, x, y } round the box's middle
  const v = view ?? { zoom: 1, x: 0, y: 0 }, cx = box.x + box.w / 2, cy = box.y + box.h / 2;
  const moved = (p) => ({ ...p, x: cx + (p.x - cx) * v.zoom + v.x, y: cy + (p.y - cy) * v.zoom + v.y });
  const shown = points.map((p) => ({ ...moved(p), s: p.s * v.zoom }));
  const at = []; for (const p of shown) at[p.i] = p;
  const from = moved(project([[0, 0, 0]], turn, box, { pad, fit })[0]);
  const axes = kept.axes.map((x, d) => ({ by: x.by, ticks: x.ticks, end: moved(axisEnd(d, turn, box, pad, fit)), from }));
  return { graph, points: shown, at, lines: kept.lines, axes, turn, kinds, view: v };
}

/**
 * Where Similar's parts lie for these filters: every open rail at its edge – but while the dune arranges the lagoon, the
 * map fills the lagoon itself and the dune's own band is not drawn a second time. shapes: the map's areas, when loaded.
 * → { parts (similar-view.js lagoonParts), rails (those drawn) }
 */
let whoRail = false, floor = null; // is who's rail out (18.12.): set once a paint knows what is chosen (app.js), so every layoutOf agrees – the cards, the touches, the cove · floor: how far down the rails reach beside the take (layout.js railFloor), set the same way
/** who's rail out or in: something chosen at who (or the moon's search) while Similar is open. foot (22.12.): the height its lower edge touches the button at (layout.js railFoot). */
export const whoRailOut = (on, foot = null) => { whoRail = on ? foot ?? true : false; };
/** How far down the letters' and the date's rails reach beside the take this paint (18.12.): { left, right } or null = with the lagoon. */
export const railFloorOut = (f) => { floor = f ?? null; };
export function layoutOf(box, f, k = 1, shapes = null, bottom = null, who = whoRail, low = floor) { // bottom (30.11.): where the screen ends; since 06.12. the rails end with the lagoon, since 18.12. beside the take as far as it leaves room (low) · who (18.12.): its rail over the button
  const fills = arrangementOf(f).kind === 'map' && Boolean(shapes?.length), rails = railsOpen(f).filter((z) => !(fills && z === 'dune'));
  return { parts: lagoonParts(box, rails, k, bottom, who, low), rails };
}

/**
 * Everything of an arrangement in a box (the lagoon without its rails).
 * → { kind: 'cards' } · { kind: 'bundles', groups, points } · { kind: 'grid', grid, at } · { kind: 'map', map } ·
 *   { kind: 'graph', graph, points (far first), at (by node), lines, axes, turn } – in space (graph-space.js) –
 * each with across / upright. A map without shapes yet (h3 still loading, no take has a dune) = bundles by the first sense.
 */
export function arrange(entries, f, box, { k = 1, shapes = null, near = null, turn = null, linksOf = null, vecOf = null, soundOf = null, view = null, vectorsAt = 0, extra = null } = {}) { // graph: in space (#173); bundles: a far sharing point counted in (extra, 29.11.)
  const a = arrangementOf(f);
  if (a.kind === 'cards') return a;
  if (a.kind === 'map' && shapes?.length && shapes[0].id !== NO_DUNE) return { ...a, map: areasOnMap(entries, f, a.dune, a.other, shapes, box, { k }) }; // NO_DUNE: no take carries a point, only the land is shown
  if (a.kind === 'graph') return { ...a, ...graphInSpace(entries, f, a.by, box, { k, turn: turn ?? TURN, linksOf, vecOf, soundOf, view, vectorsAt }) }; // the whole box (10.12.: the row of switches is gone, the strands say which lines)
  if (a.kind === 'grid') {
    const rowLabel = ROW_LABEL[stepOf(a.rows)] ?? 30, fits = gridFits(box, k, rowLabel), grid = gridOf(entries, f, a.rows, a.cols, { maxRows: fits.rows, maxCols: fits.cols });
    return { ...a, grid, at: gridPoints(grid, box, { k, rowLabel, ...sidesOf(a.rows.by) }) };
  }
  const groups = withLantern(bundlesOf(entries, f, { near }) ?? [], f, extra);
  return { ...a, kind: 'bundles', by: f.group.by, groups, points: bubblePoints(groups.map((g) => g.n ?? g.entries.length), box, { k }) };
}

/**
 * Date bundles with a far sharing point's takes counted in (29.11., lantern.js counts): each bundle's n = its takes here +
 * those not here yet; a time with far takes only is a bundle of its own (no pictures until it is opened). extra:
 * (step) → Map(key → n) | null. → groups in the date's order
 */
export function withLantern(groups, f, extra) {
  const step = f?.group?.by === 'date' ? LADDERS.date[f.group.level] : null, ex = step ? extra?.(step) : null;
  if (!ex?.size) return groups;
  const out = groups.map((g) => ({ ...g, n: g.entries.length + (ex.get(g.key) ?? 0) }));
  for (const [key, n] of ex) if (!out.some((g) => g.key === key)) out.push({ key, label: key, entries: [], n, lantern: true });
  const down = backwards(f, 'date');
  return out.sort((a, b) => (a.key === '–') - (b.key === '–') || (down ? -1 : 1) * a.key.localeCompare(b.key, 'de', { numeric: true }));
}
