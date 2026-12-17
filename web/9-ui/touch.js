// touch.js — fingers on an element → swipe.js events, each with the role under the finger where it came down.
//
// Purpose:   the only wavelet that listens to pointer events. The role is data-role of the element (or its nearest parent
//            with one) at the first contact; a second finger reports its own role (pinch: roles of both). Android's
//            back gesture starts at the very edge: touches within EDGE px of the left/right edge are left alone.
// Depends:   browser; swipe.js
// Test:      the classifier is tested in tests/ui.test.mjs; this needs a browser.
//            What a finger rests on shows it (27.11., user: "visuelles Feedback"): the element with the role gets the
//            class "down" until the finger lifts, moves 12 px away or a second finger comes; look.css says how that
//            looks (a little darker). The app catches every touch itself, so the browser's own :active never shows.
// Limits:    two fingers; a trackpad's pinch counts as two fingers across round the pointer (17.12.), its end 160 ms after the last step; hold checked every 60 ms; "down" on one element at a time, never on the whole screen. Focus never moves by a touch: whoever wants the keyboard gone
//            blurs the field itself (gestures-take.js).

import { Swipe } from './swipe.js';

const EDGE = 12;
export const roleAt = (el) => el?.closest?.('[data-role]')?.dataset.role ?? null;

/** Listen on root; onEvent(event, domEvent) gets every swipe.js event; onMove(event) every drag/pinch step. */
export function listen(root, onEvent) {
  const sw = new Swipe({ w: innerWidth, h: innerHeight });
  let timer = null;
  const emit = (list, e) => { for (const ev of list) onEvent(ev, e); };
  let pressed = null, from = null;
  const release = () => { pressed?.classList?.remove('down'); pressed = null; from = null; };
  root.addEventListener('pointerdown', (e) => {
    if (e.clientX < EDGE || e.clientX > innerWidth - EDGE) return;
    e.preventDefault(); // no mouse events made up after the touch (17.11.): they took the focus from the typing field at once, the keyboard never came
    sw.resize(innerWidth, innerHeight);
    const under = document.elementFromPoint(e.clientX, e.clientY), role = roleAt(under), el = under?.closest?.('[data-role]') ?? null;
    release();
    if (!sw.fingers.size && el && el !== root && el.dataset.role !== 'screen') { pressed = el; from = { x: e.clientX, y: e.clientY }; el.classList.add('down'); }
    emit(sw.down(e.pointerId, e.clientX, e.clientY, e.timeStamp, role), e);
    if (!timer) timer = setInterval(() => emit(sw.tick(performance.now()), null), 60);
    try { root.setPointerCapture(e.pointerId); } catch { /* older browsers */ }
  });
  root.addEventListener('pointermove', (e) => {
    if (from && Math.hypot(e.clientX - from.x, e.clientY - from.y) > 12) release(); // it is being moved, not pressed
    emit(sw.move(e.pointerId, e.clientX, e.clientY, e.timeStamp), e);
  });
  const end = (e) => {
    release();
    emit(sw.up(e.pointerId, e.clientX, e.clientY, e.timeStamp), e);
    if (!sw.fingers.size) { clearInterval(timer); timer = null; }
  };
  root.addEventListener('pointerup', end);
  root.addEventListener('pointercancel', () => { release(); sw.cancel(); clearInterval(timer); timer = null; });
  // a trackpad's pinch (17.12., TODO touch: „a trackpad's pinch on a computer or iPad = the app's own zoom“): Chrome, Edge and
  // Firefox send it as wheel with ctrlKey, Safari as gesturechange. Both become the pinch two fingers make on the screen, across,
  // round the pointer – the same zoom. On an iPhone the fingers on the glass send gesture… too: those come by pointer events already.
  const pad = { scale: 1, x: 0, y: 0, timer: 0, on: false };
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
