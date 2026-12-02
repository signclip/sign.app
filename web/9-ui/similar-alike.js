// similar-alike.js — the plane of Similar laid by likeness (02.12., user: „Bau das in similar mal ein“ – Embedding Atlas).
//
// Purpose:   more takes than the box holds lie on a plane that moves (similar-view.js planeSpots): the best match at the
//            take, the rest in rings by how alike each is to the take. Where the takes have vectors, the same cells are
//            given out anew so that takes alike among themselves lie together – a heap per sign, heaps of related signs
//            side by side, as a map seen from far (user, 15.11.: Similar „wie einen fernen Planeten“):
//              which vectors   motion.js (how the hands move) or seen.js (what is seen) – of the two the one that knows
//                              more of the takes on the plane; the two are never mixed (one echo per map)
//              the map         7-similar/alike.js: UMAP in a worker, two numbers per take; asked once per set of takes,
//                              kept until the set changes (alikeOf); while it is made, the rings stay
//              its turn        of the eight ways to lay the map (four turns, each mirrored) the one that brings the take
//                              in the button (motion.js focusKey, its vector comes in as ANCHOR) – without it the best
//                              match – nearest the cell at the take: what is most alike still lies at the take
//              the cells       the plane keeps its shape and its range (pan, seenOn, the pictures in sight stay as they
//                              are): every take with a vector takes the free cell nearest its spot on the map, best match
//                              first; takes without one take the cells left over, nearest the take first
//              the heaps     (02.12., user: „die Clusterung, die Beschriftung, die Visualisierung“) on the map, Embedding
//                            Atlas finds the heaps by density and names each by the words said more in it than elsewhere
//                            (7-similar/alike.js clustersOf); on the plane a heap is a soft pastel ground under its
//                            tiles and the tiles' own ground (one circle per cell, merged; four tones in turn: mint, the
//                            nest's yellow, a deeper blue, sand – a tile in no heap keeps Similar's blue) and its name as
//                            one chip at its middle; a name that would lie on another is left out,
//                            the heap with more takes first (heapsOn)
//            No new gesture: the plane looks like this as soon as a map is there; fewer than LEAST takes with a vector =
//            the rings as before.
// In / out:  placeAlike(P, entries, map) → { spots, range } (P itself when nothing changes) · heapsOn(P, entries, heaps, k)
//            → [{ keys, cells, x, y, name, tone }] · vectorRows(entries, sources, anchor) → { name, rows } | null ·
//            alikeOf(A, { run, heaps }) → { ask(entries) → map | null, state }
// Depends:   7-similar/alike.js, 1-model/ids.js, debug.js
// Test:      tests/alike.test.mjs
// Limits:    giving out the cells: every take looks at every cell, n × n steps – 1,000 takes ≈ 1 million (a few ms),
//            3,000 ≈ 9 million (≈ 30 ms in Node, ≈ 0.1 s on a phone, estimate), once per map and box (kept per entries) ·
//            one map at a time; asked again for another set while one is made = that set next, the ones between are
//            left out · a map that failed (no library, no worker) is not asked again for the same takes this session ·
//            the heaps follow the map in a worker of their own (≈ 0.1–0.5 s, alike.js); a heap holds ≥ HEAP_LEAST = 2 tiles on the plane.

import { idKey } from '../1-model/ids.js';
import { LEAST, inWorker, heapsInWorker } from '../7-similar/alike.js';
import { step as logStep } from './debug.js';

export const ANCHOR = '·take', TONES = Object.freeze(['var(--mint)', 'var(--nest)', 'var(--heap-blue)', 'var(--heap-sand)']), HEAP_LEAST = 2;
const WAYS = [[1, 0, 0, 1], [0, -1, 1, 0], [-1, 0, 0, -1], [0, 1, -1, 0], [-1, 0, 0, 1], [1, 0, 0, -1], [0, 1, 1, 0], [0, -1, -1, 0]];

/** The :v keys of a tile's take (a take may hold more than one visual). */
const visualsOf = (e) => [...(e.chain?.defs?.values() ?? [])].filter((d) => d.kind === 'v' && !d.echo && d.id).map((d) => idKey(d.id));

/**
 * The vectors of the tiles, from the source that knows most of them. sources: [{ name, vectorOf(key) }] ·
 * anchor: the :v key of the take in the button (its vector joins as ANCHOR) → { name, rows: [{ key, vector }] } | null
 */
export function vectorRows(entries, sources, anchor = null) {
  let best = null;
  for (const src of sources ?? []) {
    const rows = [];
    for (const e of entries ?? []) {
      const v = visualsOf(e).map((k) => src.vectorOf(k)).find(Boolean);
      if (v) rows.push({ key: e.key, vector: v });
    }
    if (rows.length && (!best || rows.length > best.rows.length)) best = { name: src.name, rows, anchor: anchor ? src.vectorOf(anchor) : null };
  }
  if (!best) return null;
  if (best.anchor) best.rows.push({ key: ANCHOR, vector: best.anchor });
  return { name: best.name, rows: best.rows };
}

/** One short name for a set of rows (FNV-1a over the keys in order): the same takes = the same map. */
export function idOf({ name, rows }) {
  let h = 0x811c9dc5;
  for (const r of rows) for (let i = 0; i < r.key.length; i++) h = Math.imul(h ^ r.key.charCodeAt(i), 0x01000193) >>> 0;
  return `${name}:${rows.length}:${h.toString(36)}`;
}

const placed = new WeakMap(); // entries → { P, map, out }: a paint and a move ask for the same

/** The plane's cells given out by the map (see Purpose). P: { spots, range } of planeSpots, one cell per entry. */
export function placeAlike(P, entries, map) {
  if (!P || !map || !entries?.length || P.spots.length !== entries.length) return P;
  const kept = placed.get(entries);
  if (kept && kept.P === P && kept.map === map) return kept.out;
  const at = entries.map((e) => map.get(e.key) ?? null);
  if (at.filter(Boolean).length < LEAST) return P;
  const cells = P.spots, n = cells.length;
  let lo = [Infinity, Infinity], hi = [-Infinity, -Infinity];
  for (const c of cells) { lo = [Math.min(lo[0], c.x), Math.min(lo[1], c.y)]; hi = [Math.max(hi[0], c.x), Math.max(hi[1], c.y)]; }
  const mid = [(lo[0] + hi[0]) / 2, (lo[1] + hi[1]) / 2], half = [(hi[0] - lo[0]) / 2, (hi[1] - lo[1]) / 2];
  const onPlane = ([u, v], [a, b, c, d]) => [mid[0] + (a * u + b * v) * half[0], mid[1] - (c * u + d * v) * half[1]]; // up on the map = up on the screen
  const anchor = map.get(ANCHOR) ?? at.find(Boolean), home = cells[0];
  const far = (p, q) => (p[0] - q.x) ** 2 + (p[1] - q.y) ** 2;
  const way = WAYS.reduce((w, x) => (far(onPlane(anchor, x), home) < far(onPlane(anchor, w), home) ? x : w), WAYS[0]);
  const free = new Uint8Array(n).fill(1), cellOf = new Int32Array(n).fill(-1);
  at.forEach((p, i) => {
    if (!p) return;
    const q = onPlane(p, way);
    let j = -1, d = Infinity;
    for (let c = 0; c < n; c++) if (free[c]) { const dc = far(q, cells[c]); if (dc < d) { d = dc; j = c; } }
    free[j] = 0; cellOf[i] = j;
  });
  let c = 0;
  for (let i = 0; i < n; i++) if (cellOf[i] < 0) { while (!free[c]) c++; free[c] = 0; cellOf[i] = c; }
  const out = { spots: [...cellOf].map((j, i) => ({ i, x: cells[j].x, y: cells[j].y, s: cells[j].s })), range: P.range };
  placed.set(entries, { P, map, out });
  return out;
}

const named = new WeakMap(); // P (as placed) → { heaps, out }

/**
 * The heaps on the plane: where their tiles lie now. heaps: [{ keys, words }] (alikeOf) → [{ cells: [{ x, y, s }], x, y,
 * name, tone }] – a name only where it lies clear of the names before it (the heap with more takes first).
 */
export function heapsOn(P, entries, heaps, k = 1) {
  if (!P || !heaps?.length) return [];
  const kept = named.get(P);
  if (kept && kept.heaps === heaps) return kept.out;
  const at = new Map(P.spots.map((p) => [entries[p.i]?.key, p])), boxes = [];
  const out = heaps.map((h, j) => {
    const keys = h.keys.filter((key) => at.has(key)), cells = keys.map((key) => at.get(key));
    if (cells.length < HEAP_LEAST) return null;
    const x = cells.reduce((a, c) => a + c.x, 0) / cells.length, y = cells.reduce((a, c) => a + c.y, 0) / cells.length;
    let name = h.words?.slice(0, 2).join(' ') || null;
    if (name) {
      const w = (22 + name.length * 7.5) * k, b = { x0: x - w / 2, x1: x + w / 2, y0: y - 12 * k, y1: y + 12 * k };
      if (boxes.some((o) => b.x0 < o.x1 && b.x1 > o.x0 && b.y0 < o.y1 && b.y1 > o.y0)) name = null; else boxes.push(b);
    }
    return { keys, cells, x, y, name, tone: TONES[j % TONES.length] };
  }).filter(Boolean);
  named.set(P, { heaps, out });
  return out;
}

/** Words of a tile as one text for the names of the heaps. */
const textOf = (e) => (e.words ?? []).join(' ');

/**
 * When the map is made: ask(entries) gives the map for these takes when it is there, else null (and has it made, in a
 * worker; then A.data.alike = { id, name, map } and A.paint()). run: rows → Promise<Map | null> (tests give their own).
 */
export function alikeOf(A, { run = inWorker, heaps = heapsInWorker } = {}) {
  const s = { id: null, map: null, busy: null, next: null, failed: new Set() };
  /** The map's heaps, found and named by Embedding Atlas → [{ keys, words }] ([] when that fails: the map stays). */
  const heapsOf = async (map, texts) => {
    const keys = [...map.keys()].filter((key) => key !== ANCHOR);
    try {
      const found = await heaps(keys.map((key) => ({ x: (map.get(key)[0] + 1) / 2, y: (1 - map.get(key)[1]) / 2, text: texts.get(key) ?? '' })));
      return found.map((h) => ({ keys: h.members.map((i) => keys[i]), words: h.words }));
    } catch (err) { logStep('alike', `heaps failed: ${err?.message ?? err}`); return []; }
  };
  const sources = () => [['motion', A.motion], ['seen', A.seen]].filter(([, x]) => x?.vectorOf).map(([name, x]) => ({ name, vectorOf: x.vectorOf }));

  function start(got, id) {
    s.busy = id;
    const began = Date.now();
    Promise.resolve().then(() => run(got.rows)).then(async (map) => {
      if (!map) { s.failed.add(id); return; }
      s.id = id; s.map = map;
      A.data.alike = { id, name: got.name, map, heaps: [] };
      logStep('alike', `map ${got.name} · ${got.rows.length} takes`, null, Date.now() - began);
      A.paint?.();
      const found = await heapsOf(map, got.texts);
      if (s.id !== id) return; // another set came meanwhile
      A.data.alike = { ...A.data.alike, heaps: found };
      logStep('alike', `heaps ${found.length}: ${found.slice(0, 5).map((h) => h.words.join(' ') || '·').join(' | ')}`, null, Date.now() - began);
      if (found.length) A.paint?.();
    }, (err) => { s.failed.add(id); logStep('alike', `failed: ${err?.message ?? err}`); }).finally(() => {
      s.busy = null;
      const n = s.next; s.next = null;
      if (n && n.id !== s.id && !s.failed.has(n.id)) start(n.got, n.id);
    });
  }

  function ask(entries) {
    const got = vectorRows(entries, sources(), A.motion?.focusKey?.() ?? null);
    if (!got || got.rows.filter((r) => r.key !== ANCHOR).length < LEAST) return null;
    got.texts = new Map(entries.map((e) => [e.key, textOf(e)]));
    const id = idOf(got);
    if (id === s.id) return s.map;
    if (s.failed.has(id) || s.busy === id) return null;
    if (s.busy) { s.next = { got, id }; return null; }
    start(got, id);
    return null;
  }

  return { ask, get state() { return { id: s.id, busy: !!s.busy, failed: s.failed.size, takes: s.map ? s.map.size : 0 }; } };
}
