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
//              the line   every card as wide as its fjord given, filled from the top as high as it was used at the end
//                         of the span, both as numbers from 46 px on (01.01.) · zoomed out, cards narrower than 14 px are thin slivers pushed together
//              ends       the part of a stream that lies on a card (05.12.): from its top a short arc leaves to where
//                         it went (coral) or comes from where it came (mint), the other end named · tap = follow it
//              changing   one finger holds a card, the other pulls: a pill says the fjord given it will have
//              the whole  one card per cluster (06.12.): as long as all its fjord given, filled from the top as high as used on
//                         average; a blue line on the fill's line, one average account wide, a dot per account along it; what
//                         its wavelets did in the span as two columns and bands (pieces; 12.12.); what has a copy over and
//                         under the card; under it two bars, from them the flow diagram: a band to each card a copy went to,
//                         straight down to me; over the cards what of a copy lies at both ends · numbers at their measure
//            Every number shown as structure: widths, heights, thickness; every mark tells its words and bytes (data-num).
// Depends:   1-model/cove-line.js
// Test:      tests/cove.test.mjs
// Limits:    only what the window shows is drawn: ≤ 400 cards as cards, more as slivers in one path · ≤ 60 ways drawn
//            (the thickest; 12 when the cards are slivers) · the overview and the streams of slivers: one column per pixel.

import { lineOf, shownIn, streamsIn, usedAt, endsOf, stubsOf, bytesShown, copiesOf } from '../1-model/cove-line.js';

const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const f1 = (n) => Number(n).toFixed(1);
const cut = (s, n) => (String(s ?? '').length > n ? `${String(s).slice(0, Math.max(1, n - 1))}…` : String(s ?? ''));
const dayShown = (t) => { const d = new Date(t); return `${d.getDate()}.${d.getMonth() + 1}.`; };

/** How long the blue line of the average is: the average given, at most a third of the card, at least 8 px. */
export const avgLength = (iw, n, k = 1) => Math.max(8 * k, Math.min(iw / Math.max(1, n || 1), iw / 3));
/**
 * One width scale for every card of the whole (06.12., user: „Anteil von durchschnittlichem Konto plus in und out
 * Flussdiagramm ist höchstens die Breite des sharing points“): px per byte, so that on every card the blue line plus
 * out to its left plus in to its right – the lines and the bands below – fit its width.
 * items: the whole's cards · widthOf(item) → its inner width in px.
 */
/** What a card moved, in and out: its streams, or what its wavelets counted say when that is more. */
export function movedOf(x) {
  let read = 0, wrote = 0;
  for (const c of Object.values(x.touched?.cells ?? {})) { read += c[1] ?? 0; wrote += c[2] ?? 0; }
  return { out: Math.max(x.out ?? 0, read), in: Math.max(x.in ?? 0, wrote) };
}
/** The largest scale at which one card's bands fit it (px per byte moved; 12.12.: the bands alone set it): out between the columns –
 *  behind the blue one where the middle is narrow –, in right of the mint column · Infinity = nothing to draw. */
export function fitOne(x, iw, k = 1) {
  const L = avgLength(iw, x.n, k), side = (iw - L) / 2, roomOut = side - 2 * k, roomIn = side - L / 4 - 6 * k, m = movedOf(x);
  return Math.min(m.out > 0 && roomOut > 0 ? roomOut / m.out : Infinity, m.in > 0 && roomIn > 0 ? roomIn / m.in : Infinity);
}
export function kappaOf(items, widthOf, k = 1) {
  // the scale is set by the cards with room to draw (06.12.: a card narrower than 64 px – its numbers hidden – would shrink every
  // band; it draws ten times smaller per step, a notch per step)
  let kappa = Infinity, any = Infinity;
  for (const x of items) {
    if (x.me) continue;
    const iw = widthOf(x), fit = fitOne(x, iw, k);
    if (!Number.isFinite(fit)) continue;
    any = Math.min(any, fit);
    if (iw >= 64 * k) kappa = Math.min(kappa, fit);
  }
  return Number.isFinite(kappa) ? kappa : Number.isFinite(any) ? any : 0;
}

/**
 * What happened in the span, by wavelet, in four regions and three colours (07.12., user: „Die Logik soll komplett neu geschrieben
 * werden · es gibt die drei Farben in, out, bereits drin · nominal Strich zeigen, wie viel einzelne Dateien · wie viel Bewegung
 * insgesamt“ · 12.12.: „umdrehen, dass das Gefüllte oben ist“ – the regions named as they lie now).
 *   regions  where a wavelet is at the end of the span – each wavelet in one: over (still here, has a copy) · fill (still here) ·
 *            white (gone) · under (gone, has a copy) · has a copy = came from another sharing point as one or went to one as one
 *   colours  in (written in the span: came new or as a copy) · out (read in the span) · there (lay there before the span) –
 *            a wavelet can be in and out at once, there and out at once
 *   files    the bytes of its different wavelets, each once · moved = the bytes it moved, as often as it moved (in and out)
 *   both     how much of one colour lies in another (07.12., user: „jeweils wie viel von dem einen Strich in dem anderen steckt“):
 *            thereOut = lay there and read · inOut = came and read · in and there share no wavelet
 * From the 24 cases of the wavelets counted (2-storage/touched.js) · what lay there untouched counts in the fill · what the streams
 * moved beyond the wavelets counted (index, keys, a wavelet counted before the span): by.restOut · by.restIn of the fill, its wavelets
 * unknown. Without the cases: all moved in the fill, the wavelets unknown (null).
 * → { over|fill|white|under: { in|out|there: { files, moved }, both: { thereOut, inOut }, by }, counted }
 */
export function regionsOf(card) {
  const R = Object.fromEntries(REGIONS.map((r) => [r, { ...Object.fromEntries(COLOURS.map((c) => [c, { files: 0, moved: 0 }])), both: { thereOut: 0, inOut: 0 }, by: { thereOut: 0, inOut: 0, in: 0, restOut: 0, restIn: 0 } }]));
  const cells = card.touched?.cells, used = card.used ?? 0;
  if (!cells) {
    R.fill.in.moved = R.fill.by.restIn = card.in ?? 0; R.fill.out.moved = R.fill.by.restOut = card.out ?? 0;
    for (const r of REGIONS) { for (const c of COLOURS) R[r][c].files = null; R[r].both = null; }
    return { ...R, counted: false };
  }
  let here = 0, movedIn = 0, movedOut = 0;
  for (const [key, [bytes, read, wrote]] of Object.entries(cells)) {
    const [origin, seen, away, gone] = key.split('.'), copied = origin === 'copied' || away === '1';
    const region = gone === '1' ? (copied ? 'under' : 'white') : copied ? 'over' : 'fill', at = R[region];
    if (origin === 'came' || origin === 'copied') { at.in.files += bytes; at.in.moved += wrote; movedIn += wrote; at.by.in += wrote; }
    else if (wrote > 0) movedIn += wrote; // lay there, written again: its in shows at the mint column's top edge (12.12.)
    if (seen === '1') { at.out.files += bytes; at.out.moved += read; movedOut += read; at.by[origin === 'before' ? 'thereOut' : 'inOut'] += read; } // the circles tell where their wavelets come from (12.12.)
    if (origin === 'before') at.there.files += bytes;
    if (seen === '1') { if (origin === 'before') at.both.thereOut += bytes; else at.both.inOut += bytes; } // read: it lay there, or it came
    if (gone !== '1') here += bytes;
  }
  R.fill.there.files += Math.max(0, used - here); // lay there, untouched
  R.fill.by.restIn = Math.max(0, (card.in ?? 0) - movedIn); R.fill.by.restOut = Math.max(0, (card.out ?? 0) - movedOut);
  R.fill.in.moved += R.fill.by.restIn; R.fill.out.moved += R.fill.by.restOut; // moved beyond the wavelets counted
  return { ...R, counted: true };
}
export const REGIONS = ['over', 'fill', 'white', 'under'], COLOURS = ['out', 'there', 'in'];

/**
 * Where a card's measures lie (06.12./07.12.): the middle between the fine lines = one average account wide, its blue line on the
 * fill's line (the fill hangs from the top, fh px high) · a dot per account on that line, in the middle of its share of the width
 * (its fjord given). → { line, accounts, floor, iw, mid }
 */
export function dotsOf(card, w, h, k = 1, fh = 0) {
  const n = Math.max(1, card.n ?? 1), iw = Math.max(0, w - 8), floor = h - 4, mid = iw / 2, L = avgLength(iw, n, k);
  const fillY = 4 + Math.max(0, fh), accounts = [], sizes = card.sizes?.length ? card.sizes : Array.from({ length: Math.min(n, 2000) }, () => 1);
  const all = sizes.reduce((a, b) => a + b, 0) || 1;
  let at = 0;
  sizes.forEach((g, j) => { accounts.push({ x: ((at + g / 2) / all) * iw, y: fillY, j }); at += g; });
  return { line: { x: mid - L / 2, w: L, y: fillY }, accounts: accounts.filter((p) => p.x > 2 && p.x < iw - 2), floor, iw, mid };
}

/**
 * Inside a card (the whole, or alone in the line): the fill in three steps, the blue line of the average with its fine lines, a dot
 * per account; the two columns of its wavelets, the bands of what moved, the numbers at their measure. Every mark tells its words
 * and bytes when wiped over (data-num) or hovered (a title). → { under, over, outside, steps, base, lift, port, cols }
 */
/** The least a part is drawn, px · how many notches it carries: one per ten times it is smaller than drawn, at most 9. */
export const LEAST = 4;
export const notchesOf = (true1, least) => (true1 >= least || !(true1 > 0) ? 0 : Math.min(9, Math.ceil(Math.log10(least / true1) - 1e-9)));
let clips = 0;
function pieces(card, w, h, k, fh, kappa, i = 0, steps = 0, caps = {}) {
  const roomy = w - 8 >= 64 * k, top = 22 * k;
  const t = (x, y, text, a = 'start', cls = 'cv-num', role = '') => `<text class="${cls}"${role ? ` data-role="cove:sort:${role}"` : ''} x="${f1(x)}" y="${f1(y)}" text-anchor="${a}">${esc(text)}</text>`;
  /** At -45°, ending at (x, y) (07.12., user: „Gesamt gefüllt und gesamt gegeben in -45° Winkel schreiben“). */
  const slant = (x, y, text, cls, role) => `<text class="${cls}"${role ? ` data-role="cove:sort:${role}"` : ''} x="${f1(x)}" y="${f1(y)}" text-anchor="end" transform="rotate(-45 ${f1(x)} ${f1(y)})">${esc(text)}</text>`;
  const up = (x, y, text, cls, role) => `<text class="${cls}"${role ? ` data-role="cove:sort:${role}"` : ''} x="${f1(x)}" y="${f1(y)}" text-anchor="start" transform="rotate(-90 ${f1(x)} ${f1(y)})">${esc(text)}</text>`;
  const D = dotsOf(card, w, h, k, fh), { floor, iw } = D, lineY = D.line.y, used = Math.max(1, card.used ?? 0), sc = fh / used, n1 = Math.max(1, card.n ?? 1);
  const under = [], outside = [], bands = [], cols = [], points = [], texts = [];
  const toOut = (svg) => { if (svg) outside.push({ svg }); }, put = (to, svg) => { if (!svg) return; if (to === toOut) toOut(svg); else to.push(svg); };
  // The card (12.12., user: „Use this“ · „die vertikalen Balken zeigen prozentual, vergleichbar mit anderen sharing points … die
  // horizontale Ausdehnung zeigt, wie viel genau an Datenvolumen in und ausgegangen ist“ · „die Breite in der Mitte zeigt, wie viel
  // Platz ein durchschnittliches Konto nominal hat“):
  //   down     a share of the fjord given, the fill hanging from the top · across: the bytes moved, one scale in every card (kappa)
  //   zones    left of the blue line the fill as it was · along it (one average account wide) as it is now · right of it as it
  //            stands with what came left out
  //   blue     what lay there, left of the left step, from the top: copied away and still here · still here · gone · copied away and gone
  //   mint     what came, right of the right step, from where blue's still here ends: new, as a copy – still here · as a copy, new –
  //            gone · pale = came as a copy from another sharing point · a grey rim = copied away to one, counted into the width
  //   over     what lay there and came again: a section at the mint column's top edge, mirrored upwards – mint from a device, pale as a copy
  //   out      read: bands side by side left of the mint column, each as long (down) as what of its part was read, as wide as its bytes moved
  //   in       written: bands side by side right of the mint column · onto what lay there: leftwards from it, over the out
  //   points   a black point each time a band's bytes cover all it stands on once (12.12., user: „wenn von 1000 Gigabyte 200 echt gelesen
  //            wurden und die durchschnittlich zweieinhalb Mal, dann gibt es zwei Punkte“)
  //   outside  what is copied away once more, where it stands in the card: still here over it (what lies elsewhere too), gone under it
  //   every mark tells its words and bytes: wiped over on the phone, hovered with a mouse (a title)
  const G = regionsOf(card), top0 = 4, L = D.line.w, stepL = D.line.x, stepR = D.line.x + L;
  const kap = Number.isFinite(kappa) && kappa > 0 ? kappa : 0; // px per byte moved
  const piece1 = Math.max(1, card.piece ?? (card.given ?? used) / n1);
  // one width for both columns: the fill per account as a share of the average account's width, at most a quarter of it (12.12., user:
  // „Durchschnitts-Account-Breite … und davon so und so viel Prozent, die die Grundleiste ausmacht“)
  const W0 = Math.max(2 * k, Math.min((used / n1 / piece1) * L, L / 4));
  const timesOf = (moved, files) => (files > 0 && moved > 0 ? moved / files : 0);
  const said1 = (times) => `${times >= 10 ? Math.round(times) : Math.round(times * 10) / 10} times`;
  // a part = the wavelets of one origin, copied away or not, still here or gone – from the 24 cases (12.12.): origin before = blue ·
  // came from a device = mint · came as a copy = pale mint (user: „farbliche Unterteilung, ob das ganz neues in ist oder ob das
  // hierher kopiert ist“) · copied away = a grey rim · gone = paler
  const cells = card.touched?.cells ?? null, here = cells ? Object.entries(cells).reduce((a, [key, c]) => a + (key.endsWith('.0') ? c[0] : 0), 0) : 0;
  const words = { before: 'lay there', came: 'came in', copied: 'came as a copy' };
  const partOf = (origin, copied, gone) => {
    let files = 0, read = 0, mr = 0, mw = 0;
    for (const [key, cell] of Object.entries(cells ?? {})) {
      const [o, seen, away, g] = key.split('.');
      if (o !== origin || Number(g) !== gone || Number(away) !== copied) continue;
      files += cell[0]; mw += cell[2]; if (seen === '1') { read += cell[0]; mr += cell[1]; }
    }
    if (origin === 'before' && !copied && !gone && cells) files += Math.max(0, used - here); // lay there, untouched
    const c = origin === 'before' ? 'there' : 'in', where = `${gone ? 'gone' : 'still here'}${copied ? ', copied away' : ''}`;
    return { c, origin, copied, here: origin === 'copied', gone, files, read, out: timesOf(mr, read), in: c === 'there' ? 0 : timesOf(mw, files), where, words: words[origin] };
  };
  const ORDER = [[1, 0], [0, 0], [0, 1], [1, 1]]; // copied away and still here · still here · gone · copied away and gone
  /** A rectangle downwards from y (px) for len bytes → where it ends · less than can be seen = 4 px · to: a layer of the card (what
   *  passes its bottom goes on out of it) or toOut. */
  const piece = (x, wd, y, len, cls, num, to, most = Infinity) => {
    if (!(len > 0) || !(wd > 0)) return y;
    const y1 = y + Math.min(most, Math.max(len * sc, LEAST * k)), attr = num ? ` data-num="${esc(num)}"` : '', title = num ? `<title>${esc(num)}</title>` : '';
    const inset = / copied/.test(cls) ? 0.5 * k : 0; // the grey rim counts into the width (12.12.)
    const rect = (a, b, at) => (b - a > 0.05 ? `<rect class="${cls}"${at} x="${f1(x + inset)}" y="${f1(a + inset)}" width="${f1(Math.max(0.2, wd - 2 * inset))}" height="${f1(Math.max(0.2, b - a - 2 * inset))}">${at ? title : ''}</rect>` : '');
    if (to === toOut) { toOut(rect(y, y1, attr)); return y1; }
    put(to, rect(y, Math.min(y1, h - 2), attr)); toOut(rect(Math.max(y, h - 2), y1, ''));
    return y1;
  };
  /** A notch beside a part per ten times it is smaller than drawn (11.12.) · dir: -1 left of x, 1 right of it. */
  const notches = (c, x, dir, y, y1, true1, to) => { for (let j = 0, n = notchesOf(true1, LEAST * k); j < n; j++) put(to, `<rect class="cv-notch ${c}" x="${f1(dir > 0 ? x + (1.4 + j * 2.2) * k : x - (2.6 + j * 2.2) * k)}" y="${f1((y + y1) / 2 - 0.6 * k)}" width="${f1(1.2 * k)}" height="${f1(1.2 * k)}"/>`); };
  const keyOf = (q) => `${q.origin}.${q.copied}.${q.gone}`, rimOf = (q) => `${q.here ? ' here' : ''}${q.copied ? ' copied' : ''}${q.gone ? ' went' : ''}`;
  /** A part of its column, downwards from y → where it ends: blue left of the left step, mint right of the right one. */
  const stand = (q, y, to, most) => {
    const x = q.c === 'there' ? stepL - W0 : stepR, y1 = piece(x, W0, y, q.files, `cv-files ${q.c}${rimOf(q)}`, `${q.words} · ${q.where} · ${bytesShown(q.files)} in files`, to, most);
    notches(q.c, q.c === 'there' ? x : x + W0, q.c === 'there' ? -1 : 1, y, y1, q.files * sc, to);
    return y1;
  };
  // mint top down (12.12., user: „in und da · kopiertes in und da · kopiertes in und weg · in und weg“): what came as a copy round the line of now
  const blue = ORDER.map(([a, g]) => partOf('before', a, g)), mint = [['came', 0], ['copied', 0], ['copied', 1], ['came', 1]].flatMap(([o, g]) => (g ? [[o, 0, g], [o, 1, g]] : [[o, 1, g], [o, 0, g]]).map(([o2, a, g2]) => partOf(o2, a, g2)));
  const at = new Map(); // where a part stands in the card: its key → { q, y0, y1 }
  let y = top0, border = top0;
  blue.forEach((q, j) => { if (q.files > 0) { const y1 = stand(q, y, cols); at.set(keyOf(q), { q, y0: y, y1 }); y = y1; } if (j === 1) border = y; });
  const before = blue.reduce((a, q) => a + q.files, 0), beforeY = top0 + before * sc, stillOld = blue[0].files + blue[1].files;
  y = border;
  for (const q of mint) if (q.files > 0) { const y1 = stand(q, y, cols); at.set(keyOf(q), { q, y0: y, y1 }); y = y1; }
  // what lay there and came again: sections at the mint column's top edge, mirrored upwards – still here, copied away above it, then
  // what is gone; in each mint (written again from a device) under pale (came again as a copy) (12.12., user: „was in und schon da und
  // was in und schon da und woanders hin kopiert, jeweils differenziert von einem anderen sharing point oder zum ersten Mal“)
  const overOf = card.touched?.over ?? {}, overs = [];
  let upY = border;
  for (const [o, a, g] of [['came', 0, 0], ['copied', 0, 0], ['came', 1, 0], ['copied', 1, 0], ['came', 0, 1], ['copied', 0, 1], ['came', 1, 1], ['copied', 1, 1]]) {
    const [bytes = 0, written = 0] = overOf[`${o}.${a}.${g}`] ?? []; if (!(bytes > 0)) continue;
    const len = Math.max(bytes * sc, LEAST * k), where = `${g ? 'gone' : 'still here'}${a ? ', copied away' : ''}`, rim = `${o === 'copied' ? ' here' : ''}${a ? ' copied' : ''}${g ? ' went' : ''}`, inset = a ? 0.5 * k : 0;
    const said2 = o === 'copied' ? 'lay there, came again as a copy' : 'lay there, written again', num = `${said2} · ${where} · ${bytesShown(bytes)} in files`;
    cols.push(`<rect class="cv-files over${rim}" data-num="${esc(num)}" x="${f1(stepR + inset)}" y="${f1(upY - len + inset)}" width="${f1(Math.max(0.2, W0 - 2 * inset))}" height="${f1(Math.max(0.2, len - 2 * inset))}"><title>${esc(num)}</title></rect>`);
    overs.push({ key: `over.${o}.${a}.${g}`, y0: upY - len, len: bytes, moved: written, times: timesOf(written, bytes), cls: `cv-wing in over${rim}`, num: `${said2} · ${where} · ${bytesShown(bytes)} in files · ${bytesShown(written)} moved · ${said1(timesOf(written, bytes))}` });
    upY -= len;
  }
  // the fill steps: as it was · with in · without in
  if (cells) for (const [a1, b1, hh, said3] of [[0, stepL, beforeY, 'as it was'], [stepL, stepR, lineY, 'with in'], [stepR, iw, border, 'without in']]) if (hh > top0) under.push(`<rect class="cv-fill-step" x="${f1(a1)}" y="${f1(top0 - 2)}" width="${f1(b1 - a1)}" height="${f1(hh - top0 + 2)}"><title>${esc(said3)}</title></rect>`);
  /** A band from y downwards: as long as its wavelets, each once, as wide as wd · a black point each time its bytes covered them all:
   *  along it where each pass ends, or in rows where they stand closer than can be told apart → the points' x */
  const bandAt = (g, x, wd, y0, to, toPoints, c, most) => {
    const y1 = piece(x, wd, y0, g.len, g.cls, g.num, to, most), n = Math.floor(g.times + 1e-9), xs = [];
    if (!(n >= 1)) return xs;
    const pass = wd / g.times, cy = (y0 + y1) / 2, mark = (cx, cy1) => { xs.push(cx); put(toPoints, `<circle class="cv-dot ${c}" data-num="${esc(g.num)}" cx="${f1(cx)}" cy="${f1(cy1)}" r="${f1(1.1 * k)}"><title>${esc(g.num)}</title></circle>`); };
    if (pass >= 2.6 * k) for (let j = 0; j < n; j++) mark(x + (j + 0.5) * pass, cy);
    else { const step = 3 * k, across = Math.max(1, Math.floor(wd / step)), rows = Math.max(1, Math.floor((y1 - y0) / step)), shown = Math.min(n, across * rows); for (let j = 0; j < shown; j++) mark(x + (wd - (Math.min(across, shown) - 1) * step) / 2 + (j % across) * step, y0 + step / 2 + Math.floor(j / across) * step); }
    return xs;
  };
  /** Bands side by side from x0 outwards (sgn 1 rightwards, -1 leftwards), each at the height of its part · wider than room: all drawn
   *  smaller, a dark edge at the far end → { where: key → { x, wd }, wide, xs: the points' x } */
  const lay = (list, x0, sgn, room, c) => {
    const ws = list.map((g) => Math.max(1 * k, g.moved * kap)), all = ws.reduce((a, b) => a + b, 0), fit = all > room && all > 0 ? room / all : 1, where = new Map(), xs = [];
    let x = x0;
    list.forEach((g, j) => { const wd = ws[j] * fit, x1 = sgn > 0 ? x : x - wd; where.set(g.key, { x: x1, wd }); xs.push(...bandAt(g, x1, wd, g.y0, bands, points, c)); x += sgn * wd; });
    if (fit < 1 && list.length) { const last = list.at(-1); bands.push(`<rect class="cv-more" x="${f1(sgn > 0 ? x - 1 * k : x)}" y="${f1(last.y0)}" width="${f1(1 * k)}" height="${f1(Math.max(LEAST * k, last.len * sc))}"><title>${c} drawn at ${Math.round(100 * fit)} % of its width</title></rect>`); }
    return { where, wide: all * fit, xs };
  };
  const outOf = (P) => { const q = P.q, moved = q.out * q.read; return { key: keyOf(q), y0: P.y0, len: Math.min(q.read, q.files), moved, times: q.out, cls: `cv-wing out${rimOf(q)}`, num: `${q.words} · read · ${q.where} · ${bytesShown(q.read)} in files · ${bytesShown(moved)} moved · ${said1(q.out)}` }; };
  const inOf = (P) => { const q = P.q, moved = q.in * q.files; return { key: keyOf(q), y0: P.y0, len: q.files, moved, times: q.in, cls: `cv-wing in${rimOf(q)}`, num: `${q.words} · written · ${q.where} · ${bytesShown(q.files)} in files · ${bytesShown(moved)} moved · ${said1(q.in)}` }; };
  const stood = (list) => list.map((q) => at.get(keyOf(q))).filter(Boolean), mintStood = stood(mint), isCopy = (P) => P.q.copied || P.q.here;
  const restLen = sc > 0 ? (LEAST * k) / sc : 0, restOf = (bytes, c, said4) => ({ key: `rest.${c}`, y0: lineY - LEAST * k, len: restLen, moved: bytes, times: 0, cls: `cv-wing ${c} rest`, num: `${said4} · wavelets uncounted · ${bytesShown(bytes)} moved` });
  // out, left of the mint column, joined side by side, each at the height of its part (12.12., user: „das out setzt sich in der Mitte
  // zusammen, immer aneinandergesetzt: war da und kopiert · war da und gesehen · ist da und gesehen · ist da und kopiert · ist in, da und
  // kopiert · ist in und gesehen · ist in, gesehen und weg · ist in, kopiert und weg – mittig oben, was da ist und woanders hin kopiert
  // wurde, links und rechts unten, was weg ist“) · it ends at the mint column; wider than the middle, it runs on behind the blue column
  const outs = [at.get(keyOf(blue[3])), at.get(keyOf(blue[2])), at.get(keyOf(blue[1])), at.get(keyOf(blue[0])), ...mintStood.filter((P) => !P.q.gone && isCopy(P)), ...mintStood.filter((P) => !P.q.gone && !isCopy(P)), ...mintStood.filter((P) => P.q.gone && !isCopy(P)), ...mintStood.filter((P) => P.q.gone && isCopy(P))].filter((P) => P && P.q.read > 0).map(outOf);
  if (G.fill.by.restOut > 0) outs.unshift(restOf(G.fill.by.restOut, 'out', 'read')); // what moved beyond the wavelets counted (index, keys, a wavelet counted before): grey, at the far end
  // in, right of the mint column, side by side from the top down (12.12., user: „bei in die einzelnen Abschnitte auch so nebeneinander“) ·
  // what lay there and came again leftwards from it, over the out (user: „kann sich nach links legen … und überlappen mit den orangenen:
  // das ist das Datenvolumen, was hineinkopiert wurde, was schon da war“)
  const ins = mintStood.filter((P) => P.q.in > 0).map(inOf);
  if (G.fill.by.restIn > 0) ins.push(restOf(G.fill.by.restIn, 'in', 'written'));
  const gutter = Math.max(0, ...mint.map((q) => notchesOf(q.files * sc, LEAST * k))), xIn = stepR + W0 + 1 * k + (gutter ? (1.4 + gutter * 2.2) * k : 0), J = stepR - 1 * k;
  const laidOut = kap ? lay([...outs].reverse(), J, -1, Math.max(0, J - 4 * k), 'out') : { where: new Map(), wide: 0, xs: [] };
  const laidOver = kap ? lay(overs, J, -1, Math.max(0, J - 4 * k), 'in') : { where: new Map(), wide: 0, xs: [] };
  const laidIn = kap ? lay(ins, xIn, 1, Math.max(0, iw - xIn - 4 * k), 'in') : { where: new Map(), wide: 0, xs: [] };
  // what lies elsewhere too – copied away to another sharing point (a grey rim) or come from one as a copy (pale) – once more out of the
  // card, where it stands in it, its bands with it: still here over the card (12.12., user: „obendrüber, wie viel kopiert wurde von dem,
  // was da ist, quasi die Redundanz“) · gone under it: it lives on elsewhere (user: „unten das, was weg ist, aber kopiert wurde, bei Grün
  // die farbliche Differenzierung“) · what stays in the card alone lies here alone – gone in it = gone for good
  const lift = { up: { there: 0, in: 0, top: 0 }, down: { there: 0, in: 0, bottom: h } };
  for (const [gone, up] of [[0, true], [1, false]]) for (const col of [blue, mint]) {
    const list = stood(col).filter((P) => P.q.gone === gone && (P.q.copied || P.q.here));
    let off = 0;
    for (const P of up ? [...list].reverse() : list) {
      // as high as in the card, as far as the cards left room (caps): what goes on past it ends in a dark edge
      const full = P.y1 - P.y0, room = (up ? caps.up ?? Infinity : caps.down ?? Infinity) - (up ? 2 : 3) * k - off, len = Math.min(full, Math.max(0, room)), yy = up ? -2 * k - off - len : h + 3 * k + off, T = { q: P.q, y0: yy };
      lift[up ? 'up' : 'down'][P.q.c] += P.q.files;
      if (len >= 1) {
        stand(P.q, yy, toOut, len);
        for (const [laid, of2, c] of [[laidOut, outOf, 'out'], [laidIn, inOf, 'in']]) { const o = laid.where.get(keyOf(P.q)); if (o) bandAt(of2(T), o.x, o.wd, yy, toOut, toOut, c, len); }
        off += len;
      }
      if (len < full - 0.05) { const x = P.q.c === 'there' ? stepL - W0 : stepR; toOut(`<rect class="cv-more" x="${f1(x)}" y="${f1(up ? yy - 1 * k : yy + len)}" width="${f1(W0)}" height="${f1(1 * k)}"><title>${esc(`${P.q.words} · ${P.q.where} · goes on`)}</title></rect>`); off += 1 * k; break; }
    }
    if (up) lift.up.top = Math.min(lift.up.top, -2 * k - off); else lift.down.bottom = Math.max(lift.down.bottom, h + 3 * k + off);
  }
  // where the flow diagram over the card begins (12.12., user: „verbinde bei in und out oben und unten Sankey-Diagramme“): over all that
  // stands over it, the bands of what was copied away (out) · of what came as a copy (in) → [x0, x1] each
  const reach = (laid, list) => { const xs = list.map((P) => laid.where.get(keyOf(P.q))).filter(Boolean); return xs.length ? [Math.min(...xs.map((o) => o.x)), Math.max(...xs.map((o) => o.x + o.wd))] : null; };
  const port = { y: lift.up.top - 3 * k, out: reach(laidOut, [...stood(blue), ...mintStood].filter((P) => !P.q.gone && P.q.copied)), in: reach(laidIn, mintStood.filter((P) => !P.q.gone && P.q.here)) };
  // the numbers at their measure (12.12., user: „die Höhe zeigt die durchschnittliche Füllung, jeweils mit den Zahlen, wie viel
  // durchschnittlich gefüllt wurde“): at each step what an average account holds – as it was and with what came left out in the fill over
  // their level, now under the blue line, clear of the bands · under that how many accounts × the average given
  const outW = laidOut.wide, overW = laidOver.wide, inW = laidIn.wide;
  if (roomy) {
    const q = Math.max(1, k); // the numbers keep their 10 px where everything else is drawn smaller (01.01.): so does the room between them
    const level = (x, yy, bytes, a, role) => { const inside = yy - top0 >= 30 * q; texts.push(t(x, inside ? yy - 5 * q : Math.max(yy + 11 * q, a === 'start' ? 27 * q : 0), bytesShown(bytes / n1), a, inside ? 'cv-num in-fill' : 'cv-num', role)); }; // under a low level: clear of the card's name
    if (cells) { level(4 * k, beforeY, before, 'start', ''); level(iw - 4 * k, border, stillOld, 'end', ''); }
    const low = lineY + 27 * q > floor - 18 * q, said5 = n1 > 1 ? `${n1} × ${bytesShown(card.piece ?? 0)}` : bytesShown(card.piece ?? 0); // a card nearly full: over the line
    const limit = card.given > 0, gT = limit ? bytesShown(card.given) : '', iT = (card.in ?? 0) > 0 ? bytesShown(card.in) : '', oT = (card.out ?? 0) > 0 ? bytesShown(card.out) : ''; // told by nobody (this device, a bucket): what is used stands alone (01.01.)
    const over1 = low && oT ? 15 * q : 0; // a card full to its floor: the two stand over the out (01.01.: one on the other)
    texts.push(t(D.mid, low ? lineY - (limit ? 18 : 5) * q - over1 : lineY + 12 * q, bytesShown((card.used ?? 0) / n1), 'middle', low ? 'cv-num in-fill' : 'cv-num', 'used'));
    if (limit) texts.push(t(D.mid, low ? lineY - 5 * q - over1 : lineY + 25 * q, said5, 'middle', 'cv-num avg'));
    // along the bottom: out over its bar, in where its bands begin, the fjord given at the right end – each gives way to the one right of
    // it; out without room for it stands a row higher
    const wide = (text) => text.length * 6 * q, y0 = floor - 4 * k;
    const gx = iw - 4 * k - wide(gT), ix = Math.max(2 * k, Math.min(xIn + 3 * k, gx - 4 * k - wide(iT)));
    const ox = Math.min(J - Math.max(outW, 2) / 2, (iT ? ix : gx) - 4 * k - wide(oT) / 2), high = ox - wide(oT) / 2 < 2 * k;
    if (oT) texts.push(t(high ? Math.max(wide(oT) / 2 + 2 * k, Math.min(J - Math.max(outW, 2) / 2, iw - wide(oT) / 2 - 2 * k)) : ox, high ? y0 - 13 * q : y0, oT, 'middle', 'cv-num on-out', 'out'));
    if (iT) texts.push(t(ix, y0, iT, 'start', 'cv-num on-in', 'in'));
    if (limit) texts.push(t(iw - 4 * k, y0, gT, 'end', 'cv-num', 'given')); // at the card's bottom right, where the space given ends
    const twice = lift.up.there + lift.up.in;
    if (twice > 0) toOut(`<text class="cv-num" x="${f1(stepL - W0 - 3 * k)}" y="${f1(-4 * k)}" text-anchor="end">${esc(bytesShown(twice))}</text>`); // over the card: how much of what is here lies elsewhere too
  }
  for (let j = 0; j < steps; j++) texts.push(`<rect class="cv-notch step" data-num="drawn ${10 ** (j + 1)} times smaller than the other cards" x="${f1(stepL - W0 - 8 * k)}" y="${f1(2 * k + j * 2.4 * k)}" width="${f1(6 * k)}" height="${f1(1.2 * k)}"/>`); // ten times smaller per notch (12.12.)
  const over = [`<path class="cv-avg" d="M${f1(D.line.x)} ${f1(D.line.y)}h${f1(D.line.w)}"/><path class="cv-avg-side" d="M${f1(D.line.x)} ${f1(floor)}V${f1(top)}M${f1(D.line.x + D.line.w)} ${f1(floor)}V${f1(top)}"/>`, ...bands, ...cols, ...points, ...texts];
  for (const p of D.accounts) over.push(`<circle class="cv-dot-account" cx="${f1(p.x)}" cy="${f1(p.y)}" r="${f1(1.8 * k)}"/><circle class="cv-hit" data-role="cove:acc:${i}:${p.j}" cx="${f1(p.x)}" cy="${f1(p.y)}" r="${f1(9 * k)}"/>`); // tap = that account alone · pull down = zoom in there
  const svgOf = (parts, cls) => `<svg class="cv-pieces ${cls}" width="${f1(w)}" height="${f1(h)}"><g transform="translate(2 -2)">${parts.join('')}</g></svg>`; // inside the border, the fill 2 px further in
  // under the card (12.12., user: „die Länge der Balken von orange-out und grün-in zeigt, wie viel Datenvolumen in und ausgegangen ist, und
  // die Überschneidung der beiden Balken zeigt, wie viel von dem in bereits da gewesen ist“ · „bei gesamt wird das kumuliert“): out ends where
  // the mint column begins, in begins there – earlier by what came onto what lay there · each carries the points of its bands
  const sumOf = (list) => list.reduce((a, g) => [a[0] + (g.times > 0 ? g.len : 0), a[1] + g.moved], [0, 0]), [outFiles, outMoved] = sumOf(outs), [inFiles, inMoved] = sumOf([...ins, ...overs]);
  const base = { J, outW, overW, inW: inW + overW, dotsOut: laidOut.xs, dotsIn: [...laidOver.xs, ...laidIn.xs.map((x) => x - xIn + J)],
    out: `read · ${bytesShown(outFiles)} in files · ${bytesShown(outMoved)} moved · ${said1(timesOf(outMoved, outFiles))}`, in: `written · ${bytesShown(inFiles)} in files · ${bytesShown(inMoved)} moved · ${said1(timesOf(inMoved, inFiles))}`,
    over: `written onto what lay there · ${bytesShown(overs.reduce((a, g) => a + g.moved, 0))} moved` };
  return { under: svgOf(under, 'under'), over: svgOf(over, 'over'), outside, steps: Boolean(cells), base, lift, port, cols: { there: stepL - W0, in: stepR, w: W0 } };
}

/** Where things lie in the box. box { x, y, w, h } · k = the screen's measure → rows */
export function coveLayout(box, k = 1, rooms = {}) {
  const over = { y: box.y, h: 14 * k }, words = { y: box.y + 30 * k }, ways = { y: box.y + 44 * k, h: 64 * k }, down = rooms.down ?? 0, air = down > 0 ? 10 * k : 0;
  const top = ways.y + ways.h, ch = Math.max(60 * k, Math.min(220 * k, (box.h - (top - box.y) - 16 * k - air) / (1 + down))); // rooms.down (12.12.): what stands under a card, as a share of its height
  return { over, words, ways, line: { y: top, h: ch }, caps: { up: 26 * k, down: down * ch + air } }; // over a card of the line: up to where the names of its ends stand
}
/**
 * What stands over and under a card, as shares of its height (12.12.): over it what is here and lies elsewhere too, under it what is gone
 * and lives on elsewhere – each the taller of its two columns (what lay there · what came). → { up, down }
 */
export function liftsOf(card) {
  const up = [0, 0], down = [0, 0];
  for (const [key, c] of Object.entries(card.touched?.cells ?? {})) {
    const [origin, , away, gone] = key.split('.');
    if (!(c[0] > 0) || (away !== '1' && origin !== 'copied')) continue;
    (gone === '1' ? down : up)[origin === 'before' ? 0 : 1] += c[0];
  }
  const given = Math.max(1, card.given ?? card.used ?? 0);
  return { up: Math.max(...up) / given, down: Math.max(...down) / given };
}
/**
 * The whole (06.12.: „nach unten die Connection zu sharing points“): the cards higher, the bars, the ways and ends below them.
 * rooms (12.12.): up · down = the most that stands over · under a card, as a share of its height – the cards give that room, each part
 * stays as high as in its card · ties = a flow diagram runs over the cards. Cards at least 60 px high: more than fits runs past the box.
 */
export function wholeLayout(box, k = 1, rooms = {}) {
  const up = rooms.up ?? 0, down = rooms.down ?? 0, ties = rooms.ties ? 26 * k : 0, airUp = up > 0 || ties ? 14 * k : 0, airDown = down > 0 ? 14 * k : 0; // a part at least 4 px, a thin bar
  const over = { y: box.y, h: 14 * k }, words = { y: box.y + 30 * k }, head = 44 * k + ties + airUp, below = 72 * k;
  const ch = Math.max(60 * k, Math.min(240 * k, (box.h - head - below - airDown - 8 * k) / (1 + up + down)));
  const top = box.y + head + up * ch, bars = top + ch + down * ch + airDown;
  return { over, words, ways: { y: bars, h: below }, line: { y: top, h: ch }, down: true, ties: { y: top - up * ch - airUp - ties, h: ties }, caps: { up: up * ch + (airUp ? 9 * k : 2 * k), down: Math.max(0, down * ch + airDown - 5 * k) } };
}
/** px per byte that shows the whole line in the box. */
export const fitOf = (line, box) => box.w / Math.max(1, line.bytes);

/**
 * model: { title, items (chosen), entries, span: [from, to] | null, frame, scale (px per byte, null = fit), x (px) }
 * box { x, y, w, h } · k → { html, svg }
 */
export function coveView(model, box, k = 1) {
  const line = lineOf(model.items ?? []), fit = fitOf(line, box), scale = model.scale ?? fit, x0 = Math.max(0, model.x ?? 0), html = [], svg = [], above = [];
  const within = model.span ? { from: model.span[0], to: model.span[1] } : {}, end = model.span?.[1] ?? Infinity, flows = streamsIn(model.entries ?? [], within);
  // the whole: what of a copy lies at both ends runs over the cards, the rest under them · the cards give room to what stands over and under them (12.12.)
  const copies = model.whole ? copiesOf(model.items ?? [], model.entries ?? [], within) : [], both = new Map(copies.map((c) => [`${c.from}\u0001${c.to}`, c.both]));
  const tied = new Set(copies.filter((c) => c.both > 0).flatMap((c) => [`out ${c.from}`, `in ${c.to}`])); // the ends of what lies at both
  // the room is set by the cards wide enough for their numbers (the whole) · for their pieces (the line); a narrower card's parts end at it, in a dark edge
  const [i0, i1] = shownIn(line, x0 / scale, (x0 + box.w) / scale);
  const lifts = line.cards.slice(i0, i1).filter((c) => !c.item.me && (model.whole ? c.w * scale - 3 * k - 8 >= 64 * k : c.w * scale - 3 * k >= 180 * k)).map((c) => liftsOf(c.item));
  const rooms = { up: Math.max(0, ...lifts.map((l) => l.up)), down: Math.max(0, ...lifts.map((l) => l.down)), ties: copies.some((c) => c.both > 0) };
  const R = model.whole ? wholeLayout(box, k, rooms) : coveLayout(box, k, rooms);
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
  } else html.push(`<span class="cv-words" style="left:${f1(box.x)}px;top:${f1(R.words.y)}px">${esc(model.title ?? '')} · ${model.waits && !fr.used && !fr.given ? '…' : `${bytesShown(fr.used)} / ${bytesShown(fr.given)}${model.waits ? ' …' : ''}`}${fr.total != null ? ` · ${bytesShown(fr.total)}` : ''} · ${esc(span)}</span>`); // … = a server has yet to say (01.01.)
  // the line: what the window shows
  html.push(`<div class="cv-line" data-role="cove" style="left:${f1(box.x)}px;top:${f1(Math.min(R.ways.y, R.line.y) - (R.down ? 0 : 0))}px;width:${f1(box.w)}px;height:${f1(R.down ? R.ways.y + R.ways.h - R.line.y : R.line.y + R.line.h - R.ways.y)}px"></div>`);
  const at = new Map();
  let slivers = '', sliverFill = '';
  const stubs = [];
  const many = i1 - i0 > 400, kappa = model.whole || model.items?.some((x) => x.touched || x.out || x.in) ? kappaOf(model.items ?? [], (x) => Math.max(0, (x.given ?? x.used ?? 0) * scale - 3 * k - 8), k) : 0; // one width scale for every card: px per byte moved
  for (let i = i0; i < i1; i++) {
    const c = line.cards[i], px = box.x + c.x * scale - x0, pw = c.w * scale, item = c.item;
    const left = Math.max(box.x, px), right = Math.min(box.x + box.w, px + pw);
    if (right <= left) continue;
    at.set(item.id, { x: (left + right) / 2, label: item.label ?? '' });
    const share = item.given > 0 ? Math.min(1, usedAt(item, end) / item.given) : 1, fh = (R.line.h - 4 * k) * share;
    if (pw < 14 * k || many) { // pushed together: a sliver
      slivers += `M${f1(left)} ${f1(R.line.y)}h${f1(Math.max(0.6, right - left - 0.6))}v${f1(R.line.h)}h${f1(-Math.max(0.6, right - left - 0.6))}z`;
      if (fh > 0) sliverFill += `M${f1(left)} ${f1(R.line.y)}h${f1(Math.max(0.6, right - left - 0.6))}v${f1(fh)}h${f1(-Math.max(0.6, right - left - 0.6))}z`;
    } else {
      const cw = right - left - 3 * k;
      if (cw > 40 * k) stubs.push({ i, item, left, cw });
      const name = item.label; // in the whole too: only the name of its cluster
      // a card too narrow for the one scale draws at its own, smaller: everything of it stays inside it (06.12.)
      // the line: a card wide enough (zoomed in, alone) shows its pieces as in the whole (07.12., user: „kann ich beim Zoom drüber wischen noch die konkreten Zahlen sehen“)
      const detail = model.whole || (cw >= 180 * k && (item.touched || item.out || item.in));
      // one scale in every card (12.12.): a card too small for it draws ten times smaller per step, a notch per step
      const own = detail ? fitOne(item, Math.max(0, cw - 8), k) : 0, steps = detail && Number.isFinite(kappa) && kappa > 0 && own < kappa ? Math.min(9, Math.ceil(Math.log10(kappa / own) - 1e-9)) : 0, kI = detail ? (Number.isFinite(kappa) && kappa > 0 ? kappa / 10 ** steps : own) : 0;
      const P = detail ? pieces(item, cw, R.line.h, k, fh, kI, i, steps, R.caps) : null, D = model.whole ? dotsOf(item, cw, R.line.h, k, fh) : null;
      if (P?.outside?.length) above.push(`<g transform="translate(${f1(left + 4)} ${f1(R.line.y)})">${P.outside.map((o) => o.svg).join('')}</g>`); // what stands over and under the card (07.12. · 12.12.)
      if (D) { // the whole: under the card a bar as long as the out and one as long as the in moved – from them the flow diagram begins (06.12., user: „jeweils ganz unten als Linie, von wo aus dann das Flussdiagramm startet“)
        // out ends where the mint column begins, in begins there – earlier by what came onto what lay there: where both lie, that much of
        // the in was there already (12.12., user: „die Überschneidung der beiden Balken soll anzeigen, wie viel von dem in bereits da gewesen ist“)
        const base = R.ways.y, lh = 3 * k, B = P?.base ?? { J: D.mid, outW: (item.out ?? 0) * kI, overW: 0, inW: (item.in ?? 0) * kI, dotsOut: [], dotsIn: [], out: '', in: '', over: '' };
        const J = left + 4 + B.J, xo = J - B.outW, xi = J - B.overW, ov = Math.min(B.overW, B.inW), said = (text) => (text ? ` data-num="${esc(text)}"` : ''), told = (text) => (text ? `<title>${esc(text)}</title>` : '');
        if (B.outW > 0.3) above.push(`<rect class="cv-base out"${said(B.out)} x="${f1(xo)}" y="${f1(base)}" width="${f1(B.outW)}" height="${f1(lh)}">${told(B.out)}</rect>`);
        if (B.inW - ov > 0.3) above.push(`<rect class="cv-base in"${said(B.in)} x="${f1(J)}" y="${f1(base)}" width="${f1(B.inW - ov)}" height="${f1(lh)}">${told(B.in)}</rect>`);
        if (ov > 0.3) above.push(`<rect class="cv-base in over"${said(B.over)} x="${f1(xi)}" y="${f1(base)}" width="${f1(ov)}" height="${f1(lh / 2)}">${told(B.over)}</rect>`); // over the out: half as high, both show
        for (const [xs, c] of [[B.dotsOut, 'out'], [B.dotsIn, 'in']]) for (const x of xs) above.push(`<circle class="cv-dot ${c}" cx="${f1(left + 4 + x)}" cy="${f1(base + lh / 2)}" r="${f1(1.1 * k)}"/>`); // the points of its bands, summed up (12.12., user: „bei gesamt wird das kumuliert“)
        Object.assign(at.get(item.id), { out: { x0: xo, end: J, y: base + lh, kappa: kI, off: 0 }, in: { x0: xi, end: xi + B.inW, y: base + lh, kappa: kI, off: 0 } });
        // over the card a thin bar over all that stands there: from it the flow diagram of what lies at both ends (12.12.)
        for (const [side, cls, name] of [['out', 'out copied', 'upOut'], ['in', 'in here', 'upIn']]) {
          const s = P?.port?.[side]; if (!s || !(s[1] - s[0] > 0.3) || !tied.has(`${side} ${item.id}`)) continue;
          const y = R.line.y + P.port.y;
          above.push(`<rect class="cv-base ${cls}" x="${f1(left + 4 + s[0])}" y="${f1(y)}" width="${f1(s[1] - s[0])}" height="${f1(2 * k)}"/>`);
          at.get(item.id)[name] = { x0: left + 4 + s[0], end: left + 4 + s[1], y, kappa: kI, off: 0 };
        }
      } // the whole: from below the flow diagram – a band as wide as its bytes, in the same scale
      // a card of the line that is too narrow for its pieces, or nothing flowed (01.01., user: „wieviel wo gespeichert“): what it holds on the fill's line, its fjord given below right
      const holds = usedAt(item, end), plain = !P && cw >= 46 * k && (holds > 0 || item.given > 0), said6 = `${item.label ?? ''} · ${bytesShown(holds)}${item.given > 0 ? ` of ${bytesShown(item.given)}` : ''}`;
      const held = plain ? `<em class="cv-held" data-num="${esc(said6)}" style="top:${f1(Math.min(Math.max(fh + 4 * k, 18 * k), R.line.h - 32 * k))}px">${esc(bytesShown(holds))}</em>${item.given > 0 && cw >= 62 * k ? `<em class="cv-held room">${esc(bytesShown(item.given))}</em>` : ''}` : '';
      html.push(`<div class="cv-card${item.me ? ' me' : ''}${item.rests ? ' rests' : ''}" data-role="cove:card:${i}" style="left:${f1(left)}px;top:${f1(R.line.y)}px;width:${f1(cw)}px;height:${f1(R.line.h)}px">`
        + `${P ? P.under : ''}<i class="cv-fill" style="height:${f1(P?.steps ? 0 : fh)}px"></i>${P ? P.over : ''}${cw > 28 * k && name ? `<b class="cv-name">${esc(cut(name, Math.floor(cw / (7 * k))))}</b>` : ''}${held}</div>`);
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
    if (R.down && at.get(a).out && at.get(b).in) { // the whole: a band, as in a flow diagram – as wide as its bytes, at both ends
      /** A band from A0 to B0, each end at most as wide as its bar has left · sgn 1 = under the cards, -1 = over them → the widths drawn */
      const band = (A0, B0, n, sgn, room, said, went = false) => {
        const xa = A0.x0 + A0.off, xb = B0.x0 + B0.off, wa = Math.min(Math.max(1, n * A0.kappa), A0.end - xa), wb = Math.min(Math.max(1, n * B0.kappa), B0.end - xb);
        if (!(wa > 0.3) || !(wb > 0.3)) return null;
        A0.off += wa; B0.off += wb;
        const dip = sgn * Math.min(room, 14 * k + Math.abs(xb - xa) * 0.35), y0 = A0.y, y1 = B0.y, thin = (w) => dip - sgn * Math.min(w, Math.abs(dip) - 2 * k);
        above.push(`<path class="cv-band copy${sgn < 0 ? ' both' : went ? ' went' : ''}" data-role="cove:way" data-num="${esc(said)}" d="M${f1(xa)} ${f1(y0)}C${f1(xa)} ${f1(y0 + dip)} ${f1(xb)} ${f1(y1 + dip)} ${f1(xb)} ${f1(y1)}L${f1(xb + wb)} ${f1(y1)}C${f1(xb + wb)} ${f1(y1 + thin(wb))} ${f1(xa + wa)} ${f1(y0 + thin(wa))} ${f1(xa + wa)} ${f1(y0)}Z"><title>${esc(said)}</title></path>`);
        return [wa, wb];
      };
      // what of a copy lies at both ends now: over the cards, from what stands over the one to what stands over the other · what it takes there
      // leaves the bars below alone (12.12., user: „verbinde bei in und out oben und unten Sankey-Diagramme“)
      const names = `${at.get(a).label} → ${at.get(b).label}`, A = at.get(a), B = at.get(b);
      let twice = Math.min(bytes, both.get(key) ?? 0);
      const drawn = twice > 0 && A.upOut && B.upIn ? band(A.upOut, B.upIn, twice, -1, Math.max(8 * k, R.ties?.h ?? 0), `${names} · ${bytesShown(twice)} copied · lies at both`) : null;
      if (drawn) { A.out.end -= Math.min(drawn[0], A.out.end - A.out.x0); B.in.end -= Math.min(drawn[1], B.in.end - B.in.x0); } else twice = 0;
      if (bytes - twice > 0) band(A.out, B.in, bytes - twice, 1, R.ways.h - 6 * k, `${names} · ${bytesShown(bytes - twice)}${both.has(key) ? ' copied · moved on' : ''}`, both.has(key));
      continue;
    }
    const xa = at.get(a).x, xb = at.get(b).x, y = R.line.y - 2 * k, rise = Math.min(R.ways.h - 6 * k, 14 * k + Math.abs(xb - xa) * 0.35);
    above.push(`<path class="cv-way" data-role="cove:way" style="stroke-width:${sw}px" d="M${f1(xa)} ${f1(y)}C${f1(xa)} ${f1(y - rise)} ${f1(xb)} ${f1(y - rise)} ${f1(xb)} ${f1(y)}"/>`);
    above.push(`<circle class="cv-way-end" cx="${f1(xb)}" cy="${f1(y)}" r="${f1(3 * k)}"/>`);
  }
  // the ends: what of a stream lies on this card, where the other end is outside the window or outside the line
  const mostEnd = Math.max(1, flows.most);
  for (const { i, item, left, cw } of stubs) {
    const ends = stubsOf(item.id, model.entries ?? [], within).filter((e) => !at.has(e.other));
    ends.slice(0, Math.max(1, Math.floor(cw / (46 * k)))).forEach((e, n, all) => {
      const out = e.out >= e.in, bytes = out ? e.out : e.in, from = at.get(item.id)?.[out ? 'out' : 'in'];
      if (R.down && from?.kappa) { // the whole: from its bars straight down, what went there and what came from there – each as wide as its bytes, at most
        // what its bar has left: a copy's reads and writes are its way already (12.12.: both directions)
        const ly = R.ways.y + 16 * k + (n % 3) * 18 * k, name = e.other === 'me' ? model.me ?? 'me' : e.whose || model.names?.get?.(e.other) || e.other.replace(/^q:/, '').replace(/^https?:\/\/([^/]+).*$/, '$1');
        let x1 = Infinity, x2 = -Infinity;
        for (const [side, n1, said] of [['out', e.out, 'to'], ['in', e.in, 'from']]) {
          const bar = at.get(item.id)[side]; if (!(n1 > 0) || !bar?.kappa) continue;
          const xa = bar.x0 + bar.off, wa = Math.max(1.5, Math.min(n1 * bar.kappa, bar.end - xa)), num = `${at.get(item.id).label} ${said} ${name} · ${bytesShown(n1)}`;
          bar.off += wa; x1 = Math.min(x1, xa); x2 = Math.max(x2, xa + wa);
          above.push(`<rect class="cv-band ${side}" data-num="${esc(num)}" x="${f1(xa)}" y="${f1(bar.y)}" width="${f1(wa)}" height="${f1(ly - bar.y)}"><title>${esc(num)}</title></rect>`);
        }
        html.push(`<span class="cv-end-name ${out ? 'out' : 'in'} below" data-role="cove:end:${i}:${encodeURIComponent(e.other)}" style="left:${f1((x1 + x2) / 2)}px;top:${f1(ly)}px">${esc(cut(name, 9))}</span>`);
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
