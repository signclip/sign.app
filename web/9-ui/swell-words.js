// swell-words.js — in a direct connection my signing is read all the time and each sign becomes a word (01.12., user:
//            „in der Echtzeitverbindung soll dauerhaft … übersetzt werden von visuell zu Text“; 04.12.: „statt einer
//            festen Grenze … die Gesten als einzelne Abschnitte betrachten“ · „mach es anpassbar“).
//
// Purpose:   while a connection stands and my camera is on, a picture every `swell.every` ms (160 ≈ 6 a second) goes
//            through the landmarks engine (6-compute/holistic.js, as for a take and the hand in the graph). How fast
//            the hands move (in shoulder widths a second) cuts the stream into signs:
//              begins   the hands move faster than START for two pictures in a row (the picture before is taken too)
//              ends     they are at rest (slower than REST) or gone for `swell.rest` ms – only then: no longest sign
//                       (04.12., user: „die Einstellung der längsten Gebärde aufheben“)
//              read     a sign of ≥ 0.3 s and ≥ 4 pictures becomes a vector (6-compute/motion.js) and its words
//                       (9-ui/motion.js wordsOf: my takes that move alike, weighed as my phone learned from my takes
//                       with a word); its surest word goes to everyone in the connection (direct.js signed) – on
//                       their phone a dashed chip in the upper field of Double. Each sign once.
//            Nothing is kept: no take, no wavelet, no picture leaves the phone this way (the picture of the connection
//            itself goes as video, as before).
//              cutter(opts)     the cutting alone: push(frame) → a finished sign (its pictures) or null
//              swellWords(A, …)  the loop; it starts when a connection opens and stops when none is left
// In / out:  speedOf(a, b) → shoulder widths a second · cutter({ rest }) → { push(frame), state } ·
//            swellWords(A, { video, load, every, clock }) → { stop, state }
// Depends:   6-compute/holistic.js, 6-compute/motion.js, 9-ui/motion.js (wordsOf), 9-ui/direct.js (signed),
//            1-model/limits.js (swell.every, swell.rest)
// Test:      tests/ui.test.mjs ("swell words")
// Limits:    START 1.2 and REST 0.5 shoulder widths a second (chosen, not measured on real signing) · signs that flow
//            into each other without a rest are read as one, however long (hands that never rest: ≈ 1 KB a picture,
//            6 a second ≈ 22 MB an hour, held until they rest) · a
//            word comes `swell.rest` (250 ms) after the hands rest, plus the reading (≈ 30–100 ms) · only signs my
//            takes with a word know (≥ 6 takes, 2 a word) – without them nothing is sent · ≈ 6 pictures a second cost
//            battery and warmth (not measured).

import { motionVector } from '../6-compute/motion.js';
import { limit } from '../1-model/limits.js';

export const START = 1.2, REST = 0.5, SHORTEST = 300;
const loadEngine = async () => (await import('../6-compute/holistic.js')).loadHolistic();
const sleep = (ms) => new Promise((ok) => setTimeout(ok, ms));
const sw = (p) => (p ? Math.hypot(p[11 * 4] - p[12 * 4], p[11 * 4 + 1] - p[12 * 4 + 1]) || 0.25 : 0.25);

/** How fast the faster hand moves from picture a to b: wrist and index tip, in shoulder widths a second (0 without hands). */
export function speedOf(a, b) {
  const dt = (b.t - a.t) / 1000;
  if (!(dt > 0)) return 0;
  let best = 0;
  for (const side of ['right', 'left']) {
    const p = a[side], q = b[side];
    if (!p || !q) continue;
    const d = Math.max(Math.hypot(q[0] - p[0], q[1] - p[1]), Math.hypot(q[24] - p[24], q[25] - p[25])); // wrist (0), index tip (8)
    best = Math.max(best, d / sw(b.pose) / dt);
  }
  return best;
}

/** Cuts a stream of pictures into signs. push(frame) → the pictures of a sign that just ended, else null. */
export function cutter({ rest = () => limit('swell.rest') } = {}) {
  const s = { prev: null, before: null, fast: 0, sign: null, still: null };
  function push(f) {
    const hands = Boolean(f.right || f.left), v = s.prev && hands ? speedOf(s.prev, f) : 0;
    let done = null;
    if (!s.sign) {
      s.fast = v > START ? s.fast + 1 : 0;
      if (s.fast >= 2) { s.sign = [s.before, s.prev, f].filter(Boolean); s.still = null; } // the picture before the move belongs to it
    } else {
      s.sign.push(f);
      if (!hands || v < REST) s.still ??= f.t; else s.still = null;
      if (s.still !== null && f.t - s.still >= rest()) {
        const pics = s.still !== null ? s.sign.filter((x) => x.t <= s.still) : s.sign; // without the rest after it
        if (pics.length >= 4 && pics.at(-1).t - pics[0].t >= SHORTEST) done = pics;
        s.sign = null; s.fast = 0; s.still = null;
      }
    }
    s.before = s.prev; s.prev = f;
    return done;
  }
  return { push, get state() { return { signing: Boolean(s.sign), pictures: s.sign?.length ?? 0 }; } };
}

export function swellWords(A, { video = () => globalThis.document?.querySelector('#live'), load = loadEngine, every = () => limit('swell.every'), clock = () => performance.now(), cut = cutter() } = {}) {
  const s = { stopped: false, signs: 0, words: 0, sent: null };
  const on = () => !s.stopped && (A.direct?.open().length ?? 0) > 0 && A.st.strands?.v !== false;
  (async () => {
    let engine = null;
    try { engine = await load(); await engine.begin(); } catch (err) { console.warn('swell words', err?.message ?? err); return; }
    const t0 = clock();
    while (on()) {
      const began = clock(), v = video();
      try {
        if (v?.videoWidth) {
          const t = Math.round(clock() - t0), f = await engine.detect(await createImageBitmap(v), t);
          const sign = f ? cut.push({ t, pose: f.pose, left: f.left, right: f.right }) : null;
          if (sign) {
            s.signs += 1;
            const ws = (await A.motion?.wordsOf?.(motionVector(sign))) ?? [];
            if (ws[0]) { s.words += 1; s.sent = ws[0].word; A.direct?.signed(ws.slice(0, 3)); }
          }
        }
      } catch (err) { console.warn('swell words', err?.message ?? err); }
      await sleep(Math.max(0, every() - (clock() - began)));
    }
    engine?.close?.();
  })();
  return { stop: () => { s.stopped = true; }, get state() { return { signs: s.signs, words: s.words, sent: s.sent, ...cut.state }; } };
}
