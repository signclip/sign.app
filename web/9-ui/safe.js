// safe.js — where the screen is free for the app: the edges a phone keeps for itself (28.11.).
//
// Purpose:   the page fills the whole screen (viewport-fit=cover): picture and colour reach every edge. But an
//            iPhone keeps its bottom edge for the home bar (swipe up = leave the app, 34 px in portrait, 21 px across),
//            and across, the side with the camera notch (≈ 47–62 px). Before 28.11. the context row lay in the home
//            bar's swipe and, across, the line's end under the notch. The browser tells these edges only to CSS
//            (env(safe-area-inset-…)); insets() reads them once from a hidden element and again when the screen turns.
//            The layout then keeps the row above the home bar and the line's ends clear of the notch; the colour
//            behind still reaches the edge. Android (APK) sets its own margins; there and on a computer all are 0.
// Depends:   the document (tests give none: all 0)
// Test:      tests/ui.test.mjs ("safe edges")
// Limits:    one hidden element, read after a turn or resize (≈ 0.1 ms) · the top edge is not used: in Safari and in
//            the installed web app the status bar lies above the page (status bar style "default").

const ZERO = Object.freeze({ top: 0, right: 0, bottom: 0, left: 0 });
let probe = null, last = ZERO;

/** The free edges in CSS px: { top, right, bottom, left }. native: the APK keeps its own margins (all 0 here). */
export function insets(doc = globalThis.document, { native = Boolean(globalThis.Capacitor?.isNativePlatform?.()) } = {}) {
  if (native || !doc?.createElement || !doc.body) return ZERO;
  if (!probe) {
    probe = doc.createElement('div');
    probe.setAttribute('aria-hidden', 'true');
    probe.style.cssText = 'position:fixed;left:0;top:0;width:0;height:0;visibility:hidden;pointer-events:none;'
      + 'padding:env(safe-area-inset-top,0px) env(safe-area-inset-right,0px) env(safe-area-inset-bottom,0px) env(safe-area-inset-left,0px)';
    doc.body.appendChild(probe);
  }
  const cs = globalThis.getComputedStyle?.(probe);
  if (!cs) return last;
  const px = (v) => Math.max(0, Math.round(parseFloat(v) || 0));
  last = { top: px(cs.paddingTop), right: px(cs.paddingRight), bottom: px(cs.paddingBottom), left: px(cs.paddingLeft) };
  return last;
}

/**
 * The size the layout works in (app.js size()): the screen without the home bar below – unless the keyboard is
 * open (it covers the bar) – and with the notch side as the least margin of the line's ends.
 * screen: { w, h, keyboard } · edges: insets() → { w, h, keyboard, pad }
 */
export function within(screen, edges = ZERO) {
  const bottom = screen.keyboard ? 0 : edges.bottom;
  return { ...screen, h: Math.max(0, screen.h - bottom), pad: Math.max(edges.left, edges.right) };
}

/** Safari on iPhone and iPad zooms the page with two fingers on its own (it ignores user-scalable since iOS 10); every
 * zoom in Sign is a gesture of the app (touch-action: none covers the rest). → stop() */
export function noPageZoom(doc = globalThis.document) {
  const stop = (e) => e.preventDefault();
  for (const t of ['gesturestart', 'gesturechange']) doc?.addEventListener?.(t, stop, { passive: false });
  return () => { for (const t of ['gesturestart', 'gesturechange']) doc?.removeEventListener?.(t, stop); };
}
