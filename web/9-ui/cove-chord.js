// cove-chord.js — the whole's cards bent into a circle (12.12., user: „lasse aus allen meinen sharing points einen Chord-Kreis
// erstellen, wenn ich die zusammenzoome; das kann ich drehen, aufzoomen“).
//
// Purpose:   chordView(model, box, k) → { html, svg, top }, from the model of the whole (cove-view.js coveView):
//              an arc      per card, as long as its fjord given – the line of the whole rolled up, its top outwards: filled from
//                          the outer edge inwards as far as it is used
//              bars        on an arc's inner edge, as under a card: out (coral) up to its middle, in (mint) from there – as long
//                          as their bytes, one scale in every arc
//              chords      a copy between two cards: from the out bar of the one to the in bar of the other, as wide as its
//                          bytes · what lies at both ends now full, what moved on paler (cove-line.js copiesOf)
//              the middle  what a card exchanged with what is no card of the circle (me, another device): bands from its bars
//                          inwards, the name of the largest in the middle
//              turn        model.turn (radians): the circle turned by it
//            Every mark tells its words and bytes (data-num). chordLayout → where the circle lies · turnOf → the angle of a
//            point round its middle: a finger drawn round it turns the circle by the difference · levelAfter → where two fingers
//            lead: the line ← the whole → the circle → closed.
// Depends:   cove-view.js (movedOf), 1-model/cove-line.js
// Test:      tests/cove.test.mjs
// Limits:    ≤ 400 arcs (the largest by fjord given; the rest left out) · ≤ 60 chords (the widest) · an arc shorter than 24 px
//            sets no scale: its bars end where it ends, its name stays away.

import { usedAt, stubsOf, copiesOf, bytesShown } from '../1-model/cove-line.js';
import { movedOf } from './cove-view.js';

const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const f1 = (n) => Number(n).toFixed(1);
const cut = (s, n) => (String(s ?? '').length > n ? `${String(s).slice(0, Math.max(1, n - 1))}…` : String(s ?? ''));
const TAU = Math.PI * 2;

/** Where the circle lies in the box: its middle, its outer radius R, the thickness T of its arcs. */
export function chordLayout(box, k = 1) {
  const cx = box.x + box.w / 2, cy = box.y + box.h / 2, R = Math.max(40 * k, Math.min(box.w, box.h) / 2 - 22 * k), T = Math.max(8 * k, Math.min(24 * k, R * 0.16));
  return { cx, cy, R, T };
}
/** The angle of a point round the circle's middle (radians). */
export const turnOf = (L, x, y) => Math.atan2(y - L.cy, x - L.cx);
/**
 * Where two fingers lead (12.12.): level 'line' · 'whole' · 'chord', factor = how far apart they ended (1 = as they began).
 * Together from the whole = the circle, together once more = closed · apart from the circle = the whole, apart from the whole = the line.
 */
export function levelAfter(level, factor) {
  if (factor > 1.25) return level === 'chord' ? 'whole' : level === 'whole' ? 'line' : level;
  if (factor < 0.8) return level === 'whole' ? 'chord' : level === 'chord' ? 'closed' : level;
  return level;
}

/** model as coveView's (items = the whole's cards, entries, span, turn, me, names) · box { x, y, w, h } · k → { html, svg, top } */
export function chordView(model, box, k = 1) {
  const L = chordLayout(box, k), { cx, cy, R, T } = L, within = model.span ? { from: model.span[0], to: model.span[1] } : {}, end = model.span?.[1] ?? Infinity;
  const sizeOf = (x) => Math.max(x.given > 0 ? x.given : x.used ?? 0, 1);
  const cards = (model.items ?? []).map((item, i) => ({ item, i })).filter((c) => !c.item.me).sort((a, b) => sizeOf(b.item) - sizeOf(a.item)).slice(0, 400).sort((a, b) => a.i - b.i);
  const svg = [], top = [], html = [];
  html.push(`<div class="cv-line" data-role="cove" style="left:${f1(box.x)}px;top:${f1(box.y)}px;width:${f1(box.w)}px;height:${f1(box.h)}px"></div>`); // a finger anywhere: turn, zoom
  if (!cards.length) return { html: html.join(''), svg: '', top: '', layout: L };
  const pt = (r, a) => [cx + r * Math.cos(a), cy + r * Math.sin(a)];
  /** A piece of a ring between two radii and two angles (clockwise from a0 to a1). */
  const sector = (r1, r0, a0, a1) => {
    const b1 = Math.min(a1, a0 + TAU - 1e-3), big = b1 - a0 > Math.PI ? 1 : 0, [x1, y1] = pt(r1, a0), [x2, y2] = pt(r1, b1), [x3, y3] = pt(r0, b1), [x4, y4] = pt(r0, a0);
    return `M${f1(x1)} ${f1(y1)}A${f1(r1)} ${f1(r1)} 0 ${big} 1 ${f1(x2)} ${f1(y2)}L${f1(x3)} ${f1(y3)}A${f1(r0)} ${f1(r0)} 0 ${big} 0 ${f1(x4)} ${f1(y4)}Z`;
  };
  // the arcs: as long as the fjord given, a gap between two
  const gap = cards.length > 1 ? Math.min(0.06, (TAU * 0.2) / cards.length) : 0, all = cards.reduce((a, c) => a + sizeOf(c.item), 0), unit = (TAU - cards.length * gap) / all;
  const rb1 = R - T - 1.5 * k, rb0 = rb1 - 3 * k, rc = rb0 - 1 * k, rm = Math.max(14 * k, R * 0.2), at = new Map();
  let a = -Math.PI / 2 + (model.turn ?? 0) + gap / 2;
  for (const c of cards) { const len = sizeOf(c.item) * unit; Object.assign(c, { a0: a, a1: a + len, mid: a + len / 2, moved: movedOf(c.item) }); at.set(c.item.id, c); a += len + gap; }
  // one scale for what moved: px per byte along the bars, so that in every arc long enough out fits up to its middle and in from there
  let kappa = Infinity;
  for (const c of cards) { const half = ((c.a1 - c.a0) * rb1) / 2, most = Math.max(c.moved.out, c.moved.in); if (half * 2 >= 24 * k && most > 0) kappa = Math.min(kappa, (half * 0.96) / most); }
  if (!Number.isFinite(kappa)) kappa = 0;
  for (const c of cards) {
    const { item, i, a0, a1, mid } = c, used = usedAt(item, end), share = item.given > 0 ? Math.min(1, used / item.given) : 1, long = (a1 - a0) * R;
    const said = `${item.label ?? ''} · ${bytesShown(used)} of ${bytesShown(item.given ?? used)}`;
    svg.push(`<path class="cv-arc${item.rests ? ' rests' : ''}" data-role="cove:card:${i}" data-num="${esc(said)}" d="${sector(R, R - T, a0, a1)}"><title>${esc(said)}</title></path>`);
    if (share > 0 && long > 6 * k) { const in1 = (2 * k) / R; svg.push(`<path class="cv-arc-fill" d="${sector(R - 2 * k, R - 2 * k - Math.max(1, (T - 4 * k) * share), a0 + in1, a1 - in1)}"/>`); } // its top outwards: filled from the outer edge, inside its border
    const half = (a1 - a0) / 2, outA = Math.min(half, (c.moved.out * kappa) / rb1), inA = Math.min(half, (c.moved.in * kappa) / rb1);
    Object.assign(c, { out: { a0: mid - outA, a1: mid, off: 0 }, in: { a0: mid, a1: mid + inA, off: 0 } });
    if (outA * rb1 > 0.3) { const num = `${item.label ?? ''} · read · ${bytesShown(c.moved.out)} moved`; top.push(`<path class="cv-base out" data-num="${esc(num)}" d="${sector(rb1, rb0, mid - outA, mid)}"><title>${esc(num)}</title></path>`); }
    if (inA * rb1 > 0.3) { const num = `${item.label ?? ''} · written · ${bytesShown(c.moved.in)} moved`; top.push(`<path class="cv-base in" data-num="${esc(num)}" d="${sector(rb1, rb0, mid, mid + inA)}"><title>${esc(num)}</title></path>`); }
    if (long >= 24 * k && item.label) { // its name outside, where its middle points
      const [x, y] = pt(R + 6 * k, mid), cs = Math.cos(mid), sn = Math.sin(mid);
      top.push(`<text class="cv-num" x="${f1(x)}" y="${f1(y + (sn > 0.5 ? 8 * k : sn < -0.5 ? -1 * k : 3.5 * k))}" text-anchor="${cs > 0.35 ? 'start' : cs < -0.35 ? 'end' : 'middle'}">${esc(cut(item.label, 12))}</text>`);
    }
  }
  // the chords: a copy from the out bar of the one (from its far end) to the in bar of the other (from the arc's middle) · what lies at
  // both ends now, then what moved on, paler
  /** A band between two pieces of the circle, bent towards the middle. */
  const chord = (p0, p1, q0, q1) => {
    const [x1, y1] = pt(rc, p0), [x2, y2] = pt(rc, p1), [x3, y3] = pt(rc, q0), [x4, y4] = pt(rc, q1);
    const mx = (x1 + x2 + x3 + x4) / 4, my = (y1 + y2 + y3 + y4) / 4, qx = cx + (mx - cx) * 0.3, qy = cy + (my - cy) * 0.3; // near neighbours stay near the rim
    return `M${f1(x1)} ${f1(y1)}A${f1(rc)} ${f1(rc)} 0 0 1 ${f1(x2)} ${f1(y2)}Q${f1(qx)} ${f1(qy)} ${f1(x3)} ${f1(y3)}A${f1(rc)} ${f1(rc)} 0 0 1 ${f1(x4)} ${f1(y4)}Q${f1(qx)} ${f1(qy)} ${f1(x1)} ${f1(y1)}Z`;
  };
  const copies = copiesOf(model.items ?? [], model.entries ?? [], within).filter((w) => at.has(w.from) && at.has(w.to)).sort((x, y) => y.bytes - x.bytes).slice(0, 60);
  for (const w of copies) {
    const A = at.get(w.from), B = at.get(w.to), names = `${A.item.label ?? ''} → ${B.item.label ?? ''}`;
    for (const [bytes, cls, said] of [[w.both, 'cv-band copy both', 'lies at both'], [w.bytes - w.both, 'cv-band copy went', 'moved on']]) {
      if (!(bytes > 0) || !kappa) continue;
      const wa = Math.min((bytes * kappa) / rb1, A.out.a1 - A.out.a0 - A.out.off), wb = Math.min((bytes * kappa) / rb1, B.in.a1 - B.in.a0 - B.in.off);
      if (!(wa * rc > 0.3) || !(wb * rc > 0.3)) continue;
      const p0 = A.out.a0 + A.out.off, q0 = B.in.a0 + B.in.off, num = `${names} · ${bytesShown(bytes)} copied · ${said}`;
      A.out.off += wa; B.in.off += wb;
      svg.push(`<path class="${cls}" data-role="cove:way" data-num="${esc(num)}" d="${chord(p0, p0 + wa, q0, q0 + wb)}"><title>${esc(num)}</title></path>`);
    }
  }
  // the middle: what a card exchanged with what is no card of the circle – from what its bars have left, inwards (a copy's reads and
  // writes are its chord already)
  const others = new Map();
  for (const c of cards) {
    const ends = stubsOf(c.item.id, model.entries ?? [], { ...within, most: Infinity }).filter((e) => !at.has(e.other));
    let out = 0, into = 0;
    for (const e of ends) { out += e.out; into += e.in; const o = others.get(e.other) ?? others.set(e.other, { bytes: 0, whose: e.whose }).get(e.other); o.bytes += e.out + e.in; }
    for (const [side, bytes, said] of [['out', out, 'to'], ['in', into, 'from']]) {
      const bar = c[side], wa = Math.min((bytes * kappa) / rb1, bar.a1 - bar.a0 - bar.off);
      if (!(bytes > 0) || !(wa * rc > 0.3)) continue;
      const p0 = bar.a0 + bar.off, num = `${c.item.label ?? ''} ${said} the middle · ${bytesShown(bytes)}`;
      bar.off += wa;
      svg.push(`<path class="cv-band ${side}" data-num="${esc(num)}" d="${sector(rc, rm, p0, p0 + wa)}"><title>${esc(num)}</title></path>`);
    }
  }
  const [first] = [...others].sort((x, y) => y[1].bytes - x[1].bytes);
  if (first) {
    const name = first[0] === 'me' ? model.me ?? 'me' : first[1].whose || model.names?.get?.(first[0]) || String(first[0]).replace(/^q:/, '').replace(/^https?:\/\/([^/]+).*$/, '$1');
    html.push(`<span class="cv-end-name below" style="left:${f1(cx)}px;top:${f1(cy - 9 * k)}px">${esc(cut(name, 9))}</span>`);
  }
  return { html: html.join(''), svg: svg.join(''), top: top.join(''), layout: L, kappa };
}
