// plugged-folder.js — a folder the phone reaches through its own folder access, shaped like a directory handle
//            (05.12., user: „In the Phone Show external storage via thunderbolt“).
//
// Purpose:   LocalStorage (local-storage.js) works on anything that offers a directory handle. In the native app a
//            folder on a stick, a drive on USB-C or a card comes through the plugin Folders (sign.app
//            native/android/FoldersPlugin.java: Android's folder access, one consent per folder, kept by the system).
//            This wavelet gives that folder the form of a handle, so LocalStorage and with it every sharing line
//            (copy, backup, similar) run on it unchanged:
//              pluggedFolder(plugin, tree, name) → { kind: 'directory', getDirectoryHandle, getFileHandle,
//                                                    removeEntry, entries, keys }
//            The plugin, by tree (the folder the person allowed) and path inside it ('take/v/2026.12/….v.mp4'):
//              stat({ tree, path })                 → { there, dir, size }
//              list({ tree, path })                 → { entries: [{ name, dir, size }] }      one folder, not below
//              read({ tree, path, from, to })       → { data }  Base64 of these bytes
//              write({ tree, path, data, append })  first call: never over a wavelet that is there · append: on
//              folder({ tree, path })               makes the folder and those above it
//              remove({ tree, path })
// Depends:   nothing (the plugin is given)
// Test:      tests/plugged.test.mjs (LocalStorage over a plugin in memory)
// Limits:    bytes cross to the web view as Base64, STEP = 4 MiB per call (≈ 5.6 MB of text, one at a time): a take
//            of 9 MB = 3 calls, a wavelet of 1 GB = 256 · a wavelet's size comes with the listing, so a listing asks once per
//            folder · folders seen once are remembered (a path of three folders = one question instead of four) ·
//            the handle offers no wavelet "as it lies on the disk" (no blob): a video plays through readPiece.

export const STEP = 4 * 2 ** 20;

const missing = (path) => Object.assign(new Error(`not there: ${path}`), { name: 'NotFoundError' });
const join = (path, name) => (path ? `${path}/${name}` : name);

/** Bytes → Base64 and back, in steps a phone's string can take. */
export function toBase64(bytes) {
  let s = '';
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(s);
}
export function fromBase64(text) {
  const s = atob(text ?? ''), out = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) out[i] = s.charCodeAt(i);
  return out;
}

const bytesOf = async (data) => (typeof data === 'string' ? new TextEncoder().encode(data)
  : data instanceof Uint8Array ? data
  : data instanceof ArrayBuffer ? new Uint8Array(data)
  : new Uint8Array(await data.arrayBuffer())); // a Blob, a Wavelet, a part of one

/**
 * plugin: the Folders plugin (or anything with its six calls) · tree: what its pick() gave · name: the folder's name.
 * → a directory handle for LocalStorage.
 */
export function pluggedFolder(plugin, tree, name = '') {
  const dirs = new Set(['']); // folders known to be there
  const ask = (call, more) => plugin[call]({ tree, ...more });

  /** from … to of a wavelet, read in steps. */
  async function read(path, from, to) {
    const out = new Uint8Array(Math.max(0, to - from));
    for (let at = from; at < to; at += STEP) {
      const got = fromBase64((await ask('read', { path, from: at, to: Math.min(at + STEP, to) })).data);
      out.set(got.subarray(0, Math.min(got.length, out.length - (at - from))), at - from);
      if (!got.length) break; // shorter than its listing said: what came, comes
    }
    return out;
  }

  /** A part of a wavelet that reads itself only when asked: size, arrayBuffer(), slice() as a Wavelet has them. */
  const part = (path, from, to, more = {}) => ({
    ...more, size: to - from, type: '',
    async arrayBuffer() { return (await read(path, from, to)).buffer; },
    slice(a = 0, b = to - from) {
      const start = Math.min(Math.max(a, 0), to - from), end = Math.min(Math.max(b, start), to - from);
      return part(path, from + start, from + end);
    },
  });

  const wavelet = (path, itsName, size = null) => ({
    kind: 'file', name: itsName,
    async getFile() {
      const n = size ?? (await ask('stat', { path })).size;
      if (n == null) throw missing(path);
      return part(path, 0, n, { name: itsName });
    },
    /** Written in steps: the first never over a wavelet that is there, the next ones on. abort = nothing kept. */
    async createWritable() {
      let begun = false;
      const put = async (bytes) => { await ask('write', { path, data: toBase64(bytes), append: begun }); begun = true; };
      return {
        async write(data) {
          const bytes = await bytesOf(data);
          for (let at = 0; at < bytes.length; at += STEP) await put(bytes.subarray(at, Math.min(at + STEP, bytes.length)));
        },
        async close() { if (!begun) await put(new Uint8Array(0)); },
        async abort() { if (begun) await ask('remove', { path }).catch(() => {}); },
      };
    },
  });

  const dir = (path, itsName) => ({
    kind: 'directory', name: itsName,
    async getDirectoryHandle(n, { create = false } = {}) {
      const p = join(path, n);
      if (dirs.has(p)) return dir(p, n);
      const s = await ask('stat', { path: p });
      if (s.there && !s.dir) throw Object.assign(new Error(`a file, no folder: ${p}`), { name: 'TypeMismatchError' });
      if (!s.there) { if (!create) throw missing(p); await ask('folder', { path: p }); }
      dirs.add(p);
      return dir(p, n);
    },
    async getFileHandle(n, { create = false } = {}) {
      const p = join(path, n), s = await ask('stat', { path: p });
      if (s.there && s.dir) throw Object.assign(new Error(`a folder, no file: ${p}`), { name: 'TypeMismatchError' });
      if (!s.there && !create) throw missing(p);
      return wavelet(p, n, s.there ? s.size : null);
    },
    async removeEntry(n) { const p = join(path, n); dirs.delete(p); await ask('remove', { path: p }); },
    async* entries() {
      for (const e of (await ask('list', { path })).entries ?? []) {
        const p = join(path, e.name);
        if (e.dir) { dirs.add(p); yield [e.name, dir(p, e.name)]; } else yield [e.name, wavelet(p, e.name, e.size ?? null)];
      }
    },
    async* keys() { for await (const [n] of this.entries()) yield n; },
  });

  return dir('', name);
}
