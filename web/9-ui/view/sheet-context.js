// sheet-context.js — the context map on the emergency sheet (15.11.): every take one point (3-index/context-map.js).
//
// Purpose:   a point = a take, where its words put it; many takes with one word gather and look like a cluster.
//            Colour = how new (teal = when: dark this week, lighter month, quarter, year, grey older); size = length
//            (merged points: how many takes). The 24 most used words stand where their takes gather.
//            Lines only for a series (15.11.): takes made one after another with the same sticky words, in their order
//            (thin, coloured by age). Not between all takes sharing a word: millions of pairs; nearness says that.
//            Heaps (02.12., user: „in der PDF, wo die Takes context zusammenfassen, auch nutzen“): where Embedding Atlas finds
//            heaps in these points (map.heaps, 7-similar/alike.js – found by density, named by the words said more in a heap
//            than elsewhere), each heap is a pale ground under its points (blue, mint, yellow in turn) and its name stands at
//            its middle; then the 24 most used words step back. Without heaps (no worker, too few takes) as before. No strand marks:
//            a point is 1–3 pt, too small to carry four bars.
// Depends:   1-model/pdf.js (Page.dots, textWidth), view/sheet-charts.js (INK, short), age.js (AGES)
// Test:      tests/model.test.mjs (emergency sheet)
// Limits:    ≤ 20,000 points (≈ 35 B each in the PDF: ≈ 700 kB) · 5 ages · labels may overlap a little, never the edge ·
//            a heap's outline ≈ 100–300 corners (≈ 3–9 kB each in the PDF).

import { textWidth } from '../../1-model/pdf.js';
import { INK, short } from './sheet-charts.js';

import { AGES, ageOf } from '../age.js'; // the same scale as the tiles and the date's rail in Similar (02.12.)

/** map: contextMap() result. */
export function contextPicture(p, { x, y, w, h }, map, now = Date.now()) {
  if (!map.dots.length) return p.text(x + w / 2, y + h / 2, 'noch keine Takes mit context', { size: 8, color: INK.mut, align: 'center' });
  const pad = 10, H = h - 18, side = Math.min(w, H) - 2 * pad, ox = x + (w - side) / 2, oy = y + (H - side) / 2;
  const longest = Math.max(1, ...map.dots.map((d) => d.ms / d.n)), base = Math.max(0.7, Math.min(2.4, 220 / Math.sqrt(map.dots.length)));
  const byAge = AGES.map(() => []);
  for (const d of map.dots) {
    const size = map.merged > 1 ? base * Math.sqrt(d.n / map.merged) : base * (0.6 + 0.8 * Math.sqrt(d.ms / longest));
    byAge[ageOf(d.at, now)].push([ox + d.x * side, oy + d.y * side, Math.max(0.6, Math.min(4, size))]);
  }
  const TONES = ['#d7e6f5', '#E1F5EE', '#FBF3DA'], heaps = map.heaps?.length ? map.heaps : null; // the heaps first, under everything
  for (const [j, hp] of (heaps ?? []).entries()) for (const poly of hp.outline) p.poly(poly.map(([u, v]) => [ox + u * side, oy + v * side]), { close: true, fill: TONES[j % TONES.length] });
  const series = AGES.map(() => []); // a series: thin lines in its order, coloured by how new its later take is
  for (const [a, b] of map.links ?? []) { const A = map.dots[a], B = map.dots[b]; series[ageOf(Math.max(A.at ?? 0, B.at ?? 0) || null, now)].push([ox + A.x * side, oy + A.y * side, ox + B.x * side, oy + B.y * side]); }
  for (let k = AGES.length - 1; k >= 0; k--) p.segments(series[k], AGES[k][1], 0.35);
  for (let k = AGES.length - 1; k >= 0; k--) p.dots(byAge[k], AGES[k][1]); // old first, new on top
  const names = heaps ? heaps.filter((hp) => hp.words?.length).map((hp) => ({ word: hp.words.slice(0, 2).join(' '), x: hp.x, y: hp.y })) : map.labels;
  for (const l of names) {
    const lx = Math.min(x + w - 30, Math.max(x + 30, ox + l.x * side)), ly = Math.min(y + H - 6, Math.max(y + 10, oy + l.y * side));
    const bw = textWidth(l.word, 7, 'bold') + 8;
    p.rect(lx - bw / 2, ly - 7, bw, 10, { r: 5, fill: INK.card });
    p.text(lx, ly + 0.5, l.word, { size: 7, font: 'bold', align: 'center' });
  }
  const ly = y + h - 5; // legend
  p.dots([[x + 4, ly, 1], [x + 11, ly, 1.9], [x + 20, ly, 3]], AGES[1][1]);
  p.text(x + 28, ly + 2.5, 'Take · Länge', { size: 6.5, color: INK.mut });
  p.text(x + 96, ly + 2.5, 'neu', { size: 6.5, color: INK.mut });
  AGES.forEach(([, ink], k) => p.circle(x + 118 + k * 10, ly, 3.4, { fill: ink }));
  p.text(x + 118 + AGES.length * 10, ly + 2.5, 'alt', { size: 6.5, color: INK.mut });
  p.line(x + 190, ly, x + 206, ly, { stroke: AGES[1][1], width: 0.6 }); p.text(x + 210, ly + 2.5, 'Serie', { size: 6.5, color: INK.mut });
  if (map.merged > 1) p.text(x + w, ly + 2.5, `1 Punkt = ${Math.round(map.merged)} Takes`, { size: 6.5, color: INK.mut, align: 'right' });
}
