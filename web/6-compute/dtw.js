// dtw.js — two movements compared with their time fitted (DTW): the same sign made slower at its start and quicker at its
//          end still comes out alike (04.12., user: „mehrere Takes vergleichen, Zeitanpassung DTW“).
//
// Purpose:   motion.js puts a take into 8 moments evenly over its time: one vector, fast to ask among a million (bits,
//            then the angle). Two takes of one sign whose parts take different shares of the time fall apart there.
//            So, after the vectors – with no fixed count anywhere (user 04.12.: „keine Limitierung durch irgendwelche
//            Anzahl“):
//              track       a take's movement as every moment with a hand, as many as the take has, each 32 numbers as
//                          motion.js counts them (per hand: the path without where it is on the whole, the shape at half
//                          weight) – made from the same wavelet read once (motion.js motionTrack)
//              distance    DTW: every moment of one track meets the moment of the other it fits best, in order, never
//                          more than BAND (a quarter) of the longer track apart – the mean distance along the best way
//              reranked    the hits of the vectors within the Weite, all of them, ordered anew by DTW. The likenesses
//                          stay as the vectors gave them and are given out again in the new order: the fade of the
//                          Weite (FLOOR in 9-ui/motion.js) keeps its measure, only who comes first changes
//              averaged    all takes of one sign → one track (DBA: each round every take is fitted to the average, and
//                          each moment of the average becomes the mean of what met it) – a template of a word
// In / out:  trackOf(moments) → Float32Array(moments × 32) | null · distance(a, b, { band }) → ≥ 0 · likenessOf(d) → 0…1
//            · reranked(hits, trackOf(key), query) → hits · averaged(tracks, { rounds }) → track | null
// Depends:   –
// Test:      tests/compute.test.mjs ("dtw")
// Limits:    the cost grows with the moments, not a count: two tracks of n moments ≈ n² / 2 meetings of 32 numbers ·
//            48 moments (a take of 3 s at 16 pictures a second) ≈ 1,200 meetings ≈ 0.1 ms in Node, a phone 3–5 × ·
//            1,000 hits in the Weite ≈ 0.1 s · 128 B a moment in memory (48 moments ≈ 6 KB a take, 200 a session ≈
//            1.2 MB) · a template of k takes ≈ k × 5 rounds of one pair · measured on made-up hands only (tests): the
//            same arc with half its way in two thirds of the time ≈ 0.11 fitted against ≈ 0.13 moment by moment,
//            another path ≈ 0.87; there the vectors alone already order them right – so 9-ui/motion.js uses DTW only
//            where this person's takes with a word show it is not worse · a short extra movement (an eighth of the
//            time) is told apart by neither.

export const WIDTH = 32, BAND = 0.25, SCALE = 0.5; // BAND: share of the longer track two moments may lie apart · SCALE: the mean distance at which two tracks count half alike

/** Moments (each 32 numbers, motion.js momentOf) → those with a hand, as many as the take has, flat (moments × 32). */
export function trackOf(moments) {
  const seen = (moments ?? []).filter(Boolean);
  if (!seen.length) return null;
  const out = new Float32Array(seen.length * WIDTH);
  seen.forEach((m, i) => out.set(m.subarray ? m.subarray(0, WIDTH) : m.slice(0, WIDTH), i * WIDTH));
  return out;
}

/** How many moments a track has. */
export const lengthOf = (t) => t.length / WIDTH;

const gap = (a, i, b, j) => { let s = 0; for (let d = 0; d < WIDTH; d++) { const x = a[i * WIDTH + d] - b[j * WIDTH + d]; s += x * x; } return Math.sqrt(s); };

/** The best way through two tracks: [cost table, n, m] (cost[i][j] = least summed distance to (i, j), steps counted). */
function walk(a, b, share) {
  const n = a.length / WIDTH, m = b.length / WIDTH, band = share > 0 ? Math.max(1, Math.ceil(share * Math.max(n, m))) : 0, inf = Infinity, cost = new Float64Array(n * m).fill(inf), steps = new Uint16Array(n * m);
  for (let i = 0; i < n; i++) {
    const mid = Math.round((i * (m - 1)) / Math.max(1, n - 1));
    for (let j = Math.max(0, mid - band); j <= Math.min(m - 1, mid + band); j++) {
      const g = gap(a, i, b, j);
      if (!i && !j) { cost[0] = g; steps[0] = 1; continue; }
      let best = inf, at = -1;
      for (const [di, dj] of [[1, 1], [1, 0], [0, 1]]) { const p = i - di, q = j - dj; if (p >= 0 && q >= 0 && cost[p * m + q] < best) { best = cost[p * m + q]; at = p * m + q; } }
      if (at >= 0) { cost[i * m + j] = best + g; steps[i * m + j] = steps[at] + 1; }
    }
  }
  return { cost, steps, n, m };
}

/** DTW: the mean distance along the best way, moments at most band (a share of the longer track) from the even line → ≥ 0 (0 = the same). */
export function distance(a, b, { band = BAND } = {}) {
  const { cost, steps, n, m } = walk(a, b, band), last = n * m - 1;
  return Number.isFinite(cost[last]) ? cost[last] / steps[last] : Infinity;
}

/** A DTW distance as 0…1: 1 the same, ½ at SCALE. */
export const likenessOf = (d) => (Number.isFinite(d) ? 1 / (1 + (d / SCALE) ** 2) : 0);

/**
 * hits ([{ key, score }], best first, from the vectors) → the same hits ordered anew by DTW to the query's track; their
 * scores given out again in the new order (the fade keeps its measure). A hit without a track keeps its turn behind those
 * with one. All hits are ordered – the caller gives those within the Weite.
 */
export function reranked(hits, trackFor, query) {
  if (!query || !hits?.length) return hits;
  const timed = hits.map((h) => ({ h, t: trackFor(h.key) })).filter((x) => x.t), untimed = hits.filter((h) => !trackFor(h.key));
  if (timed.length < 2) return hits;
  const scores = timed.map((x) => x.h.score).sort((a, b) => b - a);
  const ordered = timed.map((x) => ({ h: x.h, d: distance(query, x.t) })).sort((a, b) => a.d - b.d).map((x, i) => ({ ...x.h, score: scores[i], time: likenessOf(x.d) }));
  return [...ordered, ...untimed];
}

/** Which moments of track t meet moment i of the average (along the best way). */
function meetings(avg, t, band) {
  const { cost, n, m } = walk(avg, t, band), met = Array.from({ length: n }, () => []);
  let i = n - 1, j = m - 1;
  while (i >= 0 && j >= 0) {
    met[i].push(j);
    if (!i && !j) break;
    let best = Infinity, step = null;
    for (const [di, dj] of [[1, 1], [1, 0], [0, 1]]) { const p = i - di, q = j - dj; if (p >= 0 && q >= 0 && cost[p * m + q] < best) { best = cost[p * m + q]; step = [p, q]; } }
    if (!step) break;
    [i, j] = step;
  }
  return met;
}

/** All tracks of one sign → one (DBA): begun from the track nearest all others (its length), rounds times fitted and averaged. */
export function averaged(tracks, { rounds = 5, band = BAND } = {}) {
  const list = (tracks ?? []).filter(Boolean);
  if (!list.length) return null;
  if (list.length === 1) return Float32Array.from(list[0]);
  const sums = list.map((a) => list.reduce((s, b) => s + (a === b ? 0 : distance(a, b, { band })), 0));
  let avg = Float32Array.from(list[sums.indexOf(Math.min(...sums))]);
  for (let r = 0; r < rounds; r++) {
    const n = lengthOf(avg), sum = new Float64Array(avg.length), count = new Uint32Array(n);
    for (const t of list) meetings(avg, t, band).forEach((js, i) => { for (const j of js) { count[i] += 1; for (let d = 0; d < WIDTH; d++) sum[i * WIDTH + d] += t[j * WIDTH + d]; } });
    const next = new Float32Array(avg.length);
    for (let i = 0; i < n; i++) for (let d = 0; d < WIDTH; d++) next[i * WIDTH + d] = count[i] ? sum[i * WIDTH + d] / count[i] : avg[i * WIDTH + d];
    avg = next;
  }
  return avg;
}
