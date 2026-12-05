// flow-count.js — the streams this device moves, counted at every transfer (05.12., user: „einmal gezählt bei jeder
// Dateiübertragung … von wo nach wo … welche zwischen den sharing points liefen“).
//
// Purpose:   a stream = an entry: from → to, the hour, bytes, how many. This device counts
//              its reads and writes   a sharing point → me (read) · me → a sharing point (written); webdav.js and
//                                     gateway-store.js call countFlow at every transfer
//              its copies            a sharing point → another (routes.js copyRoute calls countCopy): the line between
//                                     two cards; its bytes are in the reads and writes too, a copy only names the way
//            Kept in pocket per hour, 31 days. A Nextcloud tells room, its streams it keeps to itself, so a day gone by
//            lands in the sharing point itself as one empty file whose name says the day's sums of this device:
//              .flow/<YYYY-MM-DD>.<device>~<in>~<out>~<reads>~<writes>
//            atlas finds the names in the listing it makes anyway (3-index/atlas.js): no file opened, written once.
// Depends:   memory.js (ExistsError), 9-ui/pocket.js (the browser's small key store; in Node a map)
// Test:      tests/cove.test.mjs
// Limits:    31 days in pocket, one entry per active hour and way (≈ 40 B) · a day in a sharing point = one name per
//            device · a day is written when the device runs again after it · the hours of a Nextcloud reach the moon
//            as days (atlas), the hours stay on this device.

import { ExistsError } from './memory.js';
import { pocket } from '../9-ui/pocket.js';

export const KEEP_DAYS = 31, FLOW_DIR = '.flow/', KEY = 'sign.flow', ME = 'me';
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

/** One transfer of this device: where = the sharing point's address · dir 'in' (written there) or 'out' (read from there). */
export const countFlow = (where, dir, bytes, now = Date.now()) => (dir === 'in' ? add(ME, where, bytes, 'move', now) : add(where, ME, bytes, 'move', now));
/** The address of a store, through its wrappers (sealed, read only, drop) → string | null. */
export function whereOf(store) {
  let s = store;
  for (let i = 0; s && i < 6 && !s.where; i++) s = s.store ?? s.inner ?? null;
  return s?.where ?? null;
}
/** A copy from one sharing point to another (routes.js): the way between two cards. */
export const countCopy = (from, to, bytes, now = Date.now()) => add(from, to, bytes, 'copy', now);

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
export function forgetFlows() { mem = { hours: {}, written: {} }; save(Date.now()); }
