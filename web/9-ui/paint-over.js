// paint-over.js — a sense of Similar over everything (26.11., user: "Ort mit Karte … kann sich auch über alles
// einblenden, genauso wie wer, sharing point, Gruppen"): the rail at the lagoon's edge, spread open, fills the screen.
//
// Purpose:   three senses have two sizes. Small: the rail at their edge of the lagoon (paint-similar.js), the take
//            stays in sight. Large (filters.full): over the take and the lagoon, as much room as the screen has:
//              dune     the map – the base map (basemap.js) with the hexagons where takes were, how many in each
//              date     the calendar: each month with takes as a block of weeks, a dot per day as big as its takes
//            who is not here (28.11., user: one metadata selection, not doubled – who is the view of the button): its
//            sign ◯ in the row opens the sharing menu, where a tap chooses (sharing-engine.js, meaning 'choose').
//              initial  every letter as a key, the ones with takes dark, how many on each
//            Tapping chooses exactly as on the rail (the same data-roles). Back to the rail: squeeze (the map: below its
//            coarsest step), Android back, or a tap on the sense's sign at its edge.
// In / out:  overHtml(st, size, data) → HTML · duneMapSvg(shapes, base, box, opts) → SVG text (rail and full view)
//            shapesNow(shapes, all, f) → the areas counted for what the lagoon holds now (29.11.)
// Depends:   dune-map.js, basemap.js, similar-zoom.js
// Test:      tests/ui.test.mjs
// Limits:    the calendar shows ≤ 24 months (older ones by turning its order) · the map: ≤ 60 areas, towns ≤ one per
//            9,000 px².

import { mapView, NO_DUNE, countedIn } from './dune-map.js';
import { baseSvg } from './basemap.js';
import { railValues, periodLabel, inSpan, railsOpen, periodRange, LADDERS, RAILED } from './similar-zoom.js';
import { parentCell } from './similar-range.js';
import { ring } from './connections.js';
import { passes, RAIL_W } from './similar-view.js';

const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const px = (n) => `${Number(n).toFixed(1)}px`;
const f1 = (n) => Number(n).toFixed(1);
export const SIGN = { initial: 'A', date: '▮', dune: '◎', who: '◯' }; // 30.11. (user): A, the line for the date; the map ◎ – once the phone gives the own position, its sign is the arrowhead (duneSign, 02.12.)
/** The map's sign (30.11., user: „bei Ort den Kreis und wenn aktiviert dann GPS-Pfeilspitze“): ◎, the own position on = an arrowhead. */
export const duneSign = (here) => (here?.point ? '<svg class="arrowhead" viewBox="0 0 24 24"><path d="M12 2 4.5 20.3l.7.7L12 18l6.8 3 .7-.7z"/></svg>' : SIGN.dune);
export const EDGE = { initial: 'left', date: 'right', dune: 'top', who: 'bottom' }; // where each lies, small and large

/**
 * The row of the four senses (27.11., user: "Metadaten-Auswahl als Kurzeinstellung, schön oben … und in
 * Gesamtansicht"): at the top of the lagoon and, the same, at the top of a sense over everything. Only its sign
 * (28.11., user: no summary of what is chosen there – that shows only in the rail or over everything): filled = some-
 * thing of it is chosen (or the lagoon is bundled by it), dark = open.
 * Letters at the left end, the date at the right end (their rails unfold under them), dune and who in the middle;
 * box: where it lies · open: the sense whose rail or full view is open · dunes: [{ id, label }]
 */
export const QUICK = ['initial', 'dune', 'date']; // in the order of their edges: left · top · right. who is not here (28.11., user): the button is who – sharing point, groups, swarm
export const QUICK_H = 34; // px at k = 1 the row takes: 28 high, 3 above and below
export function quickHtml(f, box, { open = null, opened = null, here = null } = {}) {
  const v = f.value, chosen = { initial: (v.initial ?? []).length > 0, date: Boolean(f.on.date && v.date), dune: (v.dune ?? []).length > 0, who: (v.sharing ?? []).length + (v.name ?? []).length > 0 };
  const rails = opened ?? (open ? [open] : []); // several rails at once (28.11.): each of them dark
  const cls = (z) => `q${chosen[z] || f.group?.by === z || f.cross?.by === z || f.more?.some((m) => m.by === z) ? ' on' : ''}${rails.includes(z) ? ' open' : ''}`;
  const sign = (z) => `<span class="${cls(z)}${z === 'dune' && here?.point ? ' here-on' : ''}" data-key="grip:${z}" data-role="grip:${z}"><i>${z === 'dune' ? duneSign(here) : SIGN[z]}</i></span>`; // the map's sign = the own position: ◎, an arrowhead while it is on, the own position switches with hereSign on the map (01.12.)
  // 30.11. (user: „Pfeil und Symbol direkt zusammen mit einem Hintergrund · bei Ort genauso ein Pfeil für nah/fern · das
  // GPS-Symbol … es ist dasselbe“): an open upright rail holds its own sign at its top, the arrow under it (paint-similar.js
  // railHtml); the map the same – its sign ⌖ is the own position (ringed while on, held = on/off), the arrow under it
  const one = (z) => ((z === 'initial' || z === 'date') && rails.includes(z) ? '<span class="q gone"></span>'
    : sign(z)); // the map: its sign alone (06.12., user: „die Pfeile in den Leisten bedeuten die Reihenfolge … der Pfeil in der Karte … möglichst weit weg … lassen wir den Pfeil erstmal weg“) – the map reaches up to the top, under the row
  return `<div class="quick" data-key="quick" style="left:${px(box.x)};top:${px(box.y)};width:${px(box.w)};height:${px(box.h)}">${one('initial')}<span class="q-mid">${RAILED.includes('dune') ? one('dune') : ''}</span>${one('date')}</div>`;
}

/** The box a sense fills over everything: the screen less 10 px round (k = 1). */
export const overBox = ({ w, h }, k = 1) => ({ x: 10 * k, y: 10 * k, w: w - 20 * k, h: h - 20 * k });

const memo = new Map(); // id → { key, svg, v }: the rail's map and the full one each keep their last (v: where its areas lie, for the columns of time)
/**
 * The map: base map and hexagons in one projection (dune-map.js mapView), cut to the box. shapes: [{ id, n, poly }] ·
 * base: basemap.js baseOf · chosen: ids · → SVG text (coordinates inside the box, its own clip)
 */
export function duneMapSvg(shapes, base, box, { k = 1, chosen = [], id = 'map', lang = 'de', pad = 12 * k, keep = [], min = 17 * k, room = 0, numbers = true, me = null, marks = [], opened = null, beside = 17 * k, look = null, clear = [] } = {}) { // marks (29.11.): groups and their swarms where they took someone in (dune-map.js swarmMarks, each with at: [lat, lon]) · opened: { i, j, kinds } the bubble whose someones show, and of one of them the ring of her connections · beside: how far a bubble stands from the middle of a hexagon of takes // me (29.11.): { lat, lon } of this device = a dot // min, numbers (28.11.): the lagoon's own map keeps room for a bubble on every area, the bubble carries the number
  const key = [shapes, base, box.w, box.h, k, chosen.join(), id, lang, pad, min, room, numbers, me ? `${me.lat.toFixed(4)},${me.lon.toFixed(4)}` : '', (marks ?? []).map((m) => `${m.label}@${m.cell}:${m.n}${m.on ? '+' : ''}${m.person ? `f${m.fade}` : ''}${m.point ? `p${m.takes}/${m.dunes}/${m.text}` : ''}`).join(), opened ? `${opened.i}/${opened.j ?? ''}/${(opened.kinds ?? []).join('')}` : '', beside, look ? `${look.zoom}/${look.dx}/${look.dy}/${look.globe ? `${look.globe.lon.toFixed(2)},${look.globe.lat.toFixed(2)}` : ''}` : '', clear.map((o) => `${o.x},${o.y},${o.r}`).join()].map((x) => (typeof x === 'object' ? identity(x) : x)).join('|');
  if (memo.get(id)?.key === key) return memo.get(id).svg;
  const inner = { x: 0, y: 0, w: box.w, h: box.h }, v = mapView(shapes, inner, pad, min, room, look, clear);
  const who = whoMarks(marks, v, box, k, beside);
  const avoid = [...v.hexes.map((h) => [h.x - 20 * k, h.y - 20 * k, h.x + 20 * k, h.y + 20 * k]), ...who.map((m) => [m.x - 13 * k, m.y - 13 * k, m.x + 13 * k, m.y + 13 * k]), ...keep]; // no town name on a hexagon, on a group's bubble or on what lies on the map (keep)
  const dot = me && v.at ? v.at([me.lat, me.lon]) : null, seen = dot && dot[0] >= 0 && dot[0] <= box.w && dot[1] >= 0 && dot[1] <= box.h; // this device's own position (29.11., user: „eigene GPS sichtbar“): only on its own screen
  const onNumber = seen && numbers && v.hexes.some((h) => h.n && h.id !== NO_DUNE && Math.hypot(h.x - dot[0], h.y - dot[1]) < 13 * k); // the dot would lie on an area's number: a ring round it instead, the number stays readable
  const hexes = v.hexes.filter((h) => h.id !== NO_DUNE).map((h) => `<g data-role="value:dune:${esc(h.id)}"><path class="dune-hex${chosen.includes(h.id) ? ' on' : ''}${h.n ? '' : ' none'}" d="${h.d}"/>${numbers && h.n ? `<text x="${f1(h.x)}" y="${f1(h.y + 4 * k)}">${h.n}</text>` : ''}</g>`).join('')
    + (seen ? (onNumber ? `<circle class="dune-me-ring" cx="${f1(dot[0])}" cy="${f1(dot[1])}" r="${f1(11 * k)}"/>` : `<circle class="dune-me-halo" cx="${f1(dot[0])}" cy="${f1(dot[1])}" r="${f1(9 * k)}"/><circle class="dune-me" cx="${f1(dot[0])}" cy="${f1(dot[1])}" r="${f1(4.5 * k)}"/>`) : '')
    + who.map((m) => (m.person // her dune in the moment (08.12.): a card with her name, paler the longer she stood still, dashed at the edge
      ? `<g class="dune-who person${m.edge ? ' edge' : ''}" style="opacity:${m.fade}"><rect x="${f1(m.x - 11 * k)}" y="${f1(m.y - 11 * k)}" width="${f1(22 * k)}" height="${f1(22 * k)}" rx="${f1(6 * k)}"/><text x="${f1(m.x)}" y="${f1(m.y + 3 * k)}">${esc(String(m.label).slice(0, 2))}</text><text class="name" x="${f1(m.x)}" y="${f1(m.y + 22 * k)}">${esc(String(m.label).slice(0, 10))}</text></g>`
      : m.point // a sharing point where its takes were made (05.12., dune-map.js pointMarks): a card, the number = its takes there
      ? `<g class="dune-who point${m.on ? ' on' : ''}" data-role="swarm:${m.i}"><rect x="${f1(m.x - 10 * k)}" y="${f1(m.y - 10 * k)}" width="${f1(20 * k)}" height="${f1(20 * k)}" rx="${f1(6 * k)}"/><text x="${f1(m.x)}" y="${f1(m.y + 3 * k)}">${esc(String(m.text ?? m.label).slice(0, 2))}</text>${m.n ? `<text class="n" x="${f1(m.x + 10 * k)}" y="${f1(m.y - 7 * k)}">${m.n}</text>` : ''}</g>`
      : `<g class="dune-who${m.on ? ' on' : ''}${m.n ? '' : ' rule'}${m.api && !Object.keys(m.ways ?? {}).some((h) => h !== 'api') ? ' api' : ''}" data-role="swarm:${m.i}">${m.api && !Object.keys(m.ways ?? {}).some((h) => h !== 'api') ? `<rect x="${f1(m.x - 11 * k)}" y="${f1(m.y - 11 * k)}" width="${f1(22 * k)}" height="${f1(22 * k)}" rx="${f1(5 * k)}"/>` : `<circle cx="${f1(m.x)}" cy="${f1(m.y)}" r="${f1(11 * k)}"/>`}<text x="${f1(m.x)}" y="${f1(m.y + 3 * k)}">${esc(m.label.slice(0, 2))}</text>${m.n ? `<text class="n" x="${f1(m.x + 10 * k)}" y="${f1(m.y - 7 * k)}">${m.n}</text>` : ''}</g>`)).join('')
    + someonesSvg(who.find((m) => opened && m.i === opened.i), opened, box, k, lang);
  const sea = v.globe ? `<circle class="globe-sea" cx="${f1(v.globe.cx)}" cy="${f1(v.globe.cy)}" r="${f1(v.globe.R)}"/>` : ''; // the globe (06.12.): the sea as a ball, the land on it
  const svg = `<svg class="dune-map${v.globe ? ' globe' : ''}" data-map="${esc(id)}" viewBox="0 0 ${f1(box.w)} ${f1(box.h)}" style="width:${px(box.w)};height:${px(box.h)}"><clipPath id="${id}-clip"><rect width="${f1(box.w)}" height="${f1(box.h)}" rx="${f1(10 * k)}"/></clipPath><g clip-path="url(#${id}-clip)">${sea}${baseSvg(base, v.at, { scale: v.scale, box: inner, k, lang, avoid })}${hexes}</g></svg>`;
  memo.set(id, { key, svg, v });
  return svg;
}
/**
 * Where the groups' bubbles lie on the map (29.11.): each at its cell – at the upper right of the hexagon drawn there, several at one dune stand side by side (21 px apart, at the map's edge to the left).
 * A cell outside what the map shows: not drawn.
 * marks: [{ label, cell, at: [lat, lon], n, on }] · v: the map's view · → [{ ...mark, i, x, y }], all in sight
 */
function whoMarks(marks, v, box, k, beside = 17 * k) {
  if (!marks?.length || !v.at) return [];
  const out = [], taken = [];
  for (const [i, m] of marks.entries()) {
    if (m.person && m.at) { out.push({ ...m, i, ...personAt(v.at(m.at), box, k) }); continue; } // her dune in the moment (08.12.): where she is – beyond what the map shows: at its edge, in her direction
    if (!m.at) continue; // every one drawn (30.11., user: „keine Limitierungen“)
    let [x, y, behind] = v.at(m.at);
    if (behind) continue; // on the far side of the globe (06.12.)
    const hex = v.hexes.find((h) => h.id !== NO_DUNE && Math.hypot(h.x - x, h.y - y) < 22 * k); // with or without takes in this time: the bubble stays where it stands while the time moves
    const away = hex ? Math.atan2(-beside * 0.88, beside) : null; // from the hexagon to the bubble: its someones spread on that side
    if (hex) { x = hex.x + beside; y = hex.y - beside * 0.88; }
    y = Math.max(12 * k, Math.min(box.h - 12 * k, y));
    const inside = (px) => px >= 12 * k && px <= box.w - 12 * k, free = (px) => !taken.some((p) => Math.hypot(p[0] - px, p[1] - y) < 20 * k);
    const x0 = x, step = [0, 1, -1, 2, -2, 3, -3].find((i) => inside(x0 + i * 21 * k) && free(x0 + i * 21 * k)); // beside one another: to the right, at the map's edge to the left
    if (step === undefined || Math.abs(v.at(m.at)[1] - y) > 40 * k) continue; // no room, or its cell lies outside what the map shows
    x = x0 + step * 21 * k;
    taken.push([x, y]);
    out.push({ ...m, i, x, y, away }); // i: which of the marks given it is (the role names it)
  }
  return out;
}
/**
 * The dunes given to me in the moment (08.12., direct.js dunes; user: „Ich sehe wer mit mir teilen möchte“): each her
 * card on the large map, her name on it; the longer ago she last moved, the paler (half pale after ≈ 20 min, never gone
 * while she is connected). → marks
 */
export const personMarks = (dunes, now = Date.now()) => (dunes ?? []).map((d) => ({ label: d.label, id: d.id, cell: `p:${d.id}:${d.lat.toFixed(5)},${d.lon.toFixed(5)}`, at: [d.lat, d.lon], n: 0, person: true, fade: Number((0.35 + 0.65 * Math.exp(-Math.max(0, now - d.at) / 1_800_000)).toFixed(2)) }));
/** Where her card stands: at her dune; outside the box or behind the globe → at the edge, on the line from the middle to her. → { x, y, edge } */
export function personAt([x, y, behind], box, k = 1) {
  const e = 16 * k, cx = box.w / 2, cy = box.h / 2, out = x < e || x > box.w - e || y < e || y > box.h - e;
  if (out) { const dx = x - cx, dy = y - cy, t = Math.min((cx - e) / Math.max(Math.abs(dx), 1e-9), (cy - e) / Math.max(Math.abs(dy), 1e-9)); x = cx + dx * t; y = cy + dy * t; }
  return { x, y, edge: Boolean(out || behind) };
}
/**
 * The someones of the bubble that is open (29.11., user: „someones sichtbar … und direkt connection möglich“ · „Round
 * Connection: die Symbole, die um einen someone entstehen“ · „wie jemand dazu kam, differenziert aufzeigen“): round the
 * group's bubble ≤ 8 small ones (two letters each; the 8th says how many more), each drawn by how she came in
 * (dune-map.js HOW): startpoint = a double ring · site = solid · direct (from outside by a Startpoint) = dashed · relay (from
 * outside by someone within) = dotted · api (from another system) = a rounded square. Who took whom in: a line between the
 * two (solid on site, dashed from outside); whoever was taken in by someone not shown hangs on the group's bubble. A bubble
 * beside a hexagon spreads them over 200° on the side away from it. Under them a line says how many came which way,
 * with the same marks. One of them tapped: the ring of her connections round her, each kind in its fixed direction
 * (connections.js ring) – a tap on a sign or a swipe from her towards it opens that app at her.
 * m: the open mark with x, y, who, ways, edges, extra · opened: { i, j, kinds } · → SVG text
 */
export const SOMEONES = 8;
const WAY_WORD = { de: { startpoint: 'Startpoint', site: 'vor Ort', direct: 'über Startpoint', relay: 'über jemanden', api: 'API' }, en: { startpoint: 'Startpoint', site: 'on site', direct: 'by a Startpoint', relay: 'by someone', api: 'API' } };
const mark = (how, x, y, r, k) => (how === 'api' ? `<rect x="${f1(x - r)}" y="${f1(y - r)}" width="${f1(2 * r)}" height="${f1(2 * r)}" rx="${f1(r * 0.45)}"/>` : `<circle cx="${f1(x)}" cy="${f1(y)}" r="${f1(r)}"/>${how === 'startpoint' ? `<circle class="inner" cx="${f1(x)}" cy="${f1(y)}" r="${f1(r - 2.6 * k)}"/>` : ''}`);
function someonesSvg(m, opened, box, k, lang = 'de') {
  if (!m) return '';
  if (m.point && !m.who?.length) return `<g class="dune-ways"><text x="${f1(10 * k)}" y="${f1(box.h - 10 * k)}">${esc(`${m.text ?? m.label} · ${m.takes} Takes · ${m.dunes} ${m.dunes === 1 ? 'dune' : 'dunes'}`)}</text></g>`; // a sharing point open (05.12.): how many takes it holds, made in how many dunes
  const words = WAY_WORD[lang] ?? WAY_WORD.en, ways = Object.entries(m.ways ?? {}).filter(([, n]) => n);
  const legend = () => { // how many came which way: a line under the map, the same marks
    const parts = [...ways, ...(m.extra ? [['api', m.extra]] : [])].reduce((acc, [h, n]) => { const was = acc.find((x) => x[0] === h); if (was) was[1] += n; else acc.push([h, n]); return acc; }, []);
    if (!parts.length) return '';
    let x = 10 * k; const y = box.h - 10 * k;
    return `<g class="dune-ways">${parts.map(([h, n]) => { const label = `${n} ${words[h]}${h === 'api' && m.api ? ` · ${m.api}` : ''}`, g = `<g class="dune-one ${h}">${mark(h, x + 5 * k, y - 3 * k, 4.5 * k, k)}</g><text x="${f1(x + 13 * k)}" y="${f1(y)}">${esc(label)}</text>`; x += (16 + label.length * 5.2) * k; return g; }).join('')}</g>`;
  };
  if (!m.who?.length) return legend();
  const n = Math.min(m.who.length, SOMEONES), side = m.away != null && n > 1, R = (n <= 4 ? 27 : side ? 40 : 34) * k, more = m.who.length - n; // beside a hexagon: over 200° on the side away from it (its number and the area's bubble stay free), 40 px out so that 8 fit
  const inX = (x) => Math.max(10 * k, Math.min(box.w - 10 * k, x)), inY = (y) => Math.max(10 * k, Math.min(box.h - 10 * k, y));
  const arc = (200 * Math.PI) / 180;
  const at = Array.from({ length: n }, (_, j) => { const a = side ? m.away - arc / 2 + (j * arc) / (n - 1) : (m.away ?? -Math.PI / 2) + (m.away != null ? 0 : (j * 2 * Math.PI) / n + (n === 2 ? Math.PI / 2 : 0)), r = R + (opened?.j === j ? 16 * k : 0); return [inX(m.x + r * Math.cos(a)), inY(m.y + r * Math.sin(a))]; }); // the one whose ring shows stands 16 px further out: her ring keeps clear of the group's bubble
  const keyOf = (p) => p.id ?? p.label, seat = new Map(m.who.slice(0, n).map((p, j) => [keyOf(p), at[j]]));
  const fed = new Set();
  const lines = (m.edges ?? []).map((e) => { const a = seat.get(e.from), b = seat.get(e.to); if (!a || !b) return ''; fed.add(e.to); return `<line class="took ${e.how}" x1="${f1(a[0])}" y1="${f1(a[1])}" x2="${f1(b[0])}" y2="${f1(b[1])}"/>`; }).join('');
  let out = `<g class="dune-took">${at.map(([x, y], j) => (fed.has(keyOf(m.who[j])) ? '' : `<line class="took ${m.who[j].how}" x1="${f1(m.x)}" y1="${f1(m.y)}" x2="${f1(x)}" y2="${f1(y)}"/>`)).join('')}${lines}</g>`; // who was taken in by someone shown hangs on her, the others on the group
  out += at.map(([x, y], j) => { const p = m.who[j], rest = more > 0 && j === n - 1;
    return `<g class="dune-one ${rest ? 'more' : p.how}${opened?.j === j ? ' on' : ''}" data-role="${rest ? `swarm:${m.i}` : `someone:${m.i}:${j}`}">${mark(rest ? 'site' : p.how, x, y, 9 * k, k)}<text x="${f1(x)}" y="${f1(y + 3 * k)}">${rest ? `+${more + 1}` : esc(p.label.slice(0, 2))}</text></g>`; }).join('');
  const j = opened?.j;
  if (j != null && at[j] && opened.kinds?.length) {
    const [x, y] = at[j];
    out += ring(opened.kinds, 9 * k, 11 * k).map((w) => `<g class="dune-way" data-role="way:${w.kind}" transform="translate(${f1(x + w.x)} ${f1(y + w.y)})"><circle r="${f1(8.5 * k)}"/><path transform="translate(${f1(-5.5 * k)} ${f1(-5.5 * k)}) scale(${(0.46 * k).toFixed(3)})" d="${w.path}"/></g>`).join('');
  }
  return out + legend();
}

/**
 * The map in space, time above it (30.11., user: „drehen lassen in 3D und Datum obendrüber · wie bei viel Kartenbewegung
 * und großen groups, vielen takes“): the map lies tilted (tilt°, 0 = flat … 75), turned round its middle (turn°); over
 * every area a column of discs, one per step of the calendar that holds takes there – days while the takes span ≤ 32
 * days, else months, else years – the oldest at the bottom, the newest at the top (≤ 240 px); a disc as large as it holds
 * takes (√), dark when it lies in the chosen period. A line with the dates stands at the map's upper left corner.
 * Cost (many takes, large groups): one pass over the takes (each counted once in its area and step), every disc drawn
 * (no cap, 30.11., user: „keine Limitierungen“ – ≤ areas × 32); turning and tilting change only one CSS transform –
 * nothing is computed again while the fingers move; the browser draws it on the graphics chip.
 * map: the SVG · v: where its areas lie (duneMapSvg's memo) · space: { on, tilt, turn } · → HTML
 */
export const SPACE = Object.freeze({ tilt: 58, high: 240, steps: 32 }); // every disc drawn (30.11., user: „keine Limitierungen einsetzen“)
function stepsOf(entries) {
  let lo = Infinity, hi = -Infinity;
  for (const e of entries) if (e.t > 0) { if (e.t < lo) lo = e.t; if (e.t > hi) hi = e.t; }
  if (!(hi >= lo)) return null;
  const a = new Date(lo), b = new Date(hi), days = Math.round((Date.UTC(b.getFullYear(), b.getMonth(), b.getDate()) - Date.UTC(a.getFullYear(), a.getMonth(), a.getDate())) / 864e5) + 1;
  const months = (b.getFullYear() - a.getFullYear()) * 12 + b.getMonth() - a.getMonth() + 1;
  const step = days <= SPACE.steps ? 'day' : months <= SPACE.steps ? 'month' : 'year';
  const keyOf = (t) => { const d = new Date(t), two = (n) => String(n).padStart(2, '0'); return step === 'day' ? `${d.getFullYear()}.${two(d.getMonth() + 1)}.${two(d.getDate())}` : step === 'month' ? `${d.getFullYear()}.${two(d.getMonth() + 1)}` : `${d.getFullYear()}`; };
  const keys = [];
  if (step === 'day') for (let i = 0; i < days; i++) keys.push(keyOf(new Date(a.getFullYear(), a.getMonth(), a.getDate() + i).getTime()));
  else if (step === 'month') for (let i = 0; i < months; i++) keys.push(keyOf(new Date(a.getFullYear(), a.getMonth() + i, 1).getTime()));
  else for (let y = Math.max(a.getFullYear(), b.getFullYear() - SPACE.steps + 1); y <= b.getFullYear(); y++) keys.push(String(y));
  return { step, keys, keyOf };
}
export function spaceHtml(map, v, all, f, box, space, { k = 1, lang = 'de' } = {}) {
  const tilt = space.tilt ?? SPACE.tilt, turn = space.turn ?? 0, wrap = (inner) => `<div class="map-space" style="width:${px(box.w)};height:${px(box.h)}"><div class="map-plane" data-key="map-plane" style="transform:rotateX(${tilt}deg) rotateZ(${turn}deg)">${inner}</div></div>`;
  const S = stepsOf(all ?? []), hexes = (v?.hexes ?? []).filter((h) => h.id !== NO_DUNE);
  if (!S || !hexes.length) return wrap(map);
  const span = f.on.date ? f.value.date : null, idx = new Map(S.keys.map((key, i) => [key, i])), high = SPACE.high * k;
  const resOf = (id) => { const hex = String(id).replace(/^o_/, ''); return /^[0-9a-f]{15,16}$/i.test(hex) ? Number((BigInt(`0x${hex}`) >> 52n) & 15n) : -1; };
  const res = resOf(hexes[0].id), at = new Map(hexes.map((h) => [String(h.id).replace(/^o_/, '').toLowerCase(), h])), count = new Map();
  for (const e of all ?? []) {
    if (!e.dune || !(e.t > 0)) continue;
    const cell = parentCell(e.dune, res), h = cell && at.get(cell), i = idx.get(S.keyOf(e.t));
    if (!h || i == null) continue;
    const key = `${h.id}|${i}`; count.set(key, (count.get(key) ?? 0) + 1);
  }
  const most = Math.max(1, ...count.values()), n = Math.max(1, S.keys.length - 1);
  const discs = [...count].sort((a, b) => b[1] - a[1]).map(([key, c]) => {
    const [id, i] = key.split('|'), h = hexes.find((x) => x.id === id), z = (Number(i) / n) * high, r = (3 + 7 * Math.sqrt(c / most)) * k;
    const [a, b] = periodRange(S.keys[i]) ?? [0, 0], on = !span || (a <= span[1] && b >= span[0]);
    return `<i class="disc${on ? ' on' : ''}" style="left:${px(h.x - r)};top:${px(h.y - r)};width:${px(2 * r)};height:${px(2 * r)};transform:translateZ(${px(z)})"></i>`;
  }).join('');
  const stems = hexes.filter((h) => [...count.keys()].some((x) => x.startsWith(`${h.id}|`))).map((h) => `<i class="stem" style="left:${px(h.x - 0.5)};top:${px(h.y)};height:${px(high)}"></i>`).join('');
  const said = (key) => (S.step === 'day' ? `${periodLabel(key, lang)} ${periodLabel(key.slice(0, 7), lang)}` : S.step === 'month' ? periodLabel(key, lang, { year: true }) : key);
  const ticks = [0, Math.round(n / 2), n].filter((x, j, all3) => all3.indexOf(x) === j).map((i) => `<b class="tick" style="transform:translateZ(${px((i / n) * high)}) rotateX(-90deg)">${esc(said(S.keys[i]))}</b>`).join('');
  return wrap(`${map}<div class="map-time" style="left:${px(14 * k)};top:${px(14 * k)}"><i class="axis" style="height:${px(high)}"></i>${ticks}</div>${stems}${discs}`);
}
/** What a map shows now, in degrees (30.11., for its land after the fingers moved it): { lon0, lon1, lat0, lat1 } or null. */
export const shownView = (id) => (memo.get(id)?.v?.globe ? null : memo.get(id)?.v?.view ?? null); // on the globe: no flat view – a finger marks only the areas under it
/** The globe a map shows now (06.12.): { lon, lat, R, cx, cy }, or null when it is flat. */
export const mapGlobe = (id) => memo.get(id)?.v?.globe ?? null;
/** Where the areas of a map lie as drawn last (06.12., for the rings of nearness: map-wave.js): [{ id, x, y, d, n }] */
export const mapHexes = (id) => memo.get(id)?.v?.hexes ?? [];
/**
 * A dune written at the map's lower edge (30.11., user: „Möglichkeit zu schreiben unten: Städte oder ///“): a town of the
 * base map, coordinates, a map link or geo: – Enter = its surroundings are chosen (gestures-take.js, similar-flow.js
 * chooseWritten); ///what3words needs its key at the gateway (not built: said so). A real input: the phone's keyboard,
 * kept while the map is drawn anew (morph.js keeps an element of the same data-key).
 */
export function writeField(id, lang = 'de') {
  const hint = lang === 'de' ? 'Stadt, Koordinaten oder ///' : 'Town, coordinates or ///';
  return `<input class="map-write" data-key="map-write:${esc(id)}" data-role="map:write" data-map="${esc(id)}" type="search" enterkeyhint="search" autocomplete="off" autocapitalize="words" spellcheck="false" placeholder="${esc(hint)}">`;
}
/** The own position and the order of the map in one sign (30.11.): an arrowhead, down = nearest first, up = farthest; filled = on. */
export function gpsSign(here, turned = false) {
  const on = here?.on !== false;
  return `<span class="gps${on ? ' on' : ''}" data-role="here" data-key="gps"><svg viewBox="0 0 24 24" style="transform:rotate(${turned ? 0 : 180}deg)"><path d="M12 2 4.5 20.3l.7.7L12 18l6.8 3 .7-.7z"/></svg></span>`;
}
/** The sign that tilts the map into space and back (30.11.): top right on the map. */
const ids = new WeakMap(); let next = 1;
const identity = (o) => { if (!o) return '0'; if (!ids.has(o)) ids.set(o, next++); return ids.get(o); };

/** HTML of the sense shown over everything, or ''. data: { all, reach, duneMap, duneBase, me, lang, k } */
export const SIDE_W = RAIL_W; // CSS px: a rail beside the large map, as wide as its sign as in the lagoon (similar-view.js RAIL_W, 18.12.)
/** The rails beside the large map (06.12.): the letters left, the date right, each when open; the map between them. → { initial?, date?, land: { x, w } } inside the panel */
export function overSides(f, box, k = 1, top = (QUICK_H + 6) * k) {
  const open = railsOpen(f), out = {}, gap = 6 * k, w = SIDE_W, h = box.h - top - gap;
  let x0 = 0, x1 = box.w;
  if (open.includes('initial')) { out.initial = { x: gap, y: top, w, h }; x0 = gap + w + gap; }
  if (open.includes('date')) { out.date = { x: box.w - gap - w, y: top, w, h }; x1 = box.w - gap - w - gap; }
  if (x0 || x1 < box.w) { const room = Math.max(x0, box.w - x1); x0 = room; x1 = box.w - room; } // the map stays in the middle (06.12., user: „Die Karte soll mittig bleiben“)
  out.land = { x: x0, w: Math.max(80 * k, x1 - x0) };
  return out;
}
export function overHtml(st, size, { all = [], reach = [], duneMap = null, duneBase = null, dunes = [], me = '', lang = 'de', k = 1, here = null, marks = [], opened = null, looks = {}, space = null, rail = null } = {}) { // rail (06.12.): (z, box) → the rail's HTML (paint-similar.js railHtml), for the rails beside the large map
  const f = st.filters, z = f.full;
  if (!z || z === 'who' || !railsOpen(f).includes(z) || (st.similar !== 'many' && st.similar !== 'full')) return ''; // who: never here (28.11.) – its sign opens the view of the button
  // the row stays at the top (27.11.): another sense tapped = that one over everything, its own = back to its rail.
  // The map lies under the row, edge to edge; the rings, the calendar and the keys begin below it.
  const box = overBox(size, k), top = (QUICK_H + 6) * k, below = { x: box.x, y: box.y + top, w: box.w, h: box.h - top };
  const row = quickHtml(f, { x: 8 * k, y: 6 * k, w: box.w - 16 * k, h: (QUICK_H - 6) * k }, { open: z, here });
  const under = (html) => `<div class="over-body" style="top:${px(top)};height:${px(below.h)}">${html}</div>`;
  const sides = z === 'dune' && rail ? overSides(f, box, k, top) : null; // 06.12. (user: „in der Vollbild … links und rechts … die Leisten für Datum und Anfangsbuchstaben öffnen und schließen“)
  const land = sides?.land ?? { x: 0, w: box.w };
  const spotted = () => `<div class="over-land" style="left:${px(land.x)};width:${px(land.w)}">${duneOver(f, { ...box, w: land.w }, { duneMap, duneBase, k, lang, top, here, all, marks, opened, look: looks['over-map'] ?? null, space })}</div>${['initial', 'date'].filter((s) => sides?.[s]).map((s) => rail(s, sides[s])).join('')}`;
  const body = z === 'dune' ? spotted() : under(z === 'date' ? dateOver(f, below, { all, lang, k }) : lettersOver(f, below, { all, k }));
  return `<div class="over-panel ${z}" data-key="over:${z}" data-role="over" style="left:${px(box.x)};top:${px(box.y)};width:${px(box.w)};height:${px(box.h)}">${body}${row}</div>`;
}

function duneOver(f, box, { duneMap, duneBase, k, lang, top = 40 * k, here = null, all = [], marks = [], opened = null, look = null, space = null }) {
  if (!duneMap?.length) return '<div class="over-empty">◎</div>';
  // the row at the top: no name under it; 12 % margin round the takes' areas, for what lies around them
  const shapes = shapesNow(duneMap, all, f), map = duneMapSvg(shapes, duneBase, box, { k, chosen: f.value.dune ?? [], id: 'over-map', lang, pad: Math.max(12 * k, 0.12 * Math.min(box.w, box.h)), keep: [[0, 0, box.w, top]], me: here?.point ?? null, marks, opened, look, clear: [{ x: 32 * k, y: top + 38 * k, r: 26 * k }, { x: box.w / 2, y: 52 * k, r: 24 * k }] }); // the corner of the takes without a dune and the room under ◎ stay free
  return (space?.on ? spaceHtml(map, memo.get('over-map')?.v, all, f, box, space, { k, lang }) : map) + writeField('over-map', lang) + noDuneHex(all, f.value.dune ?? [], k, nowIn(all, f));
}

/** What the lagoon holds now of all results: the period, the letters and who chosen (a dune cuts nothing off). */
export function nowIn(all, f) {
  const any = (f.on.date && f.value.date) || (f.on.initial && f.value.initial?.length) || ((f.on.sharing || f.on.name) && ((f.value.sharing?.length ?? 0) + (f.value.name?.length ?? 0)));
  return any ? (all ?? []).filter((e) => passes(e, f)) : all ?? [];
}
const counted = { shapes: null, all: null, f: null, sig: '', out: null };
/**
 * The map's areas as the lagoon holds them now (29.11., user: „Zeitverlauf sichtbar, indem ich durch Zeit scrolle“ – on
 * the date's rail, „nicht separat“ · „via Metadatenauswahl die Ansicht eingegrenzt“): a period, letters or who chosen = every area counts only those
 * takes; an area without any keeps its outline. Nothing chosen = the shapes as they are. The same counts give the
 * same array, so the drawn map is kept (duneMapSvg's memo). Cost: one pass over all results per change.
 */
export function shapesNow(shapes, all, f) {
  if (!shapes?.length || !all?.length) return shapes;
  if (counted.shapes === shapes && counted.all === all && counted.f === f) return counted.out;
  const now = nowIn(all, f), out = now === all ? shapes : countedIn(shapes, now), sig = now === all ? '' : out.map((x) => x.n).join();
  const same = counted.shapes === shapes && counted.sig === sig && counted.out;
  Object.assign(counted, { shapes, all, f, sig, out: same || out });
  return counted.out;
}


/**
 * The takes that carry no dune (29.11., user: „ohne dieses Symbol, verwende freien Bereich links oder oben“): a hexagon
 * like the others, dashed, with their number – not on the land but in a strip kept free beside it (the rail: left ·
 * over everything: top left, under the row). Chosen and drawn over like any hexagon. all: every result · chosen: f.value.dune
 */
export const noDuneCount = (all) => (all ?? []).filter((e) => !e.dune).length;
export const NO_DUNE_STRIP = 46; // px at k = 1: the strip the rail keeps free for it
export function noDuneHex(all, chosen = [], k = 1, now = all) { // now (29.11.): what the lagoon holds of them at this time – the hexagon stays where it is, its number follows
  const n = noDuneCount(now); // 30.11. (user: „freier Bereich für Takes ohne Ort“): the corner always shows it, empty while there are none
  const r = 17, c = 20, pts = [-90, -30, 30, 90, 150, 210].map((a) => `${(c + r * Math.cos((a * Math.PI) / 180)).toFixed(1)},${(c + r * Math.sin((a * Math.PI) / 180)).toFixed(1)}`).join(' ');
  return `<span class="map-nodune${chosen.includes(NO_DUNE) ? ' on' : ''}${noDuneCount(all) ? '' : ' empty'}" data-role="value:dune:${NO_DUNE}" style="width:${px(40 * k)};height:${px(40 * k)}"><svg viewBox="0 0 40 40"><polygon points="${pts}"/>${n ? `<text x="20" y="24.5">${n}</text>` : ''}</svg></span>`;
}

/** The calendar: months with takes, newest first (or turned), a week a row, a dot per day as big as its takes. */
function dateOver(f, box, { all, lang, k }) {
  const count = new Map();
  for (const e of all) { if (!e.t) continue; const d = new Date(e.t), key = `${d.getFullYear()}.${String(d.getMonth() + 1).padStart(2, '0')}.${String(d.getDate()).padStart(2, '0')}`; count.set(key, (count.get(key) ?? 0) + 1); }
  const months = [...new Set([...count.keys()].map((x) => x.slice(0, 7)))].sort().reverse();
  if (f.order.date === 'old') months.reverse();
  if (!months.length) return '<div class="over-empty">▮</div>';
  const span = f.on.date ? f.value.date : null, most = Math.max(1, ...count.values()), out = [];
  let year = null;
  const names = Array.from({ length: 7 }, (_, i) => { try { return new Intl.DateTimeFormat(lang, { weekday: 'narrow' }).format(new Date(2026, 10, 23 + i)); } catch { return 'MDMDFSS'[i]; } }); // 23.11.2026 is a Monday
  for (const m of months.slice(0, 24)) {
    const [y, mo] = m.split('.').map(Number);
    if (y !== year) { year = y; out.push(`<div class="cal-year${inSpan(String(y), span) ? ' on' : ''}" data-role="period:${y}">${y}</div>`); }
    const first = (new Date(y, mo - 1, 1).getDay() + 6) % 7, days = new Date(y, mo, 0).getDate(), cells = [];
    for (let i = 0; i < first; i++) cells.push('<span class="cal-day none"></span>');
    for (let d = 1; d <= days; d++) {
      const key = `${m}.${String(d).padStart(2, '0')}`, n = count.get(key) ?? 0, r = n ? 3 + 7 * Math.sqrt(n / most) : 0;
      cells.push(n ? `<span class="cal-day${inSpan(key, span) ? ' on' : ''}" data-role="period:${key}"><em style="width:${f1(2 * r * k)}px;height:${f1(2 * r * k)}px"></em><b>${d}</b></span>` : `<span class="cal-day empty"><b>${d}</b></span>`);
    }
    out.push(`<div class="cal-month${inSpan(m, span) ? ' on' : ''}"><div class="cal-title" data-role="period:${m}">${esc(periodLabel(m, lang))}</div><div class="cal-grid">${names.map((x) => `<span class="cal-head">${esc(x)}</span>`).join('')}${cells.join('')}</div></div>`);
  }
  return `<div class="cal">${out.join('')}</div>`;
}

/** Every letter a key: dark = takes begin with it (how many), pale = none. */
function lettersOver(f, box, { all, k }) {
  const have = new Map(railValues(all, { ...f, group: { by: 'initial', level: LADDERS.initial.indexOf('letter') } }, 'initial').values.map((v) => [v.key, v.n]));
  const keys = [...'ABCDEFGHIJKLMNOPQRSTUVWXYZ', 'Ä', 'Ö', 'Ü', '#', ...[...have.keys()].filter((x) => !/^[A-ZÄÖÜ#]$/.test(x))];
  const on = f.value.initial ?? [];
  return `<div class="letters-over">${keys.map((c) => (have.has(c) ? `<span class="key${on.includes(c) ? ' on' : ''}" data-role="initial:${esc(c)}">${esc(c)}<i>${have.get(c)}</i></span>` : `<span class="key none">${esc(c)}</span>`)).join('')}</div>`;
}
