// tideline.js — a tideline is a chain (01.12., user: „Tideline ist eine chain"): one change of an ambered sharing point, written in the
//            notation like every other chain, then ambered whole with a view all (amber-store.js) or with the key of a
//            drop (8-join/amber-drop.js). Nothing of it is readable outside the amber.
//
// Purpose:   inside the waveletmark, UTF-8 text, one line per entry, the head first:
//              :chain!(t_<ms> u_<16>)'t(<written time>)        when the change was made (t_ = milliseconds: the order)
//              ((whole) (<tideline>) (<tideline>) …)                      only a whole tideline: the tidelines it covers (amber-store compact)
//              ((add) =(<path>) =(<ambered wavelet>) (<wavelet key>) (<bytes>))['t(<time>)]
//                                                              this path is now that ambered wavelet, opened with that key;
//                                                              't only in a whole tideline: when the path came first
//              ((drop) =(<path>))                               this path is no longer named
//            A path is a value of =( ) as in ((move) =(…)): wavelet names are the notation's own flat heads, their
//            brackets balance, so a line reads back without guessing. The head carries no q_ n_ y_: a tideline does not say
//            who wrote it (whoever holds the view all can write one) – the AES-GCM tag of the waveletmark says it is unchanged.
// Depends:   ids.js (timePart, idTime, readId), time.js (timeLabel, msOf)
// Test:      tests/amber.test.mjs
// Limits:    a line ≈ 230 B for an add with a path of ≈ 120 chars, ≈ 140 B for a drop · a whole tideline of 20,000 Takes
//            (≈ 100,000 paths) ≈ 23 MB of text, ambered once · times in 't( ) have whole seconds; the order comes from
//            t_ (ms) · a path must have balanced brackets and no line break (every name buildName makes has):
//            anything else is refused when writing, never cut.

import { timePart, idTime, readId, toBase32 } from './ids.js';
import { timeLabel, msOf } from './time.js';

const KEY = /^[0-9A-Z]{52}$/, NAME = /^[0-9A-Z]{26}\.[0-9A-Z]{26}$/;

/** Brackets in a path balance and no line break: then =( ) holds it whole. */
function balanced(text) {
  if (/[\r\n]/.test(text)) return false;
  let depth = 0;
  for (const c of text) { if (c === '(') depth++; else if (c === ')' && --depth < 0) return false; }
  return depth === 0;
}
const value = (v) => { if (!balanced(String(v))) throw new Error(`not for a tideline: ${v}`); return String(v); };
const u16 = () => toBase32(globalThis.crypto.getRandomValues(new Uint8Array(10))).slice(-16);

/** { at, add: [[path, blob, key, size, at?]], drop: [path], whole, upto: [tideline names] } → text of the chain */
export function tidelineText(tideline) {
  const lines = [`:chain!(t_${timePart(tideline.at)} u_${u16()})'t(${timeLabel(tideline.at)})`];
  if (tideline.whole) lines.push(`((whole)${(tideline.upto ?? []).map((n) => ` (${value(n)})`).join('')})`);
  for (const [path, blob, key, size, at] of tideline.add ?? []) {
    lines.push(`((add) =(${value(path)}) =(${value(blob)}) (${value(key)}) (${Number(size) || 0}))${tideline.whole && at != null ? `'t(${timeLabel(at)})` : ''}`);
  }
  for (const path of tideline.drop ?? []) lines.push(`((drop) =(${value(path)}))`);
  return lines.join('\n') + '\n';
}

/** The values of a line after its first group: =(…) and (…), each whole. → [{ at: bool, text }] or null */
function valuesOf(rest) {
  const out = [];
  let i = 0;
  while (i < rest.length) {
    if (rest[i] !== ' ') return null;
    i++;
    const at = rest[i] === '=';
    if (at) i++;
    if (rest[i] !== '(') return null;
    let depth = 0, j = i;
    for (; j < rest.length; j++) { if (rest[j] === '(') depth++; else if (rest[j] === ')' && --depth === 0) break; }
    if (depth !== 0) return null;
    out.push({ at, text: rest.slice(i + 1, j) });
    i = j + 1;
  }
  return out;
}

/** Text of a tideline → { at, add, drop, whole, upto } or null when it is no tideline (whoever holds a view all could amber anything). */
export function readTideline(text) {
  const lines = String(text).split('\n').filter(Boolean);
  const head = /^:chain!\((t_[0-9A-Z]{10} u_[0-9A-Z]{16})\)'t\([^)]*\)$/.exec(lines[0] ?? '');
  if (!head) return null;
  const tideline = { at: idTime(readId(head[1])), add: [], drop: [] };
  for (const line of lines.slice(1)) {
    const m = /^\(\((add|drop|whole)\)(.*?)\)('t\(([^)]*)\))?$/.exec(line); // lazy: a path may hold )'t( itself
    if (!m) return null;
    const v = valuesOf(m[2]);
    if (!v) return null;
    if (m[1] === 'whole') {
      if (tideline.whole || v.some((x) => x.at || !NAME.test(x.text))) return null;
      Object.assign(tideline, { whole: true, upto: v.map((x) => x.text) });
    } else if (m[1] === 'drop') {
      if (v.length !== 1 || !v[0].at) return null;
      tideline.drop.push(v[0].text);
    } else {
      if (v.length !== 4 || !v[0].at || !v[1].at || v[2].at || v[3].at || !KEY.test(v[2].text) || !/^\d+$/.test(v[3].text)) return null;
      const add = [v[0].text, v[1].text, v[2].text, Number(v[3].text)];
      if (m[4] != null) { const t = msOf(m[4]); if (t == null) return null; add.push(t); }
      tideline.add.push(add);
    }
  }
  return tideline;
}
