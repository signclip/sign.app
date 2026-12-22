// paint.js — draws the take from the state (take-state.js) and the positions (layout.js): window, arcs, line, button,
// the chips inside the window and the series row under it.
//
// Purpose:   the only wavelet that writes the take into the DOM. SVG for arcs, line and button (every touchable shape has
//            data-role, with a wide invisible twin to hit), HTML for the picture and the chips. Colour is never alone:
//            off = thin and grey, chosen = thick, waiting = dashed. Strands differ only by their point around the window.
// Depends:   browser; layout.js, chips.js
// Test:      the positions are tested in tests/ui.test.mjs; this needs a browser (screenshots in md [Overview]/design-screen.svg).
// Limits:    one SVG of ≈ 40 shapes per paint (< 1 ms); the SVG is only replaced when its text changed, so running
//            CSS animations (pulse, dots) keep their phase.

import { workPath } from './bloom-work.js';
import { landsPieces, isPoint, timerPill, arcsOf, lineSlots, wideButton, nowChipDune, timeline, polar, strandPoints, pieceOfPoints, flowPoints, stackRows, STACK, clipRows, strandPieces } from './layout.js';
import { PIECES } from './level.js';
import { SECTORS, STEPS, READY, SIGN, wideOpen } from './similar-range.js';
import { edge, curve, outline, pathOf } from './form.js';
import { partsOf } from './line.js';
import { strandsOf, endOf, wordsIn, restsIn, softOf } from './strands.js';
import { chipWidth } from './chips.js';
import { worn } from './colours.js';

const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const f1 = (n) => Number(n).toFixed(1);

/**
 * The button's symbol: always one of three. 26.11. (user): ● only where a new take can begin (ready, nothing waiting to
 * be kept) · a take that runs: ❚❚ · a take that was paused: ▶ (it goes on), so ▶ and ❚❚ stay until it is kept (←) ·
 * an earlier take of the line in the button, or a line chosen (26.11.): ▶ (it stands) or ❚❚ (it plays) – never the dot.
 */
function symbol(st, x, y, r, live, playing = false) {
  const start = `<path class="sym" d="M${f1(x - r * 0.28)} ${f1(y - r * 0.38)}L${f1(x + r * 0.42)} ${f1(y)}L${f1(x - r * 0.28)} ${f1(y + r * 0.38)}Z"/>`;
  const pause = `<rect class="sym" x="${f1(x - r * 0.3)}" y="${f1(y - r * 0.32)}" width="${f1(r * 0.2)}" height="${f1(r * 0.64)}" rx="2"/><rect class="sym" x="${f1(x + r * 0.1)}" y="${f1(y - r * 0.32)}" width="${f1(r * 0.2)}" height="${f1(r * 0.64)}" rx="2"/>`;
  if (!live || (st.chosenLine != null && st.rec === 'idle')) return playing ? pause : start; // a line chosen (26.11.): ▶ plays it
  if (st.rec === 'recording') return pause;
  if (st.rec === 'paused') return start;
  return `<circle class="sym rec" cx="${f1(x)}" cy="${f1(y)}" r="${f1(r * 0.36)}"/>`;
}

/**
 * The timeline of a take inside the spread button (17.11.): the moment ms stands at the mark in the middle, the take runs
 * through it. Its rows are its strands, as they lie around the window (15.12., layout.js clipRows): every picture strand
 * (the one in front on top; each part its own still, side by side), every sound strand (a bar per part), the context (a
 * word with its own time where it was said; a word without one along the whole take). A part lies where it lies in the
 * take: a strand moved, cut or with a gap shows so. Marks every half second, a longer one every second; where two joined
 * takes meet, a line through all rows. A strand the take does not have is a thin grey line: seen at the mark, which rows
 * a cut divides. opt: { grab: the strand that is grabbed (green edge), picOf(part) → the still of a part, rests: [ms] the rests of its sound,
 * rows: its rows given (the full screen, lines-full.js) · tl: { x(ms) } where a moment lies (laid by another sense than
 * time) · sides: false = nothing in the ends · bounds: [ms] where the takes of a line meet (line-clip.js) }
 */
export function timelineSvg(take, ms, L, w, pic, zoom = 1, side = {}, opt = {}) {
  if (!take) return '';
  const tl = opt.tl ?? timeline(L, take, ms, zoom), len = take.ms ?? 0, out = [];
  const x0 = tl.x(0), x1 = tl.x(len), has = (k) => !take.kinds || take.kinds.includes(k);
  // the round ends (28.11., user: "warum so leer"): the take before in the left one, the take after in the right one –
  // pulled on past them, the clip goes over to that take (gestures-take.js scrub). No neighbour: the take's own still, fainter.
  for (const [a, b, p, own] of opt.sides === false ? [] : [[w.x, x0, side.before, !side.before], [x1, w.x + w.w, side.after, !side.after]]) {
    const pp = p ?? pic;
    if (b - a < 1 || !pp) continue;
    out.push(`<image class="tl-side${own ? ' own' : ''}" href="${esc(pp)}" x="${f1(a)}" y="${f1(w.y)}" width="${f1(b - a)}" height="${f1(w.h)}" preserveAspectRatio="xMidYMid slice"/>`);
  }
  const strands = strandsOf(take), rows = opt.rows ?? clipRows(strands, w.y, w.h), free = Boolean(take.strands);
  out.push(`<rect class="tl-band" x="${f1(x0)}" y="${f1(w.y)}" width="${f1(Math.max(1, x1 - x0))}" height="${f1(w.h)}"/>`);
  const off = (k, r) => `<rect class="tl-row ${k} off" x="${f1(x0)}" y="${f1(r.y + r.h / 2 - 0.75)}" width="${f1(Math.max(1, x1 - x0))}" height="1.5"/>`;
  let tiles = 0;
  for (const r of rows.rows) {
    const grab = opt.grab === r.i ? ' grab' : '';
    strands[r.i].parts.forEach((p, j) => {
      const gap = free ? 0.75 : 0, a = tl.x(p.at) + gap, b = tl.x(endOf(p)) - gap; // free strands: a hair between two parts, so a cut shows
      if (b < w.x - 2 || a > w.x + w.w + 2 || b - a < 0.5) return; // outside the pill
      const pp = r.kind === 'v' ? opt.picOf?.(p) ?? pic : null;
      if (pp) { // its still side by side, only as far as the part reaches
        const id = `cp${r.i}_${j}`, from = Math.max(a, w.x - r.h), to = Math.min(b, w.x + w.w);
        out.push(`<clipPath id="${id}"><rect x="${f1(a)}" y="${f1(r.y)}" width="${f1(b - a)}" height="${f1(r.h)}"/></clipPath><g clip-path="url(#${id})">`);
        const turned = p.turn ? (x) => ` transform="rotate(${p.turn * 90} ${f1(x + r.h / 2)} ${f1(r.y + r.h / 2)})"` : () => ''; // a turned part: its small pictures turned (16.12.)
        for (let x = a + Math.floor((from - a) / r.h) * r.h; x < to && tiles < 48; x += r.h, tiles++) out.push(`<image class="tl-pic" href="${esc(pp)}" x="${f1(x)}" y="${f1(r.y)}" width="${f1(r.h)}" height="${f1(r.h)}" preserveAspectRatio="xMidYMid slice"${turned(x)}/>`);
        out.push('</g>');
        if (grab) out.push(`<rect class="tl-part grab" x="${f1(a)}" y="${f1(r.y + 1)}" width="${f1(b - a)}" height="${f1(Math.max(0, r.h - 2))}" rx="2"/>`);
      } else out.push(`<rect class="tl-row ${r.kind}${grab}" x="${f1(a)}" y="${f1(r.y + 1.5)}" width="${f1(Math.max(1, b - a))}" height="${f1(Math.max(0, r.h - 3))}"${free ? ' rx="2"' : ''}/>`);
      // what the part carries (16.12.): quieter = lower · faster ›› or slower ‹‹ · its size and spot in the window as a small frame
      if (p.gain > 1) out.push(`<rect class="tl-louder" x="${f1(a)}" y="${f1(r.y + 1.5)}" width="${f1(Math.max(1, b - a))}" height="${f1(Math.min(r.h - 3, (p.gain - 1) * (r.h - 3)))}"/>`); // louder than taken: a darker band from the top
      if (p.gain != null && p.gain < 1) out.push(`<rect class="tl-loud" x="${f1(a - 0.5)}" y="${f1(r.y)}" width="${f1(b - a + 1)}" height="${f1((1 - p.gain) * Math.max(0, r.h - 5))}"/>`);
      if (p.rate && p.rate !== 1 && b - a > 20) {
        const x = Math.max(a, w.x) + 7, y = r.y + 9, d = p.rate > 1 ? 1 : -1, n = p.rate >= 2 || p.rate <= 0.5 ? 2 : 1;
        out.push(`<path class="tl-rate" d="${Array.from({ length: n }, (_, c) => `M${f1(x + c * 5 - d * 1.75)} ${f1(y - 3.5)}L${f1(x + c * 5 + d * 1.75)} ${f1(y)}L${f1(x + c * 5 - d * 1.75)} ${f1(y + 3.5)}`).join('')}"/>`);
      }
      if (p.fit && b - a > 20) {
        const fx = Math.min(b, w.x + w.w) - 16, fy = r.y + 4, s = Math.max(0.3, Math.min(1, p.fit.s)), iw = 12 * s, ih = 9 * s;
        out.push(`<rect class="tl-fit" x="${f1(fx)}" y="${f1(fy)}" width="12" height="9" rx="1.5"/><rect class="tl-fit in" x="${f1(fx + 6 - iw / 2 + Math.max(-1, Math.min(1, p.fit.x)) * (6 - iw / 2))}" y="${f1(fy + 4.5 - ih / 2 + Math.max(-1, Math.min(1, p.fit.y)) * (4.5 - ih / 2))}" width="${f1(iw)}" height="${f1(ih)}" rx="1"/>`);
      }
      // its soft edges (15.12.): the part rises from the ground where it comes in and sinks to it where it goes out
      const [si, so] = softOf(p), wi = si > 0 ? tl.x(p.at + si) - tl.x(p.at) : 0, wo = so > 0 ? tl.x(endOf(p)) - tl.x(endOf(p) - so) : 0, y0 = f1(r.y), y1 = f1(r.y + r.h);
      if (wi > 0.5) out.push(`<path class="tl-soft" d="M${f1(a - 0.5)} ${y0}H${f1(a + wi)}L${f1(a - 0.5)} ${y1}Z"/><line class="tl-soft-edge" x1="${f1(a)}" y1="${y1}" x2="${f1(a + wi)}" y2="${y0}"/>`);
      if (wo > 0.5) out.push(`<path class="tl-soft" d="M${f1(b + 0.5)} ${y0}H${f1(b - wo)}L${f1(b + 0.5)} ${y1}Z"/><line class="tl-soft-edge" x1="${f1(b)}" y1="${y1}" x2="${f1(b - wo)}" y2="${y0}"/>`);
    });
  }
  for (const k of ['v', 'a']) if (!rows.rows.some((r) => r.kind === k)) out.push(off(k, rows[k]));
  for (const r of opt.rests ?? []) { const x = tl.x(r); if (x > w.x && x < w.x + w.w) out.push(`<line class="tl-rest" x1="${f1(x)}" x2="${f1(x)}" y1="${f1(rows.a.y + 1.5)}" y2="${f1(rows.a.y + rows.a.h - 1.5)}"/>`); } // a rest in the sound: the mark catches there (15.12.)
  const words = has('x') ? wordsIn(take) : [], row = rows.x;
  const whole = words.filter((x) => x.from == null), timed = words.filter((x) => x.from != null);
  out.push(`<rect class="tl-row x${has('x') && whole.length ? '' : ' off'}" x="${f1(x0)}" y="${f1(row.y + (whole.length ? 1.5 : row.h / 2 - 0.75))}" width="${f1(Math.max(1, x1 - x0))}" height="${f1(whole.length ? Math.max(0, row.h - 3) : 1.5)}"/>`);
  if (whole.length) out.push(`<text class="tl-word" x="${f1(Math.max(x0, w.x + w.h * 0.3) + 4)}" y="${f1(row.y + row.h * 0.68)}">${esc(whole.map((x) => x.text).join(' ').slice(0, 28))}</text>`);
  for (const t of timed) { const a = tl.x(t.from), b = tl.x(t.to ?? t.from); if (b < w.x - 2 || a > w.x + w.w + 2) continue; out.push(`<rect class="tl-said" x="${f1(a)}" y="${f1(row.y + 1.5)}" width="${f1(Math.max(3, b - a))}" height="${f1(Math.max(0, row.h - 3))}" rx="3"/><text class="tl-word said" x="${f1(Math.max(a, w.x) + 3)}" y="${f1(row.y + row.h * 0.68)}">${esc(t.text.slice(0, Math.max(3, Math.min(28, Math.floor((b - Math.max(a, w.x)) / 6)))))}</text>`); }
  for (let t = 0; t <= len; t += 500) { const x = tl.x(t); if (x > w.x - 2 && x < w.x + w.w + 2) out.push(`<line class="tick${t % 1000 ? '' : ' full'}" x1="${f1(x)}" x2="${f1(x)}" y1="${f1(w.y)}" y2="${f1(w.y + (t % 1000 ? 5 : 9) * L.k)}"/>`); }
  let at = 0;
  if (!free) for (const p of partsOf(take).slice(0, -1)) { at += p.to - p.from; out.push(`<line class="tl-join" x1="${f1(tl.x(at))}" x2="${f1(tl.x(at))}" y1="${f1(w.y)}" y2="${f1(w.y + w.h)}"/>`); }
  for (const b of (opt.bounds ?? []).slice(1, -1)) { const x = tl.x(b); if (x > w.x && x < w.x + w.w) out.push(`<line class="tl-join take" x1="${f1(x)}" x2="${f1(x)}" y1="${f1(w.y)}" y2="${f1(w.y + w.h)}"/>`); } // a line as one clip: where two of its takes meet (15.12.)
  return out.join('');
}

/** How far each half moves away from the mark while the mark bends (share of the pill's half height). */
export const BOW = 0.7;

/**
 * A piece of the spread button from x0 to x1: left end bulging bl px, right end br px (0 = straight, r = a half circle).
 * The mark bending into the cut (21.11.) is the right end of the left piece and the left end of the right one.
 */
export function pieceOf(x0, x1, y, h, bl, br) {
  const r = h / 2, w = Math.max(bl + br, x1 - x0);
  return `M${f1(x0 + bl)} ${f1(y)}H${f1(x0 + w - br)}A${f1(br)} ${f1(r)} 0 0 1 ${f1(x0 + w - br)} ${f1(y + h)}H${f1(x0 + bl)}A${f1(bl)} ${f1(r)} 0 0 1 ${f1(x0 + bl)} ${f1(y)}Z`;
}

/**
 * The cut (20.11.): the pill parts at the mark into two, they move apart and round into two bubbles, which then lie on
 * the line as two takes. split: { t0, left, right (px of each part), y, h, at (the mark) } · 380 ms.
 */
export function splitSvg(split, L) {
  const f = Math.max(0, Math.min(1, (performance.now() - split.t0) / 380)), e = 1 - (1 - f) ** 3, r = split.h / 2;
  const pill = (x, w) => `<rect class="button wide split" x="${f1(x)}" y="${f1(split.y)}" width="${f1(w)}" height="${f1(split.h)}" rx="${f1(r)}" style="opacity:${(1 - f * 0.6).toFixed(2)}"/>`;
  const gap = (split.gap0 ?? 0) + e * 26 * L.k, lw = split.left + (split.h - split.left) * e, rw = split.right + (split.h - split.right) * e;
  return pill(split.at - gap / 2 - lw, lw) + pill(split.at + gap / 2, rw);
}

/**
 * The series (21.11., user): the button as wide as its time was set, no numbers – a tick per second to judge by.
 * Before a new take the pill narrows from the left onto the button: when it is round again the take starts. In a take
 * that went still it grows to the right up to its end (dashed; the end itself round like the button): there the take
 * ends. It opens and closes moving (calm.js). c: { kind: 'start' | 'stop', ms (the time set), w (0…1 of the time's
 * width: what is left / how long still), g (0…1: how far the end is out) } → the paths that move.
 */
export function calmShapes(c, L) {
  const b = L.button, r = b.r, y = b.y - r, h = 2 * r;
  if (c.kind === 'start') { const full = timerPill(L, { restartMs: c.ms }).left; return { full, move: pieceOf(b.x - r - full * c.w, b.x + r, y, h, r, r) }; }
  const full = timerPill(L, { stillEndMs: c.ms }).right, end = b.x + r + full * c.g;
  return { full, goal: pieceOf(b.x - r, end, y, h, r, r), end: `M${f1(end - r)} ${f1(y)}A${f1(r)} ${f1(r)} 0 0 1 ${f1(end - r)} ${f1(y + h)}`, move: pieceOf(b.x - r, b.x + r + full * Math.min(c.w, c.g), y, h, r, r) };
}
function calmSvg(c, L) {
  const b = L.button, r = b.r, k = c.ms / 1000, p = calmShapes(c, L), ticks = [];
  for (let i = 1; i < k; i++) { const x = c.kind === 'start' ? b.x - r - (p.full * i) / k : b.x + r + (p.full * i) / k; ticks.push(`<line x1="${f1(x)}" x2="${f1(x)}" y1="${f1(b.y - r * 0.4)}" y2="${f1(b.y + r * 0.4)}"/>`); }
  const clip = c.kind === 'start' ? 'calm-move' : 'calm-goal-move', d = c.kind === 'start' ? p.move : p.goal; // the ticks only where the pill (the end) is
  const tickG = `<clipPath id="calm-clip"><path class="${clip}" d="${d}"/></clipPath><g class="timer-tick${c.kind === 'start' ? ' start' : ''}" clip-path="url(#calm-clip)">${ticks.join('')}</g>`;
  if (c.kind === 'start') return `<path class="calm-base calm-move" d="${p.move}"/><path class="calm start calm-move" d="${p.move}"/>${tickG}`;
  return `<path class="calm-goal calm-goal-move" d="${p.goal}"/><path class="calm stop calm-move" d="${p.move}"/>${tickG}<path class="calm-end calm-end-move" d="${p.end}"/>`;
}

/**
 * The empty button spread for its times (calm.js): a pill like the clip; left = a new take by itself (to the first
 * catch: at once, beyond: the countdown), right beyond its catch = the stillness until the end; a tick per second, the
 * catches as short bars (shown faintly where the pill has not reached yet); no numbers, no symbols (21.11., user).
 */
function timerSvg(t, L) {
  const p = timerPill(L, t, t.f), b = L.button, r = p.h / 2, k = L.k, f = Math.max(0, t.f);
  const d = `M${f1(p.x + r)} ${f1(p.y)}H${f1(p.x + p.w - r)}A${f1(r)} ${f1(r)} 0 0 1 ${f1(p.x + p.w - r)} ${f1(p.y + p.h)}H${f1(p.x + r)}A${f1(r)} ${f1(r)} 0 0 1 ${f1(p.x + r)} ${f1(p.y)}Z`;
  const out = [`<path class="button wide${t.restartMs != null ? ' auto' : ''}" d="${d}"/>`];
  const bar = (x, cls, a = 0.3) => out.push(`<line class="${cls}" x1="${f1(x)}" x2="${f1(x)}" y1="${f1(p.y + p.h * a)}" y2="${f1(p.y + p.h * (1 - a))}"/>`);
  for (let i = 1; i * 1000 <= (t.restartMs ?? 0); i++) bar(b.x - b.r - (p.at + i * p.S) * f, 'timer-tick');
  for (let i = 1; i * 1000 <= t.stillEndMs; i++) bar(b.x + b.r + (p.at + i * p.S) * f, 'timer-tick');
  for (const side of [-1, 1]) { const x = b.x + side * (b.r + p.at * f), inside = (side < 0 ? p.left : p.right) >= p.at * f - 0.5; bar(x, `timer-catch${inside ? '' : ' ahead'}`, 0.18); }
  out.push(`<path class="button wide-edge${t.restartMs != null ? ' auto' : ''}" d="${d}"/><path class="hit" data-role="button" d="${d}"/>`);
  return out.join('');
}

/**
 * The halo round the take while Similar is open (21.11., user): how far it looks in each sense – a band beside each
 * arc, the wider the farther (v x a outside their arcs; wer, Zeit, Ort above the line). Pale where it waits for models.
 * 26.11. (user asked what the pale blue arcs and the doubled arcs are for): a band is drawn only for a sense that
 * was set – as Similar looks unless told otherwise (similar-range.js wideOpen) nothing lies beside the take's own arcs.
 */
function haloSvg(range, L) {
  const usual = wideOpen(), r = { ...usual, ...range }, s = L.scale || 1, out = [];
  for (const [k, [a, b]] of Object.entries(SECTORS)) {
    if (r[k] === usual[k]) continue;
    const top = ['w', 't', 'o'].includes(k), off = top ? L.lineOff + 19 * L.k * s : 15 * L.k * s;
    const w = (2 + (r[k] / (STEPS[k] - 1)) * 9) * L.k;
    out.push(`<path class="halo${READY[k] ? '' : ' later'}" d="${pathOf(curve(L, a + 4, b - 4, off + w / 2))}" stroke-width="${f1(w)}"/>`);
  }
  return out.join('');
}

/**
 * The rings with sectors over the take, where the range is set (21.11., user): a sector per sense where its arc is,
 * a ring per step from exact (inside) to wide (outside); filled up to the step chosen. Tap a ring = that step.
 */
export function rangeSvg(range, L) {
  const r = { ...wideOpen(), ...range }, R = Math.min(L.rx, L.ry) * 0.94 - 24 * L.k, r0 = R * 0.2, out = [];
  const at = (rad, deg) => polar(L.cx, L.cy, rad, deg).map(f1).join(' ');
  const ring = (r1, r2, a, b) => `M${at(r2, a)}A${f1(r2)} ${f1(r2)} 0 0 1 ${at(r2, b)}L${at(r1, b)}A${f1(r1)} ${f1(r1)} 0 0 0 ${at(r1, a)}Z`;
  out.push(`<circle class="range-back" cx="${f1(L.cx)}" cy="${f1(L.cy)}" r="${f1(R + 28 * L.k)}"/>`);
  for (const [k, [a, b]] of Object.entries(SECTORS)) {
    const n = STEPS[k];
    for (let i = 0; i < n; i++) {
      const r1 = r0 + ((R - r0) * i) / n, r2 = r0 + ((R - r0) * (i + 1)) / n;
      out.push(`<path class="range-ring${i <= r[k] ? ' on' : ''}${READY[k] ? '' : ' later'}" data-role="range:${k}:${i}" d="${ring(r1 + 1, r2 - 1, a + 2, b - 2)}"/>`);
    }
    const [x, y] = polar(L.cx, L.cy, R + 16 * L.k, (a + b) / 2); // its sign just outside, where its arc of the take is
    out.push(`<text class="range-sign" x="${f1(x)}" y="${f1(y)}">${SIGN[k]}</text>`);
  }
  out.push(`<circle class="range-take" cx="${f1(L.cx)}" cy="${f1(L.cy)}" r="${f1(r0 * 0.34)}"/>`);
  return out.join('');
}

/**
 * Where a take lands, at the take like its strands (18.12., layout.js landsPieces): left of the button its sharing points,
 * mint with a folder's form (a thing upright), right of it its swarm, blue and round (someone one, a group three, a moment
 * with a dashed ring); its name only while a finger holds it, outside the window. A piece tapped = into the choice for
 * similar (gestures-take.js lands:…).
 */
export function landsSvg(pieces, k = 1, { held = null, form = null, on = true } = {}) { // on = false: the pieces alone (takeSvg draws the held name last, over the takes)
  const f = (n) => Number(n).toFixed(1);
  const bead = (p) => { const [x, y] = p.bead, c = (cx, cy, r, cls = '') => `<circle class="land-bead${cls}" cx="${f(cx)}" cy="${f(cy)}" r="${f(r * k)}"/>`;
    if (p.kind === 'who') return c(x, y, 3.6); // someone
    if (p.kind === 'swarm' || p.kind === 'group') return c(x - 3.6 * k, y + 1.6 * k, 2.4) + c(x + 3.6 * k, y + 1.6 * k, 2.4) + c(x, y - 2.4 * k, 2.4); // a group: three together
    if (p.kind === 'moment') return c(x, y, 2.6) + c(x, y, 5.2, ' wave'); // a moment: one with a dashed ring round
    if (p.kind === 'device') return `<rect class="land-bead" x="${f(x - 2.8 * k)}" y="${f(y - 4.4 * k)}" width="${f(5.6 * k)}" height="${f(8.8 * k)}" rx="${f(1.4 * k)}"/>`; // a thing: upright
    return `<rect class="land-bead" x="${f(x - 4.2 * k)}" y="${f(y - 3.2 * k)}" width="${f(8.4 * k)}" height="${f(6.4 * k)}" rx="${f(1.3 * k)}"/>`; }; // a folder, an area: rx = a fifth of its height
  const held1 = on && held && form ? pieces.find((p) => p.key === held) : null;
  return pieces.map((p) => `<g class="lands ${isPoint(p.kind) ? 'point' : 'swarm-k'} ${p.kind ?? 'sharing'}"><path class="land-arc" d="${p.d}"/>${bead(p)}<path class="hit" data-role="lands:${p.kind ?? 'sharing'}:${esc(p.key)}" d="${p.d}"/></g>`).join('') + (held1 ? landNameSvg(held1, k, form) : '');
}
/**
 * A piece's name while a finger holds it (18.12., user: „iwie komisch wenn Text in Fenster“): a label outside the window
 * over the piece, in its kind's colour and form as on who's rail – for a moment; nothing is written over the picture.
 * p: a piece of layout.js landsPieces · form: the window (or the single view) it lies on → SVG
 */
export function landNameSvg(p, k, form) {
  const f = (n) => Number(n).toFixed(1), [x, y] = edge(form, p.mid, 30 * k), w = (String(p.label).length * 6.6 + 18) * k, h = 22 * k, point = isPoint(p.kind);
  return `<g class="land-held ${point ? 'point' : 'swarm-k'}"><rect x="${f(x - w / 2)}" y="${f(y - h / 2)}" width="${f(w)}" height="${f(h)}" rx="${f(point ? h / 5 : h / 2)}"/><text x="${f(x)}" y="${f(y + 4 * k)}">${esc(p.label)}</text></g>`;
}

/** The SVG text of the take. data: { thumbs: { id: url }, thumbOf(take) → url (app.js: cut and joined takes too), buttonPic, cut (0…1 past the widest), cutRow (the same with a strand grabbed, 15.12.), split, calm, timers, auto (calm.js: it starts anew by itself), autoWaits (it waits for a touch or motion: the ring dashed, 28.11.), meter (calm.js: a ring inside the button shows motion now) } */
export function takeSvg(st, L, data = {}) {
  const out = [], dots = []; // dots: the yellow bubbles on the line – drawn last, over the line's own wide hit (13.12., user: „Die gelben bubbles … lassen sich nicht öffnen“: a tap on ≡ chose the line)
  const line = st.lines.at(-1), older = st.lines.length - 1;
  // the take in the button chosen (nothing else is): a tinted ring of 18 px around the window (22.11., user)
  if (L.scale && !L.full && st.rec === 'idle' && st.at < (line?.takes.length ?? 0) && st.chosenLine == null && !st.sel) out.push(`<path class="chosen-rim" fill-rule="evenodd" d="${outline(L, 18 * L.k)} ${outline(L, 0)}"/>`);
  if (L.scale && !L.full) out.push(`<path class="focus-edge" d="${outline(L)}"/>`);
  if (L.scale && !L.full && data.windowPath) out.push(workPath(outline(L, 6), data.work?.(`load:${data.windowPath}`) ?? null)); // the take in the window comes from far: a line just outside its outline fills as it comes (17.12.)
  if (st.similar !== 'closed' && L.similarBox && data.work) { // the index follows what came: Similar's top edge fills, read sharing point after sharing point
    const bx = L.similarBox, single = st.similar === 'single' && L.single && data.singlePath ? data.work(`load:${data.singlePath}`) : null;
    const y = f1(bx.y - 4);
    out.push(workPath(`M${f1(bx.x + bx.w / 2)} ${y}H${f1(bx.x + bx.w)}M${f1(bx.x)} ${y}H${f1(bx.x + bx.w / 2)}`, data.work('index')));
    if (single) out.push(workPath(outline(L.single, 4), single)); // the single view: the result coming from far
  }
  if (st.similar !== 'closed' && st.similar !== 'full' && !L.full && data.range) out.push(haloSvg(data.range, L)); // how far Similar looks, in each sense (21.11.)
  if (data.series && st.similar !== 'full' && !L.full) { // the series' bubble at the end of the line (21.11.): spread or tap = their lagoon
    const [x, y] = edge(L, 25, L.lineOff), rr = 15 * L.k; // on the line, right of the button (where no take lies yet)
    dots.push(`<g class="kind-dot" data-role="kinds:series"><circle cx="${f1(x)}" cy="${f1(y)}" r="${f1(rr)}"/><text x="${f1(x)}" y="${f1(y - 3 * L.k)}">—</text><text class="n" x="${f1(x)}" y="${f1(y + 7 * L.k)}">${data.series}</text></g>`);
  }
  if (data.linesN > 1 && st.similar !== 'full' && !L.full) { // my lines' bubble beside it (10.12., user: „die gelben Bubbles für die lines“): tap or spread = all my lines as a lagoon, by date, to search
    const [x, y] = edge(L, 38, L.lineOff), rr = 15 * L.k;
    dots.push(`<g class="kind-dot lines" data-role="kinds:line"><circle cx="${f1(x)}" cy="${f1(y)}" r="${f1(rr)}"/><text x="${f1(x)}" y="${f1(y - 3 * L.k)}">≡</text><text class="n" x="${f1(x)}" y="${f1(y + 7 * L.k)}">${data.linesN}</text></g>`);
  } // only the inside is seen (20.11., user): the picture itself is clipped to the window (app.js)
  // chosen = a slightly tinted ground, one colour for all (22.11., user): a band behind the line, as wide as its takes
  const bands = [], band = (d, w) => bands.push(`<path class="chosen-band" d="${d}" stroke-width="${f1(w)}"/>`); // behind the arcs, never over them (02.12., user)
  const sc = L.scale || 1, at0 = out.length;
  // the line chosen, no take in the button (13.12., user: „Wenn bei ausgewählter Line kein Take ausgewählt sollen ja Strands
  // auf alle angewendet und aus allen entfernt werden können, d.h. Button andere Farbe … welche Strands … bei allen
  // hinzufügen und bei allen entfernen“): the button turns pastel yellow (what belongs together) and each arc carries in
  // yellow how many of the line's takes hold that strand – along its whole length = all (↓ takes it out of all),
  // a part = some (← adds it where it is missing), nothing = none
  const toAll = st.chosenLine === older && st.rec === 'idle' && st.at >= (line?.takes.length ?? 0) && (line?.takes.length ?? 0) > 0 && !L.full;
  const held = (kind) => (line?.takes ?? []).filter((t) => (t.kinds ?? []).includes(kind)).length / Math.max(1, line?.takes.length ?? 0);
  // the take in the button (15.12., strands.js): the strand that is grabbed shows green on its arc; several strands of a
  // kind – a second picture, a second sound – divide the kind's arc, a piece each, the one in front nearest the line
  const inButton = st.rec === 'idle' && st.wideLine && data.clip ? data.clip : st.rec === 'idle' && st.at < (line?.takes.length ?? 0) && st.chosenLine == null ? line.takes[st.at] : null; // the whole line in the clip (15.12.): its rows as one take's
  const mine = inButton ? strandsOf(inButton).map((x, i) => ({ kind: x.kind, i })) : [];
  for (const a of arcsOf(L, older)) {
    if (a.kind) {
      const on = st.strands[a.kind], of = mine.filter((x) => x.kind === a.kind), cls = `strand ${on ? 'on' : 'off'}${st.rec === 'recording' && on ? ' live' : ''}`;
      if (of.length > 1) strandPieces(L, a.kind, of.length).forEach((pts, n) => { const d = pathOf(pts); out.push(`<path class="${cls}${st.grab === of[n].i ? ' grab' : ''}" d="${d}"/><path class="hit" data-role="${n ? `behind:${of[n].i}` : a.id}" d="${d}"/>`); });
      else out.push(`<path class="${cls}${of.length && st.grab === of[0].i ? ' grab' : ''}" d="${a.d}"/><path class="hit" data-role="${a.id}" d="${a.d}"/>`);
      if (toAll && held(a.kind) > 0) out.push(`<path class="strand-all${held(a.kind) >= 1 ? ' every' : ''}" d="${pathOf(pieceOfPoints(strandPoints(L, a.kind), 0, held(a.kind)))}"/>`);
    } else if (a.id === 'line') {
      if (st.chosenLine === older) band(a.d, (2 * 15 * L.k + 18) * sc); // shrinks with the window (02.12.)
      out.push(`<path class="line" d="${a.d}"/><path class="hit" data-role="line" d="${a.d}"/>`);
    } else {
      const i = Number(a.id.split(':')[1]), n = older - 1 - i;
      if (st.chosenLine === n) band(a.d, (10 * L.k + 12) * sc);
      out.push(`<path class="old" d="${a.d}"/><path class="hit thin" data-role="old:${n}" d="${a.d}"/>`);
    }
  }
  out.splice(at0, 0, ...bands);
  const lands = data.lands && !L.full ? landsPieces(L, data.lands, { k: L.k, off: 7 * L.k * sc }) : null;
  if (lands) out.push(landsSvg(lands, L.k, { on: false })); // where the take in the button lands, at its window like its strands (18.12.)
  if (st.strands.a && L.scale) out.push(soundSvg(L)); // the level on the audio arc (21.11.), its pieces set by level.js
  if (data.flow?.on && !L.full) out.push(flowSvg(L, data.flow)); // sound → context by Whisper (26.11.)

  out.push('<defs>');
  const slots = lineSlots(L, line.takes.length + (st.rec !== 'idle' ? 1 : 0), st.at, data.lineShift ?? 0);
  const thumbOf = (t) => ({ cx: t.x, cy: t.y, rx: t.r * Math.min(1, L.aspect), ry: t.r * Math.min(1, 1 / L.aspect), n: L.n }); // a take on the line: the window's form (20.11.)
  for (const s of slots) out.push(`<clipPath id="c${s.i}"><path d="${outline(thumbOf(s))}"/></clipPath>`);
  out.push(`<clipPath id="cb"><circle cx="${f1(L.button.x)}" cy="${f1(L.button.y)}" r="${f1(Math.max(0, L.button.r - 3))}"/></clipPath></defs>`);
  const picOf = (t) => (t ? data.thumbOf?.(t) ?? data.thumbs?.[t.id] ?? null : null); // a take's small picture (app.js thumbOf: also after a cut or a join, 26.11.)
  for (const s of slots) {
    const take = line.takes[s.i], pic = take ? picOf(take) : data.buttonPic; // no take yet: the one that runs or waits (seen while an earlier one is in the button)
    const T = thumbOf(s), d = outline(T);
    const now = st.chosenLine != null && s.i === st.at ? ' now' : ''; // a chosen line playing (28.11.): the take that is in the button
    const run = take ? data.work?.(take.id) ?? null : null; // what it is doing now, along its own edge (bloom-work.js): written · computed · sent
    const writing = take?.saving && !run ? ' saving' : ''; // its wavelets are still being written (17.12., user: „was im Code etwas tut soll visuell erkennbar sein“): dashed and running until the first one lands, then the stroke fills
    out.push(`<g data-role="take:${s.i}"><path class="thumb" d="${d}"/>${pic ? `<image href="${esc(pic)}" x="${f1(s.x - T.rx)}" y="${f1(s.y - T.ry)}" width="${f1(2 * T.rx)}" height="${f1(2 * T.ry)}" preserveAspectRatio="xMidYMid slice" clip-path="url(#c${s.i})"/>` : ''}<path class="thumb-edge${now}${writing}" d="${d}"/>${run ? workPath(outline(T, 4), run) : ''}</g>`); // the stroke runs just outside its edge
  }
  const live = st.at >= line.takes.length;
  const near = Math.max(0, Math.min(line.takes.length, Math.round(st.at - (data.lineShift ?? 0)))); // the take the pulled line would rest on
  const b = L.button, pic = (data.lineShift ? near >= line.takes.length : live) ? data.buttonPic : picOf(line.takes[data.lineShift ? near : st.at]);
  if (st.wide > 0.02) {
    const tk = data.clip ?? line.takes[st.at]; // what the clip holds: the take in the button, or the whole chosen line as one take (15.12., line-clip.js)
    const w = wideButton(L, st.wide, tk, st.wideMs, st.wideZoom ?? 1), r = w.h / 2;
    const d = `M${f1(w.x + r)} ${f1(w.y)}H${f1(w.x + w.w - r)}A${f1(r)} ${f1(r)} 0 0 1 ${f1(w.x + w.w - r)} ${f1(w.y + w.h)}H${f1(w.x + r)}A${f1(r)} ${f1(r)} 0 0 1 ${f1(w.x + r)} ${f1(w.y)}Z`;
    const side = tk?.line ? {} : { before: picOf(line.takes[st.at - 1]), after: picOf(line.takes[st.at + 1]) }; // the neighbours in the round ends (28.11.); a whole line has none
    const c = Math.max(0, Math.min(1, data.cut ?? 0)), tl = timelineSvg(tk, st.wideMs, L, w, tk?.line ? picOf(line.takes[0]) : pic, st.wideZoom ?? 1, side, { grab: st.grab, rests: tk ? restsIn(tk, data.rests ?? {}) : [], bounds: tk?.bounds, picOf: (p) => data.thumbOf?.({ id: p.id, ms: p.to - p.from, parts: [{ id: p.id, from: p.from, to: p.to }] }) ?? null }); // the words from the sound where they were said (26.11., strands.js wordsIn) · every strand a row, each part its own still (15.12.)
    if (c > 0) { // spread past the widest (21.11.): the mark bends – its left side into the round end of the left half, its right side into the right half's – and the halves draw apart, on into two bubbles
      const g = c * BOW * r, bow = c * r, m = b.x;
      const left = pieceOf(w.x - g, m - g, w.y, w.h, r, bow), right = pieceOf(m + g, w.x + w.w + g, w.y, w.h, bow, r);
      out.push(`<clipPath id="cwl"><path d="${left}"/></clipPath><clipPath id="cwr"><path d="${right}"/></clipPath><path class="button wide" d="${left}${right}"/>`,
        `<g clip-path="url(#cwl)"><g transform="translate(${f1(-g)} 0)">${tl}</g></g><g clip-path="url(#cwr)"><g transform="translate(${f1(g)} 0)">${tl}</g></g>`,
        `<path class="button wide-edge" d="${left}${right}"/>`,
        `<path class="cut-bow" d="M${f1(m - g - bow)} ${f1(w.y)}A${f1(bow)} ${f1(r)} 0 0 1 ${f1(m - g - bow)} ${f1(w.y + w.h)}M${f1(m + g + bow)} ${f1(w.y + w.h)}A${f1(bow)} ${f1(r)} 0 0 1 ${f1(m + g + bow)} ${f1(w.y)}"/>`,
        `<path class="hit" data-role="button" d="${d}"/>`);
    } else {
      out.push(`<clipPath id="cw"><path d="${d}"/></clipPath><path class="button wide" d="${d}"/><g clip-path="url(#cw)">${tl}</g>`);
      out.push(`<line class="playhead" x1="${f1(b.x)}" x2="${f1(b.x)}" y1="${f1(w.y - 4)}" y2="${f1(w.y + w.h + 4)}"/>`);
      const gr = (data.cutRow ?? 0) > 0 && st.grab != null ? clipRows(strandsOf(tk), w.y, w.h).rows.find((x) => x.i === st.grab) : null;
      if (gr) { // a strand grabbed, spread past the widest (15.12.): the mark bends in its row only – this strand alone is cut
        const bow = Math.min(1, data.cutRow) * (gr.h / 2);
        out.push(`<path class="cut-bow row" d="M${f1(b.x - bow)} ${f1(gr.y)}A${f1(bow)} ${f1(gr.h / 2)} 0 0 1 ${f1(b.x - bow)} ${f1(gr.y + gr.h)}M${f1(b.x + bow)} ${f1(gr.y + gr.h)}A${f1(bow)} ${f1(gr.h / 2)} 0 0 1 ${f1(b.x + bow)} ${f1(gr.y)}"/>`);
      }
      out.push(`<path class="button wide-edge" d="${d}"/><path class="hit" data-role="button" d="${d}"/>`);
    }
  } else if (data.split) {
    out.push(splitSvg(data.split, L));
  } else if (data.timers) {
    out.push(timerSvg(data.timers, L), `<g data-role="button" class="button-g idle">${symbol(st, b.x, b.y, b.r, true)}</g>`);
  } else {
    if (data.calm) out.push(calmSvg(data.calm, L));
    const who = data.composition && !L.full && st.similar !== 'full' ? ' carries' : ''; // something chosen at who (28.11., user: the button is who): its ring in the sand of the metadata selection, filled as a sign in the row is (18.12.); what is chosen stands on who's rail over it (paint-similar.js whoRailHtml)
    out.push(`<g data-role="button" class="button-g ${st.rec}${data.holding && st.rec === 'recording' ? ' held' : ''}${data.auto && live ? ' auto' : ''}${data.autoWaits && live ? ' waits' : ''}${who}${toAll ? ' all' : ''}"><circle class="button" cx="${f1(b.x)}" cy="${f1(b.y)}" r="${f1(b.r)}"/>`);
    if (pic && (st.rec !== 'idle' || !live)) out.push(`<image href="${esc(pic)}" x="${f1(b.x - b.r)}" y="${f1(b.y - b.r)}" width="${f1(2 * b.r)}" height="${f1(2 * b.r)}" preserveAspectRatio="xMidYMid slice" clip-path="url(#cb)" class="button-pic"/>`);
    if (data.meter && live) out.push(`<circle class="motion" cx="${f1(b.x)}" cy="${f1(b.y)}" r="${f1(b.r - 4 * L.k)}"/>`); // motion now, set by calm.js every 0.1 s
    const still = !live && st.chosenLine == null && line?.takes[st.at]?.ms === 0 && st.rec === 'idle'; // a picture in the button (13.12., user: „Bei einem Bild soll der Button kein Playsymbol anzeigen“): it plays nothing – only the picture
    out.push(`${still ? '' : symbol(st, b.x, b.y, b.r, live, data.playing)}<circle class="button-ring" cx="${f1(b.x)}" cy="${f1(b.y)}" r="${f1(b.r + 5 * L.k)}"/></g>`);
  }
  if (data.ranging && st.similar !== 'closed') out.push(rangeSvg(data.range, L)); // the rings with sectors, over the take (21.11.)
  if (L.stackRows && st.lines.length > 1) out.push(stackSvg(st, L, data)); // the older lines between the button and the window (27.11.)
  out.push(...dots);
  const heldPiece = lands?.find((p) => p.key === data.landsHeld);
  if (heldPiece) out.push(landNameSvg(heldPiece, L.k, L)); // a piece held: its name last, over the takes (18.12.)
  return out.join('');
}

/**
 * The older lines between the button and the window (27.11., user: as the line looks now, an arc with its takes, several,
 * scrolled upright; nothing else drawn). layout.js stackRows sets where they stand; here they are drawn like the line: the arc,
 * its takes in the window's form, clipped to the room between the open line and the window. Roles: fan:n (the arc) ·
 * fan:n:j (a take) – gestures-take.js fan().
 */
export function stackSvg(st, L, data = {}) {
  const rows = stackRows(L, st.lines, { off: data.fanOff ?? 0, drag: data.stackDrag ?? 0, shift: data.fanShift ?? {}, order: data.stackOrder ?? null });
  if (!rows.length) return '';
  const row = STACK.row * L.k, top = L.button.y + row / 2, bottom = L.button.y + L.stack + row / 2, W = data.w ?? 2 * L.cx;
  const form = (t) => ({ cx: t.x, cy: t.y, rx: t.r * Math.min(1, L.aspect), ry: t.r * Math.min(1, 1 / L.aspect), n: L.n });
  // the room: under the open line, down to the window's middle, and outside the window (30.11., user: „mehrere lines
  // aufgezoomt und das Take-Fenster rund, dann werden an den inneren Bögen die Takes weiter vorne abgeschnitten, als wenn
  // ein graues Rechteck davorliegt“) – before, a straight edge at the lowest row cut them off; now they reach the window's
  // edge, along its form, 4 px away from it
  const low = Math.max(bottom, L.cy), room = `M0 ${f1(top)}H${f1(W)}V${f1(low)}H0Z ${outline(L, 4 * L.k)}`;
  const defs = [`<clipPath id="stack-room"><path clip-rule="evenodd" d="${room}"/></clipPath>`], out = [];
  for (const r of rows) {
    out.push(`<path class="line" d="${r.d}"/><path class="hit" data-role="fan:${r.n}" d="${r.d}"/>`);
    for (const t of r.takes) {
      const take = st.lines[r.n].takes[t.j], T = form(t), d = outline(T), pic = data.thumbOf?.(take) ?? data.thumbs?.[take?.id];
      defs.push(`<clipPath id="s${r.n}-${t.j}"><path d="${d}"/></clipPath>`);
      out.push(`<g data-role="fan:${r.n}:${t.j}"><path class="thumb" d="${d}"/>${pic ? `<image href="${esc(pic)}" x="${f1(t.x - T.rx)}" y="${f1(t.y - T.ry)}" width="${f1(2 * T.rx)}" height="${f1(2 * T.ry)}" preserveAspectRatio="xMidYMid slice" clip-path="url(#s${r.n}-${t.j})"/>` : ''}<path class="thumb-edge" d="${d}"/></g>`);
    }
  }
  return `<defs>${defs.join('')}</defs><g class="stack" clip-path="url(#stack-room)">${out.join('')}</g>`;
}

/**
 * The chips of the take now, bent along the bottom arc inside the window. A word with its own time (21.11.): a thin bar
 * at its bottom shows where in the take it is said (len = the take's ms), and it lights up while the take plays there
 * (atMs). → HTML
 */
/** The caret inside a chip (18.12., user: „der Marker … in dem grünen Feld“): a thin bar between the letters, where they are typed. */
const CARET_IN = '<i class="in-caret"></i>';
/** The onboarding's field a chip belongs to (18.12.: its name, its own word d): a tap on it writes that field (gestures-take.js openTyping). */
const slotOf = (w) => (w.slot ? ` data-slot="${w.slot}"` : '');
/** A word's letters with the caret among them, when it has one (w.caret = letters before it). → HTML */
const withCaret = (w) => (w.caret == null ? esc(w.text) : `${esc(String(w.text).slice(0, w.caret))}${CARET_IN}${esc(String(w.text).slice(w.caret))}`);
export function nowHtml(words, L, offers = [], { len = 0, atMs = null, owned = [] } = {}) {
  const widths = words.map((w) => (w.wait ? Math.round(56 * L.k) : chipWidth(w.text, L.k * 0.95) + (w.caret != null ? Math.round(4 * L.k) : 0))); // a waiting chip (onboarding): room for the caret · the caret among the letters: 4 px more
  return words.map((w, i) => {
    const s = nowChipDune(L, widths, i), timed = w.from != null && len > 0;
    const said = timed && atMs != null && atMs >= w.from && atMs <= w.to;
    const bar = timed ? `<i class="when" style="left:${((100 * w.from) / len).toFixed(1)}%;width:${Math.max(4, (100 * (w.to - w.from)) / len).toFixed(1)}%"></i>` : '';
    return `<span class="chip ${w.tone} in${offers.includes(w.text) || w.wait ? ' offer' : ''}${owned.includes(w.text) ? ' own' : ''}${w.wait ? ' wait' : ''}${timed ? ' timed' : ''}${said ? ' said' : ''}${w.heard ? ' heard' : ''}${w.maybe ? ' maybe' : ''}${w.typing ? ' typing' : ''}${w.caret != null ? ' here' : ''}" data-role="chip:${esc(w.text)}"${slotOf(w)} style="left:${f1(s.x)}px;top:${f1(s.y)}px;width:${widths[i]}px;height:${f1(26 * L.k)}px;font-size:${f1(13 * L.k)}px;transform:translate(-50%,-50%) rotate(${f1(s.rot)}deg)">${withCaret(w)}${bar}</span>`;
  }).join('');
}

/**
 * Which take the word being typed goes into (22.11.): 'now' · 'next' · 'later' – by where the caret stands in the row
 * (null = at the end) and whether it joins the take before it. Also tells the window (10.12., user: „beim Schreiben des
 * ersten Chips direkt synchron oben im Fenster anzeigen“): 'now' = the word shows in the window while it is typed.
 */
export function typingTone(row, { caret = null, join = false } = {}) {
  const takes = [];
  const walk = (n) => (n.take ? takes.push(n) : n.children?.forEach(walk));
  row.forEach(walk);
  const within = (p, q) => p.length >= q.length && q.every((x, i) => x === p[i]);
  const ordinal = () => {
    if (!caret) return takes.length;
    const at = caret.at ?? [], inside = takes.filter((t) => within(t.at, at));
    if (caret.how === 'first') return at.length ? takes.indexOf(inside[0] ?? takes[0]) : 0;
    const last = inside.at(-1);
    return last ? takes.indexOf(last) + (join && caret.how === 'after' ? 0 : 1) : takes.length;
  };
  return ['now', 'next'][ordinal()] ?? 'later';
}

/**
 * The series row: bubbles, takes, chips, and a gap at every point something can be written at (17.11.): in front of the
 * first element (of the row and of every bubble), behind every element, at the end. A tap on a gap, a take or a bubble
 * puts the caret there; what is typed shows at the caret. caret: { at: path | null, how: 'after' | 'in' | 'first' } | null
 * (null = at the end). open: where a "(" was typed (21.11.), shown until its ")". → HTML
 */
export function rowHtml(row, { caret = null, typing = '', offers = [], owned = [], all = false, waiting = false, on = false, open, join = false, known = null } = {}) {
  const same = (a, b) => (a ?? []).length === (b ?? []).length && (a ?? []).every((x, i) => x === b[i]);
  const here = (at, how) => on && caret && caret.how === how && same(caret.at, at);
  // 22.11. (user): a "(" just typed opens a pastel bubble at once, from there to the end of its level, until ")"
  const level = open ? (open.how === 'after' ? open.at.slice(0, -1) : open.at) : null;
  let from = open ? (open.how === 'after' ? open.at.at(-1) + 1 : 0) : 0, pre = 0;
  if (open?.how === 'after') { // the word right before "(" is its prefix: inside the pastel at once, the caret behind it (30.11.)
    const nodes = level.reduce((ns, j) => ns?.[j]?.children ?? null, row), before = nodes?.[from - 1];
    if (before?.take && before.words?.length === 1 && before.nest == null) { from -= 1; pre = 1; }
  }
  const atOpen = Boolean(open && on && caret && caret.how === open.how && same(caret.at, open.at));
  // the word being typed: before the caret, already in the colour of the take it goes into (22.11., user)
  const tone = typingTone(row, { caret, join });
  const typed = `<span class="chip ${tone} typing">${esc(typing) || '&nbsp;'}</span>`;
  const caretHtml = (cls = '') => `${typing ? typed : ''}<i class="gap caret${cls}"></i>`;
  const gap = (at, how = 'after') => {
    const mine = here(at, how) && !atOpen;
    return `${mine && typing ? typed : ''}<i class="gap${mine ? ' caret' : ''}" data-role="gap:${how}:${(at ?? []).join('.')}"></i>`;
  };
  const hidden = (n) => !all && !n.keep && (n.take ? n.i === 0 : n.children.every(hidden)); // the take now shows inside the window; the row: what comes. keep: onboarding's name nest and its empty chip stay (02.12.)
  const chip = (w) => w.wait ? `<span class="chip offer wait${w.caret != null ? ' here' : ''}" data-role="context"${slotOf(w)}>${w.caret != null ? CARET_IN : ''}</span>` : `<span class="chip ${w.tone}${offers.includes(w.text) ? ' offer' : ''}${owned.includes(w.text) ? ' own' : ''}${known && !known(w.text) ? ' new' : ''}${w.caret != null ? ' here' : ''}"${w.caret != null ? ' data-role="context"' : ''}${slotOf(w)}>${withCaret(w)}</span>`; // new = no take with it yet (27.11.) · here = the caret stands in it (onboarding's green field, 18.12.) · data-slot: which of the onboarding's fields a tap on it writes
  const edge = (c) => (c == null ? '' : ` style="--nc:${worn(c, 'context')}"`); // the edge says which main nesting, darker inside (20.11., 27.11.)
  /** A level's elements, each with its gap behind; the open bracket wraps the rest of its level. */
  const list = (nodes, path) => {
    const items = nodes.map((c) => node(c) + (c.at && !hidden(c) ? gap(c.at) : ''));
    if (!open || !same(path, level)) return items.join('');
    const rest = `${atOpen ? caretHtml() : ''}${items.slice(from + pre).join('')}`;
    return `${items.slice(0, from).join('')}<span class="bubble opening">${items.slice(from, from + pre).join('')}${pre ? `<span class="bubble inner list opening">${rest}</span>` : rest}</span>`; // a prefix in front (10.12.): its bracket a bubble inside at once, as it will stand after ")"
  };
  const node = (n) => {
    if (hidden(n)) return '';
    if (n.take) {
      const words = n.words.map(chip).join('');
      return `<span class="take ${n.tone}"${n.at ? ` data-role="xt:${n.at.join('.')}"` : ''}>${n.nest != null ? `<span class="bubble inner"${edge(n.nest)}>${words}</span>` : words}</span>`;
    }
    const tail = here(n.at, 'in') ? caretHtml() : '';
    const head = (n.head ?? []).map(chip).join('');
    if (n.sticky) return `<span class="bubble d0 sticky" data-role="bubble:">${head}${list(n.children, n.at)}${tail}</span>`;
    // 30.11. (user: „Hintergrund Pastell um Präfix inkl. ggf. innen liegender Schachtelungen“; before, 22.11.: the word in
    // front stood before the bubble): the pastel bubble holds the prefix and everything its bracket holds, nestings inside
    // it each a bubble of their own inside, with their prefix; the next nesting at the same level is a bubble beside it
    // 10.12. (user: „a(b c) … eine Pastell gelbe Schachtelung um alles … und um b c“): the bracket behind the prefix, when it
    // holds several, is a bubble of its own inside – the bubbles follow the brackets as they were typed
    const inner = `${gap(n.at, 'first')}${list(n.children, n.at)}${tail}`;
    return `<span class="bubble d${Math.min(3, n.depth)}"${edge(n.nest)} data-role="bubble:${(n.at ?? []).join('.')}"><span class="head">${head}</span>${n.list ? `<span class="bubble inner list"${edge(n.list)}>${inner}</span>` : inner}</span>`;
  };
  const top = list(row, []);
  const atEnd = on && !caret;
  const wait = waiting ? '<span class="chip offer wait" data-role="context"></span>' : ''; // one's own password word: empty, breathing
  return `${gap([], 'first')}${top}${wait}${atEnd && typing ? typed : ''}<i class="gap end${atEnd ? ' caret' : ''}" data-role="gap:end:"></i><i class="gap tail" data-role="gap:end:"></i>`;
}

/**
 * The flow sound → context (26.11.): a wave across the seam of the audio and the context arc. Loading the model: dashed,
 * filled as far as it came · ready: solid · could not load: grey. A tap on it switches it off.
 */
export function flowSvg(L, flow) {
  const pts = flowPoints(L), d = pathOf(pts), cls = flow.status === 'ready' ? 'ready' : flow.status === 'failed' ? 'failed' : 'loading';
  const done = flow.status === 'loading' && flow.progress > 0 ? `<path class="flow-wave done" d="${pathOf(pts.slice(0, Math.max(2, Math.round(pts.length * Math.min(1, flow.progress)))))}"/>` : '';
  return `<g class="flow ${cls}"><path class="flow-wave" d="${d}"/>${done}<path class="hit" data-role="flow:a>x" d="${d}"/></g>`;
}

/** An arc path for the hint layer (the gesture shown by a pale point). */
/** The sound level's pieces along the audio arc, newest at its upper end (21.11.; level.js sets their width every 0.1 s). */
export function soundSvg(L) {
  const pts = strandPoints(L, 'a'), gap = 0.004, out = [];
  for (let i = 0; i < PIECES; i++) out.push(`<path d="${pathOf(pieceOfPoints(pts, i / PIECES + gap, (i + 1) / PIECES - gap))}"/>`);
  return `<g class="sound">${out.join('')}</g>`;
}

export const hintArc = (L, a, b) => pathOf(curve(L, a, b, 7 * L.k));
