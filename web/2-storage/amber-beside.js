// amber-beside.js — an ambered sharing point as the app opens it (28.11., user: end to end of the storages one can
//            choose, completely at the surface): what is content lies ambered, what the join needs stays where every
//            device finds it, and what lay there readable before stays visible until it is ambered too.
//
// Purpose:   AmberedStore alone lists only what its runs name. A sharing point in use holds more:
//              in the open (never ambered here: each of these ambers itself, or is public by its meaning)
//                sharing-point.sign   who signs it – a device needs it before it holds any key
//                hello/ join/ quiet/  the join: hellos, hello backs, touches, drops at the tide (8-join)
//                amber/                 the ambered wavelets, runs and key notes themselves
//              ambered                 everything else: takes, chains, echo, index
//              readable beside        content written before end to end was on, or by a device that has no key
//                                     yet: listed with `readable: true`, read as it lies; amberEarlier() ambers it
//                                     in steps and removes the readable wavelet, past the server's trash (29.12.,
//                                     user: „Was vorher lesbar ist kann nachträglich verschlüsselt werden“ – a copy
//                                     in the trash would stay readable there for 30 days or longer)
//            The store keeps what the surface asks of a store: readOnly, dropOnly, inner, revoke.
// Depends:   amber-store.js, layout.js, 1-model/symbols.js
// Test:      tests/amber.test.mjs
// Limits:    list(prefix) = the runs (kept) + one listing of the backing store under that prefix; list('') asks the
//            backing store once per root (take/ echo/ chain/ index/ hello/ join/ quiet/ = 7), never amber/ (10⁶ ambered
//            wavelets are not listed) – a readable wavelet in a folder of another name (backup/: encrypted by itself) is
//            seen only when asked for by its prefix and is never ambered again · the same path ambered and
//            readable: the ambered one counts · amberEarlier: ≤ 20 wavelets and ≤ 64 MB per step (read, ambered, written,
//            the readable one removed – a 5 MB video ≈ 10 MB over the line) · the description, the names in hello
//            wavelet names and the sizes and months of ambered wavelets stay visible to the storage.

import { AmberedStore, FOLDER } from './amber-store.js';
import { SELF } from './layout.js';
import { ExistsError } from './memory.js';
import { writePieces, piecesIn } from './pieces.js';
import { KINDS } from '../1-model/symbols.js';

export const OPEN = ['hello/', 'join/', 'quiet/', FOLDER];
const CONTENT = [...new Set([...Object.values(KINDS).map((k) => k.folder).filter(Boolean), 'index'])].map((f) => `${f}/`); // index/: the parts of an index built while it was readable (3-index/parts.js) name words too
/** Does this path stay in the open (see Purpose)? */
export const inTheOpen = (path) => path === SELF || OPEN.some((p) => path.startsWith(p));
export const STEP = { files: 20, bytes: 64 * 1024 * 1024 };
const byPath = (a, b) => (a.path < b.path ? -1 : a.path > b.path ? 1 : 0);

export class AmberedBeside extends AmberedStore {
  get readOnly() { return Boolean(this.store.readOnly); }
  get dropOnly() { return Boolean(this.store.dropOnly); }
  get inner() { return this.store.inner; }
  async revoke(...a) { return this.store.revoke(...a); }

  /** What lies in the backing store under a prefix, without the ambered part. */
  async beside(prefix) {
    if (this.store.dropOnly) return [];
    const roots = prefix ? [prefix] : [...CONTENT, ...OPEN.filter((p) => p !== FOLDER)];
    const lists = await Promise.all(roots.map((p) => this.store.list(p).catch(() => [])));
    return lists.flat().filter((f) => !f.path.startsWith(FOLDER));
  }

  async list(prefix = '') {
    if (prefix.startsWith(FOLDER)) return this.store.list(prefix);
    const ambered = await super.list(prefix), have = new Set(ambered.map((f) => f.path));
    const plain = (await this.beside(prefix)).filter((f) => !have.has(f.path)).map((f) => (inTheOpen(f.path) ? f : { ...f, readable: true }));
    return [...ambered, ...plain].sort(byPath);
  }

  async read(path) {
    if (inTheOpen(path)) return this.store.read(path);
    await this.ready();
    return this.files.has(path) ? super.read(path) : this.store.read(path);
  }

  async write(path, bytes) { return inTheOpen(path) ? this.store.write(path, bytes) : super.write(path, bytes); }

  /** A range (pieces.js, 30.11.): ambered content piece by piece; what lies in the open or still readable, as the store under it gives it. */
  async readPiece(path, from, to) {
    const plain = async () => (typeof this.store.readPiece === 'function' ? this.store.readPiece(path, from, to) : (await this.store.read(path)).subarray(from, to));
    if (inTheOpen(path)) return plain();
    await this.ready();
    return this.files.has(path) ? super.readPiece(path, from, to) : plain();
  }

  /** A wavelet in pieces (pieces.js, 30.11.): content ambered piece by piece, the join's folders as they come. */
  async writeFrom(path, pieces) {
    if (!inTheOpen(path)) return super.writeFrom(path, pieces);
    await writePieces(this.store, path, pieces, { hash: false });
  }

  async remove(path) {
    if (inTheOpen(path)) return this.store.remove(path);
    await this.ready();
    return this.files.has(path) ? super.remove(path) : this.store.remove(path);
  }

  async move(from, to) {
    if (inTheOpen(from)) return this.store.move(from, to);
    await this.ready();
    return this.files.has(from) ? super.move(from, to) : this.store.move(from, to);
  }

  /** Content that still lies readable there. → [{ path, size }] */
  async earlier() { return (await this.list('')).filter((f) => f.readable); }

  /**
   * One step: readable content → ambered, the readable wavelet removed. Stops after `wavelets` wavelets or `bytes` bytes.
   * A store that cannot remove keeps the readable wavelet (counted in kept). → { ambered, left, kept }
   */
  async amberEarlier({ files: wavelets = STEP.files, bytes = STEP.bytes } = {}) {
    const todo = await this.earlier();
    let ambered = 0, kept = 0, sum = 0;
    for (const f of todo) {
      if (ambered >= wavelets || sum >= bytes) break;
      try { await super.writeFrom(f.path, await piecesIn(this.store, f.path, { size: f.size })); } catch (err) { if (!(err instanceof ExistsError)) throw err; } // piece by piece (30.11.): a long video ambered later never lies whole in memory
      try { await this.store.remove(f.path, { trash: false }); } catch { kept++; } // its ambered wavelet and the tideline that names it lie there already
      ambered++; sum += f.size ?? 0;
    }
    return { ambered, left: todo.length - ambered, kept };
  }
}

/**
 * The keys as a device keeps them (keychain, under amber-store keyId): one key = its 52 chars (as the hello back
 * brings it); several, one after the other = a JSON list [{ key, at }]; views someone gave this device (28.11.:
 * she reads what that person shows her, nothing else) = { "view": true, "keys": [{ key, at }] }.
 * → [{ key, at }] or null when it is neither.
 */
export function keysOfText(text) {
  if (typeof text !== 'string') return null;
  if (/^[0-9A-Z]{52}$/.test(text)) return [{ key: text, at: 0 }];
  try {
    const got = JSON.parse(text), list = Array.isArray(got) ? got : got?.view === true ? got.keys : null;
    return Array.isArray(list) && list.length && list.every((k) => /^[0-9A-Z]{52}$/.test(k?.key) && Number.isFinite(k.at)) ? list : null;
  } catch { return null; }
}
/**
 * Is it ambered and this app has nothing to open it with? (28.12.) The whole app has it: never. The Lite copy's stand-in looks
 * (lite/stubs): a sharing point that Sign ambered stays shut there – nothing readable goes in beside the ambered wavelets.
 */
export const shutHere = async () => false;
/** Are these views (she reads only what is named for her)? */
export const isView = (text) => { try { return JSON.parse(text)?.view === true; } catch { return false; } };
/** [{ key (52 chars), at }] → the text the keychain keeps; view: keys given to this device to read a view. */
export const textOfKeys = (keys, { view = false } = {}) => (view ? JSON.stringify({ view: true, keys: keys.map((k) => ({ key: k.key, at: k.at })) })
  : keys.length === 1 ? keys[0].key : JSON.stringify(keys.map((k) => ({ key: k.key, at: k.at }))));
