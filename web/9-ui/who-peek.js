// who-peek.js — the button spread upright opens wer (30.11., user: „Animation beim Button vertikal aufzoomen, um in wer,
//            sharing point, groups, swarm zu kommen“).
//
// Purpose:   while two fingers spread upright on the button (gestures-take.js pinch), the button stretches into a
//            capsule along the fingers – no words in it (01.12., user: „kein Text, sondern smooth zum sharing point
//            aufweiten“). Past the threshold the capsule is drawn solid (let go = it opens); let go before = it shrinks
//            back. Opening, the view of wer grows out of the capsule in one movement (look.css #sharing.from-button,
//            set in the same frame the view shows – so its usual rise does not run first: it ran twice).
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
  const d = 2 * b.r, w = d + (Math.max(d, 104 * (L.k ?? 1)) - d) * Math.min(1, 2 * p), h = d * (1 + 2.2 * p); // wider first, then taller
  Object.assign(el.style, { left: `${b.x - w / 2}px`, top: `${b.y - h / 2}px`, width: `${w}px`, height: `${h}px`, borderRadius: `${w / 2}px` });
  el.classList.toggle('ready', ready);
}

export function peekEnd(root, opened) {
  const el = root?.querySelector('.who-peek');
  if (!el) return;
  const a = el.animate?.(opened ? [{ opacity: 1 }, { opacity: 0 }] : [{ opacity: 1 }, { opacity: 0, transform: 'scaleY(.4)' }], { duration: opened ? 160 : 200, easing: 'ease-in', fill: 'forwards' }); // opened: the view grows out of it, the capsule only fades under it
  if (a) a.onfinish = () => el.remove(); else el.remove();
}

/** The view of wer grows out of the button: a circle from its centre to the whole screen. */
export function openFrom(el, L) {
  if (!el || !L?.button) return;
  el.style.setProperty('--ox', `${L.button.x}px`);
  el.style.setProperty('--oy', `${L.button.y}px`);
  el.classList.add('from-button'); // in the frame it shows: its usual rise (sheet-up) never starts
  setTimeout(() => el.classList.remove('from-button'), 500);
}
