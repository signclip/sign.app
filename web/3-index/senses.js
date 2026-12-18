// senses.js — the general form of the index: every sense a take can be asked in, the form of its values, where they
//            land and how they are read (17.12., user: „Gehe den Bau des Index grundlegend an was ist generell welche Metadaten
//            welche Metadaten strands sind erfassbar wir können derzeit noch an allem variieren das heißt entwickelt das abstrakt strukturell“).
//
// Purpose:   everything said about a take is a strand: values over spans. :v and :a carry bytes, metadata strands carry
//            values. One row of the index = sense · value · span inside the take (a = -1: the whole take; a … b in ms: a
//            moment) · num (the value as a number, where it has one) · ref (the u of a wavelet it points to, or '').
//            Every sense has a form, and every form does three things:
//              order   a value → its spot on an axis: a line laid along the sense (timeline, mapline, wordline …)
//              group   a value at a step → the same for all that is alike at that step: the zoom of a rail, the heaps of
//                      the lagoon, the counts – in JS and as SQL over the row `s` (its num or value)
//              near    two values → how alike they are: the wide of similar
//            Forms: time (ms; year · month · day · hour · weekday · daytime) · amount (decades · doublings) · cell (the H3
//            tree: a dune's path – its base cell, then one digit per step – steps 0–15) · word (first letter · first two ·
//            the word) · id (n_ q_ u_: itself) · kind (a short list: itself) · vector (nearness only: vectors.js).
//            Where a sense comes from (origin): device (while recording) · bytes (what a wavelet says of itself) ·
//            computed (an echo ~) · given (by me) · loom (how the wavelets stand) · flow (how they moved).
//            SENSES lists every sense: the ones read today carry `on` (whose rows hold it: the chain or a strand of it),
//            settled ones are computed from other rows after a fill (tables.js settle), the rest say where they would
//            land – one more sense is one more entry here and its reader; the tables keep their columns.
//            A take = the rows of its chain and the rows of every strand it defines (its strand rows: ref = the strand).
//            Chambers (nautilus): a change is a chain on top of the one below; every chamber's rows describe itself. A
//            take is its first chamber (7-similar/across.js takes it so too: its u stays while chambers grow), and settle
//            (tables.js) hands it the rows of every chamber above: the senses with `chamber: 'all'` as they are, their
//            dates as changed; what tells how the take came about stays the first chamber's (`chamber: 'first'`: date,
//            dune, where, saved, from).
// In / out:  SENSES · READ (names read today) · FORMS · pathOfCell(o) → path | null · stepOfCell(o) → step | null ·
//            pathAt(path, step) · cellOfPath(prefix, step) → o_ · chainIs(chain, flags) → ['take', …] ·
//            chainRows(chain, is) · contextRows(text) · likenessRows(text) → [{ sense, value, a, b, num, ref }]
// Depends:   1-model (ids, time, wavelet, notation, wavelet-name, symbols)
// Test:      tests/senses.test.mjs
// Limits:    a cell's path = the lower 52 bits of its H3 index, exact in a double (steps 0–15, no library) · time steps
//            are UTC moved by whole minutes (offset, at most ±1,440) · an amount below 1 groups as -1 · first letters
//            count characters (NFC) · rows per take ≈ 14 from its chain plus one per word and moment: 22.5 measured for
//            8 words (17.12., 20,000 takes).

import { idKey, idTime } from '../1-model/ids.js';
import { msOf, timeLabel } from '../1-model/time.js';
import { readWavelet } from '../1-model/wavelet.js';
import { parse } from '../1-model/notation.js';
import { nodeWords } from '../1-model/wavelet-name.js';
import { KINDS } from '../1-model/symbols.js';

const norm = (w) => String(w).normalize('NFC').toLowerCase();
const pad = (n, w = 2) => String(n).padStart(w, '0');

// ── cells: a dune's path in the H3 tree ───────────────────────────────────────────────────────────────────────────
const LOW52 = (1n << 52n) - 1n;
const hexOf = (o) => { const h = String(o ?? '').replace(/^o_/, ''); return /^[0-9a-f]{15,16}$/i.test(h) ? BigInt(`0x${h}`) : null; };

/** o_ (an H3 cell as hex) → its path: the base cell and its fifteen digits (7 = finer than the cell), the lower 52 bits. */
export function pathOfCell(o) {
  const h = hexOf(o);
  return h != null && ((h >> 59n) & 15n) === 1n ? Number(h & LOW52) : null; // mode 1 = a cell
}
/** o_ → its step (H3 resolution 0–15), or null. */
export function stepOfCell(o) { const h = hexOf(o); return h != null && ((h >> 59n) & 15n) === 1n ? Number((h >> 52n) & 15n) : null; }
/** A path at a step: its base cell and first `step` digits as one whole number – coarse to fine, so near cells sort near. */
export const pathAt = (path, step) => Math.floor(path / 8 ** (15 - step));
/** Back: the number of a path at a step → the o_ of that cell. */
export function cellOfPath(prefix, step) {
  const below = 3n * BigInt(15 - step);
  return `o_${((1n << 59n) | (BigInt(step) << 52n) | (BigInt(prefix) << below) | ((1n << below) - 1n)).toString(16)}`;
}

// ── forms ───────────────────────────────────────────────────────────────────────────────────────────────────────────
const TIME_SQL = { year: '%Y', month: '%Y.%m', day: '%Y.%m.%d', hour: '%Y.%m.%d %H', weekday: '%w', daytime: '%H' };
const minutes = (offset) => { if (!Number.isInteger(offset) || Math.abs(offset) > 1440) throw new Error(`offset in whole minutes: ${offset}`); return offset; };
const BASE = { coarse: 10, fine: 2 };
const bounds = (base) => { const out = []; for (let v = base; v < 2 ** 53; v *= base) out.push(v); return out; }; // 10, 100 … · 2, 4 …
const stepIn = (form, s) => { if (!FORMS[form].steps.includes(s)) throw new Error(`no step ${s} in the form ${form}`); return s; };
const itself = Object.freeze({ steps: ['value'], order: (v) => v, group: (v) => v, sql: () => 's.value', near: (a, b) => (a === b ? 0 : 1) });

export const FORMS = Object.freeze({
  time: Object.freeze({
    steps: Object.keys(TIME_SQL),
    order: (num) => num,
    group(num, s = 'day', offset = 0) {
      const d = new Date(num + minutes(offset) * 60000), y = pad(d.getUTCFullYear(), 4), m = pad(d.getUTCMonth() + 1), day = pad(d.getUTCDate()), h = pad(d.getUTCHours());
      return { year: y, month: `${y}.${m}`, day: `${y}.${m}.${day}`, hour: `${y}.${m}.${day} ${h}`, weekday: String(d.getUTCDay()), daytime: h }[stepIn('time', s)];
    },
    sql: (s = 'day', offset = 0) => `strftime('${TIME_SQL[stepIn('time', s)]}', s.num / 1000 + ${minutes(offset) * 60}, 'unixepoch')`,
    near: (a, b) => Math.abs(a - b),
  }),
  amount: Object.freeze({
    steps: ['coarse', 'fine'],
    order: (num) => num,
    group: (num, s = 'coarse') => (num >= 1 ? Math.floor(Math.log(num) / Math.log(BASE[stepIn('amount', s)]) + 1e-9) : -1),
    sql(s = 'coarse') { const b = bounds(BASE[stepIn('amount', s)]); return `CASE WHEN s.num IS NULL OR s.num < 1 THEN -1 ${b.map((v, i) => `WHEN s.num < ${v} THEN ${i}`).join(' ')} ELSE ${b.length} END`; },
    near: (a, b) => Math.abs(Math.log1p(Math.max(0, a)) - Math.log1p(Math.max(0, b))),
  }),
  cell: Object.freeze({
    steps: Array.from({ length: 16 }, (_, i) => i),
    order: (num) => num,
    group: (num, s = 5) => pathAt(num, stepIn('cell', s)),
    sql: (s = 5) => `(s.num >> ${3 * (15 - stepIn('cell', s))})`,
    near(a, b) { for (let s = 15; s >= 0; s -= 1) if (pathAt(a, s) === pathAt(b, s)) return s; return -1; }, // the finest step both share · -1: other base cells
  }),
  word: Object.freeze({
    steps: [1, 2, 'word'],
    order: (value) => value,
    group: (value, s = 'word') => (stepIn('word', s) === 'word' ? value : [...value].slice(0, s).join('')),
    sql: (s = 'word') => (stepIn('word', s) === 'word' ? 's.value' : `substr(s.value, 1, ${s})`),
    near(a, b) { const x = [...a], y = [...b]; let i = 0; while (i < x.length && x[i] === y[i]) i += 1; return i; }, // letters alike from the start
  }),
  id: itself,
  kind: itself,
  vector: Object.freeze({ steps: [], order: null, group: null, sql: null, near: null }), // vectors.js: nearness of what a method computed
});

// ── the senses ──────────────────────────────────────────────────────────────────────────────────────────────────────
const S = (form, origin, lands, more = {}) => Object.freeze({ form, origin, lands, on: null, span: 'take', settled: false, chamber: 'own', ...more });
const chain = { on: 'chain', chamber: 'all' }, first = { on: 'chain', chamber: 'first' }, settled = { on: 'chain', settled: true };

export const SENSES = Object.freeze({
  // the six senses similar measures likeness in (LOOM §2)
  context: S('word', 'given · computed', ":x and :~x – the words of every chip, with its 't( ) where it has one", { on: 'strand', span: 'moment' }),
  date: S('time', 'device · bytes', "the first chamber's head 't( ): when it was made", first),
  dune: S('cell', 'device · bytes', "the first chamber's head o_: the H3 cell, step 5", first),
  who: S('id', 'device', "every chamber's head n_: whose take, whose change", chain),
  motion: S('vector', 'computed', ':~l landmarks → vectors.js: hands'),
  look: S('vector', 'computed', ':~w wake → vectors.js'),
  // read as well
  saved: S('time', 'device', "the t_ of the first chamber's id: when it came into Sign", first),
  changed: S('time', 'loom', "the head 't( ) of every chamber above the first: when it changed", settled),
  where: S('word', 'given · device', "the first chamber's head °( ): the dune's name", first),
  to: S('word', 'given', "the chain's head ^( ): for whom", chain),
  device: S('id', 'device', "every chamber's head q_: the devices it was recorded and changed on", chain),
  length: S('amount', 'device · bytes', "the chain's head 't( … 0_length): ms", chain),
  strand: S('kind', 'loom', 'the definitions: v a x ~w ~x ~l ~m ~k, ref = the strand', chain),
  label: S('word', 'bytes', 'the name a strand came with, :v.1(name), ref = the strand', chain),
  from: S('word', 'loom', 'where an import came from: :sharing-point.1^(source)=(path) at the bottom', first),
  is: S('kind', 'loom', 'what the chain is: take · line · similar · waiting · flow · share', chain),
  below: S('id', 'loom', '{:chain.1} at the bottom: the chamber below, ref = it', { on: 'chain' }),
  line: S('id', 'given', 'a line lays chains :chain.n, ref = each; settle adds the take of each', chain),
  waveletmark: S('id', 'loom', "the chain's head y_: value = the device that signed", chain),
  echo: S('kind', 'computed', 'the ~( ) of a computed strand: the method that made it (wake, whisper, face-api …), ref = the strand', chain),
  shared: S('word', 'flow', 'where a chamber on top shared the take: its :sharing-point.n^(name)', chain),
  likeness: S('amount', 'computed', ':~k faces: a moment per face (first seen), num = in how many pictures', { on: 'strand', span: 'moment' }),
  size: S('amount', 'loom', 'its strands in the same sharing point (copy): bytes', settled),
  nautilus: S('amount', 'loom', 'a take: its first chamber, num = its chambers, ref = the newest', settled),
  // to record, landing nowhere yet: a metadata strand of their own, or an echo
  mimic: S('vector', 'computed', ':~l → vectors.js: face, head and upper body'),
  jump: S('vector', 'computed', ':~l → vectors.js: the whole body'),
  seen: S('id', 'computed', ':~k faces matched to people I know → n_', { span: 'moment' }),
  sound: S('kind', 'computed', ':a → music · speech · quiet', { span: 'moment' }),
  cuts: S('amount', 'computed', ':v → the moments its picture jumps', { span: 'moment' }),
  language: S('kind', 'computed', ':~x → the language heard'),
  camera: S('word', 'bytes', 'EXIF make and model, read at intake (media-meta.js)'),
  move: S('vector', 'device', 'how the phone moved and turned, ≈ 60 a second', { span: 'moment' }),
  heading: S('amount', 'device', 'the compass, degrees', { span: 'moment' }),
  speed: S('amount', 'device', 'm/s from the position', { span: 'moment' }),
  altitude: S('amount', 'device', 'metres from the position', { span: 'moment' }),
  light: S('amount', 'device', 'the light around, lux or the exposure', { span: 'moment' }),
  loudness: S('amount', 'device', 'how loud, measured while recording', { span: 'moment' }),
  near: S('id', 'device', 'who was in touch while recording (fluid group)', { span: 'moment' }),
  touches: S('amount', 'given', 'gestures while recording', { span: 'moment' }),
  copies: S('amount', 'loom', 'how many sharing points hold it (copy)'),
  amber: S('kind', 'loom', 'ambered · open: the sharing point it lies in'),
  read: S('time', 'flow', 'when it was read (cove streams)', { span: 'moment' }),
});

/** The senses the index reads today. */
export const READ = Object.freeze(Object.keys(SENSES).filter((s) => SENSES[s].on));

// ── readers ─────────────────────────────────────────────────────────────────────────────────────────────────────────
const STRANDS = new Set(Object.keys(KINDS).filter((k) => !['chain', 'sharing-point'].includes(k)));
const uOfKey = (key) => /\bu_[0-9A-Z]+/.exec(key ?? '')?.[0] ?? null;
const lengthIn = (label) => { const m = /\s0_(\d+)\s*$/.exec(String(label ?? '')); return m ? Number(m[1]) : null; };
const row = (sense, value, more = {}) => ({ sense, value: String(value), a: -1, b: null, num: null, ref: '', ...more });

/** What a chain is, read from its definitions and lines. flags: { waiting, similar, flow } as index.js found them. */
export function chainIs(c, { waiting = false, similar = false, flow = false } = {}) {
  const defs = [...(c.defs?.values() ?? [])].filter((d) => d.id), out = [];
  if (defs.some((d) => STRANDS.has(d.kind))) out.push('take');
  if (defs.some((d) => d.kind === 'chain' && idKey(d.id) !== c.below)) out.push('line');
  if (similar) out.push('similar');
  if (waiting) out.push('waiting');
  if (flow) out.push('flow');
  if (!out.length && defs.some((d) => d.kind === 'sharing-point')) out.push('share');
  return out.length ? out : ['chain'];
}

/** The rows a chain gives (index.js: { key, head, defs, lines, below }). */
export function chainRows(c, is = chainIs(c)) {
  const out = [], h = c.head ?? {}, id = h.id ?? {}, add = (sense, value, more) => out.push(row(sense, value, more));
  for (const x of is) add('is', x);
  if (id.n) add('who', id.n);
  if (id.q) add('device', id.q);
  if (id.o) add('dune', id.o, { num: pathOfCell(id.o) });
  if (h['°']) add('where', norm(h['°']));
  if (h['^']) add('to', norm(h['^']));
  const t = msOf(h["'t"]), len = lengthIn(h["'t"]);
  if (t != null) add('date', timeLabel(t), { num: t });
  if (len != null) add('length', len, { num: len });
  if (id.t) { try { const s = idTime(id); if (Number.isFinite(s)) add('saved', timeLabel(s), { num: s }); } catch { /* a t_ this build cannot read says nothing */ } }
  if (id.y) add('waveletmark', id.q ?? '-');
  const take = is.includes('take');
  for (const d of c.defs?.values() ?? []) {
    const u = d.id?.u;
    if (!u) continue;
    if (STRANDS.has(d.kind)) {
      add('strand', d.art, { ref: u });
      if (d.label) add('label', norm(d.label), { ref: u });
      if (d.art.startsWith('~') && d.echo && !d.echo.startsWith(':')) add('echo', norm(d.echo.split(' ')[0]), { ref: u }); // the method; ~(:chain.1) only says where a kept strand stands
    }
    else if (d.kind === 'chain' && idKey(d.id) !== c.below) add('line', u, { ref: u });
  }
  for (const d of c.defs?.values() ?? []) { // an import's source stands in its first chamber; a chamber on top names where it was shared
    if (d.kind !== 'sharing-point' || !(d.hint || d.path)) continue;
    if (!c.below && take) add('from', norm(d.hint ?? d.path));
    else if (c.below && d.hint) add('shared', norm(d.hint));
  }
  const below = uOfKey(c.below);
  if (below) add('below', below, { ref: below });
  return out;
}

/** The rows of a :x wavelet: every chip's words, at its 't(a_b) inside the take where it has one. */
export function contextRows(text) {
  let w;
  try { w = readWavelet(text); } catch { return []; }
  if (w.kind !== 'x') return [];
  const out = [];
  for (const r of w.rows) {
    let nodes = [];
    try { nodes = parse(r.text); } catch { continue; }
    for (const n of nodes) {
      if (n.t === 'sym') continue;
      const m = /^(\d+)_(\d+)$/.exec((n.meta ?? []).find((x) => x.sym === "'t")?.value ?? '');
      for (const word of nodeWords([n])) out.push(row('context', norm(word), m ? { a: Number(m[1]), b: Number(m[2]) } : {}));
    }
  }
  return out;
}

/** The rows of a likeness wavelet (:~k, JSON): a moment per face, where it was first seen. null: not such a wavelet. */
export function likenessRows(text) {
  let faces;
  try { faces = JSON.parse(text)?.faces; } catch { return null; }
  if (!Array.isArray(faces)) return null;
  return faces.map((f, i) => { const t = Math.max(0, Math.round(Number(f?.t) || 0)); return row('likeness', `face ${i + 1}`, { a: t, b: t, num: Number(f?.n) || 1 }); });
}
