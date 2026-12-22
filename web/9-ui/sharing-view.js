// sharing-view.js — the sharing menu as positions and looks (16.11.), opened by ↑ on the button.
//
// Purpose:   top left the accounts on this device as small bubbles (Moon, Atlas, Groups square: they come straight from
//            our Nextcloud; every other account round), the current one ringed; top right the + (takes the clipboard:
//            a folder, a federated id, a local folder; empty clipboard = a new account on this device = onboarding).
//            Below the cards: first this device as one circle with the current account's name (05.12., user: „die
//            Kachel von meiner eigenen Person soll nur wie ein Kreis aussehen“). Then every sharing point. At the
//            bottom what the system offers: save, print (only if possible), the preferred messenger, mail, more.
//            The way into Sign shows as bubbles beside the device, never as text (JOIN_LOOKS):
//              offer     hello bubble, right of the device and a little above (like the sharing sign)
//              sending   the line to it builds up, dots (the strands) run over it
//              sent      hello dashed, the line solid                accepted  hello thick, a join bubble under it
//              loading   the line from join runs dashed towards me    joined    join solid, its word becomes sign;
//                                                                              hello goes, my own Nextcloud folder comes
//            The project's own stands beside the device, every further one at its card (wayAt, 22.12.).
//            Connections: a line from my circle to a card. Dashed = from now on; solid, thick = all stored is copied
//            too, and from now on (carried after a hold on the circle). Which strands flow: the small arcs
//            around a card, tapped one by one. A dark inner edge = encrypted (double tap on a local bubble).
// Depends:   nothing
// Test:      tests/ui.test.mjs
// Limits:    ≤ 8 account bubbles (more scroll) · cards 3 per row on a phone, 5 on a tablet · ≤ 5 system targets.

export const ROLES = ['moon', 'atlas', 'groups'];
export const JOIN_LOOKS = ['none', 'offer', 'sending', 'sent', 'accepted', 'loading', 'joined'];
export const PILES = ['hello', 'join', 'within', 'quiet'];

/**
 * The look of the way in, from what share-group.js reports. tide: null | 'tide' | 'hello' | 'ready' | 'join' |
 * 'join-own' | 'within' · busy: 'hello' | 'join' while it is on its way · ready: enough takes for a hello (name sign
 * + 3 password gestures) · linked: the account already has its own Nextcloud. → one of JOIN_LOOKS
 */
export function joinLook({ tide = null, busy = null, ready = false, linked = false } = {}) {
  if (linked || tide === 'join' || tide === 'join-own' || tide === 'within') return 'joined';
  if (busy === 'join') return 'loading';
  if (tide === 'ready') return 'accepted';
  if (busy === 'hello') return 'sending';
  if (tide === 'hello') return 'sent';
  return ready ? 'offer' : 'none';
}

/** Is an account a role (square bubble)? */
export const isRole = (account) => ROLES.includes(account?.role);

/** What the + does now: take the clipboard, or start a new account. */
export const plusDoes = (clip) => (String(clip ?? '').trim() ? 'paste' : 'new-account');

/**
 * Positions. menu: { accounts, cards, piles (moon: { hello: n, … } or null), join (JOIN_LOOKS), native } · size { w, h }
 * → { k, accounts: [{ x, y, s, square, current }], plus, device: { x, y, s, front, back }, hello, join, cards: [{ n, x, y, s }],
 *     piles: [{ pile, x, y, s, n }], native: [{ id, x, y, s }] }
 */
export function menuLayout(menu, { w, h }, { under = 0, left = 0, right = 0 } = {}) { // under (08.12.): where the row of the senses ends – the menu begins below it · left, right (18.12., user: „Siehst du die Überlappungen“): the open rails of letters and date stand over the menu there – it lies between them
  const k = Math.min(w / 390, h / 760);
  const pad = 18 * k, padL = Math.max(pad, left + 8 * k), padR = Math.max(pad, right + 8 * k), top = Math.max(34 * k, under + 21 * k), room = w - padL - padR;
  const accounts = (menu.accounts ?? []).slice(0, 8).map((a, i) => ({ ...a, x: padL + 14 * k + i * 34 * k, y: top, s: 26 * k, square: isRole(a) }));
  const plus = { x: w - padR - 14 * k, y: top, s: 30 * k };
  const cols = w >= 700 ? 5 : 3, gap = 14 * k;
  const ts = Math.min(112 * k, (room - gap * (cols - 1)) / cols);
  const dy = top + 44 * k;
  const device = { x: padL, y: dy + 22 * k, s: ts * 1.15 };
  device.front = { x: device.x + device.s * 0.5, y: device.y + device.s * 0.5, r: device.s * 0.42 }; // my own: one circle (05.12., user: „nur wie ein Kreis“)
  device.back = device.front; // everything stored and from now on start at the same circle; the line's look tells them apart
  const hello = { x: device.x + device.s + 54 * k, y: device.y - 4 * k, r: 24 * k };
  const join = { x: hello.x, y: hello.y + 66 * k, r: 24 * k };
  let y = device.y + device.s + 36 * k;
  const piles = menu.piles ? PILES.map((pile, i) => ({ pile, n: menu.piles[pile] ?? 0, x: padL + i * (room / 4), y, s: room / 4 - gap })) : [];
  if (piles.length) y += piles[0].s + 26 * k;
  const cards = (menu.cards ?? []).map((t, i) => ({ ...t, x: padL + (i % cols) * (ts + gap), y: y + Math.floor(i / cols) * (ts + 26 * k), s: ts }));
  const natives = (menu.native ?? []).slice(0, 5);
  const ns = 46 * k, nGap = (room - natives.length * ns) / Math.max(1, natives.length - 1), ny = h - pad - ns - 8 * k;
  // the web (18.12., user: „Download in der Mitte … mittig unten als etwas breiterer Button“): the download a pill of 132 px
  // centred at the bottom, the system's share sheet round beside it on the right, 12 px apart
  const pill = natives.find((n) => n.wide), pw = 132 * k;
  const native = pill
    ? natives.map((n) => (n.wide ? { ...n, x: (w - pw) / 2, y: ny, s: ns, w: pw } : { ...n, x: (w + pw) / 2 + 12 * k, y: ny, s: ns }))
    : natives.map((n, i) => ({ ...n, x: padL + i * (ns + nGap), y: ny, s: ns }));
  return { k, accounts, plus, device, hello, join, cards, piles, native };
}

/**
 * A further sharing point's way in (22.12.): its card stands with the others, its name in the middle, hello in its upper right corner and
 * join, once the moon answered, in the lower one – so with several each hello says whose it is. On a small card (a phone held across:
 * 55 px) they sit on its corners, 26 px wide at least, so the name between them stays free. t: the card { x, y, s } → { hello, join }
 */
export function wayAt(t) {
  const r = Math.max(t.s * 0.17, 13), inside = t.s >= 84 ? r + t.s * 0.045 : r * 0.25, x = t.x + t.s - inside;
  return { hello: { x, y: t.y + inside, r }, join: { x, y: t.y + t.s - inside, r } };
}

/** A card's small arcs (consent: which strands flow there), as degrees like the take: v left · x bottom · a right. */
export const TILE_ARCS = Object.freeze({ v: [220, 300], x: [140, 220], a: [60, 140] });

/** The line between two points, bent a little upwards (a bridge). */
export function bridge(a, b, bend = 0.18) {
  const mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2 - Math.hypot(b.x - a.x, b.y - a.y) * bend;
  return `M${a.x.toFixed(1)} ${a.y.toFixed(1)}Q${mx.toFixed(1)} ${my.toFixed(1)} ${b.x.toFixed(1)} ${b.y.toFixed(1)}`;
}

/** A connection's look: from the front bubble = new only (dashed), from the back = all (solid, thick). */
export const linkLook = (from) => (from === 'all' ? 'all' : 'new');
