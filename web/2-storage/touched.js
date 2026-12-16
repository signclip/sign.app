// touched.js — the wavelets the streams of a sharing point touched, each once, for any span of days (07.12., user: „es geht
//            um die Bytes unterschiedlicher Files“ · 08.12.: „Spannen können länger als 31 Tage sein“ · „das Gateway und das
//            Gerät sollen keine Begrenzung haben, wie viele gemessen werden“ · 11.12.: „Grenzen auflösen“).
//
// Purpose:   one record per wavelet, the same at the gateway (per root) and on a device (per sharing point):
//              [size, born, gone, here, away, day, reads, writes, day, reads, writes, …]   days = days since 1970 (UTC), 0 = never
//              born   the day it was first written · 0 = it lay there before it was first counted
//              gone   the day it was removed (written again = there again)
//              here   the last day it came as a copy from another sharing point · away: the last day it was copied to one
//              day, reads, writes   a triple per day it moved: how often it was read and written that day
//            sumsOf(values, a, b) reads a span a…b (both days included) from it, each wavelet once:
//              lay there   born before a · came: born in the span · copied: born in the span, as a copy
//              gone        removed in the span (removed before a = not counted · removed after b = still there at b)
//              read        read on a day of the span · its traffic = size × the reads and writes of the span's days
//            touchedOf(keep) keeps the records: per root a head and its parts, a part = the wavelets whose path hashes to
//            the same hex digits. A root starts with one part; past 2,000 wavelets a part it has 16, then 256, 4,096, 65,536.
//            Only the parts that changed are read and written, at most every `every` ms.
//              keep.get(key) → text | null · keep.put(key, text) · keep.del(key) · keep.roots?() → [root, …]
//              <root, base64url>/head.json = { n, sizes: { part: how many } } · <root>/<n>-<part>.json = { wavelets: [[path, …record]] }
// Depends:   –
// Test:      tests/touched.test.mjs · tests/gateway.test.mjs · tests/cove.test.mjs
// Limits:    how many: as many as the keep holds · a record ≈ 60 B + 12 B per day it moved, 10⁶ wavelets ≈ 100 MB in the keep
//            and in memory while their root is asked (a root at rest for 10 min leaves memory) · an ask over a root reads
//            every part of it once: 10⁶ wavelets ≈ 256 parts of ≈ 0.4 MB · a span: any, by the day · a wavelet gone and
//            written again counts as there since it was born · two processes on one root: a part written by both keeps the
//            last one's counts for that part · an ask reads at most 2,000 roots not yet in memory, the others answer null.

export const EVERY_MS = 60_000, PER_PART = 2_000, MOST_DIGITS = 4, MOST_LOADS = 2_000, REST_MS = 600_000;
const DAY = /^\d{4}-\d{2}-\d{2}$/;
/** Days since 1970 (UTC) of a moment in ms. */
export const dayNo = (ms) => Math.floor(ms / 864e5);
/** 'YYYY-MM-DD' or a day number → the day number · NaN when neither. */
export const dayNoOf = (d) => (typeof d === 'number' ? d : DAY.test(d ?? '') ? Date.parse(`${d}T00:00:00Z`) / 864e5 : NaN);
const b64 = (s) => { let t = ''; for (const c of new TextEncoder().encode(String(s))) t += String.fromCharCode(c); return btoa(t).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); };
const unb64 = (s) => new TextDecoder().decode(Uint8Array.from(atob(String(s).replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0)));
/** FNV-1a over the path's UTF-16 units → 8 hex digits: which part a wavelet lies in. */
export function hashOf(path) { let h = 0x811c9dc5; for (let i = 0; i < path.length; i++) { h ^= path.charCodeAt(i); h = Math.imul(h, 0x01000193); } return (h >>> 0).toString(16).padStart(8, '0'); }

/** Where a day's triple starts in a record; made when missing. */
function slot(v, day) { for (let i = v.length - 3; i >= 5; i -= 3) if (v[i] === day) return i; v.push(day, 0, 0); return v.length - 3; }
const fresh = () => [0, 0, 0, 0, 0];
/** One read ('out') or write ('in') of a wavelet on a day · size 0 = not told: the size it had stays. */
export function noteAt(v, dir, size, day) {
  const first = v.length === 5 && !v[2] && !v[4]; // nothing counted yet, neither gone nor copied away: this write makes it
  if (Number.isSafeInteger(size) && size > 0) v[0] = size;
  const i = slot(v, day);
  if (dir === 'in') { v[i + 2] += 1; if (first) v[1] = day; v[2] = 0; } else v[i + 1] += 1; // first seen as written: born that day · written again: there again
  return v;
}
const lastWrite = (v) => { let d = 0; for (let i = 5; i < v.length; i += 3) if (v[i + 2] > 0 && v[i] > d) d = v[i]; return d; };
/** What the keep held of a wavelet (o) joins what was counted since (v): the keep knows when it was born, the days add up. */
export function mergeInto(v, o) {
  if (!v[0]) v[0] = o[0] ?? 0;
  v[1] = o[1] ?? 0;
  if (!v[2] && o[2] && !(lastWrite(v) >= o[2])) v[2] = o[2];
  if ((o[3] ?? 0) > v[3]) v[3] = o[3]; if ((o[4] ?? 0) > v[4]) v[4] = o[4];
  for (let i = 5; i + 2 < o.length; i += 3) { const j = slot(v, o[i]); v[j + 1] += o[i + 1]; v[j + 2] += o[i + 2]; }
  return v;
}

/**
 * Each wavelet once, by what happened to it in the span a…b (day numbers, both included; 07.12., user: „welche Bytes sind
 * dazugekommen, wurden angesehen, sind nicht mehr da · wie viel von dem ausgehenden kam dazu, wie viel ist von vorher“ ·
 * 08.12.: „wenn wir Zeitspannen betrachten, was zählt dann als noch da und schon vorher drin“).
 *   still there   read · wrote (came) · wroteReadThere (came and seen) · ciThere (a copy from elsewhere) · coThere (copied elsewhere) · bothThere
 *   gone          readGone · wroteGone · wroteReadGone · readOldGone (lay there, seen, gone) · ciGone · coGone · bothGone ·
 *                 coGoneOwn (copied away, came in the span) · coGoneOld (copied away, lay there)
 *   deleted       every wavelet removed in the span · all: every wavelet the span touched, gone ones too
 *   over          what lay there and was written again in the span: 'came|copied.copied away.gone' → [bytes once, bytes written] (12.12.)
 *   cells         the 24 cases: 'origin.seen.copied away.gone' → [bytes once, bytes read (size × reads), bytes written (size × writes)] ·
 *                 origin = before (lay there at a) | came (from a device) | copied (from another sharing point)
 */
export function sumsOf(values, a = 0, b = Infinity) {
  const s = { read: 0, wrote: 0, all: 0, deleted: 0, readGone: 0, wroteGone: 0, wroteReadGone: 0, readOldGone: 0, ciThere: 0, coThere: 0, bothThere: 0, wroteReadThere: 0, ciGone: 0, coGone: 0, bothGone: 0, coGoneOwn: 0, coGoneOld: 0, cells: {}, over: {} };
  const within = (x) => x > 0 && x >= a && x <= b;
  for (const v of values) {
    if (!v) continue;
    const [size = 0, born = 0, gone = 0, here = 0, away = 0] = v;
    if (born > b || (gone > 0 && gone < a)) continue; // came after the span · gone before it
    let reads = 0, writes = 0;
    for (let i = 5; i + 2 < v.length; i += 3) if (v[i] >= a && v[i] <= b) { reads += v[i + 1]; writes += v[i + 2]; }
    const R = reads > 0, W = within(born), CI = W && within(here), CO = within(away), G = within(gone);
    if (G) s.deleted += size;
    if (!R && !writes && !W && !CO && !G) continue;
    s.all += size;
    const key = `${CI ? 'copied' : W ? 'came' : 'before'}.${R ? 1 : 0}.${CO ? 1 : 0}.${G ? 1 : 0}`, cell = (s.cells[key] ??= [0, 0, 0]);
    cell[0] += size; cell[1] += size * reads; cell[2] += size * (writes || (W ? 1 : 0)); // as often as it moved in the span
    if (!W && writes > 0) { const o = (s.over[`${within(here) ? 'copied' : 'came'}.${CO ? 1 : 0}.${G ? 1 : 0}`] ??= [0, 0]); o[0] += size; o[1] += size * writes; } // lay there, written again – from a device or as a copy (12.12.)
    if (G) {
      if (R) s.readGone += size; if (W) s.wroteGone += size; if (R && W) s.wroteReadGone += size; if (R && !W) s.readOldGone += size;
      if (CI) s.ciGone += size; if (CO) s.coGone += size; if (CI && CO) s.bothGone += size;
      if (CO && !CI) { if (W) s.coGoneOwn += size; else s.coGoneOld += size; }
    } else {
      if (R) s.read += size; if (W) s.wrote += size; if (R && W) s.wroteReadThere += size;
      if (CI) s.ciThere += size; if (CO) s.coThere += size; if (CI && CO) s.bothThere += size;
    }
  }
  return s;
}

/** keep: where the records lie (get · put · del · roots) · now: ms · every: how often what changed is written at most. */
export function touchedOf(keep, { now = () => Date.now(), every = EVERY_MS } = {}) {
  const roots = new Map(); // root → { wavelets: Map(path → record), n: hex digits | null (head not read), sizes, got: Set(part), dirty: Set(path), moves, at }
  let flushed = now(), busy = null;
  const entry = (root) => { const r = roots.get(root) ?? roots.set(root, { wavelets: new Map(), n: null, sizes: {}, got: new Set(), dirty: new Set(), moves: [], at: 0 }).get(root); r.at = now(); return r; };
  const partOf = (r, path) => hashOf(path).slice(0, r.n);
  const headKey = (root) => `${b64(root)}/head.json`, partKey = (root, n, part) => `${b64(root)}/${n}-${part}.json`;
  const soon = () => { if (now() - flushed >= every) flush().catch(() => {}); }; // in the background: nobody waits for it
  const recordOf = (r, path) => r.wavelets.get(path) ?? r.wavelets.set(path, fresh()).get(path);
  async function head(root, r) {
    if (r.n != null) return;
    let h = null;
    try { h = JSON.parse((await keep.get(headKey(root))) ?? 'null'); } catch { /* unreadable: counted anew */ }
    r.n = Number.isInteger(h?.n) && h.n >= 0 && h.n <= MOST_DIGITS ? h.n : 0;
    r.sizes = h?.sizes && typeof h.sizes === 'object' ? h.sizes : {};
  }
  /** A part from the keep joins what this process counted. */
  async function part(root, r, id) {
    if (r.got.has(id)) return;
    r.got.add(id);
    if (!r.sizes[id]) return; // nothing kept there yet
    let list = [];
    try { list = JSON.parse((await keep.get(partKey(root, r.n, id))) ?? 'null')?.wavelets ?? []; } catch (err) { if (!(err instanceof SyntaxError)) { r.got.delete(id); throw err; } }
    for (const [p, ...o] of list) { const v = r.wavelets.get(p); if (v) mergeInto(v, o); else r.wavelets.set(p, o); }
  }
  const everyPart = async (root, r) => { await head(root, r); const ids = Object.keys(r.sizes).filter((id) => !r.got.has(id)); for (let i = 0; i < ids.length; i += 16) await Promise.all(ids.slice(i, i + 16).map((id) => part(root, r, id))); };

  /** One wavelet read or written: root · path · size in bytes (0 = not told) · dir 'in' | 'out' · at: when, ms. */
  function note(root, path, size, dir, at = now()) { const r = entry(root); noteAt(recordOf(r, path), dir, size, dayNo(at)); r.dirty.add(path); soon(); }
  /** A wavelet removed: it no longer lies there, its bytes still count · size: as its sharing point told it before. */
  function forget(root, path, size = 0, at = now()) { const r = entry(root), v = recordOf(r, path); if (!v[0] && size > 0) v[0] = size; v[2] = dayNo(at); r.dirty.add(path); soon(); }
  /** A copy noted at a wavelet: which = 'here' (it came as one) | 'away' (it went as one). */
  function mark(root, path, size, which, at = now()) { const r = entry(root), v = recordOf(r, path); if (!v[0] && size > 0) v[0] = size; v[which === 'here' ? 3 : 4] = dayNo(at); r.dirty.add(path); soon(); }
  /** A wavelet moved within its root: its days go with it. */
  function rename(root, from, to) { const r = entry(root); r.moves.push([from, to]); r.dirty.add(from); r.dirty.add(to); soon(); }
  /** The size this process knows of a wavelet · 0 = unknown. */
  const sizeOf = (root, path) => roots.get(root)?.wavelets.get(path)?.[0] ?? 0;

  async function flushRoot(root, r) {
    const dirty = [...r.dirty], moves = r.moves;
    r.dirty = new Set(); r.moves = [];
    try {
      await head(root, r);
      for (const id of new Set(dirty.map((p) => partOf(r, p)))) await part(root, r, id);
      for (const [from, to] of moves) { const v = r.wavelets.get(from); if (!v) continue; r.wavelets.delete(from); const t = r.wavelets.get(to); if (t) mergeInto(t, v); else r.wavelets.set(to, v); }
      let ids = new Set(dirty.map((p) => partOf(r, p)));
      const groups = () => { const g = new Map(); for (const [p, v] of r.wavelets) { const id = partOf(r, p); if (ids === null || ids.has(id)) (g.get(id) ?? g.set(id, []).get(id)).push([p, ...v]); } return g; };
      let g = groups();
      for (const id of ids) r.sizes[id] = g.get(id)?.length ?? 0;
      const total = Object.values(r.sizes).reduce((x, y) => x + y, 0);
      let n = r.n; while (n < MOST_DIGITS && total > PER_PART * 16 ** n) n += 1;
      const old = n > r.n ? { n: r.n, ids: Object.keys(r.sizes) } : null;
      if (old) { await everyPart(root, r); r.n = n; r.sizes = {}; ids = null; g = groups(); r.got = new Set(g.keys()); for (const [id, list] of g) r.sizes[id] = list.length; } // more parts: every wavelet lands in its new one
      for (const [id, list] of g) await keep.put(partKey(root, r.n, id), JSON.stringify({ wavelets: list }));
      for (const id of ids ?? []) if (!g.has(id) && r.sizes[id] === 0) delete r.sizes[id];
      await keep.put(headKey(root), JSON.stringify({ n: r.n, sizes: r.sizes }));
      if (old) for (const id of old.ids) await keep.del(partKey(root, old.n, id)).catch(() => {});
    } catch (err) { for (const p of dirty) r.dirty.add(p); r.moves = [...moves, ...r.moves]; throw err; }
  }
  /** What changed goes into the keep: only the parts it lies in. */
  function flush() {
    if (busy) return busy;
    busy = (async () => {
      flushed = now();
      for (const [root, r] of roots) {
        if (r.dirty.size || r.moves.length) await flushRoot(root, r);
        else if (now() - r.at > REST_MS) roots.delete(root); // at rest: out of memory, the keep has it
      }
    })().finally(() => { busy = null; });
    return busy;
  }
  /** What happened to the wavelets in the span a…b (day numbers), each once, per root → Map(root → sumsOf | null). rootsAsked null = every root the keep knows. */
  async function since(rootsAsked, a, b = Infinity) {
    await flush().catch(() => {});
    const kept = rootsAsked || !keep.roots ? [] : await keep.roots().catch(() => []);
    const out = new Map(), asked = rootsAsked ?? [...new Set([...kept.map(unb64), ...roots.keys()])];
    let loads = 0;
    for (const root of asked) {
      const known = roots.get(root);
      if (known?.n == null && loads >= MOST_LOADS) { out.set(root, null); continue; }
      if (known?.n == null) loads += 1;
      const r = entry(root);
      try { await everyPart(root, r); out.set(root, sumsOf(r.wavelets.values(), a, b)); } catch { out.set(root, null); }
    }
    return out;
  }
  return { note, forget, mark, rename, flush, since, sizeOf, held: () => roots.size };
}
