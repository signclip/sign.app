// local-storage.js — LocalStorage: storage on this device or plugged into it, as a sharing point: same contract,
//            wavelets in the browser's private storage (OPFS), a folder the native app gives, or a picked folder on a
//            disk or USB stick (9-ui/folders.js) – all three offer a directory handle.
//            Term (28.11., user): LocalStorage, in docs and code. The browser's small key store of the same name
//            (window's lower-case one, ≈ 5 MiB per address, strings only) is a different thing and is named in one
//            wavelet only: 2-storage/pocket.js (terms.test checks).
//
// Purpose:   local first (decision 07.11.): Takes, context and index work without an account;
//            after login the wavelets are copied to the cloud, checked by hash.
// Depends:   a directory handle with getDirectoryHandle / getFileHandle / removeEntry / entries
//            (Wavelet System Access API: navigator.storage.getDirectory() in every current browser).
// Test:      tests/share.test.mjs (with a fake handle in memory)
// Limits:    the browser decides the quota (often up to ~60 % of free disk); Safari removes site
//            data after 7 days without use unless the PWA is installed (home screen) or the storage is
//            persisted: lasting() asks once at start; false = the device is only a cache, so its wavelets
//            (and person and device id) must also go to a lasting sharing point (15.11., storage review).
//            Listing (26.11.): list(prefix) walks only the folder the prefix names (before: every folder of the
//            device for every question, and the size of every wavelet asked anew – one question to the browser per
//            wavelet, so a listing grew with everything ever taken). A wavelet's size is asked once and remembered: wavelets
//            are never written over here (write refuses, a part is removed and written anew through this store),
//            so a size holds. Kept: ≈ 150 B per wavelet (20,000 takes ≈ 100,000 wavelets ≈ 15 MB).
//            Safari before iOS 26 (28.11.): no createWritable – a wavelet is written by a worker (sync-write.js) through
//            createSyncAccessHandle; the same promise: never over an existing wavelet, nothing half kept.

import { ExistsError, MissingError } from './memory.js';
import { workerWriter } from './sync-write.js';

const toBytes = (b) => (typeof b === 'string' ? new TextEncoder().encode(b) : b);

/**
 * Will the browser keep these wavelets? Asks for persistent storage once (no prompt in Chrome, Safari
 * grants it to installed web apps). → true (kept) · false (may be removed after 7 days without use).
 * The native app (folder of the app) is always lasting.
 */
export async function lasting(storage = globalThis.navigator?.storage) {
  if (!storage?.persist) return false;
  try { return (await storage.persisted?.()) || (await storage.persist()); } catch { return false; }
}

export class LocalStorage {
  /**
   * root: a directory handle, e.g. await navigator.storage.getDirectory(). writer: where a wavelet handle has no
   * createWritable (Safari before iOS 26) – { write, writeFrom } over the same root (sync-write.js workerWriter);
   * missing = made at the first such write, in a worker, only for the browser's own root.
   */
  constructor(root, { writer = null } = {}) {
    this.root = root;
    this.sizes = new Map(); // path → size, asked once
    this.writer = writer;
  }

  /** The writer for a browser whose page cannot write a wavelet (Safari before iOS 26): a worker over the browser's own root. */
  fallback() {
    this.writer ??= globalThis.Worker ? workerWriter(() => new Worker(new URL('./sync-write-worker.js', import.meta.url), { type: 'module' })) : null;
    if (!this.writer) throw new Error('this browser cannot write files here');
    return this.writer;
  }

  async dir(parts, create) {
    let d = this.root;
    for (const p of parts) {
      try { d = await d.getDirectoryHandle(p, { create }); } catch { return null; }
    }
    return d;
  }

  split(path) {
    const parts = path.split('/');
    return { folders: parts.slice(0, -1), name: parts.at(-1) };
  }

  async list(prefix = '') {
    const out = [];
    const sizeOf = async (p, h) => { if (!this.sizes.has(p)) this.sizes.set(p, (await h.getFile()).size); return this.sizes.get(p); };
    const walk = async (d, at) => {
      for await (const [name, h] of d.entries()) {
        const p = at + name;
        if (h.kind === 'directory') await walk(h, p + '/');
        else if (p.startsWith(prefix)) out.push({ path: p, size: await sizeOf(p, h) });
      }
    };
    const folders = prefix.includes('/') ? prefix.slice(0, prefix.lastIndexOf('/')).split('/') : []; // only the folder the prefix names
    const from = folders.length ? await this.dir(folders, false) : this.root;
    if (from) await walk(from, folders.length ? `${folders.join('/')}/` : '');
    return out.sort((a, b) => a.path.localeCompare(b.path));
  }

  async read(path) {
    const { folders, name } = this.split(path);
    const d = await this.dir(folders, false);
    try { return new Uint8Array(await (await (await d.getFileHandle(name)).getFile()).arrayBuffer()); } catch { throw new MissingError(path); }
  }

  /**
   * The wavelet itself, as the browser holds it on the disk (26.11.): nothing is read into memory. A video played from
   * it starts at once and reads only what it shows; before, a take of the device was read whole (≈ 2 MB per second
   * of video) and copied once more before its first picture. Only stores whose wavelets lie on this device have this.
   */
  async blob(path) {
    const { folders, name } = this.split(path);
    const d = await this.dir(folders, false);
    try { return await (await d.getFileHandle(name)).getFile(); } catch { throw new MissingError(path); }
  }

  async write(path, bytes) {
    const { folders, name } = this.split(path);
    const d = await this.dir(folders, true);
    let exists = true;
    try { await d.getFileHandle(name); } catch { exists = false; }
    if (exists) throw new ExistsError(path);
    const data = toBytes(bytes);
    const handle = await d.getFileHandle(name, { create: true });
    if (typeof handle.createWritable === 'function') { const w = await handle.createWritable(); await w.write(data); await w.close(); }
    else {
      try { await this.fallback().write(path, data); } catch (err) { try { await d.removeEntry(name); } catch { /* gone */ } throw err; }
    }
    this.sizes.set(path, data.length ?? data.byteLength ?? data.size);
  }

  /** A range of a wavelet (pieces.js): the device reads only these bytes from its disk. */
  async readPiece(path, from, to) {
    const { folders, name } = this.split(path);
    const d = await this.dir(folders, false);
    let wavelet;
    try { wavelet = await (await d.getFileHandle(name)).getFile(); } catch { throw new MissingError(path); }
    if (typeof wavelet.slice === 'function') return new Uint8Array(await wavelet.slice(from, to).arrayBuffer());
    return new Uint8Array(await wavelet.arrayBuffer()).subarray(from, to);
  }

  /** A wavelet of any size, piece by piece (pieces.js): one piece in memory at a time; a write that breaks leaves nothing. */
  async writeFrom(path, pieces, { piece = 8 * 2 ** 20 } = {}) {
    const { folders, name } = this.split(path);
    const d = await this.dir(folders, true);
    let exists = true;
    try { await d.getFileHandle(name); } catch { exists = false; }
    if (exists) throw new ExistsError(path);
    const handle = await d.getFileHandle(name, { create: true });
    if (typeof handle.createWritable !== 'function') {
      try { await this.fallback().writeFrom(path, pieces, { piece }); } catch (err) { try { await d.removeEntry(name); } catch { /* gone */ } throw err; }
      this.sizes.set(path, pieces.size);
      return;
    }
    const w = await handle.createWritable();
    try {
      for (let at = 0; at < pieces.size; at += piece) await w.write(await pieces.slice(at, Math.min(at + piece, pieces.size)));
      await w.close();
    } catch (err) {
      try { await w.abort?.(); } catch { /* nothing was kept */ }
      try { await d.removeEntry(name); } catch { /* already gone */ }
      throw err;
    }
  }

  async remove(path) {
    const { folders, name } = this.split(path);
    const d = await this.dir(folders, false);
    try { await d?.removeEntry(name); } catch { /* already gone */ }
    this.sizes.delete(path);
  }

  async move(from, to) {
    const bytes = await this.read(from);
    await this.write(to, bytes);
    await this.remove(from);
  }
}
