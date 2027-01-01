// cove-line.js — cove as similar over sharing points and streams (05.12., user: „Verallgemeinere das abstrakt
// strukturell“; „in der Linie horizontal scrollbar … zusammenziehen, auseinanderzoomen … statt 7 und 31 Tage wähle ich
// flexibel über die Datumsleiste … Falls nichts ausgewählt wird, alles angezeigt … zusammenschieben, keine Buchstaben
// geclustert“).
//
// Purpose:   the principle: every card has metadata, and the same rails choose among them – date, start, dune, who;
//            nothing chosen = all. A take, a sharing point, an account are cards; a stream is an entry between two:
//              item     { id, label, group?, given, used, days? }   days: atlas's { 'YYYY-MM-DD': [used, …] }
//              entry    { t, from, to, bytes, n, kind? }            t = the hour (or the day) it ran
//            chosenOf   the rails narrow the items (start letters, who); nothing chosen = every item
//            streamsIn  the entries of a span summed: per card in · out, and the ways between two cards
//            usedAt     fjord used at a point in time: the last count on or before it (atlas), else now
//            lineOf     one line, each card as wide as its fjord given (else as it is used), scale = px per byte;
//                       zoomed out the cards push together to thin slivers – nothing is joined into groups
//            shownIn    which cards a window of the line shows: two binary searches
//            stubsOf    the part of each stream that lies on one card: where it went, where it came from
//            copiesOf   the copies between two cards, and what of each lies at both ends now (12.12.)
//            wholeOf    zoomed together past the line: one card per cluster – by cove, or by what the rails chose
//                       (letters, who, tags) – as long as all its fjord given, in as many pieces as it holds cards,
//                       filled as high as they are used on average (06.12.)
//                       stays: what of the in is still there = the fjord grown over the span, at most the in
//                       kinds: out = view · copy · other, in = double · new (a copy counted once, as the device names it)
//                       touched: the bytes of the wavelets still there, read and written in the span, each wavelet once
//                       (entries of kind 'touched': the gateway's touched.mjs, this device's flow-count.js)
//            the clusters (06.12., user: „nach Take, someone, swarm, groups, Connection … clustern“), each keyOf(item):
//              duneKey        the dune where most of a card's takes lie · dunes chosen = a card per chosen dune
//              takeKey        the takes of the take window: a card per take, holding the cards it lies on · none =
//                             by how many takes a card holds: 1+ · 10+ · 100+ …
//              swarmKey       the swarm whose devices moved the most bytes with a card · else the swarm it is
//              connectionKey  cards tied by streams: a card per net, named by its largest card
//            REST '·' = the cards a cluster leaves over
// Depends:   nothing
// Test:      tests/cove.test.mjs
// Limits:    the sums run over every entry of the span at each move of the rail: 100,000 entries ≈ 10 ms · the line
//            any length; only what is in the window is drawn.

const SEP = '\u0001';
const lower = (s) => String(s ?? '').toLowerCase();

/** The rails narrow: initial = start letters, who = names of sharing points, groups, persons. Nothing chosen = all. */
export function chosenOf(items, { initial = [], who = [] } = {}) {
  const ls = initial.map(lower).filter(Boolean), ws = who.map(lower).filter(Boolean);
  return items.filter((x) => (!ls.length || ls.some((l) => lower(x.label).startsWith(l)))
    && (!ws.length || x.me || ws.some((w) => lower(x.label) === w || lower(x.group) === w || lower(x.id) === w)));
}

/** The entries from … to (ms) summed → { at: Map(id → { in, out, reads, writes }), ways: Map('a\u0001b' → bytes), most } */
export function streamsIn(entries, { from = -Infinity, to = Infinity } = {}) {
  const at = new Map(), ways = new Map();
  const get = (id) => at.get(id) ?? at.set(id, { in: 0, out: 0, reads: 0, writes: 0 }).get(id);
  for (const e of entries) {
    if (e.t < from || e.t > to) continue;
    const a = get(e.from), b = get(e.to);
    a.out += e.bytes; a.reads += e.n ?? 1; b.in += e.bytes; b.writes += e.n ?? 1;
    const k = `${e.from}${SEP}${e.to}`;
    ways.set(k, (ways.get(k) ?? 0) + e.bytes);
  }
  let most = 1;
  for (const s of at.values()) most = Math.max(most, s.in, s.out);
  return { at, ways, most };
}
/**
 * The ends of one card's streams (05.12., user: „ein Teil der Verbindung, die auf einem sharing point selbst besteht,
 * sichtbar“): every other end it sent to or got from in the span, the most bytes first.
 * → [{ other, whose, out, in }] (at most `most`)
 */
export function stubsOf(id, entries, { from = -Infinity, to = Infinity, most = 4 } = {}) {
  const ends = new Map();
  for (const e of entries) {
    if (e.t < from || e.t > to || e.from === e.to) continue;
    const other = e.from === id ? e.to : e.to === id ? e.from : null;
    if (other == null) continue;
    const s = ends.get(other) ?? ends.set(other, { other, whose: e.whose ?? '', out: 0, in: 0 }).get(other);
    if (e.from === id) s.out += e.bytes; else s.in += e.bytes;
  }
  return [...ends.values()].sort((a, b) => b.out + b.in - a.out - a.in).slice(0, most);
}
/**
 * The copies between two cards in a span, each way once (12.12., user: „verbinde bei in und out oben und unten Sankey-Diagramme“):
 * bytes = what was copied · both = what of it lies at both ends now. Estimated by shares – a copy names its two cards, a wavelet
 * counted names none: of all the first card copied away the share still there × of all the second got as copies the share still
 * there; every way of a card gets the same shares. A first card without its wavelets counted: nothing at both. → [{ from, to, bytes, both }]
 */
export function copiesOf(items, entries, { from = -Infinity, to = Infinity } = {}) {
  const cells = new Map(items.map((x) => [x.id, x.touched?.cells ?? null])), ways = new Map();
  for (const e of entries) if (e.kind === 'copy' && e.from !== e.to && !(e.t < from || e.t > to)) { const key = `${e.from}${SEP}${e.to}`; ways.set(key, (ways.get(key) ?? 0) + e.bytes); }
  const still = (c, pick) => { let here = 0, all = 0; for (const [key, v] of Object.entries(c ?? {})) { const [origin, , away, gone] = key.split('.'); if (!pick(origin, away)) continue; all += v[0]; if (gone !== '1') here += v[0]; } return all > 0 ? here / all : null; };
  return [...ways].map(([key, bytes]) => {
    const [a, b] = key.split(SEP), sent = still(cells.get(a), (origin, away) => away === '1') ?? 0, got = still(cells.get(b), (origin) => origin === 'copied') ?? (cells.get(b) ? 0 : 1);
    return { from: a, to: b, bytes, both: bytes * sent * got };
  });
}
/** What a cluster leaves over: one card for the rest. */
export const REST = '·';
const inSpan = (e, from, to) => !(e.t < from || e.t > to);
/** The largest of a map's counts, ties by name. Map(key → n) → key | null */
const most = (m) => { let best = null, n = -Infinity; for (const [k, v] of m ?? []) if (v > n || (v === n && String(k) < String(best))) { best = k; n = v; } return n > 0 ? best : null; };

/**
 * By dune (06.12.): tally Map(item id → Map(o_ → takes)) – from the index of this device and the atolls of the far
 * sharing points. chosen: the dunes chosen on the rail → a card per chosen dune the card's takes lie in, in the order
 * chosen; none chosen = the dune most of its takes lie in.
 */
export function duneKey(tally, chosen = []) {
  const cs = chosen.map(String).filter(Boolean);
  return (x) => {
    const t = tally.get(x.id);
    if (!t?.size) return REST;
    return (cs.length ? cs.find((o) => (t.get(o) ?? 0) > 0) : most(t)) ?? REST;
  };
}

/**
 * By take (06.12.): takes [{ label, at: Set(item ids) }] – the takes of the take window, in its order → a card per take,
 * a card in the first take that lies on it. Without takes: counts Map(item id → takes) → by order of size, 1+ · 10+ · 100+.
 */
export function takeKey(takes = [], counts = new Map()) {
  if (takes.length) return (x) => takes.find((t) => t.at.has(x.id))?.label ?? REST;
  return (x) => { const n = counts.get(x.id) ?? 0; return n > 0 ? `${10 ** Math.floor(Math.log10(n))}+` : REST; };
}

/**
 * By swarm (06.12.): devices Map(device id → its swarm's group) – everyone within or touched (8-join/swarm.js) · the
 * streams of the span → the swarm whose devices moved the most bytes with the card. A card no swarm moved with: its own
 * group's swarm, when it is one (groups: the groups with a swarm).
 */
export function swarmKey(entries, devices, { from = -Infinity, to = Infinity, groups = new Set() } = {}) {
  const by = new Map();
  for (const e of entries) {
    if (!inSpan(e, from, to)) continue;
    for (const [dev, card] of [[e.from, e.to], [e.to, e.from]]) {
      const g = devices.get(String(dev).replace(/^q:/, ''));
      if (!g) continue;
      const m = by.get(card) ?? by.set(card, new Map()).get(card);
      m.set(g, (m.get(g) ?? 0) + (e.bytes ?? 0) + 1); // + 1: a stream of 0 bytes still ties
    }
  }
  return (x) => most(by.get(x.id)) ?? (groups.has(x.group) ? x.group : groups.has(x.label) ? x.label : REST);
}

/**
 * By connection (06.12., user: „welche sharing points zu wem connected“): the cards tied by the streams of the span –
 * directly, or through one device both moved with – as one net, named by its largest card (fjord given). Me and the
 * devices counted as one ('q:*') tie nothing: everything I reach would be one net. A card tied to no other card = REST.
 */
export function connectionKey(items, entries, { from = -Infinity, to = Infinity } = {}) {
  const parent = new Map(), find = (a) => { let r = a; while (parent.get(r) !== r) r = parent.get(r); while (parent.get(a) !== r) { const n = parent.get(a); parent.set(a, r); a = n; } return r; };
  const loose = new Set(['q:*', ...items.filter((x) => x.me).map((x) => x.id)]);
  for (const e of entries) {
    if (!inSpan(e, from, to) || loose.has(e.from) || loose.has(e.to) || e.from === e.to) continue;
    for (const a of [e.from, e.to]) if (!parent.has(a)) parent.set(a, a);
    const a = find(e.from), b = find(e.to);
    if (a !== b) parent.set(a, b);
  }
  const ids = new Set(items.map((x) => x.id)), size = new Map(), name = new Map();
  for (const x of items) {
    if (x.me || !parent.has(x.id)) continue;
    const r = find(x.id), g = x.given ?? x.used ?? 0;
    size.set(r, (size.get(r) ?? 0) + 1);
    if (!name.has(r) || g > name.get(r).g) name.set(r, { g, label: x.label ?? x.id });
  }
  return (x) => { if (!ids.has(x.id) || !parent.has(x.id)) return REST; const r = find(x.id); return (size.get(r) ?? 0) > 1 ? name.get(r).label : REST; };
}

export function coveKey(item) {
  if (item.me) return item.id;
  if (item.cove) return item.cove;
  const m = /^[a-z]+:\/\/([^/#]+)/i.exec(String(item.id ?? ''));
  return m ? m[1] : 'cove';
}
/**
 * The whole (06.12., user: „wenn ich zusammenzoome, soll das, was bisher je Konto unterschiedlich gefüllt war, in der
 * Höhe durchschnittlich gefüllt sein … die durchschnittliche Länge sichtbar … wie viele … Clusterung jeweils voll und
 * durchschnittlich“): one card per cluster; keyOf(item) names the cluster (default: its cove). A card = n pieces, as long
 * as all their fjord given; its height filled = used of given on average, at the end of the span; streams between
 * clusters kept as ways, those inside one dropped; in · out of a card = every stream of its members, in all (06.12.: „in
 * und out zusammengefasst, eine Pflasterung über alle“). → { items, entries }
 */
export function wholeOf(items, entries, { keyOf = coveKey, end = Infinity, from = -Infinity } = {}) {
  const of = new Map(), clusters = new Map(), start = Number.isFinite(from) ? from : entries.reduce((a, e) => Math.min(a, e.t ?? Infinity), Infinity); // no span chosen: the first stream read
  for (const x of items) {
    const key = x.me ? x.id : keyOf(x);
    of.set(x.id, key);
    const c = clusters.get(key) ?? clusters.set(key, { id: key, label: x.me ? x.label : key, me: Boolean(x.me), given: 0, used: 0, n: 0, in: 0, out: 0, sizes: [], ids: [], before: 0, known: true, copyIn: 0, copyOut: 0, view: 0, sums: {}, told: 0 }).get(key);
    const used = usedAt(x, end), given = x.given > 0 ? x.given : used;
    c.n += 1; c.used += used; c.given += given;
    if (Number.isFinite(start) && x.days) c.before += usedAt(x, start); else c.known = false; // the fjord used when the span began: atlas's days
    if (c.sizes.length < 2000) { c.sizes.push(given); c.ids.push(x.id); } // each account's fjord given: its dot shows where it lies (06.12.)
  }
  const moved = [];
  for (const e of entries) { // every stream of a member counts for its cluster, inside it too: in and out in all
    const a = clusters.get(of.get(e.from)), b = clusters.get(of.get(e.to));
    if (e.kind === 'touched') { if (a) { for (const [k2, v2] of Object.entries(e)) if (typeof v2 === 'number' && !['t', 'bytes', 'n'].includes(k2)) a.sums[k2] = (a.sums[k2] ?? 0) + v2; for (const [k2, v2] of Object.entries(e.cells ?? {})) { const c2 = ((a.sums.cells ??= {})[k2] ??= [0, 0, 0]); v2.forEach((x, i) => { c2[i] += x; }); } for (const [k2, v2] of Object.entries(e.over ?? {})) { const c2 = ((a.sums.over ??= {})[k2] ??= [0, 0]); v2.forEach((x, i) => { c2[i] += x; }); } a.told += 1; } continue; } // each wavelet once (07.12.) · the 24 cases summed
    if (e.t < from || e.t > end) continue;
    if (e.kind === 'copy') { if (e.from !== e.to) { if (a) a.copyOut += e.bytes; if (b) b.copyIn += e.bytes; } continue; } // a copy's bytes are in the reads and writes already: it only names them
    if (a) { a.out += e.bytes; if (e.kind === 'view') a.view += e.bytes; } if (b) b.in += e.bytes;
  }
  // what of the in is still there (06.12., user: „wenn viel Traffic, kann ja viel dazu und alles wieder weg, und was aktuell da
  // ist, der verbleibende Teil“): the fjord grown over the span, at most the in · null = unknown (a card without atlas's days)
  // the kinds (06.12., user: „bei out wie viel Copy zu anderen sharing points, wie viel Ansichten, wie viel anderes · bei in
  // wie viel aktuell drin, wie viel doppelt, wie viel nicht mehr da“): out = copy + view + other · in = double (a copy of
  // what lies elsewhere) + new · a copy read a take's wavelet too, so the views are counted after the copies
  // touched (07.12., user: „es geht um die Bytes unterschiedlicher Wavelets“): the bytes of the wavelets still there that were read,
  // and written, in the span – each wavelet once · null = a member without it (unknown)
  const out = [...clusters.values()].map(({ before, known, copyIn, copyOut, view, sums, told, ...c }) => {
    const copy = Math.min(c.out, copyOut), views = Math.min(c.out - copy, Math.max(0, view - copy)), double = Math.min(c.in, copyIn);
    return { ...c, given: c.me ? null : c.given || null, piece: c.n ? c.given / c.n : 0, stays: known && c.n ? Math.min(c.in, Math.max(0, c.used - before)) : null,
      kinds: { out: { view: views, copy, other: c.out - copy - views }, in: { double, new: c.in - double } },
      touched: told >= c.n && c.n ? sums : null, before: known && c.n ? before : null }; // before: the fjord used when the span began
  });
  for (const e of entries) {
    if (e.kind === 'touched') continue;
    const from = of.get(e.from) ?? e.from, to = of.get(e.to) ?? e.to;
    if (from !== to) moved.push({ ...e, from, to });
  }
  return { items: out, entries: moved };
}
/** A way's two ends. */
export const endsOf = (key) => key.split(SEP);

/** Room used at a point in time (ms): atlas's last count on or before that day, else what is used now. */
export function usedAt(item, t = Infinity) {
  if (!item.days || !Number.isFinite(t)) return item.used ?? 0;
  const day = new Date(t).toISOString().slice(0, 10);
  let best = null;
  for (const [d, v] of Object.entries(item.days)) if (d <= day && v?.[0] != null && (!best || d > best[0])) best = [d, v[0]];
  return best ? best[1] : item.used ?? 0; // before atlas counted it: what is used now
}

/** One line: [{ item, x, w }] in bytes (x, w as bytes from the start), each card as wide as its fjord given. */
export function lineOf(items) {
  let x = 0;
  const cards = items.map((item) => { const w = Math.max(item.given > 0 ? item.given : item.used ?? 0, 1); const c = { item, x, w }; x += w; return c; });
  return { cards, bytes: x };
}

/** The cards a window shows: from … to in bytes along the line → [i, j) */
export function shownIn(line, from, to) {
  const xs = line.cards;
  let lo = 0, hi = xs.length;
  while (lo < hi) { const m = (lo + hi) >> 1; if (xs[m].x + xs[m].w < from) lo = m + 1; else hi = m; }
  let j = lo;
  while (j < xs.length && xs[j].x <= to) j++;
  return [lo, j];
}

/** Bytes as the eye reads them: 1.2 TB · 340 GB · 12 MB · 0 */
export function bytesShown(b) {
  if (!Number.isFinite(b) || b <= 0) return '0';
  const units = ['B', 'KB', 'MB', 'GB', 'TB', 'PB'];
  let i = 0, v = b;
  while (v >= 1024 && i < units.length - 1) { v /= 1024; i += 1; }
  return `${v >= 100 || i === 0 ? Math.round(v) : v.toFixed(1)} ${units[i]}`;
}
