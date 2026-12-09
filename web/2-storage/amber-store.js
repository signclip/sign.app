// amber-store.js — a sharing point whose wavelets are ambered end to end (22.11., mechanics; no group uses it yet):
//            the usual store contract (memory.js) on top of any store – Nextcloud, gateway, device, disk.
//
// Purpose:   inside the backing store only this is visible:
//              amber/<JJJJ.MM>/<26>.ambered   one wavelet, ambered with its own wavelet key (1-model/amber.js), in the month of
//                                          the wavelet ('t( ) in its name); name = SHA-256 of the ambered bytes
//              amber/tideline/<26>.<26>.ambered    one change, ambered with a view all: a chain (1-model/tideline.js, 01.12., user:
//                                          „Tideline ist eine chain") – ((add) =(path) =(ambered wavelet) (wavelet key) (bytes)),
//                                          ((drop) =(path)); every device writes its own (random names), none is
//                                          rewritten. The first 26 = the name of the view all that ambers it (keyName).
//              amber/knot/…                   the view alls themselves, ambered for each device (amber-keys.js)
//              amber/tideline/ too           a person's view (27.11.; one folder since 09.12., user: „Approve“): tidelines under a key of her own that name wavelets
//                                          once more – the same ambered bytes, the same wavelet key, nothing ambered
//                                          again but the tideline. Who holds the view reads exactly these.
//            View alls one after the other (26.11.): the store holds every view all its device was given. It reads
//            each tideline with the key its name says and writes with the newest. A tideline under a key it does not hold stays
//            closed and is counted (closed): there is something newer, ask the signer. A tideline that does not open under
//            the key it names is junk (anyone who may add could put one there): skipped and counted, never an error.
//            Renewing = renewKey (amber-keys.js), then compact() here: the whole tideline under the new key closes the
//            keys before it. A tideline that still comes under one of them (from whoever left, or from a device that had
//            not seen the new key) counts for nothing and is counted (late).
//            Paths, context words, names of persons and the wavelet keys live only inside the tidelines. copyTo: the ambered
//            bytes go as they are into another ambered store (another group, Training), plus a tideline there with the same
//            wavelet key, ambered with that store's view all – nothing opened, nothing ambered again but 32 bytes.
//            Pieces (30.11., user: „die Grenzen für versiegelt aufheben“): the two further calls of pieces.js.
//              writeFrom(path, pieces)      a wavelet of any size: read twice – once to know the name of the ambered wavelet
//                                           (SHA-256 of its bytes, as always), once to send it, ambered piece by piece
//                                           as the store under it asks. A write that broke off goes on: while the app
//                                           tidelines this store keeps key and name of a path it began, so the same ambered
//                                           bytes go to the same ambered wavelet and the store under it sends only what is missing.
//              readPiece(path, from, to)    only the ambered pieces that hold the range are read and opened (a video
//                                           plays from its first piece, a seek reads the piece at that point)
//              copyTo                       piece by piece too: a move of any size without opening
// Depends:   1-model/amber.js, 1-model/tideline.js, 1-model/wavelet-name.js + layout.js (month), memory.js (errors), pieces.js
// Test:      tests/amber.test.mjs
//            A view lists what its holder may read; it is no second copy: remove the wavelet in the group through a
//            store without `also` and the view names bytes that are gone (her device opens the group with `also`).
// Test:      tests/views.test.mjs (views)
// Limits:    pieces: in memory one plain and one ambered piece (16 MiB) plus what the store under it holds (≤ 4 pieces) ·
//            a range of an ambered wavelet costs whole ambered pieces: the first second of a video = its first piece
//            (≤ 8 MiB + 16 B; a take of 4 s at 15 Mbit/s is one piece anyway) · the last PIECES_KEPT = 2 opened pieces
//            are kept (a player asks 2 MiB at a time: 4 asks, 1 read) · writing reads the source twice and ambers it
//            twice; the name costs the most (hash-stream.js: 1 GB ≈ 6 s on a server CPU, ≈ 20–30 s on a phone,
//            100 GB ≈ 35–50 min there) · going on after a break only while the app runs (after a restart a new key:
//            what the first try left under amber/ stays as an unfinished upload, which the object storage and a
//            Nextcloud clear after a day) · a wavelet key ambers one file: the key kept for a path is used again only
//            for a wavelet of the same size under that path – every wavelet in Sign is written once and named by its id ·
//            a store under it without writeFrom takes the ambered wavelet whole (≤ limit('whole') = 256 MiB), one
//            without readPiece gives it whole ·
//            a wavelet in a view = 1 tideline more (≈ 0.3 KB), no ambered bytes twice · a holder of a view can add tidelines
//            to that view (as every holder of a view all can in the group) · every change = 1 tideline (≈ 0.2–0.5 KB; Hetzner bills 64 KB) · load() reads only tidelines not seen yet (they never
//            change) · compact(): one 'whole' tideline under the newest key, the covered ones removed (with only 'a' they
//            stay and are skipped) · same path from two devices at once: the earlier tideline wins (never overwrite); a
//            device's tidelines follow all it has seen · list() comes from the tidelines, wavelets are never listed · a wrong group
//            key opens no tideline (list() stays empty, closed counts them) · a tideline does not say who wrote it: every device
//            with a view all can hide a path or name one first (the ambered wavelet and its waveletmark y_ stay as they are).

import { newKey, keyText, keyBytes, keyName, amberWavelet, openFile, openPiece, nameOf, amberBytes, openBytes, amberedPieces, amberedName, amberedSize, pieceRange, PIECE } from '../1-model/amber.js';
import { writePieces, copyPieces } from './pieces.js';
import { toBase32 } from '../1-model/ids.js';
import { tidelineText, readTideline } from '../1-model/tideline.js';
import { readName } from '../1-model/wavelet-name.js';
import { monthOf } from './layout.js';
import { ExistsError, MissingError } from './memory.js';
import { KEYS } from './amber-keys.js';

export const FOLDER = 'amber/';
/** Where the keychain of a device keeps the view all of a sharing point (beside its access, under the same id). */
export const keyId = (id) => `${id}.key`;
const TIDELINES = `${FOLDER}tideline/`, LABEL = 'sign tideline 1';
/** Opened pieces kept for the next ask of the same stretch (8 MiB each). */
export const PIECES_KEPT = 2;
const existed = (e) => { if (!(e instanceof ExistsError)) throw e; }; // the same ambered bytes under the same name: written once
const enc = new TextEncoder(), dec = new TextDecoder();
const stem = (p) => p.slice(p.lastIndexOf('/') + 1).replace(/\.ambered$/, '');
const bytesOfKey = (k) => (typeof k === 'string' ? keyBytes(k) : k);
const TIDELINE = /^([0-9A-Z]{26})\.[0-9A-Z]{26}$/; // <name of the view all>.<random>

/** Where an ambered wavelet lies: the month of the wavelet, as in the layout and the backup. */
function blobPath(name, path) {
  const time = readName(path.slice(path.lastIndexOf('/') + 1))?.time;
  return time ? `${FOLDER}${monthOf(time)}/${name}.ambered` : `${FOLDER}${name}.ambered`;
}

export class AmberedStore {
  /**
   * store: the backing store · key: the view all (32 bytes or 52 Base32 chars), or keys: every view all this device
   * was given, [{ key, at }] (amber-keys.js openKeys; the newest at writes) · now: clock for the tidelines ·
   * view: true = this is a person's view (27.11.), keys: its view · also: [views] = whatever this store
   * writes, moves or removes is named in these views too (her device: "all I add, for whoever holds my view").
   */
  constructor({ store, key = null, keys = [], now = () => Date.now(), name = 'ambered', view = false, also = [] }) {
    this.store = store;
    this.view = view; // a view: tidelines of its own in amber/tideline/, its key's name in front; ambered wavelets are never removed through it
    this.also = also; // views that name once more what this store writes
    this.given = [...(key ? [{ key, at: 0 }] : []), ...keys].map((k) => ({ key: bytesOfKey(k.key), at: k.at ?? 0 }));
    if (!this.given.length) throw new Error('an ambered sharing point needs a view all');
    this.key = this.given.reduce((a, b) => (b.at > a.at ? b : a)).key; // the one that writes (until the names are known: the newest at)
    this.ring = new Map(); // name of a view all → { key, at }
    this.now = now;
    this.name = name;
    this.tidelines = new Map(); // tideline name → { at, add, drop, whole, upto }
    this.junk = new Set(); // tidelines that do not open under the key they name
    this.closed = 0; // tidelines under a view all this device does not hold
    this.late = 0; // tidelines under a key that a whole tideline under a newer key has closed
    this.files = null; // path → { blob, key, size, at }
    this.last = 0; // latest tideline time seen
    this.begun = new Map(); // path → { key, name, size }: a wavelet whose pieces are on their way (writeFrom goes on with them)
    this.opened = new Map(); // ambered wavelet + piece number → its plain bytes, the last PIECES_KEPT
  }

  /** More view alls (a renewal arrived): the next load() opens what was closed. keys: [{ key, at }] */
  addKeys(keys = []) {
    this.given.push(...keys.map((k) => ({ key: bytesOfKey(k.key), at: k.at ?? 0 })));
    this.files = null;
    return this;
  }

  /** The names of the keys given so far, and the one that writes: the newest (same time: the greater name, for every device alike). */
  async names() {
    for (const k of this.given.splice(0)) this.ring.set(await keyName(k.key), k);
    const [name, newest] = [...this.ring.entries()].sort(([a, x], [b, y]) => y.at - x.at || (a < b ? 1 : -1))[0];
    this.key = newest.key;
    return name;
  }

  /** Where tidelines lie (09.12.): one folder for the group and every view; the first 26 chars name the key a tideline is under. */
  folders() { return [TIDELINES]; }
  tidelinePath(name) { return `${TIDELINES}${name}.ambered`; }

  /** Names of persons' views, read from the key notes (`((amber <name>) …)`): their tidelines are no newer view all. */
  async viewNames() {
    const names = new Set();
    for (const f of await this.store.list(KEYS).catch(() => [])) {
      const text = await this.store.read(f.path).then((b) => dec.decode(b)).catch(() => '');
      for (const m of text.matchAll(/\(\(amber ([0-9A-Z]{26})\)/g)) names.add(m[1]);
    }
    return names;
  }

  /** Read the tidelines not seen yet and rebuild the list. Ambered tidelines never change, so each is read once. */
  async load() {
    await this.names();
    const listed = [];
    let whole = true; // every folder listed: a tideline no longer there was taken away (a view taken back, compact) – forgotten here too
    for (const dir of this.folders()) listed.push(...await this.store.list(dir).catch(() => { whole = false; return []; }));
    if (whole) { const there = new Set(listed.map((e) => stem(e.path))); for (const n of [...this.tidelines.keys()]) if (!there.has(n)) this.tidelines.delete(n); }
    const unheld = new Set();
    for (const e of listed) {
      const n = stem(e.path);
      if (this.tidelines.has(n) || this.junk.has(n)) continue;
      const holds = this.ring.get(TIDELINE.exec(n)?.[1]);
      if (!holds) { if (!TIDELINE.test(n)) this.junk.add(n); else if (!this.view) unheld.add(n.slice(0, 26)); continue; } // a view skips what is the group's or another's
      let tideline = null; // whoever holds a view all could amber anything: only what reads as a tideline counts
      try { tideline = readTideline(dec.decode(await openBytes(await this.store.read(e.path), holds.key, LABEL))); } catch { /* not ambered with the key it names */ }
      if (tideline) this.tidelines.set(n, tideline); else this.junk.add(n);
    }
    const others = unheld.size ? await this.viewNames() : new Set(); // a person's view lies beside the group's tidelines: it is no newer view all
    this.closed = listed.filter((e) => { const k = TIDELINE.exec(stem(e.path))?.[1]; return k && unheld.has(k) && !others.has(k); }).length;
    this.rebuild();
    return this;
  }

  rebuild() {
    const since = (n) => this.ring.get(n.slice(0, 26))?.at ?? 0; // since when the key of this tideline writes
    const all = [...this.tidelines.entries()].sort(([a, x], [b, y]) => x.at - y.at || (a < b ? -1 : 1));
    const whole = all.filter(([, r]) => r.whole).sort(([a, x], [b, y]) => since(a) - since(b) || x.at - y.at || (a < b ? -1 : 1)).pop();
    const skip = new Set(whole ? [whole[0], ...whole[1].upto] : []);
    const wavelets = new Map((whole?.[1].add ?? []).map(([p, blob, k, size, at]) => [p, { blob, key: keyBytes(k), size, at }]));
    let late = 0, last = whole?.[1].at ?? 0;
    for (const [n, r] of all) {
      if (skip.has(n)) continue;
      // WHY: a whole tideline under a newer key closes the keys before it. Whoever left still holds her old key and may
      // still be able to add: a tideline of hers under it could hide a path or name one first. It counts for nothing.
      if (whole && since(n) < since(whole[0])) { late++; continue; }
      for (const p of r.drop ?? []) wavelets.delete(p);
      for (const [p, blob, k, size] of r.add ?? []) if (!wavelets.has(p)) wavelets.set(p, { blob, key: keyBytes(k), size, at: r.at });
      last = Math.max(last, r.at);
    }
    this.files = wavelets;
    this.late = late; // tidelines under a closed key (a device that had not seen the new key yet writes its change again)
    this.last = last;
  }

  async ready() { if (!this.files) await this.load(); }
  async entry(path) {
    await this.ready();
    if (!this.files.has(path)) throw new MissingError(path);
    return this.files.get(path);
  }

  async tideline(change) {
    const tideline = { at: Math.max(this.now(), this.last + 1), ...change }; // after all it has seen: its own order holds
    const name = `${await this.names()}.${toBase32(newKey()).slice(0, 26)}`; // the newest view all ambers it
    await this.store.write(this.tidelinePath(name), await amberBytes(enc.encode(tidelineText(tideline)), this.key, LABEL));
    this.tidelines.set(name, tideline);
    this.rebuild();
  }

  async list(prefix = '') {
    await this.ready();
    return [...this.files.entries()].filter(([p]) => p.startsWith(prefix))
      .map(([path, f]) => ({ path, size: f.size, at: f.at })).sort((a, b) => (a.path < b.path ? -1 : 1));
  }

  async read(path) {
    const f = await this.entry(path);
    return openFile(await this.store.read(f.blob), f.key);
  }

  async write(path, bytes) {
    await this.ready();
    if (this.files.has(path)) throw new ExistsError(path);
    const plain = typeof bytes === 'string' ? enc.encode(bytes) : bytes;
    const key = newKey();
    await this.put(path, await amberWavelet(plain, key), key, plain.length);
  }

  /** The ambered bytes into the backing store (same bytes = same name: written once), then the tideline. */
  async put(path, ambered, key, size, name = null) {
    const blob = blobPath(name ?? await nameOf(ambered), path);
    await this.store.write(blob, ambered).catch(existed);
    await this.named(path, blob, key, size);
  }

  /** An ambered wavelet that lies in the backing store gets its path: the tideline here and in every view that names what this store writes. */
  async named(path, blob, key, size) {
    await this.tideline({ add: [[path, blob, keyText(key), size]] });
    for (const v of this.also) { await v.ready(); if (!v.files.has(path)) await v.tideline({ add: [[path, blob, keyText(key), size]] }); }
  }

  /**
   * A wavelet of any size, piece by piece (pieces.js): pieces = { size, slice(from, to) → Uint8Array } of the plain file.
   * Never over an existing path. Read twice: first for the name of the ambered wavelet, then to send it.
   */
  async writeFrom(path, pieces) {
    await this.ready();
    if (this.files.has(path)) throw new ExistsError(path);
    const had = this.begun.get(path), again = had?.size === pieces.size ? had : null; // broke off before: the same key, so the same ambered bytes
    const key = again?.key ?? newKey(), ambered = amberedPieces(pieces, key);
    const name = again?.name ?? await amberedName(ambered);
    this.begun.set(path, { key, name, size: pieces.size });
    const blob = blobPath(name, path);
    await writePieces(this.store, blob, ambered, { hash: false }).catch(existed);
    await this.named(path, blob, key, pieces.size);
    this.begun.delete(path);
  }

  /** The bytes [from, to) of a file: only the ambered pieces that hold them are read and opened. */
  async readPiece(path, from, to) {
    const f = await this.entry(path);
    const a = Math.max(0, from ?? 0), b = Math.min(to ?? f.size, f.size);
    if (b <= a) return new Uint8Array(0);
    const length = amberedSize(f.size), first = Math.floor(a / PIECE), end = Math.floor((b - 1) / PIECE);
    if (first === end) return (await this.pieceOf(f, first, length)).subarray(a - first * PIECE, b - first * PIECE);
    const out = new Uint8Array(b - a);
    for (let i = first; i <= end; i++) {
      const plain = await this.pieceOf(f, i, length), x = Math.max(a, i * PIECE), y = Math.min(b, i * PIECE + plain.length);
      out.set(plain.subarray(x - i * PIECE, y - i * PIECE), x - a);
    }
    return out;
  }

  /** Piece i of an ambered wavelet, opened (kept for the next ask; two asks at once read it once). */
  pieceOf(f, i, length) {
    const id = `${f.blob}#${i}`, had = this.opened.get(id);
    if (had) return had;
    const work = (async () => {
      if (typeof this.store.readPiece !== 'function') return openPiece(await this.store.read(f.blob), f.key, i); // a store that gives a wavelet only whole
      const [x, y] = pieceRange(length, i);
      return openPiece(await this.store.readPiece(f.blob, x, y), f.key, i, length);
    })();
    this.opened.set(id, work);
    work.catch(() => this.opened.delete(id)); // not reached: the next ask reads again
    while (this.opened.size > PIECES_KEPT) this.opened.delete(this.opened.keys().next().value);
    return work;
  }

  async remove(path) {
    const f = await this.entry(path);
    await this.tideline({ drop: [path] });
    for (const v of this.also) { await v.ready(); if (v.files.has(path)) await v.tideline({ drop: [path] }); }
    if (this.view) return; // out of the view only: the group still names the ambered wavelet
    if (![...this.files.values()].some((g) => g.blob === f.blob)) await this.store.remove(f.blob).catch(() => {});
  }

  /** Rename only: the ambered wavelet stays where it is, a tideline says the new path. */
  async move(from, to) {
    const f = await this.entry(from);
    if (this.files.has(to)) throw new ExistsError(to);
    await this.tideline({ drop: [from], add: [[to, f.blob, keyText(f.key), f.size]] });
    for (const v of this.also) { await v.ready(); if (v.files.has(from) && !v.files.has(to)) await v.tideline({ drop: [from], add: [[to, f.blob, keyText(f.key), f.size]] }); }
  }

  /** The wavelet key of one file: to amber it for Training (consent per take) or another reader. */
  async waveletKey(path) { return (await this.entry(path)).key; }

  /** Copy without opening: the ambered bytes as they are (piece by piece, any size), the wavelet key into a tideline of the other ambered store. */
  async copyTo(path, other, toPath = path) {
    const f = await this.entry(path);
    await other.ready();
    if (other.files.has(toPath)) throw new ExistsError(toPath);
    const blob = blobPath(stem(f.blob), toPath);
    await copyPieces(this.store, other.store, f.blob, { as: blob, size: amberedSize(f.size), hash: false }).catch(existed);
    await other.named(toPath, blob, f.key, f.size);
  }

  /**
   * A readable copy (27.11., user: other sharing points may hold one, Sciebo by default): opened here, written as it
   * was made into a store that is not ambered – same path, same bytes. There it is open to the storage and to every
   * link, and it cannot be called back. Into an ambered store the ambered bytes go as they are: copyTo.
   */
  async copyReadable(path, other, toPath = path) {
    if (other instanceof AmberedStore) throw new Error('into an ambered store: copyTo (nothing is opened on the way)');
    const f = await this.entry(path);
    await writePieces(other, toPath, { size: f.size, slice: (a, b) => this.readPiece(path, a, b) }, { hash: false }); // opened piece by piece
  }

  /**
   * Everything into one tideline under the newest view all; the tidelines it covers go (if this store may remove; otherwise
   * they stay and are skipped). After a renewal this is what takes the wavelet keys away from the key before: whoever
   * holds only that one finds no tideline left that it opens.
   */
  async compact() {
    await this.load();
    const upto = [...this.tidelines.keys()];
    const add = [...this.files.entries()].map(([p, f]) => [p, f.blob, keyText(f.key), f.size, f.at]);
    await this.tideline({ whole: true, upto, add });
    for (const n of upto) await this.store.remove(this.tidelinePath(n)).catch(() => {});
    for (const n of upto) this.tidelines.delete(n);
    this.rebuild();
  }

  /**
   * Take a view back: its tidelines go (if this store may remove). Whoever holds the view finds nothing listed any
   * more; what she already opened she keeps. The ambered wavelets stay – the group still names them. → tidelines removed
   */
  async forget() {
    if (!this.view) throw new Error('only a view is taken back this way');
    await this.load();
    const gone = [...this.tidelines.keys()];
    for (const n of gone) await this.store.remove(this.tidelinePath(n));
    this.tidelines.clear();
    this.rebuild();
    return gone.length;
  }
}
