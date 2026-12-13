// similar-zoom.js — the metadata of Similar by zooming (21.11., user): where two fingers spread or squeeze decides
// which metadata, how far decides how fine.
//
// Purpose:   zones in the lagoon: left = initial letters · right = date · top = dune (where it was) · bottom (next to
//            the take) = who (sharing point, person) · the middle stays the lagoon's own zoom (similar-view.js zoomed).
//            Each has a ladder from coarse to fine; spread = finer, squeeze = coarser, quite together = bundled, quite
//            apart = one by one, sorted by it (the arrow of its selection view turns the order):
//              date     year → month → day → one by one
//              initial  first letter → two letters → whole word → one by one
//              who      sharing point → person → one by one
//              dune     cell (o_) → name (°) → one by one
//              template its elements, in its order (spread on a template card, 21.11.)
//            A bundle tapped or spread open = only it (value.bundle), one step finer; squeezed again = back.
//            The rails (26.11., user): the zone that is open shows its values as a bar along its edge – letters left,
//            the calendar right (years, months or days, each under its year or month) – at the step the lagoon is
//            bundled by, so one sees what a zoom does; one by one = the finest step that still fits the bar
//            (RAIL_MAX values). A value tapped = only that (letters: several; calendar: one span, a second value = from … to).
//            Several at once (28.11., user: "Metadatenauswahl sollen mehrere gleichzeitig möglich sein"): the rails of
//            letters, date and dune stay open beside one another (opened; open = the one touched last, it takes a
//            zoom in the middle), what is chosen on each narrows together. And the lagoon is arranged by up to two
//            senses: group (the first) and cross (a second one zoomed while the lagoon is bundled by the first;
//            always bundled). A third comes instead of the second – the lagoon turns (similar-arrange.js, turn.js).
//            A cell of both tapped = only what is in it, one by one (value.cell); squeezed = both again.
// Depends:   similar-view.js (initialOf)
// Test:      tests/ui.test.mjs
// Limits:    ≤ 40 bundles shown (MANY); times as the device's local calendar; a rail lists ≤ RAIL_MAX = 24 values
//            before it takes the next coarser step (24 × 26 px = 624 px: more than a phone's lagoon, so it scrolls).

import { initialOf, MANY } from './similar-view.js';
import { parentCell } from './similar-range.js';
import { MAP_RES } from './dune-map.js';

export const LADDERS = { date: ['year', 'month', 'day'], initial: ['letter', 'two', 'word'], who: ['sharing', 'person'], dune: ['cell', 'name'], template: ['element'] };
export const ZONES = ['initial', 'date', 'dune', 'who']; // template: spread on a template card (its elements, value.template)

/** Which zone of the lagoon a point is in (box: Similar's box): a band of 15 % at each edge, at least 44 / 36 px; the middle is the lagoon's. → zone or null */
export function zoneOf(box, pt, k = 1) {
  if (!box || !pt) return null;
  const x = pt.x - box.x, y = pt.y - box.y, side = Math.max(44 * k, box.w * 0.15), band = Math.max(36 * k, box.h * 0.15);
  if (x < 0 || y < 0 || x > box.w || y > box.h) return null;
  // the map: its band at the top edge, as the letters and the date have theirs (10.12., review: „simpel, eindeutig, wo wie Gesten“ –
  // the upper 45 % of the middle was the map's since 02.12., when only a zoom opened it; ◎ tapped opens it now, the middle is the lagoon's)
  if (x < side) return 'initial';
  if (x > box.w - side) return 'date';
  if (y < band) return 'dune';
  if (y > box.h - band) return 'who';
  return null;
}

/** The senses that have a rail (who has none, 28.11.: it is the button). */
export const RAILED = ['initial', 'date', 'dune'];
/**
 * The rails open at once (28.11.), in the order they were opened; the last is f.open. A filter object that only says
 * open (older code, tests) has that one rail; open = null means none.
 */
/** How far a sense is zoomed (06.12.): its step on its ladder (0 = coarsest), or null = one by one / not arranged by it. */
export function levelOf(f, zone) {
  const g = [f?.group, f?.cross, ...(f?.more ?? [])].find((x) => x?.by === zone);
  return g && g.level < (LADDERS[zone]?.length ?? 0) ? g.level : null;
}
export function railsOpen(f) {
  if (!f?.open) return [];
  const list = (f.opened ?? []).filter((z) => RAILED.includes(z) && z !== f.open);
  return RAILED.includes(f.open) ? [...list, f.open] : list;
}
/** Is the lagoon bundled by this group (not one by one)? */
export const MORE = 2; // senses beyond the second: four at once at most (letters, date, dune, who)
export const bundled = (g) => Boolean(g && LADDERS[g.by] && g.level < LADDERS[g.by].length);

/**
 * All takes (29.11., user: „alle verfügbaren Takes, gegebenenfalls geclustert oder scrollbar, zoombar“): more than
 * `many` and nothing arranges (no group, no cell opened) = bundled by date at the finest step that gives ≤ many bubbles
 * (day → month → year; more years than many: the last bubble holds the rest). extra: (step) → Map(key → takes not among
 * the entries: a far sharing point's, lantern.js). A bundle opened from here is a zoom like any other (openBundle).
 * → filters, with group { by: 'date', level, auto: true } when bundled here
 */
export function autoGroup(f, entries, { many = MANY, extra = null } = {}) {
  if (!f || f.group || f.value?.cell) return f;
  const count = (step) => { const keys = new Set(entries.map((e) => bundleKey(e, 'date', step))); for (const k of extra?.(step)?.keys() ?? []) keys.add(k); return keys.size; };
  if (entries.length + [...(extra?.('year')?.values() ?? [])].reduce((a, n) => a + n, 0) <= many) return f;
  const farAt = (step) => [...(extra?.(step)?.values() ?? [])].reduce((a, n) => a + n, 0), farAll = farAt('year');
  const ladder = LADDERS.date, level = [2, 1].find((l) => count(ladder[l]) <= many && farAt(ladder[l]) === farAll) ?? 0; // a step where far takes cannot be told yet (a month counted whole, not by day) is too fine
  return { ...f, group: { by: 'date', level, auto: true } };
}

/**
 * A spread (scale > 1) or squeeze in a zone: the next step of its ladder. group = { by, level }: level < ladder length
 * = bundled at that step, = length = one by one. Squeezed below the coarsest: closed. While the lagoon is bundled by
 * one sense, another zone zoomed = the second sense (cross: always bundled; spread = its finest step, squeeze = its
 * coarsest, below that it goes). A third and a fourth sense zoomed join them (more: [{ by, level }], 28.11., user:
 * "Anordnung als Graph nach Nähe in mehreren Hinsichten") – the lagoon then lies as a graph by nearness in all of them
 * (similar-arrange.js); each steps and goes like the second. The first one closed = the next becomes the first. → filters
 */
/** How far two fingers must go apart or together before a step counts (06.12., user: „leicht zusammenzoome“): 5 %, before 12 %. */
export const LIGHT = 0.05;
/**
 * Opening a rail by zooming wants a strong spread at its edge (10.12., user: „die Metadatenauswahl soll sich spezifischer
 * öffnen und schließen lassen“ → „Tippen + kräftiger Zoom am Rand“): ≥ 30 % apart. A light zoom only steps a rail that
 * is open; shut it goes by a tap on its sign or squeezed far on the rail itself (CLOSE: below 50 % in one go – since 13.12.
 * from any step, user: „durch starkes zusammenzommen der Leisten … die leisten schließen“; gestures-take.js closeRail).
 */
export const STRONG = 0.3;
export const CLOSE = 0.5;
export function zoomZone(f, zone, scale) {
  const ladder = LADDERS[zone], out = scale > 1 + LIGHT, inn = scale < 1 - LIGHT;
  if (!ladder || (!out && !inn)) return f;
  const value = { ...f.value }, g = f.group ?? null, c = f.cross ?? null, more = f.more ?? [];
  const shifted = f.more ? { more: more.slice(1) } : {}; // the first sense goes: every other moves up one
  const rails = { open: zone, opened: RAILED.includes(zone) ? [...railsOpen(f).filter((z) => z !== zone), zone] : railsOpen(f) }; // its rail opens beside the others
  if (inn && value.cell) { const back = value.cell.back ?? {}; delete value.cell; return { ...f, value, group: back.group ?? null, cross: back.cross ?? null, ...(back.more?.length ? { more: back.more } : {}), ...rails, open: f.open ?? zone }; } // out of an opened cell: both senses again
  if (inn && value.bundle?.by === zone) { const level = ladder.indexOf(value.bundle.step); delete value.bundle; return { ...f, value, group: { by: zone, level }, ...rails }; } // out of the opened bundle: bundled again
  if (c?.by === zone) { // the second sense: finer, coarser, below its coarsest = gone
    const level = c.level + (out ? 1 : -1);
    if (level < 0) return { ...f, value, cross: more[0] ?? null, ...shifted, ...rails };
    return { ...f, value, cross: { by: zone, level: Math.min(ladder.length - 1, level) }, ...rails };
  }
  if (more.some((m) => m.by === zone)) { // a further sense of the graph: finer, coarser, below its coarsest = gone
    const level = more.find((m) => m.by === zone).level + (out ? 1 : -1);
    return { ...f, value, more: level < 0 ? more.filter((m) => m.by !== zone) : more.map((m) => (m.by === zone ? { by: zone, level: Math.min(ladder.length - 1, level) } : m)), ...rails };
  }
  if (g && c && g.by !== zone && bundled(g) && zone !== 'template' && g.by !== 'template' && more.length < MORE) return { ...f, value, more: [...more, { by: zone, level: out ? ladder.length - 1 : 0 }], ...rails }; // a third, a fourth: the graph
  if (g && g.by !== zone && g.by !== 'template' && zone !== 'template' && bundled(g)) return { ...f, value, cross: { by: zone, level: out ? ladder.length - 1 : 0 }, ...rails }; // a second sense
  const own = g?.by === zone ? g : null;
  let level = own ? own.level + (out ? 1 : -1) : out ? ladder.length : 0;
  if (level < 0 && scale > CLOSE) level = 0; // only squeezed far (below 50 % in one go) on the rail itself does it close (02.12., user: „erst wenn ich ganz weit zusammenziehe“)
  if (level < 0) { // below the coarsest: closed; the second sense, if any, is the first now
    const left = railsOpen(f).filter((z) => z !== zone);
    return { ...f, value, group: c, cross: more[0] ?? null, ...shifted, open: f.open === zone ? left.at(-1) ?? null : f.open, opened: left };
  }
  level = Math.min(ladder.length, level);
  return { ...f, value, group: { by: zone, level }, cross: level < ladder.length ? c : null, ...(f.more && level >= ladder.length ? { more: [] } : {}), ...rails };
}

/**
 * A sense's sign tapped while its rail is shut (28.11.): the rail opens beside the others. 13.12. (user: „Bei geöffneten
 * leisten/metadatenauswahl … genau diese für die Lagoon nutzen“): the lagoon is arranged by exactly the rails that are
 * open – the first alone = one by one, sorted by it (as before); each further one joins as the next sense at its finest
 * step (the first is bundled at its finest then, so both can arrange), up to four (2 + MORE). A sense of a rail that is
 * shut (the date bundling all takes by itself) leaves; who (from the button) stays. → filters
 */
export function openRail(f, zone) {
  const opened = [...railsOpen(f).filter((z) => z !== zone), zone];
  const senses = [f.group, f.cross, ...(f.more ?? [])].filter((x) => x && LADDERS[x.by] && x.by !== 'template' && (!RAILED.includes(x.by) || opened.includes(x.by)));
  if (senses.some((x) => x.by === zone)) return { ...f, open: zone, opened };
  if (!senses.length) return zoomZone({ ...f, group: null, cross: null, ...(f.more ? { more: [] } : {}) }, zone, 1.2);
  const finest = (by) => LADDERS[by].length - 1;
  const [group, cross = null, ...more] = [bundled(senses[0]) ? senses[0] : { by: senses[0].by, level: finest(senses[0].by) }, ...senses.slice(1), { by: zone, level: finest(zone) }].slice(0, 2 + MORE);
  return { ...f, group, cross, more, open: zone, opened };
}

/** A sense's rail shut: what was chosen on it stays chosen; the lagoon is no longer arranged by it (the second sense becomes the first). → filters */
export function closeZone(f, zone) {
  const value = { ...f.value }, left = railsOpen(f).filter((z) => z !== zone);
  if (value.bundle?.by === zone) delete value.bundle;
  if (value.cell?.parts?.some((p) => p.by === zone)) delete value.cell;
  const order = [f.group, f.cross, ...(f.more ?? [])].filter((x) => x && x.by !== zone), [group = null, cross = null, ...more] = order; // whoever stays moves up
  return { ...f, value, group, cross: group && bundled(group) ? cross : null, ...(f.more ? { more: group && bundled(group) ? more : [] } : {}), open: f.open === zone ? left.at(-1) ?? null : f.open, opened: left, full: f.full === zone ? null : f.full };
}

/**
 * A cell of the arranged lagoon tapped (28.11.): only what is in it, one by one. parts: [{ by, step, key | keys }] –
 * one part (a row, a column, an area of the map) or two (a cell). Squeezed again = the arrangement it came from (zoomZone). → filters
 */
export function openCell(f, parts) {
  const first = parts[0], by = Array.isArray(first?.by) ? first.by[0] : first?.by; // a node of the graph: one part over all its senses
  if (!first || !LADDERS[by]) return f;
  return { ...f, value: { ...f.value, cell: { parts, back: { group: f.group ?? null, cross: f.cross ?? null, ...(f.more?.length ? { more: f.more } : {}) } } }, group: { by, level: LADDERS[by].length }, cross: null, ...(f.more ? { more: [] } : {}) };
}
/** Is an entry in the cell that was opened? */
export const inCell = (e, cell, f = null) => !cell || cell.parts.every((p) => (p.keys ?? [p.key]).includes(Array.isArray(p.by) ? p.by.map((b, i) => bundleKey(e, b, p.step[i], f)).join(JOIN) : bundleKey(e, p.by, p.step, f)));
/** Between the keys of a graph's node: one key per sense. */
export const JOIN = '\u001f';

/**
 * A bundle opened (tapped or spread): only what is in it, one step finer. A step at which all of it would lie in one
 * bundle again is passed over (29.11., user: „ein Monat mit nur einem Tag“ – the month opens straight to its takes).
 * entries: what the lagoon holds (without them: one step, as before). → filters
 */
export function openBundle(f, key, entries = null) {
  const g = f.group, ladder = LADDERS[g?.by];
  if (!ladder || g.level >= ladder.length) return f;
  let bundle = { by: g.by, step: ladder[g.level], key }, level = g.level + 1;
  const inside = entries && g.by !== 'template' ? entries.filter((e) => bundleKey(e, bundle.by, bundle.step, f) === key) : null;
  while (inside?.length && level < ladder.length) {
    const keys = new Set(inside.map((e) => bundleKey(e, g.by, ladder[level], f)));
    if (keys.size !== 1) break;
    bundle = { by: g.by, step: ladder[level], key: [...keys][0] }; level++;
  }
  return { ...f, value: { ...f.value, bundle }, group: { ...g, level } };
}

/**
 * After a zoom in a zone (29.11.): a step at which the whole lagoon would be one bundle says nothing – finer goes on to
 * the next step that tells them apart (one year only: straight to its months), coarser goes on down and stays where it
 * was when none tells them apart (10.12.; before: it closed); newly bundled = the coarsest step that tells them apart.
 * before: the filters before the zoom. → filters
 */
export function passSingle(f, before, entries) {
  const g = f.group, ladder = LADDERS[g?.by];
  if (!ladder || !entries?.length || g.by === 'template' || f.cross || f.value?.cell || f.value?.bundle) return f;
  const was = before?.group?.by === g.by ? before.group.level : null, finer = was == null || g.level > was; // newly bundled (squeezed from one by one): the coarsest step that tells them apart
  const one = (level) => level < ladder.length && new Set(entries.map((e) => bundleKey(e, g.by, ladder[level], f))).size === 1;
  let level = g.level;
  if (finer) while (one(level)) level++;
  else { while (level >= 0 && one(level)) level--; if (level < 0) return { ...f, group: { ...g, level: was ?? 0 } }; } // nothing coarser tells them apart: it stays where it was – a rail shuts only squeezed far or tapped (10.12., review: all takes in one year, a light squeeze shut the date rail)
  return level === g.level ? f : { ...f, group: { ...g, level } };
}

const two = (n) => String(n).padStart(2, '0');
/** The bundle an entry belongs to at one step. → key (also its label) */
export function bundleKey(e, by, step, f = null) {
  if (by === 'date') { const d = new Date(e.t || 0); return step === 'year' ? `${d.getFullYear()}` : step === 'month' ? `${d.getFullYear()}.${two(d.getMonth() + 1)}` : `${d.getFullYear()}.${two(d.getMonth() + 1)}.${two(d.getDate())}`; }
  if (by === 'initial') { const w = String(e.words?.[0] ?? '').trim(); return step === 'letter' ? initialOf(w) || '–' : step === 'two' ? w.slice(0, 2).toLocaleUpperCase('de') || '–' : w || '–'; }
  if (by === 'who') return (step === 'sharing' ? e.sharing?.[0] : e.person) || '–';
  if (by === 'dune' && /^area\d$/.test(step)) { const id = e.dune ? parentCell(e.dune, MAP_RES[Number(step.slice(4))]) : null; return id ? `o_${id}` : '–'; } // the map's areas (28.11.): region (area0), surroundings (area1), the cell (area2)
  if (by === 'dune') return (step === 'cell' ? e.dune : e.where ?? e.dune) || '–';
  if (by === 'template') { const have = new Set((e.words ?? []).map((w) => w.toLowerCase())); const ws = (f?.value?.template ?? []).find((x) => x.some((w) => have.has(w.toLowerCase()))); return ws ? ws.join(' ') : '–'; }
  return '–';
}

/** Is an entry in the bundle that was opened? */
export const inBundle = (e, b, f = null) => !b || bundleKey(e, b.by, b.step, f) === b.key;

/** The lagoon bundled at the group's step, or null (one by one). → [{ key, label, entries }] in the selection's order */
export function bundlesOf(entries, f, { near = null } = {}) {
  const g = f.group, ladder = LADDERS[g?.by];
  if (!ladder || g.level >= ladder.length) return null;
  if (g.by === 'template') { // a template's elements in its order (21.11.): each take of it a bundle, what fits its words falls in
    const els = f.value.template ?? [], label = (ws) => ws.join(' ');
    const out = els.map((ws) => ({ key: label(ws), label: label(ws), entries: [] })), rest = [];
    for (const e of entries) { const have = new Set((e.words ?? []).map((w) => w.toLowerCase())); const i = els.findIndex((ws) => ws.some((w) => have.has(w.toLowerCase()))); (i >= 0 ? out[i].entries : rest).push(e); }
    return [...out, ...(rest.length ? [{ key: '–', label: '…', entries: rest }] : [])];
  }
  const m = new Map();
  for (const e of entries) { const k = bundleKey(e, g.by, ladder[g.level]); if (!m.has(k)) m.set(k, []); m.get(k).push(e); }
  const down = backwards(f, g.by), list = [...m].map(([key, list]) => ({ key, label: key, entries: list }));
  if (g.by === 'dune' && near) return list.sort((a, b) => (down ? -1 : 1) * (nearness(b.entries[0]?.dune, near) - nearness(a.entries[0]?.dune, near))); // near → far (26.11.)
  return list.sort((a, b) => (down ? -1 : 1) * a.key.localeCompare(b.key, 'de', { numeric: true }));
}

/**
 * How near two dunes are, without a map library (26.11.): the finest H3 resolution at which they share their cell –
 * 5 = the same cell (≈ 250 km²), 4 its surroundings (≈ 1,800 km²), 3 the region (≈ 12,000 km²) … 0 the same base cell,
 * −1 not even that (another part of the world), −2 one of them has no dune. Ort's arrow: near → far.
 */
export function nearness(a, b) {
  if (!a || !b) return -2;
  for (let res = 5; res >= 0; res--) { const pa = parentCell(a, res); if (pa && pa === parentCell(b, res)) return res; }
  return -1;
}

/** One by one, sorted by the zone that was zoomed (date, initial; who and dune by their name), else as found. */
/** The view's arrow turned (22.11.): date newest first by default, the others A → Z. */
export const backwards = (f, by) => (by === 'date' ? f.order?.date !== 'old' : f.order?.[by] === 'za');
export function sortedBy(entries, f, { near = null } = {}) {
  const by = f.group?.by, dir = backwards(f, by) ? -1 : 1;
  if (!by) return entries;
  if (by === 'date') return [...entries].sort((a, b) => dir * (a.t - b.t));
  if (by === 'dune' && near) return [...entries].sort((a, b) => dir * (nearness(b.dune, near) - nearness(a.dune, near))); // near → far from the take's dune (26.11.), turned: far → near
  const step = LADDERS[by].at(-1);
  return [...entries].sort((a, b) => dir * bundleKey(a, by, step, f).localeCompare(bundleKey(b, by, step, f), 'de'));
}

// ---------- the rails (26.11.) ----------

/** What a rail can list: the calendar down to days; letters never whole words (too long for a bar of 40 px). */
export const RAIL_STEPS = Object.freeze({ date: ['year', 'month', 'day'], initial: ['letter', 'two'] });
export const RAIL_MAX = 24;

/** Does a word begin with a rail's key ('A', 'AP', '#' = a digit)? */
export const beginsWith = (word, key) => { const w = String(word ?? '').trim().toLocaleUpperCase('de'); return key === '#' ? /^\d/.test(w) : Boolean(key) && w.startsWith(String(key).toLocaleUpperCase('de')); };

/** Every key of an entry at a step: its day, month or year; for letters every one of its words (they are equal, on one level). */
export function keysOf(e, by, step) {
  if (by !== 'initial') return [bundleKey(e, by, step)];
  return [...new Set((e.words ?? []).flatMap((x) => String(x).split(/\s+/)).map((w) => (step === 'letter' || /^\d/.test(w) ? initialOf(w) : w.slice(0, 2).toLocaleUpperCase('de'))).filter(Boolean))]; // a number is '#' at both steps
}

/**
 * The step a rail shows. The calendar: the step the lagoon is bundled by, else (one by one) the finest that fits the
 * bar. Letters: the first letter – the index everybody knows – and the first two only while the lagoon is bundled by two.
 */
export function railStep(entries, f, by, max = RAIL_MAX) {
  const steps = RAIL_STEPS[by] ?? [], g = f.group?.by === by ? f.group : null;
  if (by === 'initial') return g?.level === 1 ? 'two' : 'letter';
  if (g && g.level < LADDERS[by].length) return steps[Math.min(g.level, steps.length - 1)];
  for (let i = steps.length - 1; i > 0; i--) if (new Set(entries.flatMap((e) => keysOf(e, by, steps[i]))).size <= max) return steps[i];
  return steps[0];
}

/** The span of a calendar key in ms (local time): '2026' · '2026.11' · '2026.11.26' → [from, to]. */
export function periodRange(key) {
  const [y, m, d] = String(key).split('.').map(Number);
  if (!Number.isFinite(y)) return null;
  const from = new Date(y, (m || 1) - 1, d || 1), to = d ? new Date(y, m - 1, d + 1) : m ? new Date(y, m, 1) : new Date(y + 1, 0, 1);
  return [from.getTime(), to.getTime() - 1];
}

/** A calendar key as it is read: '2026' · 'Nov' (with '26 when years differ) · '26.' */
export function periodLabel(key, lang = 'de', { year = false } = {}) {
  const [y, m, d] = String(key).split('.');
  if (d) return `${Number(d)}.`;
  if (!m) return y;
  let name = m;
  try { name = new Intl.DateTimeFormat(lang, { month: 'short' }).format(new Date(Number(y), Number(m) - 1, 1)).replace(/\.$/, ''); } catch { /* an unknown language: the number */ }
  return year ? `${name} ’${y.slice(2)}` : name;
}

/**
 * What a rail lists. entries: the results before any choice narrows them (a choice can always be taken back).
 * → { step, values: [{ key, n, head }] } – head: the year over its months, the month over its days (it can be tapped
 * too: the whole of it); in the view's order (date: newest first unless turned; letters A → Z).
 */
export function railValues(entries, f, by, max = RAIL_MAX) {
  const steps = RAIL_STEPS[by];
  if (!steps) return { step: null, values: [] };
  const step = railStep(entries, f, by, max), count = new Map();
  for (const e of entries) for (const k of keysOf(e, by, step)) if (k && k !== '–') count.set(k, (count.get(k) ?? 0) + 1);
  const down = backwards(f, by), keys = [...count.keys()].sort((a, b) => (down ? -1 : 1) * a.localeCompare(b, 'de', { numeric: true }));
  if (by !== 'date' || step === 'year') return { step, values: keys.map((key) => ({ key, n: count.get(key), head: false })) };
  const values = [];
  let over = null;
  for (const key of keys) {
    const parent = key.slice(0, key.lastIndexOf('.'));
    if (parent !== over) { over = parent; values.push({ key: parent, n: keys.filter((k) => k.startsWith(`${parent}.`)).reduce((n, k) => n + count.get(k), 0), head: true }); }
    values.push({ key, n: count.get(key), head: false });
  }
  return { step, values };
}

/** A calendar key as short as a narrow rail holds (28.11.): a day '21.11.' · a month 'Nov' · a year '2026' – ≤ 31 px at 10 px. */
export function shortLabel(key, lang = 'de') {
  const p = String(key ?? '').split('.');
  if (p.length === 3) return `${Number(p[2])}.${Number(p[1])}.`;
  return periodLabel(key, lang);
}

/** From one calendar key to another, whichever comes first (27.11.: a finger drawn along the date's rail). → [from, to] in ms, or null */
export function spanBetween(a, b) {
  const x = periodRange(a), y = periodRange(b);
  return x && y ? [Math.min(x[0], y[0]), Math.max(x[1], y[1])] : null;
}

/**
 * The chosen period pushed along the date's rail (29.11., user: „durch Datum scrollen auf der Metadatenauswahl-Leiste,
 * die wir bereits haben, nicht separat“): the finger came down on the value `from` inside what is chosen and is on
 * `to` now – the whole period moves by as many years, months or days as lie between them and stays as long as it was.
 * span: [from, to] ms · from, to: keys of the same step ('2026' · '2026.11' · '2026.11.29') · → [from, to] ms, or null
 */
export function movedSpan(span, from, to) {
  const a = String(from).split('.').map(Number), b = String(to).split('.').map(Number), unit = a.length;
  if (!span || unit !== b.length || unit > 3 || [...a, ...b].some((x) => !Number.isFinite(x))) return null;
  const delta = unit === 1 ? b[0] - a[0] : unit === 2 ? (b[0] - a[0]) * 12 + b[1] - a[1] : Math.round((Date.UTC(b[0], b[1] - 1, b[2]) - Date.UTC(a[0], a[1] - 1, a[2])) / 864e5);
  if (!delta) return span;
  const add = (ms) => { const d = new Date(ms); return (unit === 1 ? new Date(d.getFullYear() + delta, d.getMonth(), d.getDate(), d.getHours()) : unit === 2 ? new Date(d.getFullYear(), d.getMonth() + delta, d.getDate(), d.getHours()) : new Date(d.getFullYear(), d.getMonth(), d.getDate() + delta, d.getHours())).getTime(); };
  return [add(span[0]), add(span[1] + 1) - 1]; // the end: the first moment after it moved, less one
}

/**
 * The chosen letters pushed along the letters' rail (06.12., user: „einen Bereich markieren und dann diesen über Leiste
 * oder Karte bewegen … in Echtzeit“), as the date's span: the finger came down on `from` inside what is chosen and is on
 * `to` now – the run moves by as many letters, as long as it was, stopping at the rail's ends.
 * keys: the rail's letters in order · chosen: the letters chosen (one run) · → the letters now, or null (from outside it)
 */
export function movedLetters(keys, chosen, from, to) {
  const at = chosen.map((k) => keys.indexOf(k)).filter((i) => i >= 0).sort((a, b) => a - b);
  const i = keys.indexOf(from), j = keys.indexOf(to);
  if (!at.length || i < 0 || j < 0 || !chosen.includes(from) || at.at(-1) - at[0] + 1 !== at.length) return null;
  const shift = Math.max(-at[0], Math.min(keys.length - 1 - at.at(-1), j - i));
  return keys.slice(at[0] + shift, at.at(-1) + shift + 1);
}

/**
 * Did two fingers go apart with a part across (27.11., user: "Aufzoomen vertikal = Leiste, mit horizontalem Anteil =
 * Vollbild")? at / now: where the two fingers went down and where they are. Across = they went at least 24 px
 * further apart sideways, and more than 0.6 of what they went apart upright (steeper than ≈ 59° counts as upright).
 */
export function spreadAcross(at, now) {
  if (!at?.[1] || !now?.[1]) return false;
  const gx = Math.abs(now[0].x - now[1].x) - Math.abs(at[0].x - at[1].x), gy = Math.abs(now[0].y - now[1].y) - Math.abs(at[0].y - at[1].y);
  return gx >= 24 && gx > 0.6 * Math.max(0, gy);
}

/**
 * Which rail two fingers mean at the edge of the large map (06.12.): both came down upright (more apart up than across),
 * their middle in the outer 48 px of the screen – left = the letters, right = the date. at: the two points where they
 * came down · w: the screen's width · → 'initial' | 'date' | null
 */
export function edgeOf(at, w, k = 1) {
  if (!at?.[1]) return null;
  if (Math.abs(at[0].y - at[1].y) <= Math.abs(at[0].x - at[1].x)) return null;
  const x = (at[0].x + at[1].x) / 2, band = 48 * k;
  return x < band ? 'initial' : x > w - band ? 'date' : null;
}

/** Is a calendar key inside the chosen span? */
export const inSpan = (key, span) => { const r = periodRange(key); return Boolean(r && span && r[0] >= span[0] && r[1] <= span[1]); };
