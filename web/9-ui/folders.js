// folders.js — a folder on this device or on a plugged-in disk as a sharing point, =(folder:Name).
//
// Purpose:   the person picks a folder once (a disk, a USB stick, a synced folder of another cloud
//            such as iCloud Drive or Dropbox on the computer); the app keeps the folder handle by
//            the sharing point's q_ and opens it again whenever it is there. Not there (disk
//            unplugged) = "nicht verbunden", nothing fails; there again = its rules run (backup).
//            On the phone (05.12., user: „In the Phone Show external storage via thunderbolt“): the native app's
//            plugin Folders (sign.app native/android/FoldersPlugin.java) opens Android's own folder access – a stick,
//            a drive on USB-C, a card, and whatever else the phone's picker lists (a share in the network, another
//            cloud's app). What is kept is the folder's address (tree) instead of a handle; the system remembers the
//            consent. volumes(): what is plugged in right now, so it can show by itself (share-found.js);
//            pick(id, { volume }) opens the picker at that drive.
// Depends:   browser: Wavelet System Access API (showDirectoryPicker: Chrome/Edge on the computer, Chrome on Android
//            since version 132; not Safari) · IndexedDB keeps the handle (no secret in it) ·
//            native app: Capacitor plugin Folders (Android). EXTEND(S4, folders): iOS document picker, same calls.
// Test:      needs a browser; the store behind it is LocalStorage (tests/share.test.mjs), the phone's folder
//            tests/plugged.test.mjs.
// Limits:    the browser asks once per session for permission (a tap on the card); one handle per
//            sharing point; a check whether it is there costs one directory read (~1 ms; the phone: one question
//            to the plugin).

import { LocalStorage } from '../2-storage/local-storage.js';
import { pluggedFolder } from '../2-storage/plugged-folder.js';

const DB = 'sign-folders', STORE = 'handles';

function db() {
  return new Promise((resolve, reject) => {
    const r = indexedDB.open(DB, 1);
    r.onupgradeneeded = () => r.result.createObjectStore(STORE);
    r.onsuccess = () => resolve(r.result);
    r.onerror = () => reject(r.error);
  });
}
async function run(mode, fn) {
  const d = await db();
  return new Promise((resolve, reject) => {
    const r = fn(d.transaction(STORE, mode).objectStore(STORE));
    r.onsuccess = () => resolve(r.result);
    r.onerror = () => reject(r.error);
  });
}

const plugin = () => globalThis.Capacitor?.Plugins?.Folders ?? null;

export const canPick = () => Boolean(plugin()) || typeof globalThis.showDirectoryPicker === 'function';
/** A folder can at least be read once (Safari): an input that takes a folder. */
export const canReadOnce = (doc = globalThis.document) => Boolean(doc?.createElement) && 'webkitdirectory' in doc.createElement('input');

/** A folder of the phone as a store: LocalStorage over its handle; a video plays through readPiece (no wavelet "as it lies"). */
export const pluggedStore = (p, tree, name) => Object.assign(new LocalStorage(pluggedFolder(p, tree, name)), { blob: undefined });

export const folders = {
  /** Let the person pick a folder (needs a tap). volume: a drive from volumes() to begin at. → { name }, kept under id. */
  async pick(id, { volume = null } = {}) {
    const p = plugin();
    if (p) {
      const got = await p.pick(volume ? { volume } : {});
      await run('readwrite', (s) => s.put({ plugged: true, tree: got.tree, name: got.name, volume: got.volume ?? volume ?? null }, id));
      return { name: got.name };
    }
    const handle = await globalThis.showDirectoryPicker({ id: 'sign', mode: 'readwrite' });
    await run('readwrite', (s) => s.put(handle, id));
    return { name: handle.name };
  },
  /**
   * The folder as a store, or null when it is not there now. ask: true only inside a tap
   * (the browser shows its permission question then).
   */
  async open(id, { ask = false } = {}) {
    const handle = await run('readonly', (s) => s.get(id));
    if (!handle) return null;
    if (handle.plugged) { // the phone: is the drive there, and does the consent still hold?
      const p = plugin();
      if (!p) return null;
      const there = await p.reach({ tree: handle.tree }).then((r) => Boolean(r?.there), () => false);
      return there ? pluggedStore(p, handle.tree, handle.name) : null;
    }
    let state = await handle.queryPermission?.({ mode: 'readwrite' }) ?? 'granted';
    if (state !== 'granted' && ask) state = await handle.requestPermission({ mode: 'readwrite' });
    if (state !== 'granted') return null;
    try { for await (const _ of handle.keys()) break; } catch { return null; } // unplugged disk
    return new LocalStorage(handle);
  },
  /**
   * Is the folder there now (06.12.)? Without asking anything – the phone's plugin looks (reach), a folder the browser
   * opened is read once. iOS tells an app nothing when a stick comes: this is asked instead, again and again.
   */
  async there(id) {
    const handle = await run('readonly', (s) => s.get(id)).catch(() => null);
    if (!handle) return false;
    if (handle.plugged) return Boolean((await plugin()?.reach({ tree: handle.tree }).catch(() => null))?.there);
    if ((await handle.queryPermission?.({ mode: 'readwrite' }).catch(() => 'denied')) === 'denied') return false;
    try { for await (const _ of handle.keys()) break; return true; } catch { return false; }
  },
  /**
   * Safari and every browser without a folder picker (06.12.): a folder chosen to read once – its wavelets as they are,
   * nothing written there, nothing kept. → Wavelet[] (each with webkitRelativePath) or [] when closed.
   */
  readOnce(doc = globalThis.document) {
    return new Promise((done) => {
      const input = doc.createElement('input');
      input.type = 'file'; input.multiple = true; input.webkitdirectory = true;
      input.style.cssText = 'position:fixed;left:0;top:0;width:1px;height:1px;opacity:0;pointer-events:none';
      input.addEventListener('change', () => { done([...(input.files ?? [])]); input.remove(); }, { once: true });
      input.addEventListener('cancel', () => { done([]); input.remove(); }, { once: true });
      doc.body.append(input);
      input.click();
    });
  },
  async remove(id) {
    const handle = await run('readonly', (s) => s.get(id)).catch(() => null);
    if (handle?.plugged) await plugin()?.forget?.({ tree: handle.tree }).catch(() => {}); // the system forgets the consent too
    await run('readwrite', (s) => s.delete(id));
  },
  /** The phone: drives plugged in right now → [{ id, label }] (none in the browser). */
  async volumes() {
    const p = plugin();
    return p?.volumes ? ((await p.volumes().catch(() => null))?.volumes ?? []) : [];
  },
  /** The drives that already are a sharing point of mine → their ids (so they show once, not twice). */
  async taken() {
    const d = await db();
    const all = await new Promise((resolve) => { const r = d.transaction(STORE, 'readonly').objectStore(STORE).getAll(); r.onsuccess = () => resolve(r.result ?? []); r.onerror = () => resolve([]); });
    return all.filter((h) => h?.plugged && h.volume).map((h) => h.volume);
  },
  /** Tell when a drive comes or goes (the phone). → stop() */
  watch(fn) {
    const p = plugin();
    if (!p?.addListener) return () => {};
    const l = p.addListener('volumes', () => fn());
    return () => Promise.resolve(l).then((x) => x?.remove?.()).catch(() => {});
  },
};
