// cove-view.js — how cove looks: one line where similar's takes lie, the rails of similar around it (05.12., user:
// „in der Linie horizontal scrollbar … horizontal zusammenziehen, auseinanderzoomen … über die Datumsleiste einen
// Bereich … in Echtzeit … falls nichts ausgewählt, alles … zusammenschieben, keine Buchstaben geclustert“;
// „wie zeige ich das offen in cove mit einer Overview“).
//
// Purpose:   inside the box of similar (layout.js similarBox), top to bottom:
//              overview   the whole line in the width of the box: room given and used per column, the part the
//                         line shows marked (tap or drag there = go there)
//              words      what the cove is · used / given · total · the span of the date rail (nothing chosen = all)
//              ways       arcs between two cards: a stream that ran between two sharing points, thick by bytes
//              the line   every card as wide as its room given, filled from below as high as it was used at the end
//                         of the span · zoomed out, cards narrower than 14 px are thin slivers pushed together
//              streams    under each card: coral = going out, mint = coming in, thick by bytes against the most
//              ends       the part of a stream that lies on a card (05.12.): from its top a short arc leaves to where
//                         it went (coral) or comes from where it came (mint), the other end named · tap = follow it
//              changing   one finger holds a card, the other pulls: a pill says the room given it will have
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

/** Where things lie in the box. box { x, y, w, h } · k = the screen's measure → rows */
export function coveLayout(box, k = 1) {
  const over = { y: box.y, h: 14 * k }, words = { y: box.y + 30 * k }, ways = { y: box.y + 44 * k, h: 64 * k };
  const top = ways.y + ways.h, ch = Math.max(60 * k, Math.min(200 * k, box.h - (top - box.y) - 44 * k));
  return { over, words, ways, line: { y: top, h: ch }, streams: { y: top + ch + 8 * k } };
}
/** px per byte that shows the whole line in the box. */
export const fitOf = (line, box) => box.w / Math.max(1, line.bytes);

/**
 * model: { title, items (chosen), entries, span: [from, to] | null, frame, scale (px per byte, null = fit), x (px) }
 * box { x, y, w, h } · k → { html, svg }
 */
export function coveView(model, box, k = 1) {
  const R = coveLayout(box, k), line = lineOf(model.items ?? []), fit = fitOf(line, box);
  const scale = model.scale ?? fit, x0 = Math.max(0, model.x ?? 0), html = [], svg = [];
  const end = model.span?.[1] ?? Infinity, flows = streamsIn(model.entries ?? [], model.span ? { from: model.span[0], to: model.span[1] } : {});
  // the overview: the whole line, one column per pixel
  const cols = Math.max(1, Math.floor(box.w)), g = new Float64Array(cols), u = new Float64Array(cols);
  for (const c of line.cards) { const i = Math.min(cols - 1, Math.floor((c.x + c.w / 2) * fit)); g[i] += c.w; u[i] += Math.min(c.w, usedAt(c.item, end)); }
  let back = '', fill = '';
  for (let i = 0; i < cols; i++) if (g[i] > 0) { back += `M${f1(box.x + i)} ${f1(R.over.y)}h1v${f1(R.over.h)}h-1z`; const h = R.over.h * Math.min(1, u[i] / g[i]); if (h > 0) fill += `M${f1(box.x + i)} ${f1(R.over.y + R.over.h - h)}h1v${f1(h)}h-1z`; }
  svg.push(`<path class="cv-over-given" d="${back}"/><path class="cv-over-used" d="${fill}"/>`);
  const wx = box.x + (x0 / scale) * fit, ww = Math.max(4, (box.w / scale) * fit);
  svg.push(`<rect class="cv-window" x="${f1(wx)}" y="${f1(R.over.y - 3 * k)}" width="${f1(Math.min(ww, box.x + box.w - wx))}" height="${f1(R.over.h + 6 * k)}" rx="${f1(4 * k)}"/>`);
  html.push(`<span class="cv-over" data-role="cove:over" style="left:${f1(box.x)}px;top:${f1(R.over.y - 6 * k)}px;width:${f1(box.w)}px;height:${f1(R.over.h + 12 * k)}px"></span>`);
  const fr = model.frame ?? {}, span = model.span ? `${dayShown(model.span[0])} – ${dayShown(model.span[1])}` : 'all';
  html.push(`<span class="cv-words" style="left:${f1(box.x)}px;top:${f1(R.words.y)}px">${esc(model.title ?? '')} · ${bytesShown(fr.used)} / ${bytesShown(fr.given)}${fr.total != null ? ` · ${bytesShown(fr.total)}` : ''} · ${esc(span)}</span>`);
  // the line: what the window shows
  html.push(`<div class="cv-line" data-role="cove" style="left:${f1(box.x)}px;top:${f1(R.ways.y)}px;width:${f1(box.w)}px;height:${f1(R.streams.y + 24 * k - R.ways.y)}px"></div>`);
  const [i0, i1] = shownIn(line, x0 / scale, (x0 + box.w) / scale), at = new Map();
  let slivers = '', sliverFill = '';
  const stubs = [];
  const many = i1 - i0 > 400, sOut = new Map(), sIn = new Map(); // the streams of slivers, per pixel column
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
      html.push(`<div class="cv-card${item.me ? ' me' : ''}${item.rests ? ' rests' : ''}" data-role="cove:card:${i}" style="left:${f1(left)}px;top:${f1(R.line.y)}px;width:${f1(cw)}px;height:${f1(R.line.h)}px">`
        + `<i class="cv-fill" style="height:${f1(fh)}px"></i>${cw > 28 * k ? `<b class="cv-name">${esc(cut(item.label, Math.floor(cw / (7 * k))))}</b>` : ''}</div>`);
    }
    const s = flows.at.get(item.id), bar = (bytes, cls, dy) => {
      const t = bytes > 0 ? 1.5 + 7 * Math.sqrt(bytes / flows.most) : 1;
      svg.push(`<path class="cv-${cls}${bytes > 0 ? '' : ' none'}" style="stroke-width:${f1(t * k)}px" d="M${f1(left)} ${f1(R.streams.y + dy)}L${f1(right - 3 * k)} ${f1(R.streams.y + dy)}"/>`);
    };
    if (right - left >= 6 * k && !many) { bar(s?.out ?? 0, 'out', 0); bar(s?.in ?? 0, 'in', 10 * k); }
    else if (s) { const col = Math.floor(left); sOut.set(col, (sOut.get(col) ?? 0) + s.out); sIn.set(col, (sIn.get(col) ?? 0) + s.in); }
  }
  for (const [cols, cls, dy] of [[sOut, 'out', 0], [sIn, 'in', 10 * k]]) { // slivers: a short upright mark per column, long by bytes
    let d = '';
    for (const [col, bytes] of cols) if (bytes > 0) d += `M${col + 0.5} ${f1(R.streams.y + dy - 4 * k)}v${f1((2 + 6 * Math.sqrt(bytes / flows.most)) * k)}`;
    if (d) svg.push(`<path class="cv-${cls} cols" d="${d}"/>`);
  }
  if (slivers) svg.push(`<path class="cv-sliver" d="${slivers}"/><path class="cv-sliver-used" d="${sliverFill}"/>`);
  // the ways between two cards of the line, the thickest first
  const room = slivers ? 12 : 60; // pushed together: only the thickest ways, so the line stays readable
  const ways = [...flows.ways].filter(([key]) => { const [a, b] = endsOf(key); return a !== b && at.has(a) && at.has(b); }).sort((a, b) => b[1] - a[1]).slice(0, room);
  const mostWay = Math.max(1, ...ways.map((w) => w[1]));
  for (const [key, bytes] of ways) {
    const [a, b] = endsOf(key), xa = at.get(a).x, xb = at.get(b).x, y = R.line.y - 2 * k, rise = Math.min(R.ways.h - 6 * k, 14 * k + Math.abs(xb - xa) * 0.35);
    svg.push(`<path class="cv-way" style="stroke-width:${f1((1 + 4 * Math.sqrt(bytes / mostWay)) * k)}px" d="M${f1(xa)} ${f1(y)}C${f1(xa)} ${f1(y - rise)} ${f1(xb)} ${f1(y - rise)} ${f1(xb)} ${f1(y)}"/>`);
    svg.push(`<circle class="cv-way-end" cx="${f1(xb)}" cy="${f1(y)}" r="${f1(3 * k)}"/>`);
  }
  // the ends: what of a stream lies on this card, where the other end is outside the window or outside the line
  const within = model.span ? { from: model.span[0], to: model.span[1] } : {}, mostEnd = Math.max(1, flows.most);
  for (const { i, item, left, cw } of stubs) {
    const ends = stubsOf(item.id, model.entries ?? [], within).filter((e) => !at.has(e.other));
    ends.slice(0, Math.max(1, Math.floor(cw / (46 * k)))).forEach((e, n, all) => {
      const x = left + cw * (n + 1) / (all.length + 1), y = R.line.y, out = e.out >= e.in, bytes = out ? e.out : e.in;
      const top = R.ways.y + 14 * k + (n % 2) * 16 * k, t = (1.2 + 4 * Math.sqrt(bytes / mostEnd)) * k, cls = out ? 'out' : 'in';
      svg.push(`<path class="cv-end ${cls}" style="stroke-width:${f1(t)}px" d="M${f1(x)} ${f1(y)}C${f1(x)} ${f1(top + 10 * k)} ${f1(x + 10 * k)} ${f1(top)} ${f1(x + 22 * k)} ${f1(top)}"/>`);
      const name = e.other === 'me' ? model.me ?? 'me' : e.whose || model.names?.get?.(e.other) || e.other.replace(/^q:/, '').replace(/^https?:\/\/([^/]+).*$/, '$1');
      html.push(`<span class="cv-end-name ${cls}" data-role="cove:end:${i}:${encodeURIComponent(e.other)}" style="left:${f1(x + 22 * k)}px;top:${f1(top - 9 * k)}px">${esc(cut(name, 9))}</span>`);
    });
  }
  if (model.pending) { // one finger holds, the other pulls: the room given it will have
    const c = line.cards[model.pending.i];
    if (c) html.push(`<span class="cv-pending" style="left:${f1(box.x + c.x * scale - x0)}px;top:${f1(R.line.y - 26 * k)}px">${esc(model.pending.text)}</span>`);
  }
  return { html: html.join(''), svg: svg.join(''), fit, scale };
}
