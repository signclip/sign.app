// sync-write-worker.js — the worker of sync-write.js: writes wavelets of the browser's private wavelet system where the page
//                        cannot (Safari before iOS 26 has createSyncAccessHandle only here). One message, one answer.
// Depends:   sync-write.js (answer) · navigator.storage.getDirectory() in a worker
// Test:      tests/storage.test.mjs runs `answer` itself; this shell only passes messages

import { answer } from './sync-write.js';

const root = navigator.storage.getDirectory();
const wavelets = new Map();
let queue = Promise.resolve(); // in order: a piece never overtakes the open of its wavelet

self.onmessage = ({ data }) => {
  queue = queue.then(async () => {
    try { self.postMessage({ id: data.id, result: await answer(await root, wavelets, data) }); } catch (err) { self.postMessage({ id: data.id, error: String(err?.message ?? err) }); }
  });
};
