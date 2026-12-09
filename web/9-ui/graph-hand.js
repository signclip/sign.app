// graph-hand.js — the graph turned without touching it (28.11., user: "oder durch anderes wie Audio oder visuell –
//            Hand, Hände, die eine Drehung aufzeigen").
//
// Purpose:   two ways, both only while the graph is shown:
//              a hand    the camera sees a hand (MediaPipe Holistic, 6-compute/holistic.js, the same engine as for the
//                        landmarks of a take): turning the hand like a knob turns the graph round the line of sight
//                        (roll); turning the palm to the left or right turns it round the upright (yaw); a hand moved
//                        fast to one side = the next face. Switched with ✋ in the graph's corner; about 6 pictures a
//                        second, so the phone keeps cool.
//              a word    held on the empty graph: 2.5 s of sound, Whisper (5-take) – "Zeit", "Ort", "wer",
//                        "Buchstaben", "Reihenfolge" bring that axis to the front, "links", "rechts", "oben", "unten"
//                        turn by a quarter, "zurück" = the first view. Only when Whisper is on (the audio arc on the
//                        context arc); else the line under says so.
// In / out:  angles(hand) → { roll, yaw } (degrees) · handTurn(before, now, turn) → turn or null · commandOf(words, axes) →
//            { turn } | { face } | null · watchHand(A, …) → { stop } (the live loop)
// Depends:   graph-space.js (snap); 6-compute/holistic.js and 5-take for the live parts
// Test:      tests/ui.test.mjs ("turned without touching …")
// Limits:    a hand = 21 points; below 8° nothing turns (a trembling hand) · ≤ 6 pictures a second (EVERY_MS 160) · the
//            engine loads once (≈ 8 MB, from lib/mediapipe) · a word: 2.5 s, Whisper small (≈ 1–3 s on a phone, estimate)
//            · on no phone checked.

import { snap } from './graph-space.js';

export const DEAD = 8, EVERY_MS = 160, LISTEN_MS = 2500;
const deg = (r) => (r * 180) / Math.PI;
const wrap = (d) => ((d + 540) % 360) - 180;

/** The hand's own angles: roll = the line wrist → middle finger's root in the picture, yaw = how the palm faces left/right. */
export function angles(hand) {
  if (!hand || hand.length < 63) return null;
  const p = (i) => ({ x: hand[i * 3], y: hand[i * 3 + 1], z: hand[i * 3 + 2] });
  const w = p(0), m = p(9), i5 = p(5), i17 = p(17);
  const roll = deg(Math.atan2(m.x - w.x, -(m.y - w.y))); // upright hand = 0
  const a = { x: i5.x - w.x, y: i5.y - w.y, z: i5.z - w.z }, b = { x: i17.x - w.x, y: i17.y - w.y, z: i17.z - w.z };
  const n = { x: a.y * b.z - a.z * b.y, z: a.x * b.y - a.y * b.x }; // the palm's normal (its sideways and depth parts)
  return { roll, yaw: deg(Math.atan2(n.x, Math.abs(n.z) || 1e-6)), at: { x: w.x, y: w.y } };
}

/** From the hand before to the hand now: the turn follows (below DEAD degrees: nothing). → turn or null */
export function handTurn(before, now, turn) {
  const a = angles(before), b = angles(now);
  if (!a || !b) return null;
  const dRoll = wrap(b.roll - a.roll), dYaw = wrap(b.yaw - a.yaw), moved = b.at.x - a.at.x;
  if (Math.abs(moved) > 0.18) return snap(turn, moved < 0 ? 1 : -1); // moved fast across a fifth of the picture: the next face
  if (Math.abs(dRoll) < DEAD && Math.abs(dYaw) < DEAD) return null;
  return { ...turn, roll: (turn.roll ?? 0) - (Math.abs(dRoll) >= DEAD ? dRoll : 0), yaw: (turn.yaw ?? 0) + (Math.abs(dYaw) >= DEAD ? dYaw : 0) };
}

const SAY = { date: ['zeit', 'datum', 'time', 'date'], dune: ['ort', 'karte', 'where'], who: ['wer', 'who', 'leute'], initial: ['buchstaben', 'buchstabe', 'anfang', 'letters'], template: ['reihenfolge', 'folge', 'order'] };
const TURNS = { links: [-90, 0], left: [-90, 0], rechts: [90, 0], right: [90, 0], oben: [0, 90], up: [0, 90], unten: [0, -90], down: [0, -90] };
/** What was said, as a turn: an axis to the front, a quarter turn, or back. axes: the graph's axes in their order. */
export function commandOf(words, axes = [], turn = { yaw: 0, pitch: 0, roll: 0 }) {
  const said = (Array.isArray(words) ? words : String(words).split(/\s+/)).map((w) => String(w).toLocaleLowerCase('de').replace(/[^\p{L}]/gu, ''));
  if (said.some((w) => w === 'zurück' || w === 'back')) return { turn: { yaw: -22, pitch: 14, roll: 0 } };
  for (const w of said) if (TURNS[w]) return { turn: { ...turn, yaw: (turn.yaw ?? 0) + TURNS[w][0], pitch: Math.max(-90, Math.min(90, (turn.pitch ?? 0) + TURNS[w][1])) } };
  for (const w of said) {
    const by = Object.keys(SAY).find((k) => SAY[k].includes(w));
    const d = by ? axes.findIndex((x) => x.by === by) : -1;
    if (d === 0) return { turn: { yaw: 0, pitch: 0, roll: 0 } }; // across, in front
    if (d === 1) return { turn: { yaw: 0, pitch: 0, roll: 90 } }; // its axis laid across
    if (d === 2) return { turn: { yaw: -90, pitch: 0, roll: 0 } }; // the depth turned to the front
  }
  return null;
}

/**
 * The live loop: every EVERY_MS a picture of the camera to the engine, the hand's change turns the graph.
 * video: the live camera element · load: loadHolistic · onTurn(turn) · now(): the graph's turn · on(): still wanted?
 */
export function watchHand({ video, load, onTurn, now, on }) {
  let engine = null, before = null, stopped = false, t0 = performance.now();
  (async () => {
    try { engine = await load(); await engine.begin(); } catch (err) { console.warn('hand', err); return; }
    while (!stopped && on()) {
      const began = performance.now();
      try {
        if (video?.videoWidth) {
          const frame = await engine.detect(await createImageBitmap(video), Math.round(performance.now() - t0));
          const hand = frame?.right ?? frame?.left ?? null;
          if (hand && before) { const t = handTurn(before, hand, now()); if (t) onTurn(t); }
          before = hand;
        }
      } catch (err) { console.warn('hand', err); }
      await new Promise((ok) => setTimeout(ok, Math.max(0, EVERY_MS - (performance.now() - began))));
    }
    engine?.close?.();
  })();
  return { stop: () => { stopped = true; } };
}
