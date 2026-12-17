// strands.js — the strands of a take, each free in time: cut, moved, trimmed, taken out, laid beside, brought to the front (15.12.).
//
// Purpose:   until 15.12. a cut or a join divided every strand of a take at the same moment (line.js parts). A film
//            needs each strand on its own (user 13.12.: „Strands ergänzen und verschieben“, 15.12.: „Strands beliebig wie
//            in Premiere Pro“): the picture changes while the sound runs on, a sound lies later than its picture, a
//            second picture lies behind the first. So a take may carry
//              strands = [{ kind: 'v' | 'a', parts: [{ id, from, to, at, len }] }]
//            id = the take chain a part comes from · from…to = ms inside that take's strand · at = ms inside this take
//            where the part begins · len = the whole length there (how far its edges can be drawn open again).
//            The order says who is in front: of two pictures at one moment the first strand shows; sounds sound
//            together. A take without strands is what it was: every strand the same parts, one after another (line.js
//            partsOf) – and a take whose strands lie so again is written so again (one meaning, one spelling).
//            No wavelet is rewritten: all of this is references, as a cut is. The context stays the take's own: a word
//            with a time of its own (Whisper) goes with the sound part it was said in (wordsIn).
//              strandsOf · lengthOf · nowOf            what a take holds, how long it is, what shows and sounds at a moment
//              cutStrand · moveStrand · edgeTo · slipPart · dropPart · addStrand · frontFrom   one strand changed
//              cutTakeAt · joinTakesAt                  the whole take cut or joined (free strands or not)
//              withStrands                              a take holding given strands, in the one spelling
//              partUnder                                what of a strand lies under a finger: an edge, a part, nothing
//              marksOf · snapTo · catchMove             where the mark and a moved part catch: edges, words, rests
//              restsOf · restsOfSound · restsIn        rest in a sound: where a cut falls between two words
// In / out:  every change takes a take and gives a take (the same object when nothing changed); laterBy(take) = by how
//            many ms everything moved later, because a strand was moved before the take's beginning.
// Depends:   line.js (partsOf, cutTake, joinTakes, contextTimes), level.js (levelOf: loudness on a dB scale)
// Test:      tests/strands.test.mjs
//            A take with free strands keeps `of`: the kinds it held before – plain again only with all of them.
//            A part's edges may be soft (15.12.): part.soft = [in, out] ms – softEdge sets it, showsAt and nowOf().level
//            say how much of the part shows or sounds at a moment; a cut stays hard, each side keeps its own edge.
// Limits:    any number of strands and parts · a part is ≥ MIN_PART_MS (33 ms, one frame) · a soft edge 60 ms … 3 s, kept in the
//            lines on the device, not yet written into the chain · times in whole ms (a frame at 60
//            pictures a second = 16.7 ms) · a picture without length (a photo) has no part: it stays a take of its own.

import { partsOf, cutTake, joinTakes, contextTimes, MIN_PART_MS } from './line.js';
import { levelOf } from './level.js';

/** The kinds that run in time. The context's words carry their own times. */
export const TIMED = Object.freeze(['v', 'a']);
const ORDER = ['v', 'a', 'x'];
/**
 * What a part carries beside its time (16.12., user: „Alles aus SNAP und Premiere entwickeln“), each field only where it says something:
 *   rate   its tempo: 1 = as taken, 2 = twice as fast (half as long on the line), 0.5 = half as fast · 1/16 … 16 (the browser's)
 *   gain   how loud a sound part is: 1 = as taken, 0 = silent, 2 = twice as loud · 0 and up
 *   turn   quarter turns of a picture part: 1 = 90° to the right · 0 … 3
 *   fit    a picture part's size and spot in the take window: { s, x, y } – s = 1 fills it, 0.5 = half as wide (the picture
 *          behind shows around it), 2 = twice as large (the window crops it) · x, y = its middle off the window's middle,
 *          in window widths and heights · FIT.least … FIT.most, x and y −1 … 1
 */
// 16.12. (user: „löse Beschränkungen“): only what the browser itself sets – a tempo of 1/16 … 16 (Chrome, Safari play it), a
// gain as loud as wanted (it may clip), a picture as small as a pixel or as large as wanted
export const RATE = Object.freeze({ least: 1 / 16, most: 16 });
export const GAIN_MOST = Infinity;
export const FIT = Object.freeze({ least: 0.01, most: Infinity });
export const rateOf = (p) => p?.rate ?? 1;
const lenOf = (p) => (p.to - p.from) / rateOf(p);
/** A moment of the take inside the part's own wavelet (ms) · a moment of its wavelet inside the take. */
const within = (p, ms) => p.from + (ms - p.at) * rateOf(p);
const without = (p, src) => p.at + (src - p.from) / rateOf(p);
export { within as ownAt, without as laidAt };
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
/** The fields beside the time in the one spelling: none where the part is as it was taken. */
function carried(p) {
  const out = {};
  const rate = Math.round(clamp(rateOf(p), RATE.least, RATE.most) * 10000) / 10000;
  if (rate !== 1) out.rate = rate;
  if (p.gain != null && p.gain !== 1) out.gain = Math.round(clamp(p.gain, 0, GAIN_MOST) * 100) / 100;
  const turn = (((p.turn ?? 0) % 4) + 4) % 4;
  if (turn) out.turn = turn;
  if (p.fit) {
    const f = { s: Math.round(clamp(p.fit.s ?? 1, FIT.least, FIT.most) * 100) / 100, x: Math.round(clamp(p.fit.x ?? 0, -1, 1) * 100) / 100, y: Math.round(clamp(p.fit.y ?? 0, -1, 1) * 100) / 100 };
    if (f.s !== 1 || f.x || f.y) out.fit = f;
  }
  return out;
}
const carries = (p) => Boolean(p.soft || p.rate || p.gain != null || p.turn || p.fit);
/** Where a part ends inside the take. */
export const endOf = (p) => p.at + lenOf(p);
/**
 * A soft edge (15.12., user: „Übergänge … dazu“): a part comes in over `in` ms and goes out over `out` ms – p.soft = [in, out],
 * none = hard. A sound grows louder and quieter, a picture comes out of the dark and goes into it; two sounds that lie
 * over each other on two strands, one going out while the other comes in, flow into each other.
 * SOFT: an edge under `least` ms is hard, the longest is `most` ms; both edges together are as long as the part at most.
 */
export const SOFT = Object.freeze({ least: 60, most: 3000 });
export function softOf(p) {
  const [a = 0, b = 0] = p?.soft ?? [], L = lenOf(p), k = a + b > L && a + b > 0 ? L / (a + b) : 1;
  return [a * k, b * k];
}
/** How much of a part shows or sounds at the moment ms of its take: 0 … 1. */
export function showsAt(p, ms) {
  const [a, b] = softOf(p);
  return Math.max(0, Math.min(1, a > 0 ? (ms - p.at) / a : 1, b > 0 ? (endOf(p) - ms) / b : 1));
}

/** The strands a take stands for: its own, or every timed kind with the take's parts one after another. */
export function strandsOf(take) {
  if (!take) return [];
  if (take.strands) return take.strands;
  let at = 0;
  const laid = partsOf(take).filter((p) => p.to > p.from).map((p) => { const q = { id: p.id, from: p.from, to: p.to, at, len: p.len ?? p.to }; at += lenOf(p); return q; });
  if (!laid.length) return [];
  return TIMED.filter((k) => (take.kinds ?? TIMED).includes(k)).map((kind) => ({ kind, parts: laid.map((p) => ({ ...p })) }));
}

/** How long a take is: to the end of its last part. */
export const lengthOf = (take) => (take?.strands ? Math.max(0, ...take.strands.flatMap((s) => s.parts.map(endOf))) : take?.ms ?? 0);

/** The index of the part of a strand under the moment ms, or -1 (nothing lies there). */
export const partAt = (strand, ms) => (strand?.parts ?? []).findIndex((p) => ms >= p.at && ms < endOf(p));
/**
 * What of a strand lies under a finger at the moment ms: an edge no farther than `near` ms (the nearest; where two parts
 * meet, the edge of the part the finger lies on), else the part there, else nothing. → { j, edge: 'from' | 'to' | null }
 * (j = −1: no part there – the whole strand is meant)
 */
export function partUnder(strand, ms, near = 0) {
  const parts = strand?.parts ?? [], on = partAt(strand, ms);
  let best = null;
  parts.forEach((p, j) => {
    for (const [edge, at] of [['from', p.at], ['to', endOf(p)]]) {
      const d = Math.abs(ms - at);
      if (d <= near && (!best || d < best.d || (d === best.d && j === on))) best = { j, edge, d };
    }
  });
  return best ? { j: best.j, edge: best.edge } : { j: on, edge: null };
}

const LEAD = new WeakMap();
/** By how many ms the change that gave this take moved everything later (a strand went before the beginning). */
export const laterBy = (take) => LEAD.get(take) ?? 0;

/** The parts when every strand holds the same ones, one after another from the beginning, each kind once – else null. */
function plainOf(strands) {
  if (!strands.length) return [];
  if (new Set(strands.map((s) => s.kind)).size !== strands.length) return null;
  if (strands.some((s) => s.parts.some(carries))) return null; // a soft edge, a tempo, a loudness, a turn, a size are said by a free strand only
  const key = (s) => s.parts.map((p) => `${p.id}|${p.from}|${p.to}|${p.at}`).join(',');
  if (strands.some((s) => key(s) !== key(strands[0]))) return null;
  let at = 0;
  for (const p of strands[0].parts) { if (p.at !== at) return null; at += lenOf(p); }
  return strands[0].parts.map(({ at: _at, ...p }) => p);
}

/** A part's soft edges in the one spelling: whole ms, fitted to its length, an edge under SOFT.least hard, none = no field. */
function softly(p) {
  const [a, b] = softOf({ ...p, from: Math.round(p.from), to: Math.round(p.to) }).map((x) => (x < SOFT.least ? 0 : Math.round(Math.min(x, SOFT.most))));
  return a || b ? { soft: [a, b] } : {};
}
/** One spelling: parts in order, whole ms, nothing empty, pictures before sounds, the first part at the beginning; plain again = written plain. */
function settle(take, strands) {
  let tidy = strands
    .map((s) => ({ kind: s.kind, parts: s.parts.filter((p) => lenOf(p) >= 1).map((p) => ({ id: p.id, from: Math.round(p.from), to: Math.round(p.to), at: Math.round(p.at), ...(p.len != null ? { len: p.len } : {}), ...carried(p), ...softly(p) })).sort((a, b) => a.at - b.at) }))
    .filter((s) => s.parts.length)
    .map((s, n) => ({ s, n })).sort((a, b) => ORDER.indexOf(a.s.kind) - ORDER.indexOf(b.s.kind) || a.n - b.n).map((x) => x.s); // pictures first, then sounds; among one kind as they were
  const first = Math.min(...tidy.flatMap((s) => s.parts.map((p) => p.at)));
  const lead = Number.isFinite(first) ? -first : 0;
  if (lead) tidy = tidy.map((s) => ({ kind: s.kind, parts: s.parts.map((p) => ({ ...p, at: p.at + lead })) }));
  const ms = Math.max(0, ...tidy.flatMap((s) => s.parts.map(endOf)));
  const others = (take.kinds ?? ['x']).filter((k) => !TIMED.includes(k));
  const kinds = ORDER.filter((k) => tidy.some((s) => s.kind === k) || others.includes(k));
  const { strands: _s, parts: _p, of: _o, ...rest } = take;
  // written plain only when it holds every strand it held before its strands were free (`of`: those kinds) – a take whose
  // picture was taken out stays free, so its line names the sound alone and the picture is gone from the chain too
  const of = take.of ?? TIMED.filter((k) => (take.kinds ?? TIMED).includes(k));
  const all = tidy.length === of.length && of.every((k) => tidy.some((x) => x.kind === k));
  const plain = all || !tidy.length ? plainOf(tidy) : null;
  const whole = plain?.length === 1 && plain[0].id === take.id && plain[0].from === 0 && plain[0].to === (plain[0].len ?? plain[0].to);
  const out = plain ? { ...rest, ms, kinds, ...(whole || !plain.length ? {} : { parts: plain }) } : { ...rest, ms, kinds, of, strands: tidy };
  if (lead) LEAD.set(out, lead);
  return out;
}

const copyOf = (take) => strandsOf(take).map((s) => ({ kind: s.kind, parts: s.parts.map((p) => ({ ...p })) }));
const keyOf = (take) => JSON.stringify(strandsOf(take).map((s) => [s.kind, s.parts.map((p) => [p.id, Math.round(p.from), Math.round(p.to), Math.round(p.at), ...(p.soft ?? []), JSON.stringify(carried(p))])]));
/** The take holding these strands ([{ kind, parts }]) in the one spelling; the take itself when they are what it holds already. */
export function withStrands(take, strands) {
  const out = settle(take, strands.map((s) => ({ kind: s.kind, parts: s.parts.map((p) => ({ ...p })) })));
  return keyOf(out) === keyOf(take) ? take : out;
}
/** A change of the strands: fn works on a copy and returns false when nothing changes. */
function edit(take, fn) {
  const strands = copyOf(take);
  return fn(strands) === false ? take : settle(take, strands);
}
const divide = (s, j, ms) => { // the cut is hard: the left piece keeps how the part came in, the right one how it went out
  const p = s.parts[j], src = within(p, ms), [a, b] = p.soft ?? [0, 0];
  s.parts.splice(j, 1, { ...p, to: src, ...(p.soft ? { soft: [a, 0] } : {}) }, { ...p, from: src, at: ms, ...(p.soft ? { soft: [0, b] } : {}) });
};

/** Strand i cut at ms: the part there becomes two, every other strand stays whole. Nearer an edge than one frame (33 ms): nothing. */
export function cutStrand(take, i, ms) {
  return edit(take, (strands) => {
    const s = strands[i], j = partAt(s, ms);
    if (j < 0 || ms - s.parts[j].at < MIN_PART_MS || endOf(s.parts[j]) - ms < MIN_PART_MS) return false;
    divide(s, j, ms);
    return true;
  });
}

/**
 * An edge of the part of strand i that lies at ms made soft over len ms (under SOFT.least = hard again). side 'in' | 'out';
 * none: the edge nearer to ms. As long as the part's length leaves after its other soft edge, SOFT.most at most.
 */
export function softEdge(take, i, ms, len, side = null) {
  return edit(take, (strands) => {
    const s = strands[i], j = s ? partAt(s, ms) : -1;
    if (j < 0) return false;
    const p = s.parts[j], at = side ?? (ms - p.at <= endOf(p) - ms ? 'in' : 'out'), [a, b] = softOf(p);
    const to = len < SOFT.least ? 0 : Math.round(Math.min(len, SOFT.most, lenOf(p) - (at === 'in' ? b : a)));
    const next = at === 'in' ? [to < SOFT.least ? 0 : to, Math.round(b)] : [Math.round(a), to < SOFT.least ? 0 : to];
    if (next[0] === Math.round(a) && next[1] === Math.round(b)) return false;
    s.parts[j] = { ...p, soft: next };
    return true;
  });
}

/**
 * What follows keeps together (16.12.): part j of strand i grew or shrank at its end (from `was` to its end now). In its own
 * strand the next part is pushed as far as it would be run over – and with it everything of every strand that begins at
 * that next part's beginning or later, and the bounds of a line's takes from there on. Shrunk, and the next part began
 * where this one ended: everything from there comes as much closer as no strand's staying part is run over.
 * → the take's bounds as they lie now (or null).
 */
function follow(strands, bounds, i, j, was) {
  const s = strands[i], p = s.parts[j], end = endOf(p), next = s.parts[j + 1];
  if (!next) return bounds ?? null;
  const from = next.at, grew = end > was;
  let by = 0;
  if (grew) by = Math.max(0, end - from);
  else if (Math.abs(from - was) <= 1) { // it touched: closer, as far as every strand lets it
    by = end - from;
    for (const x of strands) {
      const stay = x.parts.filter((q) => q.at < from - 0.5), go = x.parts.filter((q) => q.at >= from - 0.5);
      if (go.length && stay.length) by = Math.max(by, Math.max(...stay.map(endOf)) - Math.min(...go.map((q) => q.at)));
    }
    by = Math.min(0, by);
  }
  if (!by) return bounds ?? null;
  for (const x of strands) for (const q of x.parts) if (q !== p && q.at >= from - 0.5) q.at += by;
  return bounds ? bounds.map((b, n) => (n && b >= from - 0.5 ? b + by : b)) : null;
}
/** A change that lets what follows keep together: fn(strands) → [i, j, was] of the part that changed its end, or false. */
function editFollowed(take, fn) {
  const strands = copyOf(take), hit = fn(strands);
  if (hit === false) return take;
  const bounds = follow(strands, take.bounds ?? null, ...hit), out = settle(take, strands);
  return bounds && out !== take ? { ...out, bounds: bounds.map((b) => Math.round(b)) } : out;
}

/**
 * The whole take shortened from one side, every strand alike (16.12., user: „Bei breitem Button halten und ziehen kann ich
 * den gesamten Take mit allen Strands von beiden Seiten kürzen“): side 'from' = what lies before ms goes, 'to' = what lies
 * after ms. A part reaching over ms keeps its piece on the staying side, hard there. At least MIN_PART_MS stays.
 */
export function trimTake(take, side, ms) {
  const L = lengthOf(take), at = Math.round(side === 'from' ? clamp(ms, 0, L - MIN_PART_MS) : clamp(ms, MIN_PART_MS, L));
  if ((side === 'from' && at <= 0) || (side === 'to' && at >= L)) return take;
  return edit(take, (strands) => {
    for (const s of strands) s.parts = s.parts.flatMap((p) => {
      const a = p.at, b = endOf(p), soft = p.soft ?? null;
      if (side === 'from') {
        if (b <= at) return [];
        return a >= at ? [p] : [{ ...p, from: within(p, at), at, ...(soft ? { soft: [0, soft[1]] } : {}) }];
      }
      if (a >= at) return [];
      return b <= at ? [p] : [{ ...p, to: within(p, at), ...(soft ? { soft: [soft[0], 0] } : {}) }];
    });
    return true;
  });
}

/**
 * The tempo of the part of strand i at ms: rate 1 = as taken, 2 = twice as fast, 0.5 = half as fast (RATE.least … RATE.most).
 * It keeps its beginning; what follows keeps together (follow).
 */
export function tempoPart(take, i, ms, rate) {
  return editFollowed(take, (strands) => {
    const s = strands[i], j = s ? partAt(s, ms) : -1, p = s?.parts[j];
    if (!p) return false;
    const to = Math.round(clamp(rate, RATE.least, RATE.most) * 10000) / 10000, was = endOf(p);
    if (to === rateOf(p) || (p.to - p.from) / to < MIN_PART_MS) return false;
    s.parts[j] = { ...p, rate: to };
    return [i, j, was];
  });
}
/** The same by its length on the line: the part of strand i at ms laid over `len` ms – longer = slower, shorter = faster. */
export function stretchPart(take, i, ms, len) {
  const s = strandsOf(take)[i], j = s ? partAt(s, ms) : -1, p = s?.parts[j];
  return p && len > 0 ? tempoPart(take, i, ms, (p.to - p.from) / len) : take;
}

/** How loud the sound part of strand i at ms is: 1 = as taken, 0 = silent, up to GAIN_MOST. */
export function loudPart(take, i, ms, gain) {
  return edit(take, (strands) => {
    const s = strands[i], j = s ? partAt(s, ms) : -1, p = s?.parts[j];
    if (!p || s.kind !== 'a') return false;
    const to = Math.round(clamp(gain, 0, GAIN_MOST) * 100) / 100;
    if (to === (p.gain ?? 1)) return false;
    s.parts[j] = { ...p, gain: to };
    return true;
  });
}

/** The picture part of strand i at ms turned by quarter turns (1 = 90° to the right). */
export function turnPart(take, i, ms, by = 1) {
  return edit(take, (strands) => {
    const s = strands[i], j = s ? partAt(s, ms) : -1, p = s?.parts[j];
    if (!p || s.kind !== 'v' || !(by % 4)) return false;
    s.parts[j] = { ...p, turn: ((((p.turn ?? 0) + by) % 4) + 4) % 4 };
    return true;
  });
}

/** The size and spot of the picture part of strand i at ms in the take window: fit { s, x, y } (see above); null = it fills the window again. */
export function fitPart(take, i, ms, fit) {
  return edit(take, (strands) => {
    const s = strands[i], j = s ? partAt(s, ms) : -1, p = s?.parts[j];
    if (!p || s.kind !== 'v') return false;
    const was = JSON.stringify(carried(p).fit ?? null), to = carried({ fit: fit ?? undefined }).fit ?? null;
    if (JSON.stringify(to) === was) return false;
    const { fit: _f, ...rest } = p;
    s.parts[j] = to ? { ...rest, fit: to } : rest;
    return true;
  });
}

/** The part of strand i at ms once more, right after itself (by reference to the same wavelet); what follows keeps together. */
export function doublePart(take, i, ms) {
  return editFollowed(take, (strands) => {
    const s = strands[i], j = s ? partAt(s, ms) : -1, p = s?.parts[j];
    if (!p) return false;
    const was = endOf(p);
    s.parts.splice(j + 1, 0, { ...p, at: was, ...(p.soft ? { soft: [...p.soft] } : {}) }); // the copy stands where the part ended
    return [i, j + 1, was]; // as if a part ending there had grown to the copy's end: what came after is pushed
  });
}

/**
 * Strand i moved by `by` ms against the others (+ = later). ms given: only its part under that moment, as far as its
 * neighbours in the strand let it; no ms: the whole strand. Moved before the beginning, everything else lies later
 * instead (laterBy says by how much).
 */
export function moveStrand(take, i, by, ms = null) {
  return edit(take, (strands) => {
    const s = strands[i], j = ms == null ? -1 : partAt(s, ms);
    if (!s || (ms != null && j < 0)) return false;
    let d = Math.round(by);
    if (j >= 0) {
      const p = s.parts[j], before = s.parts[j - 1], after = s.parts[j + 1];
      if (before) d = Math.max(d, endOf(before) - p.at);
      if (after) d = Math.min(d, after.at - endOf(p));
    }
    if (!d) return false;
    for (const p of j >= 0 ? [s.parts[j]] : s.parts) p.at += d;
    return true;
  });
}

/**
 * An edge of part j of strand i drawn to the moment `to`: side 'from' = its beginning, 'to' = its end. As far as the
 * wavelet reaches (0 … len), its neighbours let it, and it keeps 200 ms.
 */
export function edgeTo(take, i, j, side, to) {
  return edit(take, (strands) => {
    const s = strands[i], p = s?.parts[j];
    if (!p) return false;
    const before = s.parts[j - 1], after = s.parts[j + 1];
    if (side === 'from') {
      const least = Math.max(without(p, 0), before ? endOf(before) : -Infinity), most = endOf(p) - MIN_PART_MS;
      const at = Math.round(Math.max(least, Math.min(most, to)));
      if (at === p.at) return false;
      p.from = Math.max(0, within(p, at)); p.at = at;
    } else {
      const most = Math.min(p.len != null ? without(p, p.len) : Infinity, after ? after.at : Infinity), least = p.at + MIN_PART_MS;
      const end = Math.round(Math.max(least, Math.min(most, to)));
      if (end === Math.round(endOf(p))) return false;
      p.to = within(p, end);
    }
    return true;
  });
}

/** The part of strand i under ms keeps where it lies and shows `by` ms later of its wavelet (as far as that reaches). */
export function slipPart(take, i, ms, by) {
  return edit(take, (strands) => {
    const s = strands[i], j = partAt(s, ms), p = s?.parts[j];
    if (!p) return false;
    const d = Math.round(Math.max(-p.from, Math.min(p.len != null ? p.len - p.to : 0, by * rateOf(p))));
    if (!d) return false;
    p.from += d; p.to += d;
    return true;
  });
}

/** The part of strand i under ms goes. close: what follows in that strand moves up by its length. The last part = the strand goes. */
export function dropPart(take, i, ms, { close = false } = {}) {
  return edit(take, (strands) => {
    const s = strands[i], j = partAt(s, ms);
    if (j < 0) return false;
    const [gone] = s.parts.splice(j, 1);
    if (close) for (const p of s.parts.slice(j)) p.at -= lenOf(gone);
    return true;
  });
}

/** A further strand of a kind, behind those that are there: one part { id, from, to, len } lying at `at`. */
export function addStrand(take, kind, part, at = 0) {
  if (!TIMED.includes(kind) || !(part?.to > part?.from)) return take;
  return edit(take, (strands) => { strands.push({ kind, parts: [{ id: part.id, from: part.from, to: part.to, at: Math.max(0, at), len: part.len ?? part.to }] }); return true; });
}

/**
 * Strand i shows from ms on (a second picture behind the first): it and the first strand of its kind exchange what
 * lies from ms on, both cut there. Tapped again further on, they exchange back. An edge nearer than `near` ms is the moment
 * (the caller gives what 14 px are at its scale; one frame when it gives nothing).
 */
export function frontFrom(take, i, ms, near = MIN_PART_MS) {
  return edit(take, (strands) => {
    const s = strands[i], f = strands.findIndex((x) => x.kind === s?.kind);
    if (!s || f < 0 || f === i) return false;
    const edges = [strands[f], s].flatMap((x) => x.parts.flatMap((p) => [p.at, endOf(p)])).filter((e) => Math.abs(e - ms) < near).sort((a, b) => Math.abs(a - ms) - Math.abs(b - ms));
    const at = edges[0] ?? ms;
    for (const x of [strands[f], s]) { const j = partAt(x, at); if (j >= 0 && at > x.parts[j].at) divide(x, j, at); }
    const head = (x) => x.parts.filter((p) => p.at < at), tail = (x) => x.parts.filter((p) => p.at >= at);
    if (!tail(s).length && !tail(strands[f]).length) return false;
    [strands[f].parts, s.parts] = [[...head(strands[f]), ...tail(s)], [...head(s), ...tail(strands[f])]];
    return true;
  });
}

/**
 * What shows and sounds at ms: v = the first strand of pictures with a part there (in front) · vs = every picture part
 * there, front first (the one behind shows where the one in front is soft, small or beside it) · a = every sound part there ·
 * each { i, j, id, at (ms inside its wavelet), until, level 0 … 1, rate, gain, turn, fit } · until = the moment anything
 * begins or ends next (≤ the take's length).
 */
export function nowOf(take, ms) {
  let v = null, until = lengthOf(take);
  const a = [], vs = [];
  strandsOf(take).forEach((s, i) => s.parts.forEach((p, j) => {
    if (ms >= p.at && ms < endOf(p)) {
      const hit = { i, j, id: p.id, at: within(p, ms), until: endOf(p), level: showsAt(p, ms), rate: rateOf(p), gain: p.gain ?? 1, turn: p.turn ?? 0, fit: p.fit ?? null }; // level: how much of it shows or sounds there (its soft edges)
      if (s.kind === 'v') { v ??= hit; vs.push(hit); } else a.push(hit);
      until = Math.min(until, endOf(p));
    } else if (p.at > ms) until = Math.min(until, p.at);
  }));
  return { v, vs, a, until: Math.max(ms, until) };
}

/** A free take divided at ms into two, every strand at that moment (the cut of the whole take). → [left, right] or null */
function cutFree(take, ms) {
  const L = lengthOf(take);
  if (ms < MIN_PART_MS || L - ms < MIN_PART_MS) return null;
  const strands = copyOf(take);
  for (const s of strands) { const j = partAt(s, ms); if (j >= 0 && ms > s.parts[j].at) divide(s, j, ms); }
  const side = (keep, shift) => strands.map((s) => ({ kind: s.kind, parts: s.parts.filter(keep).map((p) => ({ ...p, at: p.at - shift })) }));
  return [settle({ ...take, id: `${take.id}<` }, side((p) => p.at < ms, 0)), settle({ ...take, id: `${take.id}>`, thumb: null }, side((p) => p.at >= ms, ms))];
}

/** Two takes as one, b after a: the first strand of each kind goes on in b's first of that kind, the next in the next. */
function joinFree(a, b) {
  const out = copyOf(a), L = lengthOf(a), met = new Set();
  for (const s of copyOf(b)) {
    const later = s.parts.map((p) => ({ ...p, at: p.at + L }));
    const k = out.findIndex((x, n) => x.kind === s.kind && !met.has(n));
    if (k >= 0) { out[k].parts.push(...later); met.add(k); } else { out.push({ kind: s.kind, parts: later }); met.add(out.length - 1); }
  }
  const heard = [a.heard, b.heard].filter(Boolean).join(' ') || undefined;
  return settle({ ...a, id: `${a.id}+${b.id}`, kinds: [...new Set([...(a.kinds ?? []), ...(b.kinds ?? [])])], context: [a.context, b.context].filter(Boolean).join(' '), heard }, out);
}

/** Cut take i of line n at ms, whatever its strands are (line.js cutTake for a take without free strands). → lines */
export function cutTakeAt(lines, n, i, ms) {
  const take = lines[n]?.takes[i];
  if (!take?.strands) return cutTake(lines, n, i, ms);
  const halves = cutFree(take, ms);
  return halves ? lines.map((l, j) => (j !== n ? l : { ...l, takes: [...l.takes.slice(0, i), ...halves, ...l.takes.slice(i + 1)] })) : lines;
}

/** Join take i with take i + 1 of line n, whatever their strands are (line.js joinTakes for two takes without free strands). → lines */
export function joinTakesAt(lines, n, i) {
  const a = lines[n]?.takes[i], b = lines[n]?.takes[i + 1];
  if (!a || !b) return lines;
  if (!a.strands && !b.strands) return joinTakes(lines, n, i);
  const one = joinFree(a, b);
  return lines.map((l, j) => (j !== n ? l : { ...l, takes: [...l.takes.slice(0, i), one, ...l.takes.slice(i + 2)] }));
}

/** Take i of line n as it is now. → lines */
export const withTake = (lines, n, i, take) => (lines[n]?.takes[i] === take ? lines : lines.map((l, j) => (j !== n ? l : { ...l, takes: l.takes.map((x, k) => (k === i ? take : x)) })));

/**
 * The words of a take in its own time: [{ text, from, to }] (from null = the whole take). A word with a time (said
 * into the sound, heard by Whisper) lies where the sound part it was said in lies; its sound cut away, it is gone.
 */
export function wordsIn(take) {
  if (take?.words) return take.words; // a line as one clip (line-clip.js) brings the words of its takes, each where its take lies
  const all = [...contextTimes(take?.context ?? ''), ...contextTimes(take?.heard ?? '')];
  if (!take?.strands) return all; // every strand the same parts: the words stand as they were written
  const sound = strandsOf(take).filter((s) => s.kind === 'a').flatMap((s) => s.parts);
  return all.flatMap((w) => {
    if (w.from == null) return [w];
    const p = sound.find((q) => w.from >= q.from && w.from < q.to);
    return p ? [{ text: w.text, from: without(p, w.from), to: Math.min(endOf(p), without(p, w.to ?? w.from)) }] : [];
  });
}

/** Where the mark catches: the beginning, the end, every edge of a part, every word's beginning and end, every rest given. → ms, in order */
export function marksOf(take, { rests = [] } = {}) {
  const L = lengthOf(take), out = new Set([0, L]);
  for (const s of strandsOf(take)) for (const p of s.parts) { out.add(p.at); out.add(endOf(p)); }
  for (const w of wordsIn(take)) if (w.from != null) { out.add(Math.round(w.from)); out.add(Math.round(w.to ?? w.from)); }
  for (const r of rests) out.add(Math.round(r));
  return [...out].filter((x) => x >= 0 && x <= L).sort((a, b) => a - b);
}

/**
 * A move that catches: `by`, or – no farther than `within` ms from it – the move that lets an edge of what moves meet
 * an edge of another strand or the take's beginning, or brings it back where it lay (0). ms as in moveStrand.
 */
export function catchMove(take, i, by, ms = null, within = 0) {
  const strands = strandsOf(take), s = strands[i];
  if (!s || !(within > 0)) return by;
  const j = ms == null ? -1 : partAt(s, ms);
  const edges = (j >= 0 ? [s.parts[j]] : s.parts).flatMap((p) => [p.at, endOf(p)]);
  const marks = [0, ...strands.flatMap((x, n) => (n === i ? [] : x.parts.flatMap((p) => [p.at, endOf(p)])))];
  let best = by, far = within;
  for (const to of [0, ...edges.flatMap((e) => marks.map((m) => m - e))]) { const d = Math.abs(to - by); if (d <= far) { far = d; best = to; } }
  return best;
}

/** The nearest mark no farther than `within` ms, else ms itself. */
export function snapTo(ms, marks, within) {
  let best = ms, far = within;
  for (const m of marks) { const d = Math.abs(m - ms); if (d <= far) { far = d; best = m; } }
  return best;
}

/**
 * Rest in a sound: levels = its loudness 0…1, one value every `step` ms. A stretch quieter than `floor` for at least
 * `least` ms is a rest; its middle is where a cut falls between two words or two signs. → ms, in order
 */
export function restsOf(levels, { step = 20, floor = 0.05, least = 200 } = {}) {
  const out = [];
  let from = -1;
  for (let k = 0; k <= levels.length; k++) {
    const quiet = k < levels.length && levels[k] < floor;
    if (quiet && from < 0) from = k;
    if (!quiet && from >= 0) { if ((k - from) * step >= least && from > 0 && k < levels.length) out.push(Math.round(((from + k) / 2) * step)); from = -1; }
  }
  return out;
}

/** The loudness of a sound, one value 0…1 every `step` ms (level.js: −60 dB = 0, −12 dB = 1). samples: one channel, −1…1. */
export function levelsOf(samples, rate, step = 20) {
  const n = Math.max(1, Math.round((rate * step) / 1000)), out = [];
  for (let o = 0; o + n <= samples.length; o += n) {
    let sum = 0;
    for (let k = o; k < o + n; k++) sum += samples[k] * samples[k];
    out.push(levelOf(Math.sqrt(sum / n)));
  }
  return out;
}

/**
 * The rests of a sound, by its own loud and quiet: its quiet = the level 10 % of it lie under, its loud = the level
 * 90 % lie under; quieter than 30 % of the way from quiet to loud for ≥ 200 ms = a rest. A sound that is even all
 * through (loud − quiet < 0.15) has none. → ms inside the sound, in order
 */
export function restsOfSound(samples, rate) {
  const levels = levelsOf(samples, rate), sorted = [...levels].sort((a, b) => a - b);
  if (!sorted.length) return [];
  const lo = sorted[Math.floor(sorted.length * 0.1)], hi = sorted[Math.floor(sorted.length * 0.9)];
  return hi - lo < 0.15 ? [] : restsOf(levels, { step: 20, floor: lo + 0.3 * (hi - lo), least: 200 });
}

/** The rests of a take: those of its sound wavelets (bySource: { take chain: [ms] }), each where its sound part lies. → ms, in order */
export function restsIn(take, bySource = {}) {
  return strandsOf(take).filter((s) => s.kind === 'a')
    .flatMap((s) => s.parts.flatMap((p) => (bySource[p.id] ?? []).filter((r) => r > p.from && r < p.to).map((r) => without(p, r))))
    .sort((a, b) => a - b);
}
