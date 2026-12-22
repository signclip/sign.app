// filename.js — wavelet names as a view: readable, findable by any wavelet manager.
//
// Purpose:   ^(to)(context words)~(echo)@(person)°(where)'t(date time 0_length)!(u_ 16 chars)(part).kind.ext
//            (part): one more piece of the same wavelet group, e.g. (password gesture 1) beside a hello (15.11.):
//            it sorts right after its group, so one hello and its gestures stand together.
//            The name is never read to decide meaning; the content is the truth (LOOM.md B4).
//            Renaming is allowed: nothing points to paths, only to !( ).
// Depends:   symbols.js, notation.js
// Test:      tests/model.test.mjs
// Limits:    255 bytes (UTF-8, umlauts 2 bytes); meta and id take ~65–95 bytes, context words
//            are cut at whole words to fit · forbidden: : { } / \ * ? " < > | # %.

import { NAME_FORBIDDEN, NAME_MAX_BYTES } from './symbols.js';
import { parse } from './notation.js';
export { timeLabel } from './time.js'; // 't( ) is UTC; written in time.js only

const bytes = (s) => new TextEncoder().encode(s).length;
const clean = (s) => String(s).replace(NAME_FORBIDDEN, ' ').replace(/[()]/g, ' ').replace(/\s+/g, ' ').trim();

/** Context text → its words, flat, each once, in order. Meta and times are left out. */
export function flatWords(contextText) { return nodeWords(parse(contextText)); }

/** Parsed nodes (a context, or one chip of it) → their words, flat, each once, in order (17.12.: a chip's words with its own 't( )). */
export function nodeWords(nodes) {
  const words = [];
  const walk = (list) => {
    for (const n of list) {
      if (n.t === 'value') words.push(...n.text.split(' '));
      else if (n.t === 'text') words.push(n.text);
      else if (n.t === 'spell') words.push(n.letters.join(''));
      else if (n.t === 'prefix') walk([n.head, n.body]);
      else if (n.items) walk(n.items);
    }
  };
  walk(nodes);
  return [...new Set(words.map(clean).filter(Boolean))];
}

/** Build a wavelet name. Words are cut (whole words) until the name fits 255 bytes. */
export function buildName({ to = [], words = [], echo, person, where, time, u, part, kind, ext }) {
  const meta = (echo ? `~(${clean(echo)})` : '') + (person ? `@(${clean(person)})` : '') +
    (where ? `°(${clean(where)})` : '') + (time ? `'t(${clean(time)})` : '');
  const end = `!(${u})${part ? `(${clean(part)})` : ''}.${kind}.${ext}`;
  const front = to.map((t) => `^(${clean(t)})`).join('');
  const list = words.map(clean).filter(Boolean);
  for (let n = list.length; n >= 0; n--) {
    const name = front + (n ? `(${list.slice(0, n).join(' ')})` : '') + meta + end;
    if (bytes(name) <= NAME_MAX_BYTES) return name;
  }
  throw new Error('file name too long even without words');
}

/**
 * What is dropped a second time (a hello said anew sends the same takes): a Nextcloud's drop keeps both, the second as
 * "….v (2).mp4". → { name: its own name, copy: ' (2)' } · copy '' = an ordinary name. readName knows no copy (null): shown
 * is the first one; whoever moves or removes a take takes its copies along (22.12.).
 */
export function ownName(name) {
  const m = /^(.+\.[a-z-]+)( \(\d+\))(\.[a-z0-9]+)$/.exec(name);
  return m ? { name: m[1] + m[3], copy: m[2] } : { name, copy: '' };
}

const PART = /(\^|~|@|°|'t|!)\(([^()]*)\)/g;

/** Read a name back into its parts (for listing without opening wavelets). */
export function readName(name) {
  const m = /^(.*)\.([a-z-]+)\.([a-z0-9]+)$/.exec(name);
  if (!m) return null;
  const out = { to: [], words: [], kind: m[2], ext: m[3] };
  const body = m[1];
  const firstWords = /^(?:\^\([^()]*\))*\(([^()]*)\)/.exec(body);
  if (firstWords) out.words = firstWords[1].split(' ').filter(Boolean);
  for (const [, sym, value] of body.matchAll(PART)) {
    if (sym === '^') out.to.push(value);
    else if (sym === '~') out.echo = value;
    else if (sym === '@') out.person = value;
    else if (sym === '°') out.where = value;
    else if (sym === "'t") out.time = value;
    else if (sym === '!') out.u = value;
  }
  const tail = /!\([^()]*\)\(([^()]*)\)$/.exec(body);
  if (tail) out.part = tail[1];
  return out;
}
