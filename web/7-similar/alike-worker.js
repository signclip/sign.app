// alike-worker.js — UMAP away from the screen (02.12.): alike.js sends the numbers of all takes, this sends back two
//            numbers per take. Nothing else: no keys, no index, no store.
// In / out:  message { n, dim, data: Float32Array (n × dim), library } → message { xy: Float32Array (n × 2) } | { error }
// Depends:   the library at `library` (lib/embedding-atlas/umap.js; alike.js names it)
// Limits:    as alike.js; one layout per worker, alike.js ends the worker after its answer.

import { NEIGHBOURS } from './alike.js';

self.onmessage = async ({ data: { n, dim, data, library } }) => {
  try {
    const { createUMAP } = await import(library);
    const u = await createUMAP(n, dim, 2, data, { metric: 'cosine', nNeighbors: Math.min(NEIGHBOURS, n - 1) });
    await u.run();
    const xy = new Float32Array(u.embedding);
    u.destroy();
    self.postMessage({ xy }, [xy.buffer]);
  } catch (err) { self.postMessage({ error: String(err?.message ?? err) }); }
};
