// tiered.js — one sharing point on two stores: the wake of every take on a fast one, all of it on a slow one
//             (29.11., user: „wenn wir auf eigenem Server … separat auf SSDs … damit direkt das Abspielen möglich ist, auch
//             wenn die Takes auf einer Home-NAS mit 1 Gbit liegen oder der Objektspeicher langsam mit HDDs läuft“ ·
//             „alle Varianten sollen möglich sein“ · „wir haben doch schon den Begriff wake – für das, was direkt
//             verfügbar ist: ein erstes Bild, die erste Sequenz von visuell und Audio, context“).
//
// Purpose:   a take plays at once when its wake comes from a fast store: the slow one (an HDD bucket, a NAS at home
//            behind its upload) needs 50–300 ms for a first byte and gives ≈ 17 Mbit/s per viewer only if its line has
//            it. The wake (SCHEMA §2) is what of a take is there directly: its first picture (:~w), the first sequence
//            of picture and sound (the first `first` bytes of each wavelet, the same as is read ahead, limit
//            'stream.first' = 4 MiB ≈ 2 s at 15 Mbit/s), its context (the .sign, small: whole). It lies a second time
//            on a fast store; the rest is read from the slow one while the wake plays. Which store is which is free –
//            every variant:
//              rented server, bucket beside      the server's SSD fast, the bucket slow
//              rented storage server, colocation NVMe or SSD fast, HDD slow
//              home NAS                          a server's SSD fast, the NAS slow (its upload is the limit)
//              no server at all                  LocalStorage fast (this device's, wake/), anything slow
//            The slow store is the truth: list, remove and move go there; the fast one only holds copies (wake/<path>),
//            made when a wavelet is written and on the first read of a beginning that is not there; a broken fast store
//            never loses a wavelet, the slow one answers. Ambered sharing points: what lies on the fast store is the same
//            ambered bytes – it reads nothing (sharing-points.js wraps the waveletmark outside).
// In / out:  tieredStore({ slow, fast, first }) → a store (memory.js contract: list read write remove move readPiece
//            writeFrom) · wakeFor(entry, wake) → the fast store's where for a sharing point, from project.json "wake"
// Depends:   memory.js (ExistsError), 1-model/limits.js (stream.first)
// Test:      tests/storage.test.mjs ("tiered")
// Limits:    the fast store holds the wake: ≤ `first` bytes per wavelet, 20,000 takes × 4 MiB ≈ 80 GB, 10⁶ ≈ 4 TB (15 Mbit/s; at 2.5
//            Mbit/s the first 2 s are ≈ 0.6 MB) · a beginning is copied once per device and session at most (then known)
//            · wavelets ≤ first lie whole on the fast store too (descriptions, chains, wakes: small).

import { limit } from '../1-model/limits.js';

const WAKE = 'wake/';
/** The fast store is this device's LocalStorage (SCHEMA §2, user 29.11.): project.json "wake": [{ "at": "LocalStorage" }]. */
export const LOCAL = 'LocalStorage';
const bytesOf = (b) => (typeof b === 'string' ? new TextEncoder().encode(b) : b instanceof Uint8Array ? b : new Uint8Array(b));

/**
 * The fast store's where for a sharing point (project.json "wake": [{ "for": "<start of the slow where>", "at":
 * "<where of the fast store>" | "LocalStorage" }]): the first whose "for" begins the entry's path. → "LocalStorage" | a where | null
 */
export function wakeFor(entry, wake = []) {
  const path = String(entry?.path ?? '');
  if (!path) return null;
  const hit = (Array.isArray(wake) ? wake : []).find((h) => h?.for && h?.at && path.startsWith(String(h.for)));
  return hit ? String(hit.at) : null;
}

/** A store seen from inside one of its folders (LocalStorage as the fast store: wake/<sharing point>/ in it). */
export function under(store, prefix) {
  const p = prefix.endsWith('/') ? prefix : `${prefix}/`;
  return {
    name: `${store.name}/${p}`,
    list: async (x = '') => (await store.list(p + x)).map((f) => ({ ...f, path: f.path.slice(p.length) })),
    read: (x) => store.read(p + x), write: (x, b) => store.write(p + x, b), remove: (x, how) => store.remove(p + x, how), move: (a, b) => store.move(p + a, p + b),
    readPiece: store.readPiece ? (x, a, b) => store.readPiece(p + x, a, b) : undefined,
    writeFrom: store.writeFrom ? (x, pieces, o) => store.writeFrom(p + x, pieces, o) : undefined,
  };
}

export function tieredStore({ slow, fast, first = limit('stream.first'), name = slow.name } = {}) {
  const known = new Map(); // path → true (its beginning lies on the fast store) | false (not, and not to be tried again)
  const at = (path) => `${WAKE}${path}`;

  /** Lay the beginning of path on the fast store (from bytes given, or read from the slow one); never throws. */
  async function keep(path, bytes = null) {
    if (known.get(path)) return true;
    try {
      const part = bytes ? bytesOf(bytes).subarray(0, first) : await (slow.readPiece ? slow.readPiece(path, 0, first) : slow.read(path).then((b) => b.subarray(0, first)));
      try { await fast.write(at(path), part); } catch (err) { if (!/exist/i.test(err?.name ?? '') && !/exist/i.test(String(err?.message))) throw err; } // there already: fine
      known.set(path, true);
      return true;
    } catch { known.set(path, false); return false; }
  }

  /** The beginning from the fast store, or null (not there, or the fast store does not answer). */
  async function fromFast(path, from, to) {
    if (known.get(path) === false) return null;
    try {
      const b = fast.readPiece ? await fast.readPiece(at(path), from, to) : (await fast.read(at(path))).subarray(from, to);
      known.set(path, true);
      return b;
    } catch { return null; }
  }

  return {
    name, slow, fast, first,
    list: (prefix) => slow.list(prefix),
    async read(path) {
      const whole = await slow.read(path);
      if (!known.has(path)) keep(path, whole); // read whole anyway: its beginning is kept for next time
      return whole;
    },
    async readPiece(path, from, to) {
      if (to <= first) { // all inside the beginning: the fast store, filled on the first miss
        const b = await fromFast(path, from, to);
        if (b?.length === to - from) return b;
        const ok = known.get(path) == null && await keep(path);
        if (ok) { const again = await fromFast(path, from, to); if (again?.length === to - from) return again; }
        return slow.readPiece(path, from, to); // a short wavelet, or the fast store away: the slow one answers
      }
      if (from < first) { // across the edge: the beginning fast, the rest slow
        const [a, z] = await Promise.all([this.readPiece(path, from, first), slow.readPiece(path, first, to)]);
        const out = new Uint8Array(a.length + z.length); out.set(a); out.set(z, a.length);
        return out;
      }
      return slow.readPiece(path, from, to);
    },
    async write(path, bytes) {
      await slow.write(path, bytes); // the truth first; ExistsError comes from here
      await keep(path, bytes);
    },
    ...(slow.writeFrom ? { // only where the slow store takes pieces (pieces.js asks for the call itself)
      async writeFrom(path, pieces, opts) {
        await slow.writeFrom(path, pieces, opts);
        const head = await pieces.slice(0, Math.min(first, pieces.size)); // 30.11.: was named `first` like the size it is cut by – the call threw after every wavelet it had written
        await keep(path, head instanceof Uint8Array || typeof head === 'string' ? head : new Uint8Array(await head.arrayBuffer()));
      },
    } : {}),
    async remove(path, how) {
      await slow.remove(path, how);
      known.delete(path);
      try { await fast.remove(at(path)); } catch { /* not there */ }
    },
    async move(from, to) {
      await slow.move(from, to);
      known.delete(from);
      try { await fast.move(at(from), at(to)); known.set(to, true); } catch { /* the next read makes it anew */ }
    },
  };
}
