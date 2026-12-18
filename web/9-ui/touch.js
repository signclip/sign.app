// touch.js — fingers on an element → swipe.js events, each with the role under the finger where it came down.
//
// Purpose:   the only wavelet that listens to pointer events. The role is data-role of the element (or its nearest parent
//            with one) at the first contact; a second finger reports its own role (pinch: roles of both). Android's
//            back gesture starts at the very edge: touches within EDGE px of the left/right edge are left alone.
// Depends:   browser; swipe.js
// Test:      the classifier is tested in tests/ui.test.mjs; how a touch ends and what is lost on the way in
//            tests/touch.test.mjs (a fake page: listen() with pointer events from the test).
//            What a finger rests on shows it (27.11., user: "visuelles Feedback"): the element with the role gets the
//            class "down" until the finger lifts, moves 12 px away or a second finger comes; look.css says how that
//            looks (a little darker). The app catches every touch itself, so the browser's own :active never shows.
//            A touch that is lost (17.12., review): the browser takes it (pointercancel: a system gesture, a call, the
//            notification shade), the page goes into the background, or an up never came (a new first finger while
//            old ones are still counted) – then { type: 'cancel' } goes out once, so every gesture that began lets go.
//            Until 17.12. nothing went out: a carried card, a pulled line, a pinched map stayed where the finger left
//            them, and two lost fingers made every later touch count as a third (ignored).
//            onPoint (17.12., bloom.js): every raw point too – down, move, up, cancel – with how far a moving finger has
//            gone towards the edge (swipe.js reach) and the role where it came down, so what the finger does – and on the
//            button what it will mean – can show before it lifts.
// Limits:    two fingers; a trackpad's pinch counts as two fingers across round the pointer (17.12.), its end 160 ms after the last step; hold checked every 60 ms; "down" on one element at a time, never on the whole screen. Focus never moves by a touch: whoever wants the keyboard gone
//            blurs the field itself (gestures-take.js).

import { Swipe } from './swipe.js';

const EDGE = 12;
export const roleAt = (el) => el?.closest?.('[data-role]')?.dataset.role ?? null;

/**
 * Listen on root; onEvent(event, domEvent) gets every swipe.js event (and { type: 'cancel' } when a touch is lost);
 * onPoint({ phase: 'down' | 'move' | 'up' | 'cancel', id, x, y, fingers, reach, role }) every raw point (optional).
 */
export function listen(root, onEvent, onPoint = null) {
  const sw = new Swipe({ w: innerWidth, h: innerHeight });
  let timer = null;
  const emit = (list, e) => { for (const ev of list) onEvent(ev, e); };
  const point = (phase, e) => onPoint?.({ phase, id: e?.pointerId ?? null, x: e?.clientX ?? null, y: e?.clientY ?? null, fingers: sw.fingers.size, reach: e ? sw.reach(e.pointerId) : null, role: e ? sw.fingers.get(e.pointerId)?.role ?? null : null }); // role: where this finger came down
  let pressed = null, from = null;
  const release = () => { pressed?.classList?.remove('down'); pressed = null; from = null; };
  const stop = () => { clearInterval(timer); timer = null; };
  const pad = { scale: 1, x: 0, y: 0, timer: 0, on: false }; // a trackpad's pinch in flight (below)
  /** Every finger counted is gone without its up (or a trackpad's pinch without its end): what they began lets go. */
  const lost = () => {
    release();
    const out = sw.cancel(), padWas = pad.on;
    pad.on = false; clearTimeout(pad.timer); stop();
    if (out.length || padWas) { point('cancel', null); emit(out.length ? out : [{ type: 'cancel' }], null); }
  };
  root.addEventListener('pointerdown', (e) => {
    if (e.clientX < EDGE || e.clientX > innerWidth - EDGE) return;
    e.preventDefault(); // no mouse events made up after the touch (17.11.): they took the focus from the typing field at once, the keyboard never came
    if (sw.fingers.has(e.pointerId) || (e.isPrimary && sw.fingers.size)) lost(); // an up that never came: a first finger again while others still count (17.12.)
    sw.resize(innerWidth, innerHeight);
    const under = document.elementFromPoint(e.clientX, e.clientY), role = roleAt(under), el = under?.closest?.('[data-role]') ?? null;
    release();
    if (!sw.fingers.size && el && el !== root && el.dataset.role !== 'screen') { pressed = el; from = { x: e.clientX, y: e.clientY }; el.classList.add('down'); }
    emit(sw.down(e.pointerId, e.clientX, e.clientY, e.timeStamp, role), e);
    if (sw.fingers.has(e.pointerId)) point('down', e); // a third finger counts for nothing, here too
    if (!timer) timer = setInterval(() => emit(sw.tick(performance.now()), null), 60);
    try { root.setPointerCapture(e.pointerId); } catch { /* older browsers */ }
  });
  root.addEventListener('pointermove', (e) => {
    if (!sw.fingers.has(e.pointerId)) return; // a mouse moving over the page with no button down, or a third finger
    if (from && Math.hypot(e.clientX - from.x, e.clientY - from.y) > 12) release(); // it is being moved, not pressed
    emit(sw.move(e.pointerId, e.clientX, e.clientY, e.timeStamp), e);
    point('move', e);
  });
  const end = (e) => {
    if (!sw.fingers.has(e.pointerId)) return;
    release();
    point('up', e);
    emit(sw.up(e.pointerId, e.clientX, e.clientY, e.timeStamp), e);
    if (!sw.fingers.size) stop();
  };
  root.addEventListener('pointerup', end);
  root.addEventListener('pointercancel', lost);
  document.addEventListener?.('visibilitychange', () => { if (document.visibilityState === 'hidden') lost(); }); // away mid-touch: no up will come
  // a trackpad's pinch (17.12., TODO touch: „a trackpad's pinch on a computer or iPad = the app's own zoom“): Chrome, Edge and
  // Firefox send it as wheel with ctrlKey, Safari as gesturechange. Both become the pinch two fingers make on the screen, across,
  // round the pointer – the same zoom. On an iPhone the fingers on the glass send gesture… too: those come by pointer events already.
  const pinchAt = (phase) => {
    const { x, y, scale } = pad, role = roleAt(document.elementFromPoint(x, y)), d = 40;
    return { type: 'pinch', phase, scale, centre: { x, y }, roles: [role, role], at: [{ x: x - d, y }, { x: x + d, y }], now: [{ x: x - d * scale, y }, { x: x + d * scale, y }], pad: true };
  };
  const padEnd = () => { clearTimeout(pad.timer); if (!pad.on) return; pad.on = false; emit([pinchAt('end')], null); };
  root.addEventListener('wheel', (e) => {
    if (!e.ctrlKey) return;
    e.preventDefault(); // the browser's own zoom of the page stays out
    if (!pad.on) Object.assign(pad, { on: true, scale: 1, x: e.clientX, y: e.clientY });
    pad.scale *= Math.exp(-e.deltaY / 100); // 100 px of wheel = e times nearer
    emit([pinchAt('move')], e);
    clearTimeout(pad.timer); pad.timer = setTimeout(padEnd, 160); // the fingers left the pad: 160 ms without a step
  }, { passive: false });
  root.addEventListener('gesturestart', (e) => { e.preventDefault(); if (sw.fingers.size) return; Object.assign(pad, { on: true, scale: 1, x: e.clientX ?? innerWidth / 2, y: e.clientY ?? innerHeight / 2 }); });
  root.addEventListener('gesturechange', (e) => { e.preventDefault(); if (!pad.on || sw.fingers.size) return; pad.scale = e.scale; emit([pinchAt('move')], e); });
  root.addEventListener('gestureend', (e) => { e.preventDefault(); if (sw.fingers.size) return; padEnd(); });
  root.addEventListener('contextmenu', (e) => e.preventDefault()); // a long press is the app's hold: Android's own menu for it could cancel the finger (02.12.: held and drawn over the map did nothing on the phone)
  return sw;
}
