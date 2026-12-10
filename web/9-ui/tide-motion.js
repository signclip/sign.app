// tide-motion.js — the moon's tide moving (10.12., user: „hello · join · within flow für moon … eindeutig, visuell animiert“ ·
//            the sketch of the same day: „So bauen“).
//
// Purpose:   the four piles hello · join · within · quiet stand in the sharing menu as before (paint-sharing.js). When a
//            person moves on – the moon's ↑ or ↓ in the single view, her device taking its answer, a new hello coming in –
//            her card glides from the pile she left to the pile she is in now, with her wake when it is known, and that
//            pile lights up for a moment. What moved is read from two looks at the tide, nothing else is told:
//              hello → join     the same hello, now with its answer (helloPath stays)
//              join → hello     the answer taken back (↓)
//              join → within    the hello gone from join, an account folder of her name in within (a new one or hers)
//              within ↔ quiet   the account folder moved (folder stays)
//              → hello          a hello that was nowhere before: it comes from above, from her phone
//              quiet →          deleted for good: it fades where it was
// In / out:  tideMoves(before, after) → [{ key, name, wake, from, to }] · before/after: { hello, join, within, quiet } of
//            [{ key, name, wake }] (key: helloPath or folder) · flyTide(moves, { rectOf, doc, reduced }) → elements made
// Depends:   browser for flyTide (Web Animations API); tideMoves is pure
// Test:      tests/ui.test.mjs ("the moon's tide moving")
// Limits:    0.7 s a flight, the light 0.9 s · at most MOST = 8 cards fly at once (more move without flying: a tide that
//            filled while the menu was shut) · a card shows her wake (looked at in Similar), else her initial.

export const PILES = Object.freeze(['hello', 'join', 'within', 'quiet']);
export const MOST = 8, FLY_MS = 700, LIGHT_MS = 900;

const keyed = (list) => new Map((list ?? []).map((x) => [x.key, x]));

/** What moved between two looks at the tide. → [{ key, name, wake, from, to }] (from/to: a pile, or null = came / went) */
export function tideMoves(before, after) {
  if (!before || !after) return [];
  const was = Object.fromEntries(PILES.map((p) => [p, keyed(before[p])])), now = Object.fromEntries(PILES.map((p) => [p, keyed(after[p])]));
  const pileOf = (side, key) => PILES.find((p) => side[p].has(key)) ?? null;
  const out = [], seen = new Set();
  for (const p of PILES) for (const [key, x] of now[p]) {
    const from = pileOf(was, key);
    if (from === p) continue;
    seen.add(key);
    out.push({ key, name: x.name ?? '', wake: x.wake ?? null, from, to: p });
  }
  for (const p of PILES) for (const [key, x] of was[p]) {
    if (seen.has(key) || pileOf(now, key)) continue;
    // gone from join without coming back to hello: taken into an account – within, by her name
    const into = p === 'join' ? [...now.within.values()].find((w) => w.name && w.name === x.name) : null;
    if (into) { out.push({ key, name: x.name ?? '', wake: x.wake ?? null, from: 'join', to: 'within' }); continue; }
    out.push({ key, name: x.name ?? '', wake: x.wake ?? null, from: p, to: null });
  }
  // an account folder that is new in within because a join went there flies once, from join (not also from above)
  return out.filter((m) => !(m.from === null && m.to === 'within' && out.some((o) => o.from === 'join' && o.to === 'within' && o.name === m.name)));
}

/**
 * The flights on the page. rectOf(pile) → DOMRect or null · reduced: prefers-reduced-motion – then only the light.
 * Each card is a small rounded square over everything (z 7, above the sharing menu's 6), gone when it has landed.
 */
export function flyTide(moves, { rectOf, doc = globalThis.document, reduced = false } = {}) {
  if (!doc?.body || !moves?.length) return [];
  const made = [];
  const light = (r) => {
    if (!r) return;
    const g = doc.createElement('div');
    g.className = 'tide-light';
    Object.assign(g.style, { left: `${r.left}px`, top: `${r.top}px`, width: `${r.width}px`, height: `${r.height}px` });
    doc.body.append(g); made.push(g);
    const done = () => g.remove();
    if (g.animate) g.animate([{ opacity: 0 }, { opacity: 1, offset: 0.25 }, { opacity: 0 }], { duration: LIGHT_MS, easing: 'ease-out' }).finished.then(done, done);
    else setTimeout(done, LIGHT_MS);
  };
  for (const m of moves.slice(0, MOST)) {
    const a = m.from ? rectOf(m.from) : null, b = m.to ? rectOf(m.to) : null;
    if (reduced || !(a || b)) { light(b ?? a); continue; }
    const size = Math.round(Math.min(44, (b ?? a).width * 0.42)), at = (r) => ({ x: r.left + r.width / 2 - size / 2, y: r.top + r.height / 2 - size / 2 });
    const start = a ? at(a) : { x: at(b).x, y: at(b).y - 90 }, end = b ? at(b) : { x: start.x, y: start.y - 30 }; // came: from above, from her phone · went: it lifts away
    const c = doc.createElement('div');
    c.className = 'tide-fly';
    Object.assign(c.style, { left: `${start.x}px`, top: `${start.y}px`, width: `${size}px`, height: `${size}px`, ...(m.wake ? { backgroundImage: `url("${m.wake}")` } : {}) });
    if (!m.wake) c.textContent = String(m.name || '?').charAt(0).toUpperCase();
    doc.body.append(c); made.push(c);
    const done = () => { c.remove(); if (b) light(b); };
    const dx = end.x - start.x, dy = end.y - start.y, lift = -Math.min(40, Math.abs(dx) * 0.25); // a small arc over the piles
    if (c.animate) c.animate([
      { transform: 'translate(0, 0) scale(1)', opacity: m.from ? 1 : 0 },
      { transform: `translate(${dx / 2}px, ${dy / 2 + lift}px) scale(1.12)`, opacity: 1, offset: 0.5 },
      { transform: `translate(${dx}px, ${dy}px) scale(${b ? 1 : 0.6})`, opacity: b ? 1 : 0 },
    ], { duration: FLY_MS, easing: 'cubic-bezier(.3,.7,.3,1)' }).finished.then(done, done);
    else setTimeout(done, FLY_MS);
  }
  return made;
}
