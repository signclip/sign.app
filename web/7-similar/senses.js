// senses.js — the lagoon by more than likeness: by words and by date, alone or together (04.12., user: „Funktioniert
//            die Clusterung sowohl nach Anfangsbuchstaben bzw. Begriffsähnlichkeit und nach Datumsähnlichkeit und
//            kombiniert“).
//
// Purpose:   the map of the lagoon (alike.js) is made from one vector per take. Until now that vector said how alike
//            the takes are (hands, face, picture). Here two more senses become vectors, so the same map, heaps and
//            names come out by them – and by any of them together:
//              words     what the words of a take mean: EmbeddingGemma 2's vector of its text where the phone made one
//                        (seen.js wordsOf); else how they are spelled (lettersVector): every three letters of every
//                        word into WORDS = 64 numbers, the first letter of each word counted LETTER_WEIGHT times more –
//                        takes with the same first letters and alike words lie near
//              date      when a take was made (timeVector): DAYS bumps evenly from the first take to the last, each a
//                        bell a little wider than the space between two – takes of the same days lie near, of the same
//                        weeks a little apart, months apart far
//              together  each part of length 1, laid one after the other, each times its weight (combined) – a part
//                        a take lacks stays 0
//              how wide  (06.12., user: „auf der datumsliste leicht zusammenzoome … zusammenclustert … auseinander wieder
//                        auseinander“; the same for letters and the map) a zoom on a rail says how coarse „the same“ is:
//                        letters by their first one or two letters (lettersVector prefix), dates by year, month or day
//                        (dayOf), dunes by region, surroundings or cell (duneVector of the cell's middle at that step) –
//                        takes that are the same at that step get the same part and lie together; finer, they part
// In / out:  lettersVector(words, { prefix }) → Float32Array(WORDS) | null · timeVector(t, t0, t1) → Float32Array(DAYS) | null ·
//            dayOf(t, level) → ms · duneVector([lat, lon], box) → Float32Array(DUNE) | null · combined(parts, weights) → Float32Array | null
// Depends:   nothing
// Test:      tests/alike.test.mjs ("senses")
// Limits:    WORDS = 64: three letters hashed into 64 slots (FNV-1a) – with 30 words a take, two words share a slot
//            now and then; meaning only through EmbeddingGemma 2 (256 numbers, APK) · DAYS = 16 bumps over the whole
//            span: 16 months of takes ≈ 1 bump a month – days within a week look alike · no date (t ≤ 0): no vector.

export const WORDS = 64, DAYS = 16, LETTER_WEIGHT = 3, GRID = 8, DUNE = GRID * GRID;

const unit = (v) => { let n = 0; for (const x of v) n += x * x; n = Math.sqrt(n); if (!n) return null; for (let i = 0; i < v.length; i++) v[i] /= n; return v; };
const slot = (s) => { let h = 0x811c9dc5; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 0x01000193) >>> 0; return h % WORDS; };

/**
 * How the words are spelled: every three letters (with a mark at the word's ends), the first letter weighted more.
 * prefix (06.12.): 1 or 2 = only each word's first one or two letters count – words beginning alike are the same.
 */
export function lettersVector(words, { prefix = null } = {}) {
  const list = (Array.isArray(words) ? words : String(words ?? '').split(/\s+/)).flatMap((w) => String(w).toLowerCase().split(/\s+/)).filter(Boolean);
  if (!list.length) return null;
  const v = new Float32Array(WORDS);
  for (const w of list) {
    if (prefix) { v[slot(`^${w.slice(0, prefix)}`)] += 1; continue; } // the letters' rail bundled by letter or by two: the beginning alone
    v[slot(`^${w[0]}`)] += LETTER_WEIGHT;
    const padded = `^${w}$`;
    for (let i = 0; i + 3 <= padded.length; i++) v[slot(padded.slice(i, i + 3))] += 1;
  }
  return unit(v);
}

/** When a take was made, as bells over the span t0 … t1 (ms). */
export function timeVector(t, t0, t1) {
  if (!(t > 0) || !(t1 >= t0)) return null;
  const v = new Float32Array(DAYS), x = t1 > t0 ? ((t - t0) / (t1 - t0)) * (DAYS - 1) : (DAYS - 1) / 2, width = 0.7;
  for (let i = 0; i < DAYS; i++) v[i] = Math.exp(-((x - i) ** 2) / (2 * width * width));
  return unit(v);
}

/** A moment at the step of the date's rail (06.12.): 0 = the middle of its year, 1 = of its month, 2 = of its day, else itself (local calendar, as the rail). */
export function dayOf(t, level = null) {
  if (!(t > 0) || level == null || level > 2) return t;
  const d = new Date(t), y = d.getFullYear(), m = d.getMonth();
  return level === 0 ? new Date(y, 6, 2).getTime() : level === 1 ? new Date(y, m, 15).getTime() : new Date(y, m, d.getDate(), 12).getTime();
}

/**
 * Where, as bells over the area of all takes (06.12.), like the dates: [lat, lon] in degrees, box { lat0, lat1, lon0,
 * lon1 } → GRID × GRID numbers – the same spot the same, a spot nearby alike, far apart nothing in common.
 */
export function duneVector(at, box) {
  if (!at || !box || !Number.isFinite(at[0]) || !Number.isFinite(at[1])) return null;
  const sx = box.lon1 > box.lon0 ? ((at[1] - box.lon0) / (box.lon1 - box.lon0)) * (GRID - 1) : (GRID - 1) / 2;
  const sy = box.lat1 > box.lat0 ? ((at[0] - box.lat0) / (box.lat1 - box.lat0)) * (GRID - 1) : (GRID - 1) / 2;
  const v = new Float32Array(DUNE), width = 0.7;
  for (let j = 0; j < GRID; j++) for (let i = 0; i < GRID; i++) v[j * GRID + i] = Math.exp(-((sx - i) ** 2 + (sy - j) ** 2) / (2 * width * width));
  return unit(v);
}

/** Parts one after the other, each of length 1 times its weight; sizes: how long each part is (a missing part = 0). */
export function combined(parts, weights, sizes) {
  if (!parts.some(Boolean)) return null;
  const out = new Float32Array(sizes.reduce((a, n) => a + n, 0));
  let o = 0;
  parts.forEach((p, j) => {
    if (p && weights[j]) { let n = 0; for (const x of p) n += x * x; n = Math.sqrt(n) || 1; for (let i = 0; i < sizes[j] && i < p.length; i++) out[o + i] = (weights[j] * p[i]) / n; }
    o += sizes[j];
  });
  return out;
}
