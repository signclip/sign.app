// cove-view.js — how cove looks: one line where similar's takes lie, the rails of similar around it (05.12., user:
// „in der Linie horizontal scrollbar … horizontal zusammenziehen, auseinanderzoomen … über die Datumsleiste einen
// Bereich … in Echtzeit … falls nichts ausgewählt, alles … zusammenschieben, keine Buchstaben geclustert“;
// „wie zeige ich das offen in cove mit einer Overview“).
//
// Purpose:   inside the box of similar (layout.js similarBox), top to bottom:
//              overview   the whole line in the width of the box: fjord given and used per column, the part the
//                         line shows marked (tap or drag there = go there)
//              words      what the cove is · used / given · total · the span of the date rail (nothing chosen = all)
//              ways       arcs between two cards: a stream that ran between two sharing points, thick by bytes
//              the line   every card as wide as its fjord given, filled from below as high as it was used at the end
//                         of the span · zoomed out, cards narrower than 14 px are thin slivers pushed together
//              ends       the part of a stream that lies on a card (05.12.): from its top a short arc leaves to where
//                         it went (coral) or comes from where it came (mint), the other end named · tap = follow it
//              changing   one finger holds a card, the other pulls: a pill says the fjord given it will have
//              the whole  one card per cluster (06.12.): as long as all its fjord given, one line along its bottom as
//                         long as the average given, filled as high as used on average, seen through; behind the fill
//                         a blue line at the bottom as long as the average given; out and in in multiples of the
//                         fill: a dot = all the fjord used, in a row outwards, a line for the rest; marks 4 % of the
//                         card's width; a dot per account spread along the bottom, one under the blue line; the
//                         lines to the connected sharing points leave downwards · numbers at their measure
//            Every number shown as structure: widths, heights, thickness; the bytes in words only in the words line.
// Depends:   1-model/cove-line.js
// Test:      tests/cove.test.mjs
// Limits:    only what the window shows is drawn: ≤ 400 cards as cards, more as slivers in one path · ≤ 60 ways drawn
//            (the thickest; 12 when the cards are slivers) · the overview and the streams of slivers: one column per pixel.

import { lineOf, shownIn, streamsIn, usedAt, endsOf, stubsOf, bytesShown } from '../1-model/cove-line.js';

const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const f1 = (n) => Number(n).toFixed(1);
const cut = (s, n) => (String(s ?? '').length > n ? `${String(s).slice(0, Math.max(1, n - 1))}…` : String(s ?? ''));
const dayShown = (t) => { const d = new Date(t); return `${d.getDate()}.${d.getMonth() + 1}.`; };

/** How long the blue line of the average is: the average given, at most a third of the card, at least 8 px. */
export const avgLength = (iw, n, k = 1) => Math.max(8 * k, Math.min(iw / Math.max(1, n), iw / 3));
/**
 * One width scale for every card of the whole (06.12., user: „Anteil von durchschnittlichem Konto plus in und out
 * Flussdiagramm ist höchstens die Breite des sharing points“): px per byte, so that on every card the blue line plus
 * out to its left plus in to its right – the lines and the bands below – fit its width.
 * items: the whole's cards · widthOf(item) → its inner width in px.
 */
/** The largest scale at which one card's chains, its blue line and its circles fit it (px per byte) · Infinity = nothing to draw. */
export function fitOne(x, iw, k = 1, height = Infinity) {
  const side = (iw - avgLength(iw, x.n, k)) / 2, big = Math.max(x.used ?? 0, x.out ?? 0, x.in ?? 0);
  return big > 0 && side > 0 ? Math.min(side / big, x.used > 0 ? height / x.used : Infinity) : Infinity;
}
export function kappaOf(items, widthOf, k = 1, height = Infinity) {
  // the scale is set by the cards with room to draw (06.12.: a card narrower than 64 px – its numbers hidden – would shrink every
  // chain; its own chain stops at its edge, the number says it) · a circle's diameter, the fjord used, fits the card's height
  let kappa = Infinity, any = Infinity;
  for (const x of items) {
    if (x.me) continue;
    const iw = widthOf(x), fit = fitOne(x, iw, k, height);
    if (!Number.isFinite(fit)) continue;
    any = Math.min(any, fit);
    if (iw >= 64 * k) kappa = Math.min(kappa, fit);
  }
  return Number.isFinite(kappa) ? kappa : Number.isFinite(any) ? any : 0;
}

/**
 * What happened in the span, by wavelet, in four regions and three colours (07.12., user: „Die Logik soll komplett neu geschrieben
 * werden · es gibt die drei Farben in, out, bereits drin · nominal Strich zeigen, wie viel einzelne Dateien · wie viel Bewegung
 * insgesamt als Kreise, Ellipsen · Kreis stellt die Größe von gefüllt dar, Ellipse ist ein Teil · die Bereiche: oben drüber
 * kopiert (Dateien, die am Ende der Metadatenauswahl nicht mehr da sind, kopiert) · gegeben ohne gefüllt (Dateien, die am Ende
 * nicht mehr da sind) · in gefüllt (Dateien, die noch da sind) · unten drunter (Dateien, die noch da sind, kopiert)“).
 *   regions  where a wavelet is at the end of the span – each wavelet in one: above (gone, copied) · white (gone) · fill (still
 *            here) · below (still here, copied) · copied = copied here from another sharing point or copied away to one
 *   colours  in (written in the span: came or copied here) · out (read in the span) · there (lay there before the span) –
 *            a wavelet can be in and out at once, there and out at once
 *   wavelets    the bytes of its different wavelets, each once: the lines
 *   moved    the bytes it moved, as often as it moved: the circles · in and out only, what lay there moved nothing
 * From the 24 cases of the wavelets counted (touched.mjs, flow-count.js) · what lay there untouched counts in the fill · what the
 * streams moved beyond the wavelets counted (index, keys, a wavelet counted before the span) counts as moved in the fill, its wavelets
 * unknown. Without the cases: the moved in the fill, the wavelets unknown (null).
 *   both     how much of one line lies in another (07.12., user: „jeweils wie viel von dem einen Strich in dem anderen steckt“):
 *            thereOut = lay there and read · inOut = came and read · in and there never share a wavelet
 * → { above|white|fill|below: { in|out|there: { wavelets, moved }, both: { thereOut, inOut } }, counted }
 */
export function regionsOf(card) {
  const R = Object.fromEntries(REGIONS.map((r) => [r, { ...Object.fromEntries(COLOURS.map((c) => [c, { files: 0, moved: 0 }])), both: { thereOut: 0, inOut: 0 } }]));
  const cells = card.touched?.cells, used = card.used ?? 0;
  if (!cells) {
    R.fill.in.moved = card.in ?? 0; R.fill.out.moved = card.out ?? 0;
    for (const r of REGIONS) { for (const c of COLOURS) R[r][c].files = null; R[r].both = null; }
    return { ...R, counted: false };
  }
  let here = 0, movedIn = 0, movedOut = 0;
  for (const [key, [bytes, read, wrote]] of Object.entries(cells)) {
    const [origin, seen, away, gone] = key.split('.'), copied = origin === 'copied' || away === '1';
    const region = gone === '1' ? (copied ? 'above' : 'white') : copied ? 'below' : 'fill', at = R[region];
    if (origin === 'came' || origin === 'copied') { at.in.files += bytes; at.in.moved += wrote; movedIn += wrote; }
    if (seen === '1') { at.out.files += bytes; at.out.moved += read; movedOut += read; }
    if (origin === 'before') at.there.files += bytes;
    if (seen === '1') { if (origin === 'before') at.both.thereOut += bytes; else at.both.inOut += bytes; } // read: it lay there, or it came
    if (gone !== '1') here += bytes;
  }
  R.fill.there.files += Math.max(0, used - here); // lay there, untouched
  R.fill.in.moved += Math.max(0, (card.in ?? 0) - movedIn); R.fill.out.moved += Math.max(0, (card.out ?? 0) - movedOut); // moved beyond the wavelets counted
  return { ...R, counted: true };
}
export const REGIONS = ['above', 'white', 'fill', 'below'], COLOURS = ['out', 'there', 'in'];

/**
 * A chain of the moved bytes (06.12., user: „2 TB mit 4400 GB: zwei Punkte mit Durchmesser 20x und eine Ellipse mit Höhe 20x
 * und Breite 4x“): from edge outwards (dir -1 left, 1 right) the last part as an ellipse, d high and as wide as its part of
 * the fjord used, then a circle d per whole fjord used · stops at the card's edges (0 … iw) – the number says the rest.
 * → [{ cx, w }]
 */
export function chainOf(bytes, used, d, edge, dir, iw) {
  const times = bytes > 0 && used > 0 ? bytes / used : 0, count = times > 0 ? Math.ceil(times - 1e-9) : 0, last = count ? times - (count - 1) : 0, marks = [];
  let x = edge;
  for (let i = 0; i < count; i++) {
    const mw = i === 0 ? last * d : d, cx = x + (dir * mw) / 2;
    if (cx - mw / 2 < -0.5 || cx + mw / 2 > iw + 0.5) break;
    marks.push({ cx, w: mw });
    x += dir * mw;
  }
  return marks;
}

/**
 * Where a card's measures lie (06.12./07.12.): d = the fjord used in the one scale (kappa), the diameter of a circle · the
 * column between the fine lines = the average given, its blue line on the fill's line · a dot per account on that line, in
 * the middle of its share of the width (its fjord given). → { line, accounts, d, floor, full, iw, mid }
 */
export function dotsOf(card, w, h, k = 1, fh = 0, kappa = 0) {
  const n = Math.max(1, card.n ?? 1), iw = Math.max(0, w - 8), floor = h - 4, mid = iw / 2, full = Math.max(2, fh || (floor - 40 * k));
  const L = avgLength(iw, n, k), used = Math.max(1, card.used ?? 0), d = Math.max(1, used * (kappa || ((iw - L) / 2) / used));
  const fillY = floor - Math.max(0, fh), accounts = [], sizes = card.sizes?.length ? card.sizes : Array.from({ length: Math.min(n, 2000) }, () => 1);
  const all = sizes.reduce((a, b) => a + b, 0) || 1;
  let at = 0;
  sizes.forEach((g, j) => { accounts.push({ x: ((at + g / 2) / all) * iw, y: fillY, j }); at += g; });
  return { line: { x: mid - L / 2, w: L, y: fillY }, accounts: accounts.filter((p) => p.x > 2 && p.x < iw - 2), d, floor, full, iw, mid };
}

/**
 * Inside a card (the whole, or alone in the line): the fill, the blue line of the average with its fine lines, a dot per
 * account; per region the three lines of wavelets and the chains of moved bytes; the numbers at their measure – the fjord given
 * and used at -45°, how many accounts above the blue line, the average under it, the in and out moved upright beside their
 * lines. Every mark tells its words and bytes when wiped over (data-num). → { under, over, outside }
 *   lines   in the column: out at the out fine line, there in the middle, in at the in fine line · at the fill's measure
 *   chains  out leftwards from the out fine line, in rightwards from the in fine line · a circle = the fjord used
 *   where   fill: up from the bottom · white: up from the fill's line · above: up from the card's top · below: down from its bottom
 *   rims    (07.12., user: „in gegeben ohne gefüllt weißer Rand, und obendrüber und unten drunter grauer Rand“) the white: white ·
 *           above and below: grey · the fill: its colour
 */
let clips = 0;
function pieces(card, w, h, k, fh, kappa, i = 0) {
  const roomy = w - 8 >= 64 * k, top = 22 * k;
  const t = (x, y, text, a = 'start', cls = 'cv-num', role = '') => `<text class="${cls}"${role ? ` data-role="cove:sort:${role}"` : ''} x="${f1(x)}" y="${f1(y)}" text-anchor="${a}">${esc(text)}</text>`;
  /** At -45°, ending at (x, y) (07.12., user: „Gesamt gefüllt und gesamt gegeben in -45° Winkel schreiben“). */
  const slant = (x, y, text, cls, role) => `<text class="${cls}"${role ? ` data-role="cove:sort:${role}"` : ''} x="${f1(x)}" y="${f1(y)}" text-anchor="end" transform="rotate(-45 ${f1(x)} ${f1(y)})">${esc(text)}</text>`;
  const up = (x, y, text, cls, role) => `<text class="${cls}"${role ? ` data-role="cove:sort:${role}"` : ''} x="${f1(x)}" y="${f1(y)}" text-anchor="start" transform="rotate(-90 ${f1(x)} ${f1(y)})">${esc(text)}</text>`;
  const D = dotsOf(card, w, h, k, fh, kappa), { floor, d, iw } = D, fillTop = floor - fh, used = Math.max(1, card.used ?? 0), sc = fh / used;
  const under = [], over = [], outside = [];
  over.push(`<path class="cv-avg" d="M${f1(D.line.x)} ${f1(D.line.y)}h${f1(D.line.w)}"/><path class="cv-avg-side" d="M${f1(D.line.x)} ${f1(floor)}V${f1(top)}M${f1(D.line.x + D.line.w)} ${f1(floor)}V${f1(top)}"/>`);
  for (const p of D.accounts) over.push(`<circle class="cv-dot-account" cx="${f1(p.x)}" cy="${f1(p.y)}" r="${f1(1.8 * k)}"/><circle class="cv-hit" data-role="cove:acc:${i}:${p.j}" cx="${f1(p.x)}" cy="${f1(p.y)}" r="${f1(9 * k)}"/>`); // tap = that account alone · pull down = zoom in there
  const G = regionsOf(card), lw = 3 * k, gap = 1 * k;
  const said = { above: 'gone, copied', white: 'gone', fill: 'still here', below: 'still here, copied' }, colour = { in: 'came in', out: 'read', there: 'lay there' };
  /** Where a region starts and which way it grows: y of its base, dir -1 up, 1 down · inside the card or out of it. */
  const at = { fill: [floor, -1, false], white: [fillTop, -1, false], above: [0, -1, true], below: [h - 2, 1, true] };
  const lineX = { out: D.line.x + gap, there: D.line.x + D.line.w / 2 - lw / 2, in: D.line.x + D.line.w - gap - lw };
  for (const r of REGIONS) {
    const [base, dir, out] = at[r], sink = out ? (svg) => outside.push({ svg }) : (svg) => over.push(svg);
    // the lines: the wavelets, each once · inside each a thin stripe of the other colour, from its base: how much of it lies in the
    // other line (07.12., user: „jeweils wie viel von dem einen Strich in dem anderen steckt“) – blue and mint: how much of them
    // was read (coral) · coral: how much of it lay there (blue), then how much came (mint)
    /** A piece of a line along the region's way: from (bytes from its base) · len (bytes) · inside the card or beyond its top. */
    // out of the card a line runs as far as its bytes in the card's measure: gone 3× the fill = 3 fill heights beyond (07.12.)
    const piece = (x, wd, from, len, cls, num) => {
      const a0 = from * sc, a1 = (from + len) * sc; if (a1 - a0 <= 0.3) return;
      const yOf = (v) => base + dir * v, y0 = Math.min(yOf(a0), yOf(a1)), hh = Math.abs(a1 - a0), attr = num ? ` data-num="${esc(num)}"` : '';
      if (out || dir > 0 || yOf(a1) >= 0) { sink(`<rect class="${cls}"${attr} x="${f1(x)}" y="${f1(y0)}" width="${f1(wd)}" height="${f1(hh)}"/>`); return; }
      const cutAt = Math.max(0, yOf(a0)); // up past the card's top: the rest outside it
      if (yOf(a0) > 0) over.push(`<rect class="${cls}"${attr} x="${f1(x)}" y="0" width="${f1(wd)}" height="${f1(yOf(a0))}"/>`);
      outside.push({ svg: `<rect class="${cls}" x="${f1(x)}" y="${f1(yOf(a1))}" width="${f1(wd)}" height="${f1(cutAt - yOf(a1))}"/>` });
    };
    const both = G[r].both, iw2 = 1.2 * k;
    for (const c of COLOURS) {
      const wavelets = G[r][c].files; if (!(wavelets > 0)) continue;
      piece(lineX[c], lw, 0, wavelets, `cv-files ${c}`, `${colour[c]} · ${said[r]} · ${bytesShown(wavelets)} in files`);
      if (!both) continue;
      const mid2 = lineX[c] + (lw - iw2) / 2;
      if (c === 'there' && both.thereOut > 0) piece(mid2, iw2, 0, both.thereOut, 'cv-inner out', `lay there and read · ${said[r]} · ${bytesShown(both.thereOut)} in files`);
      if (c === 'in' && both.inOut > 0) piece(mid2, iw2, 0, both.inOut, 'cv-inner out', `came and read · ${said[r]} · ${bytesShown(both.inOut)} in files`);
      if (c === 'out') { piece(mid2, iw2, 0, both.thereOut, 'cv-inner there', `read, lay there · ${said[r]} · ${bytesShown(both.thereOut)} in files`); piece(mid2, iw2, both.thereOut, both.inOut, 'cv-inner in', `read, came · ${said[r]} · ${bytesShown(both.inOut)} in files`); }
    }
    // the chains: the moved bytes, as often as they moved
    for (const c of ['out', 'in']) {
      const moved = G[r][c].moved; if (!(moved > 0)) continue;
      const marks = chainOf(moved, used, d, c === 'out' ? D.line.x : D.line.x + D.line.w, c === 'out' ? -1 : 1, iw), cy = base + (dir * d) / 2;
      for (const m of marks) sink(`<ellipse class="cv-moved ${c} in-${r}" data-num="${colour[c]} · ${said[r]} · ${bytesShown(moved)} moved" cx="${f1(m.cx)}" cy="${f1(cy)}" rx="${f1(Math.max(0.5, m.w / 2 - 0.75))}" ry="${f1(Math.max(0.5, d / 2 - 0.75))}"/>`);
    }
  }
  // the numbers at their measure
  if (roomy) {
    for (const c of ['out', 'in']) {
      const bytes = c === 'out' ? card.out ?? 0 : card.in ?? 0; if (!(bytes > 0)) continue;
      const wide = D.line.w >= 2 * (lw + 14 * k), x = wide ? (c === 'out' ? D.line.x + lw + 11 * k : D.line.x + D.line.w - lw - 3 * k) : c === 'out' ? D.line.x - 3 * k : D.line.x + D.line.w + 12 * k;
      over.push(up(x, wide ? floor - 4 * k : floor - d - 6 * k, bytesShown(bytes), `cv-num on-${c}`, c));
    }
    over.push(slant(iw - 4 * k, 14 * k, bytesShown(card.given ?? 0), 'cv-num', 'given')); // top right: the fjord given in all
    over.push(slant(iw - 4 * k, fillTop + 14 * k, bytesShown(card.used ?? 0), 'cv-num in-fill', 'used')); // inside the fill: the fjord used in all
    over.push(t(D.line.x + D.line.w / 2, fillTop - 6 * k, String(card.n ?? 1), 'middle', 'cv-num')); // above the blue line: how many accounts
    over.push(t(D.line.x + D.line.w / 2, fillTop + 13 * k, bytesShown(card.piece ?? 0), 'middle', 'cv-num avg in-fill')); // under it: the average given
  }
  const svgOf = (parts, cls) => `<svg class="cv-pieces ${cls}" width="${f1(w)}" height="${f1(h)}"><g transform="translate(2 -2)">${parts.join('')}</g></svg>`; // inside the border, the fill 2 px further in
  return { under: svgOf(under, 'under'), over: svgOf(over, 'over'), outside };
}

/** Where things lie in the box. box { x, y, w, h } · k = the screen's measure → rows */
export function coveLayout(box, k = 1) {
  const over = { y: box.y, h: 14 * k }, words = { y: box.y + 30 * k }, ways = { y: box.y + 44 * k, h: 64 * k };
  const top = ways.y + ways.h, ch = Math.max(60 * k, Math.min(220 * k, box.h - (top - box.y) - 16 * k));
  return { over, words, ways, line: { y: top, h: ch } };
}
/** The whole (06.12.: „nach unten die Connection zu sharing points“): the cards higher, the ways and ends below them. */
export function wholeLayout(box, k = 1) {
  const over = { y: box.y, h: 14 * k }, words = { y: box.y + 30 * k }, top = box.y + 44 * k, below = 72 * k;
  const ch = Math.max(60 * k, Math.min(240 * k, box.h - (top - box.y) - below - 8 * k));
  return { over, words, ways: { y: top + ch, h: below }, line: { y: top, h: ch }, down: true };
}
/** px per byte that shows the whole line in the box. */
export const fitOf = (line, box) => box.w / Math.max(1, line.bytes);

/**
 * model: { title, items (chosen), entries, span: [from, to] | null, frame, scale (px per byte, null = fit), x (px) }
 * box { x, y, w, h } · k → { html, svg }
 */
export function coveView(model, box, k = 1) {
  const R = model.whole ? wholeLayout(box, k) : coveLayout(box, k), line = lineOf(model.items ?? []), fit = fitOf(line, box);
  const scale = model.scale ?? fit, x0 = Math.max(0, model.x ?? 0), html = [], svg = [], above = [];
  const end = model.span?.[1] ?? Infinity, flows = streamsIn(model.entries ?? [], model.span ? { from: model.span[0], to: model.span[1] } : {});
  // the overview: the whole line, one column per pixel
  const cols = Math.max(1, Math.floor(box.w)), g = new Float64Array(cols), u = new Float64Array(cols);
  for (const c of line.cards) { const i = Math.min(cols - 1, Math.floor((c.x + c.w / 2) * fit)); g[i] += c.w; u[i] += Math.min(c.w, usedAt(c.item, end)); }
  let back = '', fill = '';
  for (let i = 0; i < cols; i++) if (g[i] > 0) { back += `M${f1(box.x + i)} ${f1(R.over.y)}h1v${f1(R.over.h)}h-1z`; const h = R.over.h * Math.min(1, u[i] / g[i]); if (h > 0) fill += `M${f1(box.x + i)} ${f1(R.over.y + R.over.h - h)}h1v${f1(h)}h-1z`; }
  svg.push(`<path class="cv-over-given" d="${back}"/><path class="cv-over-used" d="${fill}"/>`);
  const wx = box.x + (x0 / scale) * fit, ww = Math.max(4, (box.w / scale) * fit);
  svg.push(`<rect class="cv-window" x="${f1(wx)}" y="${f1(R.over.y - 3 * k)}" width="${f1(Math.min(ww, box.x + box.w - wx))}" height="${f1(R.over.h + 6 * k)}" rx="${f1(4 * k)}"/>`);
  if (model.range) { const [r0, r1] = model.range; svg.push(`<rect class="cv-range" x="${f1(box.x + Math.min(r0, r1) * fit)}" y="${f1(R.over.y - 5 * k)}" width="${f1(Math.max(3, Math.abs(r1 - r0) * fit))}" height="${f1(R.over.h + 10 * k)}" rx="${f1(4 * k)}"/>`); } // the range chosen on the overview: the whole takes it
  html.push(`<span class="cv-over" data-role="cove:over" style="left:${f1(box.x)}px;top:${f1(R.over.y - 6 * k)}px;width:${f1(box.w)}px;height:${f1(R.over.h + 12 * k)}px"></span>`);
  const fr = model.frame ?? {}, span = model.span ? `${dayShown(model.span[0])} – ${dayShown(model.span[1])}` : 'all';
  if (model.whole) { /* the numbers stand at their measures inside the cards (pieces) */
  } else html.push(`<span class="cv-words" style="left:${f1(box.x)}px;top:${f1(R.words.y)}px">${esc(model.title ?? '')} · ${bytesShown(fr.used)} / ${bytesShown(fr.given)}${fr.total != null ? ` · ${bytesShown(fr.total)}` : ''} · ${esc(span)}</span>`);
  // the line: what the window shows
  html.push(`<div class="cv-line" data-role="cove" style="left:${f1(box.x)}px;top:${f1(Math.min(R.ways.y, R.line.y) - (R.down ? 0 : 0))}px;width:${f1(box.w)}px;height:${f1(R.down ? R.ways.y + R.ways.h - R.line.y : R.line.y + R.line.h - R.ways.y)}px"></div>`);
  const [i0, i1] = shownIn(line, x0 / scale, (x0 + box.w) / scale), at = new Map();
  let slivers = '', sliverFill = '';
  const stubs = [];
  const many = i1 - i0 > 400, kappa = model.whole || model.items?.some((x) => x.touched || x.out || x.in) ? kappaOf(model.items ?? [], (x) => Math.max(0, (x.given ?? x.used ?? 0) * scale - 3 * k - 8), k, R.line.h - 8 - 30 * k) : 0; // one width scale for the whole · a circle fits below the numbers at the top
  for (let i = i0; i < i1; i++) {
    const c = line.cards[i], px = box.x + c.x * scale - x0, pw = c.w * scale, item = c.item;
    const left = Math.max(box.x, px), right = Math.min(box.x + box.w, px + pw);
    if (right <= left) continue;
    at.set(item.id, { x: (left + right) / 2 });
    const share = item.given > 0 ? Math.min(1, usedAt(item, end) / item.given) : 1, fh = (R.line.h - 4 * k) * share;
    if (pw < 14 * k || many) { // pushed together: a sliver
      slivers += `M${f1(left)} ${f1(R.line.y)}h${f1(Math.max(0.6, right - left - 0.6))}v${f1(R.line.h)}h${f1(-Math.max(0.6, right - left - 0.6))}z`;
      if (fh > 0) sliverFill += `M${f1(left)} ${f1(R.line.y + R.line.h - fh)}h${f1(Math.max(0.6, right - left - 0.6))}v${f1(fh)}h${f1(-Math.max(0.6, right - left - 0.6))}z`;
    } else {
      const cw = right - left - 3 * k;
      if (cw > 40 * k) stubs.push({ i, item, left, cw });
      const name = item.label; // in the whole too: only the name of its cluster
      // a card too narrow for the one scale draws at its own, smaller: everything of it stays inside it (06.12.)
      // the line: a card wide enough (zoomed in, alone) shows its pieces as in the whole (07.12., user: „kann ich beim Zoom drüber wischen noch die konkreten Zahlen sehen“)
      const detail = model.whole || (cw >= 180 * k && (item.touched || item.out || item.in));
      const kI = detail ? Math.min(kappa, fitOne(item, Math.max(0, cw - 8), k, R.line.h - 8 - 30 * k)) : 0;
      const P = detail ? pieces(item, cw, R.line.h, k, fh, kI, i) : null, D = model.whole ? dotsOf(item, cw, R.line.h, k, fh, kI) : null;
      const num = (o) => (o.num ? ` data-num="${esc(o.num)}"` : '');
      if (P?.outside?.length) for (const o of P.outside) if (o.svg) above.push(`<g transform="translate(${f1(left + 4)} ${f1(R.line.y)})">${o.svg}</g>`); else if (o.rect) above.push(`<rect class="${o.rect}"${num(o)} x="${f1(left + 4 + o.x)}" y="${f1(R.line.y + o.y)}" width="${f1(o.w)}" height="${f1(o.h)}"/>`); else above.push(`<ellipse class="cv-dot-${o.side} at-${o.land}"${num(o)} cx="${f1(left + 4 + o.cx)}" cy="${f1(R.line.y + o.cy)}" rx="${f1(Math.max(0.5, o.w / 2))}" ry="${f1(Math.max(0.5, o.d / 2))}"/>`); // out of the card (07.12.)
      if (D) { // the whole: at the very bottom a line as wide as the out and the in moved – from it the flow diagram begins (06.12., user: „jeweils ganz unten als Linie, von wo aus dann das Flussdiagramm startet“)
        const base = R.line.y + R.line.h, lh = 3 * k, xo = left + 4 + D.line.x - (item.out ?? 0) * kI, xi = left + 4 + D.line.x + D.line.w;
        if ((item.out ?? 0) * kI > 0.3) above.push(`<rect class="cv-base out" x="${f1(xo)}" y="${f1(base)}" width="${f1((item.out ?? 0) * kI)}" height="${f1(lh)}"/>`);
        if ((item.in ?? 0) * kI > 0.3) above.push(`<rect class="cv-base in" x="${f1(xi)}" y="${f1(base)}" width="${f1((item.in ?? 0) * kI)}" height="${f1(lh)}"/>`);
        Object.assign(at.get(item.id), { out: { x0: xo, end: xo + (item.out ?? 0) * kI, y: base + lh, kappa: kI, off: 0 }, in: { x0: xi, end: xi + (item.in ?? 0) * kI, y: base + lh, kappa: kI, off: 0 } });
      } // the whole: from below the flow diagram – a band as wide as its bytes, in the same scale
      html.push(`<div class="cv-card${item.me ? ' me' : ''}${item.rests ? ' rests' : ''}" data-role="cove:card:${i}" style="left:${f1(left)}px;top:${f1(R.line.y)}px;width:${f1(cw)}px;height:${f1(R.line.h)}px">`
        + `${P ? P.under : ''}<i class="cv-fill" style="height:${f1(fh)}px"></i>${P ? P.over : ''}${cw > 28 * k && name ? `<b class="cv-name">${esc(cut(name, Math.floor(cw / (7 * k))))}</b>` : ''}</div>`);
    }
  }
  if (slivers) svg.push(`<path class="cv-sliver" d="${slivers}"/><path class="cv-sliver-used" d="${sliverFill}"/>`);
  // the ways between two cards of the line, the thickest first
  // above: ways and ends lie above the cards: they leave from inside a card (the whole: its columns' tops)
  const room = slivers ? 12 : 60; // pushed together: only the thickest ways, so the line stays readable
  const ways = [...flows.ways].filter(([key]) => { const [a, b] = endsOf(key); return a !== b && at.has(a) && at.has(b); }).sort((a, b) => b[1] - a[1]).slice(0, room);
  const mostWay = Math.max(1, ...ways.map((w) => w[1]));
  for (const [key, bytes] of ways) {
    const [a, b] = endsOf(key), sw = f1((1 + 4 * Math.sqrt(bytes / mostWay)) * k);
    if (R.down && at.get(a).out && at.get(b).in) { // the whole: a band, as in a flow diagram – its width = its share of the line it leaves and of the line it reaches
      const A0 = at.get(a).out, B0 = at.get(b).in, wa = Math.max(1, bytes * A0.kappa), wb = Math.max(1, bytes * B0.kappa); // as wide as its bytes, at both ends
      const xa = A0.x0 + A0.off, xb = B0.x0 + B0.off; A0.off += wa; B0.off += wb;
      const dip = Math.min(R.ways.h - 6 * k, 14 * k + Math.abs(xb - xa) * 0.35), y0 = A0.y, y1 = B0.y;
      above.push(`<path class="cv-band copy" data-role="cove:way" d="M${f1(xa)} ${f1(y0)}C${f1(xa)} ${f1(y0 + dip)} ${f1(xb)} ${f1(y1 + dip)} ${f1(xb)} ${f1(y1)}L${f1(xb + wb)} ${f1(y1)}C${f1(xb + wb)} ${f1(y1 + dip - wb)} ${f1(xa + wa)} ${f1(y0 + dip - wa)} ${f1(xa + wa)} ${f1(y0)}Z"/>`);
      continue;
    }
    const xa = at.get(a).x, xb = at.get(b).x, y = R.line.y - 2 * k, rise = Math.min(R.ways.h - 6 * k, 14 * k + Math.abs(xb - xa) * 0.35);
    above.push(`<path class="cv-way" data-role="cove:way" style="stroke-width:${sw}px" d="M${f1(xa)} ${f1(y)}C${f1(xa)} ${f1(y - rise)} ${f1(xb)} ${f1(y - rise)} ${f1(xb)} ${f1(y)}"/>`);
    above.push(`<circle class="cv-way-end" cx="${f1(xb)}" cy="${f1(y)}" r="${f1(3 * k)}"/>`);
  }
  // the ends: what of a stream lies on this card, where the other end is outside the window or outside the line
  const within = model.span ? { from: model.span[0], to: model.span[1] } : {}, mostEnd = Math.max(1, flows.most);
  for (const { i, item, left, cw } of stubs) {
    const ends = stubsOf(item.id, model.entries ?? [], within).filter((e) => !at.has(e.other));
    ends.slice(0, Math.max(1, Math.floor(cw / (46 * k)))).forEach((e, n, all) => {
      const out = e.out >= e.in, bytes = out ? e.out : e.in, from = at.get(item.id)?.[out ? 'out' : 'in']; // the whole: a band from its slot, downwards
      if (R.down && from?.kappa) {
        const xa = from.x0 + from.off, wa = Math.max(1.5, Math.min(bytes * from.kappa, from.end - xa)), y0 = from.y, ly = R.ways.y + 16 * k + (n % 3) * 18 * k, cls2 = out ? 'out' : 'in'; // at most to the blue line: a copy's reads are its way already
        from.off += wa;
        above.push(`<rect class="cv-band ${cls2}" x="${f1(xa)}" y="${f1(y0)}" width="${f1(wa)}" height="${f1(ly - y0)}"/>`); // straight down: its width = its share of the line
        const name = e.other === 'me' ? model.me ?? 'me' : e.whose || model.names?.get?.(e.other) || e.other.replace(/^q:/, '').replace(/^https?:\/\/([^/]+).*$/, '$1');
        html.push(`<span class="cv-end-name ${cls2} below" data-role="cove:end:${i}:${encodeURIComponent(e.other)}" style="left:${f1(xa + wa / 2)}px;top:${f1(ly)}px">${esc(cut(name, 9))}</span>`);
        return;
      }
      const x = from ? from.x + (n - (all.length - 1) / 2) * 3 * k : left + cw * (n + 1) / (all.length + 1), y = R.down ? R.line.y + R.line.h : R.line.y;
      const top = R.down ? R.ways.y + 26 * k + (n % 2) * 18 * k : R.ways.y + 14 * k + (n % 2) * 16 * k, t = (1.2 + 4 * Math.sqrt(bytes / mostEnd)) * k, cls = out ? 'out' : 'in';
      above.push(`<path class="cv-end ${cls}" style="stroke-width:${f1(t)}px" d="M${f1(x)} ${f1(y)}C${f1(x)} ${f1(R.down ? top - 10 * k : top + 10 * k)} ${f1(x + 10 * k)} ${f1(top)} ${f1(x + 22 * k)} ${f1(top)}"/>`);
      const name = e.other === 'me' ? model.me ?? 'me' : e.whose || model.names?.get?.(e.other) || e.other.replace(/^q:/, '').replace(/^https?:\/\/([^/]+).*$/, '$1');
      html.push(`<span class="cv-end-name ${cls}" data-role="cove:end:${i}:${encodeURIComponent(e.other)}" style="left:${f1(x + 22 * k)}px;top:${f1(top - 9 * k)}px">${esc(cut(name, 9))}</span>`);
    });
  }
  if (model.pending) { // one finger holds, the other pulls: the fjord given it will have
    const c = line.cards[model.pending.i];
    if (c) html.push(`<span class="cv-pending" style="left:${f1(box.x + c.x * scale - x0)}px;top:${f1(R.line.y - 26 * k)}px">${esc(model.pending.text)}</span>`);
  }
  return { html: html.join(''), svg: svg.join(''), top: above.join(''), fit, scale };
}
