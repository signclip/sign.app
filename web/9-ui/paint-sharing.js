// paint-sharing.js — draws the sharing menu from the engine's snapshot (sharing-engine.js) at the positions of
// sharing-view.js, and turns the new gestures into the engine's roles.
//
// Purpose:   accounts top left (roles square, persons round, the current one ringed) · + top right · this device as
//            my own as one circle with my name (05.12.; ↑ from it away from hello = the paper rises)
//            · beside it the way in: hello → join → sign (sharing-view.js JOIN_LOOKS) · the moon's piles hello · join
//            · within · quiet with their counts · every sharing point as a card with its small strand arcs (a group:
//            below its name how many are within, the number as on the piles) · lines from
//            the device bubbles to where things flow (dashed = from now on, solid thick = everything) · the system row.
//            A group's card spread open: its swarm where the cards were (swarm-view.js). A card zoomed together:
//            cove where similar lies (cove-app.js, 05.12.).
//            Opened from ◯ in Similar (snap.meaning 'choose', 28.11.): the same view without the system row; what is
//            chosen as who is filled blue (cards, this device, persons in an open group).
// Depends:   browser; sharing-view.js
// Test:      positions and looks in tests/ui.test.mjs; this needs a browser.
// Limits:    cards as the engine gives them (≤ 40); names cut at 12 letters inside a card.

import { workBox } from './bloom-work.js';
import { menuLayout, joinLook, bridge, wayAt, TILE_ARCS } from './sharing-view.js';
import { arcPath, polar } from './layout.js';
import { swarmView } from './swarm-view.js';
import { PEOPLE } from './share-contacts.js';
import { NEAR_SIGN } from './share-near.js';

const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const f1 = (n) => Number(n).toFixed(1);
const cut = (s, n = 12) => (String(s ?? '').length > n ? `${String(s).slice(0, n - 1)}…` : String(s ?? ''));
const GLYPH = { save: '⤓', print: '⎙', mail: '✉', more: '⋯', messenger: '◍', bluetooth: 'ᛒ', nearby: '⌁' };
/** The download's sign (18.12., user: „schönes Icon“): an arrow down into an open tray, drawn in the line of the app. */
export const SAVE_SIGN = '<svg class="save-sign" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3.5v11M7.5 10l4.5 4.5 4.5-4.5M4.5 15.5v2.5a2 2 0 0 0 2 2h11a2 2 0 0 0 2-2v-2.5"/></svg>';

const WAY = ['offer', 'sending', 'sent', 'accepted', 'loading']; // the looks of a way in that is open
function lookOf(snap, card) {
  const state = snap.joinStates.get(card.label);
  const busy = snap.sending === `sp:${card.n}` ? (state === 'ready' ? 'join' : 'hello') : null;
  return joinLook({ tide: state === 'tide' ? null : state, busy, ready: state === 'tide' || state === 'hello' || state === 'ready' || busy != null });
}
/** The tide card (the project's hello, beside me) and its look. snap.tide: the project's tide by its label (22.12.); not said = the first there is. */
export function tideOf(snap) {
  const card = snap.cards.find((t) => snap.joinStates.has(t.label) && !t.under && (snap.tide === undefined || t.label === snap.tide));
  return card ? { card, look: lookOf(snap, card) } : { card: null, look: 'none' };
}
/** Every further sharing point whose way in is open, with its look: drawn at its own card (22.12.). → Map(n → look) */
export function waysOf(snap) {
  const beside = tideOf(snap).card, out = new Map();
  for (const t of snap.cards) if (t !== beside && !t.under && snap.joinStates.has(t.label) && WAY.includes(lookOf(snap, t))) out.set(t.n, lookOf(snap, t));
  return out;
}

/** Everything of the menu: { html, svg, layout }. snap: engine snapshot · size { w, h } · drag: { from, x, y } while carrying */
/** The clipboard's sign (10.12., Material „content_paste“, abstract): a board with its clip – copy first, then +. */
export const CLIP_SIGN = '<svg class="clip-sign" viewBox="0 0 24 24" aria-hidden="true"><path d="M19 3h-4.2C14.4 1.8 13.3 1 12 1s-2.4.8-2.8 2H5c-1.1 0-2 .9-2 2v15c0 1.1.9 2 2 2h14c1.1 0 2-.9 2-2V5c0-1.1-.9-2-2-2zm-7 0c.55 0 1 .45 1 1s-.45 1-1 1-1-.45-1-1 .45-1 1-1zm7 17H5V5h2v3h10V5h2v15z"/></svg>';
export function sharingView(snap, size, { drag = null, rise = false, quick = null, work = null, sheet = Boolean(globalThis.navigator?.share), saveLabel = 'Download', sides = null } = {}) { // sides (18.12.): { left, right } – where open rails stand over the menu // quick (08.12., user: „Das Icon für die map und insgesamt alle Metadatenauswahlen soll immer gleich positioniert sein“): { box, html } – the row of the senses where it stands in Similar
  const tide = tideOf(snap);
  const hiddenTide = tide.card && WAY.includes(tide.look), ways = waysOf(snap);
  const mark = (role) => `${snap.pulse === role ? ' breathe' : ''}${snap.flash === role ? ' flash' : ''}${snap.shake === role ? ' shake' : ''}${snap.fresh?.has?.(role) ? ' appear' : ''}`;
  const picks = snap.meaning === 'choose', chosen = (name) => (picks && (snap.chosen ?? []).includes(name) ? ' chosen' : ''); // opened from ◯ in Similar (28.11.): what is chosen as who is filled
  // what stands in the grid: after a login or in a role's lists the choices (browse), else the sharing points, then what waits for me
  const real = snap.cards.filter((t) => !t.under && !(hiddenTide && t.label === tide.card.label));
  const cards = snap.swarm ? [] // a group's swarm lies where the cards were (26.11., swarm-view.js)
    : snap.browse ? snap.browse.map((b, i) => ({ ...b, role: `browse:${i}`, choice: true }))
    : [...real.map((t) => ({ ...t, role: `sp:${t.n}` })), ...(snap.incoming ?? []).map((x, i) => ({ ...x, role: `incoming:${i}`, waitsForMe: true })),
      ...(snap.acceptThere ? [{ label: snap.acceptThere.label, role: 'accept-there', waitsForMe: true }] : []),
      ...(snap.found ?? []).map((x, i) => ({ label: x.label, role: `found:${i}`, waitsForMe: true })), // found by itself (05.12., share-found.js): a drive plugged into the phone, a store in the network
      ...(snap.contacts != null ? [{ label: '', role: 'contacts', contacts: snap.contacts }] : []),
      ...(snap.near != null ? [{ label: '', role: 'near', near: snap.near }] : [])]; // who is here (30.11., share-near.js): after my contacts; 0 = faint // my contacts (29.11., share-contacts.js): after the sharing points; 0 = faint, a tap chooses a .vcf
  const self = snap.self ?? { id: 'me', label: snap.own };
  const accounts = [{ ...self, current: true, roleKey: `person:${self.id}` }, ...(snap.persons ?? []).map((p) => ({ ...p, roleKey: `person:${p.id}` })),
    ...(snap.accounts ?? []).map((a, i) => ({ ...a, roleKey: `account:${i}` })).filter((a) => a.role && !a.current)]; // Moon, Atlas, Groups: square; my own login is my person (20.11.: not a second time beside it)
  const piles = snap.hellos?.length && !snap.browse && !snap.swarm ? Object.fromEntries(snap.hellos.map((p) => [p.pile, p.count ?? 0])) : null;
  const native = picks ? [] // choosing who: nothing goes out, no row
    : snap.apps?.length ? snap.apps.slice(0, 5).map((a, i) => ({ id: a.glyph ?? (/mail|gm/i.test(a.pkg ?? '') ? 'mail' : /bluetooth/.test(a.pkg ?? '') ? 'bluetooth' : 'messenger'), label: a.label ?? a.glyph, i, role: `app:${i}` }))
    : [{ id: 'save', role: 'web:save', wide: true }, ...(sheet ? [{ id: 'more', role: 'out:system' }] : [])]; // the web: no row of apps (18.12., user: „dann Download in der Mitte … als etwas breiterer Button“) – the download centred at the bottom, the system's share sheet beside it where the browser has one
  const L = menuLayout({ accounts, cards, piles, native: snap.apps?.length ? [] : native, join: tide.look }, size, { under: quick ? quick.box.y + quick.box.h : 0, left: sides?.left ?? 0, right: sides?.right ?? 0 });
  const html = [], svg = [];
  if (quick) html.push(quick.html);
  for (const a of L.accounts) html.push(`<span class="acc${a.square ? ' square' : ''}${a.current ? ' current' : ''}${a.joined === 'waiting' ? ' waiting' : ''}${mark(a.roleKey)}" data-role="${a.roleKey}" style="left:${f1(a.x - a.s / 2)}px;top:${f1(a.y - a.s / 2)}px;width:${f1(a.s)}px;height:${f1(a.s)}px">${esc(String(a.label ?? '?').charAt(0).toUpperCase())}${a.count ? `<sup>${Number(a.count)}</sup>` : ''}</span>`);
  html.push(`<span class="plus${snap.clip === 'ready' ? ' ready' : ''}${snap.clipHint ? ' clip-hint' : ''}${mark('add:new')}" data-role="add:new" style="left:${f1(L.plus.x - L.plus.s / 2)}px;top:${f1(L.plus.y - L.plus.s / 2)}px;width:${f1(L.plus.s)}px;height:${f1(L.plus.s)}px">${snap.clipHint || snap.clip === 'ready' ? CLIP_SIGN : '+'}</span>`); // nothing on the clipboard (10.12.): its sign for a moment · something on it the + can take: the clipboard's sign (18.12., user: „Konsistenz … statt plus anderes Icon“ – held, a field takes the clipboard too)
  const d = L.device;
  // my own (05.12., user): one circle with my name – carried = from now on, held and carried = all stored too; ↑ away from hello = the paper rises
  html.push(`<span class="bubble-acc self${chosen('own')}${mark('sp:0')}${rise ? ' rise' : ''}${snap.ownDue && snap.pulse !== 'sp:0' ? ' breathe' : ''}" data-role="sp:0" style="left:${f1(d.front.x - d.front.r)}px;top:${f1(d.front.y - d.front.r)}px;width:${f1(2 * d.front.r)}px;height:${f1(2 * d.front.r)}px">${esc(cut(self.label, 9))}</span>`);
  /** The way in as bubbles: h hello, j join, the line to them from my circle. at: beside me, or at a card (small, join hangs on hello: a line from my circle would cross the name). */
  const way = (n, look, h, j, at = '') => {
    svg.push(`<path class="way ${look}" d="${bridge(d.front, h, 0.1)}"/>`);
    if (look === 'sending') for (let i = 0; i < Math.max(1, snap.sent ?? 0); i++) svg.push(`<circle class="dot-run" r="3"><animateMotion dur="1.1s" begin="${(i * 0.25).toFixed(2)}s" repeatCount="indefinite" path="${bridge(d.front, h, 0.1)}"/></circle>`);
    const bubble = (word, b) => `<span class="way-bubble ${word} ${look}${at}" data-role="sp:${n}" style="left:${f1(b.x - b.r)}px;top:${f1(b.y - b.r)}px;width:${f1(2 * b.r)}px;height:${f1(2 * b.r)}px;font-size:${f1(Math.min(at ? 10.5 : 12, b.r * 0.66))}px">${word}${word === 'hello' && look === 'sent' && snap.code ? `<small>${esc(snap.code)}</small>` : ''}</span>`; // the word stays inside its circle, also on a phone held across (22.12.) · waiting: the code of this device, as my moon sees it beside my hello (01.01.)
    html.push(bubble('hello', h));
    if (['accepted', 'loading'].includes(look)) { svg.push(`<path class="way join-way ${look}" d="${at ? `M${f1(j.x)} ${f1(j.y - j.r)}L${f1(h.x)} ${f1(h.y + h.r)}` : bridge(j, d.front, -0.08)}"/>`); html.push(bubble('join', j)); }
  };
  if (hiddenTide) way(tide.card.n, tide.look, L.hello, L.join);
  const aim = (pile) => (snap.targets?.up === pile ? ' target up' : snap.targets?.down === pile ? ' target down' : ''); // where the person looked at can go (20.12.): on = coral, back = grey dashed
  for (const p of L.piles) html.push(`<div class="pile${p.n || (p.pile === 'hello' && snap.tideExtra?.aside) ? '' : ' faint'}${aim(p.pile)}${mark(`hello:${(snap.hellos ?? []).findIndex((x) => x.pile === p.pile)}`)}" data-pile="${esc(p.pile)}" data-role="hello:${(snap.hellos ?? []).findIndex((x) => x.pile === p.pile)}" style="left:${f1(p.x)}px;top:${f1(p.y)}px;width:${f1(p.s)}px;height:${f1(p.s)}px"><b>${p.pile}</b><em>${p.n}</em>${p.pile === 'hello' && snap.tideExtra?.unchecked ? `<i class="unchecked">${Number(snap.tideExtra.unchecked)}</i>` : ''}${p.pile === 'hello' && snap.tideExtra?.aside ? `<i class="aside">${Number(snap.tideExtra.aside)}</i>` : ''}${workBox(work?.(`pile:${p.pile}`) ?? null)}</div>`); // 17.12.: the tide being read, a hello coming in, the moon's yes under way – and hellos that came without a valid waveletmark, counted · 22.12.: those set aside, in a small dashed ring
  const nameOn = (label) => { const s = String(label ?? ''), mine = ` · ${self.label}`; return self.label && s.endsWith(mine) ? s.slice(0, -mine.length) : s; }; // my folder at a further sharing point (22.12.): the card says where, the line to me says whose
  for (const t of L.cards) {
    const c = { x: t.x + t.s / 2, y: t.y + t.s / 2 }, r = t.s / 2 + 5;
    const box = `style="left:${f1(t.x)}px;top:${f1(t.y)}px;width:${f1(t.s)}px;height:${f1(t.s)}px"`;
    if (t.near != null) { html.push(`<div class="card contacts near${t.near ? '' : ' faint'}${mark(t.role)}" data-role="near" ${box}><svg viewBox="0 0 24 24"><path d="${NEAR_SIGN}"/></svg>${t.near ? `<em>${Number(t.near)}</em>` : ''}</div>`); continue; }
    if (t.contacts != null) { html.push(`<div class="card contacts${t.contacts ? '' : ' faint'}${mark(t.role)}" data-role="contacts" ${box}><svg viewBox="0 0 24 24"><path d="${PEOPLE}"/></svg>${t.contacts ? `<em>${Number(t.contacts)}</em>` : ''}</div>`); continue; }
    if (t.choice) { html.push(`<div class="card choice${t.found ? ' breathe found' : ''}${t.faint ? ' faint' : ''}${mark(t.role)}" data-role="${t.role}" ${box}><span>${esc(cut(t.label, 22))}</span>${t.sub ? `<small>${esc(cut(t.sub, 16))}</small>` : ''}</div>`); continue; }
    if (t.waitsForMe) { html.push(`<div class="card waits breathe${t.given ? ` given ${t.given}` : ''}${snap.sending === t.role ? ' sending' : ''}${mark(t.role)}" data-role="${t.role}" ${box}><span>${esc(cut(t.label))}</span>${t.given === 'take' ? '<i class="comes"></i>' : ''}</div>`); continue; } // given (28.11.): left for this device at a group's tide – a grant (her folder, always) or a take (a dot: one take, now)
    if (ways.has(t.n)) { // a further sharing point (22.12.): its card with its name, hello and join at its right edge – nothing flows there yet
      const w = wayAt(t);
      html.push(`<div class="card tide${mark(t.role)}" data-role="${t.role}" ${box}><span>${esc(cut(t.label))}</span></div>`);
      way(t.n, ways.get(t.n), w.hello, w.join, ' at-card');
      continue;
    }
    const mine = tide.look === 'joined' && /\/Sign\/?$/.test(t.path ?? '') ? ' mine' : '';
    html.push(`<div class="card ${t.state ?? ''}${t.encrypted ? ' ambered' : ''}${t.locked || t.closed ? ' locked' : ''}${t.shown ? ' shown' : ''}${mine}${snap.focus === t.n ? ' focus' : ''}${chosen(t.label)}${mark(t.role)}" data-role="${t.role}" ${box}><span>${esc(cut(nameOn(t.label)))}</span>${t.count != null ? `<em>${Number(t.count)}</em>` : ''}${workBox(t.workKey ? work?.(t.workKey) ?? null : null)}</div>`); // 17.12.: what is on its way there, or being read there
    for (const [k, [a, b]] of Object.entries(TILE_ARCS)) {
      const on = (t.consent ?? []).includes(k) || (t.kinds ?? []).includes(k) || ((t.always || t.alwaysAll) && !(t.kinds ?? []).length);
      svg.push(`<path class="card-arc ${on ? 'on' : 'off'}" d="${arcPath(c.x, c.y, r, a + 4, b - 4)}"/><path class="hit" data-role="sp-kind:${t.n}:${k}" d="${arcPath(c.x, c.y, r, a + 4, b - 4)}"/>`);
    }
    if (t.always || t.alwaysAll || t.backupOwn) {
      const all = t.alwaysAll || t.backupOwn, from = all ? d.back : d.front, [tx, ty] = polar(c.x, c.y, r, -35);
      svg.push(`<path class="flow ${all ? 'all' : 'new'}" data-role="bridge:0:${t.n}" d="${bridge(from, { x: tx, y: ty })}"/>`);
    }
    for (const to of t.copyTo ?? []) { const o = L.cards.find((x) => x.n === to); if (o) svg.push(`<path class="flow new" d="${bridge(c, { x: o.x + o.s / 2, y: o.y + o.s / 2 })}"/>`); }
  }
  if (snap.swarm) { const v = swarmView(snap.swarm, size); html.push(v.html); svg.push(v.svg); }
  for (const n of L.native) html.push(n.wide
    ? `<span class="native wide" data-role="${n.role}" style="left:${f1(n.x)}px;top:${f1(n.y)}px;width:${f1(n.w)}px;height:${f1(n.s)}px">${SAVE_SIGN}<b>${esc(saveLabel)}</b></span>`
    : `<span class="native" data-role="${n.role}" style="left:${f1(n.x)}px;top:${f1(n.y)}px;width:${f1(n.s)}px;height:${f1(n.s)}px">${GLYPH[n.id] ?? esc(String(n.label ?? '').charAt(0))}</span>`);
  if (snap.apps?.length) html.push(appRow(snap.apps, L.k)); // the native app: every app that takes a share, side by side, sliding (as until 16.11.)
  if (snap.confirm) html.push(confirmHtml(snap.confirm, size, L.k));
  if (snap.note) html.push(`<div class="menu-note" data-role="note" style="--k:${L.k.toFixed(3)}">${esc(snap.note)}</div>`); // as far up as the row below it is high (28.12.: on an iPad it lay across the download)
  if (drag && !drag.rise) svg.push(`<path class="carry ${drag.all ? 'all' : 'new'}" d="M${f1(drag.x0)} ${f1(drag.y0)}L${f1(drag.x)} ${f1(drag.y)}"/>`);
  return { html: html.join(''), svg: svg.join(''), layout: L, tide };
}

/**
 * The share row at the very bottom (native app, as in the version until 16.11.): every app that takes a share, the most
 * used first, each with its own icon and name; it slides left and right under the finger (the browser's own scrolling:
 * smooth, with momentum, snapping to an app). A tap = the last take goes there; ↑ on the row = the system's share sheet.
 */
export function appRow(apps, k = 1) {
  const icon = (a) => (a.icon ? `<img src="${esc(String(a.icon).startsWith('data:') ? a.icon : `data:image/png;base64,${a.icon}`)}" alt="">` : `<i>${GLYPH[a.glyph] ?? '↗'}</i>`);
  const items = apps.map((a, i) => `<span class="app" data-role="app:${i}">${icon(a)}<em>${esc(cut(a.label ?? '', 11))}</em></span>`).join('');
  return `<div class="row" data-role="row-area" style="--k:${k.toFixed(3)}">${items}<span class="app" data-role="out:system"><i>⋯</i><em></em></span></div>`;
}

/**
 * The first circle (engine: confirm): what goes to this sharing point, before anything goes. Its name, the three strands
 * as bars (visual left · context bottom · sound right, tap = on/off), the middle = yes (→ from now on · a number = that
 * many takes now). Pushed down or a tap beside it = nothing goes.
 */
export function confirmHtml(c, { w, h }, k = 1) {
  const s = Math.min(w - 48 * k, 300 * k), x = (w - s) / 2, y = (h - s) / 2 - 20 * k;
  const bar = (kind, cls) => `<i class="bar ${cls}${c.kinds.includes(kind) ? ' on' : ''}" data-role="confirm:${kind}"></i>`;
  return `<div class="confirm-veil" data-role="sheet"></div><div class="confirm" data-role="confirm:box" style="left:${f1(x)}px;top:${f1(y)}px;width:${f1(s)}px;height:${f1(s)}px">`
    + `<b>${esc(cut(c.label, 18))}</b>${bar('v', 'left')}${bar('x', 'bottom')}${bar('a', 'right')}`
    + `<span class="confirm-ok${c.kinds.length ? '' : ' none'}" data-role="confirm:ok">${c.how === 'new' ? '→' : esc(String(c.count ?? 1))}</span></div>`;
}
