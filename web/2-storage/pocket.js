// pocket.js — pocket: the small values this device keeps for the app (name, settings, a login waiting, counts),
//            in the browser's small key store. The one wavelet that names that store.
//
// Purpose:   the browser's key store has a fixed name of its own (window's lower-case localStorage, set by the HTML
//            standard, it cannot be renamed). Sign's term LocalStorage means something else: storage on this device or
//            plugged in, as a sharing point (2-storage/local-storage.js). So that the two never mix, every other wavelet
//            reaches the key store only through pocket; terms.test refuses the browser's name anywhere else in app [Code Mobile - Sync to Repo Sign.App]/.
//              pocket.get(key)          → string | null
//              pocket.set(key, value)   → true | false (full, private mode, blocked); a value not a string is kept as JSON
//              pocket.remove(key)
//              pocket.json(key, d)      → the JSON kept under key, or d (nothing kept, unreadable)
//              browserStore(g)          → the key store itself (Storage-like) or null – for persons.js and limits-kept.js
// Depends:   the browser's key store; persons.js maps PERSONAL keys to the current person underneath (installPersons),
//            so pocket sees the current person's values like every reader before it.
// Test:      tests/pocket.test.mjs (with a fake store)
// Limits:    ≈ 5 MiB per address, strings only, read at once (no waiting) – right for values under a few KB; Takes,
//            index and wavelets go to LocalStorage. Only on this device, never shared; Safari may clear it after 7 days
//            without use unless the web app is installed. Every call is wrapped: a blocked store gives null/false.

/** The browser's key store, or null where there is none or it is blocked (opening it can throw). */
export function browserStore(g = globalThis) {
  try { return g.localStorage ?? null; } catch { return null; }
}

export const pocket = {
  get(key) {
    try { return browserStore()?.getItem(key) ?? null; } catch { return null; }
  },
  set(key, value) {
    const s = browserStore();
    if (!s) return false;
    try { s.setItem(key, typeof value === 'string' ? value : JSON.stringify(value)); return true; } catch { return false; }
  },
  remove(key) {
    try { browserStore()?.removeItem(key); } catch { /* blocked */ }
  },
  json(key, d) {
    const v = pocket.get(key);
    if (v == null) return d;
    try { return JSON.parse(v); } catch { return d; }
  },
};
