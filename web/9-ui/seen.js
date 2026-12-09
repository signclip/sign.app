// seen.js — what a take shows, as vectors of EmbeddingGemma 2, made on the phone (01.12., user: „Baue natives Plugin“).
//
// Purpose:   motion.js knows how the hands move; this knows what is seen – who, where, what is held up – and what is
//            written: a picture finds pictures, a typed word a picture (6-compute/embed.js, the same label as on the
//            server for the same model wavelet). Only in the APK, through its plugin (6-compute/embed-native.js):
//              order   this person's takes on this device, newest first, ≤ BUDGET = 60 a session; a take that
//                      failed is not tried again in this session
//              take    ≤ 8 pictures, one a second (frames.js stillsOf), each a vector; their middle is the whole
//                      (part 0); its written words one vector – into the vectors table beside motion's
//              rest    never while a take records or the app is not seen; between two pictures it waits
//              model   ≈ 485 MB, fetched once – not over mobile data (navigator.connection says 'cellular': it waits
//                      for Wi-Fi); progress and the model's hash in sign-debug.txt ('embed loaded …')
//              off     settings.flowsOff holds 'v>e' (as 'v>l' for landmarks); no gesture switches it yet
//            near(key) gives the takes that look alike, nearest first – for Similar (where they appear: TODO).
// In / out:  seenOf(A, { load, stills }) → { fill(), near(key), state: { status, vectors, label, failed } }
// Depends:   6-compute/embed-native.js, 6-compute/embed.js, 6-compute/frames.js (stillsOf), 3-index/vectors.js, debug.js
// Test:      tests/ui.test.mjs ("seen")
// Limits:    the vectors live in this session only (where they are kept for good is open, TODO "6-compute") ·
//            Google names 70–175 ms a picture on 2026 phones, plus reading the pictures (≈ 20–100 ms each): ≈ 1–2 s a
//            take of 8 pictures (estimate) · one take at a time · sound and video are not given in (the model could).

import { idKey } from '../1-model/ids.js';
import { step as logStep } from './debug.js';

export const FLOW = 'v>e', BUDGET = 60;
const loadNative = async (opts) => (await import('../6-compute/embed-native.js')).loadNativeEmbed(opts);
const hasNative = async () => !!(await import('../6-compute/embed-native.js')).nativeEmbed();
const stillsOfBlob = async (blob) => (await import('../6-compute/frames.js')).stillsOf(blob);
const tableOf = async () => (await import('../3-index/vectors.js')).vectorsOf();
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/** This person's own takes with a visual, newest first: [{ key (of the :v), x (key of its first :x), path, words }]. */
export function ownVisuals(index, person) {
  const T = index.tables, out = [];
  for (const c of T.chains.values()) {
    if (c.from?.store && c.from.store !== 'own') continue;
    const defs = [...c.defs.values()], v = defs.find((d) => d.kind === 'v' && !d.echo && d.id);
    if (!v || (person && v.id.n !== person)) continue;
    const at = [...(T.sharingPoints?.get(v.id.u) ?? [])].find((p) => p.startsWith('own:'));
    if (!at) continue;
    const xs = defs.filter((d) => d.kind === 'x' && !d.echo && d.id), words = xs.flatMap((d) => T.strands?.get(idKey(d.id))?.words ?? []);
    out.push({ key: idKey(v.id), x: xs.length ? idKey(xs[0].id) : null, path: at.slice(4), words: words.join(' '), t: v.id.t ?? '' });
  }
  return out.sort((a, b) => (a.t < b.t ? 1 : a.t > b.t ? -1 : 0));
}

export function seenOf(A, { load = loadNative, native = hasNative, stills = stillsOfBlob, table = null, budget = BUDGET, net = () => globalThis.navigator?.connection?.type, wait = 30e3 } = {}) {
  const s = { status: 'off', engine: null, table, own: new Map(), words: new Map(), failed: new Set(), budget, filling: null, label: null };
  const on = () => !(A.settings?.flowsOff ?? []).includes(FLOW);
  const calm = () => A.st.rec === 'idle' && (globalThis.document?.visibilityState ?? 'visible') === 'visible';
  const vectors = async () => (s.table ??= await tableOf());

  async function engine() {
    if (s.engine) return s.engine;
    while (net() === 'cellular') { s.status = 'waiting for Wi-Fi'; await sleep(wait); }
    s.status = 'loading';
    const began = Date.now();
    let shown = 0;
    s.engine = await load({ onProgress: (share, total) => { if (share - shown >= 0.25) { shown = share; logStep('embed', `model ${Math.round(100 * share)} % of ${Math.round(total / 1048576)} MB`); } } });
    s.label = s.engine.label;
    logStep('embed', `loaded ${s.engine.label} · ${s.engine.backend} · hash ${s.engine.hash ?? '?'}`, null, Date.now() - began); // the whole hash: written once into EmbedPlugin.java
    return s.engine;
  }

  /** Vectors for this person's takes that have none yet, newest first. */
  function fill() {
    s.filling ??= (async () => {
      if (!on() || !(await native())) { s.status = on() ? 'no plugin' : 'off'; return; }
      for (const t of ownVisuals(A.index, A.person?.id ?? null)) {
        if (s.budget <= 0) break;
        if (s.own.has(t.key) || s.failed.has(t.key)) continue;
        while (!calm()) await sleep(300); // never while a take records
        s.budget -= 1;
        try {
          const e = await engine();
          s.status = 'computing';
          const began = Date.now(), pics = await stills(new Blob([await A.store.read(t.path)])), each = [];
          for (const p of pics) { while (!calm()) await sleep(300); each.push(await e.picture(p)); }
          const { middle, rowsOf } = await import('../6-compute/embed.js');
          const text = t.words ? await e.text(t.words) : null, visual = each.length ? [middle(each), ...each] : null;
          await (await vectors()).put(rowsOf({ label: e.label, keys: { v: t.key, x: text ? t.x : null }, vectors: { text, visual }, store: 'own' }));
          if (visual) s.own.set(t.key, visual[0]);
          if (text) s.words.set(t.key, text); // what the words mean, for the lagoon by words (similar-alike.js, 04.12.)
          logStep('embed', `take ${pics.length} pictures${text ? ' + words' : ''}`, null, Date.now() - began);
        } catch (err) { s.failed.add(t.key); console.warn('embed', err?.message ?? err); if (!s.engine) break; } // no engine: not again this session
      }
      s.status = s.engine ? 'done' : s.status;
    })().finally(() => { s.filling = null; });
    return s.filling;
  }

  /** The takes that look like this one (its whole, part 0), nearest first, without itself. → [{ key, score }] | null */
  async function near(key) {
    const v = s.own.get(key);
    if (!v || !s.label) return null;
    return (await (await vectors()).near(s.label, v, { limit: 200 })).filter((h) => h.key !== key && h.part === 0);
  }

  return { fill, near, vectorOf: (key) => s.own.get(key) ?? null, wordsOf: (key) => s.words.get(key) ?? null, get state() { return { status: s.status, vectors: s.own.size, label: s.label, failed: s.failed.size }; } };
}
