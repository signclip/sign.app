// fly.js — words flowing into the takes of a line, or out of them (30.11., user: „die Begriffe von unten überall hoch
//            einfließen und die line einmal durchläuft … oder die Takes durchläuft und bei jedem, in dem es vorkommt, es
//            herauszieht“).
//
// Purpose:   the line chosen, words written, ← far = onto every take (gestures-take.js lineContext): a chip rises from
//            the row under the take into each take, one after another along the line, oldest first. ↓ far = out: the
//            line is run through the same way, and at every take that had the word a chip comes out and sinks to the
//            row, fading. Takes that did not change get only the passing ring. Nothing is decided here: the change is
//            already made and saved; this only shows it.
// In/out:    flyPlan({ slots, changed, from, without }) → [{ i, at: ms, from, to, moves }] (pure, tested) ·
//            flyWords(root, plan, text) puts the chips and rings into root and removes them when done.
// Depends:   browser for flyWords (Element.animate); flyPlan none.
// Test:      tests/ui.test.mjs (order, timing, who moves).
// Limits:    one step = 140 ms, one flight = 520 ms: 6 takes ≈ 1.2 s, 20 takes ≈ 3.2 s; takes outside the screen are
//            skipped (lineSlots shows ≤ LINE_SIDE on each side). No sound; the phone gives one buzz (gestures-take.js).

export const STEP_MS = 140, FLIGHT_MS = 520;

/**
 * slots: [{ i, x, y, r }] (layout.js lineSlots, those on screen) · changed: Set of take indices that changed ·
 * from: { x, y } (the row) · without: true = out of the takes. → the flights in the order the line is run through.
 */
export function flyPlan({ slots = [], changed = new Set(), from, without = false }) {
  const order = [...slots].sort((a, b) => a.i - b.i);
  return order.map((s, n) => {
    const at = { x: s.x, y: s.y }, moves = changed.has(s.i);
    return { i: s.i, at: n * STEP_MS, r: s.r, moves, take: at, into: !without, from: without ? at : from, to: without ? from : at };
  });
}

/** Show a plan: a ring passes each take; where it moves, a chip with the words flies (in: shrinking into the take · out: growing, sinking, fading). */
export function flyWords(root, plan, text) {
  if (!root?.animate && !root?.appendChild) return;
  const doc = root.ownerDocument ?? document, made = [];
  for (const f of plan) {
    const ring = doc.createElement('i');
    ring.className = 'fly-ring';
    Object.assign(ring.style, { left: `${f.take.x - f.r}px`, top: `${f.take.y - f.r}px`, width: `${2 * f.r}px`, height: `${2 * f.r}px` });
    root.appendChild(ring); made.push(ring);
    const ringAt = f.at + (f.into && f.moves ? FLIGHT_MS * 0.7 : 0); // in: when the chip arrives · out or unchanged: when the run passes
    ring.animate?.([{ opacity: 0, transform: 'scale(.6)' }, { opacity: 0.9, transform: 'scale(1.15)', offset: 0.4 }, { opacity: 0, transform: 'scale(1.4)' }], { duration: FLIGHT_MS, delay: ringAt, fill: 'both', easing: 'ease-out' });
    if (!f.moves || !text) continue;
    const chip = doc.createElement('span');
    chip.className = 'chip next fly-chip';
    chip.textContent = text;
    Object.assign(chip.style, { left: `${f.from.x}px`, top: `${f.from.y}px` });
    root.appendChild(chip); made.push(chip);
    const dx = f.to.x - f.from.x, dy = f.to.y - f.from.y, into = f.into;
    chip.animate?.(into
      ? [{ transform: 'translate(-50%,-50%) scale(1)', opacity: 0 }, { transform: 'translate(-50%,-50%) scale(1)', opacity: 1, offset: 0.12 }, { transform: `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px)) scale(.35)`, opacity: 0.9, offset: 0.9 }, { transform: `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px)) scale(.2)`, opacity: 0 }]
      : [{ transform: 'translate(-50%,-50%) scale(.3)', opacity: 0 }, { transform: 'translate(-50%,-50%) scale(.6)', opacity: 1, offset: 0.2 }, { transform: `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px)) scale(1)`, opacity: 0 }],
      { duration: FLIGHT_MS, delay: f.at, fill: 'both', easing: into ? 'cubic-bezier(.3,.7,.4,1)' : 'cubic-bezier(.5,0,.7,.4)' });
  }
  const end = (plan.at(-1)?.at ?? 0) + FLIGHT_MS * 1.8;
  setTimeout(() => made.forEach((e) => e.remove()), end);
}
