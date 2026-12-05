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
//            usedAt     room used at a point in time: the last count on or before it (atlas), else now
//            lineOf     one line, each card as wide as its room given (else as it is used), scale = px per byte;
//                       zoomed out the cards push together to thin slivers – nothing is joined into groups
//            shownIn    which cards a window of the line shows: two binary searches
//            stubsOf    the part of each stream that lies on one card: where it went, where it came from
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

/** One line: [{ item, x, w }] in bytes (x, w as bytes from the start), each card as wide as its room given. */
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
