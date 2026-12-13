// who-peek.js — the button spread upright opens wer (30.11., user: „Animation beim Button vertikal aufzoomen, um in wer,
//            sharing point, groups, swarm zu kommen“).
//
// Purpose:   while two fingers spread upright on the button (gestures-take.js pinch), the button stretches into a
//            capsule along the fingers – no words in it (01.12., user: „kein Text, sondern smooth zum sharing point
//            aufweiten“). Past the threshold the capsule is drawn solid (let go = it opens); let go before = it shrinks
//            back. Opening, the view of wer grows out of the capsule in one movement (look.css #sharing.from-button,
//            set in the same frame the view shows – so its usual rise does not run first: it ran twice). The circle begins
//            at the capsule's size and the class stays until the view is hidden (02.12.: taken away after 500 ms, the view
//            rose a second time).
// In/out:    peekOf(scale) → { p, ready } (pure, tested) · peek(root, L, scale) draws or updates · peekEnd(root, opened)
//            ends it · openFrom(el, L) lets the view grow out of the button.
// Depends:   browser (DOM, Element.animate) except peekOf.
// Test:      tests/ui.test.mjs (peekOf).
// Limits:    opens from scale 1.15 (as before, gestures-take.js); fully grown at 1.6: 3.2 × the button's height, ≥ 104 px wide.

export const OPEN_AT = 1.15;

/** How far the spread is: p 0…1 (1 = fully grown), ready = past the threshold (let go = it opens). */
export const FULL_AT = 1.6; // the capsule fully grown, all four shown (opening is already possible from OPEN_AT)
export function peekOf(scale) {
  const p = Math.max(0, Math.min(1, (scale - 1) / (FULL_AT - 1)));
  return { p, ready: scale >= OPEN_AT };
}

export function peek(root, L, scale) {
  if (!root || !L?.button) return;
  const { p, ready } = peekOf(scale), b = L.button;
  let el = root.querySelector('.who-peek');
  if (!el) {
    el = root.ownerDocument.createElement('div');
    el.className = 'who-peek';
    root.appendChild(el);
  }
  const e = 1 - (1 - p) ** 2, d = 2 * b.r, w = d + (Math.max(d, 104 * (L.k ?? 1)) - d) * e, h = d * (1 + 2.2 * e); // 13.12. (user: „smooth sowohl nach oben und unten gleichzeitig weiten ohne gestrichelte Umrandung“): wider and taller together, up and down from the button's middle, easing out
  Object.assign(el.style, { left: `${b.x - w / 2}px`, top: `${b.y - h / 2}px`, width: `${w}px`, height: `${h}px`, borderRadius: `${w / 2}px` });
  el.classList.toggle('ready', ready);
}

export function peekEnd(root, opened) {
  const el = root?.querySelector('.who-peek');
  if (!el) return;
  if (opened) { el.remove(); return; } // the view grows on from the capsule's size (openFrom): nothing of it stays over it (02.12.)
  const a = el.animate?.([{ opacity: 1 }, { opacity: 0, transform: 'scaleY(.4)' }], { duration: 200, easing: 'ease-in', fill: 'forwards' }); // opened: the view grows out of it, the capsule only fades under it
  if (a) a.onfinish = () => el.remove(); else el.remove();
}

/** The view of wer grows out of the button: a circle from its centre to the whole screen. */
export function openFrom(el, L) {
  if (!el || !L?.button) return;
  const cap = el.ownerDocument.querySelector('.who-peek')?.getBoundingClientRect(); // the circle begins as large as the capsule was: no stop between (02.12.)
  el.style.setProperty('--ox', `${L.button.x}px`);
  el.style.setProperty('--oy', `${L.button.y}px`);
  const W = el.ownerDocument.defaultView?.innerWidth ?? 400, H = el.ownerDocument.defaultView?.innerHeight ?? 800, x = L.button.x, y = L.button.y;
  el.style.setProperty('--or', `${cap ? Math.round(Math.max(cap.width, cap.height) / 2) : L.button.r}px`);
  el.style.setProperty('--rr', `${Math.ceil(Math.hypot(Math.max(x, W - x), Math.max(y, H - y)))}px`); // just to the farthest corner: the growth is seen the whole time
  el.classList.add('from-button'); // in the frame it shows: its usual rise (sheet-up) never starts
  // kept while it is open: taken away earlier (until 02.12. after 500 ms) the animation changed back to sheet-up and the
  // view rose a second time (user: „öffnet sich noch mal, lädt doppelt nach“); away once it is hidden again
  const watch = new (el.ownerDocument.defaultView?.MutationObserver ?? Object)((_, o) => { if (el.hidden) { el.classList.remove('from-button'); o.disconnect(); } });
  watch.observe?.(el, { attributes: true, attributeFilter: ['hidden'] });
}
