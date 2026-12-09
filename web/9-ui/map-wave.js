// map-wave.js — nearness on the map (06.12., user: „Nähe zur Auswahl … auf der Karte so sichtbar machen“ ·
// „gerade wenn mehrere ausgewählt sind dass das wie ausbreitende Wellen entweder von oder bis zu den ausgewählten gehen“).
//
// Purpose:   wave on the map (loom §2; user 06.12.: „nutze den Begriff Wave“): rings run over the map from every
//            chosen dune at once (out), or in (06.12., user: „von sehr weit weg quasi das entfernteste gesucht … bis
//            es dann … zu allen gewählten dunes läuft“): they
//            begin at the farthest dune with takes – off the screen too – and close on every chosen one. Each dune
//            with takes lights when the nearest ring reaches it: out = the near first, in = the farthest first.
//            Several chosen = their rings cross; a dune lights by its nearest chosen one.
//            Gesture (proposal, 06.12.): held on a chosen area = the rings run out · let go without moving = they
//            run back in · moved = the stroke marks areas as before (02.12.), the rings go.
// In / out:  waveOf(hexes, chosen, opts) → { from, reach, lit } (pure, tested)
//            showWave(el, hexes, chosen, dir) → the overlay over the map element; it removes itself
// Depends:   paint-over.js mapHexes (where the areas lie as drawn)
// Test:      tests/ui.test.mjs (waveOf)
// Limits:    one overlay at a time · 3 rings per chosen area · 1,400 ms a run · areas without takes stay dark ·
//            distance in the map's own plane (what is drawn), not on the globe.

export const WAVE = Object.freeze({ ms: 1400, rings: 3, gap: 260 }); // a run · rings per chosen area · ms between them

/**
 * hexes: [{ id, x, y, d, n }] as drawn (paint-over.js mapHexes) · chosen: ids · dir: 'out' | 'in'
 * → { from: [{ id, x, y }], reach (px: the farthest area from its nearest chosen one, at least 40), lit: [{ id, d (its
 *     path), dist, delay (ms) }] } – lit nearest first for out, farthest first for in; null when nothing is chosen here
 */
export function waveOf(hexes, chosen, { dir = 'out', ms = WAVE.ms } = {}) {
  const on = new Set(chosen ?? []), from = (hexes ?? []).filter((h) => on.has(h.id));
  if (!from.length) return null;
  const rest = hexes.filter((h) => !on.has(h.id) && h.n).map((h) => ({ id: h.id, d: h.d, dist: Math.min(...from.map((c) => Math.hypot(c.x - h.x, c.y - h.y))) }));
  const reach = Math.max(40, ...rest.map((h) => h.dist));
  const lit = rest.map((h) => ({ ...h, delay: Math.round((dir === 'in' ? 1 - h.dist / reach : h.dist / reach) * ms) })).sort((a, b) => a.delay - b.delay);
  return { from: from.map(({ id, x, y }) => ({ id, x, y })), reach, lit };
}

const f1 = (n) => Number(n).toFixed(1);
let shown = null;

/** The rings over the map element el (svg.dune-map): an svg of the same viewBox laid exactly over it. → the overlay or null */
export function showWave(el, hexes, chosen, dir = 'out') {
  shown?.remove(); shown = null;
  const r = waveOf(hexes, chosen, { dir });
  if (!r || !el?.getBoundingClientRect) return null;
  if (globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return null;
  const box = el.getBoundingClientRect(), vb = el.viewBox?.baseVal, NS = 'http://www.w3.org/2000/svg';
  const R = r.reach * 1.08, last = WAVE.ms + (WAVE.rings - 1) * WAVE.gap;
  const rings = r.from.flatMap((c) => Array.from({ length: WAVE.rings }, (_, i) => `<circle class="wave-ring ${dir}" cx="${f1(c.x)}" cy="${f1(c.y)}" r="${f1(R)}" style="transform-origin:${f1(c.x)}px ${f1(c.y)}px;animation-delay:${i * WAVE.gap}ms;animation-duration:${WAVE.ms}ms"/>`)).join('');
  const lit = r.lit.map((h) => `<path class="wave-lit" d="${h.d}" style="animation-delay:${h.delay}ms"/>`).join('');
  const o = document.createElementNS(NS, 'svg');
  o.setAttribute('class', 'wave-map');
  o.setAttribute('viewBox', vb ? `0 0 ${vb.width} ${vb.height}` : `0 0 ${box.width} ${box.height}`);
  Object.assign(o.style, { left: `${box.left}px`, top: `${box.top}px`, width: `${box.width}px`, height: `${box.height}px` });
  o.innerHTML = lit + rings;
  document.body.append(o);
  shown = o;
  setTimeout(() => { if (shown === o) { o.remove(); shown = null; } }, last + 900);
  return o;
}
/** The rings gone at once (the finger moved: it marks areas now). */
export function stopWave() { shown?.remove(); shown = null; }
