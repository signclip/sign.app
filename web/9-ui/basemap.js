// basemap.js — the land under Similar's dunes (26.11., user: "Ort … Karte im Hintergrund").
//
// Purpose:   reads the tiles in app [Code Mobile - Sync to Repo Sign.App]/basemap/ (made once from Natural Earth 1:10m, public domain – basemap/make.mjs),
//            only those the map needs, each once per session, and draws them in the projection of the hexagons
//            (dune-map.js mapView): land pale, lakes and rivers blue, borders dashed, towns as a dot with their name.
//            How much it shows follows how near the map is (px per degree): far = big rivers and big towns, near =
//            small ones too; town names never lie over one another. Nothing is asked of any server: the tiles lie
//            in the app. Where no tile lies (outside the area made so far), the world's outline (view/earth.js, 1°) –
//            also around the tiles (06.12., user: „ab irgendeinem Punkt nicht mehr vollständig geladen … drumherum
//            erst in der Weltstufe“): the world lies under everything, the tiles' squares cut out of it.
//            Town names in the app's language (de, else en); none lies on a hexagon (avoid).
// In / out:  tilesFor(view) → keys · baseOf(view, { get }) → Promise(base) · baseSvg(base, at, { scale, box }) → SVG text
//            townsOf() → Promise(every town of the tiles, from basemap/towns.json) · townNamed(towns, word) → town or null (29.11.: a dune by its name) ·
//            townNear(lat, lon) → Promise({ name, lat, lon, km } | null) (17.12.: a dune named by the town nearest its middle)
// Depends:   view/earth.js (RINGS, the world at 1°)
// Test:      tests/ui.test.mjs (tiles of a view, merging, what shows at which nearness, names apart)
// Limits:    5° tiles of 0.1–25 KB (the whole world since 06.12.: 1,435 tiles, 5.4 MB; before: 12 tiles = Germany and neighbours, 168 KB); a sketch true to ≈ 0.5 km · towns ≤ one per
//            9,000 px² of map (phone band ≈ 5, full screen ≈ 30) · rivers: rank ≤ 6 far … ≤ 11 near.

import { RINGS } from './view/earth.js';

export const TILE = 5;
const tiles = new Map(); // key → Promise(tile | null)
const fetchTile = (key) => fetch(new URL(`../basemap/${key}.json`, import.meta.url)).then((r) => (r.ok ? r.json() : null), () => null).catch(() => null);

/** The tiles a view touches: keys "<lat>_<lon>" of their south-west corners (≤ 36, a view of 30° at most). */
export function tilesFor(v) {
  if (!v) return [];
  const out = [], lo = (x) => Math.floor(x / TILE) * TILE;
  if (((lo(v.lat1) - lo(v.lat0)) / TILE + 1) * ((lo(v.lon1) - lo(v.lon0)) / TILE + 1) > 36) return []; // farther out than 36 tiles (≈ 30°): the world at 1° whole, rather than a band of tiles cut off (06.12.)
  for (let lat = lo(v.lat0); lat <= lo(v.lat1); lat += TILE) for (let lon = lo(v.lon0); lon <= lo(v.lon1); lon += TILE) out.push(`${lat}_${lon}`);
  return out;
}

/** One tile's numbers → degrees: [x, y, x, y …] in thousandths from its corner → [[lon, lat]]. */
const ptsOf = (flat, [lon, lat], q, from = 0) => { const out = []; for (let i = from; i + 1 < flat.length; i += 2) out.push([lon + flat[i] / q, lat + flat[i + 1] / q]); return out; };

/** The tiles merged, in degrees. A lake that lies in two tiles is kept once. → { land, lake, border, river, town, covered } */
export function merge(list) {
  const base = { land: [], lake: [], border: [], river: [], town: [], covered: false, boxes: [], world: null }, lakes = new Set();
  for (const t of list) {
    if (!t?.box) continue;
    base.covered = true;
    const c = t.box, q = t.q ?? 1000;
    base.boxes.push(c); // its square [lon, lat] … + TILE: the world is cut out there
    for (const r of t.land ?? []) base.land.push(ptsOf(r, c, q));
    for (const l of t.lake ?? []) { const ring = ptsOf(l, c, q, 1), k = ring[0]?.map((x) => x.toFixed(3)).join(); if (!lakes.has(k)) { lakes.add(k); base.lake.push({ rank: l[0], ring }); } }
    for (const b of t.border ?? []) base.border.push(ptsOf(b, c, q));
    for (const r of t.river ?? []) base.river.push({ rank: r[0], line: ptsOf(r, c, q, 1) });
    for (const [x, y, rank, name] of t.city ?? []) base.town.push({ lon: c[0] + x / q, lat: c[1] + y / q, rank, name: typeof name === 'string' ? { de: name } : name });
  }
  const world = RINGS.map((r) => r.map(([lon, lat]) => [lon, lat]));
  if (!base.covered) base.land = world; // outside the tiles: the world at 1°
  else base.world = world; // around the tiles: the world too, outside their squares (baseSvg)
  base.town.sort((a, b) => a.rank - b.rank);
  return base;
}

let listed = null; // Promise(Set of keys): basemap/tiles.json, read once – no tile is asked for that is not there
const fetchList = () => fetch(new URL('../basemap/tiles.json', import.meta.url)).then((r) => (r.ok ? r.json() : null), () => null).then((j) => new Set(j?.tiles ?? []), () => new Set());

/**
 * Where a map with no take and no position looks (18.12., user: „Karte lädt in Safari nicht“): in a Safari with no
 * take yet and the position not given, the map looked at the middle of the tiles – since they cover the world (06.12.)
 * that is 0° 0°, open sea: an empty blue. Now the device's own time zone tells it: the longitude by its offset (15° an
 * hour), the latitude by its region (Europe 50°, America 40°, Asia 30°, Africa 5°, Australia −28°, else 45°); a few
 * zones by their town. Nothing is asked of anyone. → [lat, lon]
 */
export function middleGuess({ zone = globalThis.Intl?.DateTimeFormat?.().resolvedOptions?.().timeZone ?? '', offset = new Date().getTimezoneOffset() } = {}) {
  const town = { 'Europe/Berlin': [51.2, 10.4], 'Europe/Vienna': [47.6, 14.1], 'Europe/Zurich': [46.8, 8.2], 'Europe/London': [52.5, -1.5], 'Europe/Paris': [46.6, 2.4], 'America/New_York': [40.7, -74], 'America/Los_Angeles': [34.1, -118.2] }[zone];
  if (town) return town;
  const region = String(zone).split('/')[0], lat = { Europe: 50, America: 40, Asia: 30, Africa: 5, Australia: -28 }[region] ?? 45;
  return [lat, Math.max(-180, Math.min(180, -offset / 4)) + 0]; // + 0: no −0
}

/** The middle of what the base map covers (its listed tiles), for a map with no take on it. → [lat, lon] or null */
export async function middleOf({ list = null } = {}) {
  const have = [...(await (list ? list() : (listed ??= fetchList())))].map((k) => k.split('_').map(Number)).filter((t) => t.length === 2 && t.every(Number.isFinite));
  if (!have.length) return null;
  const lats = have.map((t) => t[0]), lons = have.map((t) => t[1]);
  return [(Math.min(...lats) + Math.max(...lats) + TILE) / 2, (Math.min(...lons) + Math.max(...lons) + TILE) / 2];
}

let everyTown = null; // Promise([{ lat, lon, rank, name }]): every town, read once
const fold = (x) => String(x ?? '').normalize('NFD').replace(/\p{M}/gu, '').replace(/ß/g, 'ss').toLocaleLowerCase('de').trim();
/** All towns as one wavelet, basemap/towns.json (22.12.): [lat, lon, rank, name] in thousandths of a degree; the name a text, or { de, en } where they differ. */
export const packTowns = (towns) => ({ v: 1, q: 1000, towns: towns.map((t) => [Math.round(t.lat * 1000), Math.round(t.lon * 1000), t.rank, t.name.en && t.name.en !== t.name.de ? t.name : t.name.de]) });
export const unpackTowns = (all) => (all?.towns ?? []).map(([lat, lon, rank, name]) => ({ lat: lat / (all.q ?? 1000), lon: lon / (all.q ?? 1000), rank, name: typeof name === 'string' ? { de: name } : name }));
const fetchTowns = () => fetch(new URL('../basemap/towns.json', import.meta.url)).then((r) => (r.ok ? r.json() : null)).then(unpackTowns);
/**
 * Every town the base map knows (29.11., user: „nach Ortsbezeichnungen suchen“ · „Instagram-Export … meist Ortsnamen“):
 * for finding a dune by its name without asking any server. One wavelet since 22.12. (7,342 towns, 239 KB): it read every
 * tile, and since the tiles cover the world (06.12.) that was 1,435 requests and 5.4 MB four seconds after each start –
 * the wakes and the sharing points waited behind them. list and get given = from those tiles (basemap/make.mjs, tests).
 * → Promise([{ lat, lon, rank, name }]), the biggest first
 */
export function townsOf({ get = fetchTile, list = null, all = fetchTowns } = {}) {
  if (list) return (async () => merge(await Promise.all([...(await list())].map((k) => get(k)))).town)();
  return (everyTown ??= all().catch(() => { everyTown = null; return []; }));
}
/** A written name → the town called so (in any language the map names it in; capitals and accents aside) – the biggest of that name; else null. */
export function townNamed(towns, word) {
  const k = fold(word);
  return k.length < 2 ? null : (towns ?? []).find((t) => Object.values(t.name ?? {}).some((n) => fold(n) === k)) ?? null;
}

/**
 * The town nearest a point (17.12., TODO line: „a dune by its name“): the towns of its tile and of the eight around it,
 * the nearest by distance (≈ 0.5 km true). Only listed tiles are read, each once. → { name, lat, lon, km } or null (none within 150 km)
 */
export async function townNear(lat, lon, { get = fetchTile, list = null } = {}) {
  if (!Number.isFinite(lat) || !Number.isFinite(lon)) return null;
  const have = await (list ? list() : (listed ??= fetchList())), lo = (x) => Math.floor(x / TILE) * TILE, keys = [];
  for (const dy of [-TILE, 0, TILE]) for (const dx of [-TILE, 0, TILE]) { const k = `${lo(lat) + dy}_${lo(lon) + dx}`; if (have.has(k)) keys.push(k); }
  const read = await Promise.all(keys.map((k) => (list ? get(k) : (tiles.has(k) ? tiles.get(k) : tiles.set(k, get(k)).get(k)))));
  let best = null;
  for (const t of merge(read.filter(Boolean)).town) {
    const km = Math.hypot((t.lon - lon) * Math.cos((lat * Math.PI) / 180) * 111.32, (t.lat - lat) * 110.57);
    if (km <= 150 && (!best || km < best.km)) best = { name: t.name, lat: t.lat, lon: t.lon, km };
  }
  return best;
}

/** The base map for a view: its tiles, read once each. get(key) → Promise(tile | null), list() → Promise(Set) for tests. */
export async function baseOf(view, { get = fetchTile, list = null } = {}) {
  const have = await (list ? list() : (listed ??= fetchList()));
  const keys = tilesFor(view).filter((k) => have.has(k));
  for (const k of keys) if (!tiles.has(k)) tiles.set(k, get(k));
  return merge(await Promise.all(keys.map((k) => tiles.get(k))));
}

/**
 * The tiles of a view read into the cache, nothing drawn (10.12., review: the map read while two fingers move it – drawing
 * then would reset the map under the fingers, morph.js writes its attributes anew). baseOf afterwards finds them at once.
 */
export async function warmTiles(view, { get = fetchTile, list = null } = {}) {
  const have = await (list ? list() : (listed ??= fetchList()));
  const keys = tilesFor(view).filter((k) => have.has(k));
  for (const k of keys) if (!tiles.has(k)) tiles.set(k, get(k));
  return keys.length;
}

/** How near the map is → the highest rank of river and town still drawn (scale = px per degree of latitude). */
export function ranksAt(scale) {
  const step = Math.log2(Math.max(1, scale) / 40);
  return { river: Math.max(5, Math.min(11, Math.round(6 + step))), town: Math.max(3, Math.min(10, Math.round(5 + step))) };
}

const f1 = (n) => n.toFixed(1);
let worldIds = 0; // one clip per drawn map
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

/**
 * The base map as SVG, in the hexagons' projection. at([lat, lon]) → [x, y] · scale: px per degree · box: what is seen
 * ({ x, y, w, h }; things outside are left out or cut by the caller's clip) · k: the screen's scale (font sizes).
 */
export function baseSvg(base, at, { scale, box, k = 1, lang = 'de', avoid = [] } = {}) {
  if (!base || !at) return '';
  const r = ranksAt(scale), P = (pts) => pts.map(([lon, lat]) => at([lat, lon]));
  const seen = (ps) => ps.some(([x, y]) => x >= box.x - 40 && x <= box.x + box.w + 40 && y >= box.y - 40 && y <= box.y + box.h + 40);
  const path = (ps, close) => `M${ps.map(([x, y]) => `${f1(x)} ${f1(y)}`).join('L')}${close ? 'Z' : ''}`;
  const front = (ps) => ps.some((q) => !q[2]); // on the globe (06.12., dune-map.js globeAt): a third value true = on the far side
  const pieces = (ps) => { const out = [], cur = []; for (const q of ps) { if (q[2]) { if (cur.length > 1) out.push([...cur]); cur.length = 0; } else cur.push(q); } if (cur.length > 1) out.push(cur); return out; }; // a line: only its parts on my side
  const out = [];
  if (base.world?.length && base.boxes?.length) { // around the tiles: the world, the tiles' squares cut out (even-odd: the box, then each square)
    const id = `bw${++worldIds}`, frame = `M${f1(box.x - 60)} ${f1(box.y - 60)}H${f1(box.x + box.w + 60)}V${f1(box.y + box.h + 60)}H${f1(box.x - 60)}Z`;
    const holes = base.boxes.map(([lon, lat]) => path(P([[lon, lat], [lon + TILE, lat], [lon + TILE, lat + TILE], [lon, lat + TILE]]), true)).join('');
    const world = base.world.map(P).filter((ps) => ps.length > 2 && front(ps) && seen(ps));
    if (world.length) out.push(`<clipPath id="${id}"><path clip-rule="evenodd" d="${frame}${holes}"/></clipPath><path class="base-land" clip-path="url(#${id})" d="${world.map((ps) => path(ps, true)).join('')}"/>`);
  }
  const land = base.land.map(P).filter((ps) => ps.length > 2 && front(ps));
  out.push(`<path class="base-land" d="${land.map((ps) => path(ps, true)).join('')}"/>`);
  const lakes = base.lake.filter((l) => l.rank <= r.river).map((l) => P(l.ring)).filter((ps) => ps.length > 2 && front(ps) && seen(ps));
  if (lakes.length) out.push(`<path class="base-water" d="${lakes.map((ps) => path(ps, true)).join('')}"/>`);
  const borders = base.border.map(P).flatMap(pieces).filter(seen);
  if (borders.length) out.push(`<path class="base-border" d="${borders.map((ps) => path(ps)).join('')}"/>`);
  for (const [cls, from, to] of [['big', 0, r.river - 3], ['', r.river - 2, r.river]]) { // the bigger rivers a little wider
    const lines = base.river.filter((x) => x.rank >= from && x.rank <= to).map((x) => P(x.line)).flatMap(pieces).filter(seen);
    if (lines.length) out.push(`<path class="base-river ${cls}" d="${lines.map((ps) => path(ps)).join('')}"/>`);
  }
  // towns: by rank, as many as fit, no name over another, none outside the box
  const most = Math.max(3, Math.floor((box.w * box.h) / 9000)), taken = [...avoid], size = 11 * k; // avoid: what lies on top (the hexagons)
  for (const t of base.town) {
    if (taken.length - avoid.length >= most || t.rank > r.town) break;
    const name = t.name[lang] ?? t.name.en ?? t.name.de ?? '';
    const [x, y, behind] = at([t.lat, t.lon]);
    if (behind) continue;
    const w = (name.length * size * 0.56) + 8 * k, b = [x - 3 * k, y - size, x + w, y + 4 * k];
    if (b[0] < box.x || b[2] > box.x + box.w || b[1] < box.y || b[3] > box.y + box.h) continue;
    if (taken.some((o) => b[0] < o[2] && o[0] < b[2] && b[1] < o[3] && o[1] < b[3])) continue;
    taken.push(b);
    out.push(`<circle class="base-town" cx="${f1(x)}" cy="${f1(y)}" r="${f1(2.2 * k)}"/><text class="base-name" x="${f1(x + 5 * k)}" y="${f1(y + 3.5 * k)}" style="font-size:${f1(size)}px">${esc(name)}</text>`);
  }
  return `<g class="base">${out.join('')}</g>`;
}
