// mirror.js — the tides of a project keep the same steps (28.11., user: "jede Instanz kann allein weiterlaufen",
//            "die Nextcloud ließe sich abschalten, ohne dass jemand verloren geht – umgekehrt dasselbe").
//
// Purpose:   project.json "tides": the first is where people come in, the others are spares (SCHEMA B8). Each spare
//            holds the same hello/ join/ within/ quiet/ as the first, so any of them can stand alone:
//              1. a hello that came in at a spare (the first was away) goes into the first – told apart from one the
//                 first took away by the spare's own list of what came from the first (.mirror, one u_ per line)
//              2. each spare becomes like the first: what is missing is copied, what moved (hello → within, a state
//                 word in the name changed) is moved, what the first took away (an older move note) is taken away
//            A wavelet is known by its u_ (the state word in its name changes, the u_ stays). Run by the moon's device,
//            which may write in every tide; the steps themselves are written by the moon and the devices as before.
// Depends:   1-model/wavelet-name.js; any store with list/read/write/move/remove (Nextcloud, object storage, memory)
// Test:      tests/mirror.test.mjs
// Limits:    every change in one round, however many (29.11., user: no count; a round cut off is simply done again – each step is the same twice) · the four folders only · a spare's own time of
//            a wavelet is when the copy came (join/signer/: its 48 h start again there – only counts when it stands alone).

import { readName } from '../1-model/wavelet-name.js';

export const FOLDERS = ['hello/', 'join/', 'within/', 'quiet/'];
const nameOf = (p) => p.slice(p.lastIndexOf('/') + 1);
const keyOf = (p) => readName(nameOf(p))?.u ?? nameOf(p);
const folderOf = (p) => p.slice(0, p.lastIndexOf('/') + 1);
export const SEEN = '.mirror'; // in each spare: the u_ of every wavelet that came from the first
const enc = new TextEncoder(), dec = new TextDecoder();
const seenOf = async (spare) => new Set(dec.decode(await spare.read(SEEN).catch(() => new Uint8Array())).split('\n').filter(Boolean));

/** Every wavelet of the four folders → Map(key → path). */
async function filesOf(store) {
  const out = new Map();
  for (const f of FOLDERS) for (const x of await store.list(f).catch(() => [])) if (!x.path.endsWith('/')) out.set(keyOf(x.path), x.path);
  return out;
}

/**
 * Make the spares like the first. → { pulled, copied, moved, removed } (counts over all spares)
 */
export async function mirrorTides(first, spares) {
  const done = { pulled: 0, copied: 0, moved: 0, removed: 0 };
  if (!first || !spares?.length) return done;
  const main = await filesOf(first);
  for (const spare of spares) { // 1. a hello at a spare while the first was away (not one the first took away)
    const seen = await seenOf(spare);
    for (const [key, p] of await filesOf(spare)) {
      if (!p.startsWith('hello/') || main.has(key) || seen.has(key)) continue;
      await first.write(p, await spare.read(p)); main.set(key, p); done.pulled += 1;
    }
  }
  for (const spare of spares) { // 2. each spare like the first
    const there = await filesOf(spare), seen = new Set();
    for (const [key, p] of main) {
      const q = there.get(key);
      seen.add(key);
      if (q === p) continue;
      if (q) await spare.move(q, p).then(() => { done.moved += 1; }, async () => { await spare.write(p, await first.read(p)); await spare.remove(q).catch(() => {}); done.copied += 1; });
      else { await spare.write(p, await first.read(p)); done.copied += 1; }
    }
    for (const [key, q] of there) {
      if (main.has(key)) continue;
      await spare.remove(q).catch(() => {}); done.removed += 1;
    }
    await spare.write(SEEN, enc.encode([...seen].sort().join('\n'))).catch(() => {});
  }
  return done;
}

export const _test = { keyOf, folderOf };
