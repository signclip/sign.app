// share-near.js — who is here with me now, in the view of wer: the people found nearby and those connected directly, as
//            a swarm (30.11., user: „wenn es ein wer ist, sollte das doch zu swarm und sharing point wer gehören ·
//            achte auf Konsistenz in der UI“).
//
// Purpose:   the same people as the bubbles at the left edge of the take (direct.js), where every other someone is:
//              the card with ((•))       beside my contacts – its number: how many are found or connected. Shown in the
//                                        app (there is something to find) and whenever someone is there; else not.
//              opened                    the drawing of a swarm (swarm-view.js): me in the middle ·
//                                        connected = a bubble within, a gold line to me (what holds us together) ·
//                                        found, she asks, or I asked = waiting, dashed, on the strip – they breathe:
//                                        a tap takes her in · asked by me = the edge of something being sent
//              tap                       waiting = connect, or yes when she asks (as a tap on a waiting bubble is my
//                                        touch) · connected = the take or line in the button goes to her now (as in a group)
//              double tap                on her = connect · on my bubble = everyone found
//              tap beside, back          the cards again
//            Held on a bubble at the edge of the take = this view opens (direct.js).
// In / out:  nearModel(peers, me) → the model swarm-view.js draws (pure) ·
//            nearSwarm(ctx, { direct, near, person }) → { view, open, opened, back, close, tap, call, count, shown }
// Depends:   direct.js (peers, gesture), near.js (found by the native part); swarm-view.js draws
// Test:      tests/near.test.mjs (the model: who is within, who waits)
// Limits:    ≤ 48 bubbles (swarm-view.js) · her picture stays at the edge of the take; here her name · holding does
//            nothing (a grant names a group's folder) · which way carries her (Wi-Fi, Wi-Fi Aware, Bluetooth only) has no sign yet.

/** The card's sign ((•)): a point and two arcs to each side. */
export const NEAR_SIGN = 'M12 10a2 2 0 1 0 0 4 2 2 0 0 0 0-4zM8.5 8.5 7.1 7.1a6.9 6.9 0 0 0 0 9.8l1.4-1.4a4.9 4.9 0 0 1 0-7zM15.5 8.5a4.9 4.9 0 0 1 0 7l1.4 1.4a6.9 6.9 0 0 0 0-9.8zM4.2 4.2a11 11 0 0 0 0 15.6l1.4-1.4a9 9 0 0 1 0-12.8zM19.8 4.2l-1.4 1.4a9 9 0 0 1 0 12.8l1.4 1.4a11 11 0 0 0 0-15.6z';
const CONNECTED = new Set(['open']);

/** peers: direct.js peers() · me: my name → what swarm-view.js draws. */
export function nearModel(peers, me = '') {
  const within = new Map([['me', { id: 'me', label: me, depth: 0, by: [], at: 0 }]]), waiting = [];
  let busy = null;
  for (const [i, p] of peers.entries()) {
    if (p.state === 'gone') continue;
    if (CONNECTED.has(p.state)) within.set(p.id, { id: p.id, label: p.label || '?', depth: 1, by: ['me'], at: i + 1 });
    else { waiting.push({ id: p.id, label: p.label || '?' }); if (p.state === 'calling' || p.state === 'joining') busy ??= p.id; }
  }
  return { label: '', title: NEAR_SIGN, swarm: { within, waiting }, me: 'me', can: true, left: null, busy, near: true };
}

export function nearSwarm(ctx, { direct = () => null, near = () => null, person = {} } = {}) {
  const st = { open: false };
  const peers = () => direct()?.peers?.() ?? [];
  const count = () => peers().filter((p) => p.state !== 'gone').length;
  /** Is there a card at all: in the app (the native part can find someone), or someone is there. */
  const shown = () => Boolean(near()?.running?.()) || count() > 0;
  const view = () => (st.open ? nearModel(peers(), person.label ?? '') : null);
  const open = () => { st.open = true; ctx.draw?.(); return true; };
  const close = () => { if (!st.open) return false; st.open = false; ctx.draw?.(); return true; };
  /** her: a peer's id (role swarm:<id>). Found = connect · she asks = yes · asked by me = wait. → true when it did something */
  function call(id) {
    const p = peers().find((x) => x.id === id);
    if (!p || p.state === 'open') return false;
    direct()?.gesture({ type: 'tap', role: `direct:${p.id}` });
    return true;
  }
  /** A tap on a bubble of this swarm. → 'give' when she is connected (the engine gives her the take), else null */
  function tap(role) {
    if (role === 'swarm') return close() && null; // beside the bubbles: the cards again
    const id = role.slice(6);
    if (id === 'me' || id === 'more') return null;
    const p = peers().find((x) => x.id === id);
    if (!p) return null;
    if (p.state === 'open') return 'give';
    navigator.vibrate?.(10);
    call(id);
    return null;
  }
  /** Double tap: her = connect · my bubble = everyone found. */
  function twice(id) {
    if (id !== 'me') return call(id);
    let n = 0;
    for (const p of peers()) if (p.state === 'near' || p.state === 'ringing') n += call(p.id) ? 1 : 0;
    if (n) navigator.vibrate?.([10, 40, 10]);
    return n > 0;
  }
  return { view, open, opened: () => st.open, back: close, close, tap, twice, call, count, shown, peer: (id) => peers().find((x) => x.id === id) ?? null };
}
