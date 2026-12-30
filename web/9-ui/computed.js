// computed.js — landmarks and mask of one's own takes, computed on this device after the take (27.11., user:
//               "Gerät gern selbst rechnen und dann mit nachladen hochladen wenn zu sharingpoint woanders verbunden").
//
// Purpose:   ← keeps a take; as soon as nothing records, its visual is read picture by picture (6-compute): the
//            landmarks :~l and the mask :~m lie beside the take in echo/, one chain on top of both. From there they
//            go on like every wavelet of a take – engine.afterTake sends them at once where a sharing point is
//            reachable, the rules catch up later what could not be written (sharing-points.js runRules). Nothing
//            new is sent, asked or shared: a sharing point gets them only if its rule takes landmarks.
//              order   the take just kept first, then earlier takes of this person on this device that have none
//                      yet, newest first (≤ CATCH_UP a session, and one more for every take kept meanwhile)
//              rest    a take that starts recording stops the reading between two pictures until it is kept; the
//                      same while the app is not seen
//              engine  loaded with the first take that needs it (library ≈ 15 MB, model ≈ 14 MB, both beside the
//                      app), and with it the code of 6-compute. No model beside the app: nothing happens, said once
//                      in the console.
//              off     settings.flowsOff holds 'v>l' (toggle()); no gesture switches it yet (md [Overview]/TODO.md)
// In / out:  computedOf(A, { load, frames }) → { on(), toggle(), after(out), idle(), state: { status, done, failed } }
//            A: the app (store, device, person, index, reindex, engine, amberKey, st.rec, settings, keepSettings)
// Depends:   6-compute (compute, holistic, frames), 1-model/ids
// Test:      tests/compute.test.mjs (an engine and pictures of the test's own)
// Limits:    one take at a time · ≈ 0.1–0.2 s a picture on a phone (estimate, not measured): 4 s of take ≈ 15–25 s
//            during which the phone works and warms · the visual whole in memory while it is read · a take that
//            failed is not tried again in this session · earlier takes are caught up only after a take was kept or
//            brought in (the engine is not loaded at the start of the app).

import { idTime } from '../1-model/ids.js';
import { has } from '../1-model/has.js';

// 6-compute is loaded with the first take that needs it, never at the start: the app starts without it (a copy of the
// app without 6-compute, an older sign.app sync.sh, only loses this).
const compute = () => import('../6-compute/compute.js');
const loadHolistic = async () => (await import('../6-compute/holistic.js')).loadHolistic();
const framesOf = async function* (blob) { yield* (await import('../6-compute/frames.js')).framesOf(blob); };

export const FLOW = 'v>l', CATCH_UP = 20;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export function computedOf(A, { load = loadHolistic, frames = framesOf, pause = 300 } = {}) {
  const s = { status: 'off', engine: null, done: 0, failed: new Set(), budget: CATCH_UP, running: null };
  const on = () => has('models') && !(A.settings.flowsOff ?? []).includes(FLOW); // without models (28.12.): Sign on this device computes later what is missing (loop)
  const calm = () => A.st.rec === 'idle' && (globalThis.document?.visibilityState ?? 'visible') === 'visible';
  const rest = async () => { while (!calm()) await sleep(pause); };
  /** The pictures of a visual, but never while a take records. */
  const quietly = async function* (blob) { for await (const f of frames(blob)) { await rest(); yield f; } };

  async function ensure() {
    if (s.engine || s.status === 'none') return s.engine;
    s.status = 'loading';
    try { s.engine = await load(); s.status = 'ready'; } catch (err) { console.warn('landmarks: not computed on this device –', err?.message ?? err); s.status = 'none'; }
    return s.engine;
  }

  async function loop() {
    const engine = await ensure();
    if (!engine) return;
    const { pendingLandmarks, computeLandmarks } = await compute();
    const mine = ({ person, store, visual }) => store === 'own' && visual.store === 'own' && person === A.person.id;
    while (on() && s.budget > 0) {
      await rest();
      await A.reindex(); // the take just written is in the index
      const due = pendingLandmarks(A.index, { method: engine.label, may: mine }).filter((d) => !s.failed.has(d.key));
      if (!due.length) break;
      const item = due.sort((a, b) => idTime(b.id) - idTime(a.id))[0]; // the newest first
      s.budget -= 1; s.status = 'computing';
      const key = item.chain?.store === 'own' ? item.chain.path : null; // its card on the line: dots fill picture by picture (17.12., bloom-work.js)
      const counted = async function* (blob) { let k = 0; A.work?.set(key, 'compute', 0); for await (const f of quietly(blob)) { k += 1; A.work?.step(key, 'compute', k, f.of ?? 0); yield f; } };
      try {
        const r = await computeLandmarks({ item, stores: new Map([['own', A.store]]), own: A.store, engine, frames: counted, device: A.device, person: A.person, markKnot: await A.amberKey?.() });
        A.work?.done(key, 'compute');
        s.done += 1;
        A.engine?.afterTake([r.echo, r.mask, r.chain].filter(Boolean)).catch(() => {}); // on by the rules, like the take itself
      } catch (err) { s.failed.add(item.key); A.work?.fail(key, 'compute'); console.warn('landmarks', err?.message ?? err); }
      s.status = 'ready';
    }
  }
  const wake = () => { s.running ??= loop().catch((err) => console.warn('landmarks', err?.message ?? err)).finally(() => { s.running = null; }); return s.running; };

  return {
    on,
    /** Off or on again, kept on the device. */
    toggle() {
      const off = new Set(A.settings.flowsOff ?? []);
      if (off.has(FLOW)) off.delete(FLOW); else off.add(FLOW);
      A.settings.flowsOff = [...off]; A.keepSettings?.();
      if (on()) wake();
      return on();
    },
    /** A take was kept or brought in (take-flow.js, intake.js): it is due, and one more of the earlier ones may follow. */
    after(out) { if (!on() || !out?.saved) return null; s.budget += 1; return wake(); },
    /** Resolves when nothing is being computed (tests). */
    idle: () => s.running ?? Promise.resolve(),
    get state() { return { on: on(), status: s.status, done: s.done, failed: s.failed.size }; },
  };
}
