// paint-similar.js — draws Similar (similar-view.js): the lagoon, the single view, and the four senses round it.
//
// Purpose:   the lagoon's cards lie nearest the take where they match best; a card shows its small picture and up to
//            three of its chips, in the window's form (21.11.). The single view shows one result large (it plays) with
//            all its words along its lower edge, the take stays beside it. Round the lagoon (26.11., user): letters on
//            the left edge, the date on the right, the dune at the top, who (sharing points with their persons) at the
//            bottom – each a pale grip until tapped or zoomed, then a rail along its edge: bars for letters and
//            calendar, a map for the dune, a strip of bubbles for who; the cards keep away from the open rail
//            (similar-view.js lagoonParts). One arrow at the head of the rail turns its order. Every element that
//            stays keeps its data-key, so morph.js changes it instead of making it anew.
//            05.12.: a result that is a note shows it whole in the single window (note-view.js, its own element under
//            this layer): reads = the window lets the touches through to it; its words and its edge stay on top.
// Depends:   browser; similar-view.js, similar-zoom.js, dune-map.js
// Test:      positions and filters in tests/ui.test.mjs; this needs a browser.
// Limits:    ≤ 40 cards; a rail lists ≤ 24 values before it takes a coarser step; ≤ 6 persons shown in a sharing point's
//            bubble; ≤ 16 dunes in the strip that stands in for the map.

import { RAIL, lagoonPoints, lagoonParts, fadeOf, planePoints, panWithin, seenOn, asideRow } from './similar-view.js';
import { ageInk } from './age.js';
import { LADDERS, railValues, periodLabel, inSpan, shortLabel, railsOpen, periodRange, levelOf, rangeOf, RANGE } from './similar-zoom.js';
import { arrange, layoutOf, strandLines } from './similar-arrange.js';
import { duneMapSvg, quickHtml, noDuneHex, noDuneCount, NO_DUNE_STRIP, shapesNow, nowIn, writeField, SIGN } from './paint-over.js';
import { NO_DUNE } from './dune-map.js';
import { outline, curve, pathOf } from './form.js';
import { ARCS, GAP, landsPieces, isPoint, railFoot } from './layout.js';
import { landsSvg } from './paint.js';
const WRITE_H = 26; // px at k = 1: the line to write a dune in, under the map (30.11.)
const ASIDE_FADE = 0.62; // how strongly a hello set aside shows beside those waiting (22.12.)

const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const px = (n) => `${Number(n).toFixed(1)}px`;
const f1 = (n) => Number(n).toFixed(1);

const ICON = { initial: 'A', date: '▮', dune: '◎', who: '◯' }; // who: a small bubble, the sharing points' own form (27.11.: who and sharing point are one)
const KIND_SIGN = { search: '?', choice: '#', series: '—', template: '_', ask: '↗', line: '≡' }; // chain kinds in the lagoon (21.11.): the schema's own signs

/** A card in the window's form (21.11.): s = its square, narrower on one side as the window; the outline kept per size. */
const forms = new Map();
export function cardForm(s, L) {
  const a = L.aspect ?? 1, w = s * Math.min(1, a), h = s * Math.min(1, 1 / a), key = `${w.toFixed(1)} ${h.toFixed(1)} ${L.n}`;
  if (!forms.has(key)) { if (forms.size > 64) forms.clear(); forms.set(key, outline({ cx: w / 2, cy: h / 2, rx: w / 2, ry: h / 2, n: L.n ?? 2 })); }
  return { w, h, d: forms.get(key) };
}

/**
 * HTML of Similar. entries: [{ key, thumb, words, t, person, sharing, dune }] (ordered, filtered) · L: take layout ·
 * all: the results before any choice narrowed them (what the rails list) · lang: for the months' names
 */
/** A card's words (26.11., user: they were cut off): each word once, its own chip – "Obst Banane" = Obst · Banane, wrapping. */
/** A word's size in w px (the card's width inside its rounded edge, without the chip's padding): 11.5 px, smaller for a long word so it fits (Inter semibold ≈ 0.66 em a letter), at least 9.5 px – longer than that, it breaks onto a second line (look.css). */
const fitFont = (word, w) => Math.max(9.5, Math.min(11.5, w / (0.66 * Math.max(1, word.length)))).toFixed(1);
const wordsOf = (list) => (list ?? []).flatMap((w) => String(w).split(/\s+/)).filter((w, i, ws) => w && ws.indexOf(w) === i);

export function similarHtml(st, entries, L, { singleLands = null, landsHeld = null, composition = null, work = null, compare = null, handed = null, asked = null, chip = null, picked = null, search = null, reach = [], kindLagoon = null, searches = 0, asks = 0, templates = 0, duneMap = null, duneBase = null, dunes = [], here = null, marks = [], opened = null, looks = {}, marked: markedList = [], all = null, lang = 'de', near = null, arranged = null, me = '', linksOf = null, vecOf = null, soundOf = null, vectorsAt = 0, lagoon = null, pan = null, scene = null, reads = false, apart = 0, now = Date.now() } = {}) {
  if (st.similar === 'closed' || !L.similarBox) return '';
  const box = L.similarBox, f = lagoon?.of === st.filters ? lagoon.eff : st.filters, extra = lagoon?.of === st.filters ? lagoon.extra : null, /* all takes (29.11.): bundled by date when more than fit (similar-zoom.js autoGroup) */ out = [], k = L.k, single = st.similar === 'single' && L.singleBox;
  const lay = single ? { parts: lagoonParts(box, [], k), rails: [] } : layoutOf(box, f, k, duneMap, L.bottom), rails = lay.rails; // several rails at once (28.11.); the map that fills the lagoon is not drawn a second time as a band
  const open = single ? null : railsOpen(f).at(-1) ?? null, parts = lay.parts, inner = parts.inner; // the last one opened is the active one
  if (single) {
    const d = L.singleBox, e = (picked?.key === st.pick ? picked : null) ?? entries.find((x) => x.key === st.pick); // picked: still there when typing filters it out
    const clip = outline(L.single, 0, d.x, d.y); // the take's form (20.11.)
    out.push(`<div class="single${reads ? ' reads' : ''}${e?.aside ? ' aside' : ''}" style="left:${px(d.x)};top:${px(d.y)};width:${px(d.w)};height:${px(d.h)};clip-path:path('${clip}')" data-role="single"><svg class="single-edge" viewBox="0 0 ${d.w.toFixed(1)} ${d.h.toFixed(1)}"><path d="${clip}"/></svg>${compare || handed || asked || chip ? `<div class="who">${compare ? `<b>${esc(compare.label)}</b><small>${esc(compare.id)}</small>` : ''}${compare?.n > 1 ? `<i>${Array.from({ length: compare.n }, (_, i) => (i === compare.i ? '●' : '○')).join('')}</i>` : ''}${handed ? `<em>${esc(handed)}</em>` : ''}${asked ? `<em class="asked">${esc(asked)}</em>` : ''}${chip ? `<span class="chip person" data-role="person-chip">${esc(chip)}</span>` : ''}</div>` : ''}</div>`);
    // its words (26.11., user: "die Begriffe sehen"): all of them, along the lower edge of its window as the take's own lie in the take window – not cut by the window's form, a long row can be pushed sideways
    if (st.dstrands?.x !== false && (e?.words?.length || e?.heard?.length)) out.push(`<div class="single-words" data-key="single-words" data-role="sword:all" style="left:${px(d.x)};top:${px(d.y + d.h - 38 * k)};width:${px(d.w)}">${(e.words ?? []).flatMap((w) => String(w).split(/\s+/)).filter((w, i, ws) => w && ws.indexOf(w) === i).map((w, i) => `<span class="chip tag" data-role="sword:${i}">${esc(w)}</span>`).join('')}${(e.heard ?? []).map((w) => `<span class="chip tag heard">${esc(w)}</span>`).join('')}</div>`); // every word once (tapped: its context into the take window, 26.11.), each its own chip; what was said in it with a wave (26.11.)
    out.push(singleStrands(L, st.dstrands ?? {}, { v: Boolean(e?.at || e?.thumb || e?.pieces), x: Boolean(e?.words?.length || e?.heard?.length), a: Boolean(e?.sound) }));
    if (singleLands && L.single) out.push(`<svg class="dlands" width="100%" height="100%">${landsSvg(landsPieces(L.single, singleLands, { k, off: 9 * k }), k, { held: landsHeld, form: L.single })}</svg>`); // where the opened card lands, at it like its strands (18.12.)
  } else {
    // how the lagoon is arranged (28.11., similar-arrange.js): as found · by one sense (bubbles as large as they hold takes) · by two (a grid) · on the map
    const marked = new Set(markedList); // marked by a finger drawn over them (30.11.): grey behind them
    const heapTone = new Map(); // a card in a heap: the heap's tone as its ground (02.12., similar-alike.js)
    const cardAt = (e, i, x, y, s) => { const t = cardForm(s, L); return `<div class="card${s < 60 * k ? ' small' : ''}${e.key === st.pick ? ' picked' : ''}${marked.has(e.key) ? ' marked' : ''}${e.aside ? ' aside' : ''}${e.kind ? ` chain-${e.kind}` : ''}" data-key="card:${esc(e.key)}" data-role="card:${i}" style="left:${px(x - t.w / 2)};top:${px(y - t.h / 2)};width:${px(t.w)};height:${px(t.h)};clip-path:path('${t.d}');--r:${(L.round ?? 1).toFixed(2)};opacity:${(fadeOf(e.near) * (e.aside ? ASIDE_FADE : 1)).toFixed(2)};--age:${ageInk(e.t, now)}${heapTone.has(e.key) ? `;--heap:${heapTone.get(e.key)}` : ''}">${e.thumb ? `<img src="${esc(e.thumb)}" alt="">` : ''}${e.kind ? `<em class="sign">${KIND_SIGN[e.kind] ?? ''}</em>` : ''}<div class="tags">${wordsOf(e.words).slice(0, s < 60 * k ? 1 : 4).map((w) => `<span class="chip tag" data-role="tword:${i}" style="font-size:${fitFont(w, s < 60 * k ? t.w - 4 : t.w * (1 - 0.28 * (L.round ?? 0)) - 18)}px">${esc(w)}</span>`).join('')}${(e.words?.length ? [] : e.heard ?? []).slice(0, 3).map((w) => `<span class="chip tag heard">${esc(w)}</span>`).join('')}</div><svg class="card-edge" viewBox="0 0 ${t.w.toFixed(1)} ${t.h.toFixed(1)}"><path d="${t.d}"/></svg></div>`; }; // a take's card in the window's form (21.11.): its aspect and its corners
    const arr = arranged ?? arrange(entries, { ...f, lines: strandLines(st.strands, st.chosenLine != null) }, inner, { k, shapes: duneMap, near, turn: st.turn3 ?? null, view: st.view3 ?? null, linksOf, vecOf, soundOf, vectorsAt, extra }), step = f.group ? LADDERS[f.group.by]?.[f.group.level] : null;
    const title = (g) => (f.group?.by === 'date' ? periodLabel(g.key, lang, { year: step !== 'day' }) + (step === 'day' ? ` ${periodLabel(g.key.slice(0, 7), lang)}` : '') : g.label);
    const named = (part, key, prev = null) => (key === '…' || key === '–' ? key : part.by === 'date' ? shortLabel(key, lang) + (part.step === 'month' && prev?.slice(0, 4) !== key.slice(0, 4) ? ` ’${key.slice(2, 4)}` : '') : part.by === 'dune' ? '◎' : key === 'own' ? me || '●' : key); // own = my own takes: my name
    if (arr.kind === 'bundles') for (const sp of arr.points) { // bundled (21.11.): a pastel bubble, up to four pictures, how many – its size says how many too (28.11., user)
      const g = arr.groups[sp.i], small = sp.s < 60 * k, pics = small ? [] : g.entries.filter((e) => e.thumb).slice(0, 4), q = Math.max(8, (sp.s - 30) / 2); // 2 × 2 under the name
      if (g.entries.length === 1 && (g.n ?? 1) === 1 && !g.lantern && entries.includes(g.entries[0])) { out.push(cardAt(g.entries[0], entries.indexOf(g.entries[0]), sp.x, sp.y, sp.s)); continue; } // a bundle of one (29.11., user: „Clusterung … komisch“): the take itself where the bubble lay – its picture and words, tapped as any take
      const near = g.entries.reduce((m, e) => (e.near == null ? m : Math.max(m ?? 0, e.near)), null); // the nearest in it decides how strongly it shows (29.11.)
      // in the window's form too (18.12., user: „Die eingestellte Fensterform soll überall so sein … in der Kachel in similar wenn mehrere Takes zusammengefasst“): its aspect and its corners, the edge drawn like a card's
      const tf = cardForm(sp.s, L);
      out.push(`<div class="bundle${small ? ' small' : ''}${g.lantern ? ' lantern' : ''}" data-key="bundle:${esc(g.key)}" data-role="bundle:${sp.i}" style="left:${px(sp.x - tf.w / 2)};top:${px(sp.y - tf.h / 2)};width:${px(tf.w)};height:${px(tf.h)};clip-path:path('${tf.d}');opacity:${fadeOf(near).toFixed(2)}"><b>${esc(title(g))}</b>${pics.map((e) => `<img src="${esc(e.thumb)}" alt="" style="width:${px(q * Math.min(1, tf.w / sp.s))};height:${px(q * Math.min(1, tf.h / sp.s))}">`).join('')}<i>${g.n ?? g.entries.length}</i><svg class="card-edge bundle-edge" viewBox="0 0 ${tf.w.toFixed(1)} ${tf.h.toFixed(1)}"><path d="${tf.d}"/></svg></div>`);
    }
    else if (arr.kind === 'grid') { // two senses (28.11.): rows upright, columns across, in every cell a bubble as large as it holds takes
      const G = arr.at;
      G.rows.forEach((r, i) => out.push(`<span class="axis row ${r.side ?? 'left'}" data-key="axis:row:${esc(r.key)}" data-role="axis:row:${i}" style="left:${px(r.x)};top:${px(r.y)};width:${px(r.w)};height:${px(r.h)}">${esc(named(r.part, r.key, G.rows[i - 1]?.key))}</span>`)); // the year only where it changes, as across
      G.cols.forEach((c, i) => out.push(`<span class="axis col ${c.side ?? 'top'}" data-key="axis:col:${esc(c.key)}" data-role="axis:col:${i}" style="left:${px(c.x)};top:${px(c.y)};width:${px(c.w)};height:${px(c.h)}">${esc(named(c.part, c.key, G.cols[i - 1]?.key))}</span>`));
      for (const c of G.cells) out.push(`<div class="cell" data-key="cell:${esc(arr.grid.rows[c.r].key)}|${esc(arr.grid.cols[c.c].key)}" data-role="cell:${c.r}:${c.c}" style="left:${px(c.x - G.cell.w / 2)};top:${px(c.y - G.cell.h / 2)};width:${px(G.cell.w)};height:${px(G.cell.h)}"><i style="width:${px(c.s)};height:${px(c.s)}">${c.s >= 17 * k ? c.n : ''}</i></div>`);
    }
    else if (arr.kind === 'graph') { // three or four senses (28.11.): a graph in space – axes of metadata, lines by words, model, links; turned with the fingers
      const N = arr.graph.nodes, at = arr.at, ox = inner.x, oy = inner.y, f1 = (v) => v.toFixed(1);
      const SIGN = { initial: 'A', date: '▮', dune: '◎', who: '●', template: '≡' };
      out.push(`<svg class="graph-lines" data-key="graph-lines" style="left:${px(ox)};top:${px(oy)};width:${px(inner.w)};height:${px(inner.h)}">${arr.axes.map((x) => `<line class="axis3" x1="${f1(x.from.x - ox)}" y1="${f1(x.from.y - oy)}" x2="${f1(x.end.x - ox)}" y2="${f1(x.end.y - oy)}"/>`).join('')}${arr.lines.filter((l) => at[l.a] && at[l.b]).map((l) => `<line class="${l.kind}" x1="${f1(at[l.a].x - ox)}" y1="${f1(at[l.a].y - oy)}" x2="${f1(at[l.b].x - ox)}" y2="${f1(at[l.b].y - oy)}" style="opacity:${(0.3 + 0.6 * l.w).toFixed(2)};stroke-width:${(1 + 2 * l.w).toFixed(1)}"/>`).join('')}</svg>`);
      for (const x of arr.axes) out.push(`<b class="axis3-name" data-key="axis3:${x.by}" style="left:${px(x.end.x - 9 * k)};top:${px(x.end.y - 9 * k)}">${SIGN[x.by] ?? '·'}</b>`);
      for (const sp of arr.points) { // far first: the near ones lie on top
        const g = N[sp.i], names = g.keys ? g.keys.map((key, r) => named({ by: g.part.by[r], step: g.part.step[r] }, key, key)).filter((x) => x !== '–') : ['…']; // a date without its year: the rail says it
        const rows = Math.max(0, Math.min(names.length, Math.floor((sp.s - 13 * k) / (10.5 * k)))); // as many names as fit above the number; a node too small for both says its first name (its size says how many)
        out.push(`<div class="node" data-key="node:${esc(g.key)}" data-role="node:${sp.i}" style="left:${px(sp.x - sp.s / 2)};top:${px(sp.y - sp.s / 2)};width:${px(sp.s)};height:${px(sp.s)};opacity:${(0.55 + 0.45 * Math.min(1, (sp.z + 1.2) / 2.4)).toFixed(2)}">${names.slice(0, Math.max(1, rows)).map((x) => `<b>${esc(x)}</b>`).join('')}${rows ? `<i>${g.n}</i>` : ''}</div>`);
      }
      // 10.12. (user: „die Zeichen weg“): which lines show is said by the strands that are on (similar-arrange.js strandLines)
    }
    else if (arr.kind === 'map') { // the dune arranges (28.11.): the map fills the lagoon, every area a bubble where it lies; a second sense as small bubbles round it
      const M = arr.map;
      out.push(`<div class="lagoon-map" data-key="lagoon-map" data-role="lagoon-map" style="left:${px(inner.x)};top:${px(inner.y)};width:${px(inner.w)};height:${px(inner.h)}">${duneMapSvg(M.shapes, duneBase, { w: inner.w, h: inner.h }, { k, chosen: f.value.dune ?? [], id: 'lagoon-map', lang, pad: M.pad, min: M.min, room: M.room, numbers: false, marks, opened, beside: 31 * k })}</div>`); // the groups' bubbles here too (29.11.): further out, the areas' own bubbles are up to 52 px
      [...M.areas, ...(M.none ? [M.none] : [])].forEach((a, i) => {
        out.push(`<div class="area${a.id === '–' ? ' none' : ''}" data-key="area:${esc(a.id)}" data-role="area:${i}" style="left:${px(inner.x + a.x - a.s / 2)};top:${px(inner.y + a.y - a.s / 2)};width:${px(a.s)};height:${px(a.s)}">${a.n}</div>`);
        (a.parts ?? []).forEach((p, j) => out.push(`<div class="area-part" data-key="part:${esc(a.id)}:${esc(p.key)}" data-role="part:${i}:${j}" style="left:${px(inner.x + p.x - p.s / 2)};top:${px(inner.y + p.y - p.s / 2)};width:${px(p.s)};height:${px(p.s)}">${esc(named(p.part, p.key).slice(0, p.part.by === 'date' ? 6 : 2))}</div>`));
      });
    }
    else {
      // more than the box holds: all of them on a larger plane that moves (29.11., user: „statt +n weiter scrollen oder mich
      // bewegen wie in einer größeren Ebene“) – drawn are only the cards in sight, cut at the box's edge
      // those set aside stand apart (22.12., user: „andere Hellos gesondert beiseite“): a row of their own away from the take, the others have the rest – apart: how many, the last ones (similar-flow.js apart)
      const opts = { beside: L.wide && !L.full, k }, n = entries.length - apart, row = asideRow(apart, inner, opts), room = row.rest;
      const few = lagoonPoints(n, room, opts);
      const C = few.length < n && scene?.lagoon ? scene : null; // the lagoon of likeness (04.12., similar-lagoon.js): points, cards where there is room
      const P = C ?? (few.length < n ? planePoints(n, room, opts) : null), at = P ? panWithin(pan, P.range) : null;
      const points = P ? seenOn(P, room, at).map((p) => ({ ...p, x: p.x + at.x, y: p.y + at.y })) : few;
      for (const p of row.points) out.push(cardAt(entries[n + p.i], n + p.i, p.x, p.y, p.s));
      if (P) out.push(`<div class="plane" data-key="plane" style="clip-path:polygon(${px(room.x)} ${px(room.y)},${px(room.x + room.w)} ${px(room.y)},${px(room.x + room.w)} ${px(room.y + room.h)},${px(room.x)} ${px(room.y + room.h)})">`);
      if (C) { // the points and the glows of the heaps on one canvas (app.js draws it after this paint); a card takes its heap's tone
        out.push(`<canvas class="lagoon-dots" data-key="lagoon-dots" data-role="plane" style="left:${px(room.x)};top:${px(room.y)};width:${px(room.w)};height:${px(room.h)}"></canvas>`);
        C.tones.forEach((t, i) => { if (t) heapTone.set(entries[i]?.key, t); });
      }
      for (const sp of points) {
      out.push(cardAt(entries[sp.i], sp.i, sp.x, sp.y, sp.s));
      }
      for (const l of C?.labels ?? []) { const x = l.x + at.x, y = l.y + at.y; if (x > room.x && x < room.x + room.w && y > room.y && y < room.y + room.h) out.push(`<span class="chip heap-name" data-role="heap-name" style="left:${px(x)};top:${px(y)}">${esc(l.name)}</span>`); } // a heap's name where its takes are, in sight
      if (P) out.push('</div>');
    }
    // nothing found: the lagoon stays empty, no sign in its middle (27.11., user)
  }
  if (st.sel === 'lagoon' && !single) out.unshift(`<div class="lagoon-chosen" style="left:${px(box.x)};top:${px(box.y)};width:${px(box.w)};height:${px(box.h)}"></div>`); // the lagoon chosen: its ground tinted, behind the cards (22.11.)
  if (st.sel === 'element' && single && L.single) { // the element chosen: a tinted ring of 18 px around its window (22.11.)
    const pad = 18 * k, S = L.single, x0 = S.cx - S.rx - pad, y0 = S.cy - S.ry - pad;
    out.unshift(`<svg class="single-chosen" style="left:${px(x0)};top:${px(y0)};width:${px(2 * (S.rx + pad))};height:${px(2 * (S.ry + pad))}"><path fill-rule="evenodd" d="${outline(S, pad, x0, y0)} ${outline(S, 0, x0, y0)}"/></svg>`);
  }
  // who's rail (22.12.: in the single view too, user: „weitere similar dazu in within oder quiet gesucht (auf Leiste sichtbar)“ – it was
  // left out there, so whoever carried someone into the line saw no folder of the search): its lower edge touches the button;
  // Similar beside the take (wide): at the lagoon's lower edge, over the button there is no room
  const foot = railFoot(L), whoH = RAIL.who * k * (single ? 0.76 : 1), whoBox = !composition ? null
    : single && foot != null ? { x: box.x + 8 * k, y: foot - whoH, w: box.w - 16 * k, h: whoH } : parts.rails.who ?? null;
  if (whoBox) out.push(whoRailHtml(composition, whoBox, { k, work }));
  if (single) return out.join(''); // one result large: the lagoon's grips and rails wait until it is small again

  // ---------- the four senses: one row at the top, their rails at the lagoon's four edges ----------
  // the row (27.11., user: "Metadaten-Auswahl als Kurzeinstellung, schön oben"): letters · dune · who · date, in the
  // order of their edges (left · top · bottom · right). A sign alone = nothing chosen; filled with what is chosen in
  // short = something of it is chosen, or the lagoon is bundled by it; dark = its rail is open. Tap = its rail opens,
  // tapped again = closed; held = the sense over everything (paint-over.js), where the same row stays at the top.
  // the rail (26.11.): along the sense's own edge, one arrow at its head = the order (tap turns it); pushed out over
  // its edge, or squeezed below its coarsest step = closed again.
  const corner = { x: inner.x + 4 * k, y: inner.y + 2 * k }; // the words of an opened similar, the bubbles of the kinds: under the row at the left, beside the letters' rail and under the map while they are open
  const wordsMax = 0.6 * inner.w, said = search ? `? ${search.words.join(' ')}` : '';
  out.push(quickHtml(f, parts.quick, { open, opened: railsOpen(f), here }));
  if (search) out.push(`<span class="chip pick on search-on" data-role="search-off" style="position:absolute;left:${px(corner.x)};top:${px(corner.y)};max-width:${px(wordsMax)};justify-content:flex-start;overflow:hidden;white-space:nowrap">${esc(said)}</span>`); // a similar opened: its words (at most 60 % of the lagoon's width, the rest cut); pulled down = the window's again (21.11.)
  else if (kindLagoon) out.push(`<span class="chip pick on search-on" data-role="kinds-off" style="position:absolute;left:${px(corner.x)};top:${px(corner.y)}">${KIND_SIGN[kindLagoon] ?? ''} · ${entries.length}</span>`); // a kind's own lagoon; pulled down = the takes again
  else if (searches) out.push(`<span class="kind-bubble in-similar" data-role="kinds:search" style="position:absolute;left:${px(corner.x)};top:${px(corner.y)}"><em>?</em><b>${searches}</b></span>`); // the saved similar: a bubble at the top, spread or tap = their lagoon
  if (templates && !search && !kindLagoon) out.push(`<span class="kind-bubble in-similar" data-role="kinds:template" style="position:absolute;left:${px(corner.x + ((searches ? 56 : 0) + (asks ? 56 : 0)) * k)};top:${px(corner.y)}"><em>_</em><b>${templates}</b></span>`); // the templates' bubble in Similar too (10.12., user): their own lagoon, to search and to sort by the rails
  if (asks && !search && !kindLagoon) out.push(`<span class="kind-bubble in-similar ask" data-role="kinds:ask" style="position:absolute;left:${px(corner.x + (searches ? 56 : 0) * k)};top:${px(corner.y)}"><em>↗</em><b>${asks}</b></span>`); // requests to pass on my takes: their own lagoon, ↑ / ↓ on the button decides (21.11.)
  const markedSet = new Set(markedList ?? []), chosenTakes = markedSet.size ? (all ?? entries).filter((e) => markedSet.has(e.key)) : []; // marked in the lagoon: their numbers on the rails (04.12.)
  for (const z of rails) if (parts.rails[z]) out.push(railHtml(z, parts.rails[z], f, all ?? entries, { chosenTakes, k, lang, reach, duneMap, duneBase, dunes, here, marks, opened, look: looks['rail-map'] ?? null })); // every open rail at its own edge
  return out.join('');
}

const ARROW = { down: '↓', up: '↑', right: '→', left: '←' };
/**
 * The letters a rail always shows (10.12., user: „wie machen wir das … bei anderen Sprachen“): the alphabet of the app's
 * language – Latin for de, en and the other Latin-script languages, Cyrillic, Greek, Hebrew, Arabic for theirs. Letters of
 * takes in another script (Ä, Я, #) come in where there are takes. → [letter]
 */
const SCRIPTS = { latin: 'ABCDEFGHIJKLMNOPQRSTUVWXYZ', cyrillic: 'АБВГДЕЖЗИЙКЛМНОПРСТУФХЦЧШЩЭЮЯ', greek: 'ΑΒΓΔΕΖΗΘΙΚΛΜΝΞΟΠΡΣΤΥΦΧΨΩ', hebrew: 'אבגדהוזחטיכלמנסעפצקרשת', arabic: 'ابتثجحخدذرزسشصضطظعغفقكلمنهوي' };
const SCRIPT_OF = { ru: 'cyrillic', uk: 'cyrillic', bg: 'cyrillic', sr: 'cyrillic', el: 'greek', he: 'hebrew', ar: 'arabic', fa: 'arabic' };
export const alphabetOf = (lang = 'de') => [...SCRIPTS[SCRIPT_OF[String(lang).slice(0, 2).toLowerCase()] ?? 'latin']];
/**
 * The step a sense bundles the lagoon by, written beside its sign at the rail's top (10.12., user: „wenn die Date-Leiste auf
 * ist, soll in der Metadatenauswahl Date dazukommen … leicht zusammenzoomen = Tag → Monat → Jahr, Similar danach
 * geclustert“): date = Tag · Monat · Jahr in the app's language (Intl), letters = A · AB · ABC; one by one = nothing. → text
 */
const DECADE = { de: 'Jahrzehnt', en: 'decade', fr: 'décennie', es: 'década', it: 'decennio', nl: 'decennium' };
export function stepLabel(z, f, lang = 'de') {
  const level = levelOf(f, z);
  if (level == null) return '';
  if (z === 'date') { const step = LADDERS.date[level]; let name = step === 'decade' ? DECADE[lang] ?? 'decade' : step; try { if (step !== 'decade') name = new Intl.DisplayNames(lang, { type: 'dateTimeField' }).of(step) ?? step; } catch { /* an unknown language: the step's own word */ } return name.charAt(0).toLocaleUpperCase(lang) + name.slice(1); } // the decade (13.12.) has no field of Intl
  if (z === 'initial') { const a = alphabetOf(lang), step = LADDERS.initial[level]; return { ranges: `${a[0]}–${a[8]}`, range: `${a[0]}–${a[2]}`, letter: a[0], two: `${a[0]}${a[1]}`, word: `${a[0]}${a[1].toLocaleLowerCase(lang)}…`, context: `${a[0]}… (…)` }[step] ?? ''; } // 13.12.: from the runs to the context
  return '';
}
/**
 * How the letters fit their rail (10.12., user: „so lang, dass alle Anfangsbuchstaben von A bis Z sichtbar sind“): one
 * column while a row has ≥ 7.5 px, else two columns side by side (A–M · N–Z); every letter written while a row has
 * ≥ 7 px, below that every second (third …) one and a dot. avail: px for the letters · n: how many · k: scale
 * → { cols, rowH, every, font }
 */
export function lettersFit(avail, n, k = 1) { // 18.12. (user: „alle Buchstaben untereinander“): one column as long as every letter can still be written there – ≥ 7 CSS px a row on any screen (before 7.5 × k: an iPad fell to two columns at rows of 11 px)
  const one = avail / Math.max(1, n), cols = one >= 7 ? 1 : 2, rowH = avail / Math.max(1, Math.ceil(n / cols));
  return { cols, rowH, every: Math.max(1, Math.ceil(7 / rowH)), font: Math.max(7, Math.min(12 * k, rowH * 0.92, cols > 1 ? 10 * k : 12 * k)) };
}
/**
 * The rail of the open sense (26.11.). Upright bars: letters (left) and the calendar (right), the arrow on top;
 * lying: the dune's map (top), the arrow at the left end. What is chosen is filled. who has none (28.11.).
 */
/**
 * who's rail (18.12., user: „zusätzlich als Auswahl für similar mit Button Touch darüber Leiste in der steht was in
 * Button ausgewählt wurde welche Sharingpoints und swarm“): over the button, what is chosen there – first the sharing
 * points, mint with a folder's form (a folder, an area, the tide's folders; a thing upright), then the swarm, blue and
 * round (someone one, a group three, a moment with a dashed ring) – layout.js isPoint; the rail's edge in the sand of the other
 * rails. Its edge stays as its kind has it: taken out = grey · a small number = how many cards come from it · a line
 * along its foot fills while it is read (bloom-work) · a dot = the opened take comes from it · tapped = out of the choice
 * (the moon's search: out or back in) · + = who
 * opens, to choose more (the button spread upright does the same). A long row scrolls sideways.
 * comp: similar-view.js compositionOf · r: the rail's box · → HTML
 */
export function whoRailHtml(comp, r, { k = 1, work = null } = {}) {
  if (!comp || !r) return '';
  const icon = (kind) => `<svg class="rb" viewBox="0 0 12 12">${kind === 'who' ? '<circle cx="6" cy="6" r="3.6"/>'
    : kind === 'swarm' || kind === 'group' ? '<circle cx="3.4" cy="7.6" r="2.3"/><circle cx="8.6" cy="7.6" r="2.3"/><circle cx="6" cy="3.6" r="2.3"/>'
    : kind === 'moment' ? '<circle cx="6" cy="6" r="2.4"/><circle class="wave" cx="6" cy="6" r="4.8"/>'
    : kind === 'device' ? '<rect x="3.3" y="1.6" width="5.4" height="8.8" rx="1.4"/>'
    : '<rect x="1.6" y="2.8" width="8.8" height="6.4" rx="1.3"/>'}</svg>`;
  const items = [...comp.from, ...comp.by], ordered = [...items.filter((x) => isPoint(x.kind)), ...items.filter((x) => !isPoint(x.kind))]; // sharing points first, then the swarm
  // the state without a second edge (18.12., user: „Die Umrandung bei quiet und Join versteh ich nicht“): taken out = grey ·
  // how many cards come from it = a small number · being read = a line along its foot that fills · the opened take comes
  // from it = a dot in the colour of the take of the moment
  const reads = (run) => (run ? `<i class="reads${run.f == null ? ' unknown' : ''}${run.state === 'failed' ? ' failed' : ''}" style="--f:${(run.f ?? 0.3).toFixed(2)}"></i>` : '');
  const chip = (x) => `<span class="chip who-v ${isPoint(x.kind) ? 'point' : 'swarm-k'} ${x.kind ?? 'tide'}${x.on === false ? ' off' : ''}" data-role="from:${esc(x.key)}">${x.now ? '<i class="now-dot"></i>' : ''}${icon(x.kind)}<b>${esc(x.label)}</b>${x.found && x.on !== false ? `<em>${x.found}</em>` : ''}${reads(work?.(x.work ?? `from:${x.key}`) ?? null)}</span>`;
  return `<div class="who-rail" data-key="rail:who" data-role="who-rail" style="left:${px(r.x)};top:${px(r.y)};width:${px(r.w)};height:${px(r.h)};--wh:${px(Math.max(16 * k, r.h - 8 * k))}"><div class="who-list">${ordered.map(chip).join('')}<span class="chip who-v add" data-role="from:add"><b>+</b></span></div></div>`;
}

export function railHtml(z, r, f, all, { chosenTakes = [], k, lang, reach, duneMap, duneBase, dunes, here = null, marks = [], opened = null, look = null }) {
  const mark = (n) => (n ? `<u class="mk">${n}</u>` : ''); // how many of what is marked in the lagoon lie here (04.12., cross-filter as in Embedding Atlas)
  const box = `left:${px(r.x)};top:${px(r.y)};width:${px(r.w)};height:${px(r.h)}`, turned = z === 'date' ? f.order.date === 'old' : (f.order[z] ?? 'az') === 'za';
  const upright = z === 'initial' || z === 'date';
  const step = upright ? stepLabel(z, f, lang) : '', sy = r.y + 14 * k; // beside the sign (its middle 14 px under the rail's top), outside the rail: it clips
  const stepHtml = step ? `<b class="rail-step ${z}" data-key="step:${z}" style="left:${px(z === 'date' ? r.x - 4 * k : r.x + r.w + 4 * k)};top:${px(sy)}">${esc(step)}</b>` : '';
  const order = `${upright ? `<span class="q open rail-sign" data-key="grip:${z}" data-role="grip:${z}"><i>${SIGN[z]}</i></span>` : ''}<em class="rail-order" data-role="order:${z}">${upright ? (turned ? ARROW.up : ARROW.down) : (turned ? ARROW.left : ARROW.right)}</em>`; // 30.11.: the sign at the rail's top, its arrow right under it, one background
  if (z === 'initial') {
    // all of A to Z, one under the other, fitted – no scrolling (28.11., user); a letter without takes pale, it cannot
    // be chosen; Ä, #, … where they have takes. Rows lower than 11 px: every second (third …) letter written, the others
    // a dot, each still a row. Tapped = that letter, drawn along = from … to (as on the date's rail).
    const { step, values } = railValues(all, f, 'initial'), on = f.value.initial ?? [], avail = Math.max(1, r.h - 66 * k);
    let has = new Set(values.map((v) => v.key)), keys = step === 'letter' ? [...new Set([...alphabetOf(lang), ...has])].sort((a, b) => (turned ? -1 : 1) * a.localeCompare(b, lang, { numeric: true })) : values.map((v) => v.key);
    // a short rail (18.12., user: „die metadatenleisten überlappen komisch“ – Safari, a low lagoon: the letters in two columns of
    // rows under 9 px were written over one another): the runs of three, one under the other – A–C … Y–Z; a run is chosen as a
    // letter is. One column while a row has ≥ 7 px (lettersFit), two while it has ≥ 9 px, else the runs
    const runs = step === 'letter' && avail / keys.length < 7 && avail / Math.ceil(keys.length / 2) < 9 && alphabetOf(lang)[0] === 'A';
    if (runs) { const run = (x) => rangeOf(x, RANGE.range); has = new Set([...has].map(run)); keys = [...new Set(keys.map(run))]; }
    const isOn = (key) => on.includes(key) || (runs && on.some((x) => rangeOf(x, RANGE.range) === key));
    const { cols, rowH, every, font } = lettersFit(avail, keys.length, k); // phone upright (390 × 844): 249 px, 9.6 px a row → A to Z each written, one column; 360 × 640: two columns
    const mv = chosenTakes.length && !runs ? railValues(chosenTakes, f, 'initial') : null, mk = mv?.step === step ? new Map(mv.values.map((v) => [v.key, v.n])) : new Map();
    const row = (key, i) => {
      if (isOn(key)) return `<span class="on" data-role="initial:${esc(key)}"><b>${esc(key)}</b></span>`; // chosen: a pill of 16 px over its row, as the ends on the date's rail
      const shown = i % every === 0 ? esc(key) : '·';
      return has.has(key) ? `<span data-role="initial:${esc(key)}">${shown}${mark(mk.get(key))}</span>` : `<span class="none">${shown}</span>`;
    };
    const grid = cols > 1 ? `;--rows:${Math.ceil(keys.length / cols)}` : '';
    return `<div class="rail upright span letters${rowH < 14 * k ? ' tight' : ''}${cols > 1 ? ' dual' : ''}${runs ? ' runs' : ''}" data-key="rail:initial" data-role="rail:initial" style="${box};--lf:${f1(font)}px${grid}">${order}<div class="rail-list">${keys.map(row).join('')}</div></div>${stepHtml}`;
  }
  if (z === 'date') {
    // a narrow bar without numbers (28.11., user: "schmale Leiste"; only the first and last day of what is marked are
    // written on it), from the first take to the last over the whole length (30.11., user: „Datum von bis gesamte
    // Leistenlänge normieren“): a day, a month or a year lies where it lies in time and is as long as it lasts (at least
    // 3 px, so a finger finds it); between them the bar stays empty where no take was made; a month begins at a thin
    // line. Drawn along = from … to (27.11.), what is marked grabbed and drawn = it moves (29.11.), tapped = that one.
    // Each bar in the colour of its age (02.12., user: „die Leiste auch diesen farbigen Touch“): age.js, as the cards' edge.
    const { values } = railValues(all, f, 'date'), span = f.on.date ? f.value.date : null, now = Date.now();
    const keys = values.filter((v) => !v.head), at = keys.map((v) => [v, periodRange(v.key)]).filter(([, r]) => r);
    const marked = keys.filter((v) => inSpan(v.key, span)).map((v) => v.key), ends = new Set([marked[0], marked[marked.length - 1]].filter(Boolean));
    const t0 = Math.min(...at.map(([, r]) => r[0])), t1 = Math.max(...at.map(([, r]) => r[1])), len = Math.max(1, r.h - 74 * k), turnedT = at.length > 1 && at[0][1][0] > at.at(-1)[1][0]; // the same direction as the rail lists them (its arrow): newest at the top, or oldest
    const y = (t) => { const f0 = (t - t0) / Math.max(1, t1 - t0); return (turnedT ? 1 - f0 : f0) * len; };
    const rows = at.map(([v, [a, b]]) => { const ya = y(a), yb = y(b), top = Math.min(ya, yb), h = Math.max(3 * k, Math.abs(yb - ya));
      return `<span class="${inSpan(v.key, span) ? 'on' : ''}${ends.has(v.key) ? ' end' : ''}" data-role="period:${esc(v.key)}" style="top:${px(top - (h > Math.abs(yb - ya) ? (h - Math.abs(yb - ya)) / 2 : 0))};height:${px(h)}"><i${inSpan(v.key, span) ? '' : ` style="background:${ageInk(Math.min(b, now), now)}"`}></i>${mark(chosenTakes.filter((e) => e.t >= a && e.t < b).length)}${ends.has(v.key) ? `<b>${esc(shortLabel(v.key, lang))}</b>` : ''}</span>`; }).join('');
    const months = []; // a thin line where a month begins, when the bar shows days
    if (keys[0]?.key.split('.').length === 3 && Number.isFinite(t0)) for (let d = new Date(new Date(t0).getFullYear(), new Date(t0).getMonth() + 1, 1); d.getTime() < t1 && months.length < 40; d = new Date(d.getFullYear(), d.getMonth() + 1, 1)) months.push(`<em class="month-at" style="top:${px(y(d.getTime()))}"></em>`);
    return `<div class="rail upright span slim" data-key="rail:date" data-role="rail:date" style="${box}">${order}<div class="rail-list scaled">${months.join('')}${rows}</div></div>${stepHtml}`;
  }
  if (z === 'dune') {
    // free: the corner for the takes without a dune (always, 30.11.) and the room under ◎ and its sign
    const on = f.value.dune ?? [], strip = 0, area = { w: r.w, h: r.h - WRITE_H * k }, free = [{ x: 24 * k, y: 24 * k, r: 24 * k }, ...(r.mid != null ? [{ x: r.mid - r.x, y: 18 * k, r: 22 * k }] : [])], none = duneMap?.length === 1 && duneMap[0].id === NO_DUNE; // the map fills its rail (29.11.), less a strip on the left when takes carry no dune: their hexagon lies there; the arrow is a small sign in the corner
    const map = duneMap?.length
      ? duneMapSvg(shapesNow(duneMap, all, f), duneBase, area, { k, chosen: on, id: 'rail-map', lang, me: here?.point ?? null, marks, opened, look, clear: free }) // the base map under the hexagons (26.11., basemap.js); this device's own position as a dot (29.11.)
      : `<div class="rail-list">${dunes.slice(0, 16).map((x) => `<span class="chip pick${on.includes(x.id) ? ' on' : ''}" data-role="value:dune:${esc(x.id)}">${esc(x.label)}</span>`).join('') || '<span class="none">∅</span>'}</div>`; // no map (h3 not loaded, offline): the cells as a strip
    return `<div class="rail lying map" data-key="rail:dune" data-role="rail:dune" style="${box}"><div class="map-land" style="left:${px(strip)}">${map}</div>${noDuneHex(all, on, k, nowIn(all, f))}${writeField('rail-map', lang)}</div>`; // 02.12. (user: „nur ein Symbol und ein Pfeil oben mittig“): no switch on the map – the own position shows by itself (held ◎ = the map large, as A and ◷); the takes without a dune in the free corner; a dune written at the lower edge // no take with a dune: the land, no order to turn · a period, letters or who chosen: the areas count what the lagoon holds now (29.11., paint-over.js shapesNow)
  }
  return ''; // who has no rail (28.11., user): it is the view of the button, opened from its sign in the row (sharing-engine.js, meaning 'choose')
}

/**
 * The strands around the single view (20.11.), as around the take: picture left, context below, sound right. A tap
 * switches what one sees and hears of the result; a strand the result does not have is a faint dashed arc.
 * on: { v, x, a } · has: { v, x, a } → SVG over the screen (only the arcs take a finger)
 */
export function singleStrands(L, on, has) {
  const F = L.single, off = 9 * L.k;
  if (!F) return '';
  const arcs = ['v', 'x', 'a'].map((k) => {
    const d = pathOf(curve(F, ARCS[k][0] + GAP, ARCS[k][1] - GAP, off));
    const cls = !has[k] ? 'none' : on[k] ? 'on' : 'off';
    return `<path class="strand ${cls}" d="${d}"/><path class="hit" data-role="dstrand:${k}" d="${d}"/>`;
  }).join('');
  return `<svg class="dstrands" width="100%" height="100%">${arcs}</svg>`;
}
