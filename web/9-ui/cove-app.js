// cove-app.js — cove on the screen: a card zoomed together in the sharing menu opens it where similar lies, with
// similar's rails (05.12., user: „Verallgemeinere das abstrakt strukturell“; „SomeOnes own buckets“).
//
// Purpose:   the principle: cove is similar over sharing points and streams. The rails of similar choose:
//              date     the span on the date rail = the streams of that span, the room used at its end; pushed or
//                       moved = summed anew at once (the entries of the span are on the device)
//              start    the first letters narrow the cards · who: sharing points, groups, persons
//              nothing chosen = every card, every stream (the last 31 days are read first)
//            Two ways in:
//              mine     every sharing point I reach – mine, a group's, a someone's own bucket – and this device, with
//                       the room its server tells (WebDAV quota) and what this device moved (2-storage/flow-count.js)
//              all      the moon on its tide's card: every account of its coves (8-join/cove-all.js)
//            Touch on the line (DESIGN grammar of touch: a measure by itself = view · one finger holds, the other
//            pulls = the thing changes): drag across = scroll · two fingers apart · together across = zoom, the line
//            stays under the fingers · together past the whole line = cove closes · one finger holds a card, the
//            other pulls across = its room given, 10 GB a step (the moon's accounts; let go = set) · tap a card = its
//            takes in similar (who) · tap an end of a stream = follow it: a card of the line comes into view, a
//            person's device = her sharing points (who = her), an end I cannot reach shakes · tap or drag on the
//            overview = go there.
// Depends:   cove-view.js, 1-model/cove-line.js, 2-storage/flow-count.js
// Test:      tests/cove.test.mjs (mineItems, the gestures' arithmetic)
// Limits:    a span longer than read before is read once more (the moon: 31 days per ask and gateway) · one read at
//            a time; the rail moves on while it runs.

import { coveView, fitOf } from './cove-view.js';
import { lineOf, chosenOf, stubsOf } from '../1-model/cove-line.js';
import { flowsHere, whereOf, ME } from '../2-storage/flow-count.js';
import { layoutOf } from './similar-arrange.js';

/** My sharing points as cards (mine): open: Map(n → { store, entry }) → [{ id (its address), label, given, used }] */
export async function mineItems(open) {
  const out = [];
  for (const [, sp] of open) {
    const where = whereOf(sp?.store);
    if (!where) continue;
    let s = sp.store;
    for (let i = 0; s && i < 6 && !s.where; i++) s = s.store ?? s.inner ?? null;
    const r = s?.room ? await s.room().catch(() => null) : null;
    out.push({ id: where, label: sp.entry?.label ?? where, given: r && r.free != null ? r.used + r.free : null, used: r?.used ?? 0 });
  }
  return out;
}
/** The source for mine: me first, then every sharing point I reach. */
export async function mineSource(open, label) {
  const items = [{ id: ME, label, given: null, used: 0, me: true }, ...await mineItems(open)];
  const used = items.reduce((s, x) => s + x.used, 0), given = items.reduce((s, x) => s + (x.given ?? x.used), 0);
  return { kind: 'mine', title: label, items, frame: { total: null, given, used }, load: async (from, to) => flowsHere(from, to) };
}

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
  const chosenNow = (c) => { const f = A.st.filters, v = f?.value ?? {}; return chosenOf(c.items, { initial: f?.on?.initial === false ? [] : v.initial ?? [], who: [...(v.sharing ?? []), ...(v.name ?? [])] }); };
  async function ensure() {
    const c = D(); if (!c || c.busy) return;
    const span = spanOf() ?? [Date.now() - 31 * 864e5, Date.now()];
    if (c.loaded && c.loaded[0] <= span[0] && c.loaded[1] >= Math.min(span[1], Date.now() - 60e3)) return;
    c.busy = true;
    try { c.entries = await c.load(span[0], span[1]); c.loaded = [span[0], Date.now()]; } catch { c.entries = c.entries ?? []; c.loaded = span; }
    c.busy = false;
    A.paint();
  }
  let box = null, k = 1, drag = null, pinch = null;
  return {
    /** src: { kind, title, items, frame, load(from, to) → entries } */
    open(src) {
      A.data.cove = { ...src, entries: [], loaded: null, busy: false, scale: null, x: 0 };
      if (A.st.similar === 'closed' || A.st.similar === 'single') { location.hash = 'many'; A.dispatch({ type: 'similar', level: 'many' }); }
      ensure(); A.paint();
    },
    close() { A.data.cove = null; A.paint(); },
    opened: () => Boolean(D()),
    paint(L) {
      let el = document.getElementById('cove');
      const c = D(), lagoon = document.getElementById('similar');
      if (!c || !L?.similarBox || A.st.similar === 'closed') { if (el) el.hidden = true; lagoon?.classList.remove('coved'); return; }
      if (!el) { el = document.createElement('div'); el.id = 'cove'; el.innerHTML = '<svg class="cv-svg" xmlns="http://www.w3.org/2000/svg"></svg><div class="cv-html"></div>'; lagoon.after(el); }
      el.hidden = false; lagoon?.classList.add('coved'); // the tiles go, the row and the open rails stay (06.12., user: „sowohl bei sharingpoints als auch bei der Karte … die Leisten für Datum und Anfangsbuchstaben“)
      k = L.k ?? 1; box = layoutOf(L.similarBox, A.st.filters, k, A.data.duneMap ?? null, L.bottom).parts.inner; // between the rails, under the row and the map
      ensure();
      const v = coveView({ ...c, items: chosenNow(c), span: spanOf(), me: c.kind === 'mine' ? c.title : 'me', names: new Map(c.items.map((x) => [x.id, x.label])) }, box, k);
      el.querySelector('.cv-svg').innerHTML = v.svg; el.querySelector('.cv-html').innerHTML = v.html;
    },
    owns: (ev) => Boolean(D()) && [ev.role, ...(ev.roles ?? [])].some((r) => /^cove/.test(r ?? '')),
    gesture(ev) {
      const c = D(); if (!c || !box) return null;
      const line = lineOf(chosenNow(c)), scale = c.scale ?? fitOf(line, box);
      if (ev.role === 'cove:over' && (ev.type === 'tap' || ev.type === 'drag')) { // the overview: go there
        const byte = ((ev.x - box.x) / box.w) * line.bytes;
        c.scale = scale; c.x = Math.max(0, Math.min(line.bytes * scale - box.w, byte * scale - box.w / 2)); return A.paint();
      }
      if (ev.type === 'drag') { if (!drag) drag = { x: c.x ?? 0 }; c.scale = scale; c.x = Math.max(0, Math.min(line.bytes * scale - box.w, drag.x - ev.dx)); return A.paint(); }
      if (ev.type === 'drag-end' || ev.type === 'release') { drag = null; return null; }
      if (ev.type === 'pinch') {
        if (!pinch) { const h = heldFinger(ev), r = ev.roles?.[h] ?? ''; pinch = { scale, x: c.x ?? 0, card: h >= 0 && /^cove:card:\d+$/.test(r) ? Number(r.split(':')[2]) : null }; }
        const factor = ev.fx ?? ev.scale;
        if (pinch.card != null) { // one finger holds the card, the other pulls: its room given changes, 10 GB a step
          const item = line.cards[pinch.card]?.item, steps = stepsOf(factor);
          if (!item?.account || !c.setGiven) { if (ev.phase === 'end') { pinch = null; navigator.vibrate?.([40, 40, 40]); } return null; } // only the moon gives room
          if (ev.phase === 'end') { pinch = null; c.pending = null; if (steps) c.setGiven(item, steps).then((bytes) => { if (bytes != null) { c.frame = { ...c.frame, given: (c.frame?.given ?? 0) - (item.given ?? 0) + bytes }; item.given = bytes; } A.paint(); }, () => A.paint()); return A.paint(); }
          c.pending = { i: pinch.card, text: `${steps > 0 ? '+' : ''}${steps * 10} GB` };
          return A.paint();
        }
        if (ev.phase === 'end') { const shut = pinch.scale * factor < fitOf(line, box) * 0.75; pinch = null; if (shut) { navigator.vibrate?.(8); return this.close(); } return null; } // together past the whole line = back
        Object.assign(c, zoomAt(pinch, factor, ev.centre?.x ?? box.x + box.w / 2, box, line));
        return A.paint();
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
      if (ev.type === 'tap' && /^cove:card:\d+$/.test(ev.role ?? '')) { // a card = its takes in similar
        const item = line.cards[Number(ev.role.split(':')[2])]?.item;
        if (!item || item.me) return null;
        A.data.cove = null; navigator.vibrate?.(8);
        return A.lookInside?.(item.label);
      }
      return null;
    },
  };
}
