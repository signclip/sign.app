// cuts-music.js — how one's own takes are cut and what music they carry, as vectors on this device (04.12., user:
//            „wie das Video geschnitten ist … zoomen, Schnitte, zur Seite wischen, Blur“ · „speziell für Musik …
//            Social-Media-Inhalte finden, die von Musik … similar“).
//
// Purpose:   for this person's takes on this device (as seen.js finds them, newest first, ≤ BUDGET a session):
//              cuts     small grey pictures of the :v (≈ 10 a second) → 6-compute/cuts.js – into the vectors table
//              music    the sound of the take's :a, else of its :v (a video from outside carries its sound inside)
//                       → 6-compute/music.js – into the vectors table; with the first one the Weite of Ton (a)
//                       acts (similar-range.js readyNow)
//              near     near(key, 'cuts' | 'music') → the takes cut alike / with alike music, nearest first
//              sound    focus(step): the Weite of Ton set to step – A.data.sound, as motion.js does for the picture
//            Never while a take records or the app is not seen; between two takes it waits. Works in the browser
//            and in the APK alike (no model).
//              off      settings.flowsOff holds 'v>c' (cuts) or 'a>m' (music)
// In / out:  cutsMusicOf(A, { grays, sound, table }) → { fill(), near(key, kind), focus(step), state }
// Depends:   6-compute/cuts.js, 6-compute/music.js, 9-ui/seen.js (ownVisuals), 3-index/vectors.js, debug.js
// Test:      tests/ui.test.mjs ("cuts and music")
// Limits:    the vectors stay in the index on this device (its SQLite, 10.12.; memory where it cannot open) – read back at the start ·
//            ≤ BUDGET = 40 takes a session · a take: reading ≈ 10 pictures a second of it (a 30 s video ≈ 300 seeks,
//            ≈ 5–15 s on a phone, estimate) and its sound (≈ 0.2–0.5 s) · only one's own takes: another's takes get
//            theirs on her device.

import { idKey } from '../1-model/ids.js';
import { ownVisuals } from './seen.js';
import { step as logStep } from './debug.js';
import { readyNow } from './similar-range.js';

export const BUDGET = 40, CUTS_FLOW = 'v>c', MUSIC_FLOW = 'a>m';
const grayFrames = async (blob) => (await import('../6-compute/cuts.js')).graysOf(blob);
const soundFrom = async (blob) => (await import('../6-compute/music.js')).soundOf(blob);
const tableOf = async (db = null) => (await import('../3-index/vectors.js')).vectorsOf(db);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/** The own :a of a take's chain (its path), when it has one. */
function soundPath(index, vKey) {
  const T = index.tables;
  for (const c of T.chains.values()) {
    const defs = [...c.defs.values()];
    if (!defs.some((d) => d.kind === 'v' && d.id && idKey(d.id) === vKey)) continue;
    const a = defs.find((d) => d.kind === 'a' && !d.echo && d.id);
    const at = a ? [...(T.sharingPoints?.get(a.id.u) ?? [])].find((p) => p.startsWith('own:')) : null;
    return at ? at.slice(4) : null;
  }
  return null;
}

export function cutsMusicOf(A, { grays = grayFrames, sound = soundFrom, table = null, budget = BUDGET } = {}) {
  const s = { table, cuts: new Map(), music: new Map(), failed: new Set(), budget, filling: null, label: { cuts: null, music: null } };
  const off = (f) => (A.settings?.flowsOff ?? []).includes(f);
  const calm = () => A.st.rec === 'idle' && (globalThis.document?.visibilityState ?? 'visible') === 'visible';
  // in the index on this device (10.12., user: „der Ton auch im Index“): the device's SQLite when it opens (≤ 15 s), else memory
  const vectors = async () => (s.table ??= await tableOf(A.dbReady ? await Promise.race([A.dbReady, sleep(15000).then(() => null)]) : null));
  /** What this device computed before: read back once, so a take is measured once and its sound stays known (10.12.). */
  async function known(CUTS, MUSIC) {
    if (s.loaded) return;
    s.loaded = true;
    const t = await vectors();
    for (const [kind, echo] of [['cuts', CUTS], ['music', MUSIC]]) for (const r of await t.every?.(echo) ?? []) if (!s[kind].has(r.key)) s[kind].set(r.key, Array.from(r.fine));
    if (s.music.size) readyNow('a', true);
  }

  function fill() {
    s.filling ??= (async () => {
      const { cutsVector, METHOD: CUTS } = await import('../6-compute/cuts.js');
      const { musicVector, METHOD: MUSIC } = await import('../6-compute/music.js');
      s.label = { cuts: CUTS, music: MUSIC };
      await known(CUTS, MUSIC);
      for (const t of ownVisuals(A.index, A.person?.id ?? null)) {
        if (s.budget <= 0) break;
        const needCuts = !off(CUTS_FLOW) && !s.cuts.has(t.key), needMusic = !off(MUSIC_FLOW) && !s.music.has(t.key);
        if ((!needCuts && !needMusic) || s.failed.has(t.key)) continue;
        while (!calm()) await sleep(300); // never while a take records
        s.budget -= 1;
        const began = Date.now(), did = [];
        try {
          if (needCuts) {
            const g = await grays(new Blob([await A.store.read(t.path)]));
            const v = cutsVector(g.grays, g);
            if (v) { await (await vectors()).put([{ key: t.key, part: 0, echo: CUTS, store: 'own', vector: v }]); s.cuts.set(t.key, v); did.push('cuts'); }
          }
          if (needMusic) {
            const path = soundPath(A.index, t.key) ?? t.path, snd = await sound(new Blob([await A.store.read(path)]));
            const v = musicVector(snd.samples, snd.rate);
            if (v) { await (await vectors()).put([{ key: t.key, part: 0, echo: MUSIC, store: 'own', vector: v }]); s.music.set(t.key, v); did.push('music'); readyNow('a', true); }
          }
          if (did.length) logStep('cuts-music', `take ${did.join(' + ')}`, null, Date.now() - began);
        } catch (err) { s.failed.add(t.key); console.warn('cuts-music', err?.message ?? err); }
      }
    })().finally(() => { s.filling = null; });
    return s.filling;
  }

  /** The takes cut alike or with alike music, nearest first, without itself. → [{ key, score }] | null */
  async function near(key, kind) {
    const v = s[kind]?.get(key), label = s.label[kind];
    if (!v || !label) return null;
    return (await (await vectors()).near(label, v, { limit: 200 })).filter((h) => h.key !== key);
  }

  /** The Weite of Ton set to step (0 = off): the takes with alike music for the take in the button → A.data.sound. */
  async function focus(step) {
    if (!step) { A.data.sound = null; return null; }
    const key = A.motion?.focusKey?.() ?? null, hits = key ? await near(key, 'music') : null;
    A.data.sound = hits ? { key, step, keys: new Map([...hits.map((h) => [h.key, h.score]), [key, 1]]) } : { key, step, keys: null };
    return A.data.sound;
  }

  return { fill, near, focus, musicOf: (key) => s.music.get(key) ?? null, get state() { return { cuts: s.cuts.size, music: s.music.size, failed: s.failed.size, left: s.budget }; } };
}
