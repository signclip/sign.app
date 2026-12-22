// layout.js — where everything sits on the screen, as numbers only (no DOM): the take window with its three arcs,
// the button on the line, the context rows, Similar and the sharing menu.
//
// Purpose:   one point for every position, so the drawing (paint.js) and the touches (touch.js) agree. The take window
//            has a form (form.js, 20.11.: circle · ellipse · rounded rectangle · rectangle, any aspect), as large as
//            the screen allows for it; around it, by degrees (0° = top, clockwise, as in the version until 16.11.):
//              line   −60…60   through the button (top), the takes of the line left and right of it
//              audio   60…140  right · context 140…220 bottom · visual 220…300 left (21.11.: no photo dot – ← on the ready button)
//            Older lines are small arcs under the line (between line and window), newest first.
//            Similar (21.11.): upright = above the take, wide = beside it; the take keeps its size at the bottom and
//            Similar the rest (similarShare: ≥ 1/φ³ = 23.6 %; phone 40 / 60 %) · single = both windows one
//            size · full = the lagoon down to the button; the arcs glide to the screen's edges (fullOf). The keyboard lifts the whole take until its typing row is visible.
// Depends:   nothing
// Test:      tests/ui.test.mjs
//            size.between (01.12.): { left, right } – the open rails of Similar's letters and date; the take fits between them.
// Limits:    drawn for a 390 px phone, scaled by k = min(long side / 760, short side / 390) (the same upright and
//            across, 20.11.); ≤ 3 older lines drawn (more = "+n" mark);
//            ≤ 9 takes visible on the line at once (4 left, 4 right of the button), the rest scroll in.

import { fit, edge, curve, pathOf, along, cover, exponent, clampAspect, inside } from './form.js';

export const ARCS = Object.freeze({ line: [-60, 60], a: [60, 140], x: [140, 220], v: [220, 300] });
export const PHI = (1 + Math.sqrt(5)) / 2;
export const GAP = 3; // degrees left free between two arcs
export const LINE_SIDE = 4; // takes shown on each side of the button
/** The older lines between the button and the window (27.11., user): a row each, 44 px apart, at most 4 at once (more by scrolling), the window keeps ≥ 60 % of its size. */
export const STACK = Object.freeze({ row: 44, most: 4, keep: 0.6 });
export const OLD_LINES = 3;

const rad = (deg) => (deg * Math.PI) / 180;
/** A point at angle deg (0 = top, clockwise) and radius r around (cx, cy). */
export const polar = (cx, cy, r, deg) => [cx + r * Math.sin(rad(deg)), cy - r * Math.cos(rad(deg))];

/** An SVG arc path from deg a to deg b at radius r. */
export function arcPath(cx, cy, r, a, b) {
  const [x0, y0] = polar(cx, cy, r, a), [x1, y1] = polar(cx, cy, r, b);
  return `M${x0.toFixed(1)} ${y0.toFixed(1)}A${r.toFixed(1)} ${r.toFixed(1)} 0 ${Math.abs(b - a) > 180 ? 1 : 0} 1 ${x1.toFixed(1)} ${y1.toFixed(1)}`;
}

/** Is the screen wide enough to put Similar beside the take (tablet across, desktop)? */
export const isWide = ({ w, h }) => w >= 700 && w > h * 1.15;
/** A tablet: its short side at least this many px (an iPad mini upright 744, a phone across ≈ 390–430). */
export const TABLET = 600;
/**
 * The button's radius (13.12., user: „Maybee auch den Button auf Tablet etwas kleiner“): 31 px × k on a phone; above
 * k = 1.2 it grows at half the pace – a tablet upright (k ≈ 1.55) 43 px instead of 48, across (k ≈ 1.8) 47 instead of 56.
 */
export const buttonR = (k) => 31 * (k <= 1.2 ? k : 1.2 + (k - 1.2) * 0.55);

/** Similar's selection views at its top (paint-similar.js): px at k = 1. */
export const HEAD = 12; // 21.11.: the row of signs went (zoom zones, similar-zoom.js); a grip is left at the top
/**
 * Similar beside the take (21.11., user): t = the share of the screen (height; on a wide screen: width) the take needs
 * at the size it has alone. The take keeps that size and Similar gets the rest – on a 390 × 844 phone 40 / 60 %, near
 * the golden section (38.2 / 61.8 %); a flat window leaves Similar more. Never less than the next golden step
 * (1/φ³ = 23.6 %): only below that the take gets smaller (a tablet upright).
 */
export function similarShare(t) {
  return Math.max(1 / PHI ** 3, 1 - t);
}

/**
 * The take. size { w, h, keyboard (px covered at the bottom) } · similar: 'closed' | 'many' | 'single' | 'full' ·
 * form { round 0…1, aspect } · picture: the aspect of what the window shows (camera 1:1, a take, a wavelet).
 * → { k, cx, cy, rx, ry, R (= ry), n, button: { x, y, r }, lineOff, nowOff, queueY, lift, scale, media,
 *     similarBox, singleBox, single (the result's form in the single view) }
 */
/**
 * The take's layout, and where what reaches down from the top ends (the letters' and the date's rails): bottom = as far as
 * they reach with the keyboard open, so that under them the row of the context runs the full width (02.12., user: „die
 * Leisten maximal so lang wie wenn die Tastatur ausgeklappt ist, darunter die Schachtelung für context in der vollen
 * Breite“; before, 30.11.: down to the screen's edge). The keyboard: as it is now, else as high as it was last seen
 * (size.keyboardSeen), else KEYBOARD_GUESS of the screen's height. Above it the row of the context (#row, look.css: 64 px
 * high, the full width): while typing its chips (30 px) end CHIP_GAP above the keyboard – the room two chips of the row
 * leave between them (18.12., user: „Den Abstand den die Chips zwischeneinander haben sollen sie auch nach unten zum
 * Bildschirmrand haben“; before, 26 px from the row's middle: 11 px) – so its middle sits ROW_LIFT = 15 + 18 = 33 px above
 * it; the rails end ROW_GAP = 4 px above the row. CSS px whatever k is, as the row and its chips.
 */
export const CHIP_GAP = 18; // look.css #row: a chip's margin 2 px, the gap behind a take 14 px, the next chip's 2 px
/**
 * The letters' and the date's rail (18.12., user: „Am iPad … ein leicht transparenter Rand an Leiste wie diffuser Übergang“ ·
 * „Leisten so weit wie geht an Rand“): exactly as wide as their sign – 30 CSS px and the rail's edge of 1.5 px each side, on
 * every screen – so the sign is the rail's rounded top; they stand RAIL_EDGE × k from the screen's edge, past the lagoon's margin.
 */
export const RAIL_W = 33, RAIL_EDGE = 4;
/** Where the letters' and the date's rails stand, left and right of Similar's box: [x0, x1] each. */
export function railSides(box, k = 1) {
  const out = Math.max(0, box.x - RAIL_EDGE * k);
  return { left: [box.x - out, box.x - out + RAIL_W], right: [box.x + box.w + out - RAIL_W, box.x + box.w + out] };
}
/** Where who's rail ends (22.12., user: „soll den Button berührt“): at the upper edge of the button's ring; null = the button stands beside Similar. */
export const railFoot = (L) => (L.button && L.similarBox && !L.wide ? L.button.y - L.button.r * RAIL_TOUCH : null);
const RAIL_GAP = 24, RAIL_TOUCH = 1.16; // what the single view gives the rail · the button's ring in sand lies 16 % outside it
/** Who's rail: how high it is, and how far inside Similar's box it stands, px at k = 1 (similar-view.js RAIL). */
export const RAIL_H = 34, RAIL_SIDE = 8;
/** Who's rail over the lagoon in many, no other rail open: its lower edge touches the button – Similar beside the take: at the lagoon's lower edge. → { x, y, w, h } */
export const whoRailBox = (L) => ({ x: L.similarBox.x + RAIL_SIDE * L.k, y: (railFoot(L) ?? L.similarBox.y + L.similarBox.h - RAIL_SIDE * L.k) - RAIL_H * L.k, w: L.similarBox.w - 2 * RAIL_SIDE * L.k, h: RAIL_H * L.k });

/**
 * How far down each rail may reach (18.12., user: „Die Leisten können weiter nach unten gehen“): past the lagoon, down beside
 * the take to just above the first thing of the take beside it – the line with its takes (≈ 22 px round), a strand's arc with
 * its stroke – 8 px clear; at most L.bottom, where they end with the keyboard open (the row under them the full width,
 * 02.12.). Measured on the take's outline every 3°. L: takeLayout · → { left, right } (y) or null without Similar
 */
export function railFloor(L) {
  const box = L?.similarBox;
  if (!box || L.full) return null;
  const k = L.k ?? 1, s = L.scale || 1, F = { cx: L.cx, cy: L.cy, rx: L.rx, ry: L.ry, n: L.n }, pts = [];
  for (let d = -180; d < 180; d += 3) pts.push(edge(F, d, d >= -90 && d <= 90 ? (L.lineOff ?? 0) + 24 * k * s : 13 * k * s)); // the line and its takes above, the strands' arcs below
  const floor = ([x0, x1]) => { const ys = pts.filter(([x]) => x >= x0 - 4 * k && x <= x1 + 4 * k).map(([, y]) => y); return Math.max(box.y + box.h, Math.min(L.bottom ?? Infinity, ys.length ? Math.min(...ys) - 8 * k : Infinity)); };
  const sides = railSides(box, k);
  return { left: floor(sides.left), right: floor(sides.right) };
}
export const KEYBOARD_GUESS = 0.4, ROW_HEIGHT = 64, ROW_LIFT = 15 + CHIP_GAP, ROW_GAP = 4; // a phone upright: 0.4 × 844 ≈ 338 px, iOS and Gboard ≈ 290–340 px with their suggestions
export function takeLayout(size, similar = 'closed', form = { round: 1, aspect: 1 }, picture = 1, full = similar === 'full' ? 1 : 0) {
  const L = takeLayoutOf(size, similar, form, picture, full), h = size.h ?? 0;
  const keyboard = size.keyboard || size.keyboardSeen || Math.round(KEYBOARD_GUESS * h);
  return { ...L, bottom: h - keyboard - ROW_LIFT - ROW_HEIGHT / 2 - ROW_GAP }; // #row is 64 CSS px whatever k is
}
function takeLayoutOf(size, similar = 'closed', form = { round: 1, aspect: 1 }, picture = 1, full = similar === 'full' ? 1 : 0) {
  if (full > 0) return fullOf(size, similar === 'full' ? 'many' : similar, form, picture, Math.min(1, full));
  const { w, h, keyboard = 0 } = size;
  const k = Math.min(Math.max(w, h) / 760, Math.min(w, h) / 390);
  const ring = 42 * k; // the button's radius with its ring
  const room = { w: w - 2 * Math.max(25 * k, 14, size.pad ?? 0), h: h - 1.8 * ring - 76 * k - 12 }; // the line's ends (clear of a phone's notch across, safe.js), the button above, the row below
  // the lines stacked between the button and the window (27.11., user): as many rows as there are older lines, at most
  // STACK.most, and only as many as leave the window ≥ 60 % of its size; t = on the way (0…1)
  const want = similar === 'closed' ? size.stack ?? null : null;
  const fitRows = Math.max(0, Math.floor((room.h - STACK.keep * Math.min(room.w, room.h)) / (STACK.row * k)));
  let stackRows = want ? Math.min(want.rows ?? 0, STACK.most, fitRows) : 0, stack = stackRows * STACK.row * k * Math.max(0, Math.min(1, want?.t ?? 1));
  room.h -= stack;
  const { rx: rx0, ry: ry0 } = fit(room, form.aspect);
  const wide = isWide({ w, h });
  const S = Math.min(room.w, room.h); // the 1:1 window: no form is larger, one side may be narrower (20.11.)
  const top = 1.8 * ring + 6 + stack, below = 76 * k + 12, side = (w - room.w) / 2; // the button above the window (and the stacked lines), the row under it, the line's ends
  let cx = w / 2, cy = top + S / 2 + Math.max(0, (room.h - S) / 2), scale = 1, similarBox = null, singleBox = null, single = null, manyBase = h;
  if (similar === 'many' || similar === 'single') {
    // 21.11. (user): the take keeps the size it has alone, at the very bottom with its row; Similar gets the rest, at
    // least 23.6 % (similarShare). Double: both windows the same size, as large as both fit.
    const n = exponent(form.round ?? 1);
    if (similar === 'many') {
      // the keyboard is up under the open lagoon (29.11., user: the results lay on the take window): the take and the
      // lagoon share what is left above it as they share the whole screen – the lagoon keeps its 23.6 %, the take gets
      // smaller; hv = the height that ends where the typing row sits on the keyboard
      const hv = keyboard && !wide ? h - Math.max(0, keyboard - 16 * k - 12) : h;
      const share = similarShare((wide ? 2 * rx0 + 2 * side : top + 2 * ry0 + below) / (wide ? w : hv));
      scale = Math.min(1, wide ? ((1 - share) * w - 2 * side) / (2 * rx0) : ((1 - share) * hv - 6 - below) / (1.8 * ring + 2 * ry0));
      const under = !wide ? size.stack ?? null : null; // the stacked lines under the open lagoon (27.11., user: chosen by its rails): the take gets smaller, ≥ 60 %
      if (under?.rows) {
        const per = STACK.row * k, alone = scale, fits = (r) => ((1 - share) * h - 6 - below - r * per) / (1.8 * ring + 2 * ry0) >= STACK.keep * alone;
        let r = Math.min(under.rows, STACK.most);
        while (r > 0 && !fits(r)) r--;
        stackRows = r; stack = r * per * Math.max(0, Math.min(1, under.t ?? 1));
        scale = Math.min(1, ((1 - share) * h - 6 - below - stack) / (1.8 * ring + 2 * ry0));
      }
      if (wide) { cx = share * w + ((1 - share) * w) / 2; similarBox = { x: 12 * k, y: 10 * k, w: share * w - 24 * k, h: h - keyboard - 20 * k }; } // beside the take: down to the keyboard
      else {
        similarBox = { x: 8 * k, y: 10 * k, w: w - 16 * k, h: share * hv - 18 * k };
        // the letters' and the date's rails reach down over the take (01.12., user: „wenn Datums- und Anfangsbuchstaben-
        // Leiste geöffnet, soll sich das take-Fenster mit den Bögen dazwischen passen, statt dass die Leisten überlagern“):
        // the window with its arcs (≈ 0.9 ring on each side) fits between them, centred there, smaller if it must
        const b = null; // 06.12. (user: „soll unten das takefenster genauso groß bleiben“): the rails end above the take, the take keeps its size – size.between no longer shrinks it
        if (b && b.right > b.left) {
          const fitScale = (b.right - b.left) / (2 * rx0 + 2 * (0.8 * ring + 24 * k)); // the arcs shrink with the window; outermost: the line (0.8 ring) and its band when marked (± 15 + 9 px) – 02.12., user: it was cut by the rails
          scale = Math.max(0.3, Math.min(scale, fitScale));
          cx = (b.left + b.right) / 2;
        }
      }
      if (hv < h) { manyBase = hv; }
    } else if (wide) { // side by side at the same height: the single left, the take right
      const gap = 16 * k;
      scale = Math.min(1, (w - 26 * k - gap - 2 * side) / (4 * rx0), (h - 10 * k - HEAD * k - below) / (2 * ry0)); // 26 px left: the single's own arcs
      const left = 26 * k + Math.max(0, w - 26 * k - (4 * rx0 * scale + gap + 2 * side)) / 2;
      cx = left + 3 * rx0 * scale + gap + side;
      single = { cx: left + rx0 * scale, cy: h - below - ry0 * scale, rx: rx0 * scale, ry: ry0 * scale, n };
      similarBox = { x: 12 * k, y: 10 * k, w: cx - rx0 * scale - side - 20 * k, h: h - 20 * k };
    } else { // one above the other: the single under Similar's selection views, the take under it
      const gap = (14 + (size.rail ? RAIL_GAP : 0)) * k; // who's rail stands between the single and the button (22.12.)
      scale = Math.min(1, (h - 10 * k - HEAD * k - gap - 6 - below) / (4 * ry0 + 1.8 * ring));
      single = { cx: w / 2, cy: 10 * k + HEAD * k + ry0 * scale, rx: rx0 * scale, ry: ry0 * scale, n };
      similarBox = { x: 8 * k, y: 10 * k, w: w - 16 * k, h: HEAD * k + 2 * ry0 * scale };
    }
    cy = manyBase - below - ry0 * scale; // the window's lower edge where it is alone at the most (the row under it)
    if (single) singleBox = { x: single.cx - single.rx, y: single.cy - single.ry, w: 2 * single.rx, h: 2 * single.ry };
  }
  if (keyboard && scale === 1) { // the keyboard is up – 18.12. (user: „Das takefenster soll wenn möglich genauso groß bleiben wenn sich die Tastatur hochschiebt“): the take keeps its size and is pushed up as one, what does not fit goes over the top edge; only when not even the window's lower half with its row fits above the keyboard does it get smaller (before, 17.11.: smaller as soon as the button no longer fitted)
    const under = 34 * k + ROW_LIFT, room2 = h - keyboard; // from the window's lower edge to the keyboard: the row's middle 34 px under it, then ROW_LIFT
    if (ry0 + under > room2) scale = Math.max(0.4, (room2 - under) / ry0);
  }
  const s = scale || 1, rx = rx0 * scale, ry = ry0 * scale, n = exponent(form.round);
  const queueY0 = cy + ry + 34 * k;
  const lift = keyboard ? Math.max(0, queueY0 + ROW_LIFT - (h - keyboard)) : 0; // the typing row sits right above the keyboard, its chips CHIP_GAP above it
  const F = { cx, cy: cy - lift, rx, ry, n };
  const lineOff = ring * 0.8 * s; // through the button: it overlaps the window a little (08.11.)
  const [bx, by] = edge(F, 0, lineOff);
  // the lagoon ends above the button (02.12., user: with Similar open and the keyboard up the lagoon lay on the take): its box
  // never reaches below the button's top less 6 px, whatever the keyboard and the rails did to the take
  if (similar === 'many' && !wide && similarBox) similarBox = { ...similarBox, h: Math.max(40 * k, Math.min(similarBox.h, by - stack - buttonR(k) * s - 6 * k - similarBox.y)) };
  return { k, cx, cy: F.cy, rx, ry, R: ry, n, aspect: clampAspect(form.aspect), round: form.round ?? 1, ring: ring * s, scale, wide, lift,
    button: { x: bx, y: by - stack, r: buttonR(k) * s }, lineOff, stack, stackRows, lineDy: -stack,
    nowOff: -24 * k * s, queueY: queueY0 - lift, media: cover(F, picture), similarBox, singleBox, single,
    // Similar beside the take (13.12., user: „Querformat achte darauf das Context der geschrieben wird unterhalb des
    // take-fensters sichtbar ist gerade mittig des gesamten Bildschirm positioniert“): the row under the take's column only
    row: wide && similarBox && (similar === 'many' || similar === 'single') ? rowUnder(cx, similarBox.x + similarBox.w + 8 * k, w, k) : null };
}

/** The row centred under the take's middle cx, from x0 (where Similar ends) to the screen's edge w at the most: { x, w }. */
const rowUnder = (cx, x0, w, k) => { const half = Math.max(60 * k, Math.min(cx - x0, w - cx)); return { x: cx - half, w: 2 * half }; };
const lerp = (a, b, t) => a + (b - a) * t;
const lengthOf = (pts) => pts.slice(1).reduce((n, p, i) => n + Math.hypot(p[0] - pts[i][0], p[1] - pts[i][1]), 0);
const segment = ([x0, y0], [x1, y1], n) => Array.from({ length: n + 1 }, (_, i) => [lerp(x0, x1, i / n), lerp(y0, y1, i / n)]);
const ARC_STEPS = 40;

/**
 * A point on the frame the arcs hug in Similar full: s px along it from the middle of its bottom, + to the right and up,
 * − to the left and up; rounded corners of radius rc. f: { left, right, bottom, rc }
 */
function onFrame(f, s) {
  const side = s < 0 ? -1 : 1, d = Math.abs(s), cx = (f.left + f.right) / 2, half = Math.max(0, (f.right - f.left) / 2 - f.rc), q = (Math.PI * f.rc) / 2;
  if (d <= half) return [cx + side * d, f.bottom];
  if (d <= half + q) { const a = (d - half) / f.rc; return [cx + side * (half + f.rc * Math.sin(a)), f.bottom - f.rc * (1 - Math.cos(a))]; }
  return [cx + side * (half + f.rc), f.bottom - f.rc - (d - half - q)];
}
const frameRun = (f, s0, s1, n) => Array.from({ length: n + 1 }, (_, i) => onFrame(f, s0 + ((s1 - s0) * i) / n));

/**
 * Similar full (21.11., user): the button slides down, the window goes, the words of the take now stay between, the
 * context arc lies straight under them; the picture and sound arcs stay as close to its ends as at the window and hug
 * the screen's edge – as far from it as the window's arcs are, so the sound level still shows; each arc as long as at
 * the window. Under the context arc the row, lifted above the keyboard while typing. Across (phone and tablet) the
 * lagoon lies beside, the take's things in a column on the right – on a phone. A tablet across (13.12., user: „Date Leiste
 * ganz rechts … die Strand leisten ganz nach unten gebogen … visuell Strand Context Strand und audio Strand auf der
 * horizontalen unten darüber noch Button auf Line“): the lagoon the full width above, so the date's rail stands at the
 * screen's right edge; the three arcs lie straight in one row along the bottom – picture · context · sound, each as long
 * as at the window, all shortened alike where the width is short – the words and the button on the line above them.
 * t 0…1 = how far it slid from the layout `from`.
 */
function fullOf(size, from, form, picture, t) {
  const { w, h, keyboard = 0 } = size, L0 = takeLayout(size, from, form, picture), k = L0.k, s0 = L0.scale || 1;
  const off = 7 * k * s0, base = keyboard ? h - keyboard + 6 * k : h;
  const arcs0 = Object.fromEntries(['v', 'x', 'a'].map((kd) => [kd, curve(L0, ARCS[kd][0] + GAP, ARCS[kd][1] - GAP, off, ARC_STEPS)]));
  const lx = lengthOf(arcs0.x), lv = lengthOf(arcs0.v), la = lengthOf(arcs0.a), g = lengthOf(curve(L0, ARCS.x[0] - GAP, ARCS.x[0] + GAP, off, 6));
  const flat = L0.wide && Math.min(w, h) >= TABLET; // a tablet across: everything of the take in one band at the bottom
  const beside = L0.wide && !flat; // a phone across: the lagoon beside, the take's column on the right
  const m = flat ? 16 * k : Math.max(10 * k, w - (L0.cx + L0.rx + off)), rc = flat ? 0 : 36 * k; // as far from the screen's edge as the window's arcs
  const colW = beside ? Math.min(w / 2, lx + 2 * g + 2 * rc + 2 * m + 24 * k) : w, colX = w - colW, cx = colX + colW / 2;
  const rowY = base - 30 * k, xY = rowY - 30 * k, wordsY = xY - 26 * k, buttonY = wordsY - 46 * k; // the row's middle line, the context arc, the words, the button – nearer the strands (13.12., user: „In similar vollbild soll der Button mit Line näher unten an den Strands sein“; before 58 px)
  const frame = { left: colX + m, right: w - m, bottom: xY, rc };
  const f = flat ? Math.min(1, (frame.right - frame.left) / (lv + lx + la + 2 * g) ) : 1; // flat: all three fit the width, shortened alike
  const a0 = f * (lx / 2 + g), a1 = f * (lx / 2 + g + la), v0 = f * (lx / 2 + g), v1 = f * (lx / 2 + g + lv), x0 = f * (lx / 2);
  const target = {
    a: frameRun(frame, a1, a0, ARC_STEPS), // 60° → 140°: from up the right side down to the bottom (flat: along it from the right)
    x: frameRun(frame, x0, -x0, ARC_STEPS), // 140° → 220°: right to left
    v: frameRun(frame, -v0, -v1, ARC_STEPS), // 220° → 300°: from the bottom up the left side (flat: along it to the left)
  };
  const arcs = Object.fromEntries(['v', 'x', 'a'].map((kd) => [kd, arcs0[kd].map(([x, y], i) => [lerp(x, target[kd][i][0], t), lerp(y, target[kd][i][1], t)])]));
  const ry1 = 30 * k, F1 = { cx, cy: wordsY - 6 * k, rx: colW / 2 - m, ry: ry1, n: 12 };
  const F = { cx: lerp(L0.cx, F1.cx, t), cy: lerp(L0.cy, F1.cy, t), rx: lerp(L0.rx, F1.rx, t), ry: lerp(L0.ry, F1.ry, t), n: lerp(L0.n, F1.n, t) };
  const lineOff = lerp(L0.lineOff, F1.cy - ry1 - buttonY, t); // = 22 px: the button on the flat window's top
  const [bx, by] = edge(F, 0, lineOff), r = lerp(L0.button.r, buttonR(k), t);
  const box1 = beside ? { x: 12 * k, y: 10 * k, w: colX - 12 * k, h: h - 20 * k } : { x: 22 * k, y: 10 * k, w: w - 44 * k, h: Math.max(60 * k, buttonY - 42 * k - 18 * k) };
  const b0 = L0.similarBox ?? { x: box1.x, y: box1.y, w: box1.w, h: 0 };
  const similarBox = { x: lerp(b0.x, box1.x, t), y: lerp(b0.y, box1.y, t), w: lerp(b0.w, box1.w, t), h: lerp(b0.h, box1.h, t) };
  return { ...L0, ...F, R: F.ry, scale: s0, full: t, arcs, lineOff, button: { x: bx, y: by, r }, nowOff: lerp(L0.nowOff, -24 * k, t),
    queueY: lerp(L0.queueY, rowY, t), row: beside ? { x: colX, w: colW } : null, lift: 0, similarBox, singleBox: null, single: null, media: L0.media, w, h };
}

/** A strand's arc as points: around the window, or (Similar full) on its way to the screen's edge. */
export function strandPoints(L, kind) {
  return L.full ? L.arcs[kind] : curve(L, ARCS[kind][0] + GAP, ARCS[kind][1] - GAP, 7 * L.k * (L.scale || 1));
}

/**
 * Several strands of one kind in a take (15.12., strands.js: a second picture, a second sound): the kind's arc is
 * divided along its length, a piece per strand, the first – the one in front – nearest the line and the button. So a
 * strand is still told by where it lies around the window (14.11.), and each piece stays a target a finger meets:
 * the picture's arc is 229 px long on a 390 × 844 phone, so 2 strands of a kind = 112 px each, 3 = 71, 4 = 52
 * (≥ 48 dp), 5 = 40 – from the fifth on smaller than a finger's target. Beside the window there are only 25 px to the
 * screen's edge – arcs one behind another would not fit there.
 * n strands → [points, …] (n = 1: the whole arc), Similar full too (the arcs lie along the screen's edge).
 */
export function strandPieces(L, kind, n) {
  const pts = strandPoints(L, kind);
  if (!(n > 1)) return [pts];
  const gap = 0.012, out = [];
  for (let i = 0; i < n; i++) {
    const f0 = i / n + (i ? gap : 0), f1 = (i + 1) / n - (i < n - 1 ? gap : 0);
    out.push(kind === 'v' ? pieceOfPoints(pts, 1 - f1, 1 - f0) : pieceOfPoints(pts, f0, f1)); // the picture's arc runs upward (220° → 300°): its first piece is its upper end
  }
  return out;
}

/**
 * The rows of the open clip (15.12.): every strand of the take a row, as the strands lie around the window – pictures
 * on top (the one in front first), sounds under them, the context at the bottom. A picture counts 2.5, a sound 1, the
 * context 1.5: one of each = 50 · 20 · 30 % of the height, as before. A kind the take lacks keeps its band (a thin line).
 * strands: [{ kind }] · → { rows: [{ i, kind, y, h }], v: { y, h }, a: { y, h }, x: { y, h } }
 */
export function clipRows(strands, y, h) {
  const of = (kind) => strands.map((x, i) => ({ kind: x.kind, i })).filter((x) => x.kind === kind);
  const unit = h / (2.5 * Math.max(1, of('v').length) + Math.max(1, of('a').length) + 1.5), rows = [], band = {};
  let at = y;
  for (const kind of ['v', 'a']) {
    const each = unit * (kind === 'v' ? 2.5 : 1), mine = of(kind);
    band[kind] = { y: at, h: each * Math.max(1, mine.length) };
    for (const { i } of mine) { rows.push({ i, kind, y: at, h: each }); at += each; }
    if (!mine.length) at += each;
  }
  return { rows, v: band.v, a: band.a, x: { y: at, h: y + h - at } };
}

/** The piece of a run of points from f0 to f1 (0…1 of its length). */
export function pieceOfPoints(pts, f0, f1) {
  const total = lengthOf(pts), out = [];
  const at = (f) => { const p = along(pts, total * f - total / 2); return [p.x, p.y]; };
  out.push(at(f0));
  let run = 0;
  for (let i = 1; i < pts.length; i++) { run += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]); if (run > total * f0 && run < total * f1) out.push(pts[i]); }
  out.push(at(f1));
  return out;
}

/** The arcs of the take: strand arcs, the line arc and the older lines' small arcs, along the window's form. → [{ id, d, mid }] */
export function arcsOf(L, olderLines = 0) {
  const s = L.scale || 1, out = [], off = 7 * L.k * s;
  for (const kind of ['v', 'x', 'a']) {
    const [a, b] = ARCS[kind], pts = strandPoints(L, kind);
    out.push({ id: `strand:${kind}`, kind, d: pathOf(pts), mid: L.full ? pts[Math.floor(pts.length / 2)] : edge(L, (a + b) / 2, off) });
  }
  let run = curve(L, ARCS.line[0], ARCS.line[1], L.lineOff);
  if (L.lineDy) run = run.map(([x, y]) => [x, y + L.lineDy]); // the lines stacked below it: the open line goes up with the button (27.11.)
  if (L.stackRows && L.stack > 0) run = stackArc(L, L.lineDy ?? 0); // … in the same form as the rows under it (13.12.): one parallel above the other, nothing crosses
  if (L.home) run = chosenRun(L); // a line chosen: from the left over the top to the middle, then straight on at one height to the button (30.11.)
  out.push({ id: 'line', d: pathOf(run), mid: edge(L, 0, L.lineOff) });
  for (let i = 0; i < 0 * Math.min(olderLines, OLD_LINES); i++) { // no small arcs under the line any more (27.11., user): the older lines open between button and window
    const o = L.lineOff - (14 + 6 * i) * L.k * s, span = 46 - 6 * i;
    out.push({ id: `old:${i}`, d: pathOf(curve(L, -span, span, o)), mid: edge(L, 0, o) });
  }
  return out;
}

/**
 * The takes of the line around the button: index i (0 = oldest) and at (the button's point, = takes.length when
 * recording new). Left = older (08.11.: the take just made goes left of the button). → [{ i, x, y, r }]
 */
/**
 * The way of a chosen line (30.11., user: „Line von der Mitte bis rechts auf einer Höhe“ · „Button mittiger“ · „alle
 * Elemente auf dem ganzen sichtbaren Bogen von links bis zum Button“), with a round take window: along the window's edge from its left side (−90°) up to the top middle, then straight to the
 * button at that height – a round window no longer lets the line fall away under the button. → points, left to right
 */
export function chosenRun(L) {
  const left = curve(L, -90, 0, L.lineOff, 80), top = left.at(-1), dy = L.lineDy ?? 0;
  return [...left, [Math.max(top[0] + 1, L.button.x), top[1]]].map(([x, y]) => [x, y + dy]);
}

/**
 * Two kinds of who, seen at once (18.12., user: „Die Farben simpel halten und visuell direkt was Sharingpoints (Thing,
 * Ordner, nextcloud bucket Bereich) was swarm (Moment group someone)“): a sharing point – a thing (a device), a folder, an
 * area of a Nextcloud or a bucket – is mint and has a folder's form; the swarm – a moment, a group, someone – is blue and
 * round. Everything else (the state) is told by its edge: strong · dashed · the colour of the take of the moment.
 */
export const POINT_KINDS = Object.freeze(['tide', 'sharing', 'device', 'own']);
export const isPoint = (kind) => POINT_KINDS.includes(kind ?? 'sharing');

/**
 * Where a take lands, at the take itself like its strands (18.12., user: „ggf. separat eine visuelle Anzeige wie bei den
 * Strands direkt am Take … für swarm und sharingpoint der liegt“): on the window's upper edge, which the strands leave
 * free (picture 220–300°, sound 60–140°, the button at 0°) – left of the button the sharing points it lands at, right of
 * it its swarm (a swarm, someone, a device). A piece each, the first nearest the button, as the strands divide theirs;
 * its name shown while a finger holds the piece (paint.js landsSvg). who's rail over the button keeps the choice for
 * similar – this is the take's own.
 * In:  F – a form (cx, cy, rx, ry, n: the window L, or the single view L.single) · { left: [items], right: [items] }
 *      item { key, label, kind } · k · off – as the strands (7 px) · free – degrees kept round 0° for the button
 * Out: [{ ...item, side, d, mid, bead: [x, y], lx, ly }]
 * Limits: 3 a side (more: the third counts the rest, "+n"; between 16° and 57° a piece stays ≥ 36 px on a 390 × 844 phone) ·
 *         a name 12 letters (LocalStorage).
 */
export function landsPieces(F, sides, { k = 1, off = 7 * k, free = 16, most = 3 } = {}) {
  if (!F) return [];
  const out = [], gap = 2.5, cut = (t) => (String(t).length > 12 ? `${String(t).slice(0, 11)}…` : String(t ?? ''));
  for (const side of ['left', 'right']) {
    let items = sides?.[side] ?? [];
    if (!items.length) continue;
    if (items.length > most) items = [...items.slice(0, most - 1), { key: 'more', label: `+${items.length - most + 1}`, kind: 'more' }];
    const n = items.length, span = (57 - free - gap * (n - 1)) / n;
    items.forEach((x, i) => {
      const near = free + i * (span + gap), far = near + span; // from the button outward
      const [a, b] = side === 'right' ? [near, far] : [360 - far, 360 - near];
      const mid = (a + b) / 2, d = pathOf(curve(F, a, b, off));
      out.push({ ...x, label: cut(x.label), side, d, mid, bead: edge(F, mid, off), lx: edge(F, mid, -16 * k)[0], ly: edge(F, mid, -16 * k)[1] });
    });
  }
  return out;
}

export function lineSlots(L, count, at, shift = 0) {
  // a line chosen, on the way (13.12., user: „Smoother Wechsel von der Button ist am Ende zum der Button ist bei dem
  // ausgewählten Take … indem bei ausgewähltem wieder groß wird (Grade rutscht rattert das komisch durch)“): every take
  // glides from where it lies round the take in the button to where it lies left of the moved button, by mark 0…1 –
  // a take only in one of the two fades in at its half
  if (L.home && (L.mark ?? 1) < 1) {
    const t = L.mark ?? 0, plain = lineSlots({ ...L, home: null, button: L.home, mark: 0 }, count, at, shift), far = lineSlots({ ...L, mark: 1, button: { ...L.button, x: L.markTo ?? L.button.x } }, count, at, shift);
    const byI = new Map(plain.map((p) => [p.i, p])), out = [];
    for (const q of far) { const p = byI.get(q.i); byI.delete(q.i); if (p) out.push({ ...q, x: p.x + (q.x - p.x) * t, y: p.y + (q.y - p.y) * t, r: p.r + (q.r - p.r) * t, off: p.off + (q.off - p.off) * t }); else if (t >= 0.5) out.push(q); }
    if (t < 0.5) for (const p of byI.values()) out.push(p);
    return out.sort((a, b) => a.i - b.i);
  }
  const s = L.scale || 1, step = slotPx(L), out = [], run = curve(L, -90, 90, L.lineOff, 120);
  if (L.home) { // a line chosen (30.11.): every take left of the button, along its whole way back to the window's left side
    const way = chosenRun(L), len = way.slice(1).reduce((sum, p, i) => sum + Math.hypot(p[0] - way[i][0], p[1] - way[i][1]), 0);
    for (let i = 0; i < count; i++) {
      const off = i - count + shift, a = Math.abs(off); // the newest right next to the button
      if (off > -0.02) continue;
      const back = a < 1 ? step * 1.25 * a : step * (a + 0.25);
      if (back > len - 4 * L.k) continue; // beyond the window's left side: not on the visible way
      const p = along(way, len / 2 - back);
      out.push({ i, x: p.x, y: p.y, r: 15 * L.k * s * (a < 1 ? 0.7 + 0.3 * a : 1), off });
    }
    return out;
  }
  const moved = L.home ? L.button.x - L.home.x : 0; // a line chosen (26.11.): the button stands further right, the takes go along
  if (L.home) at += (count - at) * (L.mark ?? 1); // … and all of them lie left of it
  for (let i = 0; i < count; i++) {
    const off = i - at + shift; // < 0 left of the button; shift = how far the finger pulled the line (in takes, 17.11.)
    const a = Math.abs(off);
    if (a < 0.02 || a > LINE_SIDE + 0.5) continue;
    const d = Math.sign(off) * (a < 1 ? step * 1.25 * a : step * (a + 0.25)); // along the line, through the button without a jump
    const p = along(run, d + moved);
    out.push({ i, x: p.x, y: p.y + (L.lineDy ?? 0), r: 15 * L.k * s * (a < 1 ? 0.7 + 0.3 * a : 1), off });
  }
  return out;
}
/** How many px along the line one take is (to turn a finger's way into takes): as on a circle of the window's height. */
export const slotPx = (L) => ((L.ry + L.lineOff) * 13 * Math.PI) / 180;

/**
 * The timeline inside the spread button (17.11.). take: { ms } · ms: the moment in the middle · → { span (ms across the
 * widest button), px (per ms), x(t) }: a short take fills the button, a long one runs through it.
 */
export function timeline(L, take, ms, zoom = 1) {
  const len = take?.ms ?? 0, base = (L.span ?? (2 * L.rx) / PHI) / Math.max(1500, len); // the whole clip as wide as the window ÷ φ (a short one: less) · its lines over the whole screen (lines-full.js): as wide as L.span
  const px = base * Math.max(0.25, zoom);
  return { span: len, px, x: (t) => L.button.x + (t - ms) * px };
}

/**
 * The button spread across = the clip itself (20.11., user): as high as the button, as long as the clip at the time
 * scale (zoom = finer in time). The mark is the button's middle; the clip runs through it: at its beginning the pill's
 * left end lies where the button's left edge was (it grew to the right only), at its end its right end lies where the
 * button's right edge was. spread 0…1 = opening or closing (always back onto the button). → { x, y, w, h, full }
 */
/**
 * The empty button spread for its two times (calm.js, 20.11., user). Left: a little = a new take at once after each
 * one (the button gets a coloured ring), past the first catch = plus a countdown; right: past the catch = the stillness
 * after which a take ends (1–10 s; 26.11.). The same px per second on both sides (≤ 10 s each, fits beside the button).
 * times { restartMs (null = off, 0 = at once), stillEndMs (0 = off) } · f 0…1 = opening or closing
 * → { x, y, w, h, S (px per s), left, right, off (below = off), at (the catch), px(t, side), times(leftPx, rightPx) }
 */
/**
 * A line chosen (26.11., user): the button moves to the right at the same height – what is done in the take now goes
 * onto the line, all its takes; they lie left of the button, the line ends there. w: the screen's width · t 0…1 = on
 * the way. On a 390 px phone ≈ 128 px to the right (it stays 6 px inside the screen with its ring). → L with button,
 * home (where it stood), mark (t)
 */
export function markedButton(L, w, t = 1) {
  const to = Math.max(L.button.x, Math.min(L.cx + L.rx - L.ring, w - L.ring - 6 * L.k));
  return { ...L, button: { ...L.button, x: L.button.x + (to - L.button.x) * t }, home: L.button, mark: t, markTo: to };
}

/** The shortest stillness after which a take ends (26.11., user: at least 1 s). */
export const STILL_LEAST = 1000;
export function timerPill(L, { restartMs = null, stillEndMs = 0 } = {}, f = 1) {
  const r = L.button.r, k = L.k, off = 6 * k, at = 26 * k, S = Math.max(4, Math.min(15 * k, (L.button.x - r - at - 8 * k) / 10));
  const px = (t, left) => (t == null || (!left && !t) ? 0 : left && !t ? (off + at) / 2 : at + (t / 1000) * S);
  const timeAt = (d, least = 500) => Math.min(10000, Math.max(least, Math.round(((d - at) / S) * 2) * 500));
  const times = (lp, rp) => ({ restartMs: lp < off ? null : lp < at ? 0 : timeAt(lp), stillEndMs: rp < at ? 0 : timeAt(rp, STILL_LEAST) }); // stillness: at least 1 s (26.11.)
  const left = px(restartMs, true) * f, right = px(stillEndMs, false) * f;
  return { x: L.button.x - r - left, y: L.button.y - r, w: 2 * r + left + right, h: 2 * r, S, left, right, off, at, px, times };
}

export function wideButton(L, spread, take = null, ms = 0, zoom = 1) {
  const r = L.button.r, h = 2 * r, f = Math.max(0, Math.min(1, spread));
  const tl = timeline(L, take, ms, zoom), full = (take?.ms ?? 0) * tl.px + h;
  const w = h + (full - h) * f;
  return { x: L.button.x - r - ms * tl.px * f, y: L.button.y - r, w, h, full };
}

/** The chips of the take now, along the bottom edge inside the window: a chip of width cw at index i of n. */
export function nowChipDune(L, widths, i) {
  const total = widths.reduce((s, x) => s + x, 0) + 6 * (widths.length - 1);
  const before = widths.slice(0, i).reduce((s, x) => s + x, 0) + 6 * i + widths[i] / 2;
  const p = along(curve(L, 270, 90, L.nowOff, 120), before - total / 2); // from the left end over the bottom to the right
  return { x: p.x, y: p.y, rot: p.rot };
}

/** What belongs to the take under a finger: the window, its strands, the line, the button, the context row (20.11.). */
const TAKE_ROLES = /^(window|button|line|context|under|strand:|behind:|take:|old:|gap:|chip:|bubble:)/;
/**
 * Does a finger that went down at pt (role: what was under it) start on the take? The window and a band around it
 * (the strands, the line through the button: ring · 0.8 + 22 px), and the context row under it. Everything else —
 * above, below, beside on a tablet, Similar itself — is free: two fingers there zoom Similar open and shut (20.11.).
 */
export function onTake(L, pt, role = '') {
  if (TAKE_ROLES.test(role ?? '')) return true;
  if (!L || !pt || !(L.rx > 0)) return false; // Similar full: no take on the screen
  const band = L.ring * 0.8 + 22 * L.k;
  if (inside({ cx: L.cx, cy: L.cy, rx: L.rx, ry: L.ry, n: L.n }, pt.x, pt.y, band)) return true;
  return Math.abs(pt.y - L.queueY) < 24 * L.k && Math.abs(pt.x - L.cx) < L.rx + band;
}

/**
 * Does a point lie where Similar opens – above the take, on a wide screen left of it – clear of the button and the line?
 * A tap there opens Similar (26.11., user: "öffnet sich auch durch Tippen"), as two fingers spread there do.
 */
export function similarSide(L, pt) {
  if (!L || !pt || !(L.rx > 0) || L.full) return false;
  if (L.wide) return pt.x < L.cx - L.rx - L.ring;
  return pt.y < L.button.y - L.ring - 12 * L.k;
}

/**
 * Is a point on (or just beside) a strand's arc? (26.11.: the audio arc dragged onto the context arc = the flow sound →
 * context.) Its angle seen from the window's middle lies within the arc (± 8°), and it is no farther than 44 px outside
 * the window's edge nor 56 px inside it. Similar full: the arcs lie elsewhere – no.
 */
export function onArc(L, pt, kind) {
  if (!L || !pt || L.full || !ARCS[kind]) return false;
  const deg = ((Math.atan2(pt.x - L.cx, L.cy - pt.y) * 180) / Math.PI + 360) % 360, [a, b] = ARCS[kind];
  const within = (d) => d >= a - 8 && d <= b + 8;
  return (within(deg) || within(deg - 360) || within(deg + 360)) && inside(L, pt.x, pt.y, 44 * L.k) && !inside(L, pt.x, pt.y, -56 * L.k);
}

/**
 * The flow sound → context: a short wave across the seam of the two arcs (at 140°), just inside the window's edge –
 * outside it lies under the context row (which takes the touches there) and a finger could not reach it. → points
 */
export function flowPoints(L, { from = ARCS.a[1] - 9, to = ARCS.x[0] + 9, off = -13, amp = 2.6, waves = 3, steps = 42 } = {}) {
  const s = L.scale || 1, out = [];
  for (let i = 0; i <= steps; i++) out.push(edge(L, from + ((to - from) * i) / steps, (off + amp * Math.sin((i / steps) * waves * 2 * Math.PI)) * L.k * s));
  return out;
}

/**
 * The stacked lines (27.11., user: between the button and the window, as the line looks now – an arc with its takes –
 * several, scrolled upright). Row i (1 = right under the open line) holds the i-th newest older line (after off); its arc is the line's
 * own arc, its upper part (stackArc), moved down by i rows; its takes sit centred on it, slid by shift px. drag: px the
 * finger moved the rows (up = older). → [{ n, dy, d (the arc), takes: [{ j, x, y, r }] }]
 */
export function stackRows(L, lines, { off = 0, drag = 0, shift = {}, order: given = null } = {}) {
  const rows = L.stackRows ?? 0, older = lines.length - 1, out = [];
  if (!rows || older < 1) return out;
  const row = STACK.row * L.k, step = slotPx(L), r = 15 * L.k * (L.scale || 1), base = stackArc(L), half = lengthOf(base) / 2 - r;
  const from = 1 - Math.ceil(Math.max(0, drag) / row), to = rows + Math.ceil(Math.max(0, -drag) / row); // while they glide: the rows coming in
  // by time (27.11., user: stacked by time first): the newest older line right under the open one, whatever line was
  // brought to the button before (show-line moves it to the end of the list)
  const when = (n) => Math.max(...lines[n].takes.map((t) => t.t ?? 0), 0), order = given ?? [...Array(older).keys()].sort((a, b) => when(b) - when(a) || b - a); // given: chosen and ordered by the rails (similar-view.js stackOrder)
  for (let i = from; i <= to; i++) {
    const n = order[off + i - 1], dy = (L.lineDy ?? 0) + i * row + drag;
    if (n == null) continue;
    const m = lines[n].takes.length, slide = shift[n] ?? 0, takes = [];
    for (let j = 0; j < m; j++) {
      const d = (j - (m - 1) / 2) * step - slide;
      if (Math.abs(d) > half) continue; // past the arc's ends: slide the line to see it
      const p = along(base, d);
      takes.push({ j, x: p.x, y: p.y + dy, r });
    }
    out.push({ n, i, dy, d: pathOf(base.map(([x, y]) => [x, y + dy])), takes });
  }
  return out;
}
/** A stacked line's arc: the open line's arc as far as it stays within 0.7 rows of its top (a round window bends early, a square one late) – so the rows do not reach down beside the window. */
export function stackArc(L, dy = 0) {
  // 13.12. (user: „die mehreren lines iwie links und rechts der Bogen komisch überlappt je nach Biegung“): 0.15 rows of
  // bend at most (before 0.7) – the rows stay parallel, a round window's ends no longer reach into the row below
  const run = curve(L, -88, 88, L.lineOff, 160).map(([x, y]) => [x, y + dy]), y0 = Math.min(...run.map(([, y]) => y)), lim = y0 + 0.15 * STACK.row * L.k;
  const mid = Math.floor(run.length / 2);
  let a = mid, b = mid;
  while (a > 0 && run[a - 1][1] <= lim) a--;
  while (b < run.length - 1 && run[b + 1][1] <= lim) b++;
  // and on straight at that height, as far out as the window and its line reach: as many takes in sight as before
  const reach = L.rx + L.lineOff, left = Math.max(8 * L.k, L.cx - reach), right = Math.min(2 * L.cx - 8 * L.k, L.cx + reach);
  const head = run[a][0] > left + 1 ? [[left, run[a][1]]] : [], tail = run[b][0] < right - 1 ? [[right, run[b][1]]] : [];
  return [...head, ...run.slice(a, b + 1), ...tail];
}
/** How far a stacked line's takes slide (27.11.): 0 … what does not fit on its arc. */
export function stackReach(L, takes) {
  const base = stackArc(L), r = 15 * L.k * (L.scale || 1);
  return Math.max(0, (takes - 1) * slotPx(L) / 2 - (lengthOf(base) / 2 - r));
}