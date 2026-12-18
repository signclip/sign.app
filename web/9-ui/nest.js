// nest.js — the lagoon moves through its nesting smoothly (18.12., user: „das Clustern der Metadaten z.b. Date in Tag
//           Monat Jahr smooth gleichmäßig“).
//
// Purpose:   a step of the nesting (day → month → year, A → A–C, the leading word → the whole context) drew the lagoon
//            anew at once: the bubbles jumped. Now every bubble and card that stays glides from where it stood to where
//            it stands; a bubble that is new grows out of the bubbles it gathers (coarser: the days melt into their
//            month) or out of the one it parts from (finer: the month opens into its days) – related by their keys,
//            the coarser key the beginning of the finer one ('2026.11' · '2026.11.29'); one with no relative fades in.
//            Only the browser's animation moves them – nothing is written into their style, so a picture that arrives
//            in between disturbs nothing (as turn.js).
// In / out:  before(lagoon) before the lagoon is drawn anew → the rects · after(lagoon, rects) after it
// Depends:   browser (Web Animations)
// Test:      tests/ui.test.mjs: relatives (keys) · the motion needs a page – checked in Chrome as a phone and a tablet
// Limits:    NEST_MS = 0.3 s, eased out; each part one animation (≤ 40 bubbles or 130 cells); none when the system asks
//            for reduced motion (app.js).

export const NEST_MS = 300;
const PARTS = '.card, .bundle, .cell';
/** Bubbles related by nesting: one key begins the other ('2026.11' and '2026.11.29', 'A' and 'Apfel'); a run 'A–C' holds the letters A, B, C. */
export function related(a, b) {
  const ka = String(a).replace(/^bundle:/, ''), kb = String(b).replace(/^bundle:/, '');
  if (!ka || !kb || ka === kb) return ka === kb;
  const run = (k) => /^(.)–(.)$/u.exec(k), inRun = (r, k) => { const c = k.charAt(0).toLocaleUpperCase('de'); return c >= r[1] && c <= r[2]; };
  const ra = run(ka), rb = run(kb);
  if (ra && rb) return ra[1] <= rb[2] && rb[1] <= ra[2];
  if (ra) return inRun(ra, kb);
  if (rb) return inRun(rb, ka);
  const dec = (k) => /^(\d{3})\ds$/.exec(k), da = dec(ka), db = dec(kb); // a decade '2020s' holds the years that begin with 202
  if (da || db) return da && db ? false : (da ? kb.startsWith(da[1]) : ka.startsWith(db[1]));
  return ka.startsWith(kb) || kb.startsWith(ka);
}
/** Where every part stands before the lagoon is drawn anew: key → rect. */
export function before(lagoon) {
  const m = new Map();
  for (const el of lagoon.querySelectorAll(PARTS)) if (el.dataset.key && !el.dataset.ghost) m.set(el.dataset.key, el.getBoundingClientRect());
  return m;
}
/** After: each part glides from where it stood, a new bubble grows out of where its relatives stood, the rest fades in. */
export function after(lagoon, was) {
  if (!was?.size) return;
  const old = [...was.entries()];
  for (const el of lagoon.querySelectorAll(PARTS)) {
    const key = el.dataset.key; if (!key || el.dataset.ghost) continue;
    const r = el.getBoundingClientRect(); if (!r.width) continue;
    let from = was.get(key) ?? null;
    if (!from && key.startsWith('bundle:')) { // the bubbles it gathers, or the one it opens from
      const kin = old.filter(([k]) => k.startsWith('bundle:') && related(k, key)).map(([, b]) => b);
      if (kin.length) { const x0 = Math.min(...kin.map((b) => b.left)), y0 = Math.min(...kin.map((b) => b.top)), x1 = Math.max(...kin.map((b) => b.right)), y1 = Math.max(...kin.map((b) => b.bottom)); from = { left: x0, top: y0, width: x1 - x0, height: y1 - y0 }; }
    }
    if (!from) { el.animate?.([{ opacity: 0 }, { opacity: getComputedStyle(el).opacity }], { duration: NEST_MS, easing: 'ease-out' }); continue; }
    const dx = from.left + from.width / 2 - (r.left + r.width / 2), dy = from.top + from.height / 2 - (r.top + r.height / 2), s = Math.max(0.2, Math.min(5, (from.width || r.width) / r.width));
    if (Math.abs(dx) < 0.5 && Math.abs(dy) < 0.5 && Math.abs(s - 1) < 0.01) continue;
    el.animate?.([{ transform: `translate(${dx.toFixed(1)}px, ${dy.toFixed(1)}px) scale(${s.toFixed(3)})`, transformOrigin: 'center' }, { transform: 'none', transformOrigin: 'center' }], { duration: NEST_MS, easing: 'cubic-bezier(.2,.8,.2,1)' });
  }
}
