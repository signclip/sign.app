// alike.js — the takes as a map of likeness: what is alike lies together (02.12., user: „Bau das in similar mal ein“ –
//            Embedding Atlas, Apple, MIT).
//
// Purpose:   Similar fades every card by how alike it is to the take (near) and lays the best match nearest the take, the
//            rest in rings in that order. Vectors say more than one order: which takes are alike among themselves. This
//            wavelet turns vectors of many numbers (motion.js: how the hands move, seen.js: what is seen) into two numbers
//            per take, so that alike = near on the plane – one sign's takes in one heap, the next sign's beside it:
//              in      rows [{ key, vector }] of one echo (only vectors of one echo are compared, as in vectors.js)
//              out     Map key → [x, y, z] (DIMS = 3, 04.12., user: „jetzt mit 3 Dimensionen“: the lagoon turns and
//                      shows another side), the middle of all at 0, the farthest at 1 – the same measure on every axis,
//                      so a turn bends nothing; null for fewer than LEAST rows
//              how     UMAP of Embedding Atlas (createUMAP from embedding-atlas/umap; WebAssembly inside the wavelet):
//                      neighbours by angle (cosine), NEIGHBOURS each, the whole anneal (run). It starts the same way
//                      every time (spectral) but samples by chance: the same rows lie a little differently each run –
//                      9-ui/similar-alike.js keeps the picture as long as the takes stay the same
//              where   in a worker (alike-worker.js), so the screen never waits (inWorker); in Node and in tests on the
//                      dune with a library given in (layoutOf { load })
//            Then the heaps themselves (02.12., user: „die Funktionsweise vollständig übernommen: die Clusterung, die
//            Beschriftung, die Visualisierung“), as Embedding Atlas finds and names them (clustering.worker.js):
//              density   every point a soft hill (densityOf: a Gaussian on a GRID × GRID grid, σ by how many points)
//              heaps     findClusters: density clustering in WebAssembly – each heap its outline (polygons), its middle,
//                        how much weight it holds; neighbouring hills joined above a threshold (theirs: 10)
//              names     the words of the takes in a heap against the words of all (tf-idf, theirs: textSummarizer*):
//                        what is said more in this heap than elsewhere, ≤ 3 words; a word must weigh ≥ 2 to count;
//                        common German and English words left out (their list)
//            The same for any points in 0 … 1 with their words: the plane of Similar (9-ui/similar-alike.js) and the
//            context map of the emergency sheet (view/sheet-context.js).
// In / out:  layoutOf(rows, { load, dims }) → Promise<Map | null> · inWorker(rows, { url, dims }) → Promise<Map | null> ·
//            spread(keys, xy, dims) → Map (each axis −1 … 1) · round(keys, xyz, dims) → Map (radius 1) · densityOf(points, { grid }) → Float32Array ·
//            clusterWorker() → { call(name, …), close() } · clustersOf(points, { call }) → [{ x, y, outline, members, words }] ·
//            heapsInWorker(points) → the same, its worker ended after
// Depends:   the library in lib/embedding-atlas/ (embedding-atlas 0.26.0: umap.js and its one chunk ≈ 1.3 MB, clustering.worker.js
//            ≈ 0.27 MB; IMPORTS.md) – loaded only when a layout or heaps are asked for
// Test:      tests/alike.test.mjs (a library of the test's own; the real one when it lies in app [Code Mobile - Sync to Repo Sign.App]/lib/)
// Limits:    measured 02.12. in Node 22 on one core, 256 numbers per vector: 300 takes ≈ 0.85 s for the whole anneal
//            (start 0.06 s), 1,000 ≈ 2.2 s (start 0.14 s), 3,000 ≈ 6 s (start 0.5 s); a phone ≈ 3–5 × that (estimate);
//            three dimensions instead of two ≈ 10 % more,
//            all of it in the worker · memory: 4 bytes per number, 1,000 takes × 256 = 1 MB sent to the worker ·
//            fewer than LEAST = 8 takes with a vector: no layout (UMAP needs neighbours; the rings are as good) ·
//            no upper number: every take with a vector comes in ·
//            heaps: the grid 128 × 128 = 16,384 cells; density n × (6σ + 1)² steps (300 points, σ ≈ 3.7 ≈ 0.2 million),
//            findClusters measured 02.12. in Node: 114 ms for 64 × 64 · a call that does not answer in CALL_MS = 30 s fails.

export const LIBRARY = new URL('../lib/embedding-atlas/umap.js', import.meta.url).href;
export const WORKER = new URL('./alike-worker.js', import.meta.url).href;
export const CLUSTERS = new URL('../lib/embedding-atlas/clustering.worker.js', import.meta.url).href;
export const LEAST = 8, NEIGHBOURS = 15, GRID = 128, CALL_MS = 30_000, DIMS = 3;

const loadLibrary = (url = LIBRARY) => import(/* @vite-ignore */ url);

/** dims numbers per key, each axis stretched to −1 … 1 around the middle of all (a single dune stays at 0). */
export function spread(keys, xy, dims = 2) {
  const n = keys.length, out = new Map(), lo = Array(dims).fill(Infinity), hi = Array(dims).fill(-Infinity);
  for (let i = 0; i < n; i++) for (let a = 0; a < dims; a++) { lo[a] = Math.min(lo[a], xy[dims * i + a]); hi[a] = Math.max(hi[a], xy[dims * i + a]); }
  const mid = lo.map((l, a) => (l + hi[a]) / 2), half = lo.map((l, a) => (hi[a] - l) / 2 || 1);
  for (let i = 0; i < n; i++) out.set(keys[i], mid.map((m, a) => (xy[dims * i + a] - m) / half[a]));
  return out;
}

/** dims numbers per key around the middle of all, the farthest at 1 – one measure for every axis (a turn bends nothing). */
export function round(keys, xyz, dims = DIMS) {
  const n = keys.length, out = new Map(), mid = Array(dims).fill(0);
  for (let i = 0; i < n; i++) for (let a = 0; a < dims; a++) mid[a] += xyz[dims * i + a] / n;
  let far = 0;
  for (let i = 0; i < n; i++) far = Math.max(far, Math.hypot(...mid.map((m, a) => xyz[dims * i + a] - m)));
  for (let i = 0; i < n; i++) out.set(keys[i], mid.map((m, a) => (xyz[dims * i + a] - m) / (far || 1)));
  return out;
}

/** The numbers of all rows in one block (what UMAP and the worker take). */
export function packed(rows) {
  const dim = rows[0].vector.length, data = new Float32Array(rows.length * dim);
  rows.forEach((r, i) => {
    if (r.vector.length !== dim) throw new Error(`${r.key}: ${r.vector.length} numbers, the others have ${dim}`);
    data.set(r.vector, i * dim);
  });
  return { dim, data };
}

/** Rows → Map key → [x, y] by UMAP, here and now. load: () → the library ({ createUMAP }). */
export async function layoutOf(rows, { load = loadLibrary, dims = DIMS } = {}) {
  if (!rows?.length || rows.length < LEAST) return null;
  const { dim, data } = packed(rows), lib = await load();
  const u = await lib.createUMAP(rows.length, dim, dims, data, { metric: 'cosine', nNeighbors: Math.min(NEIGHBOURS, rows.length - 1) });
  try {
    await u.run();
    return round(rows.map((r) => r.key), new Float32Array(u.embedding), dims);
  } finally { u.destroy(); }
}

/** The same in a worker (alike-worker.js): the screen goes on while UMAP works. Without Worker: here (layoutOf). */
export function inWorker(rows, { url = WORKER, make = (u) => new Worker(u, { type: 'module' }), dims = DIMS } = {}) {
  if (!rows?.length || rows.length < LEAST) return Promise.resolve(null);
  if (typeof Worker === 'undefined') return layoutOf(rows, { dims });
  return new Promise((resolve, reject) => {
    const w = make(url), { dim, data } = packed(rows), keys = rows.map((r) => r.key);
    const end = () => w.terminate();
    w.onmessage = ({ data: m }) => { end(); if (m?.error) reject(new Error(m.error)); else resolve(round(keys, m.xy, dims)); };
    w.onerror = (e) => { end(); reject(new Error(e?.message ?? 'alike worker')); };
    w.postMessage({ n: keys.length, dim, dims, data, library: LIBRARY }, [data.buffer]);
  });
}

/** How dense points in 0 … 1 lie: each point a Gaussian hill on a grid × grid (rows from the top). σ in cells: fewer points, wider hills. */
export function densityOf(points, { grid = GRID, sigma = null } = {}) {
  const s = sigma ?? Math.max(1.5, Math.min(6, (grid * 0.5) / Math.sqrt(Math.max(1, points.length))));
  const d = new Float32Array(grid * grid), r = Math.ceil(3 * s), bell = new Float32Array(2 * r + 1);
  for (let i = -r; i <= r; i++) bell[i + r] = Math.exp(-(i * i) / (2 * s * s));
  for (const [x, y] of points) {
    const ix = Math.round(x * (grid - 1)), iy = Math.round(y * (grid - 1));
    for (let dy = -r; dy <= r; dy++) {
      const gy = iy + dy; if (gy < 0 || gy >= grid) continue;
      for (let dx = -r; dx <= r; dx++) { const gx = ix + dx; if (gx >= 0 && gx < grid) d[gy * grid + gx] += bell[dy + r] * bell[dx + r]; }
    }
  }
  return d;
}

/** Embedding Atlas's clustering worker, asked by name (its own way: { id, name, payload } → { id, payload }; first { ready }). */
export function clusterWorker({ url = CLUSTERS, make = (u) => new Worker(u, { type: 'module' }) } = {}) {
  const w = make(url), wait = new Map();
  let n = 0;
  const ready = new Promise((resolve, reject) => {
    w.onmessage = ({ data: m }) => { if (m?.ready) return resolve(); const f = wait.get(m?.id); if (f) { wait.delete(m.id); f.resolve(m.payload); } };
    w.onerror = (e) => { const err = new Error(e?.message ?? 'clusters'); reject(err); for (const f of wait.values()) f.reject(err); wait.clear(); };
  });
  return {
    async call(name, ...payload) {
      await ready;
      return new Promise((resolve, reject) => {
        const id = ++n, t = setTimeout(() => { wait.delete(id); reject(new Error(`${name}: no answer in ${CALL_MS / 1000} s`)); }, CALL_MS);
        wait.set(id, { resolve: (v) => { clearTimeout(t); resolve(v); }, reject: (e) => { clearTimeout(t); reject(e); } });
        w.postMessage({ id, name, payload });
      });
    },
    close() { w.terminate(); },
  };
}

/** Is p inside the polygon (even-odd)? */
function inside([x, y], poly) {
  let in_ = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i], [xj, yj] = poly[j];
    if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) in_ = !in_;
  }
  return in_;
}

/**
 * The heaps of points in 0 … 1 with their words, found and named as Embedding Atlas does. points: [{ x, y, text }] ·
 * call: clusterWorker().call (tests give their own) → [{ x, y (middle), outline: [[[x, y], …], …], members: [point index],
 * words: [≤ 3], weight }] in 0 … 1, the heap with the most points first; [] for fewer than LEAST points.
 */
export async function clustersOf(points, { call, grid = GRID, words = 3 } = {}) {
  if (!points?.length || points.length < LEAST) return [];
  const found = (await call('findClusters', densityOf(points.map((p) => [p.x, p.y]), { grid }), grid, grid, {})) ?? [];
  if (!found.length) return [];
  const cell = (v) => v * (grid - 1), unit = (v) => v / (grid - 1), texts = points.map((p) => p.text ?? '');
  let names = found.map(() => []);
  if (texts.some(Boolean)) {
    const regions = found.map((c) => (c.boundaryRectApproximation ?? []).map(([xMin, yMin, xMax, yMax]) => ({ xMin, yMin, xMax, yMax })));
    const id = await call('textSummarizerCreate', { regions });
    try {
      await call('textSummarizerAdd', id, { x: points.map((p) => cell(p.x)), y: points.map((p) => cell(p.y)), text: texts });
      names = (await call('textSummarizerSummarize', id)) ?? names;
    } finally { await call('textSummarizerDestroy', id); }
  }
  return found.map((c, j) => {
    const outline = (c.boundary ?? []).map((poly) => poly.map(([x, y]) => [unit(x), unit(y)]));
    const members = points.map((p, i) => i).filter((i) => outline.some((poly) => inside([points[i].x, points[i].y], poly)));
    return { x: unit(c.meanX), y: unit(c.meanY), outline, members, words: (names[j] ?? []).slice(0, words), weight: c.sumDensity };
  }).filter((c) => c.members.length).sort((a, b) => b.members.length - a.members.length);
}

/** The heaps of points in their own worker, which ends after the answer (what Similar and the emergency sheet ask). */
export async function heapsInWorker(points, opts = {}) {
  if (!points?.length || points.length < LEAST) return [];
  const w = clusterWorker(opts);
  try { return await clustersOf(points, { call: w.call }); } finally { w.close(); }
}
