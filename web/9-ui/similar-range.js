// similar-range.js — how far Similar looks from the take, in each respect (21.11., user: "Weite"; a similar is a take
// whose values are ranges).
//
// Purpose:   six respects, each with steps from exact (0) to wide; they lie round the take where its arcs are – wer
//            on top (beside the button), Zeit and Ort beside it, Ton right, context below, Bild left – the same in the
//            halo round the take (paint.js) and in the rings with sectors where they are set (paint.js rangeSvg):
//              x context  exact words · word forms and slips · related (they come up together) · theme (related of related)
//              t Zeit     ±1 hour · ±½ day · ±3½ days · ±15 days · ±½ year · always (round the take's time, or now)
//              o Ort      the cell (o_) · around it (H3 parent, res 4) · region (res 3) · everywhere
//              w wer      me · my own sharing point · where I write with others · all I can see
//              v, a       same · similar · far – v acts once the device has movement vectors (motion.js, 28.11.: hands; 04.12.: the whole body, the cutting, what is seen), a once it has music vectors (cuts-music.js, 04.12.)
// Depends:   7-similar/words.js (word forms, slips, beginnings)
// Test:      tests/ui.test.mjs
// Limits:    word forms (28.11.): the same stem (German CISTEM, English plural) and one slip of a finger (two from 7
//            letters), 7-similar/words.js · while typing the last word counts by its beginning (≤ 8 words) · related =
//            the 5 words found most often together.

import { wordsOf, complete, expand, stem } from '../7-similar/words.js';

export const SECTORS = Object.freeze({ w: [-20, 20], t: [20, 60], a: [60, 140], x: [140, 220], v: [220, 300], o: [300, 340] });
export const STEPS = Object.freeze({ x: 4, t: 6, o: 4, w: 4, v: 3, a: 3 });
/** Which respects act (the others are drawn pale): v when the device knows the movement of its takes (motion.js, 28.11.), a when a sound model is there. */
export const READY = { x: true, t: true, o: true, w: true, v: false, a: false };
/** A respect's model is there (or gone): drawing and gestures read READY anew each time. */
export function readyNow(k, on = true) { if (k in READY) READY[k] = Boolean(on); }
export const SIGN = Object.freeze({ w: '@', t: '▮', a: '◗', x: '◡', v: '◖', o: '◎' });
/** As Similar looked before 21.11.: the written words exactly, every time, every spot, everyone. */
export const wideOpen = () => ({ x: 0, t: 5, o: 3, w: 3, v: 0, a: 0 });

const HOUR = 3.6e6, HALF = [HOUR, 12 * HOUR, 84 * HOUR, 360 * HOUR, 4380 * HOUR, Infinity];

/** One step wider (+1) or narrower (−1) in one respect. → range */
export function stepRange(range, k, by) {
  const r = { ...wideOpen(), ...range };
  r[k] = Math.max(0, Math.min(STEPS[k] - 1, r[k] + by));
  return r;
}

/** The H3 cell of the same spot at a coarser resolution (its parent): resolution bits, finer digits = 7. */
export function parentCell(cell, res) {
  const hex = String(cell ?? '').replace(/^o_/, '');
  if (!/^[0-9a-f]{15,16}$/i.test(hex)) return null;
  let h = BigInt(`0x${hex}`);
  const own = Number((h >> 52n) & 15n);
  if (res >= own) return hex.toLowerCase();
  h = (h & ~(15n << 52n)) | (BigInt(res) << 52n);
  for (let d = res + 1; d <= 15; d++) h |= 7n << BigInt(3 * (15 - d));
  return h.toString(16);
}

/** The entries inside the range round the focus { t, cell, person }; own: names of one's own sources, write: where one writes too. */
export function applyRange(entries, range, focus = {}, { own = ['own'], write = [] } = {}) {
  const r = { ...wideOpen(), ...range }, t0 = focus.t ?? Date.now();
  const res = [5, 4, 3][r.o];
  const fc = res != null && focus.cell ? parentCell(focus.cell, res) : null;
  return entries.filter((e) => {
    if (HALF[r.t] !== Infinity && Math.abs((e.t || 0) - t0) > HALF[r.t]) return false;
    if (fc && parentCell(e.spot, res) !== fc) return false;
    if (r.w === 0 && e.person !== focus.person) return false;
    if (r.w === 1 && !(e.sharing ?? []).some((s) => own.includes(s))) return false;
    if (r.w === 2 && !(e.sharing ?? []).some((s) => own.includes(s) || write.includes(s))) return false;
    return true;
  });
}

/** Are two words forms of one another (Haus, Häuser, Hauses)? One stemmer for the app (7-similar/words.js). */
export const sameStem = (a, b, lang = 'de') => stem(a, lang) === stem(b, lang);

/**
 * The written words, widened by the context step. vocabulary: Map word → Set of keys it occurs in (3-index context) ·
 * typing: the last word is still being typed – the words of the takes that begin with it count too (Textsuche ①).
 * → [words] (the written ones first)
 */
export function widenWords(words, step, vocabulary, opts = {}) { return [...wordWeights(words, step, vocabulary, opts).keys()]; }

/**
 * The same words with how near each is to what was written (29.11., user: „von direkt langsam abfaden“): written 1,
 * begun (typing) 0.9, same stem 0.8, a slip ≤ 0.6 (7-similar/words.js expand), a word that often stands beside it
 * 0.5 (step 2) and 0.35 (step 3). → Map(word → weight), the best weight of each
 */
export function wordWeights(words, step, vocabulary, { typing = false, lang = 'de' } = {}) {
  const out = new Map();
  const put = (w, k) => { const x = String(w).toLocaleLowerCase('de'); if ((out.get(x) ?? -1) < k) out.set(x, k); };
  for (const w of words) put(w, 1);
  if (!(step >= 1 || typing) || !words.length) return out;
  const known = wordsOf(vocabulary, lang); // built once per index (7-similar/words.js)
  if (typing) for (const c of complete(known, words.at(-1))) put(c.word, 0.9); // the word being typed: every word of the takes that begins so (28.11., Textsuche ①)
  if (step >= 1) for (const w of words) for (const e of expand(known, w)) put(e.word, e.weight); // word forms: the same stem, a slip of a finger (②, ③)
  const related = (from) => {
    const near = new Map();
    for (const w of from) for (const key of vocabulary.get(w) ?? []) for (const [v, keys] of vocabulary) if (!out.has(v) && keys.has(key)) near.set(v, (near.get(v) ?? 0) + 1);
    return [...near].sort((a, b) => b[1] - a[1]).slice(0, 5).map(([v]) => v);
  };
  if (step >= 2) for (const v of related([...out.keys()])) put(v, 0.5);
  if (step >= 3) for (const v of related([...out.keys()])) put(v, 0.35);
  return out;
}

