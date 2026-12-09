// motion.js — the Weite for the picture (◖ v): Similar narrowed by how alike the movement is (28.11., Beyond · Rechnen).
//
// Purpose:   until 28.11. the senses v (picture) and a (sound) of the Weite were drawn pale and did nothing
//            (similar-range.js READY): there was no model. Now the device computes the landmarks :~l of its takes
//            (computed.js); from them 6-compute/motion.js makes one vector per take. Here:
//              fill    the takes with landmarks get their vector, one after another, the newest first, only while
//                      nothing records (their :~l is read from where it lies; ≈ 0.85 MB per 4 s take)
//              ready   with the first vector the sense v is no longer pale (readyNow('v'))
//              focus   when the Weite of v is set (1 same · 2 similar · 3 far) and the take in the button has a vector,
//                      the nearest takes are asked (vectors.js near) and kept in A.data.motion = { key, step, keys }
//                      – similar-flow.js orders by it, nearest first, and every take fades by how alike it moves
//                      (29.11., user: „visuelle, Audio-similar durch modeling von direkt langsam abfaden“): the take
//                      itself 1, the step's likeness and below = the faintest (30 %), between them linear; no take is
//                      left out any more (user: „alle verfügbaren Takes“)
//              seen    a take without hands in any picture (no movement vector): the takes that look alike – what
//                      EmbeddingGemma 2 sees on the phone (seen.js, 01.12., user: „bei eigenen erscheint similar als
//                      visuell“); the same steps, measured on no real take yet
//              learn   what counts how much – which hand, its path, shape or where – is learned from this person's
//                      takes that carry a written word (30.11., 6-compute/weigh.js): anew whenever those change,
//                      used only when the nearest take is then more often one of the same word; the device asks
//                      with these six weights, the vectors stay as they are. What it learned stands in
//                      sign-debug.txt ('motion learned …') and in state.learned
//              time    (04.12., user: „mehrere Takes vergleichen, Zeitanpassung DTW“) beside each vector a track of 32
//                      as many moments as the take has (6-compute/dtw.js, from the same wavelet read once): the hits of
//                      the vectors within the Weite, all of them, are ordered anew by DTW – used only when this
//                      person's takes with a word show it finds the same word first at least as often (retime,
//                      measured with the weights, until RETIME_MS); per word with ≥ 2 takes a template from all of
//                      them (byTemplates: the words whose template moves most like a take) – no fixed count (04.12.)
//              words   visual → text at its simplest: the words of the takes that move the same (step 1), else
//                      similar (2), else far (3), as shares (5 of them) – of every take this device reads; no
//                      gesture shows them yet · wordsOf(v): the same for a movement that is no take – the camera
//                      in a direct connection, read all the time (swell-words.js, 01.12.)
// Depends:   6-compute/motion.js, 6-compute/dtw.js, 6-compute/mimic.js, 6-compute/weigh.js, 6-compute/landmarks.js, 3-index/vectors.js, similar-range.js, debug.js
// Test:      tests/ui.test.mjs ("motion": index, store and vectors in memory)
// Limits:    where the fade reaches the faintest per step: same 0.85, similar 0.7, far 0.5 (alike: 1 = the same direction) ·
//            ≤ 1,000 nearest get a likeness (vectors.js near: the best 1,000 by bits, then the angle), the rest count 0
//            · vectors in memory only (32 + 256 B each; 20,000 takes ≈ 6 MB), made anew after a restart, ≤ 200 per
//            session (≈ 200 × 0.85 MB read once) · explainable, trained only in six weights: a take is near one of the
//            same form and path of the hands, not yet of the same meaning · the weights apply to the vectors this
//            device made in this session (≤ 200); learning ≈ 50 ms for 200 takes (a phone 3–5 ×), never while a take records ·
//            mimic (02.12.): from the same wavelet read once, a second vector of face, head and upper body (6-compute/mimic.js,
//            echo 'mimic 1', 384 B fine + 48 B bits); kept beside, asked by Similar's map (mimicOf), not yet by the Weite ·
//            time: tracks in memory only (128 B a moment, a take of 3 s ≈ 6 KB, 200 ≈ 1.2 MB); ordering 1,000 hits anew
//            ≈ 0.1 s (a phone 3–5 ×); measuring stops after 1 s once after learning; the camera's live words stay by
//            the vectors.

import { motionVector, motionTrack, doneLandmarks, METHOD } from '../6-compute/motion.js';
import { jumpVector, METHOD as JUMP } from '../6-compute/jump.js';
import { reranked, averaged, distance, likenessOf } from '../6-compute/dtw.js';
import { mimicVector, METHOD as MIMIC } from '../6-compute/mimic.js';
import { labelsOf, learn, weigh, likeness, wordsNear, NAMES } from '../6-compute/weigh.js';
import { readLandmarks } from '../6-compute/landmarks.js';
import { vectorsOf } from '../3-index/vectors.js';
import { readyNow } from './similar-range.js';
import { idKey } from '../1-model/ids.js';
import { step as logStep } from './debug.js';

export const FLOOR = Object.freeze({ 1: 0.85, 2: 0.7, 3: 0.5 });
const MOST = 1000, BUDGET = 200, LEAST_ASKED = 6, RETIME_MS = 1000; // RETIME_MS: measuring the time fitted stops by time, not by a count (user 04.12.)

export function motionOf(A, { table = null, read = readLandmarks, budget = BUDGET } = {}) {
  const s = { table, own: new Map(), jump: new Map(), face: new Map(), track: new Map(), timed: false, timedBy: null, templates: new Map(), done: new Set(), failed: new Set(), filling: null, asking: null, budget, learned: null, learnedFrom: '' };
  const calm = () => A.st.rec === 'idle';
  const vectors = async () => (s.table ??= await vectorsOf());
  const storeOf = (name) => (A.sources ?? []).find((x) => x.name === name)?.store ?? (name === 'own' ? A.store : null);

  /** The vectors of every take with landmarks that has none yet. */
  function fill() {
    s.filling ??= (async () => {
      const t = await vectors();
      for (const d of doneLandmarks(A.index)) {
        if (s.budget <= 0) break;
        if (s.done.has(d.key) || s.failed.has(d.key)) continue;
        while (!calm()) await new Promise((r) => setTimeout(r, 300)); // never while a take records
        const store = storeOf(d.l.store);
        if (!store) { s.failed.add(d.key); continue; }
        s.budget -= 1;
        try {
          const wavelet = await read(await store.read(d.l.path)), frames = wavelet.frames, kept = wavelet.vectors ?? {}; // the movement as the landmarks wavelet holds it (04.12.), else computed here
          const v = kept[METHOD] ?? motionVector(frames), b = kept[JUMP] ?? jumpVector(frames), m = mimicVector(frames);
          if (b) { await t.put([{ key: d.key, part: 0, echo: JUMP, store: d.l.store, vector: b }]); s.jump.set(d.key, b); }
          if (m) { await t.put([{ key: d.key, part: 0, echo: MIMIC, store: d.l.store, vector: m }]); s.face.set(d.key, m); } // the face, head and body beside it (6-compute/mimic.js, 02.12.): also without hands
          if (!v) { s.failed.add(d.key); continue; } // no hand in it: no movement vector
          await t.put([{ key: d.key, part: 0, echo: METHOD, store: d.l.store, vector: v }]);
          s.own.set(d.key, v); s.done.add(d.key);
          const tr = motionTrack(frames); if (tr) s.track.set(d.key, tr); // the same moments, 32 of them, for the time fitted (dtw.js, 04.12.)
          if (s.done.size === 1) { readyNow('v', true); A.paint?.(); }
        } catch (err) { s.failed.add(d.key); console.warn('motion', err?.message ?? err); }
      }
      while (!calm()) await new Promise((r) => setTimeout(r, 300));
      try { relearn(); } catch (err) { console.warn('motion', err?.message ?? err); } // learning never stops the vectors
    })().finally(() => { s.filling = null; });
    return s.filling;
  }

  /** What counts how much (weigh.js), learned anew when this person's takes with a word and a vector have changed. */
  function relearn() {
    const labels = labelsOf(A.index, { whose: A.person?.id ?? null });
    const examples = [...s.own].filter(([key]) => labels.has(key)).map(([key, v]) => ({ key, v, words: labels.get(key) }));
    const from = examples.map((e) => `${e.key} ${e.words.join(' ')}`).join('|');
    if (from === s.learnedFrom) return s.learned;
    s.learnedFrom = from;
    const start = Date.now(), r = learn(examples), pc = (x) => `${Math.round(100 * x)} %`;
    s.learned = r.weights ? { weights: r.used ? r.weights : null, fitted: r.weights, takes: r.takes, words: r.words, before: r.before, after: r.after } : null;
    try { retime(examples); } catch (err) { console.warn('motion', err?.message ?? err); }
    if (r.weights) logStep('motion', `learned ${r.takes} takes ${r.words} words · first ${pc(r.before.first)} → ${pc(r.after.first)} · of 5 ${pc(r.before.among)} → ${pc(r.after.among)} · ${r.used ? '' : 'not used: '}${NAMES.map((n, k) => `${n} ${r.weights[k]}`).join(', ')}`, null, Date.now() - start);
    return s.learned;
  }

  /**
   * The time fitted (dtw.js, 04.12.): whether ordering the Weite anew by DTW finds a take of the same word first at least
   * as often as the vectors alone (the takes with a word asked against the others, newest first, until RETIME_MS) – only
   * then it is used; and per word with ≥ 2 such takes a template from all of them (DBA).
   */
  function retime(examples) {
    const timed = examples.filter((e) => s.track.has(e.key)), w = s.learned?.weights ?? null, q = (v) => (w ? weigh(v, w) : v);
    s.templates = new Map();
    for (const word of new Set(timed.flatMap((e) => e.words))) {
      const of = timed.filter((e) => e.words.includes(word)).map((e) => s.track.get(e.key));
      if (of.length >= 2) s.templates.set(word, averaged(of));
    }
    const same = (a, b) => a.words.some((x) => b.words.includes(x)), until = Date.now() + RETIME_MS;
    let before = 0, after = 0, n = 0;
    for (const e of timed) {
      if (Date.now() > until) break;
      const hits = withinWeite(timed.filter((o) => o !== e).map((o) => ({ key: o.key, o, score: likeness(q(e.v), q(o.v)) })).sort((a, b) => b.score - a.score));
      if (!hits.some((h) => same(e, h.o))) continue;
      n += 1; before += same(e, hits[0].o) ? 1 : 0;
      after += same(e, reranked(hits, (k) => s.track.get(k), s.track.get(e.key))[0].o) ? 1 : 0;
    }
    s.timed = n >= LEAST_ASKED && after >= before;
    s.timedBy = n ? { asked: n, before: before / n, after: after / n, templates: s.templates.size } : null;
    if (n) logStep('motion', `time fitted ${n} takes · first ${Math.round((100 * before) / n)} % → ${Math.round((100 * after) / n)} % · ${s.timed ? 'used' : 'not used'} · ${s.templates.size} templates`);
  }

  /** The hits that the Weite shows (down to its faintest, FLOOR 3), best first. */
  const withinWeite = (hits) => hits.filter((h) => h.score >= FLOOR[3]);

  /** The words whose template moves most like a take, by the time fitted → [{ word, time 0…1 }], best first. */
  function byTemplates(key) {
    const t = s.track.get(key);
    return t ? [...s.templates].map(([word, tpl]) => ({ word, time: likenessOf(distance(t, tpl)) })).sort((a, b) => b.time - a.time) : [];
  }

  /** The nearest takes of a take this device has a vector for (without itself): asked from the table, then weighed. */
  async function nearest(key) {
    const v = s.own.get(key);
    if (!v) return null;
    const hits = await nearestTo(v, key);
    if (!s.timed || !s.track.has(key)) return hits;
    const near = withinWeite(hits);
    return [...reranked(near, (k) => s.track.get(k) ?? null, s.track.get(key)), ...hits.slice(near.length)]; // the Weite, all of it, by the time fitted, where it helped (retime)
  }

  /** The nearest takes of any movement vector (a take's, or the last 1.6 s of the camera), weighed as learned. */
  async function nearestTo(v, without = null) {
    const hits = (await (await vectors()).near(METHOD, v, { limit: MOST })).filter((h) => h.key !== without);
    const w = s.learned?.weights;
    if (!w) return hits;
    const q = weigh(v, w);
    return hits.map((h) => (s.own.has(h.key) ? { ...h, score: likeness(q, weigh(s.own.get(h.key), w)) } : h)).sort((a, b) => b.score - a.score);
  }

  /** Visual → text for a movement that is no take (swell-words.js: the last 1.6 s of the camera) → [{ word, share, step }]. */
  async function wordsOf(v) {
    return v ? wordsNear(await nearestTo(v), labelsOf(A.index), { floors: [FLOOR[1], FLOOR[2], FLOOR[3]] }) : [];
  }

  /** Visual → text at its simplest: the words of the takes that move the same, else similar, else far → [{ word, share, step }], at most 5; [] when nothing is known. */
  async function words(key = focusKey()) {
    const hits = key ? await nearest(key) : null;
    return hits ? wordsNear(hits, labelsOf(A.index), { floors: [FLOOR[1], FLOOR[2], FLOOR[3]] }) : [];
  }

  /** The :v key of the take in the button (an earlier one on the line, else the last kept). */
  function focusKey() {
    const line = A.st.lines?.at?.(-1), take = line?.takes?.[Math.min(A.st.at ?? 0, (line?.takes?.length ?? 1) - 1)];
    if (!take) return null;
    const chain = [...A.index.tables.chains.values()].find((c) => c.from?.path === take.id || c.key === take.id) ?? null;
    const v = chain ? [...chain.defs.values()].find((d) => d.kind === 'v' && !d.echo && d.id) : null;
    return v ? idKey(v.id) : null;
  }

  /**
   * How alike other takes look, in every sense the device knows for this take (04.12., user: wie jemand sich bewegt,
   * wie geschnitten ist): the hands (motion), the whole body, jump (jump.js), the cutting (cuts-music.js) and what is seen
   * (seen.js). A take's likeness = the mean of the senses both takes have. → [{ key, score }] nearest first | null
   */
  async function together(key) {
    const jump = s.jump.get(key);
    const lists = [await nearest(key), jump ? (await (await vectors()).near(JUMP, jump, { limit: MOST })).filter((h) => h.key !== key) : null, await A.cutsMusic?.near?.(key, 'cuts'), await A.seen?.near?.(key)].filter((l) => l?.length);
    if (!lists.length) return null;
    const all = new Map();
    for (const l of lists) for (const h of l) (all.get(h.key) ?? all.set(h.key, []).get(h.key)).push(h.score);
    return [...all].map(([k, xs]) => ({ key: k, score: xs.reduce((a, b) => a + b, 0) / xs.length })).sort((a, b) => b.score - a.score);
  }

  /** The Weite of v set to step (0 = off): the nearest takes for the take in the button, into A.data.motion. */
  async function focus(step) {
    if (!step) { A.data.motion = null; return null; }
    const key = focusKey(), hits = key ? await together(key) : null; // every likeness: the step says where the fade ends, it leaves nothing out
    if (!hits) { A.data.motion = { key, step, keys: null }; return null; } // no movement known for it: nothing narrows
    A.data.motion = { key, step, keys: new Map([...hits.map((h) => [h.key, h.score]), [key, 1]]) };
    return A.data.motion;
  }

  return {
    fill, focus, focusKey, words, wordsOf, byTemplates,
    vectorOf: (key) => s.own.get(key) ?? null, // for Similar laid by likeness (similar-alike.js, 02.12.)
    mimicOf: (key) => s.face.get(key) ?? null, // face, head, upper body (6-compute/mimic.js): Similar's map takes both
    get state() { return { vectors: s.done.size, left: s.budget, failed: s.failed.size, learned: s.learned, tracks: s.track.size, timed: s.timed, timedBy: s.timedBy }; },
  };
}

/**
 * The entries of Similar by the Weite of v (similar-flow.js): all of them, the nearest movement first, each with near ×
 * how alike it moves (0 at the step's likeness and below: the faintest); nothing changes while no vector is known for
 * the take in the button. entries: [{ chain, near? }] · motion: A.data.motion
 */
export function withinMotion(entries, motion) {
  if (!motion?.keys) return entries;
  const floor = FLOOR[motion.step] ?? FLOOR[3];
  const scoreOf = (e) => Math.max(0, ...[...(e.chain?.defs?.values() ?? [])].filter((d) => d.kind === 'v' && !d.echo && d.id).map((d) => motion.keys.get(idKey(d.id)) ?? 0));
  return entries.map((e) => ({ e, k: scoreOf(e) })).sort((a, b) => b.k - a.k).map(({ e, k }) => {
    const moved = Math.max(0, Math.min(1, (k - floor) / (1 - floor))); // the step's likeness and below = 0
    e.near = (e.near ?? 1) * moved;
    return e;
  });
}
