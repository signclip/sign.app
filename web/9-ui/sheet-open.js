// sheet-open.js — the emergency sheet opens large out of my card before it is printed or sent (01.12., user: „wenn ich
//                    bei sharing points auf meinem nach oben ziehe, soll nicht der Strich entstehen, sondern eine Animation …
//                    aus dem Feld öffnet sich diese Datei in groß, ich kann sie scrollen, und unten steht das Drucken-Menü“).
//
// Purpose:   the pages of the sheet (1-model/pdf.js Page, which keeps every shape) drawn on canvases, one under the other,
//            in a layer that grows out of the card that was swiped (≈ 0.3 s) and lies above the menu down to its share
//            row – print, save, the apps – which stays where it is. Scroll with a finger; pulled down from the top or the
//            row's choice made = it shrinks back into the card and is gone. Android's web view has no PDF viewer, so the
//            screen draws the same shapes the PDF holds: what is seen is what is printed.
// In / out:  drawPage(canvas, page, cssWidth) · openSheet(pages, { from: DOMRect, bottom: px, onClose, row: html }) → { close() }
// Depends:   a browser (canvas); nothing of the app
// Test:      in Chromium (see the PR); the shapes are those of tests/model.test.mjs (emergency sheet)
// Limits:    A4 pages ≤ 640 px wide on the screen · ≈ 6 pages of ≤ 2000 shapes draw in < 0.1 s · fonts: Helvetica →
//            the phone's sans, Courier → its monospace (widths differ slightly from the paper).

const RAD = Math.PI / 180, MAX_W = 640, GROW_MS = 280;
const FONT = { sans: 'Helvetica, Arial, sans-serif', mono: '"Courier New", Courier, monospace', bold: 'Helvetica, Arial, sans-serif' };

function paint(ctx, { fill = null, stroke = null, width = 1, dash = null } = {}, closed = true) {
  ctx.setLineDash(dash ?? []);
  if (fill && closed) { ctx.fillStyle = fill; ctx.fill(); }
  if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = width; ctx.stroke(); }
}
const SHAPES = {
  text(ctx, x, y, text, { size = 10, font = 'sans', color = '#222222', align = 'left' } = {}) {
    ctx.font = `${font === 'bold' ? 'bold ' : ''}${size}px ${FONT[font] ?? FONT.sans}`;
    ctx.textAlign = align; ctx.textBaseline = 'alphabetic'; ctx.fillStyle = color;
    ctx.fillText(String(text), x, y);
  },
  rect(ctx, x, y, w, h, { r = 0, ...st } = {}) { ctx.beginPath(); if (r && ctx.roundRect) ctx.roundRect(x, y, w, h, r); else ctx.rect(x, y, w, h); paint(ctx, st); },
  line(ctx, x1, y1, x2, y2, st = {}) { ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); paint(ctx, { stroke: '#222222', ...st }, false); },
  poly(ctx, points, { close = false, ...st } = {}) {
    if (points.length < 2) return;
    ctx.beginPath(); points.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y))); if (close) ctx.closePath();
    paint(ctx, st, close || Boolean(st.fill));
  },
  arc(ctx, cx, cy, r, a0, a1, st = {}) { ctx.beginPath(); ctx.arc(cx, cy, r, a0 * RAD, a1 * RAD, a1 < a0); paint(ctx, st); },
  circle(ctx, cx, cy, r, st = {}) { ctx.beginPath(); ctx.arc(cx, cy, r, 0, 2 * Math.PI); paint(ctx, st); },
  curve(ctx, x0, y0, cx, cy, x1, y1, st = {}) { ctx.beginPath(); ctx.moveTo(x0, y0); ctx.quadraticCurveTo(cx, cy, x1, y1); paint(ctx, { stroke: '#222222', ...st }, false); },
  dots(ctx, list, color) { ctx.fillStyle = color; for (const [x, y, d] of list) { ctx.beginPath(); ctx.arc(x, y, d / 2, 0, 2 * Math.PI); ctx.fill(); } },
  segments(ctx, list, color, width = 0.4) { ctx.setLineDash([]); ctx.strokeStyle = color; ctx.lineWidth = width; ctx.lineCap = 'round'; ctx.beginPath(); for (const [a, b, c, d] of list) { ctx.moveTo(a, b); ctx.lineTo(c, d); } ctx.stroke(); ctx.lineCap = 'butt'; },
};

/** One page on a canvas, cssWidth wide (sharp on the phone's pixels). */
export function drawPage(canvas, page, cssWidth) {
  const k = cssWidth / page.w, dpr = Math.min(3, globalThis.devicePixelRatio || 1);
  canvas.style.width = `${cssWidth}px`; canvas.style.height = `${Math.round(page.h * k)}px`;
  canvas.width = Math.round(cssWidth * dpr); canvas.height = Math.round(page.h * k * dpr);
  const ctx = canvas.getContext('2d');
  ctx.setTransform(k * dpr, 0, 0, k * dpr, 0, 0);
  ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, page.w, page.h);
  for (const [name, args] of page.shapes ?? []) { try { SHAPES[name]?.(ctx, ...args); } catch { /* one shape less */ } }
  return canvas;
}

/** The pages, grown out of `from`, above everything down to `bottom` px from the screen's bottom edge. */
export function openSheet(pages, { from = null, bottom = 0, onClose = () => {}, row = '' } = {}) {
  document.querySelector('#sheet-open')?.remove();
  const el = document.createElement('div');
  el.id = 'sheet-open';
  el.style.bottom = `${bottom}px`;
  const w = Math.min(MAX_W, innerWidth - 24);
  const list = document.createElement('div');
  list.className = 'pages';
  for (const p of pages) list.append(drawPage(document.createElement('canvas'), p, w));
  el.append(list);
  if (row) { const r = document.createElement('div'); r.className = 'sheet-row'; r.innerHTML = row; el.append(r); }
  document.body.append(el);
  // grown out of the card: from its middle and size to the whole layer
  const box = el.getBoundingClientRect(), f = from ?? { left: innerWidth / 2 - 30, top: innerHeight - 140, width: 60, height: 60 };
  const origin = `${f.left + f.width / 2 - box.left}px ${f.top + f.height / 2 - box.top}px`, small = `scale(${Math.max(0.05, f.width / box.width).toFixed(3)})`;
  el.style.transformOrigin = origin; el.style.transform = small; el.style.opacity = '0.4';
  requestAnimationFrame(() => requestAnimationFrame(() => { el.style.transition = `transform ${GROW_MS}ms ease-out, opacity ${GROW_MS}ms ease-out`; el.style.transform = 'none'; el.style.opacity = '1'; }));
  let gone = false, y0 = null;
  const close = (tell = true) => {
    if (gone) return; gone = true;
    el.style.transform = small; el.style.opacity = '0';
    setTimeout(() => el.remove(), GROW_MS);
    if (tell) onClose();
  };
  // pulled down from the top = back into the card
  el.addEventListener('touchstart', (e) => { y0 = el.scrollTop <= 0 ? e.touches[0].clientY : null; }, { passive: true });
  el.addEventListener('touchmove', (e) => { if (y0 != null && e.touches[0].clientY - y0 > 90) { y0 = null; close(); } }, { passive: true });
  el.addEventListener('wheel', (e) => { if (el.scrollTop <= 0 && e.deltaY < -60) close(); }, { passive: true });
  return { close: () => close(false), el };
}
