// flow-count.js — the streams this device moves, counted at every transfer (05.12., user: „einmal gezählt bei jeder
// Dateiübertragung … von wo nach wo … welche zwischen den sharing points liefen“).
//
// Purpose:   a stream = an entry: from → to, the hour, bytes, how many. This device counts
//              its reads and writes   a sharing point → me (read) · me → a sharing point (written); webdav.js and
//                                     gateway-store.js call countFlow at every transfer
//              its copies            a sharing point → another (routes.js copyRoute calls countCopy): the line between
//                                     two cards; its bytes are in the reads and writes too, a copy only names the way
//            Kept in pocket per hour for 31 days (11.12.). Every day gone by lands for good as one chain in this
//            device's LocalStorage (17.12., user: „Sollen dauerhaft in einer Chain und Index gespeichert“):
//              chain/<YYYY.MM>/(flow)'t(<YYYY.MM.DD>)!(u_…).chain.sign   the form: 1-model/flow-line.js
//            each day's chain builds on the day before ({:chain.1}), so all days are one chain; the index reads it like
//            every chain (3-index/index.js flows). A day that is in its chain leaves pocket after 31 days; flowsIn()
//            reads pocket where it has the day and the chain for every day before. A Nextcloud tells its fjord, its streams it keeps to itself, so a day gone by
//            lands in the sharing point itself as one empty wavelet whose name says the day's sums of this device:
//              .flow/<YYYY-MM-DD>.<device>~<in>~<out>~<reads>~<writes>
//            atlas finds the names in the listing it makes anyway (3-index/atlas.js): no wavelet opened, written once.
//              the wavelets touched  per sharing point each wavelet once, its days (07.12., user: „es geht um die Bytes
//                                 unterschiedlicher Wavelets“): touched.js, the same records as at the gateway, kept in
//                                 this device's LocalStorage under .touched/ (keepTouchedIn; before that in memory)
// Depends:   memory.js (ExistsError, MissingError), touched.js, pocket.js (the browser's small key store; in Node a map)
// Test:      tests/cove.test.mjs
// Limits:    the hours of 31 days in pocket, one entry per active hour and way (≈ 40 B); a day older than that stays
//            in pocket only until its chain is written · a day's chain ≈ 70–110 B per line, a year ≈ 365 wavelets ·
//            a day is chained when the app runs its upkeep after it · a day in a sharing point = one name per
//            device · a day is written when the device runs again after it · the hours of a Nextcloud reach the moon
//            as days (atlas), the hours stay on this device · the wavelets touched: as many as LocalStorage holds, written at
//            most every 5 s, only what this device read and wrote · a part is removed, then written: a stop in between
//            loses that part's counts.

import { ExistsError, MissingError } from './memory.js';
import { touchedOf, dayNo } from './touched.js';
import { pocket } from './pocket.js';
import { newId, writeId } from '../1-model/ids.js';
import { signed } from '../1-model/crypto.js';
import { buildName } from '../1-model/wavelet-name.js';
import { flowChainText, readFlowLines, isFlowName, dayLabel, FLOW_WORD } from '../1-model/flow-line.js';

export const KEEP_DAYS = 31, FLOW_DIR = '.flow/', KEY = 'sign.flow', ME = 'me', TOUCH_DIR = '.touched/', TOUCH_EVERY_MS = 5_000;
export const dayOf = (ms) => new Date(ms).toISOString().slice(0, 10);
const hourKey = (ms) => new Date(ms).toISOString().slice(0, 13); // 2026-12-05T14
const NAME = /^\.flow\/(\d{4}-\d{2}-\d{2})\.([^~/]+)~(\d+)~(\d+)~(\d+)~(\d+)$/;
const SEP = '\u0001';

let mem = null;
function load() {
  if (mem) return mem;
  mem = pocket.json(KEY, null);
  mem = mem && typeof mem === 'object' && mem.hours ? { hours: mem.hours, days: mem.days ?? {}, written: mem.written ?? {}, chained: mem.chained ?? {}, below: mem.below ?? null } : { hours: {}, days: {}, written: {}, chained: {}, below: null };
  return mem;
}
function save(now) {
  const m = load(), oldest = hourKey(now - KEEP_DAYS * 864e5);
  for (const h of Object.keys(m.hours)) { // an hour older than 31 days joins its day: the streams stay, by the day (11.12.)
    if (h >= oldest) continue;
    if (m.chained[h.slice(0, 10)]) { delete m.hours[h]; continue; } // its day stands in the chain for good (17.12.)
    const d = (m.days[h.slice(0, 10)] ??= {});
    for (const [k, c] of Object.entries(m.hours[h])) { const x = (d[k] ??= [0, 0]); x[0] += c[0]; x[1] += c[1]; }
    delete m.hours[h];
  }
  pocket.set(KEY, JSON.stringify(m)); // full or private: counted in memory
}
function add(from, to, bytes, kind, now, times = 1) {
  if (!from || !to) return;
  const m = load(), h = (m.hours[hourKey(now)] ??= {}), k = `${from}${SEP}${to}${SEP}${kind}`, c = (h[k] ??= [0, 0]);
  c[0] += Number.isSafeInteger(bytes) && bytes > 0 ? bytes : 0; c[1] += times;
  save(now);
}

/** What a read was (06.12., user: „wie viel Ansichten und wie viel anderes“): a take's own wavelet = 'view' · a .sign, a .json, a dot folder (index, keys, atolls, flows) or unknown = 'move'. */
export const kindOfPath = (path) => { const p = String(path ?? ''), name = p.split('/').pop(); return !name || p.startsWith('.') || p.includes('/.') || /\.(sign|json)$/i.test(name) ? 'move' : 'view'; };
/** A run of pieces (17.12., TODO cove · streams): the pieces of one wavelet, each within RUN_MS of the one before – one read. */
export const RUN_MS = 30 * 60_000;
const runs = new Map(); // where + path → the last piece read (ms)
function runBegins(where, path, from, now) {
  const k = `${where}${SEP}${path}`, last = runs.get(k), begins = from === 0 || !(last != null && now - last < RUN_MS);
  runs.set(k, now);
  if (runs.size > 4096) for (const [x, t] of runs) if (now - t >= RUN_MS) runs.delete(x);
  return begins;
}
/**
 * One transfer of this device: where = the sharing point's address · dir 'in' (written there) or 'out' (read from there) ·
 * path: what was read · piece: { from } when a range of it was read (17.12.: „a read in pieces counts once per wavelet and
 * run“) – its bytes count every time, the read once, at the piece from 0 or after RUN_MS without one; the wavelet's size
 * stays as it was known (a piece is a part of it). A read of unknown size (bytes 0) counts as a read alone.
 */
export const countFlow = (where, dir, bytes, now = Date.now(), path = '', piece = null) => {
  const once = piece ? (runBegins(where, path, piece.from ?? 0, now) ? 1 : 0) : 1;
  if (path && once) touch(where, path, piece ? 0 : bytes, dir, now);
  return dir === 'in' ? add(ME, where, bytes, 'move', now, once) : add(where, ME, bytes, kindOfPath(path), now, once);
};

/** A keep in memory: until the app gives a store, and in the tests. */
const memoryKeep = () => { const m = new Map(); return { get: async (k) => m.get(k) ?? null, put: async (k, v) => { m.set(k, v); }, del: async (k) => { m.delete(k); }, roots: async () => [...new Set([...m.keys()].map((k) => k.split('/')[0]))] }; };
/** A keep in a store of this device (LocalStorage): .touched/<sharing point>/head.json and its parts. A wavelet there is never written over, so the old part goes first. */
const storeKeep = (store) => ({
  async get(key) { try { return new TextDecoder().decode(await store.read(TOUCH_DIR + key)); } catch (err) { if (err instanceof MissingError) return null; throw err; } },
  async put(key, text) { try { await store.remove(TOUCH_DIR + key); } catch { /* new */ } await store.write(TOUCH_DIR + key, new TextEncoder().encode(text)); },
  async del(key) { try { await store.remove(TOUCH_DIR + key); } catch { /* gone */ } },
  async roots() { return [...new Set((await store.list(TOUCH_DIR)).map((f) => f.path.slice(TOUCH_DIR.length).split('/')[0]))]; },
});
let T = touchedOf(memoryKeep());
/** Where this device keeps the wavelets it touched (11.12., user: „das Gerät soll keine Begrenzung haben, wie viele gemessen werden“): its LocalStorage, as many as it holds. */
export function keepTouchedIn(store) { T = touchedOf(storeKeep(store), { every: TOUCH_EVERY_MS }); }
const own = (where, path) => !where || !path || String(path).startsWith('.'); // the index, keys, flows: what the sharing point keeps for itself
/** A wavelet of a sharing point read or written: each wavelet once, its size and its days (07.12.). */
function touch(where, path, bytes, dir, now) { if (!own(where, path)) T.note(where, path, bytes, dir, now); }
/** A wavelet removed from a sharing point: it no longer lies there, its bytes still count as touched. */
export function untouch(where, path, now = Date.now()) { if (!own(where, path)) T.forget(where, path, 0, now); }
/** A copy noted at a wavelet: here = it came as one, away = it went as one. */
function mark(where, path, bytes, which, now) { if (!own(where, path)) T.mark(where, path, bytes, which, now); }
/** A wavelet moved within a sharing point: its days go with it. */
export function retouch(where, from, to) { if (!own(where, from)) T.rename(where, from, to); }
/** What happened to the wavelets from … to (ms), each once, per sharing point (2-storage/touched.js sumsOf) → [{ t, from: where, to: where, kind: 'touched', ...sums }] */
export async function touchedHere(from, to = Date.now()) {
  const a = Number.isFinite(from) ? from : 0, out = [];
  for (const [where, sums] of await T.since(null, dayNo(a), dayNo(Number.isFinite(to) ? to : Date.now()))) if (sums) out.push({ t: a, from: where, to: where, bytes: 0, n: 0, kind: 'touched', ...sums });
  return out;
}
/** A store that can tell its gateway a copy (gateway-store.js copied), through its wrappers → the store | null. */
export function tellerOf(store) {
  let s = store;
  for (let i = 0; s && i < 6 && typeof s.copied !== 'function'; i++) s = s.store ?? s.inner ?? null;
  return typeof s?.copied === 'function' ? s : null;
}
/** The address of a store, through its wrappers (ambered, read only, drop) → string | null. */
export function whereOf(store) {
  let s = store;
  for (let i = 0; s && i < 6 && !s.where; i++) s = s.store ?? s.inner ?? null;
  return s?.where ?? null;
}
/** A copy from one sharing point to another (routes.js): the way between two cards. */
export const countCopy = (from, to, bytes, now = Date.now(), path = '') => { if (path) { mark(from, path, bytes, 'away', now); mark(to, path, bytes, 'here', now); } return add(from, to, bytes, 'copy', now); }; // a copy: the wavelet copied away there, copied here here (07.12.)

/** Every entry from … to (ms) → [{ t, from, to, bytes, n, kind }] (t = the hour's start). */
export function flowsHere(from, to) {
  const m = load(), out = [], a = hourKey(from), b = hourKey(to);
  for (const [d, ways] of Object.entries(m.days)) {
    if (d < a.slice(0, 10) || d > b.slice(0, 10)) continue;
    const t = Date.parse(`${d}T00:00:00Z`);
    for (const [k, c] of Object.entries(ways)) { const [f, w, kind] = k.split(SEP); out.push({ t, from: f, to: w, bytes: c[0], n: c[1], kind }); }
  }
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

/** The path of one day's chain in a store of this device. */
export const flowChainPath = (day, u) => `chain/${dayLabel(day).slice(0, 7)}/${buildName({ words: [FLOW_WORD], time: dayLabel(day), u, kind: 'chain', ext: 'sign' })}`;

/**
 * Every day gone by that has no chain yet lands as one in store (this device's LocalStorage), each on the one before
 * (17.12.). device: q_ · person: n_ · markKnot: signs it when there is one · labels: Map(address → label) → how many
 */
export async function writeFlowChains(store, { device, person, markKnot = null, labels = new Map() }, now = Date.now()) {
  if (!store || !device?.startsWith?.('q_') || !person?.startsWith?.('n_')) return 0;
  const m = load(), today = dayOf(now), days = new Map();
  for (const e of flowsHere(0, now)) { const d = dayOf(e.t); if (d < today && !m.chained[d]) (days.get(d) ?? days.set(d, []).get(d)).push(e); }
  let n = 0;
  for (const [day, entries] of [...days].sort((a, b) => (a[0] < b[0] ? -1 : 1))) {
    const id = newId({ q: device, n: person, now }), idText = writeId(id);
    const text = await signed(markKnot, flowChainText({ id: idText, device, day, entries, labels, below: m.below, me: ME }));
    try { await store.write(flowChainPath(day, id.u), new TextEncoder().encode(text)); } catch (err) { if (!(err instanceof ExistsError)) throw err; }
    m.chained[day] = id.u; m.below = idText; delete m.days[day]; n += 1;
    save(now);
  }
  return n;
}

/**
 * Every entry from … to (ms), from pocket where it has the day, from the chains in store for every other day (17.12.)
 * → [{ t, from, to, bytes, n, kind }]. store: this device's LocalStorage (list, read) or null = pocket only.
 */
export async function flowsIn(store, from, to) {
  const near = flowsHere(from, to), have = new Set(near.map((e) => dayOf(e.t)));
  if (!store?.list) return near;
  const a = dayOf(Math.max(0, from)), b = dayOf(to), out = [...near];
  let listed = [];
  try { listed = await store.list('chain/'); } catch (err) { if (!(err instanceof MissingError)) throw err; }
  for (const f of listed) {
    if (!isFlowName(f.path)) continue;
    const d = /'t\((\d{4})\.(\d{2})\.(\d{2})\)/.exec(f.path);
    const day = d && `${d[1]}-${d[2]}-${d[3]}`;
    if (!day || day < a || day > b || have.has(day)) continue;
    have.add(day);
    for (const e of readFlowLines(new TextDecoder().decode(await store.read(f.path)), { me: ME })) if (e.t >= from - 36e5 && e.t <= to) out.push(e);
  }
  return out;
}

/** For the tests: start empty. */
export function forgetFlows() { mem = { hours: {}, days: {}, written: {}, chained: {}, below: null }; save(Date.now()); T = touchedOf(memoryKeep()); }
