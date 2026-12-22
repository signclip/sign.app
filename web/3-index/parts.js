// parts.js — the index in every sharing point, on the device and at atlas: one form, three readers (14.11.).
//
// Purpose:   reading every .sign one by one costs one request per wavelet (20,000 Takes ≈ 40,000 .sign ≈ 40,000
//            GETs over WebDAV). A part bundles one folder: the names and sizes of all its wavelets and the texts
//            of its .sign files. Fresh = the folder lists exactly these names and sizes; then nothing in the
//            folder is opened. Only the folder of this month changes, older months stay fresh.
//              index/<folder>.json    e.g. index/take/x/2026.11.json, index/chain/2026.11.json, index/root.json
//              { "folder": "take/x/2026.11", "wavelets": [[name, size], …], "texts": { name: text } }
//            Three readers, the same file:
//              in the sharing point   written by whoever may write there (own Nextcloud, the device, the signer of
//                                     a group); everyone who reads the sharing point reads it with it
//              on the device          cache for sharing points it may only read (group by read link, Sciebo
//                                     shared with me): index/<q_ or name>/<folder>.json in the device's own store
//              at atlas               the same cache in the atlas account, one prefix per account (Sign/ is
//                                     shared with atlas read only); from it atlas builds the index over all
//            A part is a cache, never the truth: rebuilt from the wavelets whenever it is missing or stale, and the
//            only wavelet Sign ever replaces (remove + write). Its texts keep their waveletmarks y_: a part that lies cannot
//            make an ambered wavelet say something else (buildIndex checks the waveletmark of every text, also from a part).
// Depends:   2-storage/at-once.js (any store with list, read, write, remove)
// Test:      tests/index.test.mjs
// Limits:    a part ≈ 1.1 × the .sign texts of its folder + ~60 B per file: a month of one person (150 Takes,
//            ~600 wavelets, ~300 .sign) ≈ 0.25 MB · fresh = same names and sizes (a change that keeps the size is
//            only seen by the waveletmark, or when the folder gets a new wavelet) · cost: one listing per folder
//            (as before) + one read per folder instead of one per .sign.
// Side by side (22.12.): folders and their wavelets are read AT_ONCE (24 from this device, 8 over the network) – before, one
//            after another; the listing of a whole sharing point is asked for once (its index/ lies in it already), and
//            of this device's own storage only the names (a wavelet never changes under its name).
// Read once (26.11.): a part of a sharing point is asked for again only when the listing shows it changed (its size,
//            and its time where the server tells one) – before, every build read every part again (one request
//            per folder, ≈ 0.25 MB per person and month, every 5 minutes). Kept per store while the app runs, at
//            most KEPT_MAX = 32 MiB of parts per store (then all of that store are let go and read once more).
//            A part kept this way is still checked against the folder's listing (fresh), exactly as a read one.
// Form (30.11.): a part says which form it has ("form": n); a part without one is of no known form: built anew.
//            A build that changes what a part holds raises PART_FORM by one. A part of another form is not fresh:
//            it is built anew from the files. A part of a HIGHER form than this build knows is left where it lies
//            (a newer build wrote it; two builds that both may write would otherwise replace each other's part at
//            every reading): this build keeps its own form in its cache, or reads the folder wavelet by file.
// EXTEND(S3, index): ETag of the folder instead of names and sizes, where the server gives it (Nextcloud does).

import { limit, LIMITS } from '../1-model/limits.js';
import { atOnce } from '../2-storage/at-once.js';

export const PARTS = 'index/';
/** The form of a part: raise it by one with every change to what makePart writes. */
export const PART_FORM = 1;
const enc = new TextEncoder(), dec = new TextDecoder();

/** Folder of a path ('' at the root) and the part that bundles it. */
export const folderOf = (path) => path.slice(0, Math.max(0, path.lastIndexOf('/')));
export const partOf = (folder) => `${PARTS}${folder || 'root'}.json`;

/** A part for one folder. files: [{ path, size }] · texts: Map(path → text). */
export function makePart(folder, wavelets, texts) {
  const name = (p) => p.slice(p.lastIndexOf('/') + 1);
  return JSON.stringify({
    form: PART_FORM,
    folder,
    files: wavelets.map((f) => [name(f.path), f.size ?? 0]),
    texts: Object.fromEntries(wavelets.filter((f) => texts.has(f.path)).map((f) => [name(f.path), texts.get(f.path)])),
  });
}

/** The form a part (parsed) says it has; none said = 0, a form no build writes. */
export const formOf = (part) => Number(part?.form ?? 0);

/** Is this part (parsed) the folder as listed now, in the form this build writes? */
export function fresh(part, folder, wavelets) {
  if (!part || formOf(part) !== PART_FORM || part.folder !== folder || !Array.isArray(part.files) || part.files.length !== wavelets.length) return false;
  const now = new Map(wavelets.map((f) => [f.path.slice(f.path.lastIndexOf('/') + 1), f.size]));
  return part.files.every(([n, s]) => now.has(n) && (now.get(n) == null || now.get(n) === s)); // no size told: the name says it is the same wavelet (local-storage.js)
}

const readPart = async (store, path) => { try { return JSON.parse(dec.decode(await store.read(path))); } catch { return null; } };
export const KEPT_MAX = LIMITS['index.parts'].value; // the preselection, 32 MiB; what counts: limit('index.parts')
const kept = new WeakMap(); // store → { parts: Map(path → { size, at, part }), bytes }
/** The part at path, read from the store only when its listing (f: { size, at? }) is not the one it was read under. */
async function readPartOnce(store, path, f) {
  const mine = kept.get(store) ?? kept.set(store, { parts: new Map(), bytes: 0 }).get(store);
  const have = mine.parts.get(path);
  if (have && have.size === (f.size ?? 0) && have.at === f.at) return have.part;
  const part = await readPart(store, path);
  if (have) { mine.bytes -= have.size; mine.parts.delete(path); }
  if (part && (f.size ?? 0) > 0) {
    if (mine.bytes + f.size > limit('index.parts')) { mine.parts.clear(); mine.bytes = 0; }
    mine.parts.set(path, { size: f.size, at: f.at, part });
    mine.bytes += f.size;
  }
  return part;
}
/** A part this reader just wrote anew: what was kept of it no longer counts. */
const forgetPart = (store, path) => { const mine = kept.get(store), have = mine?.parts.get(path); if (have) { mine.bytes -= have.size; mine.parts.delete(path); } };
const replace = async (store, path, text) => { await store.remove(path).catch(() => {}); await store.write(path, enc.encode(text)); };
const isSign = (p) => p.endsWith('.sign');
/** Reads of one sharing point at once (22.12.): from this device's disk · over the network (a browser keeps 6 lines per server open anyway). */
export const AT_ONCE = { here: 24, far: 8 };

/**
 * Every wavelet of a sharing point, .sign with its text, read through the parts.
 * store: the sharing point · write: true = may write its own index/ (refresh stale parts there) ·
 * cache: { store, prefix, all? } = where this reader keeps parts it may not write into the sharing point (device, atlas);
 * all: true = keep every part there, also the fresh ones the sharing point holds itself (an atlas, whose index/ is
 * shared further up: composeAtlas) — one listing of the cache per reading, a write only for a part that changed.
 * under: [prefix] = read only these folders (default: all) · listed: the whole listing, by a caller who has it (then under only chooses).
 * → { files: [{ path, size, text? }], skipped: [{ path, error }], read: number of .sign opened one by one }
 */
export const BESIDE = 'connections/';

export async function readThroughParts(store, { write = false, cache = null, under = null, listed: given = null } = {}) {
  // under: only these folders (prefixes) are listed, e.g. the folders of this month — what a large sharing point asks often (self.js)
  // given (22.12.): the whole listing, by a caller who has it already · the names alone where a name says it is the same wavelet (local-storage.js)
  const names = Boolean(store.names) && !given;
  const all = given ?? (under ? (await Promise.all(under.map((prefix) => store.list(prefix, names ? { sizes: false } : undefined)))).flat() : await store.list('', names ? { sizes: false } : undefined));
  const listed = all.filter((f) => !f.path.startsWith(PARTS) && !f.path.startsWith(BESIDE) && (!given || !under || under.some((prefix) => f.path.startsWith(prefix)))); // connections/ (29.11.): my contacts on the device – no part of any index
  const parts = under && !given ? await store.list(PARTS).catch(() => []) : all.filter((f) => f.path.startsWith(PARTS)); // in the listing already, where all of it was listed (22.12.: asked for a second time until now)
  const own = new Map(parts.map((f) => [f.path, f]));
  const keptHere = cache?.all ? new Map((await cache.store.list(cache.prefix).catch(() => [])).map((f) => [f.path, f.size ?? 0])) : null;
  const byFolder = new Map();
  for (const f of listed) (byFolder.get(folderOf(f.path)) ?? byFolder.set(folderOf(f.path), []).get(folderOf(f.path))).push(f);
  const skipped = [], gate = atOnce(store.names ? AT_ONCE.here : AT_ONCE.far);
  let read = 0;

  /** One folder: its part as it is, or its .sign wavelets that the part does not know, and the part made again. → its wavelets, .sign with its text */
  async function folderThrough(folder, wavelets) {
    const at = partOf(folder), cached = cache ? `${cache.prefix}${at.slice(PARTS.length)}` : null;
    let part = own.has(at) ? await gate(() => readPartOnce(store, at, own.get(at))) : null;
    const newer = formOf(part) > PART_FORM; // written by a newer build: it stays, this build does not write over it
    if (!fresh(part, folder, wavelets) && cached) part = await readPart(cache.store, cached);
    if (part && (formOf(part) !== PART_FORM || !Array.isArray(part.files))) part = null; // another form: nothing of it is used
    const ok = fresh(part, folder, wavelets), sizes = new Map(part?.files ?? []);
    if (!ok && wavelets.some((f) => f.size == null)) { // the names alone were listed: a part to be made anew needs the sizes of its folder
      const sized = new Map((await store.list(folder ? `${folder}/` : '')).map((f) => [f.path, f.size]));
      wavelets = wavelets.map((f) => (f.size == null ? { ...f, size: sized.get(f.path) ?? 0 } : f));
    }
    const texts = new Map();
    await Promise.all(wavelets.filter((f) => isSign(f.path)).map(async (f) => {
      const name = f.path.slice(f.path.lastIndexOf('/') + 1), known = part?.texts?.[name];
      if (ok || (known != null && sizes.get(name) === (f.size ?? 0))) { texts.set(f.path, known); return; }
      try { texts.set(f.path, dec.decode(await gate(() => store.read(f.path)))); read += 1; } catch (err) { skipped.push({ path: f.path, error: String(err.message ?? err) }); }
    }));
    if (!ok) {
      const text = makePart(folder, wavelets, texts);
      if (write && !newer) { forgetPart(store, at); await replace(store, at, text).catch(() => {}); } // the sharing point's own index/, for every reader
      if (cached) await replace(cache.store, cached, text).catch(() => {});
    } else if (keptHere && part) {
      const text = makePart(folder, wavelets.map((f) => (f.size == null ? { ...f, size: sizes.get(f.path.slice(f.path.lastIndexOf('/') + 1)) ?? 0 } : f)), texts);
      if (keptHere.get(cached) !== enc.encode(text).length) await replace(cache.store, cached, text).catch(() => {});
    }
    return wavelets.map((f) => ({ ...f, size: f.size ?? sizes.get(f.path.slice(f.path.lastIndexOf('/') + 1)) ?? 0, ...(texts.has(f.path) ? { text: texts.get(f.path) } : {}) }));
  }
  const out = await Promise.all([...byFolder].map(([folder, wavelets]) => folderThrough(folder, wavelets))); // side by side (22.12.): one after another, a year of months behind a line of 80 ms took 10 s
  return { files: out.flat(), skipped, read };
}

/** Prefix for the parts of one sharing point inside a reader's own store: index/<id or name>/. */
/**
 * How large the index parts of a sharing point are (30.11.): those in its own index/ where someone built them there,
 * else those this reader keeps of it (cache: { store, prefix }). atolls (index/words/) do not count. One small listing.
 * → bytes; 0 = never read by anyone this reader knows of
 */
export async function partsSize(store, cache = null) {
  const sum = (list, base) => list.filter((f) => !f.path.startsWith(`${base}words/`)).reduce((a, f) => a + (f.size ?? 0), 0);
  const own = sum(await store.list(PARTS).catch(() => []), PARTS);
  return own || !cache ? own : sum(await cache.store.list(cache.prefix).catch(() => []), cache.prefix);
}

export const cachePrefix = (id) => `${PARTS}${String(id).replace(/[^0-9A-Za-z_.-]/g, '_')}/`;

