// similar-arrange.js — the cloud arranged by one or two respects, sizes that say how many (28.11., user).
//
// Purpose:   Similar finds by likeness (the strands); the four respects – letters, date, spot, who – then either
//            narrow what was found (a value chosen on a rail, at the button for who) or arrange it (user: "konkrete
//            Metadatenauswahl: Einschränkung oder Sortierung"). Several narrow at once; up to two arrange at once
//            (similar-zoom.js: group, cross), because a screen has two directions:
//              none      the tiles as found, the best match nearest the take (similar-view.js cloudSpots)
//              one       bubbles in the respect's order, each as large as it holds takes (bubbleSpots)
//              two       a grid: one respect upright (rows), one across (columns), in every cell a bubble as large as
//                        it holds takes (gridOf, gridSpots). Upright is the earlier of letters · who · date – a time
//                        runs across, from left (earlier) to right (later); the arrow of its rail turns it
//              spot      the map fills the cloud: every area a bubble where it lies, as large as it holds takes; a
//                        second respect lies over it as small bubbles round each area (areasOnMap)
//            A third respect comes instead of the second: the cloud turns (turnOf says round which axis; turn.js moves it).
//            A bubble, a cell, a row, a column, an area tapped = only what is in it, one by one (similar-zoom.js
//            openCell); squeezed = the arrangement again. That is the nesting: arrange → open → arrange again.
// In / out:  arrange(entries, f, box, { k, shapes, near }) → what paint-similar.js draws and gestures-take.js opens
// Depends:   similar-zoom.js (ladders, keys), spot-map.js (mapView), similar-view.js (MANY)
// Test:      tests/ui.test.mjs
// Limits:    ≤ 40 bubbles (MANY); a grid cell ≥ 26 px: phone upright ≈ 10 rows × 12 columns, the last row and column
//            hold the rest ("…"); an area's bubble 24–52 px, ≤ 4 small bubbles round it (the 4th holds the rest);
//            ≤ 60 areas (spot-map.js); takes without a spot lie in one bubble "∅" at the map's lower left corner;
//            more than two respects at once are not shown – the screen has two directions.

import { LADDERS, bundleKey, bundlesOf, bundled, backwards, railsOpen } from './similar-zoom.js';
import { mapView } from './spot-map.js';
import { MANY, cloudParts } from './similar-view.js';

export const UPRIGHT_FIRST = ['initial', 'who', 'spot', 'date']; // of two respects the earlier one lies upright
export const CELL = 26, COL_LABEL = 16, PARTS = 4;
const ROW_LABEL = { letter: 22, two: 28, word: 64, sharing: 58, person: 58 };

/** The step a group stands at (spot: the map's areas – region, surroundings). */
export const stepOf = (g) => (g.by === 'spot' ? `area${Math.max(0, Math.min(2, g.level))}` : LADDERS[g.by]?.[g.level]);

/**
 * How the cloud is arranged. across / upright: the respect that runs in each direction (what a turn compares).
 * → { kind: 'tiles' } | { kind: 'bundles', by } | { kind: 'grid', rows, cols } | { kind: 'map', spot, other }
 */
export function arrangementOf(f) {
  const g = bundled(f?.group) ? f.group : null, c = g && bundled(f.cross) && f.cross.by !== g.by ? f.cross : null;
  if (!g) return { kind: 'tiles', across: null, upright: null };
  const spot = [g, c].find((x) => x?.by === 'spot');
  if (g.by === 'template' || (!c && !spot)) return { kind: 'bundles', by: g.by, across: g.by, upright: null };
  if (spot) return { kind: 'map', spot, other: (g === spot ? c : g) ?? null, across: 'spot', upright: 'spot' };
  const [rows, cols] = [g, c].sort((a, b) => UPRIGHT_FIRST.indexOf(a.by) - UPRIGHT_FIRST.indexOf(b.by));
  return { kind: 'grid', rows, cols, across: cols.by, upright: rows.by };
}

/** Round which axis the cloud turns when its arrangement changes: 'y' (what runs across changed), 'x' (what stands upright), 'yx' (both), or null. */
export function turnOf(before, after) {
  if (!before || !after) return null;
  return ((before.across !== after.across ? 'y' : '') + (before.upright !== after.upright ? 'x' : '')) || null;
}

/** The values of one respect among entries, in its order, with what lies in each; no value ("–") last. timeline: across, time runs left → right. */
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

/** Two respects: rows × columns. → { rows, cols: [{ key, n, entries, part }], cells: [{ r, c, n, entries }], most } */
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
 * Where a grid lies in a box: the names of the rows at the left, of the columns on top, a cell at most 96 px, the whole
 * centred. A cell's bubble: its area by how many it holds – the most = the whole cell, never under 34 % of it across.
 * → { cells: [{ …cell, x, y, s }], rows: [{ …, x, y, w, h }], cols: […], cell: { w, h }, box }
 */
export function gridSpots(grid, box, { k = 1, rowLabel = 30 } = {}) {
  const lw = rowLabel * k, lh = COL_LABEL * k, nR = Math.max(1, grid.rows.length), nC = Math.max(1, grid.cols.length);
  const cw = Math.min(96 * k, (box.w - lw) / nC), ch = Math.min(96 * k, (box.h - lh) / nR), d0 = Math.max(8 * k, Math.min(cw, ch) - 4 * k);
  const gw = lw + cw * nC, gh = lh + ch * nR, x0 = box.x + (box.w - gw) / 2, y0 = box.y + (box.h - gh) / 2;
  return {
    cell: { w: cw, h: ch }, box: { x: x0, y: y0, w: gw, h: gh },
    cells: grid.cells.map((c) => ({ ...c, x: x0 + lw + (c.c + 0.5) * cw, y: y0 + lh + (c.r + 0.5) * ch, s: d0 * Math.max(0.34, Math.sqrt(c.n / grid.most)) })),
    rows: grid.rows.map((r, i) => ({ ...r, x: x0, y: y0 + lh + i * ch, w: lw, h: ch })),
    cols: grid.cols.map((c, i) => ({ ...c, x: x0 + lw + i * cw, y: y0, w: cw, h: lh })),
  };
}

/**
 * One respect: bubbles in its order, row by row, each as large as it holds takes (side = S · (0.55 + 0.45 · √(n / most)):
 * the most takes = S, one take of many ≈ 0.55 S). S is the largest of 56 … 150 px at which all fit; when even the
 * smallest do not all fit, as many as do. counts: how many in each · → [{ i, x, y, s }] (middles)
 */
export function bubbleSpots(counts, box, { k = 1 } = {}) {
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
 * The spot arranges: every area where it lies on the map, as large as it holds takes (24 … 52 px); a second respect
 * as ≤ 4 small bubbles round it (15 … 24 px, the 4th holds the rest). shapes: [{ id, n, poly }] at the spot's step ·
 * box: the cloud (w, h) · → { areas: [{ id, x, y, s, n, entries, part, parts: [{ key, n, x, y, s, entries, part }] }],
 * none (takes without a spot, or null), shapes (those drawn), min, pad, room } – x, y inside the box
 */
export function areasOnMap(entries, f, spotG, otherG, shapes, box, { k = 1 } = {}) {
  const step = stepOf(spotG), by = new Map();
  for (const e of entries) { const key = bundleKey(e, 'spot', step, f); if (!by.has(key)) by.set(key, []); by.get(key).push(e); }
  const held = (shapes ?? []).filter((s) => by.has(s.id)), id = held.map((s) => s.id).join();
  if (lists.get('last')?.id !== id || lists.get('last').from !== shapes) lists.set('last', { id, from: shapes, list: held });
  const drawn = lists.get('last').list, most = Math.max(1, ...drawn.map((s) => by.get(s.id).length));
  const room = (otherG ? 46 : 28) * k, pad = 12 * k, min = 17 * k, view = mapView(drawn, { x: 0, y: 0, w: box.w, h: box.h }, pad, min, room);
  const areas = view.hexes.map((h) => {
    const list = by.get(h.id) ?? [], s = k * (24 + 28 * Math.sqrt(list.length / most));
    const keys = otherG ? capped(keysIn(list, otherG, f), PARTS) : [], top = Math.max(1, ...keys.map((x) => x.n));
    const parts = keys.map((x, i) => {
      const m = k * (15 + 9 * Math.sqrt(x.n / top)), a = -Math.PI / 2 + (i * 2 * Math.PI) / Math.max(keys.length, 3), r = s / 2 + m / 2 - 2 * k;
      return { key: x.key, n: x.n, entries: x.entries, x: h.x + r * Math.cos(a), y: h.y + r * Math.sin(a), s: m, part: partOf(otherG, x) };
    });
    return { id: h.id, x: h.x, y: h.y, s, n: list.length, entries: list, part: { by: 'spot', step, key: h.id }, parts };
  });
  const lost = by.get('–') ?? [];
  const none = lost.length ? { id: '–', x: 22 * k, y: box.h - 22 * k, s: 30 * k, n: lost.length, entries: lost, part: { by: 'spot', step, key: '–' } } : null;
  return { areas, none, shapes: drawn, min, pad, room };
}

/**
 * Where Similar's parts lie for these filters: every open rail at its edge – but while the spot arranges the cloud, the
 * map fills the cloud itself and the spot's own band is not drawn a second time. shapes: the map's areas, when loaded.
 * → { parts (similar-view.js cloudParts), rails (those drawn) }
 */
export function layoutOf(box, f, k = 1, shapes = null) {
  const fills = arrangementOf(f).kind === 'map' && Boolean(shapes?.length), rails = railsOpen(f).filter((z) => !(fills && z === 'spot'));
  return { parts: cloudParts(box, rails, k), rails };
}

/**
 * Everything of an arrangement in a box (the cloud without its rails).
 * → { kind: 'tiles' } · { kind: 'bundles', groups, spots } · { kind: 'grid', grid, at } · { kind: 'map', map } –
 * each with across / upright. A map without shapes yet (h3 still loading, no take has a spot) = bundles by the first respect.
 */
export function arrange(entries, f, box, { k = 1, shapes = null, near = null } = {}) {
  const a = arrangementOf(f);
  if (a.kind === 'tiles') return a;
  if (a.kind === 'map' && shapes?.length) return { ...a, map: areasOnMap(entries, f, a.spot, a.other, shapes, box, { k }) };
  if (a.kind === 'grid') {
    const rowLabel = ROW_LABEL[stepOf(a.rows)] ?? 30, fits = gridFits(box, k, rowLabel), grid = gridOf(entries, f, a.rows, a.cols, { maxRows: fits.rows, maxCols: fits.cols });
    return { ...a, grid, at: gridSpots(grid, box, { k, rowLabel }) };
  }
  const groups = bundlesOf(entries, f, { near }) ?? [];
  return { ...a, kind: 'bundles', by: f.group.by, groups, spots: bubbleSpots(groups.map((g) => g.entries.length), box, { k }) };
}
