// live-words.js — in a direct connection my signing is read all the time and turned into words (01.12., user: „in der
//            Echtzeitverbindung soll dauerhaft … übersetzt werden von visuell zu Text … in Echtzeit die Gebärden erkannt
//            werden“).
//
// Purpose:   while a connection stands and my camera is on, about 6 pictures a second (EVERY_MS) go through the
//            landmarks engine (6-compute/holistic.js, the same as for a take and for the hand in the graph). The last
//            1.6 s (WINDOW_MS) are a movement; every 0.8 s (STEP_MS), when hands were seen in most of them and moved,
//            that movement becomes a vector (6-compute/motion.js) and its words (9-ui/motion.js wordsOf: the takes of
//            mine that move alike, weighed as my phone learned from my takes with a word). The surest word, when it
//            is a new one, goes to everyone in the connection (direct.js signed) – on their phone a dashed chip in
//            the upper field of Double. Nothing is kept: no take, no file, no picture leaves the phone this way.
//              segment(frames, t)  is there a sign in the last WINDOW_MS? (hands in ≥ 60 %, moved ≥ MOVED)
//              liveWords(A, …)     the loop; it starts when a connection opens and stops when none is left
// In / out:  segment(frames, now) → frames | null · liveWords(A, { video, load, every, step }) → { stop, state }
// Depends:   6-compute/holistic.js, 6-compute/motion.js, 9-ui/motion.js (wordsOf), 9-ui/direct.js (signed)
// Test:      tests/ui.test.mjs ("live words")
// Limits:    ≈ 6 pictures a second (30–100 ms each on a phone, the camera's other work beside it: battery and warmth
//            are the price) · a word comes ≈ 0.8–1.6 s after the sign · only signs my takes with a word know (≥ 6
//            takes, 2 a word) – without them nothing is sent · the same word twice in a row: sent again only after
//            2 s (AGAIN_MS) · one sign per window: sentences are cut in windows, not in signs.

import { motionVector } from '../6-compute/motion.js';

export const EVERY_MS = 160, WINDOW_MS = 1600, STEP_MS = 800, AGAIN_MS = 2000, MOVED = 0.6;
const loadEngine = async () => (await import('../6-compute/holistic.js')).loadHolistic();
const sleep = (ms) => new Promise((ok) => setTimeout(ok, ms));

/** The wrist of the hand that moves most, in shoulder widths. */
function travel(frames) {
  let best = 0;
  for (const side of ['right', 'left']) {
    let path = 0, prev = null;
    for (const f of frames) {
      const h = f[side], p = f.pose;
      if (!h) { prev = null; continue; }
      const sw = p ? Math.hypot(p[11 * 4] - p[12 * 4], p[11 * 4 + 1] - p[12 * 4 + 1]) || 0.25 : 0.25;
      const at = { x: h[0] / sw, y: h[1] / sw };
      if (prev) path += Math.hypot(at.x - prev.x, at.y - prev.y);
      prev = at;
    }
    best = Math.max(best, path);
  }
  return best;
}

/** The pictures of the last WINDOW_MS, when they hold a sign: hands in ≥ 60 % of them and moved ≥ MOVED shoulder widths. */
export function segment(frames, now, { window = WINDOW_MS, moved = MOVED } = {}) {
  const last = frames.filter((f) => f.t > now - window);
  if (last.length < 4) return null;
  const withHands = last.filter((f) => f.right || f.left).length;
  if (withHands < 0.6 * last.length) return null;
  return travel(last) >= moved ? last : null;
}

export function liveWords(A, { video = () => globalThis.document?.querySelector('#live'), load = loadEngine, every = EVERY_MS, step = STEP_MS, clock = () => performance.now() } = {}) {
  const s = { stopped: false, frames: [], sent: null, sentAt: 0, words: 0, signs: 0 };
  const on = () => !s.stopped && (A.direct?.open().length ?? 0) > 0 && A.st.strands?.v !== false;
  (async () => {
    let engine = null, lastStep = clock();
    try { engine = await load(); await engine.begin(); } catch (err) { console.warn('live words', err?.message ?? err); return; }
    const t0 = clock();
    while (on()) {
      const began = clock(), v = video();
      try {
        if (v?.videoWidth) {
          const t = Math.round(clock() - t0), f = await engine.detect(await createImageBitmap(v), t);
          if (f) { s.frames.push({ t, pose: f.pose, left: f.left, right: f.right }); while (s.frames.length && s.frames[0].t < t - WINDOW_MS) s.frames.shift(); }
          if (clock() - lastStep >= step) {
            lastStep = clock();
            const sign = segment(s.frames, t);
            if (sign) {
              s.signs += 1;
              const ws = await A.motion?.wordsOf?.(motionVector(sign)) ?? [];
              const top = ws[0];
              if (top && (top.word !== s.sent || clock() - s.sentAt > AGAIN_MS)) { s.sent = top.word; s.sentAt = clock(); s.words += 1; A.direct?.signed(ws.slice(0, 3)); }
            }
          }
        }
      } catch (err) { console.warn('live words', err?.message ?? err); }
      await sleep(Math.max(0, every - (clock() - began)));
    }
    engine?.close?.();
  })();
  return { stop: () => { s.stopped = true; }, get state() { return { frames: s.frames.length, signs: s.signs, words: s.words, sent: s.sent }; } };
}
