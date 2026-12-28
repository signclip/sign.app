// device-keys.js — this device's key pairs, made once: in the phone's Keystore (APK), else kept in the browser.
//
// Purpose:   mark knot (P-256 since 22.11.): waveletmarks what this device writes (y_), its public half z_ names the device.
//            view knot (ECDH P-256): a signer ambers a join for it; only this device can open it.
//            line knot (P-256, 21.11.): signs the wishes to an object storage's gateway (2-storage/gateway-store.js);
//            kept apart from the mark knot, so access can be renewed without a new device (and no wish is a waveletmark).
//            APK (Android ≥ 12; 01.12., user): all three only inside the Android Keystore (native-keys.js), StrongBox or
//            TEE; only alias and public half are kept here. If the Keystore does not answer (asked twice, 300 ms apart),
//            the start fails with an error and the next call asks again – never a browser key instead: that would
//            be a new device (it would have to join again). Web app: non-extractable CryptoKeys in IndexedDB.
// Depends:   browser (IndexedDB, WebCrypto); 1-model/crypto.js, 1-model/ids.js; native-keys.js
// Test:      tests/keys.test.mjs (keySource with a Map and a Keystore in memory); the keys themselves in join and crypto tests.
// Limits:    one pair of each per device and browser profile; clearing site data = a new device (it
//            joins again with a new hello; a gateway pairs it again with a new link).

import { newMarkKnot, newViewKnot, compressP256 } from '../1-model/crypto.js';
import { toBase32 } from '../1-model/ids.js';
import { nativeKeys } from './native-keys.js';
import { personal } from './persons.js';

const DB = 'sign-keys', STORE = 'keys';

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
    const tx = d.transaction(STORE, mode);
    let result;
    try { const r = fn(tx.objectStore(STORE)); r.onsuccess = () => { result = r.result; }; } catch (err) { reject(err); return; }
    tx.oncomplete = () => resolve(result); // written for sure only when the transaction is complete
    tx.onerror = tx.onabort = () => reject(tx.error);
  });
}

/**
 * Where a mark knot comes from. get(name) / put(name, value): the store (IndexedDB here, a Map in the test);
 * native: native-keys.js (available, has, create, handle); wait(ms): the pause before asking the Keystore again.
 * → keyOf(name, kind 'sign' | 'agree', make) → { privateKey, public, hardware? }
 */
export function keySource({ get, put, native, wait = (ms) => new Promise((r) => setTimeout(r, ms)) }) {
  const twice = async (fn) => { try { return await fn(); } catch { await wait(300); return fn(); } }; // busy at the start: once more, then an error
  async function browser(name, make) {
    const have = await get(name);
    if (have) return have;
    await put(name, await make());
    const back = await get(name); // read back: some web views lose keys silently
    if (!back) throw new Error(`keys not kept (${name})`);
    return back;
  }
  async function keystore(name, kind) {
    const have = await get(`native:${name}`);
    if (have && (await twice(() => native.has(have.alias)))) return { privateKey: native.handle(have.alias, kind), public: have.public, hardware: have.hardware };
    // none yet, or the Keystore lost it (the app's data cleared): a new one, and so a new device
    const alias = `sign.${name}.${toBase32(crypto.getRandomValues(new Uint8Array(5)))}`;
    const made = await twice(() => native.create(alias, kind));
    const record = { alias, public: toBase32(kind === 'sign' ? compressP256(made.public) : made.public), hardware: made.hardware }; // viewKnot: 65 raw bytes
    await put(`native:${name}`, record);
    return { privateKey: native.handle(alias, kind), public: record.public, hardware: record.hardware };
  }
  // APK: only the Keystore – an error stays an error, never a browser key instead; web app: the browser's
  return (name, kind, make) => (native.available() ? keystore(name, kind) : browser(name, make));
}
const keyOf = keySource({ get: (name) => run('readonly', (s) => s.get(name)), put: (name, value) => run('readwrite', (s) => s.put(value, name)), native: nativeKeys });

let once = null; // one promise for everyone: two callers at the start must not make two different keys (14.11.)
/** → { markKnot: { privateKey, public, hardware? }, viewKnot: { privateKey, public }, lineKnot: { privateKey, public } } */
export function deviceKeys() {
  once ??= (async () => ({ markKnot: await keyOf('mark', 'sign', newMarkKnot), viewKnot: await keyOf('view', 'agree', newViewKnot), lineKnot: await keyOf('line', 'sign', newMarkKnot) }))().catch((err) => { once = null; throw err; });
  return once;
}
/** The line knot alone (for gateway-store.js). */
export const lineKnot = async () => (await deviceKeys()).lineKnot;

/** Remember small things about joins (the path of my hello per group). */
export const joins = {
  get: (label) => run('readonly', (s) => s.get(personal(`hello:${label}`))), // each person on the device says its own hello
  set: (label, value) => run('readwrite', (s) => s.put(value, personal(`hello:${label}`))),
  /** Another person's hello on this device (16.11.: she is taken off, her request goes back). */
  getFor: (label, id) => run('readonly', (s) => s.get(globalThis.signPersons?.keyOf?.(`hello:${label}`, id) ?? `hello:${label}`)),
  setFor: (label, id, value) => run('readwrite', (s) => s.put(value, globalThis.signPersons?.keyOf?.(`hello:${label}`, id) ?? `hello:${label}`)),
  /** What this device sent to a tide before its moon asked for new takes (25.12.): [{ helloPath, takes, us }] – asked back with a hello taken back (share-group.js withdrawAt). */
  tries: (label) => run('readonly', (s) => s.get(personal(`tries:${label}`))),
  setTries: (label, value) => run('readwrite', (s) => s.put(value, personal(`tries:${label}`))),
  triesFor: (label, id) => run('readonly', (s) => s.get(globalThis.signPersons?.keyOf?.(`tries:${label}`, id) ?? `tries:${label}`)),
  setTriesFor: (label, id, value) => run('readwrite', (s) => s.put(value, globalThis.signPersons?.keyOf?.(`tries:${label}`, id) ?? `tries:${label}`)),
};
