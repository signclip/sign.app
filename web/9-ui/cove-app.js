// cove-app.js — cove on the screen: the sharing points zoomed together in the sharing menu open it where similar lies, with
// similar's rails (05.12., user: „Verallgemeinere das abstrakt strukturell“; „SomeOnes own buckets“ · 01.01.: „[cove] soll erscheinen
// wenn ich in sharing point die sharing points zusammenzoome“): it stands there at once with the names, the sizes follow as
// each server tells its own.
//
// Purpose:   the principle: cove is similar over sharing points and streams. The rails of similar choose:
//              date     the span on the date rail = the streams of that span, the fjord used at its end; pushed or
//                       moved = summed anew at once (the entries of the span are on the device)
//              start    the first letters narrow the cards · who: sharing points, groups, persons
//              nothing chosen = every card, every stream (the last 31 days are read first)
//            Two ways in:
//              mine     every sharing point I reach – mine, a group's, a someone's own bucket – and this device (what Sign holds on
//                       it, as the browser tells), with the fjord its server tells (WebDAV quota) and what this device moved (2-storage/flow-count.js)
//              all      the moon: every account of its coves (8-join/cove-all.js)
//            Touch on the line (DESIGN grammar of touch: a measure by itself = view · one finger holds, the other
//            pulls = the thing changes): drag across = scroll · two fingers apart · together across = zoom, the line
//            stays under the fingers · together past the whole line = the whole: every cove one card, its sums
//            (06.12.) – together once more = the chord circle (12.12.: every card an arc, the copies between them as chords;
//            a finger drawn round it turns it, held and drawn = the number under it, apart = the whole again, tap an arc = its
//            cards), together once more = cove closes · in the whole apart or tap a cove = its cards · one finger holds a card, the
//            other pulls across = its fjord given, 10 GB a step (the moon's accounts; let go = set) · tap a card = its
//            takes in similar (who) · tap an end of a stream = follow it: a card of the line comes into view, a
//            person's device = her sharing points (who = her), an end I cannot reach shakes · tap or drag on the
//            overview = go there · tap a way = the whole by its nets (connection).
//            The whole clusters by what is chosen where it lives: letters (left rail) · dunes (the map) · a group at who
//            (the sharing menu) = its swarm · takes in the take window · a person at who · else the cove (clusterNow).
// Depends:   cove-view.js, cove-chord.js, 1-model/cove-line.js, 2-storage/flow-count.js
// Test:      tests/cove.test.mjs (mineSource, open, the gestures' arithmetic)
// Limits:    a span longer than read before is read once more (the moon: 31 days per ask and gateway) · one read at
//            a time; the rail moves on while it runs · one small request per sharing point, all side by side; one that stays silent
//            shows what it told last while the app is open, else its name alone.

import { coveView, fitOf } from './cove-view.js';
import { chordView, chordLayout, turnOf, levelAfter } from './cove-chord.js';
import { lineOf, chosenOf, stubsOf, wholeOf, coveKey, streamsIn, usedAt, shownIn, duneKey, takeKey, swarmKey, connectionKey, REST } from '../1-model/cove-line.js';
import { flowsIn, whereOf, ME, touchedHere } from '../2-storage/flow-count.js';
import { layoutOf } from './similar-arrange.js';

const told = new Map(); // a card's id → { used, free } as it was told last, while the app is open: cove opens with it, the newer one follows
const sized = ({ ask, ...card }) => { const r = told.get(card.id); return { ...card, given: r?.free != null ? r.used + r.free : null, used: r?.used ?? 0 }; };
/** What Sign holds on this device (the browser's own count, O(1)) → { used, free: null }, or null: it does not say */
const heldHere = async () => { const used = (await globalThis.navigator?.storage?.estimate?.())?.usage; return Number.isFinite(used) ? { used, free: null } : null; };
/** The store that tells a fjord, inside what wraps it. */
const teller = (store) => { let s = store; for (let i = 0; s && i < 6 && !s.where; i++) s = s.store ?? s.inner ?? null; return s; };
const TOGETHER_MS = 700; // the sizes that come this soon change the line once, a later one by itself
/**
 * The source for mine: me first, then every sharing point I reach. points: [{ label, stores: every way into it – a group has two links }] ·
 * own: this device's LocalStorage, where the days gone by stand as chains (17.12.). It stands at once, each card { id (its address), label,
 * given, used } with what was told last · later(say): every size asked side by side, say({ items, frame, waits }) as they come.
 */
export function mineSource(points, label, own = null, { together = TOGETHER_MS } = {}) {
  const cards = [{ id: ME, label, me: true, ask: heldHere }], same = new Map(); // same: the address of a further way in → its card
  for (const p of points) {
    const ways = p.stores.map((store) => ({ where: whereOf(store), store: teller(store) })).filter((w) => w.where), [first] = ways;
    if (!first || cards.some((c) => c.id === first.where)) continue;
    for (const w of ways.slice(1)) same.set(w.where, first.where);
    cards.push({ id: first.where, label: p.label ?? first.where, ask: async () => {
      const rs = (await Promise.all(ways.map(async (w) => w.store?.fjord?.()).map((r) => r.catch(() => null)))).filter(Boolean);
      return rs.length ? { used: rs.reduce((n, r) => n + r.used, 0), free: rs[0].free } : null;
    } });
  }
  let left = cards.length;
  const now = () => { const items = cards.map(sized); return { items, frame: { total: null, used: items.reduce((n, x) => n + x.used, 0), given: items.reduce((n, x) => n + (x.given ?? x.used), 0) }, waits: left > 0 }; };
  const at = (e) => (same.has(e.from) || same.has(e.to) ? { ...e, from: same.get(e.from) ?? e.from, to: same.get(e.to) ?? e.to } : e);
  return { kind: 'mine', title: label, ...now(),
    later: async (say) => {
      let soon = setTimeout(() => { soon = null; say(now()); }, together);
      await Promise.all(cards.map(async (c) => { const r = await Promise.resolve().then(c.ask).catch(() => null); if (r) told.set(c.id, r); left -= 1; if (!soon && left) say(now()); }));
      clearTimeout(soon); say(now());
    },
    load: async (from, to) => [...(await flowsIn(own, from, to)), ...(await touchedHere(from, to))].map(at) }; // each wavelet once, over the span (07.12. · 11.12.); the days before pocket from their chains (17.12.)
}
/** How cove comes: what was zoomed together goes on into the line – a little larger, then as it stands; with less motion it only fades in. */
const comes = (el) => el.animate?.(globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches ? [{ opacity: 0 }, { opacity: 1 }] : [{ opacity: 0, transform: 'scale(1.18)' }, { opacity: 1, transform: 'none' }], { duration: 260, easing: 'cubic-bezier(.2, .7, .2, 1)' });

/** Zoom across: the new scale and scroll so that the point under the fingers stays. → { scale, x } */
export function zoomAt({ scale, x }, factor, at, box, line) {
  const least = line.cards.reduce((m, c) => Math.min(m, c.w), Infinity), fit = fitOf(line, box);
  const s = Math.max(fit, Math.min(400 / Math.max(1, Number.isFinite(least) ? least : 1), scale * factor)); // from the whole line to the smallest card 400 px wide
  const byte = (x + (at - box.x)) / scale;
  return { scale: s, x: Math.max(0, Math.min(line.bytes * s - box.w, byte * s - (at - box.x))) };
}

/** Steps of the pull: every 25 % wider or narrower between the fingers = one step (10 GB). */
export const stepsOf = (factor) => Math.round(Math.log(Math.max(0.05, factor)) / Math.log(1.25));
/** One finger stayed where it began (≤ 14 px) → its index, else -1. */
export function heldFinger(ev, near = 14) {
  if (!ev.at || !ev.now) return -1;
  const moved = ev.at.map((a, i) => Math.hypot(ev.now[i].x - a.x, ev.now[i].y - a.y));
  return moved[0] <= near && moved[1] > near ? 0 : moved[1] <= near && moved[0] > near ? 1 : -1;
}

/** A: the app (st, data, dispatch, paint, lookInside) → { open, close, paint(L), owns(ev), gesture(ev) } */
export function coveOf(A) {
  const D = () => A.data.cove;
  const spanOf = () => { const f = A.st.filters; return f?.on?.date && f.value?.date ? f.value.date : null; };
  const whoNow = () => { const v = A.st.filters?.value ?? {}; return [...(v.sharing ?? []), ...(v.name ?? [])]; };
  /** who chosen that is a swarm (a group whose swarm was read in the sharing menu): it clusters the whole, it does not narrow it. */
  const swarmsChosen = () => { const { groups } = swarmsNow(); return whoNow().filter((w) => groups.has(w)); };
  const chosenNow = (c) => { const f = A.st.filters, v = f?.value ?? {}, swarms = new Set(swarmsChosen()); return chosenOf(c.items, { initial: f?.on?.initial === false ? [] : v.initial ?? [], who: whoNow().filter((w) => !swarms.has(w)) }); };
  /** What this device knows of each card's takes: Map(item id → Map(o_ → takes)) · Map(item id → takes) · Map(wavelet name → item id). Built once per index. */
  let known = null;
  const knownNow = () => {
    const index = A.index, far = A.lantern?.names ?? [];
    if (known && known.index === index && known.far === far.join()) return known;
    const idOf = new Map((A.sources ?? []).map((src) => [src.name, src.name === 'own' ? ME : whereOf(src.store) ?? src.name]));
    const dunes = new Map(), counts = new Map(), wavelets = new Map(), plus = (m, k, n = 1) => m.set(k, (m.get(k) ?? 0) + n);
    for (const e of index?.tables?.strands?.values?.() ?? []) {
      if (e.kind !== 'x' || !e.head || !e.from?.store) continue;
      const id = idOf.get(e.from.store) ?? e.from.store, o = e.head.id?.o;
      plus(counts, id);
      if (o) plus(dunes.get(id) ?? dunes.set(id, new Map()).get(id), String(o).startsWith('o_') ? o : `o_${o}`);
      if (e.from.path) wavelets.set(String(e.from.path).split('/').pop(), id);
    }
    for (const name of far) { // a far sharing point: its counts from its atolls
      const id = idOf.get(name) ?? name, dunes = A.lantern.byOf?.(name, 'dune'), who = A.lantern.byOf?.(name, 'who');
      for (const [o, n] of dunes ?? []) plus(dunes.get(id) ?? dunes.set(id, new Map()).get(id), String(o).startsWith('o_') ? o : `o_${o}`, n);
      for (const [, n] of who ?? []) plus(counts, id, n);
    }
    return (known = { index, far: far.join(), dunes, counts, files: wavelets });
  };
  /** The takes of the take window: each with the cards it lies on. */
  const takesNow = () => {
    const guest = A.st.lines?.find?.((l) => l.guest), line = guest?.takes ?? [], { files: wavelets } = knownNow(), out = []; // the takes put into the take window from similar
    for (const t of line) {
      const path = String(t.id ?? '').replace(/^guest:/, ''), guest = A.data.guestAt?.[t.id], at = new Set();
      const there = wavelets.get(path.split('/').pop()); if (there) at.add(there);
      const w = guest?.chainStore ? whereOf(guest.chainStore) : null; if (w) at.add(w);
      if (!at.size) at.add(ME); // found on no sharing point: on this device
      const words = (Array.isArray(t.context) ? t.context : String(t.context ?? '').split(/\s+/)).filter(Boolean).slice(0, 2).join(' ');
      out.push({ label: words || path.split('/').pop() || '·', at });
    }
    return out;
  };
  /** The swarms as last read (share-swarm.js): device → its group · the groups with a swarm. */
  const swarmsNow = () => {
    const devices = new Map(), groups = new Set();
    for (const w of A.engine?.whereAll?.() ?? []) {
      if (!w?.label) continue;
      groups.add(w.label);
      for (const id of w.starts ?? []) if (id && !devices.has(id)) devices.set(id, w.label);
      for (const t of w.touches ?? []) for (const d of [t.giver?.device, t.taken?.device]) if (d && !devices.has(d)) devices.set(d, w.label);
    }
    return { devices, groups };
  };
  /**
   * What the whole clusters by – each where it is chosen (06.12., user: „Düne über die map auswählbar, clusterbar · cove
   * über das sharing menu · Take über das Takefenster · swarm im sharing menu auffindbar und auswählbar · Date über die
   * Leiste“): the letters on the left rail · the dunes tapped on the map · a group chosen at who (the sharing menu) = its
   * swarm · takes put into the take window from similar · a way tapped = the nets of the ways (connection) · a person
   * chosen at who = her · nothing = the cove, as the sharing menu has them. The date rail chooses the span for all.
   * → { by, keyOf }
   */
  const clusterNow = (c = D() ?? {}) => {
    const f = A.st.filters, v = f?.value ?? {}, letters = f?.on?.initial === false ? [] : (v.initial ?? []).map((l) => String(l).toLowerCase());
    const dunes = f?.on?.dune ? (v.dune ?? []).map((o) => (String(o).startsWith('o_') ? o : `o_${o}`)) : [];
    const span = spanOf(), within = { from: span?.[0] ?? -Infinity, to: span?.[1] ?? Infinity };
    if (letters.length) return { by: 'letters', keyOf: (x) => (letters.find((l) => String(x.label ?? '').toLowerCase().startsWith(l)) ?? REST).toUpperCase() };
    if (dunes.length) return { by: 'dune', keyOf: duneKey(knownNow().dunes, dunes) };
    const swarms = swarmsChosen();
    if (swarms.length) { const { devices } = swarmsNow(), mine = new Map([...devices].filter(([, g]) => swarms.includes(g))); return { by: 'swarm', keyOf: swarmKey(c.entries ?? [], mine, { ...within, groups: new Set(swarms) }) }; }
    const takes = takesNow();
    if (takes.length) return { by: 'take', keyOf: takeKey(takes) };
    if (c.by === 'connection') return { by: 'connection', keyOf: connectionKey(c.items ?? [], c.entries ?? [], within) };
    const who = whoNow().map((w) => String(w).toLowerCase());
    if (who.length) return { by: 'who', keyOf: (x) => who.find((w) => String(x.group ?? '').toLowerCase() === w || String(x.label ?? '').toLowerCase() === w) ?? REST };
    return { by: 'cove', keyOf: coveKey };
  };
  const keyOfNow = () => clusterNow().keyOf;
  /** The number under a finger: the smallest mark that holds the point, its words beside the finger · no point = away. */
  const scrub = (x, y) => {
    const root = document.getElementById('cove'); if (!root) return;
    let tip = root.querySelector('.cv-scrub');
    if (x == null) { tip?.remove(); return; }
    let best = null, area = Infinity;
    for (const el of root.querySelectorAll('[data-num]')) { const r = el.getBoundingClientRect(), a = r.width * r.height; if (x >= r.left - 6 && x <= r.right + 6 && y >= r.top - 6 && y <= r.bottom + 6 && a < area) { best = el; area = a; } }
    if (!best) { tip?.remove(); return; }
    if (!tip) { tip = document.createElement('span'); tip.className = 'cv-scrub'; root.append(tip); }
    const at = root.getBoundingClientRect();
    tip.textContent = best.getAttribute('data-num');
    tip.style.left = `${Math.max(4, Math.min(at.width - 180, x - at.left - 90))}px`; tip.style.top = `${Math.max(4, y - at.top - 56)}px`;
  };
  /** The line sorted (06.12., user: „Sortierung der Konten nach Größe gefüllt, gegeben, in, out, und dann eine Auswahl und davon Durchschnitt“): the largest first, me first of all. */
  const sortedNow = (c) => {
    const items = chosenNow(c);
    if (!c.sort) return items;
    const span = spanOf(), at = c.sort === 'in' || c.sort === 'out' ? streamsIn(c.entries ?? [], span ? { from: span[0], to: span[1] } : {}).at : null;
    const size = (x) => (x.me ? Infinity : c.sort === 'given' ? x.given ?? x.used ?? 0 : c.sort === 'used' ? usedAt(x, span?.[1] ?? Infinity) : at.get(x.id)?.[c.sort] ?? 0);
    return [...items].sort((a, b) => size(b) - size(a));
  };
  /** The range chosen on the overview: the cards that lie in it (the whole takes them). */
  const rangedNow = (c) => { const items = sortedNow(c); if (!c.range) return items; const line = lineOf(items), [i, j] = shownIn(line, Math.min(...c.range), Math.max(...c.range)); return line.cards.slice(i, j).map((x) => x.item); };
  /** The line's cards with what the whole knows of each, one cluster per card: its pieces when zoomed in (07.12.). */
  const linedNow = (c) => { const items = sortedNow(c), W = wholeOf(items, c.entries ?? [], { keyOf: (x) => x.id, end: spanOf()?.[1] ?? Infinity, from: spanOf()?.[0] ?? -Infinity }), of = new Map(W.items.map((x) => [x.id, x])); return items.map((x) => { const w = of.get(x.id); return w ? { ...x, n: 1, in: w.in, out: w.out, kinds: w.kinds, touched: w.touched, stays: w.stays, before: w.before, sizes: w.sizes, ids: w.ids, piece: w.piece } : x; }); };
  const shownNow = (c) => { if (!c.whole) return { items: linedNow(c), entries: (c.entries ?? []).filter((e) => e.kind !== 'touched') }; const { by, keyOf } = clusterNow(c); return { ...wholeOf(rangedNow(c), c.entries ?? [], { keyOf, end: spanOf()?.[1] ?? Infinity, from: spanOf()?.[0] ?? -Infinity }), whole: true, by }; }; // the whole: one card per cluster
  async function ensure() {
    const c = D(); if (!c || c.busy) return;
    const span = spanOf() ?? [Date.now() - 31 * 864e5, Date.now()];
    const days = `${Math.floor(span[0] / 864e5)} ${Math.floor(Math.min(span[1], Date.now()) / 864e5)}`; // the wavelets, each once, belong to their span: other days = read anew (11.12.)
    if (c.loaded && c.days === days && c.loaded[0] <= span[0] && c.loaded[1] >= Math.min(span[1], Date.now() - 60e3)) return;
    c.busy = true;
    const { load } = c; let got = null;
    try { got = await load(span[0], Math.min(span[1], Date.now())); } catch { /* not reachable now */ }
    c.busy = false;
    if (c.load === load) { c.entries = got ?? c.entries ?? []; c.loaded = got ? [span[0], Date.now()] : span; c.days = days; } // else its accounts came meanwhile: read with theirs
    A.paint();
  }
  let box = null, k = 1, drag = null, pinch = null;
  return {
    /** src: { kind, title, items, frame, load(from, to) → entries, later(say)?: what is still asked – say({ items, frame, … }) as it comes, waits: more is to come } */
    open(src) {
      const c = A.data.cove = { ...src, entries: [], loaded: null, busy: false, scale: null, x: 0, fresh: true };
      if (A.st.similar === 'closed' || A.st.similar === 'single') { location.hash = 'many'; A.dispatch({ type: 'similar', level: 'many' }); }
      ensure(); A.paint();
      return src.later?.((more) => { // as each size comes, or the moon's accounts with their own streams
        if (D() !== c) return; // cove closed meanwhile, or another one open: nothing
        if (more.load && more.load !== c.load) c.loaded = null;
        Object.assign(c, more); ensure(); A.paint();
      })
        .catch((err) => { if (D() !== c) return; c.waits = false; A.say?.(A.t?.('notReachable') ?? String(err?.message ?? err)); A.paint(); });
    },
    close() { A.data.cove = null; A.paint(); },
    opened: () => Boolean(D()),
    paint(L) {
      let el = document.getElementById('cove');
      const c = D(), lagoon = document.getElementById('similar');
      if (!c || !L?.similarBox || A.st.similar === 'closed') { if (el) el.hidden = true; lagoon?.classList.remove('coved'); return; }
      if (!el) { el = document.createElement('div'); el.id = 'cove'; el.innerHTML = '<svg class="cv-svg" xmlns="http://www.w3.org/2000/svg"></svg><div class="cv-html"></div><svg class="cv-svg cv-top" xmlns="http://www.w3.org/2000/svg"></svg>'; lagoon.after(el); }
      el.hidden = false; lagoon?.classList.add('coved'); // the cards go, the row and the open rails stay (06.12., user: „sowohl bei sharingpoints als auch bei der Karte … die Leisten für Datum und Anfangsbuchstaben“)
      k = L.k ?? 1; box = layoutOf(L.similarBox, A.st.filters, k, A.data.duneMap ?? null, L.bottom).parts.inner; // between the rails, under the row and the map
      k = Math.max(0.6, Math.min(k, box.h / 236)); // a low box – an iPad upright, the map open – draws every row smaller: the cards end inside it, clear of the button (01.01.)
      ensure();
      const shown = shownNow(c);
      const model = { ...c, range: c.whole ? null : c.range,  ...shown, span: spanOf(), me: c.kind === 'mine' ? c.title : 'me', names: new Map(c.items.map((x) => [x.id, x.label])), scale: c.whole ? null : c.scale, x: c.whole ? 0 : c.x };
      const v = c.whole && c.chord ? chordView(model, box, k) : coveView(model, box, k); // together past the whole: its cards bent into a circle (12.12.)
      el.querySelector('.cv-svg').innerHTML = v.svg; el.querySelector('.cv-html').innerHTML = v.html; el.querySelector('.cv-top').innerHTML = v.top;
      if (c.fresh) { c.fresh = false; comes(el); }
    },
    owns: (ev) => Boolean(D()) && [ev.role, ...(ev.roles ?? [])].some((r) => /^cove/.test(r ?? '')),
    /** A touch lost (touch.js 'cancel', 17.12.): what a finger began here lets go – a range stays as drawn, a number shown under the finger goes. */
    cancel() { if (drag || pinch) { drag = null; pinch = null; const c = D(); if (c) c.pending = null; scrub(); A.paint(); } },
    gesture(ev) {
      const c = D(); if (!c || !box) return null;
      const line = lineOf(shownNow(c).items), scale = c.whole ? fitOf(line, box) : c.scale ?? fitOf(line, box);
      if (ev.role === 'cove:over' && !c.whole) { // the overview: tap = go there, or a tap on the range = it goes · drag = a range, drag inside it = move it (06.12.: „eine Auswahl, und davon Durchschnitt“)
        const all = lineOf(sortedNow(c)), byteAt = (x) => Math.max(0, Math.min(all.bytes, ((x - box.x) / box.w) * all.bytes));
        if (ev.type === 'tap') {
          const b = byteAt(ev.x);
          if (c.range && b >= Math.min(...c.range) && b <= Math.max(...c.range)) { c.range = null; navigator.vibrate?.(8); return A.paint(); }
          c.scale = scale; c.x = Math.max(0, Math.min(line.bytes * scale - box.w, b * scale - box.w / 2)); return A.paint();
        }
        if (ev.type === 'drag') {
          const b0 = byteAt(ev.x - (ev.dx ?? 0)), b1 = byteAt(ev.x);
          if (!drag) drag = c.range && b0 >= Math.min(...c.range) && b0 <= Math.max(...c.range) ? { move: [...c.range] } : { range: true };
          if (drag.move) { const d = b1 - b0, lo = Math.min(...drag.move), hi = Math.max(...drag.move), dd = Math.max(-lo, Math.min(all.bytes - hi, d)); c.range = [lo + dd, hi + dd]; }
          else c.range = [b0, b1];
          return A.paint();
        }
      }
      if (ev.type === 'swipe' && /^cove:card:\d+$/.test(ev.role ?? '') && (ev.dir === 'down' || ev.dir === 'up') && c.rest && !c.whole) { // the moon: ↓ an account rests · ↑ it wakes (14.11.)
        const item = line.cards[Number(ev.role.split(':')[2])]?.item;
        if (!item?.account) return null;
        navigator.vibrate?.(8);
        return c.rest(item, ev.dir === 'up').then(() => A.paint(), () => navigator.vibrate?.([40, 40, 40]));
      }
      // an account's dot in the whole (06.12., user: „Ziehen nach unten aufzoomen dahin ein … Tippen öffnet die Einzelansicht,
      // kann wieder zusammenziehen“): tap = the line with that account alone in the box · pull down = zoom in there, the
      // further, the closer, up to it alone · pinched together from alone = the whole again
      const accOf = (role) => { const m = /^cove:acc:(\d+):(\d+)$/.exec(role ?? ''), cl = m ? line.cards[Number(m[1])]?.item : null; return cl?.ids?.[Number(m[2])] ?? null; };
      const into = (id, s) => {
        const L = lineOf(sortedNow(c)), card = L.cards.find((x) => x.item.id === id); if (!card) return false;
        const alone = (box.w * 0.9) / Math.max(1, card.w);
        c.whole = false; c.range = null; c.scale = Math.min(alone, s ?? alone); c.x = Math.max(0, (card.x + card.w / 2) * c.scale - box.w / 2); c.single = c.scale >= alone ? id : null;
        return true;
      };
      if (ev.type === 'tap' && /^cove:acc:/.test(ev.role ?? '')) { const id = accOf(ev.role); if (!id || !into(id)) return null; navigator.vibrate?.(8); return A.paint(); }
      if (ev.type === 'drag' && /^cove:acc:/.test(ev.role ?? '') && (c.whole || drag?.pull)) {
        if (!drag) { const id = accOf(ev.role); if (!id) return null; drag = { pull: id, fit: fitOf(lineOf(sortedNow(c)), box) }; }
        const dy = Math.max(0, ev.dy ?? 0); if (dy < 12) return null;
        into(drag.pull, drag.fit * 2 ** ((dy - 12) / 40)); return A.paint(); // every 40 px down = twice as close
      }
      if (c.whole && c.chord && ev.type === 'drag' && !ev.held && Number.isFinite(ev.x)) { // the chord circle: a finger drawn round it turns it (12.12., user: „das kann ich drehen“)
        const L = chordLayout(box, k);
        if (!drag) drag = { turn: c.turn ?? 0, a: turnOf(L, ev.x - (ev.dx ?? 0), ev.y - (ev.dy ?? 0)) };
        c.turn = drag.turn + turnOf(L, ev.x, ev.y) - drag.a; return A.paint();
      }
      if (c.whole && c.chord && ev.type === 'drag' && Number.isFinite(ev.x)) { scrub(ev.x, ev.y); return null; } // held, then drawn: the number under the finger
      if (ev.type === 'drag' && c.whole) return null; // the whole fits the box
      if (ev.type === 'drag') { if (!drag) drag = { x: c.x ?? 0 }; c.scale = scale; c.x = Math.max(0, Math.min(line.bytes * scale - box.w, drag.x - ev.dx)); return A.paint(); }
      // wiping over a card shows its numbers (07.12., user: „kann ich beim Zoom drüber wischen noch die konkreten Zahlen daran sehen“):
      // in the whole a finger drawn across · in the line a finger held, then drawn – the mark under it tells what it holds
      if (ev.type === 'drag' && (c.whole ? !/^cove:(acc|over|way)/.test(ev.role ?? '') : ev.held) && Number.isFinite(ev.x)) { scrub(ev.x, ev.y); return null; }
      if (ev.type === 'drag-end' || ev.type === 'release' || ev.type === 'swipe') { scrub(); drag = null; return null; } // 17.12. (review): a drag longer than 28 px ends as a swipe – until then the next drag went on from where this one began, the line jumped back
      if (ev.type === 'pinch') {
        if (!pinch) { const h = heldFinger(ev), r = ev.roles?.[h] ?? ''; pinch = { scale, x: c.x ?? 0, card: h >= 0 && /^cove:card:\d+$/.test(r) ? Number(r.split(':')[2]) : null }; }
        const factor = ev.fx ?? ev.scale;
        if (pinch.card != null) { // one finger holds the card, the other pulls: its fjord given changes, 10 GB a step
          const item = line.cards[pinch.card]?.item, steps = stepsOf(factor);
          if (!item?.account || !c.setGiven) { if (ev.phase === 'end') { pinch = null; navigator.vibrate?.([40, 40, 40]); } return null; } // only the moon gives room
          if (ev.phase === 'end') { pinch = null; c.pending = null; if (steps) c.setGiven(item, steps).then((bytes) => { if (bytes != null) { c.frame = { ...c.frame, given: (c.frame?.given ?? 0) - (item.given ?? 0) + bytes }; item.given = bytes; } A.paint(); }, () => A.paint()); return A.paint(); }
          c.pending = { i: pinch.card, text: `${steps > 0 ? '+' : ''}${steps * 10} GB` };
          return A.paint();
        }
        if (ev.phase === 'end') { // together past the whole line = the whole, every cove one card · once more = the chord circle, then closed · apart = a step back
          const was = pinch; pinch = null;
          if (c.whole) { // apart = a step closer, together = a step further: the line ← the whole → the chord circle → closed (12.12.)
            const level = c.chord ? 'chord' : 'whole', next = levelAfter(level, factor);
            if (next === level) return null;
            navigator.vibrate?.(8);
            if (next === 'closed') return this.close();
            c.chord = next === 'chord';
            if (next === 'line') { c.whole = false; c.scale = null; c.x = 0; }
            return A.paint();
          }
          if (c.single && factor < 0.8) { c.single = null; c.whole = true; c.chord = false; navigator.vibrate?.(8); return A.paint(); } // alone, pinched together: the whole again
          if (was.scale * factor < fitOf(line, box) * 0.75) { c.whole = true; c.chord = false; navigator.vibrate?.(8); return A.paint(); }
          return null;
        }
        if (c.whole) return null;
        Object.assign(c, zoomAt(pinch, factor, ev.centre?.x ?? box.x + box.w / 2, box, line));
        return A.paint();
      }
      if (ev.type === 'tap' && ev.role === 'cove:way') { // a way between two cards · tap = the whole by its nets (connection) · once more = as before
        c.by = c.by === 'connection' ? null : 'connection'; c.whole = c.by === 'connection' || c.whole; navigator.vibrate?.(8); return A.paint();
      }
      if (ev.type === 'tap' && /^cove:sort:(given|used|out|in)$/.test(ev.role ?? '')) { // a number of the whole · tap = the line sorted by it, the largest first
        c.sort = ev.role.split(':')[2]; c.range = null; c.whole = false; c.scale = null; c.x = 0; navigator.vibrate?.(8); return A.paint();
      }
      if (ev.type === 'tap' && /^cove:end:\d+:/.test(ev.role ?? '')) { // an end of a stream: follow it
        const [, , i, ...rest] = ev.role.split(':'), other = decodeURIComponent(rest.join(':')), item = line.cards[Number(i)]?.item, f = A.st.filters, span = spanOf();
        const end = item && stubsOf(item.id, c.entries ?? [], { ...(span ? { from: span[0], to: span[1] } : {}), most: Infinity }).find((e) => e.other === other);
        if (!end) return null;
        const there = line.cards.findIndex((x) => x.item.id === end.other);
        if (there >= 0) { const t = line.cards[there]; c.scale = scale; c.x = Math.max(0, (t.x + t.w / 2) * scale - box.w / 2); navigator.vibrate?.(8); return A.paint(); } // in the line: into view
        if (end.whose) { navigator.vibrate?.(8); return A.dispatch({ type: 'filters', filters: { ...f, value: { ...f.value, sharing: [end.whose] }, on: { ...f.on, sharing: true } } }); } // her device: her sharing points, where I reach them
        navigator.vibrate?.([40, 40, 40]); return null; // an end I cannot reach
      }
      if (ev.type === 'tap' && /^cove:card:\d+$/.test(ev.role ?? '')) { // a card = its takes in similar · in the whole: a cove = its cards
        const item = line.cards[Number(ev.role.split(':')[2])]?.item;
        if (c.whole && item) { c.whole = false; c.chord = false; const key = keyOfNow(), cards = lineOf(chosenNow(c)).cards, first = cards.findIndex((x) => !x.item.me && key(x.item) === item.id); c.scale = null; c.x = 0; if (first > 0) { const fit = fitOf(lineOf(chosenNow(c)), box); c.scale = fit; c.x = cards[first].x * fit; } navigator.vibrate?.(8); return A.paint(); }
        if (!item || item.me) return null;
        A.data.cove = null; navigator.vibrate?.(8);
        return A.lookInside?.(item.label);
      }
      return null;
    },
  };
}
