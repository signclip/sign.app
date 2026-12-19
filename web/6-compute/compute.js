// compute.js — what is still to be computed, and computing it: landmarks :~l for every visual one may read.
//
// Purpose:   27.11. (user): "Vollständige landmarks mit allen Punkten, original Videos behalten, alles was an Atlas
//            freigegeben". The work, the same wherever it runs (a device for its own takes, atlas for what is
//            shared with it, later a server):
//              pendingLandmarks   from the index: every recorded or imported :v that has no :~l by this method yet
//                                 (a newer model = a new label = everything is due once more, the old echo stays)
//              computeLandmarks   one take: read its visual, picture by picture through the engine, write the
//                                 strand (landmarks.js), its mask :~m from the same run (mask.js) and one chain on
//                                 top of both (4-save/add-echo.js) into `own`
//              computeAll         one after the other; a take that fails is named and the next one goes on
//            The visual is only read. Nothing is written into a store that is not `own`: for a take of one's own
//            the echo lies beside it; for someone else's, shared to read (atlas), it lies with atlas, the chain on
//            top pointing at theirs – the index joins both by id (SCHEMA B7).
//            What may be computed is the caller's word: `may(take)` says no where no consent covers :~l
//            ({:~l} {:sharing-point.9} (consent), 2-storage/sharing-line.js).
//              strandOf           the part that needs the engine: one visual → the bytes of its strand
// In / out:  pendingLandmarks(index, { method, may }) → [{ key, name, id, chain: { store, path }, visual: { store, path }, person }]
//            computeAll({ index, stores, own, engine, frames, device, person, … }) → { done, failed, left }
// Depends:   landmarks.js, mask.js, 4-save/add-echo.js, 1-model/ids · given in: an engine (holistic.js), frames (frames.js)
// Test:      tests/compute.test.mjs (stores in memory, an engine and pictures of the test's own)
// Limits:    one take at a time, its visual whole in memory while it is read (a take of 4 s ≈ 1–10 MB; 10 min at
//            2.5 Mbit/s ≈ 190 MB) · ≈ 0.1–0.2 s a picture on a phone, so 4 s of take ≈ 15–25 s · the list of what is
//            due: one pass over the index, ≈ 1 ms per 1,000 chains · through a link to read only, nothing is written.

import { landmarkWriter } from './landmarks.js';
import { maskWriter } from './mask.js';
import { addEcho } from '../4-save/add-echo.js';
import { idKey, uOf, writeId } from '../1-model/ids.js';

const refs = (text) => [...(text ?? '').matchAll(/:(~?[a-z?_]+(?:-[a-z]+)*\.\d+)/g)].map((m) => m[1]);
/** The method in a `~( )`: what stands before the strands it came from ("holistic 1.2.3 3F9A2C1D :v.1"). */
const labelOf = (text) => (text ?? '').replace(/(\s+:~?[a-z?_]+(?:-[a-z]+)*\.\d+)+$/, '');
const TYPES = { mp4: 'video/mp4', webm: 'video/webm', mov: 'video/quicktime', png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg' };
const typeOf = (path) => TYPES[path.slice(path.lastIndexOf('.') + 1).toLowerCase()] ?? 'video/mp4';

/**
 * index: 3-index (buildIndex over the stores one may read) · method: the engine's label ·
 * may({ person, store, chain, visual: { store, path } }) → false leaves a take out (visual.store: where the visual lies –
 * a consent counts where its owner wrote it, 2-storage/list.js consentAt).
 */
export function pendingLandmarks(index, { method, may = () => true, kind = 'l' } = {}) { // kind: 'k' = likeness (02.12.), the same walk
  const T = index.tables, done = new Set(), out = new Map();
  for (const c of T.chains.values()) for (const d of c.defs.values()) {
    if (d.kind !== kind || labelOf(d.echo) !== method) continue;
    for (const name of refs(d.echo)) { const src = c.defs.get(name)?.id; if (src) done.add(idKey(src)); }
  }
  for (const c of T.chains.values()) { // every chain that names a visual: a take, a template, something brought in
    if (!c.from) continue;
    for (const [name, d] of c.defs) {
      if (d.kind !== 'v' || d.art !== 'v' || d.echo || !d.id) continue; // a visual taken or brought in: not a pointer, nothing computed
      const k = idKey(d.id);
      if (done.has(k) || out.has(k)) continue;
      const lies = [...(T.sharingPoints.get(uOf(d.id)) ?? [])].map((s) => ({ store: s.slice(0, s.indexOf(':')), path: s.slice(s.indexOf(':') + 1) }));
      const visual = lies.find((l) => l.store === c.from.store) ?? lies[0];
      if (!visual) continue; // the chain is here, its visual is not (not shared, not yet arrived)
      const person = d.id.n ?? c.head.id?.n ?? null; // whose visual it is
      if (!may({ person, store: c.from.store, chain: c, visual })) continue;
      out.set(k, { key: k, name, id: d.id, chain: c.from, visual, person });
    }
  }
  return [...out.values()];
}

/**
 * One visual → its landmarks strand and, from the same look at each picture, its mask – where the engine runs: on a
 * device, or in the page a server opens (page.js).
 * blob: the visual · of: the id of its :v · engine: { label, begin(), detect(image, t) → frame (frame.mask: where the
 * person is, or null) } · frames(blob) → async iterator of { t, image, width, height } · mask: false = landmarks only ·
 * masks: maskWriter (mask.js), given in by a test
 * → { bytes (.l.parquet), frames, seen: { pose, left, right, face } (pictures each was found in), mask: Uint8Array (.m.mp4) | null, maskError? }
 * A mask that cannot be made (no encoder in this browser) never costs the landmarks: mask is null, maskError says why.
 */
export async function strandOf({ blob, of, engine, frames, mask = true, masks = maskWriter, signal = null, onFrame = null }) {
  await engine.begin();
  const w = landmarkWriter({ method: engine.label, of });
  let first = null, last = null, m = null, maskError = null;
  const seen = { pose: 0, left: 0, right: 0, face: 0 }; // in how many pictures each part was found (try, the server's log)
  const before = []; // pictures before the first one with a person: black in the mask, once its size is known
  const toMask = async (got, t) => {
    if (!mask || maskError) return;
    try {
      if (!m) { if (!got) { before.push(t); return; } m = masks({ width: got.width, height: got.height }); for (const b of before) await m.add(null, b); }
      await m.add(got, t);
    } catch (err) { maskError = String(err?.message ?? err); }
  };
  for await (const f of frames(blob)) {
    if (signal?.aborted) throw new Error('compute: stopped');
    if (!first) { first = f; w.say({ width: f.width, height: f.height }); }
    last = f;
    const frame = await engine.detect(f.image, f.t);
    for (const k in seen) if (frame[k]) seen[k] += 1;
    await w.add(frame);
    await toMask(frame.mask ?? null, f.t);
    onFrame?.({ n: w.frames, of: f.of ?? null });
  }
  if (!w.frames) throw new Error('compute: no picture in this visual');
  if (w.frames > 1 && last.t > first.t) w.say({ fps: Math.round(((w.frames - 1) * 1000 * 100) / (last.t - first.t)) / 100 });
  let wavelet = null;
  if (m && !maskError) { try { wavelet = await m.finish(); } catch (err) { maskError = String(err?.message ?? err); } }
  return { bytes: await w.finish(), frames: w.frames, seen, mask: wavelet, ...(maskError ? { maskError } : {}) };
}

/**
 * One take. item: from pendingLandmarks · stores: Map name → store (as the index was built) · own: where the echo and its
 * chain go · engine + frames: computed here (strandOf) – or make({ blob, of }) → { bytes, frames } with its label: computed
 * elsewhere (a server hands the visual to its browser, gateway [Code SharingPoints]/compute.mjs) · mask: false = landmarks only
 * → { echo, chain, mask (path | null), frames, bytes }
 */
export async function computeLandmarks({ item, stores, own, engine = null, frames = null, make = null, label = engine?.label, mask = true, device, person, markKnot = null, now = Date.now(), signal = null, onFrame = null }) {
  const from = stores.get(item.visual.store), chains = stores.get(item.chain.store);
  if (!from || !chains) throw new Error(`compute: store not open: ${item.visual.store}`);
  const blob = new Blob([await from.read(item.visual.path)], { type: typeOf(item.visual.path) }), of = writeId(item.id);
  const made = make ? await make({ blob, of, item }) : await strandOf({ blob, of, engine, frames, mask, signal, onFrame: onFrame ? (f) => onFrame({ item, ...f }) : null });
  const out = await addEcho({ own, source: chains, chainPath: item.chain.path, from: item.name, kind: 'l', bytes: made.bytes, echo: label, device, person, markKnot, now, also: made.mask ? [{ kind: 'm', bytes: made.mask }] : [] });
  return { ...out, mask: out.also[0] ?? null, frames: made.frames, bytes: made.bytes.length, ...(made.maskError ? { maskError: made.maskError } : {}) };
}

/**
 * Everything due, in turn. max: how many takes this run · signal: an AbortSignal stops between pictures ·
 * onDone({ item, result | error }) after each. → { done: [{ item, … }], failed: [{ item, error }], left }
 */
export async function computeAll({ index, stores, own, engine = null, frames = null, make = null, label = engine?.label, mask = true, device, person, markKnot = null, may, max = Infinity, signal = null, now = () => Date.now(), onFrame = null, onDone = null }) {
  const due = pendingLandmarks(index, { method: label, may }), done = [], failed = [];
  for (const item of due.slice(0, max)) {
    if (signal?.aborted) break;
    try {
      const result = await computeLandmarks({ item, stores, own, engine, frames, make, label, mask, device, person, markKnot, now: now(), signal, onFrame });
      done.push({ item, ...result }); onDone?.({ item, result });
    } catch (error) {
      if (signal?.aborted) break;
      failed.push({ item, error: String(error?.message ?? error) }); onDone?.({ item, error });
    }
  }
  return { done, failed, left: due.length - done.length - failed.length };
}
