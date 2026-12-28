// lines-full.js — the lines of what the wide button holds, over the whole screen (15.12.).
//
// Purpose:   the user (15.12.): „Kann der Button groß werden damit der gesamte Bildschirm (wie bei Sharingpoints swarm) für
//            die metadaten Strand lines bereitsteht (Takefenster … darin öffenbar)“ · „den Button breit ziehen und dann
//            vertikal aufziehen gibt die Möglichkeit auf Timeline (und in abstrakten verallgemeinerten Metadaten Strands
//            Line) Strands zu kombinieren bearbeiten“. The open clip – a take, or a whole line (line-clip.js) – spread
//            upright grows to the screen: every strand a row a finger meets, the take window small under them with its
//            arcs (user 15.12.: „Das Take Fenster unter den strands“), the moment one mark through all rows. The rows are laid by a sense: by time (a second is as wide
//            everywhere) or by context (every word one step, what lies between a quarter step) – the same parts under
//            another measure. Every touch reads where a finger lies through that measure (measure().ms), so what a touch
//            does is the same on every line; a further sense is a further stepsOf().
// In / out:  linesLayout(L0, size, take, t) → the take's layout with the window small at the bottom, and L.lines =
//              { t, frame, head, label, area, rows: [{ kind 'ruler' | 'v' | 'a' | 'x', i, y, h }], top, bottom }
//            stepsOf(take, by) → [{ from, to, w }] or null (laid by time) · measure(L, take, ms, zoom, by) → { by, x(ms), ms(x) }
//            rowAt(L, y) → the row under a finger or null · linesSvg(st, L, take, data) → SVG text · atEnd(st, take) →
//            the mark stands at the end of all (its last FREE_MS = 30 ms) · L.button { x, y, r } = the button on the mark
//            Roles: lines (the ground) · ruler · row:<strand> · row:x · row:dune · row:who · button · sense:<time|context|dune|who> · strand:<kind> · behind:<i>
// Depends:   layout.js (timeline, arcs), form.js (outline), paint.js (timelineSvg), strands.js
// Test:      tests/lines-full.test.mjs
//            The button stays (user 15.12.: „Und Button bleibt damit sharingpoint swarm sich öffnen lässt daraus“): on the
//            mark between the rows and the window, the line through it, the takes of a line as small pictures on it – the
//            take of the moment in the button; at the end of all it is free (atEnd): ● takes the next take.
// Limits:    a phone 390 × 844: the window 164 px at y 650 … 814, the button 40 px at y 626 (met within 52), the rows
//            between y 64 and 598 (534 px): a picture 64 px, a sound 48, the context 48, 8 px between; with room to spare
//            each is up to half as high again (one picture + one sound + the context: 96 · 72 · 72 px), 2 pictures + 2
//            sounds + the context = 481 px; more than fit shrink alike and stay under the senses: 12 pictures at 30 px and
//            more, beyond that thinner than a finger · a phone across 844 × 390: the window 86 px, 158 px of rows (a
//            picture 47 px, a sound 35; 2 pictures + 2 sounds: 26 and 19 px) · laid by context needs a word with its own time (said into the sound),
//            or a line of takes with words; a take with none lies by time · by dune and by who (17.12.): each run of one dune or one
//            someone a step, as soon as there are two · their rows (30 px each) show when a take knows its dune or its someone

import { has } from '../1-model/has.js';
import { timeline, arcsOf, strandPieces } from './layout.js';
import { outline, pathOf } from './form.js';
import { timelineSvg } from './paint.js';
import { strandsOf, lengthOf, wordsIn, restsIn } from './strands.js';

const lerp = (a, b, t) => a + (b - a) * t;
const f1 = (n) => n.toFixed(1);
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
/** The moment stands at the end of all (the last FREE_MS ms): the button is free – what it then takes comes after. */
export const FREE_MS = 30;
/** The spans of the further :x strands (x-strands.js) on their rows, and the one being drawn (draft: { k, from, to }). */
function spansSvg(take, G, M, k, draft) {
  const out = [];
  for (const row of G.rows.filter((r) => r.kind === 'xs')) {
    const list = [...(take.xs?.[row.k] ?? []).map((s, j) => ({ ...s, j })), ...(draft?.k === row.k ? [{ ...draft, j: -1 }] : [])];
    for (const s of list) {
      const a = M.x(Math.min(s.from, s.to)), b = M.x(Math.max(s.from, s.to)), y = row.y + 4 * k, h = row.h - 8 * k;
      if (b < G.area.x || a > G.area.x + G.area.w) continue;
      const id = `sp${row.k}_${s.j}`;
      out.push(`<g class="ln-span${s.j < 0 ? ' draft' : ''}${s.text ? '' : ' empty'}"${s.j >= 0 ? ` data-role="span:${row.k}:${s.j}"` : ''}><rect x="${f1(a)}" y="${f1(y)}" width="${f1(Math.max(2, b - a))}" height="${f1(h)}" rx="${f1(6 * k)}"/>`
        + (s.text ? `<clipPath id="${id}"><rect x="${f1(a)}" y="${f1(y)}" width="${f1(Math.max(2, b - a))}" height="${f1(h)}"/></clipPath><text clip-path="url(#${id})" x="${f1(a + 6 * k)}" y="${f1(y + h / 2 + 4.5 * k)}">${esc(s.text)}</text>` : '') + '</g>');
    }
  }
  return out.join('');
}
/** Where span j of strand k lies on the screen (for the field that fills it). */
export function spanBox(L, take, st, k0, j) {
  const G = L.lines, row = G.rows.find((r) => r.kind === 'xs' && r.k === k0), s = take.xs?.[k0]?.[j];
  if (!row || !s) return null;
  const M = measure(L, take, st.wideMs, st.wideZoom ?? 1, senseOf(st, take)), a = Math.max(G.area.x, M.x(s.from)), b = Math.min(G.area.x + G.area.w, M.x(s.to));
  return { x: a, y: row.y, w: Math.max(80 * L.k, b - a), h: row.h };
}
/** Is the button free – the mark at the end of what the clip holds? */
export const atEnd = (st, take) => st.wideMs >= lengthOf(take) - FREE_MS;
/** A row's height in px at k = 1, and the least it keeps. */
export const ROW = Object.freeze({ ruler: 22, v: 64, a: 48, x: 48, sense: 30, gap: 8, least: 30, most: 1.5 });
/** Laid by context: a word is STEP_PX wide at k = 1 and zoom 1, what lies between two words REST of that. */
export const STEP_PX = 72, REST = 0.25;
/** The button inside the full screen: its radius in px at k = 1 (40 px across, met within 48). */
export const BUTTON_R = 20;
/** The senses that are rows of their own under the strands and that lay a clip (17.12.): dune (◎) and who (◯). */
export const ROWS_OF_SENSES = Object.freeze(['dune', 'who']);
/** The rows of senses under the strands: dune, who, and the day each take was made (▮, as the date in Similar). */
export const SENSE_ROWS = Object.freeze([...ROWS_OF_SENSES, 'date']);
/** The day of a moment in this device's time: 'YYYY-MM-DD', or null. */
const dayOf = (ms) => { if (!(ms > 0)) return null; const d = new Date(ms), two = (n) => String(n).padStart(2, '0'); return `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}`; };
/**
 * What a take carries of the senses along its time (17.12., TODO line: „the senses as rows … the dunes a take passed, who
 * signs when“): [{ from, to, dune, who }] – a line's clip one span per take (its bounds, line-clip.js sensesAt), a take alone one.
 */
export function sensesOf(take) {
  if (take?.bounds && take.sensesAt) return take.bounds.slice(0, -1).map((from, n) => ({ from, to: take.bounds[n + 1], dune: take.sensesAt[n]?.dune ?? null, who: take.sensesAt[n]?.who ?? null, date: dayOf(take.sensesAt[n]?.t) })).filter((s) => s.to > s.from);
  const len = take ? lengthOf(take) : 0;
  return len > 0 ? [{ from: 0, to: len, dune: take.dune ?? null, who: take.who ?? null, date: dayOf(take.t) }] : [];
}
/** The runs of one sense: neighbours with the same value are one. → [{ from, to, value }] (value null = it is unknown there) */
export function runsOf(take, sense) {
  const out = [];
  for (const s of sensesOf(take)) {
    const v = s[sense] ?? null, last = out.at(-1);
    if (last && last.value === v && last.to === s.from) last.to = s.to;
    else out.push({ from: s.from, to: s.to, value: v });
  }
  return out;
}
/** One of five tints for a value (look.css .ln-sense.t0 … t4): the same dune, the same someone, the same tint. */
const tintOf = (v) => { let h = 0; for (const c of String(v)) h = (h * 31 + c.charCodeAt(0)) >>> 0; return h % 5; };
/**
 * The runs of dune, who and date on their rows: a bar each in its tint – who with the name, a dune with the town nearest
 * its middle (data.duneName, the base map's towns), a day as the device writes it (data.dayLabel).
 */
function sensesSvg(take, G, M, k, data = {}) {
  const out = [];
  for (const row of G.rows.filter((r) => SENSE_ROWS.includes(r.kind))) {
    runsOf(take, row.kind).forEach((run, n) => {
      const a = Math.max(G.area.x - 20 * k, M.x(run.from) + 1.5 * k), b = Math.min(G.area.x + G.area.w + 20 * k, M.x(run.to) - 1.5 * k);
      if (b - a < 1) return;
      const y = row.y + 3 * k, h = row.h - 6 * k, id = `se${row.kind}${n}`, label = run.value == null ? '' : row.kind === 'who' ? String(run.value) : row.kind === 'dune' ? data.duneName?.(run.value) ?? '' : data.dayLabel?.(run.value) ?? run.value;
      out.push(`<g class="ln-sense ${run.value == null ? 'unknown' : `t${tintOf(run.value)}`}"><rect x="${f1(a)}" y="${f1(y)}" width="${f1(b - a)}" height="${f1(h)}" rx="${f1(Math.min(8 * k, h / 2))}"/>`
        + (label ? `<clipPath id="${id}"><rect x="${f1(a)}" y="${f1(y)}" width="${f1(b - a)}" height="${f1(h)}"/></clipPath><text clip-path="url(#${id})" x="${f1(a + 6 * k)}" y="${f1(y + h / 2 + 4 * k)}">${esc(label)}</text>` : '') + '</g>');
    });
  }
  return out.join('');
}

/** The senses in the row at the top, where each stands (paint-over.js quickHtml: letters far left · dune and who in the middle · date far right). */
export const SENSES = Object.freeze(['context', ...(has('map') ? ['dune'] : []), 'who', 'time']); // the dunes where the map came along (1-model/has.js)
const SIGN = { context: 'A', dune: '◎', who: '◯', time: '▮' }; // as in Similar (paint-over.js SIGN)

/**
 * The layout while the clip's lines fill the screen. L0: the take's layout (layout.js takeLayout) · size { w, h } · take:
 * what the clip holds · t 0…1: how far it has grown. The window goes to the bottom, under the mark, as large as 42 % of the
 * width or 22 % of the height allow; its arcs go with it (they follow cx, cy, rx, ry, scale). The rows stand on it and grow
 * upward. L.button = the button on the mark, between the rows and the window (x = the mark, in the middle of the rows);
 * L.span = how wide the whole clip lies at zoom 1 (80 % of the rows' width). size: { w, h, pad } as app.js size() gives it – above the home bar, clear of the notch.
 */
export function linesLayout(L0, size, take, t = 1) {
  const { w, h } = size, k = L0.k, f = Math.max(0, Math.min(1, t)), side = Math.max(10 * k, size.pad ?? 0); // clear of a phone's notch across (safe.js)
  const frame = { x: side, y: 10 * k, w: w - 2 * side, h: h - 20 * k, r: 30 * k };
  const head = { y: frame.y + 6 * k, h: 34 * k };
  const D = Math.min(0.42 * w, 0.22 * h), q = Math.min(1, D / (2 * L0.rx), D / (2 * L0.ry));
  // the window under the strands (15.12., user: „Das Take Fenster unter den strands“): as far down as the frame lets it, its
  // arcs clear of the edge. On it the button stays (user: „Und Button bleibt damit sharingpoint swarm sich öffnen lässt
  // daraus“), on the mark, where it lies on the line above the large window too: the takes run through it. Above it the
  // rows, the last 8 px over the button; they grow upward with every strand.
  const cy1 = frame.y + frame.h - 20 * k - L0.ry * q, br = BUTTON_R * k, by1 = cy1 - L0.ry * q - 4 * k - br;
  const label = { x: frame.x + 10 * k, w: 30 * k }, area = { x: frame.x + 44 * k, w: frame.w - 54 * k }, mark = area.x + area.w / 2;
  const cx = lerp(L0.cx, mark, f), cy = lerp(L0.cy, cy1, f), z = lerp(1, q, f), rx = L0.rx * z, ry = L0.ry * z; // the window stands under the mark: the moment it shows
  const m = L0.media ?? { x: L0.cx - L0.rx, y: L0.cy - L0.ry, w: 2 * L0.rx, h: 2 * L0.ry };
  const media = { x: cx + (m.x - L0.cx) * z, y: cy + (m.y - L0.cy) * z, w: m.w * z, h: m.h * z };
  const high = head.y + head.h + 14 * k, bottom = by1 - br - 8 * k, gap = ROW.gap * k; // the rows: from under the senses down to the button
  const want = [{ kind: 'ruler', h: ROW.ruler }, ...strandsOf(take).map((x, i) => ({ kind: x.kind, i, h: ROW[x.kind] })), { kind: 'x', h: ROW.x }, ...(take.xs ?? []).map((_, k) => ({ kind: 'xs', k, h: ROW.x })),
    ...SENSE_ROWS.filter((s) => runsOf(take, s).some((r) => r.value != null)).map((s) => ({ kind: s, h: ROW.sense }))]; // the senses as rows of their own (17.12.): where each take was, who is in it // the further :x strands under the context (16.12.)
  const need = want.reduce((n, r) => n + r.h * k, 0), room = bottom - high - gap * (want.length - 1);
  // few rows: each up to half as high again – more to see and to meet · many: they shrink alike and stay under the senses
  // (a phone upright holds 12 pictures at ROW.least px and more, across 2 pictures + a sound + the context; beyond, thinner)
  const fit = Math.max(0.2, Math.min(ROW.most, room / need));
  const top = bottom - need * fit - gap * (want.length - 1);
  let y = top;
  const rows = want.map((r) => { const row = { ...r, y, h: r.h * k * fit }; y += row.h + gap; return row; });
  return { ...L0, cx, cy, rx, ry, R: ry, scale: (L0.scale || 1) * z, ring: (L0.ring ?? 0) * z, lineOff: (L0.lineOff ?? 0) * z, nowOff: (L0.nowOff ?? 0) * z, media,
    span: lerp((2 * L0.rx) / ((1 + Math.sqrt(5)) / 2), 0.8 * area.w, f),
    button: { x: lerp(L0.button.x, mark, f), y: lerp(L0.button.y, by1, f), r: lerp(L0.button.r, br, f) },
    lines: { t: f, frame, head, label, area, rows, top, bottom: rows.at(-1).y + rows.at(-1).h } };
}

/** The row under a finger at height y (the room between two rows belongs to the nearer one), or null above and below them. */
export function rowAt(L, y) {
  const rows = L?.lines?.rows ?? [], half = (ROW.gap * (L?.k ?? 1)) / 2;
  return rows.find((r) => y >= r.y - half && y < r.y + r.h + half) ?? null;
}

/**
 * The steps a sense lays a take by: [{ from, to, w }] in order, covering 0 … its length – w = how wide a step is (1 = a
 * whole step), whatever its time. by 'context': every word with a time one step, what lies between a REST of a step; a
 * word inside the word before counts with it. null = the sense has nothing to step by here: the take lies by time.
 */
export function stepsOf(take, by) {
  if (ROWS_OF_SENSES.includes(by)) { const runs = runsOf(take, by); return runs.length > 1 && runs.some((r) => r.value != null) ? runs.map((r) => ({ from: r.from, to: r.to, w: 1 })) : null; } // each run one step (17.12.)
  if (by !== 'context') return null;
  const len = lengthOf(take), out = [];
  const words = wordsIn(take).filter((w) => w.from != null).map((w) => ({ from: Math.max(0, w.from), to: Math.min(len, w.to ?? w.from) })).filter((w) => w.to > w.from).sort((a, b) => a.from - b.from);
  if (!words.length || !(len > 0)) return null;
  let at = 0;
  for (const w of words) {
    const from = Math.max(at, w.from);
    if (w.to <= from) continue;
    if (from > at) out.push({ from: at, to: from, w: REST });
    out.push({ from, to: w.to, w: 1 });
    at = w.to;
  }
  if (at < len) out.push({ from: at, to: len, w: REST });
  return out;
}

/**
 * Where a moment lies on the screen while ms stands at the mark (L.button.x), and which moment lies at a point of the screen:
 * { by, x(ms), ms(x) }. Laid by time: straight (layout.js timeline). Laid by steps: inside a step straight, a step as wide
 * as its w × STEP_PX; before the beginning and after the end as in the nearest step.
 */
export function measure(L, take, ms, zoom = 1, by = 'time') {
  const steps = stepsOf(take, by), mark = L.button.x;
  if (!steps) { const tl = timeline(L, take, ms, zoom); return { by: 'time', x: tl.x, ms: (x) => ms + (x - mark) / tl.px }; }
  const unit = STEP_PX * L.k * Math.max(0.25, zoom), laid = [];
  let p = 0;
  for (const s of steps) { laid.push({ ...s, p, pw: s.w * unit }); p += s.w * unit; }
  const first = laid[0], last = laid.at(-1);
  const pos = (t) => { const s = t < first.to ? first : t >= last.from ? last : laid.find((q) => t >= q.from && t < q.to); return s.p + ((t - s.from) / (s.to - s.from)) * s.pw; };
  const at = (pp) => { const s = pp < first.p + first.pw ? first : pp >= last.p ? last : laid.find((q) => pp >= q.p && pp < q.p + q.pw); return s.from + ((pp - s.p) / s.pw) * (s.to - s.from); };
  const here = pos(ms);
  return { by, x: (t) => mark + pos(t) - here, ms: (x) => at(here + (x - mark)) };
}

const box = (b) => `M${f1(b.x + b.r)} ${f1(b.y)}H${f1(b.x + b.w - b.r)}A${f1(b.r)} ${f1(b.r)} 0 0 1 ${f1(b.x + b.w)} ${f1(b.y + b.r)}V${f1(b.y + b.h - b.r)}A${f1(b.r)} ${f1(b.r)} 0 0 1 ${f1(b.x + b.w - b.r)} ${f1(b.y + b.h)}H${f1(b.x + b.r)}A${f1(b.r)} ${f1(b.r)} 0 0 1 ${f1(b.x)} ${f1(b.y + b.h - b.r)}V${f1(b.y + b.r)}A${f1(b.r)} ${f1(b.r)} 0 0 1 ${f1(b.x + b.r)} ${f1(b.y)}Z`;

/**
 * The full screen drawn. st: the state (wideMs, wideZoom, grab, fullBy, strands) · L: linesLayout · take: what the clip
 * holds · data: { pill: the clip's box it grows out of, pic, thumbOf, rests, cutRow }. The frame is the button grown – its
 * ground with the window cut out, so the picture of the moment shows through. While it grows (L.lines.t < 1) the frame
 * lies between the clip's box and the screen and what is in it fades in.
 */
export function linesSvg(st, L, take, data = {}) {
  const G = L.lines, k = L.k, out = [], f = G.t;
  const from = data.pill ?? { x: L.button.x - 30 * k, y: G.frame.y, w: 60 * k, h: 60 * k };
  const F = { x: lerp(from.x, G.frame.x, f), y: lerp(from.y, G.frame.y, f), w: lerp(from.w, G.frame.w, f), h: lerp(from.h, G.frame.h, f), r: lerp(Math.min(from.h, from.w) / 2, G.frame.r, f) };
  out.push(`<path class="lines-frame" data-role="lines" fill-rule="evenodd" d="${box(F)}${outline(L)}"/>`);
  out.push(`<g class="lines-in" style="opacity:${f.toFixed(2)}">`);
  // the senses, where they stand in Similar: the one that lays the lines is open
  const hy = G.head.y + G.head.h / 2, r = 15 * k, mid = G.frame.x + G.frame.w / 2;
  const at = { context: G.frame.x + 12 * k + r, dune: mid - r - 3 * k, who: mid + r + 3 * k, time: G.frame.x + G.frame.w - 12 * k - r };
  const by = senseOf(st, take);
  for (const s of SENSES) {
    const can = s === 'time' || Boolean(stepsOf(take, s)); // what lays the lines here: words with a time, two dunes, two someones (17.12.)
    out.push(`<g class="sense${by === s ? ' open' : ''}${can ? '' : ' off'}" data-role="sense:${s}"><circle cx="${f1(at[s])}" cy="${f1(hy)}" r="${f1(r)}"/><text x="${f1(at[s])}" y="${f1(hy + 4.5 * k)}">${SIGN[s]}</text><circle class="hit-dot" cx="${f1(at[s])}" cy="${f1(hy)}" r="${f1(22 * k)}"/></g>`);
  }
  // the arcs round the small window, as round the large one: a strand is told by where it lies
  const mine = strandsOf(take).map((x, i) => ({ kind: x.kind, i }));
  for (const a of arcsOf(L, 0)) {
    if (!a.kind) continue;
    const of = mine.filter((x) => x.kind === a.kind), cls = `strand ${st.strands?.[a.kind] === false ? 'off' : 'on'}`;
    if (of.length > 1) strandPieces(L, a.kind, of.length).forEach((pts, n) => { const d = pathOf(pts); out.push(`<path class="${cls}${st.grab === of[n].i ? ' grab' : ''}" d="${d}"/><path class="hit" data-role="${n ? `behind:${of[n].i}` : a.id}" d="${d}"/>`); });
    else out.push(`<path class="${cls}${of.length && st.grab === of[0].i ? ' grab' : ''}" d="${a.d}"/><path class="hit" data-role="${a.id}" d="${a.d}"/>`);
  }
  // the rows: a track and a name each, then what lies on them (paint.js timelineSvg, with these rows and this measure)
  const A = G.area, name = { ruler: SIGN.time, v: ':v', a: ':a', x: ':x', dune: SIGN.dune, who: SIGN.who, date: SIGN.time };
  for (const row of G.rows) {
    const role = row.kind === 'ruler' ? 'ruler' : row.kind === 'x' ? 'row:x' : row.kind === 'xs' ? `row:xs${row.k}` : SENSE_ROWS.includes(row.kind) ? `row:${row.kind}` : `row:${row.i}`;
    if (row.kind === 'xs') { out.push(`<rect class="ln-track x xs" data-role="${role}" x="${f1(A.x)}" y="${f1(row.y)}" width="${f1(A.w)}" height="${f1(row.h)}" rx="${f1(Math.min(10 * k, row.h / 2))}"/>`, `<text class="ln-name" x="${f1(G.label.x + G.label.w / 2)}" y="${f1(row.y + row.h / 2 + 4 * k)}">:x.${row.k + 2}</text>`); continue; }
    out.push(`<rect class="ln-track ${row.kind}${st.grab === row.i && row.i != null ? ' grab' : ''}" data-role="${role}" x="${f1(A.x)}" y="${f1(row.y)}" width="${f1(A.w)}" height="${f1(row.h)}" rx="${f1(Math.min(10 * k, row.h / 2))}"/>`,
      `<text class="ln-name${row.kind === 'ruler' || SENSE_ROWS.includes(row.kind) ? ' sign' : ''}" x="${f1(G.label.x + G.label.w / 2)}" y="${f1(row.y + row.h / 2 + 4 * k)}">${name[row.kind]}</text>`);
  }
  const ruler = G.rows[0], zoom = st.wideZoom ?? 1, M = measure(L, take, st.wideMs, zoom, by);
  const sr = G.rows.filter((x) => x.kind === 'v' || x.kind === 'a'), band = (kind) => { const of = sr.filter((x) => x.kind === kind); return of.length ? { y: of[0].y, h: of.at(-1).y + of.at(-1).h - of[0].y } : { y: -99, h: 0 }; };
  const rows = { rows: sr, v: band('v'), a: band('a'), x: G.rows.find((x) => x.kind === 'x') };
  const w = { x: A.x, y: ruler.y, w: A.w, h: G.bottom - ruler.y };
  out.push(`<clipPath id="lnc"><rect x="${f1(A.x)}" y="${f1(ruler.y - 8 * k)}" width="${f1(A.w)}" height="${f1(G.bottom - ruler.y + 16 * k)}" rx="${f1(8 * k)}"/></clipPath><g class="lines-on" clip-path="url(#lnc)">`,
    timelineSvg(take, st.wideMs, L, w, data.pic ?? null, zoom, {}, { rows, tl: M, sides: false, grab: st.grab, rests: restsIn(take, data.rests ?? {}), bounds: take.bounds,
      picOf: (p) => data.thumbOf?.({ id: p.id, ms: p.to - p.from, parts: [{ id: p.id, from: p.from, to: p.to }] }) ?? null }),
    spansSvg(take, G, M, k, data.spanDraft ?? null),
    sensesSvg(take, G, M, k, data),
    '</g>');
  // the button on the mark (user 15.12.: „Takes strands laufen wie in der Line durch … Und Button bleibt“): the line runs
  // through it across the rows' width, the takes of a line lie on it where they lie in time and glide through the button
  // with the moment; in it the take of the moment – ▶ runs it, at the end of all it is free: ● takes the next take
  const b = L.button, free = atEnd(st, take), bx = f1(b.x), by0 = f1(b.y);
  out.push(`<line class="playhead" x1="${bx}" x2="${bx}" y1="${f1(ruler.y - 6 * k)}" y2="${f1(b.y - b.r)}"/>`,
    `<line class="line ln-line" x1="${f1(A.x)}" x2="${f1(A.x + A.w)}" y1="${by0}" y2="${by0}"/>`);
  const tr = 11 * k, spans = take.bounds ? take.bounds.slice(0, -1).map((from, n) => ({ n, from, to: take.bounds[n + 1] })).filter((x) => x.to > x.from) : [];
  out.push(`<defs><clipPath id="lb"><circle cx="${bx}" cy="${by0}" r="${f1(Math.max(0, b.r - 3))}"/></clipPath></defs>`);
  const beside = b.r + tr + 2 * k, last = spans.at(-1)?.n; // a take near the mark waits beside the button, as on the line
  for (const x of spans) {
    if (!free && st.wideMs >= x.from && (st.wideMs < x.to || x.n === last)) continue; // the take of the moment: in the button
    const mid = M.x((x.from + x.to) / 2), cx = x.to <= st.wideMs || free ? Math.min(mid, b.x - beside) : Math.max(mid, b.x + beside), pic = data.takes?.[x.n] ? data.thumbOf?.(data.takes[x.n]) ?? null : null;
    if (cx < A.x + tr || cx > A.x + A.w - tr) continue; // out of sight
    const d = outline({ cx, cy: Number(by0), rx: tr * Math.min(1, L.aspect ?? 1), ry: tr * Math.min(1, 1 / (L.aspect ?? 1)), n: L.n ?? 2 }); // in the window's form (18.12., user: „Die eingestellte Fensterform soll überall so sein … in Vollbild auf line“), as on the line
    out.push(`<g class="ln-take"><clipPath id="lt${x.n}"><path d="${d}"/></clipPath><path class="thumb" d="${d}"/>${pic ? `<image href="${esc(pic)}" x="${f1(cx - tr)}" y="${f1(b.y - tr)}" width="${f1(2 * tr)}" height="${f1(2 * tr)}" preserveAspectRatio="xMidYMid slice" clip-path="url(#lt${x.n})"/>` : ''}<path class="thumb-edge" d="${d}"/></g>`);
  }
  const inIt = free ? null : data.picAt ?? data.pic ?? null; // the picture of the take the moment lies in
  out.push(`<g data-role="button" class="button-g idle ln-button${free ? ' free' : ''}${data.filming ? ' filming' : ''}"><circle class="button" cx="${bx}" cy="${by0}" r="${f1(b.r)}"/>`,
    inIt ? `<image href="${esc(inIt)}" x="${f1(b.x - b.r)}" y="${f1(b.y - b.r)}" width="${f1(2 * b.r)}" height="${f1(2 * b.r)}" preserveAspectRatio="xMidYMid slice" clip-path="url(#lb)" class="button-pic"/>` : '',
    free ? `<circle class="sym rec" cx="${bx}" cy="${by0}" r="${f1(b.r * 0.36)}"/>` : data.playing
      ? `<rect class="sym" x="${f1(b.x - b.r * 0.3)}" y="${f1(b.y - b.r * 0.32)}" width="${f1(b.r * 0.2)}" height="${f1(b.r * 0.64)}" rx="2"/><rect class="sym" x="${f1(b.x + b.r * 0.1)}" y="${f1(b.y - b.r * 0.32)}" width="${f1(b.r * 0.2)}" height="${f1(b.r * 0.64)}" rx="2"/>`
      : `<path class="sym" d="M${f1(b.x - b.r * 0.22)} ${f1(b.y - b.r * 0.34)}L${f1(b.x + b.r * 0.36)} ${by0}L${f1(b.x - b.r * 0.22)} ${f1(b.y + b.r * 0.34)}Z"/>`,
    `<circle class="hit-dot" cx="${bx}" cy="${by0}" r="${f1(b.r + 6 * k)}"/></g>`);
  const gr = (data.cutRow ?? 0) > 0 && st.grab != null ? sr.find((x) => x.i === st.grab) : null;
  if (gr) { // the grabbed strand spread past the widest: the mark bends in its row – this strand alone parts
    const bow = Math.min(1, data.cutRow) * Math.min(gr.h / 2, 14 * k), x = L.button.x;
    out.push(`<path class="cut-bow row" d="M${f1(x - bow)} ${f1(gr.y)}A${f1(bow)} ${f1(gr.h / 2)} 0 0 1 ${f1(x - bow)} ${f1(gr.y + gr.h)}M${f1(x + bow)} ${f1(gr.y + gr.h)}A${f1(bow)} ${f1(gr.h / 2)} 0 0 1 ${f1(x + bow)} ${f1(gr.y)}"/>`);
  } else if ((data.cut ?? 0) > 0) { // nothing grabbed: every row parts there
    const bow = Math.min(1, data.cut) * 14 * k, x = L.button.x, y0 = sr[0]?.y ?? ruler.y, y1 = G.bottom;
    out.push(`<path class="cut-bow" d="M${f1(x - bow)} ${f1(y0)}A${f1(bow)} ${f1((y1 - y0) / 2)} 0 0 1 ${f1(x - bow)} ${f1(y1)}M${f1(x + bow)} ${f1(y1)}A${f1(bow)} ${f1((y1 - y0) / 2)} 0 0 1 ${f1(x + bow)} ${f1(y0)}"/>`);
  }
  out.push('</g>');
  return out.join('');
}

/** The sense that lays the lines now: the one chosen, if it has steps in this take – else time. */
export const senseOf = (st, take) => (['context', ...ROWS_OF_SENSES].includes(st.fullBy) && stepsOf(take, st.fullBy) ? st.fullBy : 'time');
