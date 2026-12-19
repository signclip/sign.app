// onboarding-steps.js — the first start teaches the app by using it (16.11.): no text, the next thing pulses.
//
// Purpose:   the way is 8-join/flow.js personStep (name → name sign → 3 password gestures → hello); this wavelet says,
//            for the screen, which element pulses and which gesture a pale point shows on it:
//              drop-name   the chip "Name" lies under the arc: a pale point pulls it down (it flies out)
//              type-name   the row under the arc pulses: tap, type the name, it becomes a chip
//              name-sign   the button pulses: take the name sign. Meanwhile the password gestures show under the arc as
//                          what comes next (mint: preset, can't be changed; the last one empty: one's own)
//              next        a pale point swipes ← on the button: the take is kept, the next one comes up
//              gesture     the preset password gesture is now; Similar shows the matching sign in the double view, to
//                          learn it if it is new · button pulses, then ←
//              own         the row pulses: type one's own word, then take it, then ←
//              share       a pale point swipes ↑ on the button: the sharing menu opens, the hello bubble pulses
//              hello       tap the hello bubble (it carries name sign and password gestures to the tide)
//            The row (30.11., user: „(Name (Passwortgebärde 1 2 frei))“, pastel yellow; colours by now · next · some
//            time, „wie später auch“): onboardingRow shows the name with the password gestures nested behind it.
// Depends:   8-join/flow.js (PASSWORD_PARTS), 1-model/context.js (fromField), chips.js (seriesRow)
// Test:      tests/ui.test.mjs
// Limits:    3 password gestures (flow.js); two of them are preset words drawn for this hello (offers).

import { PASSWORD_PARTS } from '../8-join/flow.js';
import { fromField } from '../1-model/context.js';
import { seriesRow } from './chips.js';

export const STEPS = ['drop-name', 'type-name', 'name-sign', 'next', 'gesture', 'own', 'share', 'hello', 'done'];

/**
 * What pulses now. s: { dropped (the preset name chip pulled away), name (typed), nameSign (taken), gestures (password
 * takes kept, 0–3), takeNow (a take waits to be kept with ←), ownTyped, shareOpen, join (sharing-view joinLook) }
 * → { step, role, gesture: 'tap' | 'drag-down' | 'swipe-left' | 'swipe-up' | null, similar: boolean }
 */
export function hintOf(s = {}) {
  const g = s.gestures ?? 0;
  if (s.join === 'sent' || s.join === 'accepted' || s.join === 'loading' || s.join === 'joined') return { step: 'done', role: null, gesture: null };
  if (g >= PASSWORD_PARTS.length) return s.shareOpen ? { step: 'hello', role: 'hello', gesture: 'tap' } : { step: 'share', role: 'button', gesture: 'swipe-up' };
  if (s.takeNow) return { step: 'next', role: 'button', gesture: 'swipe-left' };
  if (!s.nameSign) {
    if (!s.dropped && !s.name) return { step: 'drop-name', role: 'chip:offer', gesture: 'drag-down' };
    if (!s.name) return { step: 'type-name', role: 'context', gesture: 'tap' };
    return { step: 'name-sign', role: 'button', gesture: 'tap' };
  }
  if (g === PASSWORD_PARTS.length - 1 && !s.ownTyped) return { step: 'own', role: 'context', gesture: 'tap' };
  return { step: g === PASSWORD_PARTS.length - 1 ? 'own' : 'gesture', role: 'button', gesture: 'tap', similar: g < PASSWORD_PARTS.length - 1 };
}

/**
 * The context row while onboarding: the preset name chip first; after the name the password gestures as the coming
 * takes: words = the two drawn words, then an empty one for one's own. → series text for chips.js
 */
export function onboardingSeries({ name = '', dropped = false, nameSign = false, gestures = 0, words = [], own = '' }) {
  // 18.12. (user, loom G4e: „(A(b c d)) sind A b, A c, A d. Wir wollen ja Anfang das A einzeln als Namen“): the name is
  // a take of its own, then the password gestures each with the name in front (G4: the factor in its own bracket):
  // (Lena) (Lena)((Haus) (Baum) (Mond)) = Lena · Lena Haus · Lena Baum · Lena Mond – as the row shows it (onboardingRow: the name heads the nest)
  const parts = [];
  if (!nameSign) parts.push(name ? `(${name})` : dropped ? '' : '(Name)');
  const preset = words.slice(0, PASSWORD_PARTS.length - 1);
  const rest = name || nameSign ? [...preset.slice(nameSign ? gestures : 0), ...(gestures < PASSWORD_PARTS.length && own ? [own] : [])] : [];
  if (rest.length) parts.push(name ? `(${name})(${rest.map((w) => `(${w})`).join(' ')})` : rest.map((w) => `(${w})`).join(' '));
  return parts.filter(Boolean).join(' ');
}

/**
 * The row while onboarding, as it is shown (30.11., user): the name, and nested behind it – a bubble, pastel yellow –
 * the password gestures still to come: the two drawn words and, once it is being typed, one's own. What is taken is
 * unchanged (onboardingSeries: one take per word); this is only how the row looks. Colours as later: the take now full,
 * the next lighter, the ones after lighter still; the name, once its sign is taken, as what holds for all (sticky).
 * o: the onboarding state · live: what is being typed now ('' = nothing) · slot: 'name' | 'own' | null · caret: where the
 * caret stands in what is typed (letters before it) while the keyboard is open, else null → row (chips.js)
 * 18.12. (user: „der Marker ist hinter der schachtelung statt in dem grünen Feld“): the caret stands in the green field
 * itself – in the empty chip before the first letter, between the letters after it – never behind the nest.
 */
export function onboardingRow(o, live = '', slot = null, caret = null) {
  const writing = slot && caret != null, name = slot === 'name' && (live || writing) ? live : o.name, own = slot === 'own' && (live || writing) ? live : o.own ?? '';
  if (!name && !o.nameSign && !(writing && o.name)) return []; // the first name: only the chip in the window holds the caret · a name emptied while it is written on: its empty chip heads the nest
  // 02.12. (user: „der Name soll nicht die Farbe ändern … als Schachtelung dauerhaft davor stehen bleiben, auch bei den
  // Passwortgesten – jetzt ist er mal da und mal weg“ · „das freie Feld taucht random auf“): the name always heads the
  // nest in one colour; the nest stays until the end – what is still to take, then one's own word, or its empty chip
  // (FREE, dashed, breathing) from the start, not only while the keyboard is open; all taken = all three, in the name's colour
  const preset = (o.words ?? []).slice(0, PASSWORD_PARTS.length - 1), g = o.nameSign ? o.gestures ?? 0 : 0, all = g >= PASSWORD_PARTS.length;
  const rest = all ? [...preset, own].filter(Boolean) : [...preset.slice(g), own || FREE];
  const row = seriesRow(fromField(`${name || (writing ? FREE : 'Name')} (${rest.join(' ')})`));
  const TONE = ['now', 'next', 'later'], first = o.nameSign ? 0 : 1; // before the name sign the name sign itself is the take now
  const at = (w, inSlot) => (writing && inSlot ? { caret: Math.max(0, Math.min(String(w.text).length, caret)) } : {}); // the caret, in the word being typed
  const word = (w, tone, inSlot) => (w.text === FREE ? { text: '', tone, wait: true, ...at({ text: '' }, inSlot) } : { ...w, tone, ...at(w, inSlot) });
  const walk = (node) => {
    if (node.bubble) return { ...node, keep: true, head: node.head.map((w) => word(w, 'sticky', slot === 'name' && o.nameSign)), children: node.children.map(walk) }; // keep: the nest stays drawn even when only the take now is in it
    const i = (node.i ?? 0) + first, tone = all ? 'sticky' : TONE[Math.min(i, 2)];
    const free = node.words.some((w) => w.text === FREE), mine = slot === 'own' && !all && node.words.some((w) => w.text === FREE || w.text === own);
    return { ...node, i, tone, ...(free || all ? { keep: true } : {}), words: node.words.map((w) => word(w, tone, mine)) }; // i: which take it is, counted from the take now (0)
  };
  const nest = row.map(walk);
  if (o.nameSign || !nest[0]?.bubble) return nest;
  // 19.12. (user: „Name als einzelne schachtelung zu Beginn und dann die Schachtelung mit passwortgesten“): the name sign is a
  // take of its own (loom G4e) – first the name alone in its nest, the take now, holding the caret while it is written;
  // then the nest of the password gestures with the name in front. Once the name sign is taken, its nest goes like every take kept
  const n0 = nest[0], typed = nest[0].head[0] ?? { text: FREE };
  const alone = { take: true, i: 0, tone: 'now', keep: true, nest: n0.list, words: [word(typed, 'now', slot === 'name')] }; // drawn as a nest of its own (bubble inner), the take now
  return [alone, ...nest];
}
const FREE = '＿'; // stands for one's own word while it is not typed (only inside onboardingRow)

/**
 * The green point typed into while onboarding: the name (while there is no name sign) or one's own password word – also
 * after it was written, until its take is kept (18.12., user: „Möchte auch nachdem ich etwas geschrieben habe erneut in das
 * Feld tippen können“): tapped again, the word is in the field and written on where the finger came down.
 */
export function typingSlot(o) {
  if (!o?.on) return null;
  if (!o.nameSign) return 'name';
  return o.gestures === PASSWORD_PARTS.length - 1 ? 'own' : null;
}

/**
 * What the row and the window show while onboarding (21.11., user): what is typed goes straight into its green chip –
 * in the row and in the window – and one's own words stay green. typing: the text being typed now.
 * → { slot, series (the series with it, or null while nothing is typed), green: [words shown green], owned: [taken over] }
 */
export function onboardingView(o, typing = '') {
  const slot = typingSlot(o), live = slot ? typing.trim() : '';
  const series = live ? onboardingSeries({ ...o, ...(slot === 'name' ? { name: live } : { own: live }) }) : null;
  const name = o.name; // green the whole time, also after the name sign (02.12., user: „der Name soll nicht die Farbe ändern“)
  // owned (30.11., user): one's own name and own password word, once taken over – their edge is drawn through, not dashed
  return { slot, series, green: ['Name', ...(o.words ?? []), o.own, name, live].filter(Boolean), owned: [o.own, name].filter((w) => w && w !== live) };
}

/** Which chips are offers (preset, not to be changed) in the onboarding row: the drawn password words and "Name". */
export const isPreset = (text, words = []) => text === 'Name' || words.includes(text);
