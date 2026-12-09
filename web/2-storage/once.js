// once.js — each wavelet of a folder looked at once (29.11., user: "alle nacheinander", no count). Whoever reads every
//            hello, drop note, touch, entry or key note of a folder opens only what is new since its last look; a wavelet
//            whose size changed is opened again. Before, only the newest 50, 200 or 500 were read, the rest stayed out.
//              once(store, { path, size }, fn) → what fn gave the first time (fn opens and checks the wavelet)
// Depends:   nothing.
// Test:      tests/join.test.mjs (hellos), tests/once.test.mjs
// Limits:    kept while the page lives, per store object (a store made anew starts empty) · ≈ 100 B per wavelet
//            looked at: a folder full of junk costs memory once and time once, not at every look · a wavelet that
//            could not be read (offline) is not kept: tried again next time.

const seen = new WeakMap(); // store → Map(path → { size, value })

export async function once(store, f, fn) {
  const mine = seen.get(store) ?? seen.set(store, new Map()).get(store);
  const have = mine.get(f.path), size = f.size ?? -1;
  if (have && have.size === size) return have.value;
  const value = await fn();
  mine.set(f.path, { size, value });
  return value;
}

/** A wavelet this reader changed or took away: looked at anew next time. */
export const forget = (store, path) => { seen.get(store)?.delete(path); };
