// x-strands.js — more :x strands on a take: each a row of spans in time, each span with what is written for it.
//
// Purpose:   the user (16.12.): „Wie zusätzlich :x schreiben? Wie Bereiche … markieren in Video wie in Elan die dann füllen“
//            · „Neue strands dazu mehrere :a :v :x …“. Beside its context (take.context, the words said or typed, with
//            't( ) where they have a time) a take may hold further :x strands: take.xs = [[{ from, to, text }], …]. A span
//            is marked from a moment to a moment and then filled – as an annotation on an ELAN tier (1-model/eaf.js).
//            The first further strand is called :x.2, then :x.3 (as a second picture is :v.2).
// In / out:  xsOf(take) · addX(take) · dropX(take, k) · spanAt(take, k, ms) → j | -1 · spanAdd(take, k, from, to) →
//            { take, j } · spanText(take, k, j, text) · spanDrop(take, k, j) · spanEdge(take, k, j, side, ms) ·
//            xsFrom(tiers) → xs (from 1-model/eaf.js fromEaf: every tier a strand) · every change gives a new take, the
//            same one when nothing changed · overAt(take, ms) → [text] what is written at that moment, shown over the
//            picture (player.js) and in the film (film.js): the words of the :x row first, then each further strand
// Depends:   strands.js (lengthOf, wordsIn)
// Test:      tests/x-strands.test.mjs
// Limits:    as many further strands as wanted · a span ≥ MIN_SPAN (33 ms, one frame; a tap is told by the finger's way, swipe.js TAP_PX 10 px), inside the take, never over another span of its
//            strand · kept in the lines on the device; written into the chain: ahead (TODO line · gestures)

import { lengthOf, wordsIn } from './strands.js';

export const MOST = Infinity, MIN_SPAN = 33; // as many :x strands as wanted (16.12., „löse Beschränkungen“) · a span ≥ one frame (17.12.; was 100 ms)
/** A word with a beginning and without an end stands this long over the picture (ms). */
const WORD_MS = 500;
export const xsOf = (take) => take?.xs ?? [];
const set = (take, xs) => (xs.length ? { ...take, xs } : (({ xs: _x, ...rest }) => rest)(take));
const sorted = (spans) => [...spans].sort((a, b) => a.from - b.from);

/** One more :x strand, empty. */
export const addX = (take) => (xsOf(take).length >= MOST ? take : { ...take, xs: [...xsOf(take), []] });
/** Strand k gone, with all its spans. */
export const dropX = (take, k) => (xsOf(take)[k] ? set(take, xsOf(take).filter((_, n) => n !== k)) : take);
/** The span of strand k at ms, or -1. */
export const spanAt = (take, k, ms) => (xsOf(take)[k] ?? []).findIndex((s) => ms >= s.from && ms < s.to);

/** A span marked from `from` to `to` (either order) on strand k: as far as the take and its neighbours let it. → { take, j } (j = -1: no room) */
export function spanAdd(take, k, from, to) {
  const row = xsOf(take)[k];
  if (!row) return { take, j: -1 };
  const L = lengthOf(take), a0 = Math.max(0, Math.min(from, to)), b0 = Math.min(L, Math.max(from, to));
  const before = row.filter((s) => s.to <= a0 + 0.5).reduce((m, s) => Math.max(m, s.to), 0);
  const after = row.filter((s) => s.from >= a0 - 0.5).reduce((m, s) => Math.min(m, s.from), L);
  if (row.some((s) => a0 >= s.from && a0 < s.to)) return { take, j: -1 }; // it begins inside a span
  const a = Math.round(Math.max(a0, before)), b = Math.round(Math.min(b0, after));
  if (b - a < MIN_SPAN) return { take, j: -1 };
  const next = sorted([...row, { from: a, to: b, text: '' }]);
  return { take: set(take, xsOf(take).map((r, n) => (n === k ? next : r))), j: next.findIndex((s) => s.from === a) };
}
/** What span j of strand k says. */
export function spanText(take, k, j, text) {
  const row = xsOf(take)[k], s = row?.[j], t = String(text ?? '').trim();
  if (!s || s.text === t) return take;
  return set(take, xsOf(take).map((r, n) => (n === k ? r.map((x, i) => (i === j ? { ...x, text: t } : x)) : r)));
}
/** Span j of strand k gone. */
export function spanDrop(take, k, j) {
  const row = xsOf(take)[k];
  if (!row?.[j]) return take;
  return set(take, xsOf(take).map((r, n) => (n === k ? r.filter((_, i) => i !== j) : r)));
}
/** An edge of span j drawn to ms ('from' | 'to'): as far as its neighbours let it, MIN_SPAN at least. */
export function spanEdge(take, k, j, side, ms) {
  const row = xsOf(take)[k], s = row?.[j];
  if (!s) return take;
  const lo = side === 'from' ? (row[j - 1]?.to ?? 0) : s.from + MIN_SPAN, hi = side === 'from' ? s.to - MIN_SPAN : (row[j + 1]?.from ?? lengthOf(take));
  const to = Math.round(Math.max(lo, Math.min(hi, ms)));
  if (to === s[side]) return take;
  return set(take, xsOf(take).map((r, n) => (n === k ? r.map((x, i) => (i === j ? { ...x, [side]: to } : x)) : r)));
}
/** ELAN's tiers (1-model/eaf.js fromEaf) as further :x strands: every tier one strand, what overlaps on it moved to one more. */
export function xsFrom(tiers) {
  const out = [];
  for (const t of tiers) {
    const rows = [];
    for (const a of sorted(t.annotations.filter((x) => x.to - x.from >= 1).map((x) => ({ from: Math.round(x.from), to: Math.round(x.to), text: x.text })))) {
      const free = rows.find((r) => r.at(-1).to <= a.from);
      if (free) free.push(a); else rows.push([a]);
    }
    out.push(...(rows.length ? rows : [[]]));
  }
  return out;
}

/**
 * What is written at the moment ms, as text over the picture (17.12., Snap „text over the picture“): one line for the
 * words of the :x row that stand there (said or typed with a time), then one line for each further strand whose span
 * holds ms. Words of the whole take (without a time) are its context and stay off the picture. → [text], top first
 */
export function overAt(take, ms) {
  const said = wordsIn(take).filter((w) => w.from != null && ms >= w.from && ms < Math.max(w.to ?? w.from, w.from + WORD_MS)).map((w) => w.text).join(' ').trim();
  const spans = xsOf(take).map((row) => row.find((s) => ms >= s.from && ms < s.to)?.text ?? '').filter(Boolean);
  return [said, ...spans].filter(Boolean);
}
