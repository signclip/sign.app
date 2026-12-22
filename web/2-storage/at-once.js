// at-once.js — at most n works at once, the others in turn (22.12.).
//
// Purpose:   questions asked side by side come back in the time of a few of them instead of one after another: the folders of a
//            Nextcloud (webdav.js), the sizes on this device (local-storage.js), the parts and wavelets of a sharing point
//            (3-index/parts.js). A bound keeps the line and the server free for what is played or sent meanwhile.
// In / out:  atOnce(n) → gate; gate(work) → Promise(what work gives) – a work that fails frees its turn like any other
// Depends:   nothing
// Test:      tests/storage.test.mjs
// Limits:    a gate is one queue in memory; works in a gate never wait for another work of the same gate (they would hold its turns).

export function atOnce(n) {
  let free = Math.max(1, n);
  const waiting = [];
  return async (work) => {
    if (free > 0) free -= 1; else await new Promise((go) => waiting.push(go));
    try { return await work(); } finally { const next = waiting.shift(); if (next) next(); else free += 1; }
  };
}
