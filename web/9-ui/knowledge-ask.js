// knowledge-ask.js — my knowledge, typed in the moment it is needed (09.12., user: „Wissen als etwas Eigenes, als Ausdruck
//            von mir, Selbstvertrauen“ · „Setze um“).
//
// Purpose:   two things of mine for every widening (08.12.): this phone + my knowledge. Before the sheet, before ↑ on a new
//            phone's card, after the paper on a new phone – one field over everything, its letters hidden. My knowledge
//            stands nowhere: the field forgets it when it closes, the caller makes the mark knot from it and lets it go.
// In / out:  askKnowledge({ say: { ask, again, differ }, twice, doc }) → Promise<string | null>
//              twice: the first time, typed again to be sure (it is set by the first sheet)
//              null: closed (tap beside the field, ↓, Escape)
// Depends:   look.css (.knowledge-ask: the nest's pastel and edge)
// Limits:    the field asks for at least 1 character; how far it carries is the knowledge's own weight
//            (≈ 15 bits for one word … ≈ 48 bits for a long sentence, 8-join/signers.js markKnot).

export function askKnowledge({ say = {}, twice = false, doc = globalThis.document } = {}) {
  if (!doc?.body) return Promise.resolve(null);
  return new Promise((resolve) => {
    const veil = doc.createElement('div'), box = doc.createElement('form'), label = doc.createElement('div'), input = doc.createElement('input');
    // 10.12. (user: „UI von Wissen wie bei Schachtelung“): the field is a pastel-yellow bubble with its edge, as a bracket
    // in the row; the question a chip at its top, what I type a chip inside it – my knowledge nested in me (look.css .knowledge-ask)
    veil.className = 'knowledge-ask';
    box.className = 'k-nest';
    label.className = 'chip k-say';
    Object.assign(input, { type: 'password', autocomplete: 'off', spellcheck: false, className: 'k-in' });
    input.setAttribute('autocapitalize', 'none');
    input.setAttribute('aria-label', say.ask ?? 'knowledge');
    let first = null;
    const show = (t) => { label.textContent = t; input.value = ''; input.focus(); };
    const done = (v) => { input.value = ''; first = null; veil.remove(); resolve(v); };
    box.addEventListener('submit', (e) => {
      e.preventDefault();
      const v = input.value;
      if (!v.trim()) return;
      if (!twice) return done(v);
      if (first == null) { first = v; return show(say.again ?? '…'); }
      if (v === first) return done(v);
      first = null; show(say.differ ?? say.ask ?? '…');
    });
    veil.addEventListener('pointerdown', (e) => { if (e.target === veil) done(null); });
    input.addEventListener('keydown', (e) => { if (e.key === 'Escape') done(null); });
    box.append(label, input); veil.append(box); doc.body.append(veil);
    show(say.ask ?? '…');
  });
}
