// dune-map.js — Similar's spots as a map (22.11., user: "Ort oben … wie bei Ort die Karte").
//
// Purpose:   the cells where the takes in the cloud were (o_, H3 resolution 5, ≈ 250 km²) drawn as hexagons where they
//            lie, fitted into the cloud; how fine follows the zoom on the cloud's top edge (similar-zoom.js): bundled
//            = region (resolution 3), one step finer = surroundings (4), finest = the cell (5). A hexagon tapped =
//            that spot chosen (data-role value:spot:<cell>), takes in a finer cell inside it count. Under them the base
//            map (26.11., basemap.js: land, lakes, borders, rivers, towns from tiles inside the app – nothing leaves the
//            phone); mapView gives the projection both share.
// In / out:  areasOf(spots, level) → [{ id, n }] · fitMap(shapes, box) → [{ id, n, d, x, y }] (svg paths) ·
//            mapView(shapes, box) → { hexes, at, view, scale } · aroundOf(shapes) → the stretch to load the base map for
// Depends:   similar-range.js (parentCell); the outlines come from where.js outlineOf (h3-js, loaded once)
// Test:      tests/ui.test.mjs
// Limits:    ≤ 60 areas drawn; equirectangular with cos(latitude) – fine for the few hundred km a person moves;
//            an area is drawn at least 17 px from its middle to a corner (a finger finds it), then no longer to scale.

import { parentCell } from './similar-range.js';

export const MAP_RES = [3, 4, 5];
export const NO_SPOT = 'none'; // the id of the shape that only says where the map looks, when no take carries a spot (29.11.)

/** The areas at a level (0 coarse … 2 cell) with how many takes lie in each. */
export function areasOf(spots, level = 2) {
  const res = MAP_RES[Math.max(0, Math.min(2, level))], n = new Map();
  for (const s of spots) {
    const id = s ? parentCell(s, res) : null;
    if (id) n.set(id, (n.get(id) ?? 0) + 1);
  }
  return [...n].slice(0, 60).map(([id, count]) => ({ id: `o_${id}`, n: count }));
}

/**
 * The map's areas counted anew for a part of the takes (29.11., user: „Zeitverlauf sichtbar, indem ich durch Zeit
 * scrolle“ · „via Metadatenauswahl die Ansicht eingegrenzt“): the same areas where they lie, each with how many of
 * these takes it holds – 0 = only its outline, so the map stays where it is while the time moves.
 * shapes: [{ id, n, poly }] · entries: [{ spot }] · → shapes with n · cost: one pass, ≤ 3 steps of H3 per take
 */
export function countedIn(shapes, entries) {
  const resOf = (id) => { const hex = String(id).replace(/^o_/, ''); return /^[0-9a-f]{15,16}$/i.test(hex) ? Number((BigInt(`0x${hex}`) >> 52n) & 15n) : -1; };
  const res = [...new Set(shapes.map((s) => resOf(s.id)).filter((r) => r >= 0))], n = new Map();
  for (const e of entries ?? []) {
    if (!e.spot) continue;
    for (const r of res) { const id = parentCell(e.spot, r); if (id) n.set(id, (n.get(id) ?? 0) + 1); }
  }
  return shapes.map((s) => (s.id === NO_SPOT ? s : { ...s, n: n.get(String(s.id).replace(/^o_/, '').toLowerCase()) ?? 0 }));
}

/**
 * Which groups a group holds (29.11., user: „in den groups sind ja dann mehrere sharing points, die an spezifischen
 * Orten liegen“; Beyond · wer: group in group): a group that took the device of another group's sharing point in
 * holds that group – and what that one holds, however deep; a ring ends where it began. A sharing point that came
 * from another system names its project (`in`, via-api.js): the project holds it, also when the project is no group here.
 * wheres: [{ label, id (the group's own device), in, touches: [{ taken: { device } }] }] · → Map label → [labels inside]
 */
export function nestOf(wheres) {
  const list = wheres ?? [], byDevice = new Map(list.filter((g) => g.id).map((g) => [g.id, g.label])), direct = new Map();
  const add = (outer, inner) => { if (!outer || !inner || outer === inner) return; if (!direct.has(outer)) direct.set(outer, new Set()); direct.get(outer).add(inner); };
  for (const g of list) {
    if (!direct.has(g.label)) direct.set(g.label, new Set());
    for (const t of g.touches ?? []) add(g.label, byDevice.get(t.taken?.device));
    if (g.in) add(g.in, g.label);
  }
  const out = new Map();
  for (const label of direct.keys()) {
    const seen = new Set([label]), todo = [...direct.get(label)];
    while (todo.length) { const x = todo.shift(); if (seen.has(x)) continue; seen.add(x); todo.push(...(direct.get(x) ?? [])); }
    seen.delete(label);
    out.set(label, [...seen]);
  }
  return out;
}

/**
 * How someone came in (29.11., user: „swarm direkt über Startpoint, via API zugeordnet, oder vor Ort connection“ · „wie
 * jemand dazu kam, differenziert aufzeigen“), the first that holds:
 *   startpoint  she is a Startpoint of that sharing point (a signer of its description)
 *   site        taken in on the spot – the touch carries the cell (a touch she gave on the spot counts the same)
 *   direct      taken in from outside by a Startpoint (a touch without a cell, its giver a Startpoint)
 *   relay       taken in from outside by someone within who is no Startpoint
 *   api         came from another system, without a hello (via-api.js)
 */
export const HOW = ['startpoint', 'site', 'direct', 'relay', 'api'];

/**
 * Groups and their swarms on the map (29.11., user: „auf der Karte someones und sharing points … in groups vorangemeldet
 * oder im swarm vor Ort dabei gewesen“ · „mit wem, die an den verschiedenen Orten dann dem sharing point dazukommen“),
 * from what a group holds already: its join rule names where and when it takes in, every touch carries the time and –
 * given on the spot – the cell of the device that took someone in; a sharing point from another system brings its
 * arrivals (via-api.js asWheres).
 * wheres: [{ label, id, starts: [device ids of its Startpoints], api, in, rule: { where, window } | null, touches: [{ at,
 * where, giver, taken }], arrivals: [{ at, to, where, n, who, source }] }] · span: [from, to] ms, null = every time ·
 * chosen: what is chosen at wer
 * → [{ label, cell, n, who: [{ label, id, how, by }], ways: { how: count }, edges: [{ from, to, how }], extra, api, rule,
 *   on }] – one per sharing point and cell. who: the someones there in that time, each once, by HOW (by = who took her
 *   in); a sharing point of another group taken in is no someone (nestOf). Someone taken in from outside is expected at
 *   the sharing point's own spot while its window meets the span. extra: how many came by another system without a
 *   name (e.g. admissions). n = who + extra. edges: who took whom in, between the keys (id or name) of who. The fullest
 *   first, ≤ max.
 */
export function swarmMarks(wheres, { span = null, chosen = [], max = Infinity } = {}) { // every one (30.11., user: „keine Limitierungen“)
  const list = wheres ?? [], points = new Set(list.map((g) => g.id).filter(Boolean)), inside = nestOf(list), out = [];
  const meets = (a, b) => !span || (a <= span[1] && (b ?? a) >= span[0]);
  for (const g of list) {
    const at = new Map(), starts = new Set(g.starts ?? []);
    const cellOf = (cell) => { if (!at.has(cell)) at.set(cell, { who: new Map(), edges: [], extra: 0, api: null }); return at.get(cell); };
    const put = (cell, p, how, by = null) => {
      if (!p?.label || points.has(p.device)) return null;
      if (starts.has(p.device)) how = 'startpoint';
      const c = cellOf(cell), k = p.id ?? p.label, was = c.who.get(k);
      if (!was || HOW.indexOf(how) < HOW.indexOf(was.how)) c.who.set(k, { label: p.label, id: p.id ?? null, how, by: how === 'startpoint' ? null : by ?? was?.by ?? null });
      return k;
    };
    const w = g.rule?.window, home = g.rule?.where ?? null, open = Boolean(home) && (!span || !w || (w[0] <= span[1] && w[1] >= span[0]));
    for (const t of g.touches ?? []) {
      const cell = t.where ?? (open && (!span || t.at <= span[1]) ? home : null);
      if (!cell || (t.where && !meets(t.at))) continue;
      const how = t.where ? 'site' : starts.has(t.giver?.device) ? 'direct' : 'relay';
      const a = put(cell, t.giver, t.where ? 'site' : 'relay'), b = put(cell, t.taken, how, t.giver?.label ?? null);
      if (a && b) cellOf(cell).edges.push({ from: a, to: b, how });
    }
    for (const r of g.arrivals ?? []) {
      if (!r.where || !meets(r.at, r.to)) continue;
      const c = cellOf(r.where);
      c.api = r.source ?? c.api ?? 'API';
      for (const name of r.who ?? []) put(r.where, { label: name, id: null }, 'api', r.source ?? null);
      if (!(r.who ?? []).length) c.extra += r.n ?? 0;
    }
    if (open) cellOf(home);
    const on = chosen.includes(g.label) || [...inside].some(([outer, inner]) => inner.includes(g.label) && chosen.includes(outer));
    for (const [cell, c] of at) {
      const who = [...c.who.values()].sort((a, b) => HOW.indexOf(a.how) - HOW.indexOf(b.how) || a.label.localeCompare(b.label, 'de'));
      const ways = {}; for (const p of who) ways[p.how] = (ways[p.how] ?? 0) + 1;
      out.push({ label: g.label, cell, n: who.length + c.extra, who, ways, edges: c.edges, extra: c.extra, api: c.api, rule: home === cell, on });
    }
  }
  return out.sort((a, b) => b.n - a.n || a.label.localeCompare(b.label, 'de')).slice(0, max);
}

/** Does a spot lie in a chosen area (the same cell or a finer one inside it)? */
export function inArea(spot, area) {
  if (!spot || !area) return false;
  if (spot === area) return true;
  const hex = String(area).replace(/^o_/, '');
  const res = /^[0-9a-f]{15,16}$/i.test(hex) ? Number((BigInt(`0x${hex}`) >> 52n) & 15n) : -1;
  return res >= 0 && parentCell(spot, res) === hex.toLowerCase();
}

/**
 * Outlines [{ id, n, poly: [[lat, lon]] }] fitted into box → svg paths and label spots. Where they lie is true to the
 * earth; how large is not, when they are far apart (26.11.: Berlin and Köln in one band made each cell 2 px): an
 * area smaller than `min` px (middle to corner) is drawn that large, round its own middle, and areas that then lie
 * over one another move apart until they touch (≤ 12 rounds), staying inside the box. min 0 = true to scale.
 */
export function fitMap(shapes, box, pad = 14, min = 17) {
  return mapView(shapes, box, pad, min).hexes;
}

/** The narrowest stretch the map shows (projected degrees, ≈ 25–40 km): closer in, the base map has nothing to say. */
export const MIN_SPAN = 0.35;

/**
 * The map's view (26.11.): the hexagons as fitMap draws them, and the projection the base map uses with them.
 * → { hexes, at([lat, lon]) → [x, y], view: { lon0, lat0, lon1, lat1 } (what the box shows), scale (px per degree) }
 * room: every middle keeps that many px free round it (the cloud's own map, 28.11.: a bubble lies on each area).
 */
export function mapView(shapes, box, pad = 14, min = 17, room = 0, look = null, clear = []) { // clear (30.11.): [{ x, y, r }] – spots no area may cover (the map's arrow under ◎) // look (30.11., user: „Karte mit zwei Fingern ziehen“): { zoom, dx, dy } – the fitted view enlarged round the box's middle and moved by px // room (28.11.): px kept free round every middle (a bubble lies there), without drawing the area larger
  const pts = shapes.flatMap((s) => s.poly);
  if (!pts.length) return { hexes: [], at: null, view: null, scale: 0 };
  const lat0 = pts.reduce((a, p) => a + p[0], 0) / pts.length, kx = Math.cos((lat0 * Math.PI) / 180);
  const xs = pts.map((p) => p[1] * kx), ys = pts.map((p) => -p[0]);
  const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
  const w = Math.max(x1 - x0, 1e-6), h = Math.max(y1 - y0, 1e-6), single = shapes.length === 1;
  const rim = Math.max(pad, min, room); // an enlarged area at the rim still lies inside
  let scale = Math.min((box.w - 2 * rim) / w, (box.h - 2 * rim) / h, (Math.min(box.w, box.h) - 2 * rim) / MIN_SPAN) * (single ? 0.45 : 1);
  let ox = box.x + box.w / 2 - ((x0 + x1) / 2) * scale, oy = box.y + box.h / 2 - ((y0 + y1) / 2) * scale;
  const shifted = Boolean(look && (look.zoom !== 1 || look.dx || look.dy));
  if (shifted) { const cx = box.x + box.w / 2, cy = box.y + box.h / 2, z = look.zoom ?? 1; ox = cx + z * (ox - cx) + (look.dx ?? 0); oy = cy + z * (oy - cy) + (look.dy ?? 0); scale *= z; }
  const at = ([lat, lon]) => [ox + lon * kx * scale, oy - lat * scale];
  const view = { lon0: (box.x - ox) / (kx * scale), lon1: (box.x + box.w - ox) / (kx * scale), lat1: (oy - box.y) / scale, lat0: (oy - box.y - box.h) / scale };
  const drawn = shapes.map((s) => {
    let p = s.poly.map(at);
    const c = p.reduce((a, q) => [a[0] + q[0] / p.length, a[1] + q[1] / p.length], [0, 0]);
    let r = Math.max(...p.map((q) => Math.hypot(q[0] - c[0], q[1] - c[1])));
    if (min > 0 && r < min) { const f = min / Math.max(r, 1e-6); p = p.map((q) => [c[0] + (q[0] - c[0]) * f, c[1] + (q[1] - c[1]) * f]); r = min; }
    return { s, p, c: [...c], r: Math.max(r, room), dx: 0, dy: 0 };
  });
  for (let round = 0; (min > 0 || room > 0 || clear.length) && round < 12; round++) { // apart until they only touch
    let moved = false;
    for (let i = 0; i < drawn.length; i++) for (let j = i + 1; j < drawn.length; j++) {
      const a = drawn[i], b = drawn[j], ax = a.c[0] + a.dx, ay = a.c[1] + a.dy, bx = b.c[0] + b.dx, by = b.c[1] + b.dy;
      const d = Math.hypot(bx - ax, by - ay), need = (a.r + b.r) * 0.9;
      if (d >= need) continue;
      const ux = d > 1e-6 ? (bx - ax) / d : 1, uy = d > 1e-6 ? (by - ay) / d : 0, push = (need - d) / 2;
      a.dx -= ux * push; a.dy -= uy * push; b.dx += ux * push; b.dy += uy * push;
      moved = true;
    }
    for (const a of drawn) for (const o of clear) { // off what must stay free
      const ax = a.c[0] + a.dx, ay = a.c[1] + a.dy, d = Math.hypot(ax - o.x, ay - o.y), need = a.r * 0.9 + o.r;
      if (d >= need) continue;
      const ux = d > 1e-6 ? (ax - o.x) / d : 0, uy = d > 1e-6 ? (ay - o.y) / d : 1;
      a.dx += ux * (need - d); a.dy += uy * (need - d); moved = true;
    }
    if (!shifted) for (const a of drawn) { // inside the box (moved by the fingers: where they lie, also outside)
      a.dx = Math.max(box.x + a.r - a.c[0], Math.min(box.x + box.w - a.r - a.c[0], a.dx));
      a.dy = Math.max(box.y + a.r - a.c[1], Math.min(box.y + box.h - a.r - a.c[1], a.dy));
    }
    if (!moved) break;
  }
  const hexes = drawn.map(({ s, p, c, dx, dy }) => ({ id: s.id, n: s.n, d: `M${p.map((q) => `${(q[0] + dx).toFixed(1)} ${(q[1] + dy).toFixed(1)}`).join('L')}Z`, x: c[0] + dx, y: c[1] + dy }));
  return { hexes, at, view, scale };
}

/**
 * The stretch of the earth round some areas the base map must cover. A screen that is taller or wider than they are
 * shows more around them: so as much again as they span on each side, at least 1.5° (a phone upright, full screen,
 * shows ≈ 2.3 × the width in height).
 */
export function aroundOf(shapes) {
  const pts = shapes.flatMap((s) => s.poly);
  if (!pts.length) return null;
  const lon0 = Math.min(...pts.map((p) => p[1])), lon1 = Math.max(...pts.map((p) => p[1])), lat0 = Math.min(...pts.map((p) => p[0])), lat1 = Math.max(...pts.map((p) => p[0]));
  const m = Math.max(1.5, 1.2 * Math.max(lon1 - lon0, lat1 - lat0));
  return { lon0: lon0 - m, lon1: lon1 + m, lat0: lat0 - m, lat1: lat1 + m };
}
