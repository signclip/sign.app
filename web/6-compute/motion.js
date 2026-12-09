// motion.js — a take's movement as 256 numbers: what makes "visual → visual" a question of nearness (28.11., Beyond ·
//             Rechnen: „landmarks und Vektoren in Similar als Weite für Bild“).
//
// Purpose:   the landmarks :~l of a take hold every point of hands, body and face, picture by picture. For Similar two
//            takes of the same sign must come out near, wherever the person stood and however large she was in the
//            picture. motionVector() makes one vector per take:
//              where     every point relative to the middle of the shoulders, in shoulder widths (stands left or
//                        right, near or far: the same)
//              what      per hand: wrist, thumb, index, middle and little finger tip (5 × x y) and the shape – each
//                        tip's distance from the wrist in hand sizes (4) – 16 numbers a hand with two kept free, 32 a
//                        moment; every number counted from a hand resting in front of the chest, so what every sign
//                        has (a hand, its size) counts nothing and the path counts
//              when      8 moments, evenly over the stretch in which a hand is seen (stillness before and after does
//                        not count; a slow and a quick sign of the same form come out alike)
//              path      per hand its mean position is taken out of the 8 moments: what is left is how it moves; the mean
//                        position itself stands once more, at half weight (where a sign is made counts, less than how); the
//                        shape at half weight too (measured on made-up hands: at full weight one shape made every two
//                        paths 0.88 alike)
//              length    one length for every vector (numbers around zero, as 3-index/vectors.js needs for its bits)
//            doneLandmarks() lists from the index which visual has its :~l and where that wavelet lies.
//            A first method, chosen to be simple and explainable; better ones (a trained model, sl2t) come as a new echo
//            beside it – vectors of different methods are never compared (vectors.js). What counts how much – which
//            hand, path, shape, where – a device learns from its takes with a word and applies when it asks (weigh.js).
// In / out:  motionVector(frames) → Float32Array(256) or null (no hand in any picture) · motionTrack(frames) →
//            Float32Array or null (dtw.js: every moment with a hand, for the time fitted) · METHOD = 'motion 2' (the echo
//            in the vector table) · doneLandmarks(index) → [{ key, l: { store, path } }]
// Depends:   1-model/ids.js, dtw.js
// Test:      tests/compute.test.mjs ("motion")
// Limits:    reads only pose (shoulders) and both hands of each picture: 4 s at 30 pictures ≈ 120 pictures ≈ 1 ms ·
//            needs the shoulders (pose 11, 12) in a picture, else that picture is left out · left and right hand as the
//            engine names them: a left-handed signer and a right-handed one come out apart (EXTEND: mirrored as a
//            second vector) · 8 moments: two signs that differ only inside one eighth of their time look alike ·
//            measured on made-up hands (tests): the same arc elsewhere, smaller and slower 1.00 · another path 0.66 · the
//            same arc with a fist 0.97 · the same arc with the other hand resting in the picture 0.8–0.9 – shape and a
//            resting hand are what weigh.js learns to weigh · `motion 1` (28.–30.11.) put the second hand one number
//            off whenever both hands were seen (the same arc with a resting hand: 0.38); nothing was kept under it.

import { idKey, uOf } from '../1-model/ids.js';
import { trackOf, lengthOf, WIDTH } from './dtw.js';

export const METHOD = 'motion 2', SIZE = 256, MOMENTS = 8; // 2 (30.11.): the second hand where it belongs – numbers of 1 and 2 are never compared
const TIPS = [0, 4, 8, 12, 20]; // wrist, thumb, index, middle, little finger
const SHOULDER_L = 11, SHOULDER_R = 12, MIDDLE_KNUCKLE = 9;
const NEUTRAL = Object.freeze({ x: 0, y: 1, reach: 1.5 });
const WHERE = 0.5, SHAPE = 0.5; // where a hand signs, and its shape, count half as much as how it moves // a hand resting in front of the chest: one shoulder width below the shoulders, tips 1.5 hand sizes from the wrist

const xy = (list, i, per) => ({ x: list[i * per], y: list[i * per + 1] });

/** One picture → 32 numbers (or null when the shoulders are not seen or no hand is). Each number lies around 0 when the
 * hand rests in front of the chest (NEUTRAL): what is the same in every sign (a hand is there, a hand has a size)
 * counts nothing, the path and the shape count. */
function momentOf(f) {
  if (!f?.pose || f.pose.length < 13 * 4) return null;
  const a = xy(f.pose, SHOULDER_L, 4), b = xy(f.pose, SHOULDER_R, 4);
  const mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }, width = Math.hypot(a.x - b.x, a.y - b.y);
  if (!(width > 1e-4) || (!f.left && !f.right)) return null;
  const out = new Float32Array(32);
  let o = 0;
  for (const hand of [f.left, f.right]) {
    if (hand && hand.length >= 63) {
      for (const i of TIPS) { const p = xy(hand, i, 3); out[o++] = (p.x - mid.x) / width - NEUTRAL.x; out[o++] = (p.y - mid.y) / width - NEUTRAL.y; }
      const w = xy(hand, 0, 3), k = xy(hand, MIDDLE_KNUCKLE, 3), size = Math.hypot(w.x - k.x, w.y - k.y) || 1;
      for (const i of TIPS.slice(1)) { const p = xy(hand, i, 3); out[o++] = Math.hypot(p.x - w.x, p.y - w.y) / size - NEUTRAL.reach; }
      o += 2; // room kept: 10 + 4 + 2 = 16 numbers a hand (until 30.11. one too few: with both hands seen the second lay one number off)
    } else o += 16; // no hand: 0, the same as resting
  }
  return out;
}

/** frames: as readLandmarks gives them ({ t, pose, left, right, … }) → Float32Array(256) or null */
export function motionVector(frames) {
  const seen = frames.map(momentOf).filter(Boolean);
  if (!seen.length) return null;
  const at = (m) => { const x = seen.length === 1 ? 0 : (m * (seen.length - 1)) / (MOMENTS - 1), lo = Math.floor(x), hi = Math.min(seen.length - 1, lo + 1), k = x - lo; return seen[lo].map((v, j) => v * (1 - k) + seen[hi][j] * k); }; // between two pictures: in between
  const moments = Array.from({ length: MOMENTS }, (_, m) => at(m));
  const out = new Float32Array(SIZE);
  for (let h = 0; h < 2; h++) {
    const base = 16 * h, where = new Float32Array(10);
    for (let j = 0; j < 10; j++) where[j] = moments.reduce((n, m) => n + m[base + j], 0) / MOMENTS; // where the hand is on the whole
    for (let m = 0; m < MOMENTS; m++) {
      const o = m * 32 + base;
      for (let j = 0; j < 10; j++) out[o + j] = moments[m][base + j] - where[j]; // the path: how it moves, wherever it is
      for (let j = 10; j < 15; j++) out[o + j] = SHAPE * moments[m][base + j]; // the shape
      out[o + 15] = WHERE * where[m]; // where it is (wrist, thumb, index, middle tip: x y), weighed less than the path
    }
  }
  let len = 0;
  for (const x of out) len += x * x;
  len = Math.sqrt(len) || 1;
  for (let i = 0; i < SIZE; i++) out[i] /= len; // one length for every take: near = the same direction (vectors.js alike)
  return out;
}

/**
 * frames → the take's movement as every moment with a hand (dtw.js, 32 numbers each, as here: per hand the path without
 * where it is on the whole, the shape at half weight; where the hand is left to the vector) → Float32Array or null.
 */
export function motionTrack(frames) {
  const t = trackOf(frames.map(momentOf));
  if (!t) return null;
  const n = lengthOf(t);
  for (let h = 0; h < 2; h++) {
    const base = 16 * h;
    for (let j = 0; j < 10; j++) {
      let mean = 0;
      for (let m = 0; m < n; m++) mean += t[m * WIDTH + base + j];
      mean /= n;
      for (let m = 0; m < n; m++) t[m * WIDTH + base + j] -= mean;
    }
    for (let m = 0; m < n; m++) for (let j = 10; j < 15; j++) t[m * WIDTH + base + j] *= SHAPE;
  }
  return t;
}

/**
 * Which visuals have landmarks, and where their wavelet lies: one pass over the index. → [{ key (of the :v), l: { store,
 * path }, method }] – the newest :~l of each visual (by its chain's time).
 */
export function doneLandmarks(index) {
  const T = index.tables, out = new Map();
  for (const c of T.chains.values()) for (const [, d] of c.defs) {
    if (d.kind !== 'l' || !d.echo || !d.id) continue;
    const src = [...(d.echo ?? '').matchAll(/:(v\.\d+)/g)].map((m) => c.defs.get(m[1])?.id).find(Boolean);
    if (!src) continue;
    const lies = [...(T.sharingPoints.get(uOf(d.id)) ?? [])].map((s) => ({ store: s.slice(0, s.indexOf(':')), path: s.slice(s.indexOf(':') + 1) }));
    if (!lies.length) continue;
    const key = idKey(src), had = out.get(key), when = c.head?.["'t"] ?? '';
    if (!had || String(when) > String(had.when)) out.set(key, { key, l: lies.find((x) => x.store === 'own') ?? lies[0], method: d.echo, when });
  }
  return [...out.values()].sort((a, b) => String(b.when).localeCompare(String(a.when))).map(({ when, ...rest }) => rest);
}
