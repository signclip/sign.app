// index.js — what the index knows and how it answers. Computed, never the truth.
//
// Purpose:   tables named after our terms, all rebuilt from the wavelets at any time:
//              strands        id → kind, head (from :x wavelets and from the chains that define them); :x also lead = sticky words
//              chains         id → head, definitions, lines, the chain below (bottom {:chain.1})
//              sharingPoints  u_ (whole, from the wavelet name) → paths in every sharing point
//              context        word (NFC, lower case) → :x strands that contain it
//              weave          id → wavelets that point to it (define it, came from it, build on it)
//              takes          chains whose top line waits for a Take ({:_.1})
//              similar        chains whose top line holds a similar ({:?.1} or ?( )), live or kept: the log of similars
//            Video, audio and Parquet are never opened: chains define them, names locate them.
// Depends:   1-model (wavelet, ids, wavelet-name)
// Test:      tests/storage.test.mjs, tests/share.test.mjs
// Ambers:     with keys, every .sign is checked against the z_ of its q_; keys come only along a chain of
//            trust from the roots given (this device, signers known from join), see trust().
// Parts:     read through index/ parts (parts.js): one form in the sharing point, on the device, at atlas.
// Limits:    in memory: ~200–300 B per wavelet → 10⁵ Takes (~5·10⁵ wavelets) ≈ 100–150 MB.
//            Lookups are Map reads (~1 µs); versions walk the chain (~1 µs per step).
// Building (26.11., measured on a desktop, a phone ≈ 3–5 × slower): ≈ 1 ms per Take when every waveletmark is checked
//            (2,000 Takes ≈ 2 s), three quarters of it the ambers. So: a waveletmark that held once for a text is not
//            checked again (waveletmarkedBy: the same text and the same key give the same answer; texts kept up to
//            PROVEN_MAX = 64 million characters, then all let go) – a second build ≈ 0.3 ms per Take; while it
//            builds the page gets its turn after every CALM_MS = 12 ms of work; and what this device writes is
//            added at once (addFiles, ≈ 0.1–0.5 ms per wavelet) instead of building everything anew (follow.js).
// EXTEND(S3, index): folders whose ETag is unchanged are not even listed (parts.js).
// EXTEND(S14, index): tables in SQLite when one reader holds more than ~10⁶ wavelets (atlas).
// Vectors:   one more table, in its own wavelet (vectors.js, 26.11.): what a method computed from a strand, compared by nearness.

import { hasFlowLines, readFlowLines } from '../1-model/flow-line.js';
import { readWavelet } from '../1-model/wavelet.js';
import { readId, idKey, uOf } from '../1-model/ids.js';
import { readName, flatWords } from '../1-model/wavelet-name.js';
import { checkWitness } from '../1-model/crypto.js';
import { leadOf } from '../1-model/context.js';
import { readThroughParts, cachePrefix } from './parts.js';
import { limit, LIMITS } from '../1-model/limits.js';

const CALM_MS = 12;
const pause = () => (globalThis.scheduler?.yield ? globalThis.scheduler.yield() : new Promise((done) => setTimeout(done, 0))); // yield: no 4 ms wait as a nested timer has
/** A clock for long work: due() is true once CALM_MS of work have passed since the last pause. */
const calm = () => { let since = performance.now(); return { due: () => performance.now() - since >= CALM_MS, rest: async () => { await pause(); since = performance.now(); } }; };

const norm = (w) => w.normalize('NFC').toLowerCase();
const add = (map, key, value) => (map.get(key) ?? map.set(key, new Set()).get(key)).add(value);
const refsIn = (text) => [...(text ?? '').matchAll(/:(~?[a-z?_]+(?:-[a-z]+)*\.\d+)/g)].map((m) => m[1]); // :~w.1 too (G10)

/** The chain this one stands on (its lowest row is only {:chain.n}), as a key, or null. wavelet: { defs, rows } */
export function belowOf(wavelet) {
  const lone = wavelet.rows.at(-1)?.items, id = lone?.length === 1 && lone[0].items?.length === 1 && lone[0].items[0].kind === 'chain' ? wavelet.defs.get(lone[0].items[0].name)?.id : null;
  return id ? idKey(id) : null;
}
const WAITS = /\{:_\.\d+\}/, SEARCHES = /\{:\?\.\d+\}|\?\(/; // a top row that waits for a take · one that is a search
/**
 * A take kept without a word (22.12.): a chain with a picture, a sound or landmarks of its own and no context, standing on none.
 * It has no .x.sign – whoever finds takes by their context asks here too (tables.js, atolls.js), else nobody else sees it.
 */
export function isBare(wavelet) {
  const own = [...wavelet.defs.values()].filter((d) => d.id && !d.echo), top = wavelet.rows[0]?.text ?? '';
  return own.some((d) => ['v', 'a', 'l'].includes(d.kind)) && !own.some((d) => d.kind === 'x') && !WAITS.test(top) && !SEARCHES.test(top) && !belowOf(wavelet);
}

export class Index {
  constructor() {
    this.tables = { strands: new Map(), chains: new Map(), sharingPoints: new Map(), context: new Map(), weave: new Map(), takes: new Set(), similar: new Set(), flows: new Map() };
  }

  /** Every path is known by its name: kind and u_ without opening the file. */
  addPath(store, path) {
    const u = readName(path.slice(path.lastIndexOf('/') + 1))?.u;
    if (u) add(this.tables.sharingPoints, u, `${store}:${path}`);
  }

  /** A .sign file: read it into the tables. Returns its key or null. */
  addText(text, from = null) {
    const wavelet = readWavelet(text);
    if (!wavelet.head.id) return null;
    const key = idKey(wavelet.head.id);
    if (wavelet.kind === 'x') {
      const lead = [...new Set(wavelet.rows.flatMap((row) => leadOf(row.text)))]; // sticky words: a series (15.11.)
      const words = [...new Set(wavelet.rows.flatMap((row) => flatWords(row.text)))]; // as written: a card shows them at once, without reading the wavelet again (30.11.)
      this.tables.strands.set(key, { key, kind: 'x', head: wavelet.head, from, lead, words });
      for (const w of words) add(this.tables.context, norm(w), key);
      return key;
    }
    if (wavelet.kind !== 'chain') return null;
    const idOf = (name) => wavelet.defs.get(name)?.id;
    this.tables.chains.set(key, { key, head: wavelet.head, defs: wavelet.defs, lines: wavelet.rows, from, below: belowOf(wavelet) });
    for (const d of wavelet.defs.values()) {
      if (!d.id) continue;
      add(this.tables.weave, idKey(d.id), key);
      if (!['chain', 'sharing-point', '?', '_'].includes(d.kind) && !this.tables.strands.has(idKey(d.id))) this.tables.strands.set(idKey(d.id), { key: idKey(d.id), kind: d.kind, head: null, from: null });
      for (const src of refsIn(d.echo)) if (idOf(src)) add(this.tables.weave, idKey(idOf(src)), idKey(d.id)); // came from
    }
    const top = wavelet.rows[0]?.text ?? '';
    if (WAITS.test(top)) this.tables.takes.add(key);
    if (SEARCHES.test(top)) this.tables.similar.add(key);
    if (hasFlowLines(wavelet)) this.tables.flows.set(key, readFlowLines(wavelet, { me: wavelet.head.id?.q ?? 'me' })); // a day's streams (17.12., 1-model/flow-line.js): its device stands for `me`
    return key;
  }

  /** :x strands with the word; with { through: true } also the chains that use them. */
  context(word, { through = false } = {}) {
    const hits = [...(this.tables.context.get(norm(word)) ?? [])];
    const chains = through ? hits.flatMap((k) => [...(this.tables.weave.get(k) ?? [])]).filter((k) => this.tables.chains.has(k)) : [];
    return [...hits.map((k) => this.tables.strands.get(k)), ...[...new Set(chains)].map((k) => this.tables.chains.get(k))];
  }

  strand(idText) { return this.tables.strands.get(idKey(readId(idText))) ?? null; }
  chain(idText) { return this.tables.chains.get(idKey(readId(idText))) ?? null; }

  /** Where copies lie (all sharing points), found by u_ in the name. */
  sharingPoints(idText) { return [...(this.tables.sharingPoints.get(uOf(readId(idText))) ?? [])]; }

  /** Wavelets that point to this id: define it, came from it, build on it. */
  weave(idText) { return [...(this.tables.weave.get(idKey(readId(idText))) ?? [])]; }

  /** All versions of a chain, newest first: walk down to the first, then up again. */
  versions(idText) {
    let first = this.tables.chains.get(idKey(readId(idText)));
    if (!first) return [];
    while (first.below && this.tables.chains.has(first.below)) first = this.tables.chains.get(first.below);
    const out = [first];
    for (let c = first; c;) {
      c = [...(this.tables.weave.get(c.key) ?? [])].map((k) => this.tables.chains.get(k)).find((x) => x?.below === c.key);
      if (c) out.push(c);
    }
    return out.reverse();
  }

  /** The lines of a chain with everything below it, newest first (what the app shows on ↓). */
  lines(idText) {
    const out = [];
    for (let c = this.chain(idText); c; c = c.below ? this.tables.chains.get(c.below) : null) out.push(...c.lines.filter((l) => !/^\{:chain\.\d+\}$/.test(l.text)));
    return out;
  }

  /** The streams of every flow chain read, from … to (ms) → [{ t, from, to, kind, bytes, n, chain }] (17.12.) */
  flows(from = 0, to = Infinity) {
    const out = [];
    for (const [chain, entries] of this.tables.flows) for (const e of entries) if (e.t >= from && e.t <= to) out.push({ ...e, chain });
    return out;
  }

  takes() { return [...this.tables.takes].map((k) => this.tables.chains.get(k)); }
  similar() { return [...this.tables.similar].map((k) => this.tables.chains.get(k)); }
}

/** Check keys announced in a .sign: devices in a list, signers in a sharing-point.sign → [[q_…, z_…]]. */
export function announcedKeys(text) {
  return [...text.matchAll(/^:sharing-point(?:\.\d+)?[^\n]*?!\((q_[0-9A-Z]+) z_([0-9A-Z]+)\)/gm)].map((m) => [m[1], m[2]]);
}

export const PROVEN_MAX = LIMITS['index.proven'].value; // the preselection, 64 million characters; what counts: limit('index.proven')
const proven = new Map(); // text → the key z_ its waveletmark held for
let provenSize = 0;
/** Does the waveletmark of this text hold for this key? Checked once per text and key; a waveletmark that did not hold is checked again every time. */
async function waveletmarkedBy(z, text) {
  if (proven.get(text) === z) return true;
  const ok = await checkWitness(z, text);
  if (ok) {
    if (provenSize + text.length > limit('index.proven')) { proven.clear(); provenSize = 0; }
    if (!proven.has(text)) provenSize += text.length;
    proven.set(text, z);
  }
  return ok;
}

const headQ = (text) => /^:[^\n!]*!\((q_[0-9A-Z]+)/.exec(text)?.[1] ?? null;
const waveletmarkedHead = (text) => / y_/.test(text.slice(0, text.indexOf('\n') >>> 0));

/**
 * Chain of trust (14.11.): a key announced in a wavelet counts only when that wavelet is waveletmarked by a key already
 * known. Roots come from the caller: this device's own z_, and the signers learned at join (project.json,
 * a group's join answer). From there: own list (waveletmarked by this device) → the other own devices; a group's
 * within/ (waveletmarked by its signer) → its members' devices → their Takes and templates. A wavelet that announces
 * its own key (a hello in a drop, anything put there by someone) proves nothing and stays unwitnessed.
 * Repeats until no new key comes (≤ depth of the chain, usually 2–3 rounds).
 */
async function trust(waveletmarked, roots) {
  const known = { ...roots };
  const turn = calm();
  for (let grew = true; grew;) {
    grew = false;
    for (const s of waveletmarked) {
      if (s.ok || !waveletmarkedHead(s.text)) continue;
      const q = headQ(s.text), z = known[q];
      if (!z || s.tried === z) continue;
      s.tried = z;
      s.ok = await waveletmarkedBy(z, s.text);
      if (turn.due()) await turn.rest();
      if (s.ok) for (const [aq, az] of announcedKeys(s.text)) if (!known[aq]) { known[aq] = az; grew = true; }
    }
  }
  for (const s of waveletmarked) if (s.entry) s.entry.witnessed = Boolean(s.ok);
  return known;
}

/**
 * Read every sharing point through its parts (parts.js): a fresh part = one read per folder, else the .sign
 * wavelets one by one (and the part is made again). Video, audio and Parquet are never opened.
 * stores: [{ name, store, write?, id? }] · write: this reader may refresh the sharing point's own index/ ·
 * id: name of its parts in the cache (default: name).
 * keys: { q_…: z_… } roots of trust (this device, signers known from join), or null = no checking.
 * cache: a store of this reader (device: its own store; atlas: the atlas account) for parts it cannot write
 * into the sharing point, under index/<id>/. keepAll: keep every part there (atlas: its index/ is shared further up).
 * witnessed: true (waveletmarked by a trusted key) · false (missing, wrong, or no trusted key: shown apart, not used).
 * index.read = .sign wavelets opened one by one (0 when every part was fresh).
 * onRead(index) (22.12.): the tables are full, `witnessed` is not said yet – checking the ambers of 2,000 takes takes a second or
 * more on a phone, and the line and Similar can be seen meanwhile.
 */
export async function buildIndex(stores, { keys = null, cache = null, keepAll = false, onStore = null, onRead = null } = {}, index = new Index()) { // onStore(read, of, { name, id, done }): before and after each sharing point (17.12.: the index is seen filling, bloom-work.js)
  index.skipped = []; // [{ store, path?, error }]: not part of the tables, never stops the rest (a brought-in
  //                     sharing point may be offline or hold a wavelet this version cannot read)
  index.read = 0;
  const waveletmarked = [], turn = calm();
  let at = 0;
  for (const { name, store, write = false, id = null } of stores) {
    let got;
    onStore?.(at, stores.length, { name, id, done: false });
    try { got = await readThroughParts(store, { write, cache: cache ? { store: cache, prefix: cachePrefix(id ?? name), all: keepAll } : null }); }
    catch (err) { index.skipped.push({ store: name, error: String(err.message ?? err) }); at += 1; onStore?.(at, stores.length, { name, id, done: true, failed: true }); continue; }
    at += 1;
    onStore?.(at, stores.length, { name, id, done: true });
    index.skipped.push(...got.skipped.map((s) => ({ store: name, ...s })));
    index.read += got.read;
    for (const f of got.files) {
      index.addPath(name, f.path);
      if (f.text == null) continue;
      try {
        if (f.path.endsWith('sharing-point.sign')) { waveletmarked.push({ entry: null, text: f.text }); continue; } // only its keys
        const key = index.addText(f.text, { store: name, path: f.path });
        if (key) waveletmarked.push({ entry: index.tables.chains.get(key) ?? index.tables.strands.get(key), text: f.text });
      } catch (err) { index.skipped.push({ store: name, path: f.path, error: String(err.message ?? err) }); }
      if (turn.due()) await turn.rest(); // the page gets its turn: a build never holds the take
    }
  }
  onRead?.(index); // everything is in, its ambers not checked yet (22.12.): the first look at the start needs no more
  index.keys = keys ? await trust(waveletmarked, keys) : null;
  return index;
}

/**
 * Wavelets that came after the index was built – this device just wrote them (follow.js): added as buildIndex would
 * have, without listing or reading anything. files: [{ path, text? }] (text: of a .sign) · name: the sharing point's
 * name in the index. Ambers: checked against the keys the index trusts already (index.keys; null = no checking); a
 * key such a wavelet announces counts from then on. A sharing-point.sign is not added here (its keys reach other
 * wavelets only through a whole build). Adding the same wavelet twice changes nothing. → the keys of what was added
 */
export async function addFiles(index, name, wavelets) {
  const added = [];
  for (const f of wavelets) {
    index.addPath(name, f.path);
    if (f.text == null || f.path.endsWith('sharing-point.sign')) continue;
    try {
      const key = index.addText(f.text, { store: name, path: f.path });
      if (!key) continue;
      added.push(key);
      const entry = index.tables.chains.get(key) ?? index.tables.strands.get(key);
      if (!index.keys || !entry) continue;
      const z = index.keys[headQ(f.text)];
      entry.witnessed = Boolean(z && waveletmarkedHead(f.text) && await waveletmarkedBy(z, f.text));
      if (entry.witnessed) for (const [aq, az] of announcedKeys(f.text)) index.keys[aq] ??= az;
    } catch (err) { (index.skipped ??= []).push({ store: name, path: f.path, error: String(err.message ?? err) }); }
  }
  return added;
}

/**
 * Keys from far (29.11., atolls.js keys.json): texts that announce keys, each counted only when waveletmarked by a key the index
 * already trusts – the same chain of trust as a build (trust()). index.keys null = no checking, nothing to learn.
 * → how many keys are trusted now
 */
export async function learnKeys(index, texts = []) {
  if (!index.keys || !texts.length) return Object.keys(index.keys ?? {}).length;
  index.keys = await trust(texts.map((text) => ({ entry: null, text })), index.keys);
  return Object.keys(index.keys).length;
}

/** Wavelets whose witness is missing or wrong (only after buildIndex with keys). */
export function unwitnessed(index) {
  return [...index.tables.chains.values(), ...index.tables.strands.values()].filter((e) => e.witnessed === false);
}
