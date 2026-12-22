// channels.js — voice and hands as channels of the same gestures as the finger (28.11., user: „Stimme und Bewegungen im
//               Bild können Gesten auslösen, klar differenziert – wir nehmen ja Begriffe und Gebärdensprache auf“).
//
// Purpose:   the gesture table (gesture-table.js) names what a gesture means; a finger, a voice and a hand only name
//            the gesture. Here the two new channels listen and hand what they find to A.gesture – the button then does
//            exactly what a finger would have done, with the same feedback (a short note of what was understood).
//              voice   while Whisper is on (the audio arc on the context arc, heard.js) and the sound strand is on:
//                      a short utterance that stands alone and begins with the call word („Sign links“, „Sign
//                      speichern“; 5-take/voice.js) – also while a take records. What was said as a command is kept in
//                      A.data.said and taken out of the take's words (heard.js finish).
//              hands   (off since 13.12., A.settings.hands = true turns them on) while nothing records and the picture is live: each hand a finger in the air where it points –
//                      a cursor shows; thumb and index together and resting = down, moved = dragged, let go = up; two
//                      hands = two fingers (6-compute/air.js AirPointer → swipe.js → A.touch, the finger's own handler).
//                      So Similar, its rails, the lagoon arranged in one to four senses, its cells and the sharing
//                      menu are steered by hand like by finger. Thumb and index apart show a bubble size: the ring takes
//                      it, the bubbles of the lagoon of about that size (that many takes) are outlined and pushed forward;
//                      a hand turned like a knob while it holds turns the lagoon through its senses – in the lagoon of
//                      likeness (similar-lagoon.js) the lagoon itself, as much as the hand turned, without steps once it
//                      turned 45°. While a take
//                      records, hands are the take.
//              voice   for Similar first (voice-similar.js): its level, rails, arrangement, a letter, a time; else the
//                      button.
//            Both are only as good as what they read: Whisper for words, MediaPipe Holistic for hands. Without the
//            landmarks model beside the app (lib/mediapipe/holistic_landmarker.task) the hand channel stays off.
// Depends:   5-take/voice.js, 5-take/listen.js, 6-compute/air.js, 6-compute/holistic.js, gesture-table.js, voice-similar.js,
//            take-state.js, swipe.js, touch.js
// Test:      tests/ui.test.mjs ("channels": fakes for the tap, Whisper and the hands)
// Limits:    voice: a command acts ≈ 1–2 s after it was said (0.6 s quiet + reading ≤ 2.5 s) · hands: 10 pictures a second
//            while a hand is down, else 5
//            (≈ 30–100 ms each on a phone, in its own worker; a second engine beside computed.js, ≈ 30 MB), 1 a second after
//            10 s without a hand, none while computed.js computes or the app is hidden · A.data.said keeps the last 20.

import { Utterances, commandOf, CALL } from '../5-take/voice.js';
import { listenTap } from '../5-take/listen.js';
import { AirPointer } from '../6-compute/air.js';
import { Swipe } from './swipe.js';
import { roleAt } from './touch.js';
import { similarAct, applyAct } from './voice-similar.js';
import { turned } from './similar-arrange.js';
import { twisted } from './similar-lagoon.js';
import { loadHolistic } from '../6-compute/holistic.js';
import { gestureFromWords, GROUND } from './gesture-table.js';
import { isJipp } from './heard.js';
import { situation } from './take-state.js';

const SAID = 20, HELD = 100, FAST = 200, SLOW = 1000, NO_HAND = 10_000;
const RING = 14; // the cursor's radius in px while it shows no size
const dxy = { left: [-100, 0], right: [100, 0], up: [0, -100], down: [0, 100] };

/** Where each hand points: a ring on the screen, as large as the bubble it shows (filled while it rests, full while down). doc missing → nothing. */
export function cursorOn(doc) {
  const dots = {};
  return (p, x, y, r = RING) => {
    if (!doc?.createElement) return;
    const el = dots[p.hand] ??= Object.assign(doc.body.appendChild(doc.createElement('div')), { className: 'air' });
    el.classList.toggle('gone', p.kind === 'gone');
    el.classList.toggle('held', p.kind === 'down' || p.kind === 'move');
    if (p.kind === 'gone') return;
    el.style.setProperty('--rest', p.kind === 'grab' ? String(Math.min(1, p.rest ?? 0)) : p.kind === 'down' || p.kind === 'move' ? '1' : '0');
    el.style.setProperty('--r', `${Math.round(r)}px`);
    el.style.transform = `translate(${Math.round(x)}px, ${Math.round(y)}px)`;
  };
}

/**
 * The bubbles of the size a hand shows (28.11., user: „mit Größe meine ich die Blasengröße, die ich zeigen kann und wonach
 * ich dann bevorzugt suche oder was vorgeschoben wird in der Ansicht“): a bubble in the lagoon is as large as it holds takes
 * (similar-arrange.js); the hand shows a size between the smallest and the largest bubble there is; those near it are
 * outlined and pushed forward. sizes: diameters in px · shown 0…1 → { target (px), match: [indices], nearest first }
 */
export function bySize(sizes, shown, { spread = 0.2, least = 4 } = {}) {
  if (!sizes.length) return { target: null, match: [] };
  const lo = Math.min(...sizes), hi = Math.max(...sizes), target = lo + Math.max(0, Math.min(1, shown)) * (hi - lo), near = spread * (hi - lo) + least;
  const match = sizes.map((d, i) => ({ i, off: Math.abs(d - target) })).filter((x) => x.off <= near).sort((a, b) => a.off - b.off).map((x) => x.i);
  return { target, match };
}

/** In the page: the bubbles of the lagoon (bundle, cell, node, area), outlined and pushed forward by bySize; null = none. → the target diameter or null */
export function markOn(doc) {
  let marked = [];
  return (shown) => {
    for (const el of marked) el.classList.remove('near', 'ahead');
    marked = [];
    if (shown == null || !doc?.querySelectorAll) return null;
    const els = [...doc.querySelectorAll('#similar .bundle, #similar .cell, #similar .node, #similar .area')];
    const { target, match } = bySize(els.map((el) => el.getBoundingClientRect?.().width ?? 0), shown);
    for (const i of match) { els[i].classList.add('near', 'ahead'); marked.push(els[i]); }
    return target;
  };
}

/** A gesture of a channel as the button's event (swipe.js form): the same handler as a finger. */
export function asEvent(g, via, role = 'button') {
  const [dx, dy] = g.type === 'swipe' ? dxy[g.dir] : [0, 0];
  return { type: g.type, dir: g.dir, far: Boolean(g.far), dx, dy, role, via };
}

export function channelsOf(A, {
  listen = listenTap, loadHands = loadHolistic, clock = () => Date.now(), every = setInterval, bitmap = (v) => globalThis.createImageBitmap?.(v),
  video = () => globalThis.document?.querySelector?.('#live'), size = () => ({ w: globalThis.innerWidth ?? 390, h: globalThis.innerHeight ?? 844 }),
  roleOf = (x, y) => roleAt(globalThis.document?.elementFromPoint?.(x, y)), cursor = cursorOn(globalThis.document), mark = markOn(globalThis.document),
} = {}) {
  const s = { voice: null, hands: null, handsFailed: false, timer: null };
  const visible = () => (globalThis.document?.visibilityState ?? 'visible') === 'visible';

  function fire(g, via, label, role) {
    navigator.vibrate?.(8);
    A.say?.(label);
    return A.gesture?.(asEvent(g, via, role));
  }

  // ---------- voice ----------
  const voiceWanted = () => Boolean(A.heard?.on?.() && A.heard?.state?.status === 'ready' && A.st.strands.a && A.take?.camera?.getAudioTracks?.().length && visible());
  async function voiceOn() {
    const stream = A.take.camera, utter = new Utterances(), me = { stream, tap: null, busy: false };
    s.voice = me;
    try {
      me.tap = await listen(stream, { onLevel: (db, ms) => { const u = utter.push(db, ms); if (u) heard(me, u); } });
    } catch (err) { console.warn('voice', err?.message ?? err); s.voice = null; }
    if (s.voice !== me) me.tap?.stop();
  }
  async function heard(me, u) {
    if (me.busy || s.voice !== me) return; // one at a time: a second command waits for the first to be read
    me.busy = true;
    try {
      const channels = me.tap.range(u.from - 150, u.to + 150);
      const words = await A.heard.listen(channels, me.tap.sampleRate);
      if (isJipp(words) && A.heard.yes?.(me.tap.startedAt + u.from)) { // „jipp“ alone (10.12.): the heard word before it is taken – and the jipp is no word of the take
        A.data.said = [...(A.data.said ?? []), { from: me.tap.startedAt + u.from, to: me.tap.startedAt + u.to, phrase: 'jipp', acted: true }].slice(-SAID);
        return;
      }
      const cmd = commandOf(words.map((w) => ({ ...w, from: w.from + u.from - 150, to: w.to + u.from - 150 })), { call: A.settings.callWords ?? CALL });
      if (!cmd) return;
      const act = similarAct(cmd.phrase, A.lang ?? 'de'); // Similar first: its level, rails, arrangement, a letter, a time (voice-similar.js)
      if (act) {
        A.data.said = [...(A.data.said ?? []), { from: me.tap.startedAt + cmd.from, to: me.tap.startedAt + cmd.to, phrase: cmd.phrase, acted: true }].slice(-SAID);
        return similarVoice(act, cmd.phrase);
      }
      const here = situation(A.st), lang = A.lang ?? 'de', onButton = gestureFromWords(cmd.phrase, here, { lang }), g = onButton ?? gestureFromWords(cmd.phrase, here, { lang, table: GROUND }); // „Farben“, „beenden“: what the ground means (22.12.)
      A.data.said = [...(A.data.said ?? []), { from: me.tap.startedAt + cmd.from, to: me.tap.startedAt + cmd.to, phrase: cmd.phrase, acted: Boolean(g) }].slice(-SAID);
      if (g) fire(g, 'voice', cmd.phrase, onButton ? 'button' : 'screen'); else A.say?.(`? ${cmd.phrase}`); // the call word was heard, the rest named nothing that can be done now
    } catch (err) { console.warn('voice', err?.message ?? err); } finally { me.busy = false; }
  }
  function voiceOff() { s.voice?.tap?.stop(); s.voice = null; }
  /** A spoken step in Similar: the same reducers as a finger, then its note. */
  function similarVoice(act, label) {
    const { level, filters } = applyAct(A.st, act);
    navigator.vibrate?.(8); A.say?.(label); A.calm?.poke?.();
    if (level) A.dispatch({ type: 'similar', level });
    if (filters) A.dispatch({ type: 'filters', filters });
    return { level, filters };
  }

  // ---------- hands ----------
  // A hand is a finger in the air (28.11.): where it points a cursor shows; grabbed and rested there = the finger comes
  // down; moved = dragged; let go = lifted; two hands = two fingers. The finger's own classifier (swipe.js) says tap,
  // hold, swipe, drag or pinch, and the same handler as for a finger acts (A.touch) – on the button, the rails, the
  // lagoon and its zones, the sharing menu, everywhere.
  // 13.12. (user: „Die erkennung der Finger mit blauem Punkt entfernen als Option in todo legen“): off – on only with
  // A.settings.hands === true (TODO take · hands); the hand that turns the graph (graph-hand.js) stays
  const handsWanted = () => A.settings?.hands === true && !s.handsFailed && A.st.rec === 'idle' && A.st.strands.v && visible() && Boolean(A.take?.camera) && A.computed?.state?.status !== 'computing';
  async function handsOn() {
    const mirrored = (A.settings.facing ?? 'user') === 'user';
    if (s.hands) { // loaded before: a fresh task (its clock starts anew), nothing of before follows
      s.hands.active = true; s.hands.pointer = new AirPointer({ mirrored });
      try { await s.hands.engine.begin(); } catch { s.hands.active = false; }
      return;
    }
    const me = { engine: null, pointer: new AirPointer({ mirrored }), sw: null, next: 0, lastHand: clock(), held: 0, busy: false, active: true, turning: new Set() };
    s.hands = me;
    try { me.engine = await loadHands(); await me.engine.begin(); } catch (err) { console.warn('hands: off on this device –', err?.message ?? err); s.handsFailed = true; s.hands = null; }
  }
  function point(me, p, t) {
    const { w, h } = size(), x = p.x * w, y = p.y * h, id = `air-${p.hand}`;
    me.sw ??= new Swipe({ w, h });
    me.sw.resize(w, h);
    const target = mark(p.kind === 'hover' && (p.size ?? 0) > 0.05 ? p.size : null); // the bubbles of the size it shows: outlined, pushed forward
    cursor(p, x, y, target ? target / 2 : RING); // the ring as large as the bubble it shows
    const emit = (list) => { for (const ev of list) A.touch?.({ ...ev, via: 'hand' }); };
    if (p.kind === 'turn') { // turned like a knob while it holds: the lagoon one step through its senses; this hold is no tap or drag any more
      if (!me.turning.has(p.hand)) { me.sw.cancel(); me.held = 0; me.turning.add(p.hand); }
      navigator.vibrate?.(8); A.say?.(p.by > 0 ? '⟳' : '⟲');
      if (A.similar?.plane?.()?.lagoon) { me.yaw0 ??= A.data.lagoonView?.yaw ?? 0; A.data.lagoonView = twisted(A.data.lagoonView, me.yaw0, p.twist ?? 45 * p.by); return A.paint?.(); } // in the lagoon: the lagoon itself turns, as much as the hand (04.12.)
      return A.dispatch?.({ type: 'filters', filters: turned(A.st.filters, p.by) });
    }
    if (me.turning.has(p.hand)) {
      if (p.kind === 'up' || p.kind === 'gone') { me.turning.delete(p.hand); me.yaw0 = null; }
      else if (p.kind === 'move' && me.yaw0 != null && A.similar?.plane?.()?.lagoon) { A.data.lagoonView = twisted(A.data.lagoonView, me.yaw0, p.twist ?? 0); A.paint?.(); } // after the first 45°: without steps
      return null;
    }
    if (p.kind === 'down') { me.held += 1; emit(me.sw.down(id, x, y, t, roleOf(x, y))); }
    else if (p.kind === 'move') emit(me.sw.move(id, x, y, t));
    else if (p.kind === 'up') { me.held = Math.max(0, me.held - 1); emit(me.sw.up(id, x, y, t)); }
    return null;
  }
  async function look(me) {
    if (me.busy || !me.engine || !me.active || clock() < me.next) return;
    const v = video();
    if (!v?.videoWidth) return;
    me.busy = true;
    try {
      const pic = await bitmap(v);
      if (!pic) return;
      const t = clock(), frame = await me.engine.detect(pic, t);
      if (frame?.left || frame?.right) me.lastHand = t;
      for (const p of me.pointer.push(frame ?? { t })) if (me.active) point(me, p, t);
      if (me.sw) for (const ev of me.sw.tick(t)) A.touch?.({ ...ev, via: 'hand' }); // a hand held still = hold, as a finger
      me.next = t + (me.held ? HELD : t - me.lastHand > NO_HAND ? SLOW : FAST);
    } catch (err) { console.warn('hands', err?.message ?? err); } finally { me.busy = false; }
  }
  function handsOff() { // the engine stays loaded: recording starts and stops often
    if (!s.hands) return;
    s.hands.active = false; s.hands.sw?.cancel(); s.hands.held = 0;
    cursor({ kind: 'gone', hand: 'left' }); cursor({ kind: 'gone', hand: 'right' }); mark(null); s.hands.turning.clear();
  }

  /** Once a tick (≈ 5 a second): each channel on or off as the moment asks; the hands look at one picture. */
  function tick() {
    const v = voiceWanted();
    if (v && (!s.voice || s.voice.stream !== A.take.camera)) { voiceOff(); voiceOn(); } else if (!v && s.voice) voiceOff();
    const h = handsWanted();
    if (h && !s.hands?.active) handsOn(); else if (!h && s.hands?.active) handsOff();
    if (s.hands?.active) look(s.hands);
  }

  return {
    start() { s.timer ??= every(tick, FAST); return this; },
    tick,
    get state() { return { voice: Boolean(s.voice?.tap), hands: Boolean(s.hands?.engine && s.hands.active), held: s.hands?.held ?? 0 }; },
  };
}
