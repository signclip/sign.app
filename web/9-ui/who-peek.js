// who-peek.js — the button spread upright opens wer (30.11., user: „Animation beim Button vertikal aufzoomen, um in wer,
//            sharing point, groups, swarm zu kommen“).
//
// Purpose:   while two fingers spread upright on the button (gestures-take.js pinch), the button stretches into a
//            capsule along the fingers and shows what opens: wer · sharing point · groups · swarm, one after another as
//            it grows. Past the threshold the capsule is drawn solid (let go = it opens); let go before = it shrinks
//            back. Opening, the view of wer grows out of the button (look.css #sharing.from-button).
// In/out:    peekOf(scale) → { p, ready } (pure, tested) · peek(root, L, scale) draws or updates · peekEnd(root, opened)
//            ends it · openFrom(el, L) lets the view grow out of the button.
// Depends:   browser (DOM, Element.animate) except peekOf.
// Test:      tests/ui.test.mjs (peekOf).
// Limits:    opens from scale 1.15 (as before, gestures-take.js); fully grown at 1.6: 3.2 × the button's height, ≥ 104 px wide; four labels.

export const OPEN_AT = 1.15;
const LABELS = ['wer', 'sharing point', 'groups', 'swarm'];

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
    el.innerHTML = LABELS.map((w) => `<span>${w}</span>`).join('');
    root.appendChild(el);
  }
  const d = 2 * b.r, w = d + (Math.max(d, 104 * (L.k ?? 1)) - d) * Math.min(1, 2 * p), h = d * (1 + 2.2 * p); // wider first (room for the words), then taller
  Object.assign(el.style, { left: `${b.x - w / 2}px`, top: `${b.y - h / 2}px`, width: `${w}px`, height: `${h}px`, borderRadius: `${w / 2}px` });
  el.classList.toggle('ready', ready);
  [...el.children].forEach((s, i) => { s.style.opacity = String(Math.max(0, Math.min(1, p * LABELS.length - i))); }); // they come one after another as it grows
}

export function peekEnd(root, opened) {
  const el = root?.querySelector('.who-peek');
  if (!el) return;
  const a = el.animate?.(opened ? [{ opacity: 1 }, { opacity: 0, transform: 'scale(1.6)' }] : [{ opacity: 1 }, { opacity: 0, transform: 'scaleY(.4)' }], { duration: opened ? 260 : 200, easing: 'ease-in', fill: 'forwards' });
  if (a) a.onfinish = () => el.remove(); else el.remove();
}

/** The view of wer grows out of the button: a circle from its centre to the whole screen. */
export function openFrom(el, L) {
  if (!el || !L?.button) return;
  el.style.setProperty('--ox', `${L.button.x}px`);
  el.style.setProperty('--oy', `${L.button.y}px`);
  el.classList.remove('from-button'); void el.offsetWidth; el.classList.add('from-button');
  setTimeout(() => el.classList.remove('from-button'), 500);
}
