// chain-files.js — every file a chain stands on, as it lies (30.11., for a direct connection: 1-model/direct-wire.js).
//
// Purpose:   a take is a chain and the strand files it names; a line is a chain that names the chains of its takes;
//            each chain may stand on an older one ({:chain.1} at its bottom). Sent directly, they all go as they are –
//            same path, same bytes – so on the other side the seals still hold and the index reads them as it reads
//            any sharing point. This walks it: the chain, the files of every definition with an id (same u), the
//            chains below and the chains it names, each once.
// Depends:   1-model (file, ids), 2-storage/layout.js (partsOf)
// Test:      tests/direct.test.mjs
// Limits:    walks ≤ 10,000 chains · one listing of the store, then one read per chain file (strand files are read
//            when sent) · a chain named that is not in this store is left out (listed in missing).

import { readFile } from '../1-model/file.js';
import { uOf } from '../1-model/ids.js';
import { partsOf } from '../2-storage/layout.js';

const dec = new TextDecoder();

/** → { paths: [every file, the chain asked for first], missing: [names of chains not found here], line: the chain asked for names takes (a line), not only the chain below it } */
export async function chainFiles(store, chainPath, { most = 10000 } = {}) {
  const byU = new Map();
  for (const { path } of await store.list()) { const u = partsOf(path)?.u; if (u) byU.set(u, [...(byU.get(u) ?? []), path]); }
  const paths = new Set(), missing = [], todo = [chainPath], seen = new Set();
  let line = false;
  while (todo.length && seen.size < most) {
    const path = todo.shift();
    if (seen.has(path)) continue;
    seen.add(path); paths.add(path);
    let file;
    try { file = readFile(dec.decode(await store.read(path))); } catch { continue; }
    if (path === chainPath) { // a line: it names chains in a row of its own, not only the one it stands on ({:chain.1} alone at the bottom)
      const lone = file.rows.at(-1)?.text?.trim() ?? '';
      line = [...file.defs.values()].some((d) => d.kind === 'chain' && !new RegExp(`^\\{:${d.name.replace('.', '\\.')}\\}$`).test(lone));
    }
    for (const d of file.defs.values()) {
      const u = d.id ? uOf(d.id) : null;
      if (!u) continue;
      const here = byU.get(u) ?? [];
      if (d.kind === 'chain') { const c = here.find((p) => p.endsWith('.chain.sign')); if (c) todo.push(c); else missing.push(d.label ?? u); continue; }
      for (const p of here) paths.add(p);
    }
  }
  return { paths: [...paths], missing, line };
}
