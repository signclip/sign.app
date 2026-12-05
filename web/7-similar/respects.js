// respects.js — the cloud by more than likeness: by words and by date, alone or together (04.12., user: „Funktioniert
//            die Clusterung sowohl nach Anfangsbuchstaben bzw. Begriffsähnlichkeit und nach Datumsähnlichkeit und
//            kombiniert“).
//
// Purpose:   the map of the cloud (alike.js) is made from one vector per take. Until now that vector said how alike
//            the takes are (hands, face, picture). Here two more respects become vectors, so the same map, heaps and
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
// In / out:  lettersVector(words) → Float32Array(WORDS) | null · timeVector(t, t0, t1) → Float32Array(DAYS) | null ·
//            combined(parts, weights) → Float32Array | null
// Depends:   nothing
// Test:      tests/alike.test.mjs ("respects")
// Limits:    WORDS = 64: three letters hashed into 64 slots (FNV-1a) – with 30 words a take, two words share a slot
//            now and then; meaning only through EmbeddingGemma 2 (256 numbers, APK) · DAYS = 16 bumps over the whole
//            span: 16 months of takes ≈ 1 bump a month – days within a week look alike · no date (t ≤ 0): no vector.

export const WORDS = 64, DAYS = 16, LETTER_WEIGHT = 3;

const unit = (v) => { let n = 0; for (const x of v) n += x * x; n = Math.sqrt(n); if (!n) return null; for (let i = 0; i < v.length; i++) v[i] /= n; return v; };
const slot = (s) => { let h = 0x811c9dc5; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 0x01000193) >>> 0; return h % WORDS; };

/** How the words are spelled: every three letters (with a mark at the word's ends), the first letter weighted more. */
export function lettersVector(words) {
  const list = (Array.isArray(words) ? words : String(words ?? '').split(/\s+/)).flatMap((w) => String(w).toLowerCase().split(/\s+/)).filter(Boolean);
  if (!list.length) return null;
  const v = new Float32Array(WORDS);
  for (const w of list) {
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
