// dune-map.js — Similar's dunes as a map (22.11., user: "Ort oben … wie bei Ort die Karte").
//
// Purpose:   the cells where the takes in the lagoon were (o_, H3 resolution 5, ≈ 250 km²) drawn as hexagons where they
//            lie, fitted into the lagoon; how fine follows the zoom on the lagoon's top edge (similar-zoom.js): bundled
//            = region (resolution 3), one step finer = surroundings (4), finest = the cell (5). A hexagon tapped =
//            that dune chosen (data-role value:dune:<cell>), takes in a finer cell inside it count. Under them the base
//            map (26.11., basemap.js: land, lakes, borders, rivers, towns from tiles inside the app – nothing leaves the
//            phone); mapView gives the projection both share.
// In / out:  areasOf(dunes, level) → [{ id, n }] · fitMap(shapes, box) → [{ id, n, d, x, y }] (svg paths) ·
//            swarmMarks(wheres) · pointMarks(entries) → groups with their swarms and sharing points, each where it lands ·
//            mapView(shapes, box) → { hexes, at, view, scale } · aroundOf(shapes) → the stretch to load the base map for
// Depends:   similar-range.js (parentCell); the outlines come from where.js outlineOf (h3-js, loaded once)
// Test:      tests/ui.test.mjs
//            05.12. (user: „die Sechsecke lagen … entfernt voneinander und ließen sich nicht smooth drüber wischen“):
//            areas that lie side by side belong together: drawn larger round their common middle and moved only
//            as one – they stay a honeycomb, edge on edge; an area marked by a finger and holding no take (exact) is
//            drawn as it lies, never larger, never moved; resSeen says which step a finger marks at: the finest whose
//            cell the eye sees at least 17 px large.
// Limits:    ≤ 60 areas drawn; equirectangular with cos(latitude) – fine for the few hundred km a person moves;
//            an area is drawn at least 17 px from its middle to a corner (a finger finds it), then no longer to scale.

import { parentCell } from './similar-range.js';

export const MAP_RES = [3, 4, 5];
/** H3's mean edge per resolution 0 … 5 in km: about what a cell measures from its middle to a corner. */
export const EDGE_KM = [1107.71, 418.68, 158.24, 59.81, 22.61, 8.54];
/**
 * The step a finger marks at (05.12.): the finest resolution, at most `most`, whose cell is drawn at least `min` px
 * from its middle to a corner at this scale (px per degree of latitude) – what the eye sees as one area; the
 * coarsest (0) when even that is smaller.
 */
export function resSeen(scale, min = 17, most = 5) {
  for (let r = Math.max(0, Math.min(5, most)); r > 0; r--) if ((EDGE_KM[r] / 111.32) * scale >= min) return r;
  return 0;
}
export const NO_DUNE = 'none'; // the id of the shape that only says where the map looks, when no take carries a dune (29.11.)

/** The areas at a level (0 coarse … 2 cell) with how many takes lie in each. */
export function areasOf(dunes, level = 2) {
  const res = MAP_RES[Math.max(0, Math.min(2, level))], n = new Map();
  for (const s of dunes) {
    const id = s ? parentCell(s, res) : null;
    if (id) n.set(id, (n.get(id) ?? 0) + 1);
  }
  return [...n].slice(0, 60).map(([id, count]) => ({ id: `o_${id}`, n: count }));
}

/**
 * The map's areas counted anew for a part of the takes (29.11., user: „Zeitverlauf sichtbar, indem ich durch Zeit
 * scrolle“ · „via Metadatenauswahl die Ansicht eingegrenzt“): the same areas where they lie, each with how many of
 * these takes it holds – 0 = only its outline, so the map stays where it is while the time moves.
 * shapes: [{ id, n, poly }] · entries: [{ dune }] · → shapes with n · cost: one pass, ≤ 3 steps of H3 per take
 */
export function countedIn(shapes, entries) {
  const resOf = (id) => { const hex = String(id).replace(/^o_/, ''); return /^[0-9a-f]{15,16}$/i.test(hex) ? Number((BigInt(`0x${hex}`) >> 52n) & 15n) : -1; };
  const res = [...new Set(shapes.map((s) => resOf(s.id)).filter((r) => r >= 0))], n = new Map();
  for (const e of entries ?? []) {
    if (!e.dune) continue;
    for (const r of res) { const id = parentCell(e.dune, r); if (id) n.set(id, (n.get(id) ?? 0) + 1); }
  }
  return shapes.map((s) => (s.id === NO_DUNE ? s : { ...s, n: n.get(String(s.id).replace(/^o_/, '').toLowerCase()) ?? 0 }));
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
 *   site        taken in on the dune – the touch carries the cell (a touch she gave on the dune counts the same)
 *   direct      taken in from outside by a Startpoint (a touch without a cell, its giver a Startpoint)
 *   relay       taken in from outside by someone within who is no Startpoint
 *   api         came from another system, without a hello (via-api.js)
 */
export const HOW = ['startpoint', 'site', 'direct', 'relay', 'api'];

/**
 * Groups and their swarms on the map (29.11., user: „auf der Karte someones und sharing points … in groups vorangemeldet
 * oder im swarm vor Ort dabei gewesen“ · „mit wem, die an den verschiedenen Orten dann dem sharing point dazukommen“),
 * from what a group holds already: its join rule names where and when it takes in, every touch carries the time and –
 * given on the dune – the cell of the device that took someone in; a sharing point from another system brings its
 * arrivals (via-api.js asWheres).
 * wheres: [{ label, id, starts: [device ids of its Startpoints], api, in, rule: { where, window } | null, touches: [{ at,
 * where, giver, taken }], arrivals: [{ at, to, where, n, who, source }] }] · span: [from, to] ms, null = every time ·
 * chosen: what is chosen at wer
 * → [{ label, cell, n, who: [{ label, id, how, by }], ways: { how: count }, edges: [{ from, to, how }], extra, api, rule,
 *   on }] – one per sharing point and cell. who: the someones there in that time, each once, by HOW (by = who took her
 *   in); a sharing point of another group taken in is no someone (nestOf). Someone taken in from outside is expected at
 *   the sharing point's own dune while its window meets the span. extra: how many came by another system without a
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

/**
 * Sharing points on the map (05.12., user: „Sharing points und swarm auf der map“; 29.11.: „auf der Karte someones und
 * sharing points“): a sharing point lands where its takes were made. One card per sharing point, at the cell that holds
 * most of its takes in the time chosen (even: where its newest take was made). A group that shows as a swarm keeps that
 * bubble (skip) – one mark per sharing point.
 * entries: [{ sharing: [labels], dune, t }] (what Similar holds) · span: [from, to] ms, null = every time · chosen:
 * what is chosen at wer · skip: labels drawn already · texts: { label: the name to show } (this device: the person)
 * → [{ label, text, cell, n (its takes there), takes (all its takes with a dune in that time), dunes (in how many cells),
 *      point: true, on, who: [], ways: {}, edges: [], extra: 0, api: null, rule: false }] – in the form of swarmMarks,
 *   so the map draws and takes a tap on both alike; the fullest first.
 * Cost: one pass over the takes, one entry per sharing point and cell.
 */
export function pointMarks(entries, { span = null, chosen = [], skip = [], texts = {} } = {}) {
  const by = new Map();
  for (const e of entries ?? []) {
    const hex = parentCell(e.dune, 15); // the cell as it is, in one writing
    if (!hex || (span && !(e.t >= span[0] && e.t <= span[1]))) continue;
    for (const label of e.sharing ?? []) {
      if (!label || skip.includes(label)) continue;
      const cells = by.get(label) ?? by.set(label, new Map()).get(label), c = cells.get(hex) ?? cells.set(hex, { n: 0, newest: 0 }).get(hex);
      c.n += 1; c.newest = Math.max(c.newest, e.t ?? 0);
    }
  }
  const out = [];
  for (const [label, cells] of by) {
    const [hex, most] = [...cells].sort((a, b) => b[1].n - a[1].n || b[1].newest - a[1].newest || (a[0] < b[0] ? -1 : 1))[0];
    out.push({ label, text: texts[label] ?? label, cell: `o_${hex}`, n: most.n, takes: [...cells.values()].reduce((a, c) => a + c.n, 0), dunes: cells.size, point: true, on: chosen.includes(label), who: [], ways: {}, edges: [], extra: 0, api: null, rule: false });
  }
  return out.sort((a, b) => b.takes - a.takes || a.label.localeCompare(b.label, 'de'));
}

/**
 * A group whose rule names no dune stands where its takes were made – with its swarm (05.12.): the card of such a
 * group gets the someones its touches name, as swarmMarks sets them at a group's own dune.
 * points: pointMarks · wheres: as for swarmMarks · → the points, those of groups with who, ways, edges, extra
 */
export function withSwarms(points, wheres, { span = null, chosen = [] } = {}) {
  const groups = new Map((wheres ?? []).map((g) => [g.label, g]));
  return (points ?? []).map((p) => {
    const g = groups.get(p.label);
    if (!g) return p;
    const m = swarmMarks([{ ...g, rule: { where: p.cell, window: null } }], { span, chosen }).find((x) => x.cell === p.cell);
    return m ? { ...p, who: m.who, ways: m.ways, edges: m.edges, extra: m.extra, api: m.api } : p;
  });
}

/** Does a dune lie in a chosen area (the same cell or a finer one inside it)? */
export function inArea(dune, area) {
  if (!dune || !area) return false;
  if (dune === area) return true;
  const hex = String(area).replace(/^o_/, '');
  const res = /^[0-9a-f]{15,16}$/i.test(hex) ? Number((BigInt(`0x${hex}`) >> 52n) & 15n) : -1;
  return res >= 0 && parentCell(dune, res) === hex.toLowerCase();
}

/**
 * Outlines [{ id, n, poly: [[lat, lon]] }] fitted into box → svg paths and label points. Where they lie is true to the
 * earth; how large is not, when they are far apart (26.11.: Berlin and Köln in one band made each cell 2 px): an
 * area smaller than `min` px (middle to corner) is drawn that large, round its own middle, and areas that then lie
 * over one another move apart until they touch (≤ 12 rounds), staying inside the box. min 0 = true to scale.
 */
export function fitMap(shapes, box, pad = 14, min = 17) {
  return mapView(shapes, box, pad, min).hexes;
}

/** Two areas lie side by side when their middles are at most this far apart, in units of their two radii: neighbours in a honeycomb stand √3 / 2 = 0.87, a quarter more allows for the map's stretch. */
export const BESIDE = (Math.sqrt(3) / 2) * 1.25;
/** The narrowest stretch the map shows (projected degrees, ≈ 25–40 km): closer in, the base map has nothing to say. */
export const MIN_SPAN = 0.35;
/**
 * The world as a globe (06.12., user: „Ja die Welt wird zur Kugel“): zoomed out by the fingers until the whole earth as a
 * ball fits into the map (its diameter ≤ 92 % of the shorter side), the map turns into the globe – at the same scale where I look
 * (1 radian = the radius), so the land does not jump. One finger on the empty globe turns it (look.globe: its middle).
 * What lies on the far side is hidden; land that reaches round the rim is drawn up to it.
 */
export const GLOBE = Object.freeze({ fit: 0.92, tilt: 80 }); // tilt: the middle stays between 80° south and 80° north
const rad = (d) => (d * Math.PI) / 180;
/**
 * The orthographic projection round { lon, lat }, radius R, middle cx, cy → ([lat, lon]) → [x, y, behind]. A point on
 * the far side lies on the rim in its direction (behind = true): so a land that reaches round is cut at the rim.
 */
export function globeAt({ lon, lat }, R, cx, cy) {
  const s0 = Math.sin(rad(lat)), c0 = Math.cos(rad(lat)), l0 = rad(lon);
  return ([la, lo]) => {
    const p = rad(la), l = rad(lo) - l0, cp = Math.cos(p);
    let x = cp * Math.sin(l), y = c0 * Math.sin(p) - s0 * cp * Math.cos(l);
    const behind = s0 * Math.sin(p) + c0 * cp * Math.cos(l) < 0;
    if (behind) { const n = Math.hypot(x, y) || 1; x /= n; y /= n; }
    return [cx + R * x, cy - R * y, behind];
  };
}
/** The globe's middle after a finger moved dx, dy px on a globe of radius R: dragged right = the earth turns east to me. */
export function globeTurn(c, dx, dy, R) {
  const lon = ((((c.lon - (dx / R) * (180 / Math.PI)) + 540) % 360) - 180);
  const lat = Math.max(-GLOBE.tilt, Math.min(GLOBE.tilt, c.lat + (dy / R) * (180 / Math.PI)));
  return { lon, lat };
}

/**
 * The map's view (26.11.): the hexagons as fitMap draws them, and the projection the base map uses with them.
 * → { hexes, at([lat, lon]) → [x, y], view: { lon0, lat0, lon1, lat1 } (what the box shows), scale (px per degree) }
 * room: every middle keeps that many px free round it (the lagoon's own map, 28.11.: a bubble lies on each area).
 */
export function mapView(shapes, box, pad = 14, min = 17, room = 0, look = null, clear = []) { // clear (30.11.): [{ x, y, r }] – dunes no area may cover (the map's arrow under ◎) // look (30.11., user: „Karte mit zwei Fingern ziehen“): { zoom, dx, dy } – the fitted view enlarged round the box's middle and moved by px // room (28.11.): px kept free round every middle (a bubble lies there), without drawing the area larger
  // 13.12. (user: „wenn ich auf der Karte eine Auswahl habe und dann bewege dann bewegt sich die Karte unter den kacheln“):
  // an area that is only chosen (exact: marked by a finger or pushed there, no take in it) is drawn, but the view is fitted
  // to the others – the map stays where it is while the choice moves over it
  const fitted = shapes.filter((s) => !s.exact), pts = (fitted.length ? fitted : shapes).flatMap((s) => s.poly);
  if (!pts.length) return { hexes: [], at: null, view: null, scale: 0 };
  const lat0 = pts.reduce((a, p) => a + p[0], 0) / pts.length, kx = Math.cos((lat0 * Math.PI) / 180);
  const xs = pts.map((p) => p[1] * kx), ys = pts.map((p) => -p[0]);
  const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
  const w = Math.max(x1 - x0, 1e-6), h = Math.max(y1 - y0, 1e-6), single = (fitted.length || shapes.length) === 1;
  const rim = Math.max(pad, min, room); // an enlarged area at the rim still lies inside
  let scale = Math.min((box.w - 2 * rim) / w, (box.h - 2 * rim) / h, (Math.min(box.w, box.h) - 2 * rim) / MIN_SPAN) * (single ? 0.45 : 1);
  let ox = box.x + box.w / 2 - ((x0 + x1) / 2) * scale, oy = box.y + box.h / 2 - ((y0 + y1) / 2) * scale;
  const shifted = Boolean(look && (look.zoom !== 1 || look.dx || look.dy));
  if (shifted) { const cx = box.x + box.w / 2, cy = box.y + box.h / 2, z = look.zoom ?? 1; ox = cx + z * (ox - cx) + (look.dx ?? 0); oy = cy + z * (oy - cy) + (look.dy ?? 0); scale *= z; }
  let at = ([lat, lon]) => [ox + lon * kx * scale, oy - lat * scale];
  let view = { lon0: (box.x - ox) / (kx * scale), lon1: (box.x + box.w - ox) / (kx * scale), lat1: (oy - box.y) / scale, lat0: (oy - box.y - box.h) / scale };
  const R = (scale * 180) / Math.PI;
  let globe = null;
  if ((look?.zoom ?? 1) < 1 && 2 * R <= GLOBE.fit * Math.min(box.w, box.h)) { // zoomed out by me until the whole earth fits as a ball: the globe, round where I looked (fitted by itself the map stays flat: every take in sight)
    const mid = look?.globe ?? { lon: ((((view.lon0 + view.lon1) / 2) + 540) % 360) - 180, lat: Math.max(-GLOBE.tilt, Math.min(GLOBE.tilt, (view.lat0 + view.lat1) / 2)) };
    globe = { ...mid, R, cx: box.x + box.w / 2, cy: box.y + box.h / 2 };
    at = globeAt(mid, R, globe.cx, globe.cy);
    view = { lon0: -180, lon1: 180, lat0: -90, lat1: 90 }; // the base map: the whole world
  }
  // each area where it lies: p its corners, c its middle, r from the middle to its farthest corner
  const drawn = shapes.map((s) => {
    const p = s.poly.map(at);
    const c = p.reduce((a, q) => [a[0] + q[0] / p.length, a[1] + q[1] / p.length], [0, 0]);
    return { s, p, c: [...c], r: Math.max(...p.map((q) => Math.hypot(q[0] - c[0], q[1] - c[1]))), behind: p.every((q) => q[2]) };
  });
  // areas side by side belong together (05.12.): one body per group of neighbours – drawn larger round its common
  // middle when one of them is smaller than min, and moved only as a whole. So they stay a honeycomb: edge on edge,
  // nothing between them, nothing over one another. With room asked (a bubble round every middle) each stays alone.
  const body = drawn.map((_, i) => i), top = (i) => { while (body[i] !== i) i = body[i] = body[body[i]]; return i; };
  if (!room) for (let i = 0; i < drawn.length; i++) for (let j = i + 1; j < drawn.length; j++) {
    const a = drawn[i], b = drawn[j];
    if (!a.s.exact && !b.s.exact && Math.hypot(a.c[0] - b.c[0], a.c[1] - b.c[1]) <= (a.r + b.r) * BESIDE) body[top(i)] = top(j);
  }
  const bodies = new Map();
  for (const [i, a] of drawn.entries()) { if (a.s.exact) continue; const t = top(i); (bodies.get(t) ?? bodies.set(t, []).get(t)).push(a); }
  const lumps = [...bodies.values()].map((of) => {
    const c = [of.reduce((n, a) => n + a.c[0], 0) / of.length, of.reduce((n, a) => n + a.c[1], 0) / of.length];
    const f = min > 0 ? Math.max(1, min / Math.max(Math.min(...of.map((a) => a.r)), 1e-6)) : 1; // every one of them at least min
    for (const a of of) {
      a.p = a.p.map((q) => [c[0] + (q[0] - c[0]) * f, c[1] + (q[1] - c[1]) * f]); a.c = [c[0] + (a.c[0] - c[0]) * f, c[1] + (a.c[1] - c[1]) * f];
      a.r *= f; a.q = Math.max(a.r, room); // q: what it keeps free round its middle
    }
    return { of, dx: 0, dy: 0, x0: Math.min(...of.map((a) => a.c[0] - a.q)), x1: Math.max(...of.map((a) => a.c[0] + a.q)), y0: Math.min(...of.map((a) => a.c[1] - a.q)), y1: Math.max(...of.map((a) => a.c[1] + a.q)) };
  });
  for (let round = 0; (min > 0 || room > 0 || clear.length) && round < 12; round++) { // bodies apart until they only touch
    let moved = false;
    for (let i = 0; i < lumps.length; i++) for (let j = i + 1; j < lumps.length; j++) {
      const A = lumps[i], B = lumps[j];
      if (A.x1 + A.dx < B.x0 + B.dx || B.x1 + B.dx < A.x0 + A.dx || A.y1 + A.dy < B.y0 + B.dy || B.y1 + B.dy < A.y0 + A.dy) continue;
      let over = 0, ux = 1, uy = 0; // the two of them that lie over one another most say how far and which way
      for (const a of A.of) for (const b of B.of) {
        const vx = b.c[0] + B.dx - a.c[0] - A.dx, vy = b.c[1] + B.dy - a.c[1] - A.dy, d = Math.hypot(vx, vy), o = (a.q + b.q) * 0.9 - d;
        if (o > over) { over = o; ux = d > 1e-6 ? vx / d : 1; uy = d > 1e-6 ? vy / d : 0; }
      }
      if (over <= 0) continue;
      A.dx -= (ux * over) / 2; A.dy -= (uy * over) / 2; B.dx += (ux * over) / 2; B.dy += (uy * over) / 2;
      moved = true;
    }
    for (const A of lumps) for (const a of A.of) for (const o of clear) { // off what must stay free
      const ax = a.c[0] + A.dx, ay = a.c[1] + A.dy, d = Math.hypot(ax - o.x, ay - o.y), need = a.q * 0.9 + o.r;
      if (d >= need) continue;
      const ux = d > 1e-6 ? (ax - o.x) / d : 0, uy = d > 1e-6 ? (ay - o.y) / d : 1;
      A.dx += ux * (need - d); A.dy += uy * (need - d); moved = true;
    }
    if (!shifted) for (const A of lumps) { // inside the box (moved by the fingers: where they lie, also outside); a body wider than the box: its middle in the box's
      A.dx = A.x1 - A.x0 > box.w ? box.x + box.w / 2 - (A.x0 + A.x1) / 2 : Math.max(box.x - A.x0, Math.min(box.x + box.w - A.x1, A.dx));
      A.dy = A.y1 - A.y0 > box.h ? box.y + box.h / 2 - (A.y0 + A.y1) / 2 : Math.max(box.y - A.y0, Math.min(box.y + box.h - A.y1, A.dy));
    }
    if (!moved) break;
  }
  for (const l of lumps) for (const a of l.of) { a.dx = l.dx; a.dy = l.dy; }
  const order = [...drawn.filter((a) => a.s.exact), ...drawn.filter((a) => !a.s.exact)]; // what a finger marked lies under the areas that hold takes: those stay to be tapped
  const hexes = order.filter((a) => !a.behind).map(({ s, p, c, dx = 0, dy = 0 }) => ({ id: s.id, n: s.n, d: `M${p.map((q) => `${(q[0] + dx).toFixed(1)} ${(q[1] + dy).toFixed(1)}`).join('L')}Z`, x: c[0] + dx, y: c[1] + dy })); // on the globe: the far side hidden
  return { hexes, at, view, scale, globe };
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
