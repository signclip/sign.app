// own-folder.js — my own takes in a folder I chose, with what is small kept on this device as well (06.12., user: „Ich möchte
//            den Speicher … auswählen können auch ein Ordner irgendwo dateisystem“ · „Lass den ausgewählten Ordner alles
//            haben und Index … für Tempo in privaten Speicher dazu“).
//
// Purpose:   the folder (far: a stick, a card, a folder of the phone, iCloud Drive, a disk – folders.js) holds every wavelet
//            of mine. The app's private storage (near: LocalStorage over the browser's or app's own folder) holds a copy
//            of everything small – chains, words, notes, small pictures (wake), sharing-point.sign – and for every large
//            wavelet (picture, sound, video) a stub that says its name and size. So the index, the lagoon and every listing
//            read from near at the speed of the device; a video plays from the folder. The store has the same calls as
//            LocalStorage:   ownFolder(far, near) → { list, read, readPiece, write, writeFrom, remove, move, [blob], fill }
//              write      far first (never over a wavelet there), then near: the wavelet itself when small, else its stub
//              read       near when it holds the wavelet, else far
//              list       near alone: its small wavelets, and the large ones by their stubs
//              fill()     one walk over both: what near has and far lacks goes to far (takes made while the folder was
//                         away, or before it was chosen) – a large one then leaves near for its stub; what far has and
//                         near lacks comes to near (small) or as a stub
//              away       (06.12., user: „ohne Neustart und das hinüber kopieren im Background“) far = null at the start,
//                         or a write there fails: from then on every wavelet lands whole on near, and onAway() is told.
//                         attach(folder) when it is back: far again at once, fill() copies over in the background.
// Depends:   memory.js (ExistsError, MissingError)
// Test:      tests/own-folder.test.mjs
// Limits:    small = a text wavelet of the loom (.sign .md .markdown .txt .json) or a wake (.w.jpg), at most SMALL bytes ·
//            a stub ≈ 0 B under away/ (its size in its name) · fill() reads both listings once (far: the plugin asks
//            folder by folder, ≈ 1 question per folder) and copies one wavelet at a time · a wavelet removed in the folder by
//            another app stays known by its stub until fill() runs · a wavelet removed while the folder is away comes
//            back from it as a stub at the next fill().

import { ExistsError, MissingError } from './memory.js';

export const SMALL = 512 * 1024;
export const AWAY = 'away/';
const SMALL_NAME = /\.(sign|md|markdown|txt|json)$|\.w\.(jpe?g|png|webp)$/i;
const STUB = /^(.*)\.(\d+)\.size$/;

/** Is this wavelet kept whole on this device too? */
export const isSmall = (path, size = 0) => SMALL_NAME.test(path) && size <= SMALL;
/** The stub of a large file: 'take/v/2026.12/x.v.mp4', 786300 → 'away/take/v/2026.12/x.v.mp4.786300.size'. */
export const stubOf = (path, size) => `${AWAY}${path}.${Math.max(0, Math.round(size ?? 0))}.size`;
const sizeOf = (bytes) => (typeof bytes === 'string' ? new TextEncoder().encode(bytes).length : bytes?.length ?? bytes?.byteLength ?? bytes?.size ?? 0);
const quiet = (p) => p.catch((err) => { if (!(err instanceof ExistsError)) throw err; });

export function ownFolder(far, near, { onAway = null } = {}) {
  let there = far ?? null; // the folder, or null while it is away
  const stubs = async (prefix = '') => {
    const out = new Map();
    for (const f of await near.list(AWAY + prefix)) { const m = STUB.exec(f.path.slice(AWAY.length)); if (m) out.set(m[1], { path: m[1], size: Number(m[2]), stub: f.path }); }
    return out;
  };
  const nearHas = async (path) => { try { await near.readPiece(path, 0, 0); return true; } catch { return false; } };
  const keep = async (path, bytes, size) => {
    if (isSmall(path, size)) await quiet(near.write(path, bytes));
    else await quiet(near.write(stubOf(path, size), new Uint8Array(0)));
  };
  const lost = (err) => { if (err instanceof ExistsError) throw err; there = null; onAway?.(err); }; // never over a file: that stays an answer
  const store = {
    near, chosen: true, names: Boolean(near.names), // the names alone, as LocalStorage gives them
    get far() { return there; },
    get away() { return !there; },
    /** The folder is back: writes go there again at once; call fill() (in the background) for what came meanwhile. */
    attach(folder) { there = folder; },
    /** A wavelet as it lies, where one is: a folder the browser opened has it, the phone's plugin has none (a video streams through readPiece). */
    get blob() {
      if (there) return typeof there.blob === 'function' ? blobOf : undefined;
      return typeof near.blob === 'function' ? (path) => near.blob(path) : undefined;
    },
    async list(prefix = '', opts = undefined) {
      const all = new Map();
      for (const f of await near.list(prefix, opts)) if (!f.path.startsWith(AWAY)) all.set(f.path, f);
      if (!prefix.startsWith(AWAY)) for (const [p, s] of await stubs(prefix)) if (!all.has(p)) all.set(p, { path: p, size: s.size });
      return [...all.values()].sort((a, b) => a.path.localeCompare(b.path));
    },
    async read(path) { try { return await near.read(path); } catch (err) { if (!(err instanceof MissingError) || !there) throw err; return there.read(path); } },
    async readPiece(path, from, to) {
      if ((await nearHas(path)) || !there) return near.readPiece(path, from, to);
      return there.readPiece(path, from, to);
    },
    async write(path, bytes) {
      if (there) {
        try { await there.write(path, bytes); } catch (err) { lost(err); return near.write(path, bytes); } // never over a wavelet that is there: far decides, as every store does
        return keep(path, bytes, sizeOf(bytes)).catch(() => {}); // near is only a copy: a copy that fails is made again by fill()
      }
      return near.write(path, bytes); // away: the device holds it whole until fill()
    },
    async writeFrom(path, pieces, opts) {
      if (there) {
        try { await there.writeFrom(path, pieces, opts); } catch (err) { lost(err); return near.writeFrom(path, pieces, opts); }
        return quiet(near.write(stubOf(path, pieces.size), new Uint8Array(0))).catch(() => {});
      }
      return near.writeFrom(path, pieces, opts);
    },
    async remove(path) {
      if (there) await there.remove(path);
      await near.remove(path);
      const s = (await stubs(path)).get(path);
      if (s) await near.remove(s.stub);
    },
    async move(from, to) { const bytes = await store.read(from); await store.write(to, bytes); await store.remove(from); },
    /** One walk: near → far what far lacks, far → near what near lacks. → { toFar, toNear } */
    async fill({ pause = null } = {}) {
      const far = there;
      if (!far) return { toFar: 0, toNear: 0 };
      const farList = new Map((await far.list()).map((f) => [f.path, f]));
      const nearList = await near.list(), had = await stubs();
      let toFar = 0, toNear = 0;
      for (const f of nearList) {
        if (f.path.startsWith(AWAY)) continue;
        if (!farList.has(f.path)) {
          try { await quiet(far.write(f.path, await near.read(f.path))); } catch (err) { lost(err); return { toFar, toNear }; } // pulled out meanwhile: the rest waits for the next attach
          toFar += 1;
        }
        if (!isSmall(f.path, f.size)) { await quiet(near.write(stubOf(f.path, f.size), new Uint8Array(0))); await near.remove(f.path); } // in the folder now: near keeps its stub
        if (pause) await pause();
      }
      const nearPaths = new Set(nearList.map((f) => f.path));
      for (const f of farList.values()) {
        if (nearPaths.has(f.path) || had.has(f.path)) continue;
        if (isSmall(f.path, f.size)) await quiet(near.write(f.path, await far.read(f.path)));
        else await quiet(near.write(stubOf(f.path, f.size), new Uint8Array(0)));
        toNear += 1;
        if (pause) await pause();
      }
      for (const [p, s] of had) if (!farList.has(p)) await near.remove(s.stub); // gone from the folder (another app removed it)
      return { toFar, toNear };
    },
  };
  const blobOf = async (path) => { try { return await near.blob(path); } catch (err) { if (!there?.blob) throw err; return there.blob(path); } };
  return store;
}
