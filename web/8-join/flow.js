// flow.js — the onboarding and the moon's tide as plain steps (15.11., approved): no screen, no wavelets, no network.
//
// Purpose:   one wavelet that says what comes next, so the surface only draws it and a test can play the whole way:
//              person    name → name sign → password gesture 1 → 2 → own (each one take) → hello to the tide
//                        (project.json) → join (her answer) → within (her own Sign/ replaces the tide card)
//              moon     the four piles hello · join · within · quiet, always there (0 = faint); in the Doppel
//                        ↑ = on, ↓ = back; a new device stands as a Doppel beside the original (known.js)
//              hello    what goes with it, the same to every moon (22.12., user: „Das mit Passwortgesten vielen Sharingpoints
//                        und moons vereinheitlichen · Local mein sharingpoint iwo oder moon gibt mir was sende ich in hello“):
//                        HELLO_TAKES – whoever decides sees what she knows me by. Local: nobody decides, nothing goes out
//              asked    a moon asks for new takes with two words it drew (25.12., tide.js askAgain): my hello to it is ready
//                        when my two gestures carry exactly these (bringsWords); every moon that asks gets its own
//              accounts  every person on this device is an account: a small circle upper left, the current one
//                        ringed. A person whose list holds the Moon, Atlas or Groups login (project.json) is that
//                        role: she says no hello at the tide, her login is no storage card (decided 15.11.)
// Depends:   1-model/wavelet-name (readName); the tide's moves are done by tide.js, share-group.js, this wavelet only names them
// Test:      tests/flow.test.mjs
// Limits:    3 password gestures · 4 piles + index (Atlas) · 3 roles; a person has at most one role (the first found).

import { readName } from '../1-model/wavelet-name.js';

/** The pieces of a hello's password gestures: two drawn words, then one's own (SCHEMA B6). */
export const PASSWORD_PARTS = ['password gesture 1', 'password gesture 2', 'password gesture own'];

/**
 * The takes a hello carries beside this device (its name and its three public knots), by who decides about it:
 *   moon    of any sharing point, the first as the fifth: my name sign (who I am) and my three password gestures (what I know).
 *           All of them hold the same recordings, so one that is handed on as it is is known by it (known.js handedOn); into an
 *           account that exists a device comes with takes for the two words that moon asked for (tide.js wayIn)
 *   group   a group or a person: my name sign; no account of mine is kept there
 *   me      my own sharing point, asked by a new device of mine: none. I hold both devices, a code of 4 says it (share-amber.js)
 */
export const HELLO_TAKES = { moon: ['name sign', ...PASSWORD_PARTS], group: ['name sign'], me: [] };
/**
 * Those of them that are taken, for join.js sayHello. kept: { nameSign: path, passwords: [path], words: [the two drawn, one's own] } · name:
 * the person's → [{ part, visual, words }]. A gesture's word is the one kept, else what its take says behind the name – (Lena Mond) → Mond –,
 * so a hello said days later names it too.
 */
export function helloTakesOf({ nameSign = null, passwords = [], words = [] } = {}, { to = 'moon', name = '' } = {}) {
  const visual = (part) => (part === 'name sign' ? nameSign : passwords[PASSWORD_PARTS.indexOf(part)]) ?? null, me = String(name ?? '').split(' ').filter(Boolean);
  const said = (path) => { const w = readName(path.slice(path.lastIndexOf('/') + 1))?.words ?? []; return (me.length && me.every((x, i) => w[i] === x) ? w.slice(me.length) : w).join(' '); };
  const wordOf = (part) => (part === 'name sign' ? 'hello' : words[PASSWORD_PARTS.indexOf(part)] || said(visual(part)));
  return HELLO_TAKES[to].filter(visual).map((part) => ({ part, visual: visual(part), words: [wordOf(part)].filter(Boolean) }));
}

/**
 * Do these takes carry the two words a moon asked for, the first gesture the first word, the second the second (25.12.)?
 * takes: helloTakesOf(…) · words: what its again-note names (tide.js askedOf) → true | false
 */
export function bringsWords(takes = [], words = []) {
  const same = (a, b) => Boolean(a) && String(a).normalize('NFC') === String(b ?? '').normalize('NFC');
  return words.length === PASSWORD_PARTS.length - 1 && words.every((w, i) => same(takes.find((x) => x.part === PASSWORD_PARTS[i])?.words?.[0], w));
}

/** The person's way, in order. 'wait' = the hello is out, the moon has not answered yet. */
export const PERSON_STEPS = ['name', 'name sign', ...PASSWORD_PARTS, 'hello', 'wait', 'join', 'within', 'done'];

/**
 * What comes next for a person. joinState: the tide's state (share-group followJoins): null/'tide' · 'hello' · 'ready' ·
 * 'join' · 'join-own' · 'within'. role: 'moon' · 'atlas' · 'groups' · null. → one of PERSON_STEPS, or 'role'.
 */
export function personStep({ name = '', nameSign = false, gestures = 0, joinState = null, role = null } = {}) {
  if (role) return 'role'; // Moon, Atlas, Groups: their login is their account, no tide
  if (!name.trim()) return 'name';
  if (!nameSign) return 'name sign';
  if (gestures < PASSWORD_PARTS.length) return PASSWORD_PARTS[gestures];
  if (!joinState || joinState === 'tide') return 'hello';
  if (joinState === 'hello') return 'wait';
  if (joinState === 'ready') return 'join';
  if (joinState === 'join' || joinState === 'join-own') return 'within';
  return 'done';
}

/** The moon's piles and what a swipe in the Doppel does there (null = nothing). ↓↓ = delete (backup/model first). */
export const PILES = ['hello', 'join', 'within', 'quiet'];
export const MOON_MOVES = {
  hello: { up: 'welcome', down: 'aside', downTwice: null }, // 22.12.: aside stays in hello/, quiet holds earlier withins only
  aside: { up: 'hello', down: null, downTwice: null }, // a hello set aside: ↑ = among those waiting again
  join: { up: 'within', down: 'hello', downTwice: null },
  within: { up: null, down: 'quiet', downTwice: null },
  quiet: { up: 'within', down: null, downTwice: 'delete' },
};
export const moveOf = (pile, swipe) => MOON_MOVES[pile]?.[swipe] ?? null;

/**
 * The row of piles: always all four, with their counts (only those that match the context words), plus index for
 * Atlas. counts: { hello, join, within, quiet } → [{ pile, count, faint }]
 */
export function pilesOf(counts = {}, { atlas = false } = {}) {
  const row = PILES.map((pile) => ({ pile, count: counts[pile] ?? 0, faint: !(counts[pile] > 0) }));
  return atlas ? [...row, { pile: 'index', count: null, faint: false }] : row;
}

/** Which role a Nextcloud login plays (project.json names them; moon also when Nextcloud says so: provision.isMoon). */
export function roleOf(user, project = {}, { moon = false } = {}) {
  const u = String(user ?? '').toLowerCase(), is = (x) => Boolean(x) && u === String(x).toLowerCase();
  if (moon || is(project.moon)) return 'moon';
  if (is(project.atlas)) return 'atlas';
  if (is(project.groups)) return 'groups';
  return null;
}

/**
 * The accounts upper left: every person on this device, the current one ringed, each with her role.
 * persons: [{ id, label }] · current: id · roles: Map(id → role) → [{ id, label, current, role }]
 */
export function accountsOf(persons = [], current = null, roles = new Map()) {
  return persons.map((p) => ({ id: p.id, label: p.label || '?', current: p.id === current, role: roles.get(p.id) ?? null }));
}
