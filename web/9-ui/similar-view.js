// similar-view.js — Similar on the screen (16.11.): how near it is, what it filters by, where its cards lie.
//
// Purpose:   zoom is the only way in and out (no swipe, no drag):
//              closed ──spread above the take──▶ many ──spread again──▶ full (the take fades, only the lagoon)
//              many ──tap one──▶ single (that one large beside the take, its strands shown) ──squeeze──▶ many
//              full ──squeeze──▶ many ──squeeze──▶ closed
//            What Similar matches is what the take window holds now (its strands, the take chosen or running): first
//            context, later audio and visual. The filters are "selection views", all of the same kind, shown pale until
//            tapped: the strands v · x · a, and the metadata date (right edge), initial letter (left edge), @ name,
//            sharing point (the button's sign) and dune where it was taken (o_). Each lies at one edge of the lagoon
//            (lagoonParts, 26.11.): letters left, date right, dune at the top, who at the bottom; the one arrow at the
//            head of its rail turns its order. The chips of a take are equal, on one level: an initial filter
//            matches a take if any of its chips starts with it.
// Depends:   nothing
// Test:      tests/ui.test.mjs
// All takes (29.11., user: „alle verfügbaren Takes, gegebenenfalls geclustert oder scrollbar, zoombar“): Similar finds
//            every take, not the first 40. More than MANY and nothing arranges = bundled by date (similar-zoom.js
//            autoGroup); one by one with more than fit in the box = a larger plane that moves (planePoints; 29.11.,
//            user: „statt +n weiter scrollen oder mich bewegen wie in einer größeren Ebene“).
//            How alike (29.11., user: „visuelle, Audio-similar durch modeling von direkt langsam abfaden“): every card
//            carries near (0–1) – the words written 1, a word begun 0.9, the same stem 0.8, a slip ≤ 0.6, a word that
//            often stands beside 0.5 / 0.35, heard by Whisper × 0.8, the movement's likeness – and shows as fadeOf(near):
//            1 → full, 0 → FADE_LEAST (30 %), in between linear; the change of opacity takes 0.6 s (look.css).
// Limits:    ≤ MANY cards in the box (the rest in bundles or on the plane: drawn are only the cards in sight); initials A–Z plus Ä Ö Ü and digits (# = digits).

/** How a take shows by how alike it is: near 1 = full, near ≤ floor = FADE_LEAST, linear between; null = full. */
export const FADE_LEAST = 0.3;
export const fadeOf = (near, floor = 0) => (near == null ? 1 : FADE_LEAST + (1 - FADE_LEAST) * Math.max(0, Math.min(1, (near - floor) / Math.max(1e-6, 1 - floor))));

/**
 * The lagoon as a larger plane (29.11., user: „statt +n weiter scrollen oder mich bewegen wie in einer größeren Ebene“):
 * more takes than lagoonPoints can lay in the box = all of them on a plane that reaches past the box away from the take
 * and to both sides, the plane's shape like the box's; the nearest to the take (the best match) lies where the take
 * is, the rest in rings further out – one finger on the ground (or across a card), two fingers moved together, a wheel:
 * the plane moves (pan). Cards 52 px, 10 px apart: a phone upright shows ≈ 30, 300 takes ≈ 3 × 3 boxes, 3,000 ≈ 10 × 10.
 * → { points: [{ i, x, y, s }] (unmoved), range: { x: [least, most], y: [least, most] } (how far the plane may move) }
 */
const planes = new Map(); // the last few planes (a paint and a move ask for the same)
export function planePoints(n, box, { beside = false, k = 1 } = {}) {
  const id = `${n}|${box.x}|${box.y}|${box.w}|${box.h}|${beside}|${k}`;
  if (planes.has(id)) return planes.get(id);
  const s = 52 * k, gap = 10 * k, step = s + gap, rowStep = s * 0.92 + gap;
  const along = beside ? box.h : box.w, across = beside ? box.w : box.h;
  const cols = Math.max(Math.floor((along + gap) / step), Math.ceil(Math.sqrt((n * along * rowStep) / (across * step)))) | 1; // odd: one in the middle
  const half = (cols - 1) / 2, cells = [];
  for (let r = 0; cells.length < n * 1.6 + cols; r++) for (let c = -half; c <= half; c++) cells.push({ c, r, d: Math.hypot(c * step, r * rowStep * 1.15) });
  cells.sort((a, b) => a.d - b.d || a.r - b.r || Math.abs(a.c) - Math.abs(b.c));
  const points = cells.slice(0, n).map(({ c, r }, i) => {
    const a = along / 2 + c * step + (r % 2 ? step / 2 : 0), b = across - (s / 2 + r * rowStep);
    return { i, x: beside ? box.x + b : box.x + a, y: beside ? box.y + a : box.y + b, s };
  });
  const xs = points.map((p) => p.x), ys = points.map((p) => p.y);
  const span = (lo, hi, from, size) => (hi - lo + s <= size ? [0, 0] : [from + size - (hi + s / 2), from - (lo - s / 2)]); // the plane's edge may come to the box's edge, no further
  const out = { points, range: { x: span(Math.min(...xs), Math.max(...xs), box.x, box.w), y: span(Math.min(...ys), Math.max(...ys), box.y, box.h) } };
  if (planes.size > 8) planes.delete(planes.keys().next().value);
  planes.set(id, out);
  return out;
}

/** A move of the plane kept within its range. pan: { x, y } → { x, y } */
export const panWithin = (pan, range) => ({ x: Math.max(range.x[0], Math.min(range.x[1], pan?.x ?? 0)), y: Math.max(range.y[0], Math.min(range.y[1], pan?.y ?? 0)) });

/** The points of a plane that can be seen in the box when it is moved by pan (a card's width more on every side). */
export const seenOn = (plane, box, pan) => plane.points.filter((p) => p.x + pan.x > box.x - p.s && p.x + pan.x < box.x + box.w + p.s && p.y + pan.y > box.y - p.s && p.y + pan.y < box.y + box.h + p.s);

export const LEVELS = ['closed', 'many', 'single', 'full'];
export const MANY = 40;
import { inArea, NO_DUNE } from './dune-map.js';
import { parentCell, wideOpen } from './similar-range.js';
import { has } from '../1-model/has.js';
import { fitsInitial } from './similar-zoom.js'; // 13.12.: the letters' runs, the leading word, the context
import { RAIL_W, RAIL_H, RAIL_SIDE, railSides } from './layout.js';

export const FILTERS = ['v', 'x', 'a', 'date', 'initial', 'sharing', 'dune']; // who = sharing (27.11.): persons are sharing points
export const ORDERED = ['date', 'initial', 'who', 'dune']; // each view has its arrow (22.11., user: sorting direction everywhere)

/**
 * What Similar searches with, seen where each part acts (18.12., user: „Das Prinzip gilt quasi immer in similar, das aus
 * mehreren sharing points ausgewählt ggf. weitere Strands oder Metadatenauswahlen gegeben werden“ · „Diese Zusammensetzung
 * soll sichtbar sein und simpel“ · „In Button liegen Metadaten sharingpoint und swarms (group gerät)“): what – the take or
 * line in the window · from – the sharing points or folders searched, and by – the swarm, whole or concrete (a swarm ·
 * someone with all her devices · a device with everyone who has access to it, 18.12.): both on who's rail
 * (over the button, paint-similar.js whoRailHtml; the button's ring in sand while something is chosen) · look – the picture's strand round the window · the rails
 * for initial, dune, date. Arranged into heaps, narrowed by a date, the ring stays: whatever the lagoon shows comes from it.
 * compose: set by a flow (the moon's tide, similar-flow.js), else what is chosen at who – someones and swarms told apart
 * by the lists given (app.js: the names among the results, the swarms of the sharing view) →
 * { from: [{ key, label, on, found, kind }], by: [{ key, label, on, kind: 'swarm' | 'who' | 'device' }] } · null while
 * Similar is closed or nothing narrows where it looks
 */
export function compositionOf(st, compose = null, woher = null, { device = 'device', someones = [], swarms = [] } = {}) {
  if (!st || st.similar === 'closed') return null;
  const v = st.filters?.value ?? {}, names = st.filters?.on?.sharing !== false ? v.sharing ?? [] : [], persons = v.name ?? [], devices = st.filters?.on?.device !== false ? v.device ?? [] : [];
  const deviceLabel = (id, all) => (all.length > 1 ? `${device} ${String(id).slice(-2)}` : device);
  const kindOf = (n) => (swarms.includes(n) ? 'swarm' : someones.includes(n) ? 'who' : 'sharing'); // a name chosen at who: a swarm, someone, or a sharing point (27.11.: they are one)
  const comp = compose?.from?.length ? { from: compose.from.map((x) => ({ kind: 'tide', ...x, on: x.on !== false })), by: (compose.by ?? []).map((x) => ({ ...x, on: x.on !== false })) }
    : { from: names.filter((n) => kindOf(n) === 'sharing').map((n) => ({ key: `sp:${n}`, label: n, on: true, found: 0, kind: 'sharing' })),
        by: [...names.filter((n) => kindOf(n) !== 'sharing').map((n) => ({ key: `sp:${n}`, label: n, on: true, kind: kindOf(n) })), ...persons.map((n) => ({ key: `name:${n}`, label: n, on: true, kind: 'who' })), ...devices.map((id) => ({ key: `device:${id}`, label: deviceLabel(id, devices), on: true, kind: 'device' }))] };
  const out = withWoher(comp, woher);
  return out.from.length || out.by.length ? out : null;
}

/**
 * Where the opened take comes from, marked on who's rail where it is chosen (18.12., user: „Das geöffnete Take woher kann
 * an Button“): such a segment takes the colour of the take of the moment. What it comes from beyond the choice stands at
 * the take itself, like its strands (layout.js landsPieces, user: „ggf. separat eine visuelle Anzeige wie bei den Strands
 * direkt am Take“) – the rail keeps the choice alone.
 * woher: { sharing: [names], tide, person, device } (similar-flow.js woher) · → { from, by } with now set
 */
export function withWoher(comp, woher) {
  const from = comp.from.map((x) => ({ ...x })), by = comp.by.map((x) => ({ ...x }));
  if (!woher) return { from, by };
  const mark = (hit) => { const x = [...from, ...by].find(hit); if (x) x.now = true; };
  if (woher.tide) mark((x) => x.key === `tide:${woher.tide}`);
  for (const n of woher.sharing ?? []) mark((x) => x.key === `sp:${n}`);
  if (woher.person) mark((x) => (x.kind === 'who' && x.label === woher.person) || x.key === `sp:${woher.person}`);
  if (woher.device) mark((x) => x.kind === 'device' && (woher.device === 'her' || x.key === `device:${woher.device}`));
  return { from, by };
}

export const noFilters = () => ({ on: { x: true }, value: {}, open: null, opened: [], order: { date: 'new', initial: 'az' }, group: null, cross: null, earlier: null }); // group: zoomed in a zone (similar-zoom.js) · earlier: 'x' | 'v' | 'a' – one's own takes with that strand, newest first (27.11.)
/** How many of one's own takes the lagoon looks through when it shows the earlier ones of a strand (27.11.): the newest 400. */
export const EARLIER_MAX = 400;

/** The next level after a pinch: scale > 1 = spread, < 1 = squeeze. */
export function zoomed(level, scale) {
  const out = scale > 1.12, inn = scale < 0.88;
  if (out) return level === 'closed' ? 'many' : level === 'many' ? 'full' : level;
  if (inn) return level === 'full' ? 'many' : level === 'single' ? 'many' : level === 'many' ? 'closed' : level;
  return level;
}

/** Tap a filter: on/off; a metadata filter opens its selection while on. */
export function tapFilter(f, name) {
  const on = { ...f.on, [name]: !f.on[name] };
  const open = ['v', 'x', 'a'].includes(name) ? f.open : on[name] ? name : f.open === name ? null : f.open;
  return { ...f, on, open };
}

/** Hold an ordered filter: its order turns. */
export function turnOrder(f, name) {
  if (!ORDERED.includes(name)) return f;
  const order = { ...f.order, [name]: name === 'date' ? (f.order.date === 'new' ? 'old' : 'new') : ((f.order[name] ?? 'az') === 'az' ? 'za' : 'az') };
  return { ...f, order };
}

/** Set the value of a metadata filter (date range [from, to] ms, initials ['A'], names ['Lena'], sharing ['q_…'], dunes). */
export const setFilter = (f, name, value) => ({ ...f, value: { ...f.value, [name]: value } });

/** The initial of a word as the filter sees it (digits = '#'). */
export const initialOf = (word) => { const c = String(word ?? '').trim().charAt(0).toLocaleUpperCase('de'); return /\d/.test(c) ? '#' : c; };

/**
 * What a saved similar chooses (4-save/save-similar.js readSimilar), laid into the filters f: letters, dune, who and where, how
 * far. A dune only where the map came along (28.12., 1-model/has.js): a choice nobody could see or lift is none here – it stays in
 * the wavelet, and everything else in it is asked.
 */
export function chosenIn(r, f) {
  const value = { ...f.value }, on = { ...f.on };
  const put = (k, list) => { if (list?.length) { value[k] = list; on[k] = true; } };
  put('initial', r.letters); if (has('map')) put('dune', r.dune ? [r.dune] : []);
  put('sharing', [...(r.persons ?? []), ...(r.sharingPoints ?? []).map((x) => x.label)]); // who and sharing point are one (27.11.)
  return { ...f, value, on, range: Object.keys(r.weite ?? {}).length ? { ...wideOpen(), ...r.weite } : f.range };
}

/**
 * Does an entry pass the metadata filters? entry: { words: [], t, person, device, sharing: [], dune }.
 * Filters that are off or have no value let everything through.
 */
export function passes(entry, f) {
  const v = f.value;
  if (f.on.date && v.date && (entry.t < v.date[0] || entry.t > v.date[1])) return false;
  if (f.on.initial && v.initial?.length && !v.initial.some((key) => fitsInitial(entry.words, key))) return false; // a letter or the first two (the rail's step, 26.11.), any word of the take; a run A–C, a leading word, a whole context (13.12.)
  // who and sharing point are one (27.11., user): a person is a sharing point too. Chosen = takes made by a chosen
  // person, or lying at a chosen sharing point, or made by one of its persons (a group tapped = all of it, abstract);
  // an older choice by name alone counts the same
  const by = [...(v.sharing ?? []), ...(f.on.name ? v.name ?? [] : [])];
  // a group that holds other sharing points (29.11., user: „in den groups sind mehrere sharing points“): chosen = what lies at any of them too (v.inside, dune-map.js nestOf)
  // the swarm, concretely (18.12., user: „Person (alle Geräte und andere metadaten … dieser) oder gerät (alle Personen die
  // darauf Zugang …)“): someone chosen = also what was made on her devices · a sharing point or swarm = also what its devices
  // made (v.devicesOf) · a device chosen = what was made on it and what its someones made (v.personsOf) – one step, read
  // from the takes (similar-flow.js choices)
  if ((f.on.sharing || f.on.name) && by.length && !by.some((x) => x === entry.person || (entry.sharing ?? []).includes(x) || (v.members?.[x] ?? []).includes(entry.person) || (v.inside?.[x] ?? []).some((y) => (entry.sharing ?? []).includes(y)) || (entry.device != null && (v.devicesOf?.[x] ?? []).includes(entry.device)))) return false;
  if (f.on.device && v.device?.length && !v.device.some((d) => d === entry.device || (v.personsOf?.[d] ?? []).includes(entry.person))) return false;
  // a dune chosen cuts nothing off (29.11., user: „abgefadet bei Ort“): every take stays, what lies in a chosen area first, the others after it by how far they lie from the nearest chosen one, fading (duneNear)
  return true;
}

const KM = 6371, rad = (d) => (d * Math.PI) / 180;
const kmBetween = (a, b) => { const dla = rad(b[0] - a[0]), dlo = rad(b[1] - a[1]), h = Math.sin(dla / 2) ** 2 + Math.cos(rad(a[0])) * Math.cos(rad(b[0])) * Math.sin(dlo / 2) ** 2; return 2 * KM * Math.asin(Math.min(1, Math.sqrt(h))); };
/**
 * How near each take lies to the dunes chosen (29.11., user: „bei mehreren gewählten zuerst aus allen gewählten und
 * dann gleichmäßig von allen weiter weg“): 1 = in one of the chosen areas ('none' chosen: a take that carries no
 * dune) · else 0.8 … 0 by its distance to the nearest chosen area, the farthest take = 0 · a take without a dune = 0.
 * middleOf(o_) → [lat, lon] | null (5-take/where.js middleNow); without it (h3 not loaded) the steps of H3 count: the
 * finest resolution at which the take and a chosen area share their cell. → Map(key → 0…1)
 */
export function duneNear(entries, chosen, middleOf = () => null) {
  const areas = (chosen ?? []).filter((x) => x !== NO_DUNE), none = (chosen ?? []).includes(NO_DUNE), out = new Map(), far = [];
  const mids = areas.map(middleOf);
  for (const e of entries) {
    if (!e.dune) { out.set(e.key, none ? 1 : 0); continue; }
    if (areas.some((x) => inArea(e.dune, x))) { out.set(e.key, 1); continue; }
    const m = middleOf(e.dune), km = m && mids.some(Boolean) ? Math.min(...mids.filter(Boolean).map((c) => kmBetween(m, c))) : null;
    const steps = km == null ? Math.max(-1, ...areas.map((x) => { for (let res = 5; res >= 0; res--) { const pa = parentCell(e.dune, res); if (pa && pa === parentCell(x, res)) return res; } return -1; })) : null; // 4 … −1
    far.push({ e, km, steps });
  }
  const most = Math.max(1e-6, ...far.map((x) => x.km ?? 0));
  for (const x of far) out.set(x.e.key, x.km != null ? 0.8 * (1 - x.km / most) : areas.length ? 0.8 * ((x.steps + 1) / 6) : 0);
  return out;
}

/** Px at k = 1: the row of the four senses at the top (quick), the gap at the other edges (side) and how much of its edge each open rail takes. */
export const RAIL = Object.freeze({ quick: 34, side: RAIL_SIDE, initial: 26, date: 26, duneShare: 0.42, duneMin: 110, cardsMin: 96, who: RAIL_H }); // who: its sign is the button (28.11.); its rail lies at the lagoon's lower edge, over the button, while something is chosen there (18.12.)
export { RAIL_W, RAIL_EDGE } from './layout.js'; // the letters' and the date's rail as wide as their sign, at the screen's edge (18.12.)

/**
 * Where Similar's parts lie. At the top one row with the four senses (27.11., user: "Metadaten-Auswahl als
 * Kurzeinstellung, schön oben"): what is chosen can be read there, a tap opens a sense's rail, a hold its view
 * over everything. Letters lie at its left end, the date at its right end (user, the same day): their rails unfold
 * right under them, the arrow of the order at the rail's head; dune and who in the middle. Before, four pale grips lay at the four edges and took a gutter of 34 px on every side; now the
 * cards reach to 8 px from the other three edges (phone upright: 52 px wider, 26 px higher). The open sense still
 * takes its own edge as a rail (26.11.: letters left, date right, dune at the top, who at the bottom) – bars, a band
 * for the map, a strip – and the cards keep away from it, so nothing lies over them.
 * box: Similar's box · open: 'initial' | 'date' | 'dune' | null, or several of them (28.11.: letters left, date right
 * and the map on top at once – the upright rails then begin under the map)
 * → { inner (the cards), rails ({ initial?, date?, dune? }), rail (the last one's, or null), quick ({ x, y, w, h }: the row) }
 */
export function lagoonParts(box, open = null, k = 1, bottom = null, who = false, floor = null) { // floor (18.12.): { left, right } – how far down each rail may reach beside the take (layout.js railFloor)
  const q = RAIL.quick * k, g = RAIL.side * k, pad = 6 * k, list = (Array.isArray(open) ? open : [open]).filter(Boolean); // several rails at once (28.11., user): each keeps its own edge
  const sides = railSides(box, k), signL = sides.left[0] + RAIL_W / 2, signR = sides.right[0] + RAIL_W / 2; // where the letters' and the date's signs stand, open or shut: their rails at the screen's edge (18.12.)
  const quick = { x: signL - 15, y: box.y + 3 * k, w: signR - signL + 30, h: q - 6 * k }; // 28 px high, 3 px above and below; letters at its left end, the date at its right end (27.11.) – each sign (30 px) over its rail
  const inner = { x: box.x + g, y: box.y + q, w: box.w - 2 * g, h: box.h - q - g }, rails = {};
  // the letters and the date (30.11., user: „in dem Icon, das ich antippe, direkt der Pfeil und darunter alle Buchstaben
  // · bei Datum dasselbe · die Karte dazwischen · die Leisten bis ganz nach unten“ – and then: „bleibt über dem Pfeil noch
  // das Icon von A und Datum · vereinheitlichen, kein separates neues Symbol mit Pfeil irgendwo positioniert“): the sign
  // stays in the row; right under it its rail begins with its arrow and runs down to the screen's lower edge (bottom),
  // over the take window's edge; the map lies between them, its arrow right under ◎ (dune.mid: the sign's middle)
  // (30.11., then: „achte auf Zentrierung · kann der Pfeil und das Symbol direkt zusammen mit einem Hintergrund“): the
  // rail holds its sign at its top, the arrow under it, one background – centred on where the sign stands in the row
  const top = quick.y - 2 * k, down = box.y + box.h; // 06.12. (user: „soll unten das takefenster genauso groß bleiben“): the rails end with the lagoon, above the take // the sign: 30 px round, its middle 15 px in from the row's end · down: where they end with the keyboard open (layout.js takeLayout bottom, 02.12.), at least 120 px long
  const left = list.includes('initial'), right = list.includes('date');
  // 18.12. (user: „Die Leisten können weiter nach unten gehen“): past the lagoon, beside the take, as far as nothing of it lies there
  if (left) rails.initial = { x: signL - RAIL_W / 2, y: top, w: RAIL_W, h: Math.max(down, floor?.left ?? down) - top, mid: signL };
  if (right) rails.date = { x: signR - RAIL_W / 2, y: top, w: RAIL_W, h: Math.max(down, floor?.right ?? down) - top, mid: signR };
  const x0 = left ? rails.initial.x + rails.initial.w + pad : box.x + g, x1 = right ? rails.date.x - pad : box.x + box.w - g;
  if (list.includes('dune')) { // the map: 42 % of the lagoon, at least 110 px, but the cards keep 96 px
    const free = box.h - q - g - pad;
    let h = Math.max(Math.min(RAIL.duneMin * k, box.h * 0.6), Math.min(box.h * RAIL.duneShare, box.h - q - g - RAIL.cardsMin * k));
    if (free - h < RAIL.cardsMin * k) h = Math.max(48 * k, Math.min(h, free * 0.45)); // a low lagoon (28.11.: a tablet upright, 251 px – the map took 150 px and no card was left): the map 45 % of what is free
    // 10.12. (user: „wenn die Leisten zugehen, links und rechts die Karte dahinter sichtbar“): a rail that is open keeps its room,
    // one that is shut gives it to the map – the land shows where the rail stood (06.12. – 10.12.: the room stayed empty)
    const mx0 = x0, mx1 = x1;
    rails.dune = { x: mx0, y: top, w: mx1 - mx0, h: h + (box.y + q - top), mid: box.x + box.w / 2 }; // up to the top, under the row (06.12., user: „lassen die Karte bis an den oberen Rand gehen“); mid: where ◎ stands over it
    inner.y = rails.dune.y + rails.dune.h + pad; inner.h = box.y + box.h - g - inner.y;
  }
  // who's rail (18.12., user: „mit Button Touch darüber Leiste in der steht was in Button ausgewählt wurde welche Sharingpoints
  // und swarm“): at the lagoon's lower edge, right over the button, between the letters' and the date's rails; the cards keep away
  // 22.12. (user: „Metadatenauswahl Leiste soll den Button berührt weiter nach unten“): who = the height where the button begins
  // (layout.js railFoot) – its lower edge touches the button there; true = at the lagoon's lower edge
  if (who) { rails.who = { x: x0, y: (Number.isFinite(who) ? who : box.y + box.h - g) - RAIL.who * k, w: x1 - x0, h: RAIL.who * k }; inner.h = Math.min(inner.h, rails.who.y - pad - inner.y); }
  inner.x = x0; inner.w = x1 - x0;
  inner.w = Math.max(40 * k, inner.w); inner.h = Math.max(40 * k, inner.h);
  return { inner, rail: rails[list.at(-1)] ?? null, rails, quick };
}

/** Order entries by the filter that is on (date first, then initial); otherwise as found (best match first). */
export function ordered(entries, f) {
  const out = [...entries];
  if (f.on.date) out.sort((a, b) => (f.order.date === 'new' ? b.t - a.t : a.t - b.t));
  else if (f.on.initial) out.sort((a, b) => { const x = (a.words?.[0] ?? '').localeCompare(b.words?.[0] ?? '', 'de'); return f.order.initial === 'az' ? x : -x; });
  return out;
}

/** The initials present in a set of entries (for the left edge), in order. */
export function initialsOf(entries, order = 'az') {
  const set = new Set(entries.flatMap((e) => (e.words ?? []).map(initialOf)).filter(Boolean));
  const out = [...set].sort((a, b) => a.localeCompare(b, 'de'));
  return order === 'az' ? out : out.reverse();
}

/**
 * Group entries by person (the moon's piles). Where an entry says which hello or account it belongs to (group), that decides
 * (22.12.: two persons of one name are two cards, not one heap of which only the first was decided). → [{ person, entries }]
 */
export function byPerson(entries) {
  const m = new Map();
  for (const e of entries) { const k = e.group ?? e.person ?? ''; if (!m.has(k)) m.set(k, []); m.get(k).push(e); }
  return [...m.values()].map((list) => ({ person: list[0].person ?? '', entries: list }));
}

/**
 * The cards of a pile in order (22.12., user: „hellos in similar nach Name geclustert“ · „andere Hellos gesondert beiseite“):
 * one name side by side, those set aside behind all others.
 */
export function pileOrder(cards) {
  const names = new Map();
  for (const c of cards) { const k = `${c.aside ? 1 : 0} ${c.person}`; if (!names.has(k)) names.set(k, []); names.get(k).push(c); }
  const all = [...names.values()].flat();
  return [...all.filter((c) => !c.aside), ...all.filter((c) => c.aside)];
}

/** How many of the cards shown stand apart (set aside); while someone lies in the line the cards are what was found for her: none (compose: similar-flow.js A.data.compose). */
export const apartOf = (cards, compose = null) => (compose?.carried ? 0 : cards.filter((c) => c.aside).length);

/**
 * Those set aside stand apart (22.12.): small cards in a row at the lagoon's far side from the take – along its top, or down its
 * left where Similar stands beside the take or is more than twice as wide as high –, closer together the more they are; the
 * others have the rest of the box. n: how many · → { rest: the box of the others, points: [{ i, x, y, s }] }
 * Limits: 36–54 px a card at k = 1 (a fifth of the box's shorter side) · up to two rows, then they lie over one another.
 */
export function asideRow(n, box, { beside = false, k = 1 } = {}) {
  if (!n) return { rest: box, points: [] };
  const left = beside || box.w > 2 * box.h, along = left ? box.h : box.w, across = left ? box.w : box.h, gap = 8 * k;
  const s = Math.max(36 * k, Math.min(54 * k, box.w / 5, box.h / 5)), fit = Math.max(1, Math.floor((along + gap) / (s + gap)));
  const rows = Math.min(across > 5 * (s + gap) ? 2 : 1, Math.ceil(n / fit)), per = Math.ceil(n / rows), step = per > 1 ? Math.min(s + gap, (along - s) / (per - 1)) : 0;
  const points = Array.from({ length: n }, (_, i) => { const a = s / 2 + (i % per) * step, b = s / 2 + Math.floor(i / per) * (s + gap); return { i, x: box.x + (left ? b : a), y: box.y + (left ? a : b), s }; });
  const away = rows * (s + gap) + gap;
  return { rest: left ? { ...box, x: box.x + away, w: Math.max(40 * k, box.w - away) } : { ...box, y: box.y + away, h: Math.max(40 * k, box.h - away) }, points };
}

/**
 * The lagoon: n cards in a box, no overlaps; the best match lies nearest the take (the bottom row's middle when above it,
 * the right column's middle when beside), the rest in rows further out, a little smaller and loosely offset, so it
 * reads as a lagoon. → [{ i, x, y, s }]
 */
export function lagoonPoints(n, box, { beside = false, k = 1 } = {}) {
  const count = Math.min(n, MANY);
  if (!count) return [];
  const gap = 10 * k;
  const s0 = Math.max(48 * k, Math.min(130 * k, Math.sqrt((box.w * box.h) / count) * 0.72));
  const along = beside ? box.h : box.w, across = beside ? box.w : box.h;
  const per = Math.max(1, Math.floor((along + gap) / (s0 + gap)));
  const out = [];
  for (let i = 0; i < count; i++) {
    const row = Math.floor(i / per), j = i % per, inRow = Math.min(per, count - row * per);
    const s = s0 * Math.max(0.62, 1 - row * 0.1);
    const order = j % 2 ? (j + 1) / 2 : -j / 2; // from the middle outwards
    const a = along / 2 + order * (s0 + gap) - (inRow % 2 ? 0 : (s0 + gap) / 2); // an even row sits between the odd ones
    const b = across - (s0 / 2 + row * (s0 * 0.92 + gap)) - ((i * 37) % 11) * k; // a little loose
    if (b < s / 2) break;
    const x = beside ? box.x + b : box.x + a, y = beside ? box.y + a : box.y + b;
    out.push({ i, x: Math.max(box.x + s / 2, Math.min(box.x + box.w - s / 2, x)), y: Math.max(box.y + s / 2, Math.min(box.y + box.h - s / 2, y)), s });
  }
  return out;
}

/**
 * The older lines stacked between the button and the window, chosen and ordered by the same rails as the lagoon
 * (27.11., user: no other elements – the date, the dune, who / sharing point and the initial letters narrow and sort
 * them). A line passes when one of its takes passes (passes); the open rail sorts – letters by the line's first word,
 * else by its newest take, each in its rail's direction. lines: the take's lines (the last is the open one) ·
 * entryOf: take → { t, words, person, sharing, dune } · → the indexes of the older lines, in order
 */
export function stackOrder(lines, f, entryOf, now = Date.now()) {
  const older = [...Array(Math.max(0, lines.length - 1)).keys()];
  const all = older.map((n) => ({ n, takes: lines[n].takes.map(entryOf) }));
  // 13.12. (user: „Nur die aktuellen bisherige lines (so wie aktueller bevorstehender Context unten) und in der gelben
  // bubbles alles“): the stack holds the lines of today, at least the newest one; every line lies in ≡ (its lagoon)
  const day = new Date(now); day.setHours(0, 0, 0, 0);
  const newest = all.reduce((m, r) => Math.max(m, ...r.takes.map((e) => e.t ?? 0)), 0);
  const rows = all.filter((r) => r.takes.some((e) => (e.t ?? 0) >= day.getTime() || (e.t ?? 0) === newest));
  const kept = f ? rows.filter((r) => r.takes.some((e) => passes(e, f))) : rows;
  const when = (r) => Math.max(0, ...r.takes.map((e) => e.t ?? 0)), first = (r) => String(r.takes.flatMap((e) => e.words ?? [])[0] ?? '').toLocaleLowerCase('de');
  if (f?.open === 'initial') { const dir = f.order?.initial === 'za' ? -1 : 1; kept.sort((a, b) => dir * first(a).localeCompare(first(b), 'de') || when(b) - when(a)); }
  else { const dir = f?.order?.date === 'old' ? -1 : 1; kept.sort((a, b) => dir * (when(b) - when(a)) || b.n - a.n); }
  return kept.map((r) => r.n);
}

/**
 * A take changed by the person it is from (29.11., user: „wenn von mir, braucht es keinen zusätzlichen Take, sondern
 * ist das Ergänzung“): Similar shows it once, as it is now. The version below stays in the store (nothing is
 * overwritten) and in the lines that name it. Someone else's chain on top of it hides nothing: hers stays hers, mine
 * is mine. isVersion(chain): whether a chain on top counts (similar-flow.js: a take, not what a model heard in it).
 * Cost: the chains that point to this one (the index's weave), ≤ a handful per take. → true = a later version exists
 */
export function changedSince(chain, tables, isVersion = () => true) {
  if (!chain) return false;
  const who = chain.head?.['@'] ?? '';
  for (const k of tables.weave.get(chain.key) ?? []) {
    const up = tables.chains.get(k);
    if (up && up.below === chain.key && (up.head?.['@'] ?? '') === who && isVersion(up)) return true;
  }
  return false;
}
