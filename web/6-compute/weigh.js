// weigh.js — what counts how much in a movement: six weights, learned on this device from the takes that carry a
//            word (30.11., Beyond · Rechnen – the first trained step, a model of one's own at its smallest).
//
// Purpose:   motion.js gives every take 256 numbers with fixed weights (path 1, shape ½, where ½, both hands alike).
//            Whether the shape of a hand or its path tells two signs apart differs from person to person and from
//            vocabulary to vocabulary, and a hand that only rests in the picture should count for nothing (measured
//            on made-up hands: the same sign with the other hand resting in the picture 0.8–0.9, the same path with
//            a fist 0.97). The takes say it themselves: two takes with the same written word are the same sign.
//              labelsOf(index)   which visual carries which words (written, not heard; without the words of a series)
//              fit(examples)     six weights – per hand: path, shape, where. A kind counts by how far it tells words
//                                apart (τ², between the words) over how much it wobbles within one word (σ²):
//                                τ² / (σ² (σ² + 2τ²)) – the weight two measurements of one thing get when both are
//                                noisy; towards nothing where a kind does not tell words apart at all
//              measure(examples) every take asked against all others: how often the nearest carries the same word
//                                (first), how often one of the nearest 5 does (among) – says whether learning helped
//              learn(examples)   fit + measure before and after; the weights count only when they are not worse
//              weigh(v, weights) the vector as this device asks with it · likeness(a, b) of two such vectors
//              wordsNear(hits)   visual → text at its simplest: the words of the takes that move the same (else
//                                similar, else far), in the order of their nearest take, as shares (5 of them)
//            Nothing is kept: the weights are learned anew from the takes (milliseconds), like every table of the
//            index. They change how this device asks, not the vectors – those stay METHOD of motion.js for everyone.
//            The four steps – examples, fit, measure, use – are the ones a larger method takes too (a net over the
//            landmarks picture by picture, trained on a rented GPU: `training/`, session 13, a new echo); there only
//            fit and weigh change.
// In / out:  labelsOf(index, { whose }) → Map(key of the :v → [word]) · fit([{ v, words }]) → { weights:
//            Float32Array(6), takes, words } | null · measure(examples, weights) → { asked, first, among } ·
//            learn(examples) → { weights | null, takes, words, before, after, used } · weigh(v, weights) →
//            Float32Array(256) · likeness(a, b) → −1…1 · wordsNear([{ key, score }], labels, { floors }) →
//            [{ word, share, step }]
// Depends:   motion.js (the form of its vector), 1-model/ids.js
// Test:      tests/compute.test.mjs ("weigh")
// Limits:    fit needs ≥ 2 words with ≥ 2 takes each and ≥ 6 takes in all (LEAST), else null · a take with more than
//            3 words (MOST_WORDS) is a sentence, several signs in one movement: left out · a kind counts at most 4 ×
//            and at least ¼ of what it counted (SPAN) · few takes move the weights little: with 20 takes (TRUST) half
//            the way, with 100 five sixths · six numbers: they say which hand, and path, shape or where – not which
//            finger and not which moment of the sign (EXTEND: a weight per number from ≈ 1,000 takes on; then the
//            net) · measure asks each take against the others it was fitted on: with six numbers that flatters
//            little, a net must be measured on takes (and people) it never saw · learn: 200 takes ≈ 50 ms, 1,000
//            (the most measure asks) ≈ 1.3 s – Node 22, one core; a phone ≈ 3–5 × that · words as written and folded
//            like the index: „Apfel“ and „Äpfel“ are two · measured on made-up signs only (tests: 12 signs, 3 takes
//            each, the other hand resting in 6 of 10 – the nearest take is the same word in 75–86 % before,
//            94–100 % after); no real take yet.

import { SIZE } from './motion.js';
import { idKey } from '../1-model/ids.js';

export const NAMES = Object.freeze(['left path', 'left shape', 'left where', 'right path', 'right shape', 'right where']);
export const LEAST = 6, TRUST = 20, MOST_WORDS = 3, SPAN = 4, TOP = 5, SURE = 2;
const NUMBERS = Object.freeze([80, 32, 8, 80, 32, 8]); // how many of the 256 each kind holds (motion.js: 8 moments × 10, 4, 1 a hand)

/** Which of the six kinds the i-th number of a motion vector belongs to (motion.js: 32 a moment, 16 a hand). */
export function kindOf(i) {
  const r = i & 31, j = r & 15;
  return (r >> 4) * 3 + (j < 10 ? 0 : j < 15 ? 1 : 2);
}
const KIND = Uint8Array.from({ length: SIZE }, (_, i) => kindOf(i));
const fold = (w) => String(w).normalize('NFC').toLowerCase(); // as the index keeps a word (index.js)

/**
 * Which visual carries which words: its written context (not what Whisper heard), without the words a series holds
 * for all its takes. whose: only the takes of this person (n_…). → Map(key of the :v → [word, …]), 1…MOST_WORDS each.
 */
export function labelsOf(index, { whose = null, most = MOST_WORDS } = {}) {
  const T = index.tables, out = new Map();
  for (const c of T.chains.values()) {
    const defs = [...c.defs.values()], words = new Set();
    for (const d of defs) {
      if (d.kind !== 'x' || d.echo || !d.id) continue;
      const s = T.strands?.get(idKey(d.id)), lead = new Set(s?.lead ?? []);
      for (const w of s?.words ?? []) { const f = fold(w); if (f && !lead.has(f)) words.add(f); }
    }
    if (!words.size || words.size > most) continue;
    for (const d of defs) if (d.kind === 'v' && !d.echo && d.id && (!whose || d.id.n === whose)) out.set(idKey(d.id), [...words]);
  }
  return out;
}

/** The vector as this device asks with it: each number × the weight of its kind, one length again. No weights: as it is. */
export function weigh(v, weights = null) {
  if (!weights) return v;
  const out = new Float32Array(v.length);
  let len = 0;
  for (let i = 0; i < v.length; i++) { out[i] = v[i] * weights[KIND[i]]; len += out[i] * out[i]; }
  len = Math.sqrt(len) || 1;
  for (let i = 0; i < out.length; i++) out[i] /= len;
  return out;
}

/** How alike two vectors of one length are: 1 = the same direction. */
export function likeness(a, b) {
  let d = 0;
  for (let i = 0; i < a.length; i++) d += a[i] * b[i];
  return d;
}

/**
 * Six weights from takes that carry a word. examples: [{ v: Float32Array(256), words: [word] }] → { weights, takes
 * (how many it learned from), words (how many it told apart) } or null when there is too little to learn from.
 */
export function fit(examples) {
  const byWord = new Map();
  for (const e of examples) for (const w of new Set(e.words ?? [])) (byWord.get(w) ?? byWord.set(w, []).get(w)).push(e);
  const groups = [...byWord.values()].filter((g) => g.length >= 2);
  const N = groups.reduce((n, g) => n + g.length, 0), C = groups.length, takes = new Set(groups.flat()).size;
  if (C < 2 || takes < LEAST) return null;
  const mid = new Float64Array(SIZE), means = groups.map((g) => {
    const m = new Float64Array(SIZE);
    for (const e of g) for (let i = 0; i < SIZE; i++) m[i] += e.v[i] / g.length;
    for (let i = 0; i < SIZE; i++) mid[i] += (m[i] * g.length) / N;
    return m;
  });
  const within = new Float64Array(6), between = new Float64Array(6), energy = new Float64Array(6);
  groups.forEach((g, c) => {
    for (let i = 0; i < SIZE; i++) {
      const k = KIND[i], m = means[c][i];
      between[k] += g.length * (m - mid[i]) ** 2;
      for (const e of g) { within[k] += (e.v[i] - m) ** 2; energy[k] += e.v[i] ** 2; }
    }
  });
  const each = (N - groups.reduce((n, g) => n + g.length ** 2, 0) / N) / (C - 1); // takes a word, as the spread of the means sees it
  const raw = NAMES.map((_, k) => {
    if (energy[k] < 1e-12) return null; // never seen (a hand that was in no picture): nothing known, it stays 1
    const wobble = within[k] / (NUMBERS[k] * (N - C)), spread = between[k] / (NUMBERS[k] * (C - 1));
    if (wobble < 1e-12) return spread > 1e-12 ? Infinity : null;
    if (spread < SURE * wobble) return 0; // the words lie no further apart than chance puts them: this kind tells nothing
    const apart = (spread - wobble) / each;
    return Math.sqrt(apart / (wobble * (wobble + 2 * apart)));
  });
  // one scale: on the whole the takes weigh what they weighed (Σ weight² × energy = Σ energy over the kinds known)
  let have = 0, had = 0;
  raw.forEach((w, k) => { if (w != null && Number.isFinite(w)) { have += w * w * energy[k]; had += energy[k]; } });
  const scale = have > 0 ? Math.sqrt(had / have) : 1, trust = takes / (takes + TRUST);
  const weights = Float32Array.from(raw, (w) => {
    if (w == null) return 1;
    const clipped = Math.min(SPAN, Math.max(1 / SPAN, w === Infinity ? SPAN : w * scale));
    return Math.round(100 * clipped ** trust) / 100;
  });
  return { weights, takes, words: C };
}

/**
 * Every take asked against all the others: is the nearest one a take with the same word (first), is one of the
 * nearest TOP (among)? Only takes that have a partner are asked. → { asked, first, among } (shares 0…1)
 */
export function measure(examples, weights = null, { top = TOP, most = 1000 } = {}) {
  const all = examples.filter((e) => e.words?.length).slice(0, most), vs = all.map((e) => weigh(e.v, weights));
  const shares = (a, b) => a.words.some((w) => b.words.includes(w));
  let asked = 0, first = 0, among = 0;
  for (let i = 0; i < all.length; i++) {
    const best = []; // the nearest `top`, nearest first: [score, j]
    let partner = false;
    for (let j = 0; j < all.length; j++) {
      if (j === i) continue;
      partner ||= shares(all[i], all[j]);
      const s = likeness(vs[i], vs[j]);
      if (best.length < top || s > best.at(-1)[0]) { best.push([s, j]); best.sort((a, b) => b[0] - a[0]); if (best.length > top) best.pop(); }
    }
    if (!partner) continue;
    asked += 1;
    if (shares(all[i], all[best[0][1]])) first += 1;
    if (best.some(([, j]) => shares(all[i], all[j]))) among += 1;
  }
  return { asked, first: asked ? first / asked : 0, among: asked ? among / asked : 0 };
}

/** fit, then measure with and without: the weights are used only when the first hit is not worse (and, equal, the five). */
export function learn(examples) {
  const f = fit(examples);
  if (!f) return { weights: null, takes: 0, words: 0, before: null, after: null, used: false };
  const before = measure(examples), after = measure(examples, f.weights);
  const used = after.first > before.first || (after.first === before.first && after.among >= before.among);
  return { ...f, before, after, used };
}

/**
 * Visual → text at its simplest: the words of the nearest takes, in the order of their nearest take. hits: [{ key,
 * score }] nearest first (the take asked for not among them) · labels: labelsOf() · floors: the likenesses that count
 * as near, the strictest first (the steps of the Weite: same, similar, far) – the first one that a take with words
 * lies above decides: only takes above it speak. A word counts by its nearest take: that take's likeness above the
 * floor, split among the take's words (so the first word is the word of the nearest take – measured on made-up signs
 * that was right more often than letting all near takes vote: 94–100 % against 89–100 %).
 * → [{ word, share, step }] – at most `top`; the shares of all words found sum to 1; step 1 = from takes that move the
 * same, 2 = similar, 3 = far (how far the words can be trusted).
 */
export function wordsNear(hits, labels, { top = TOP, floors = [0.5] } = {}) {
  const speaking = hits.filter((h) => labels.get(h.key)?.length);
  const step = floors.findIndex((f) => speaking.some((h) => h.score > f));
  if (step < 0) return [];
  const floor = floors[step], best = new Map();
  for (const h of speaking) {
    if (!(h.score > floor)) continue;
    const words = labels.get(h.key), v = (h.score - floor) / words.length;
    for (const w of words) if (v > (best.get(w) ?? 0)) best.set(w, v);
  }
  const total = [...best.values()].reduce((n, v) => n + v, 0);
  return [...best].sort((x, y) => y[1] - x[1]).slice(0, top).map(([word, v]) => ({ word, share: v / total, step: step + 1 }));
}
