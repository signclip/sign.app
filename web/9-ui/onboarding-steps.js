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
//            With the last gesture it is over: the row is mine at once, also where no moon is (22.12., user: „Local“). The
//            hello goes by itself to the sharing point the app came with. While that one waits for something:
//              share       a pale point swipes ↑ on the button: the sharing menu opens, the hello bubble pulses
//              hello       tap the hello bubble (it carries name sign and password gestures to the tide)
//            The row (30.11., user: „(Name (Passwortgebärde 1 2 frei))“, pastel yellow; colours by now · next · some
//            time, „wie später auch“): onboardingRow shows the name with the password gestures nested behind it.
//            18.12. (user: „Zu Context soll zwei Schachtelungen Name und Name (b c d) · Der erste Take hat Name · Dann
//            Name b … Bei Name d ist d frei“): the onboarding is a series as any other – (Name) (Name)((b) (c) (d)) –,
//            read by the same functions (chips.js seriesRow): the row shows its two nestings, the window the take now
//            (onboardingNow: the name once), d is a field of the nest that a tap writes at any step (typingSlot). The
//            series is taken whole: a take of it stays in the row when pushed down, Backspace takes letters only
//            (gestures-take.js). It begins by itself at the first start, and again when a tide's hello is tapped while
//            a take for it is missing, or its moon asked for new ones (22.12.; app.js startRegistration).
// Depends:   8-join/flow.js (PASSWORD_PARTS), chips.js (seriesRow)
// Test:      tests/ui.test.mjs
// Limits:    3 password gestures (flow.js); two of them are preset words drawn for this hello (offers); brackets typed
//            into the name or into d are left out (they are the loom's own signs).

import { PASSWORD_PARTS } from '../8-join/flow.js';
import { seriesRow } from './chips.js';

export const STEPS = ['drop-name', 'type-name', 'name-sign', 'next', 'gesture', 'own', 'share', 'hello'];

/**
 * What pulses now. s: { dropped (the preset name chip pulled away), name (typed), nameSign (taken), gestures (password
 * takes kept, 0–3), takeNow (a take waits to be kept with ←), ownTyped, shareOpen }
 * Only what is taken says it (22.12.): being in at one sharing point no longer ends what a second one still needs.
 * → { step, role, gesture: 'tap' | 'drag-down' | 'swipe-left' | 'swipe-up' | null, similar: boolean }
 */
export function hintOf(s = {}) {
  const g = s.gestures ?? 0;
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
 * The series while onboarding, as it is taken (18.12., user: „Zu Context soll zwei Schachtelungen Name und Name (b c d) ·
 * Der erste Take hat Name · Dann Name b“; loom G4e): the name is a take of its own, then the password gestures in a nest
 * with the name in front – (Lena) (Lena)((Haus) (Baum) (Mond)) = Lena · Lena Haus · Lena Baum · Lena Mond. words = the two
 * drawn words; one's own (d) stands in the nest once it is written – its field is free until then (onboardingRow shows
 * it), and at its turn the take is the name alone. → series text for chips.js
 */
export function onboardingSeries({ name = '', dropped = false, nameSign = false, gestures = 0, words = [], own = '' }) {
  const N = clean(name), mine = clean(own), last = PASSWORD_PARTS.length - 1, parts = [];
  if (!nameSign) parts.push(N ? `(${N})` : dropped ? '' : '(Name)');
  if (!N && !nameSign) return parts.filter(Boolean).join(' ');
  const left = gestures <= last ? [...words.slice(0, last).slice(nameSign ? gestures : 0), ...(mine ? [mine] : [])] : [];
  const nest = left.map((w) => `(${w})`).join(' ');
  if (left.length) parts.push(N ? `(${N})(${nest})` : nest);
  else if (N && nameSign && gestures === last) parts.push(`(${N})`); // one's own still free: the take now is the name
  return parts.filter(Boolean).join(' ');
}
const FREE = '＿'; // stands for one's own word while it is free (only in what is shown, never in a take)
/** A word as it stands inside the series: brackets are the loom's own signs, a space stays a space. */
const clean = (w) => String(w ?? '').replace(/[()]/g, ' ').replace(/\s+/g, ' ').trim();
/** A field's words, as chips: [{ text, tone }]. */
const chipsOf = (text, tone = 'now') => clean(text).split(' ').filter(Boolean).map((t) => ({ text: t, tone }));
/** The caret among a field's chips: `caret` letters into the field's text (its spaces counted) → the chip it stands in. */
function withCaret(chips, caret) {
  if (caret == null || !chips.length) return chips;
  let left = Math.max(0, caret);
  return chips.map((w, i) => {
    const len = w.text.length, here = left != null && (left <= len || i === chips.length - 1);
    const out = here ? { ...w, caret: Math.min(len, left) } : w;
    left = here || left == null ? null : left - len - 1; // the space behind the word
    return out;
  });
}
/** What the two fields hold now: what is typed stands in its field at once, the other as it was kept. */
function fieldsOf(o, live, slot, caret) {
  const writing = Boolean(slot) && caret != null;
  return { writing, name: clean(slot === 'name' && (live || writing) ? live : o.name), own: clean(slot === 'own' && (live || writing) ? live : o.own) };
}

/**
 * The row while onboarding (18.12., user: „zwei Schachtelungen Name und Name (b c d)“): the series as the row shows any
 * series – the name as a take of its own, and behind it the nest (a bubble, pastel yellow) with the name in front and the
 * password gestures in it: the two drawn words and one's own field d. The take now stands in the window, the row shows
 * what comes; while the keyboard is open the row shows all of it (paint.js rowHtml all). Colours as later: the take now
 * full, the next lighter, the ones after lighter still; the name in front of the nest in one colour the whole time (02.12.,
 * user: „der Name soll nicht die Farbe ändern … als Schachtelung dauerhaft davor stehen bleiben“).
 * d (user 18.12.: „Bei Name d ist d frei … direkt in d unter dem Strand geschrieben … Ich kann auch vorher schon d ändern,
 * wenn ich das leere Feld sehe und drauf tippe“): its field stays in the nest from the start to its take – empty (dashed,
 * breathing) or with its word –, also when it is the take now: it is written in the row, the window shows it beside.
 * o: the onboarding state · live: what is typed now ('' = nothing) · slot: the field written, 'name' | 'own' | null ·
 * caret: where the caret stands in what is typed (letters before it) while the keyboard is open, else null → row (chips.js);
 * a word a tap can write carries slot ('name' until the name sign is taken, 'own' until its take is kept)
 */
export function onboardingRow(o, live = '', slot = null, caret = null) {
  const { writing, name, own } = fieldsOf(o, live, slot, caret);
  if (!name && !o.nameSign && !(writing && o.name)) return []; // the first name: only the chip in the window holds the caret · a name emptied while it is written on: its empty chip stands in the row
  const last = PASSWORD_PARTS.length - 1, preset = (o.words ?? []).slice(0, last), g = o.nameSign ? o.gestures ?? 0 : 0, all = g > last;
  const N = name || (writing && slot === 'name' ? FREE : 'Name'), rest = all ? [...preset, own].filter(Boolean) : [...preset.slice(g), own || FREE];
  const row = seriesRow(`${o.nameSign ? '' : `(${N}) `}(${N})(${rest.map((w) => `(${w})`).join(' ')})`);
  const TONE = ['now', 'next', 'later'], nameOpen = !o.nameSign;
  const chip = (w, tone, field, at) => ({ ...(w.text === FREE ? { text: '', tone, wait: true } : { ...w, tone }), ...(field ? { slot: field } : {}), ...(at != null ? { caret: at } : {}) });
  const field = (words, tone, which, open) => { // a field's chips: the caret in it while it is written
    const mine = writing && slot === which, marks = mine ? withCaret(words.map((w) => (w.text === FREE ? { ...w, text: '' } : w)), caret) : words;
    return words.map((w, i) => chip(w, tone, open ? which : null, mine ? marks[i].caret : null));
  };
  const walk = (node, n, nodes, inNest) => {
    if (node.bubble) return { ...node, keep: true, head: node.head.map((w) => chip(w, 'sticky', nameOpen ? 'name' : null, null)), children: node.children.map((c, i, list) => walk(c, i, list, true)) }; // keep: the nest stays drawn, also when only the take now is in it
    const tone = all ? 'sticky' : TONE[Math.min(node.i ?? 0, 2)];
    if (!inNest) return { ...node, tone, words: field(node.words, tone, 'name', nameOpen) }; // the name, a take of its own: the take now until its sign is taken
    if (all || n < nodes.length - 1) return { ...node, tone, ...(all ? { keep: true } : {}), words: node.words.map((w) => chip(w, tone, null, null)) }; // a drawn word · all taken: the name with all three
    return { ...node, tone, keep: true, words: field(node.words, tone, 'own', true) }; // one's own field, the last in the nest: it stays in the row until its take is kept
  };
  return row.map((node, i, list) => walk(node, i, list, false));
}

/**
 * The window while onboarding: the words of the take now (18.12., user: „Der erste Take hat Name · Dann Name b“) – the
 * name; then the name with the gesture's word; at one's own the name and the field d, empty or with what is written
 * („parallel darüber ergänzt“). The name stands there once: the nest's own factor, as loom G4e reads it. sticky: what
 * holds for all takes, in front. → [{ text, tone, wait?, caret?, slot? }] for paint.js nowHtml
 */
export function onboardingNow(o, live = '', slot = null, caret = null, sticky = '') {
  const { writing, name, own } = fieldsOf(o, live, slot, caret);
  const lead = chipsOf(sticky), last = PASSWORD_PARTS.length - 1, g = o.nameSign ? o.gestures ?? 0 : 0;
  const mark = (chips, which, open) => (writing && slot === which ? withCaret(chips, caret) : chips).map((w) => (open ? { ...w, slot: which } : w));
  const empty = (which) => ({ text: '', tone: 'now', wait: true, slot: which, ...(writing && slot === which ? { caret: 0 } : {}) });
  if (!o.nameSign) { // the take now is the name
    if (name) return [...lead, ...mark(chipsOf(name), 'name', true)];
    if (writing && slot === 'name') return [...lead, empty('name')]; // tapped: the green chip holds the caret until the first letter
    return o.dropped ? lead : [...lead, { text: 'Name', tone: 'now' }]; // the offer to pull away
  }
  if (g > last) return lead; // all taken
  if (g < last) return [...lead, ...chipsOf(name), ...chipsOf((o.words ?? [])[g])];
  return [...lead, ...chipsOf(name), ...(own ? mark(chipsOf(own), 'own', true) : [empty('own')])]; // Name d: d free, or what is written in it
}

/**
 * The field a touch writes while onboarding (18.12., user: „Ich kann auch vorher schon d ändern, wenn ich das leere Feld
 * sehe und drauf tippe“ · „erneut in das Feld tippen“): at = the field under the finger ('name' | 'own' | null = somewhere
 * else on the row, a key of a keyboard of its own). The name is written until its sign is taken; one's own word d from
 * the moment its field stands in the row until its take is kept. Somewhere else: first the name, after its sign d.
 */
export function typingSlot(o, at = null) {
  if (!o?.on) return null;
  const nameOpen = !o.nameSign, ownOpen = Boolean(o.name || o.nameSign) && (o.gestures ?? 0) < PASSWORD_PARTS.length;
  if (at === 'own' && ownOpen) return 'own';
  if (nameOpen) return 'name';
  return ownOpen ? 'own' : null;
}

/**
 * What the row and the window show while onboarding (21.11., user): what is typed goes straight into its green chip –
 * in the row and in the window – and one's own words stay green. typing: the text being typed now · slot: the field it
 * is typed into (gestures-take.js keeps it while the keyboard is open; without one: where a tap somewhere would write).
 * → { slot, series (the series with it, or null while nothing is typed), green: [words shown green], owned: [taken over] }
 */
export function onboardingView(o, typing = '', slot = typingSlot(o)) {
  const live = slot ? clean(typing) : '', words = (t) => clean(t).split(' ').filter(Boolean);
  const series = live ? onboardingSeries({ ...o, ...(slot === 'name' ? { name: live } : { own: live }) }) : null;
  // green the whole time, also after the name sign (02.12., user: „der Name soll nicht die Farbe ändern“)
  // owned (30.11., user): one's own name and own password word, once taken over – their edge is drawn through, not dashed
  const typed = words(live);
  return { slot, series, green: ['Name', ...(o.words ?? []), ...words(o.own), ...words(o.name), ...typed], owned: [...words(o.own), ...words(o.name)].filter((w) => !typed.includes(w)) };
}

/** Which chips are offers (preset, not to be changed) in the onboarding row: the drawn password words and "Name". */
export const isPreset = (text, words = []) => text === 'Name' || words.includes(text);
