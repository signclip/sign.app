// air.js — a gesture made in the air, in front of the camera, told apart from signs (28.11., user: „Stimme und
//          Bewegungen im Bild können Gesten auslösen, klar differenziert – wir nehmen ja Begriffe und Gebärdensprache
//          auf“).
//
// Purpose:   hands in the picture are what Sign records: signs. A movement becomes a gesture of the app only through
//            three marks, all needed:
//              grab       thumb and index tip meet (distance < 0.3 × the hand's size, wrist → middle knuckle) and the
//                         hand holds still there ≥ 0.4 s (moves < 4 % of the picture) – signing passes through such a
//                         shape, it rarely rests in it
//              then       the hand is a finger on the screen where it points: it came down there, it moves, the fingers
//                         open = it lifts; two hands = two fingers (28.11.: the hand steers Similar, its rails and the
//                         cloud like a finger, AirPointer)
//            And the app asks for gestures in the air only while nothing records (9-ui/channels.js): while a take
//            records, hands are the take. Directions are as the person sees them (the front camera's picture is a
//            mirror: mirrored = true turns left and right).
// In / out:  new AirPointer({ mirrored }).push(frame) → [{ kind: 'hover'|'grab'|'down'|'move'|'up'|'gone', hand, x, y }]
//            (x, y: 0…1 of the screen) · frame: { t (ms), left, right } as holistic.js frameOf (21 points × x y z of the
//            picture, 0…1). The finger's own classifier (9-ui/swipe.js) makes tap, hold, swipe, drag and pinch of it.
// Depends:   1-model/limits.js (air.hold)
// Test:      tests/compute.test.mjs ("air")
// Limits:    two hands · ≥ 5 pictures a second needed (a grab of 0.4 s = 2 pictures), 10 while a hand is down · a hand
//            lost for > 0.3 s lifts · the picture's middle 80 % is the whole screen (a hand at the picture's edge is often
//            cut off by the engine).

import { limit } from '../1-model/limits.js';

const WRIST = 0, THUMB = 4, INDEX = 8, MIDDLE_KNUCKLE = 9;
const at = (h, i) => ({ x: h[i * 3], y: h[i * 3 + 1] });
const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

/** Is this hand grabbing (thumb and index tip together)? → the point between them, or null */
export function grabOf(hand, { closeness = 0.3 } = {}) {
  if (!hand || hand.length < 63) return null;
  const size = dist(at(hand, WRIST), at(hand, MIDDLE_KNUCKLE));
  const t = at(hand, THUMB), i = at(hand, INDEX);
  if (!(size > 0) || dist(t, i) >= closeness * size) return null;
  return { x: (t.x + i.x) / 2, y: (t.y + i.y) / 2 };
}

/**
 * The hand as a finger in the air (28.11., user: „Similar auch steuern über Sprache und Bewegung, gerade die
 * multidimensionale Ansicht über Handbewegung, Metadaten-Auswahl, Steuern der Wolke“). Each hand is a pointer on the
 * screen; what it does there is what a finger does there – so the rails, the cloud, its zones and cells, two hands as
 * two fingers (spread, squeeze) all work without anything new. push(frame) → events, one hand each:
 *   hover   the hand is seen: where it points (the middle between thumb and index tip; the picture's middle 80 % is the
 *           whole screen, so the edges are reached) – a cursor, nothing happens · size 0…1: how far thumb and index
 *           stand apart – the size it shows (28.11., user: „durch Zeigen der Größe zeigen, wonach ich suche“)
 *   grab    thumb and index together, resting: `rest` 0…1 of the hold (the cursor fills)
 *   down    rested long enough: the finger comes down here
 *   move    held and moved · up: let go · gone: the hand left the picture (a held one comes up first)
 *   turn    held and turned like a knob by ≥ 45° (by: +1 clockwise as seen, −1 back; twist: degrees since the hold began,
 *           also on each move while held): the cloud turns one step through its
 *           respects (28.11., user: „multidimensionale Drehung, durch Handdrehung“)
 * A grab that moves before it rested is a sign passing through: no down.
 */
export class AirPointer {
  constructor({ mirrored = true, holdMs = limit('air.hold'), still = 0.04, lostMs = 300, margin = 0.1, turnDeg = 45 } = {}) {
    Object.assign(this, { mirrored, holdMs, still, lostMs, margin, turnDeg });
    this.reset();
  }

  /** How the hand stands: the angle of wrist → middle knuckle in degrees, as the person sees it (a mirror turns the other way). */
  angleOf(hand) {
    const w = at(hand, WRIST), k = at(hand, MIDDLE_KNUCKLE), dx = (k.x - w.x) * (this.mirrored ? -1 : 1);
    return (Math.atan2(k.y - w.y, dx) * 180) / Math.PI;
  }

  /** The size the hand shows: thumb and index tip apart, in hand sizes, as 0 (closed) … 1 (wide open, ≥ 2 hand sizes). */
  sizeOf(hand) {
    const size = dist(at(hand, WRIST), at(hand, MIDDLE_KNUCKLE)) || 1;
    return Math.max(0, Math.min(1, (dist(at(hand, THUMB), at(hand, INDEX)) / size - 0.3) / 1.7));
  }

  reset() { this.hands = { left: this.fresh(), right: this.fresh() }; }
  fresh() { return { state: 'none', anchor: null, since: 0, seen: 0, at: null }; }

  /** A point of the picture (0…1) → a point of the screen (0…1). */
  toScreen(p) {
    const m = this.margin, clamp = (v) => Math.max(0, Math.min(1, v));
    return { x: clamp(((this.mirrored ? 1 - p.x : p.x) - m) / (1 - 2 * m)), y: clamp((p.y - m) / (1 - 2 * m)) };
  }

  push({ t, left = null, right = null }) {
    const out = [], frame = { left, right };
    for (const side of ['left', 'right']) {
      const s = this.hands[side], hand = frame[side];
      if (!hand || hand.length < 63) {
        if (s.state !== 'none' && t - s.seen > this.lostMs) { if (s.state === 'held') out.push({ kind: 'up', hand: side, ...s.at }); out.push({ kind: 'gone', hand: side }); this.hands[side] = this.fresh(); }
        continue;
      }
      s.seen = t;
      const tip = { x: (hand[THUMB * 3] + hand[INDEX * 3]) / 2, y: (hand[THUMB * 3 + 1] + hand[INDEX * 3 + 1]) / 2 };
      const at = this.toScreen(tip), grab = grabOf(hand);
      s.at = at;
      if (s.state === 'held') {
        if (!grab) { out.push({ kind: 'up', hand: side, ...at }); s.state = 'hover'; continue; }
        const angle = this.angleOf(hand), turnedBy = ((angle - s.angle + 540) % 360) - 180, twist = ((angle - s.angle0 + 540) % 360) - 180; // turned since the last step · since the hold began, −180…180°
        if (Math.abs(turnedBy) >= this.turnDeg) { s.angle = angle; out.push({ kind: 'turn', hand: side, by: turnedBy > 0 ? 1 : -1, twist, ...at }); continue; } // turned like a knob: one step through the respects
        out.push({ kind: 'move', hand: side, twist, ...at });
        continue;
      }
      if (s.state === 'grab') {
        if (!grab || dist(tip, s.anchor) > this.still) { s.state = 'hover'; out.push({ kind: 'hover', hand: side, size: this.sizeOf(hand), ...at }); continue; } // opened, or moved before it rested: a sign
        if (t - s.since >= this.holdMs) { s.state = 'held'; s.angle = s.angle0 = this.angleOf(hand); out.push({ kind: 'down', hand: side, ...at }); continue; }
        out.push({ kind: 'grab', hand: side, rest: (t - s.since) / this.holdMs, ...at });
        continue;
      }
      if (grab) { Object.assign(s, { state: 'grab', anchor: tip, since: t }); out.push({ kind: 'grab', hand: side, rest: 0, ...at }); } else { s.state = 'hover'; out.push({ kind: 'hover', hand: side, size: this.sizeOf(hand), ...at }); }
    }
    return out;
  }
}
