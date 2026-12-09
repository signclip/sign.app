// flow-count.js — the streams this device moves, counted at every transfer (05.12., user: „einmal gezählt bei jeder
// Dateiübertragung … von wo nach wo … welche zwischen den sharing points liefen“).
//
// Purpose:   a stream = an entry: from → to, the hour, bytes, how many. This device counts
//              its reads and writes   a sharing point → me (read) · me → a sharing point (written); webdav.js and
//                                     gateway-store.js call countFlow at every transfer
//              its copies            a sharing point → another (routes.js copyRoute calls countCopy): the line between
//                                     two cards; its bytes are in the reads and writes too, a copy only names the way
//            Kept in pocket per hour, 31 days. A Nextcloud tells its fjord, its streams it keeps to itself, so a day gone by
//            lands in the sharing point itself as one empty wavelet whose name says the day's sums of this device:
//              .flow/<YYYY-MM-DD>.<device>~<in>~<out>~<reads>~<writes>
//            atlas finds the names in the listing it makes anyway (3-index/atlas.js): no wavelet opened, written once.
//              the wavelets touched  per sharing point each wavelet once: its size, the last day read, the last day
//                                 written (07.12., user: „es geht um die Bytes unterschiedlicher Wavelets“) · removed =
//                                 gone, moved = renamed · as the gateway's touched.mjs, for what this device did
// Depends:   memory.js (ExistsError), 9-ui/pocket.js (the browser's small key store; in Node a map)
// Test:      tests/cove.test.mjs
// Limits:    31 days in pocket, one entry per active hour and way (≈ 40 B) · a day in a sharing point = one name per
//            device · a day is written when the device runs again after it · the hours of a Nextcloud reach the moon
//            as days (atlas), the hours stay on this device · the wavelets touched: 5,000 per sharing point (the longest
//            untouched go first), only what this device read and wrote.

import { ExistsError } from './memory.js';
import { pocket } from '../9-ui/pocket.js';

export const KEEP_DAYS = 31, FLOW_DIR = '.flow/', KEY = 'sign.flow', ME = 'me', TOUCH_KEY = 'sign.touched', MOST_TOUCHED = 5_000;
export const dayOf = (ms) => new Date(ms).toISOString().slice(0, 10);
const hourKey = (ms) => new Date(ms).toISOString().slice(0, 13); // 2026-12-05T14
const NAME = /^\.flow\/(\d{4}-\d{2}-\d{2})\.([^~/]+)~(\d+)~(\d+)~(\d+)~(\d+)$/;
const SEP = '\u0001';

let mem = null;
function load() {
  if (mem) return mem;
  mem = pocket.json(KEY, null);
  mem = mem && typeof mem === 'object' && mem.hours ? { hours: mem.hours, written: mem.written ?? {} } : { hours: {}, written: {} };
  return mem;
}
function save(now) {
  const m = load(), oldest = hourKey(now - KEEP_DAYS * 864e5), oldDay = dayOf(now - KEEP_DAYS * 864e5);
  for (const h of Object.keys(m.hours)) if (h < oldest) delete m.hours[h];
  for (const d of Object.keys(m.written)) if (d < oldDay) delete m.written[d];
  pocket.set(KEY, JSON.stringify(m)); // full or private: counted in memory
}
function add(from, to, bytes, kind, now) {
  if (!from || !to) return;
  const m = load(), h = (m.hours[hourKey(now)] ??= {}), k = `${from}${SEP}${to}${SEP}${kind}`, c = (h[k] ??= [0, 0]);
  c[0] += Number.isSafeInteger(bytes) && bytes > 0 ? bytes : 0; c[1] += 1;
  save(now);
}

/** What a read was (06.12., user: „wie viel Ansichten und wie viel anderes“): a take's own wavelet = 'view' · a .sign, a .json, a dot folder (index, keys, atolls, flows) or unknown = 'move'. */
export const kindOfPath = (path) => { const p = String(path ?? ''), name = p.split('/').pop(); return !name || p.startsWith('.') || p.includes('/.') || /\.(sign|json)$/i.test(name) ? 'move' : 'view'; };
/** One transfer of this device: where = the sharing point's address · dir 'in' (written there) or 'out' (read from there) · path: what was read. */
export const countFlow = (where, dir, bytes, now = Date.now(), path = '') => { if (path) touch(where, path, bytes, dir, now); return dir === 'in' ? add(ME, where, bytes, 'move', now) : add(where, ME, bytes, kindOfPath(path), now); };

let touchedMem = null;
const touchedNow = () => (touchedMem ??= (() => { const t = pocket.json(TOUCH_KEY, null); return t && typeof t === 'object' ? t : {}; })());
const saveTouched = () => pocket.set(TOUCH_KEY, JSON.stringify(touchedNow()));
/** A wavelet of a sharing point read or written: each wavelet once, its size and its last days (07.12.). */
function touch(where, path, bytes, dir, now) {
  if (!where || !path || String(path).startsWith('.')) return; // the index, keys, flows: what the sharing point keeps for itself
  const all = touchedNow(), wavelets = (all[where] ??= {}), v = (wavelets[path] ??= [0, '', '', '', '', '', 0, 0]), day = dayOf(now);
  if (Number.isSafeInteger(bytes) && bytes > 0) v[0] = bytes;
  if (dir === 'in') { v[2] = day; v[3] = ''; v[7] = (v[7] ?? 0) + 1; } else { v[1] = day; v[6] = (v[6] ?? 0) + 1; } // how often: the traffic by wavelet (07.12.)
  const names = Object.keys(wavelets);
  if (names.length > MOST_TOUCHED) { const last = (x) => (x[1] > x[2] ? x[1] : x[2]); for (const p of names.sort((a, b) => (last(wavelets[a]) < last(wavelets[b]) ? -1 : 1)).slice(0, names.length - MOST_TOUCHED)) delete wavelets[p]; }
  saveTouched();
}
/** A wavelet removed from a sharing point: it no longer lies there. */
export function untouch(where, path) { const wavelets = touchedNow()[where]; if (wavelets && wavelets[path]) { wavelets[path][3] = dayOf(Date.now()); saveTouched(); } } // its bytes still counted as touched
/** A copy noted at a file: i = 4 copied here, 5 copied away. */
function mark(where, path, bytes, i, now) { if (!where || !path || String(path).startsWith('.')) return; const wavelets = (touchedNow()[where] ??= {}), v = (wavelets[path] ??= [0, '', '', '', '', '', 0, 0]); if (Number.isSafeInteger(bytes) && bytes > 0) v[0] = bytes; v[i] = dayOf(now); saveTouched(); }
/** A wavelet moved within a sharing point: its days go with it. */
export function retouch(where, from, to) { const wavelets = touchedNow()[where]; if (wavelets?.[from]) { wavelets[to] = wavelets[from]; delete wavelets[from]; saveTouched(); } }
/**
 * (as gateway/touched.mjs) Each wavelet once, by what happened to it in the span from a day on (07.12., user: „welche Bytes sind dazugekommen, wurden
 * angesehen, sind nicht mehr da · wie viele kamen dazu, wurden gar nicht angesehen und sind nicht mehr da · wie viel von dem
 * ausgehenden kam dazu, wie viel ist von vorher · in und out, die sich überschneiden“). A file: [size, read day, written day,
 * gone day, copied-here day, copied-away day] ('' = never).
 *   still there   read · wrote · wroteReadThere (came and seen) · ciThere (a copy from elsewhere) · coThere (copied elsewhere) · bothThere (both)
 *   gone          readGone · wroteGone · wroteReadGone (came, seen, gone) · readOldGone (from before, seen, gone)
 *                 ciGone · coGone · bothGone (came as a copy, went on as one) · coGoneOwn (copied away, came in the span)
 *                 · coGoneOld (copied away, lay there before)
 *   deleted       every wavelet removed in the span · all: every wavelet touched, gone ones too
 *   cells         the 24 cases (07.12., user: „Innenfarbe: ob in oder out oder schon da gewesen, der Rand zeigt, was damit passiert“):
 *                 'origin.seen.copied.gone' → [bytes once, bytes read (size × reads), bytes written (size × writes)] ·
 *                 origin = before (lay there) | came (from a device) | copied (from another sharing point)
 */
function sumsOf(values, day) {
  const s = { read: 0, wrote: 0, all: 0, deleted: 0, readGone: 0, wroteGone: 0, wroteReadGone: 0, readOldGone: 0, ciThere: 0, coThere: 0, bothThere: 0, wroteReadThere: 0, ciGone: 0, coGone: 0, bothGone: 0, coGoneOwn: 0, coGoneOld: 0, cells: {} };
  for (const v of values) {
    if (!v) continue;
    const [b = 0, r = '', w = '', g = '', ci = '', co = '', reads = 0, writes = 0] = v, at = (x) => Boolean(x) && x >= day;
    const R = at(r), W = at(w), CI = at(ci), CO = at(co), gone = Boolean(g);
    if (gone && at(g)) s.deleted += b;
    if (!R && !W && !CI && !CO) continue;
    s.all += b;
    const key = `${CI ? 'copied' : W ? 'came' : 'before'}.${R ? 1 : 0}.${CO ? 1 : 0}.${gone ? 1 : 0}`, cell = (s.cells[key] ??= [0, 0, 0]);
    cell[0] += b; cell[1] += b * (R ? Math.max(1, reads) : 0); cell[2] += b * (W || CI ? Math.max(1, writes) : 0); // as often as it moved
    if (gone) {
      if (R) s.readGone += b; if (W) s.wroteGone += b; if (R && W) s.wroteReadGone += b; if (R && !W) s.readOldGone += b;
      if (CI) s.ciGone += b; if (CO) s.coGone += b; if (CI && CO) s.bothGone += b;
      if (CO && !CI) { if (W) s.coGoneOwn += b; else s.coGoneOld += b; }
    } else {
      if (R) s.read += b; if (W) s.wrote += b; if (R && W) s.wroteReadThere += b;
      if (CI) s.ciThere += b; if (CO) s.coThere += b; if (CI && CO) s.bothThere += b;
    }
  }
  return s;
}
/** What happened to the wavelets since from (ms), each once, per sharing point → [{ t, from: where, to: where, kind: 'touched', ...sumsOf }] */
export function touchedHere(from) {
  const day = dayOf(Number.isFinite(from) ? from : 0), out = [];
  for (const [where, wavelets] of Object.entries(touchedNow())) {
    out.push({ t: Number.isFinite(from) ? from : 0, from: where, to: where, bytes: 0, n: 0, kind: 'touched', ...sumsOf(Object.values(wavelets), day) });
  }
  return out;
}
/** The address of a store, through its wrappers (ambered, read only, drop) → string | null. */
export function whereOf(store) {
  let s = store;
  for (let i = 0; s && i < 6 && !s.where; i++) s = s.store ?? s.inner ?? null;
  return s?.where ?? null;
}
/** A copy from one sharing point to another (routes.js): the way between two cards. */
export const countCopy = (from, to, bytes, now = Date.now(), path = '') => { if (path) { mark(from, path, bytes, 5, now); mark(to, path, bytes, 4, now); } return add(from, to, bytes, 'copy', now); }; // a copy: the wavelet copied away there, copied here here (07.12.)

/** Every entry from … to (ms) → [{ t, from, to, bytes, n, kind }] (t = the hour's start). */
export function flowsHere(from, to) {
  const m = load(), out = [], a = hourKey(from), b = hourKey(to);
  for (const [h, ways] of Object.entries(m.hours)) {
    if (h < a || h > b) continue;
    const t = Date.parse(`${h}:00:00Z`);
    for (const [k, c] of Object.entries(ways)) { const [f, w, kind] = k.split(SEP); out.push({ t, from: f, to: w, bytes: c[0], n: c[1], kind }); }
  }
  return out;
}

/** The name of one day's sums in a sharing point. */
export const flowName = (day, device, c) => `${FLOW_DIR}${day}.${String(device).replace(/[~/]/g, '_')}~${c.in}~${c.out}~${c.reads}~${c.writes}`;
/** A name read back → { day, device, in, out, reads, writes } or null. */
export function readFlowName(path) {
  const m = NAME.exec(path);
  return m ? { day: m[1], device: m[2], in: +m[3], out: +m[4], reads: +m[5], writes: +m[6] } : null;
}

/** Every day gone by that is not written yet goes into the sharing point at where (store: write(path, bytes)). → how many */
export async function writeFlowDays(store, where, device, now = Date.now()) {
  const m = load(), today = dayOf(now), days = new Map();
  for (const e of flowsHere(0, now)) {
    if (e.kind !== 'move' || (e.from !== where && e.to !== where)) continue;
    const d = dayOf(e.t), c = days.get(d) ?? days.set(d, { in: 0, out: 0, reads: 0, writes: 0 }).get(d);
    if (e.to === where) { c.in += e.bytes; c.writes += e.n; } else { c.out += e.bytes; c.reads += e.n; }
  }
  let n = 0;
  for (const [day, c] of [...days].sort()) {
    if (day >= today || m.written[day]?.includes(where)) continue;
    try { await store.write(flowName(day, device, c), new Uint8Array()); } catch (err) { if (!(err instanceof ExistsError)) throw err; } // written before: it stays
    (m.written[day] ??= []).push(where);
    n += 1;
  }
  if (n) save(now);
  return n;
}

/** For the tests: start empty. */
export function forgetFlows() { mem = { hours: {}, written: {} }; save(Date.now()); touchedMem = {}; saveTouched(); }
