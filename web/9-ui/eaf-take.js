// eaf-take.js — a take, or a whole line as one clip, as ELAN tiers; an ELAN tier as words with their time.
//
// Purpose:   what a tier of ELAN is in Sign (15.12., user: „Modul das Elan kompatibel“): the words said into a take are
//            annotations from a moment to a moment (tier `context`); each take of a line is one, with the words it
//            carries as a whole (tier `take`); each strand is a tier, each part of it an annotation naming the wavelet it
//            comes from and which part of it ('( ) in ms). Back, a tier annotated in ELAN – glosses of the right hand,
//            a translation – is a row of words with 't( ), the spelling Whisper's echo has (5-take/whisper.js).
// In / out:  tiersOf(take, { who, lang }) → tiers for 1-model/eaf.js · eafOf(take, { media, author, date, who, lang }) →
//            the .eaf text · wordsFrom(eaf, tier) → [{ text, from, to }] (ms, whole) · heardFrom(eaf, tier) → the row
//            "(Kaffee)'t(500_900) (bitte)'t(2000_2400)" · tierNames(eaf) → [{ id, n }]
// Depends:   1-model/eaf.js, 5-take/whisper.js (contextOf), strands.js
// Test:      tests/eaf.test.mjs
// Limits:    no touch opens it yet (TODO line: where an .eaf leaves and comes in) · the media of a free take are the
//            wavelets of its parts, each from its beginning – ELAN shows them side by side, the cut itself stands in the
//            strand tiers as text · a tier read back replaces the words heard, it does not merge with them.

import { toEaf, fromEaf } from '../1-model/eaf.js';
import { contextOf } from '../5-take/whisper.js';
import { strandsOf, lengthOf, wordsIn, endOf } from './strands.js';

/** A take – or a line as one clip (line-clip.js lineTake) – as tiers. */
export function tiersOf(take, { who = '', lang = '' } = {}) {
  const L = lengthOf(take), bounds = take.bounds ?? [0, L], words = wordsIn(take);
  const spans = bounds.slice(0, -1).map((from, i) => ({ from, to: bounds[i + 1] })).filter((s) => s.to > s.from);
  const whole = (w) => w.from == null || spans.some((s) => s.from === w.from && s.to === w.to); // carried by its take as a whole
  const inside = words.filter((w) => !whole(w) && w.to > w.from).map((w) => ({ from: w.from, to: w.to, text: w.text }));
  const takes = spans.map((s) => ({ ...s, text: words.filter((w) => (w.from == null ? spans.length === 1 : w.from === s.from && w.to === s.to)).map((w) => w.text).filter(Boolean).join(' ') }));
  const seen = {};
  const strands = strandsOf(take).map((s) => {
    const n = (seen[s.kind] = (seen[s.kind] ?? 0) + 1);
    return { id: n > 1 ? `:${s.kind}.${n}` : `:${s.kind}`, participant: who, annotations: s.parts.map((p) => ({ from: p.at, to: endOf(p), text: `${p.id}'(${Math.round(p.from)}_${Math.round(p.to)})` })) }; // a part slower or faster: its span on the line beside its span in the wavelet
  });
  const more = (take.xs ?? []).map((r, k) => ({ id: `:x.${k + 2}`, participant: who, lang, annotations: r.map((s) => ({ from: s.from, to: s.to, text: s.text })) })); // the further :x strands (16.12.)
  return [{ id: 'context', participant: who, lang, annotations: inside }, { id: 'take', participant: who, lang, annotations: takes }, ...strands, ...more];
}

/** The .eaf of a take or a line. media: [{ url, mime, relative }] – the wavelets ELAN plays beside it. */
export const eafOf = (take, { media = [], author = '', date, who = '', lang = '' } = {}) => toEaf({ author, date, media, tiers: tiersOf(take, { who, lang }) });

const parsed = (eaf) => (typeof eaf === 'string' ? fromEaf(eaf) : eaf);
/** The tiers of an .eaf by name, with how many annotations each holds. */
export const tierNames = (eaf) => parsed(eaf).tiers.map((t) => ({ id: t.id, n: t.annotations.length }));
/** The annotations of one tier as words with their time, in whole ms; empty ones left out. */
export function wordsFrom(eaf, tier) {
  const t = parsed(eaf).tiers.find((x) => x.id === tier);
  return (t?.annotations ?? []).filter((a) => a.text.trim() && a.to > a.from).map((a) => ({ text: a.text.trim(), from: Math.round(a.from), to: Math.round(a.to) }));
}
/** One tier as a row of words with 't( ): what a take keeps as heard. */
export const heardFrom = (eaf, tier) => contextOf(wordsFrom(eaf, tier));
