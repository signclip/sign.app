// hint.js — the onboarding's pale point (onboarding-steps.js): where the next thing is and which gesture it wants.
//
// Purpose:   no text: a soft ring pulses on the element, a pale point shows the gesture (tap = it presses, swipe = it
//            travels, drag down = it pulls). The animation lives in CSS (look.css .hint.*), so a repaint keeps its phase.
// Depends:   nothing
// Test:      the steps are tested in tests/ui.test.mjs; this needs a browser.
// After the onboarding (30.11., user: „Wie checke ich, dass ich da tippen, klicken, ziehen, Tastatur soll?“): the
//            same point shows three more ways once each, the first time they are possible – write under the take ·
//            spread above it = Similar · spread the button upright = wer (firstHint). Done once = never again (kept in
//            LocalStorage, sign.seen).
// Limits:    one hint at a time; travel distance 70 px × k; the point 8 px × k, shown 3 times, then the ring alone (13.12.).

/** The ways shown once after the onboarding, in this order. */
export const FIRST_WAYS = ['write', 'similar', 'who'];
/**
 * Which way to show now (30.11.): the first not yet done that is possible. st: take state · seen: Set of done ways ·
 * takes: how many takes there are. → { step, role, gesture } | null
 */
export function firstHint(st, seen, takes = 0) {
  if (!st || st.onboard?.on || st.typing || st.share || st.rec !== 'idle' || st.similar !== 'closed' || st.chosenLine != null) return null;
  if (!seen.has('write')) return { step: 'write', role: 'context', gesture: 'tap' };
  if (takes >= 1 && !seen.has('similar')) return { step: 'similar', role: 'above', gesture: 'spread' };
  if (takes >= 1 && !seen.has('who')) return { step: 'who', role: 'button', gesture: 'spread' };
  return null;
}

/** → SVG text (empty when there is no hint). h: hintOf() · L: take layout · sharing: sharing-view layout or null */
export function hintSvg(h, { L, sharing = null }) {
  if (!h?.role || !L) return '';
  let x, y;
  if (h.role === 'button') ({ x, y } = L.button);
  else if (h.role === 'hello' && sharing?.hello) ({ x, y } = sharing.hello);
  else if (h.role === 'chip:offer') { x = L.cx; y = L.cy + L.ry + L.nowOff; }
  else if (h.role === 'context') { x = L.cx; y = L.queueY; }
  else if (h.role === 'above') { x = L.cx; y = Math.max(40 * L.k, (L.button.y - L.button.r) / 2); } // over the take: where spreading opens Similar
  else return '';
  const d = 70 * L.k;
  const move = { 'swipe-left': [-d, 0], 'swipe-up': [0, -d], 'drag-down': [0, d * 0.8] }[h.gesture] ?? [0, 0];
  const r = (h.role === 'button' ? L.button.r : 22 * L.k) + 10 * L.k;
  if (h.gesture === 'spread') { // two fingers moving apart, upright
    const g = 34 * L.k, dot = (8 * L.k).toFixed(1), at = (dy, to) => `<circle class="hint spread" style="--dx:0px;--dy:${to.toFixed(0)}px" cx="${x.toFixed(1)}" cy="${(y + dy).toFixed(1)}" r="${dot}"/>`;
    return (h.role === 'button' ? `<circle class="hint-ring" cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${r.toFixed(1)}"/>` : '') + at(-g / 3, -g) + at(g / 3, g);
  }
  return `<circle class="hint-ring" cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${r.toFixed(1)}"/>`
    + `<circle class="hint ${h.gesture ?? 'tap'}" style="--dx:${move[0].toFixed(0)}px;--dy:${move[1].toFixed(0)}px" cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${(8 * L.k).toFixed(1)}"/>`;
}
