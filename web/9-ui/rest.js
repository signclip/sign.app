// rest.js — the web app closed: the ground and one point where the button was; a touch, and the app opens out of it.
//
// Purpose:   22.12. (user: „Wenn ich sehr lange … halte soll sich die App schließen · Mit animation“). An app on
//            Android closes itself (closing.js leave). A page may not: a browser closes only a window that a script opened
//            or that never went anywhere, an iPhone none at all. So the page is loaded anew at rest: no camera, no sound,
//            no storage, no connection – nothing of the app runs, only this file. Closed until it is touched, or until I
//            come back to it (its icon tapped again), then it starts as at any opening.
// Depends:   the browser's sessionStorage (this tab, gone with it); closing.js draws the same point before it
// Test:      tests/closing.test.mjs
// Limits:    one element, no timer · a browser that keeps no sessionStorage (private, blocked): the app simply starts anew.

const KEY = 'sign.rest';

/** Load the page anew, at rest. look: { x, y, r, ground, point } – where the point lies and in which tones. */
export function toRest(look, { session = globalThis.sessionStorage, load = () => globalThis.location.replace(location.pathname + location.search) } = {}) { // without what stood after the #
  try { session.setItem(KEY, JSON.stringify(look)); } catch { /* it starts anew instead */ }
  load();
}

/** At rest? Then show the point and wait for a touch. → the look it had, once touched · null: nothing to wait for */
export async function atRest({ session = globalThis.sessionStorage, doc = globalThis.document } = {}) {
  let look = null;
  try { look = JSON.parse(session.getItem(KEY)); session.removeItem(KEY); } catch { /* none kept */ }
  if (!look || !doc?.body) return null;
  doc.documentElement.style.setProperty('--rest', look.ground);
  const el = doc.createElement('button');
  el.id = 'rest'; el.setAttribute('aria-label', 'Sign');
  el.innerHTML = `<i style="left:${look.x}px;top:${look.y}px;width:${2 * look.r}px;height:${2 * look.r}px;background:${look.point}"></i>`;
  doc.body.append(el);
  await new Promise((go) => {
    let away = doc.visibilityState === 'hidden', down = false;
    const seen = () => { if (doc.visibilityState === 'hidden') away = true; else if (away) wake(); }; // left and come back: its icon was tapped again
    const wake = () => { doc.removeEventListener('visibilitychange', seen); go(); };
    doc.addEventListener('visibilitychange', seen);
    el.addEventListener('pointerdown', () => { down = true; });
    el.addEventListener('click', (e) => { if (down || !e.detail) wake(); }); // the finger that closed the app lifts here: a click with no touch before it opens nothing · detail 0 = a keyboard, a screen reader
  });
  el.classList.add('wakes');
  doc.documentElement.style.removeProperty('--rest'); // the app sets the tones itself (colours.js)
  return { ...look, el };
}
