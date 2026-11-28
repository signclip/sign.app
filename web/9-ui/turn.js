// turn.js — the cloud turns when another respect arranges it (28.11., user: "Animation mehrdimensional,
//           vierdimensionale Drehung der Wolke").
//
// Purpose:   the cloud has four respects – letters, date, spot, who – and a screen shows two directions of them. When
//            what runs across or what stands upright changes (similar-arrange.js turnOf), the cloud turns round its
//            own middle like a body one looks at from another side: what stood there turns away and fades, what comes
//            turns in from the other side.
//              'y'   what runs across changed    → round the upright axis
//              'x'   what stands upright changed → round the lying axis
//              'yx'  both                         → round the diagonal
//            What turns away are copies (data-ghost: morph.js leaves them alone, they take no finger and remove
//            themselves); what turns in are the cloud's own elements, moved by the browser's animation – nothing is
//            written into their style, so drawing anew in between (a picture arrives) does not disturb it.
// In / out:  leaving(cloud) before the cloud is drawn anew → the copies · turn(cloud, ghosts, how, box) after
// Depends:   browser (Web Animations)
// Test:      needs a page; checked in Chrome as a phone upright, across and as a tablet
// Limits:    0.42 s (0.2 s away, 0.26 s in, overlapping by 40 ms); ≤ 40 bubbles or 130 cells move, each one animation;
//            no turn when the system asks for reduced motion (app.js).

export const TURN_MS = 420;
const PARTS = '.tile, .bundle, .cell, .axis, .area, .area-part, .cloud-map';
const own = (cloud) => [...cloud.children].filter((el) => el.matches(PARTS) && !el.dataset.ghost);
const spin = (how, deg) => (how === 'y' ? `rotateY(${deg}deg)` : how === 'x' ? `rotateX(${deg}deg)` : `rotate3d(1, 1, 0, ${deg}deg)`);
/** One element's turn round the cloud's middle (cx, cy): moved to the middle, turned there, moved back – its own style stays untouched. */
function about(el, cx, cy, how, from, to) {
  const r = el.getBoundingClientRect(), dx = (cx - (r.left + r.width / 2)).toFixed(1), dy = (cy - (r.top + r.height / 2)).toFixed(1);
  const at = (deg) => `translate(${dx}px, ${dy}px) perspective(900px) ${spin(how, deg)} translate(${-dx}px, ${-dy}px)`;
  return [{ transform: at(from) }, { transform: at(to) }];
}

/** The cloud as it stands, copied before it is drawn anew. → [element] (not yet in the page) */
export function leaving(cloud) {
  return own(cloud).map((el) => {
    const g = el.cloneNode(true);
    for (const n of [g, ...g.querySelectorAll('[data-key], [data-role]')]) { n.removeAttribute('data-key'); n.removeAttribute('data-role'); }
    g.dataset.ghost = '1';
    g.style.pointerEvents = 'none';
    g.style.animation = 'none';
    return g;
  });
}

/** After the cloud was drawn anew: the copies turn away, the new cloud turns in. box: the cloud { x, y, w, h } (its middle is the pivot). */
export function turn(cloud, ghosts, how, box, { ms = TURN_MS } = {}) {
  if (!how || !cloud?.animate) return false;
  const cx = box.x + box.w / 2, cy = box.y + box.h / 2, out = ms * 0.48, into = ms * 0.62;
  for (const g of ghosts) {
    cloud.appendChild(g);
    const [a, b] = about(g, cx, cy, how, 0, -86);
    const run = g.animate([{ ...a, opacity: 1 }, { ...b, opacity: 0 }], { duration: out, easing: 'ease-in', fill: 'forwards' });
    const gone = () => g.remove();
    run.finished.then(gone, gone);
    setTimeout(gone, out + 120); // also when the animation never ends (a page in the background)
  }
  for (const el of own(cloud)) {
    const [a, b] = about(el, cx, cy, how, 86, 0);
    el.animate([{ ...a, opacity: 0 }, { ...b, opacity: 1 }], { duration: into, delay: ms - into, easing: 'ease-out', fill: 'backwards' });
  }
  return true;
}
