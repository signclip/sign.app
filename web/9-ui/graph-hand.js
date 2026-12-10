// graph-hand.js — the graph turned without touching it (28.11., user: "oder durch anderes wie Audio oder visuell –
//            Hand, Hände, die eine Drehung aufzeigen").
//
// Purpose:   three ways, all only while the graph is shown:
//              two hands  (10.12.) apart / together = zoom · the line between them turned = turn · both moved = move
//              one hand   also zooms (10.12.): thumb and index apart / together · the hand drawn back towards me = nearer
//              a hand    the camera sees a hand (MediaPipe Holistic, 6-compute/holistic.js, the same engine as for the
//                        landmarks of a take): turning the hand like a knob turns the graph round the line of sight
//                        (roll); turning the palm to the left or right turns it round the upright (yaw); a hand moved
//                        fast to one side = the next face. On the whole time the visual strand is on (10.12.); about 6 pictures a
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
/** last: the picture just before (a fast move is judged from it, the turn from `before`) · dead: share of the dead zones (FOLLOW while a move goes on). */
export function handTurn(before, now, turn, { last = before, dead = 1 } = {}) {
  const a = angles(before), b = angles(now), l = angles(last) ?? a;
  if (!a || !b) return null;
  const dRoll = wrap(b.roll - a.roll), dYaw = wrap(b.yaw - a.yaw), moved = b.at.x - l.at.x, D = DEAD * dead;
  if (Math.abs(moved) > 0.18) return snap(turn, moved < 0 ? 1 : -1); // moved fast across a fifth of the picture between two pictures: the next face
  if (Math.abs(dRoll) < D && Math.abs(dYaw) < D) return null;
  return { ...turn, roll: (turn.roll ?? 0) - (Math.abs(dRoll) >= D ? dRoll : 0), yaw: (turn.yaw ?? 0) + (Math.abs(dYaw) >= D ? dYaw : 0) };
}
/**
 * Smooth (10.12., review): a move is judged against where the hand was when the graph last followed it, not against the
 * picture before – at 6 pictures a second a slow turn (< 8° per picture = 48°/s) was lost before. Once a move goes past
 * the dead zone the graph follows closely (dead × FOLLOW) until the hand rests for STILL pictures.
 */
export const FOLLOW = 0.3, STILL = 3;

/** A hand's middle: the wrist and the four finger roots. → { x, y } in the picture (0…1) or null */
const middle = (hand) => (hand?.length >= 63 ? [0, 5, 9, 13, 17].reduce((m, i) => ({ x: m.x + hand[i * 3] / 5, y: m.y + hand[i * 3 + 1] / 5 }), { x: 0, y: 0 }) : null);
export const SPAN = 0.03, ROLL = 4, SHIFT = 0.01;
/**
 * Both hands (10.12., user: „um den Graph zu bewegen mit beiden Händen zoomen, drehen, schieben“), as two fingers on glass:
 * apart / together = zoom · the line between them turned = the graph turns round the line of sight · both moved = it
 * moves. The picture is unmirrored (29.11.: seen as by someone opposite), so the sideways part is turned over: my hand
 * to my right moves the graph to the right. before, now: { left, right } · view { zoom, x, y } · turn · size { w, h } px
 * → { view, turn } or null (below SPAN 3 %, ROLL 4°, SHIFT 1 %: nothing)
 */
export function twoHands(before, now, view = { zoom: 1, x: 0, y: 0 }, turn = { yaw: 0, pitch: 0, roll: 0 }, size = { w: 390, h: 400 }, { dead = 1 } = {}) {
  const a = [middle(before?.left), middle(before?.right)], b = [middle(now?.left), middle(now?.right)];
  if (a.some((p) => !p) || b.some((p) => !p)) return null;
  const span = (p) => Math.hypot(p[0].x - p[1].x, p[0].y - p[1].y), ang = (p) => deg(Math.atan2(p[1].y - p[0].y, p[1].x - p[0].x));
  const mid = (p) => ({ x: (p[0].x + p[1].x) / 2, y: (p[0].y + p[1].y) / 2 });
  const f = span(b) / Math.max(1e-6, span(a)), dRoll = wrap(ang(b) - ang(a)), m0 = mid(a), m1 = mid(b), dx = -(m1.x - m0.x), dy = m1.y - m0.y;
  const zooms = Math.abs(f - 1) >= SPAN * dead, turns = Math.abs(dRoll) >= ROLL * dead, moves = Math.hypot(dx, dy) >= SHIFT * dead;
  if (!zooms && !turns && !moves) return null;
  return {
    view: { zoom: Math.max(0.4, Math.min(6, view.zoom * (zooms ? f : 1))), x: view.x + (moves ? dx * size.w : 0), y: view.y + (moves ? dy * size.h : 0) },
    turn: turns ? { ...turn, roll: (turn.roll ?? 0) + dRoll } : turn,
  };
}

/**
 * One hand zooms too (10.12., user: „eine Hand kann auch zoomen – Finger auf und zu – und den Graphen zu sich ziehen, Hand zu
 * mir in der Tiefe des Bildes“): thumb and index apart / together (measured against the hand's own size, so its distance
 * to the camera does not count) = larger / smaller · the whole hand drawn back towards me (it grows smaller in the
 * picture) = the graph comes nearer, pushed towards the camera = it goes away. Turning stays as handTurn.
 * → { view, turn } or null (fingers below PINCH 12 %, depth below DEPTH_STEP 4 %, turn below DEAD: nothing)
 */
export const PINCH = 0.12, DEPTH_STEP = 0.04;
const dist = (h, i, j) => Math.hypot(h[i * 3] - h[j * 3], h[i * 3 + 1] - h[j * 3 + 1]);
export function oneHand(before, now, view = { zoom: 1, x: 0, y: 0 }, turn = { yaw: 0, pitch: 0, roll: 0 }, { last = before, dead = 1 } = {}) {
  if (!before || !now || before.length < 63 || now.length < 63) return null;
  const size0 = dist(before, 0, 9), size1 = dist(now, 0, 9);
  if (!size0 || !size1) return null;
  const open = (dist(now, 4, 8) / size1) / Math.max(1e-6, dist(before, 4, 8) / size0), back = size0 / size1;
  const pinch = Math.abs(open - 1) >= PINCH * dead ? open : 1, depth = Math.abs(back - 1) >= DEPTH_STEP * dead ? back : 1;
  const t = handTurn(before, now, turn, { last, dead });
  if (pinch === 1 && depth === 1 && !t) return null;
  return { view: { ...view, zoom: Math.max(0.4, Math.min(6, view.zoom * pinch * depth)) }, turn: t ?? turn };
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
export function watchHand({ video, load, onTurn, now, on, onView = null, view = () => ({ zoom: 1, x: 0, y: 0 }), size = () => ({ w: 390, h: 400 }), onEnd = () => {} }) {
  let engine = null, stopped = false, t0 = performance.now();
  let anchor = null, last = null, pair = null, moving = false, still = 0; // anchor / pair: where the hand(s) were when the graph last followed
  const followed = (r) => { onView?.(r.view); onTurn(r.turn); moving = true; still = 0; };
  const rested = () => { if (++still >= STILL) moving = false; };
  (async () => {
    try { engine = await load(); await engine.begin(); } catch (err) { console.warn('hand', err); onEnd(err); return; }
    while (!stopped && on()) {
      const began = performance.now();
      try {
        if (video?.videoWidth) {
          const frame = await engine.detect(await createImageBitmap(video), Math.round(performance.now() - t0));
          const two = frame?.right && frame?.left ? { left: frame.left, right: frame.right } : null, hand = two ? null : frame?.right ?? frame?.left ?? null;
          const dead = moving ? FOLLOW : 1;
          if (two) { // both hands: zoom, turn, move (10.12.)
            const r = pair ? twoHands(pair, two, view(), now(), size(), { dead }) : null;
            if (r) { followed(r); pair = two; } else if (!pair) pair = two; else rested();
            anchor = last = null;
          } else if (hand) { // one hand: turns, zooms by the fingers and by drawing it near (10.12.)
            const r = anchor ? oneHand(anchor, hand, view(), now(), { last, dead }) : null;
            if (r) { followed(r); anchor = hand; } else if (!anchor) anchor = hand; else rested();
            last = hand; pair = null;
          } else { anchor = last = pair = null; moving = false; } // no hand: the next one starts afresh
        }
      } catch (err) { console.warn('hand', err); }
      await new Promise((ok) => setTimeout(ok, Math.max(0, EVERY_MS - (performance.now() - began))));
    }
    engine?.close?.();
    onEnd(null);
  })();
  return { stop: () => { stopped = true; } };
}
