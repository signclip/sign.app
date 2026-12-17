// line-clip.js — a whole line as one clip (15.12.): its takes one after another as one take with free strands, and back.
//
// Purpose:   the user (15.12.): „wenn ich Line markiert habe und Button breit die gesamte Line darin“. A chosen line opens
//            in the wide button as one clip. What the clip knows of a take (strands.js) it then does across the line: a
//            sound moved under the next take, a picture laid over two of them, one sound taken beside the whole line.
//            This file makes the one take out of the line (lineTake) and brings what was changed there back into the
//            line's takes (takesBack): every take keeps its span and holds of every strand what lies in its span.
// In / out:  lineTake(line) → { id 'line:…', ms, kinds, strands, bounds, words, sensesAt, line: true } – the same object while the line is the same ·
//            sensesAt[n] = { dune, who, t } of take n (17.12.): where it was taken, who is in it, when, along bounds
//            takesBack(line, take) → the line's takes, each the same object where nothing of it changed
//            takeAt(line, ms) → { i, ms }: the take a moment of the clip falls into, and that moment inside it
// Depends:   strands.js
// Test:      tests/line-clip.test.mjs
// Limits:    takes with a length lie in the clip; one without (a picture, a result still unknown) stays where it stands on the line, 0 ms wide ·
//            strand k of a kind in a take lies on row k of that kind in the clip · a line of 200 takes = 200 parts per row,
//            made in < 1 ms · a part cut by a take's edge may be shorter than 200 ms (the edge is not a cut by hand)

import { strandsOf, lengthOf, endOf, laterBy, withStrands, wordsIn, TIMED, ownAt } from './strands.js';

const made = new WeakMap(); // line → its clip: the same line gives the same take (the player and the marks know it by that)

/** The line as one take: the strands of its takes one after another; bounds[n] = where take n begins (bounds[takes] = the end). */
export function lineTake(line) {
  if (!line) return null;
  const have = made.get(line);
  if (have) return have;
  const rows = { v: [], a: [] }, bounds = [0], words = [], kinds = new Set();
  (line.takes ?? []).forEach((t, n) => {
    const off = bounds[n], len = lengthOf(t), count = { v: 0, a: 0 };
    for (const s of strandsOf(t)) {
      const k = count[s.kind]++;
      (rows[s.kind][k] ??= { kind: s.kind, parts: [] }).parts.push(...s.parts.map((p) => ({ ...p, at: p.at + off })));
    }
    for (const k of t.kinds ?? []) kinds.add(k);
    if (len > 0) {
      const all = (t.kinds ?? ['x']).includes('x') ? wordsIn(t) : [], whole = all.filter((w) => w.from == null).map((w) => w.text).join(' ');
      if (whole) words.push({ text: whole, from: off, to: off + len }); // written for the whole take: along its span
      for (const w of all) if (w.from != null) words.push({ text: w.text, from: off + w.from, to: off + (w.to ?? w.from) });
    }
    bounds.push(off + len);
  });
  const strands = [...rows.v, ...rows.a].filter(Boolean);
  // the further :x strands (16.12., x-strands.js): row k of the clip = the k-th of every take, its spans where the take lies
  const xs = [];
  line.takes.forEach((t, n) => (t.xs ?? []).forEach((r, k) => { (xs[k] ??= []).push(...r.map((s) => ({ ...s, from: s.from + bounds[n], to: s.to + bounds[n] }))); }));
  for (let k = 0; k < xs.length; k++) xs[k] ??= [];
  const sensesAt = line.takes.map((t) => ({ dune: t.dune ?? null, who: t.who ?? null, t: t.t ?? null })); // the senses of each take, where bounds lay it: dune, who, the moment it was made (17.12.)
  const take = { id: `line:${line.id ?? ''}`, t: line.takes?.[0]?.t ?? 0, ms: bounds.at(-1), kinds: ['v', 'a', 'x'].filter((k) => kinds.has(k)), strands, bounds, words, sensesAt, line: true, ...(xs.length ? { xs } : {}) };
  made.set(line, take);
  return take;
}

/** The take of the line a moment of the clip falls into, and the moment inside it; past the end: the last take with a length, at its end. */
export function takeAt(line, ms) {
  const { bounds } = lineTake(line), n = line.takes.length;
  let last = -1;
  for (let i = 0; i < n; i++) {
    if (bounds[i + 1] <= bounds[i]) continue;
    last = i;
    if (ms < bounds[i + 1]) return { i, ms: Math.max(0, ms - bounds[i]) };
  }
  return last < 0 ? { i: -1, ms: 0 } : { i: last, ms: bounds[last + 1] - bounds[last] };
}

/**
 * The clip as it was changed (strands.js on lineTake(line)), back in the line: take n keeps its span bounds[n] … bounds[n+1]
 * and holds of every row what lies in it – a part reaching over an edge is divided there, each side by reference to the
 * same wavelet. Moved before the beginning (laterBy): the first take grows to the front. Past the end: the last take grows.
 */
export function takesBack(line, take) {
  // the clip's own bounds where a change moved them (16.12., strands.js follow: a part slower, faster or once more – what follows keeps together)
  const base = lineTake(line), lead = laterBy(take), own = take.bounds?.length === base.bounds.length ? take.bounds : base.bounds, bounds = own.map((b, n) => (n ? b + lead : 0));
  const rows = strandsOf(take), end = Math.max(lengthOf(take), bounds.at(-1));
  let last = -1;
  line.takes.forEach((_, n) => { if (base.bounds[n + 1] > base.bounds[n]) last = n; });
  return line.takes.map((t, n) => {
    if (!(base.bounds[n + 1] > base.bounds[n])) return t; // it has no length: as it was
    const from = bounds[n], to = n === last ? end : bounds[n + 1];
    const mine = rows.map((r) => ({ kind: r.kind, parts: r.parts.flatMap((p) => {
      const a = Math.max(p.at, from), b = Math.min(endOf(p), to);
      const soft = p.soft ? { soft: [a > p.at ? 0 : p.soft[0], b < endOf(p) ? 0 : p.soft[1]] } : {}; // divided at a take's edge: hard there
      return b - a >= 1 ? [{ ...p, from: ownAt(p, a), to: ownAt(p, b), at: a - from, ...soft }] : [];
    }) })).filter((r) => r.parts.length && TIMED.includes(r.kind));
    // its further :x strands: each span lies in the take where it begins, as far as that take reaches
    const xs = (take.xs ?? []).map((r) => r.filter((s) => s.from >= from - 0.5 && s.from < to).map((s) => ({ ...s, from: Math.round(s.from - from), to: Math.round(Math.min(s.to, to) - from) })));
    const back = withStrands(t, mine), had = JSON.stringify(t.xs ?? []), now = xs.some((r) => r.length) || (take.xs ?? []).length ? xs : [];
    if (JSON.stringify(now) === had) return back;
    const { xs: _x, ...rest } = back;
    return now.length ? { ...rest, xs: now } : rest;
  });
}
