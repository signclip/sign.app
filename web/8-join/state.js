// state.js — where a person stands in hello → join → within → quiet, read from wavelet names only.
//
// Purpose:   the first word of a wavelet name is its state; the folder is the same word; (aside) at the end of a hello's
//            name = the moon set it aside, it stays in hello/ (22.12.). The growing
//            icon in the share menu (9-ui) draws from stateOf().
// Depends:   1-model/wavelet-name
// Test:      tests/join.test.mjs
// Limits:    hello/ matches by the name label (two persons with one label look alike there);
//            within/ and quiet/ match exactly by n_.

import { buildName, readName, ownName } from '../1-model/wavelet-name.js';

export const STATES = ['hello', 'join', 'within', 'quiet'];
export const nameOf = (path) => path.slice(path.lastIndexOf('/') + 1);

/**
 * A hello set aside (22.12., user: „andere Hellos gesondert beiseite“ · „Button nach unten klingt gut“): it stays in hello/ as it
 * came, only its name says so – …!(u_…)(aside).chain.sign, where a take carries its part. Its device finds its answer by the
 * u_, so for her nothing changes.
 */
export const ASIDE = 'aside';
export const isAside = (path) => readName(nameOf(path))?.part === ASIDE;
export const markAside = (name, on = true) => renamed(name, (p) => ({ ...p, part: on ? ASIDE : p.part === ASIDE ? undefined : p.part }));

/** A name changed by its parts: change(parts) → parts; what the Nextcloud put behind it (" (2)", ownName) stays. */
export function renamed(name, change) {
  const { name: own, copy } = ownName(name), to = buildName(change(readName(own)));
  return copy ? to.replace(/(\.[a-z0-9]+)$/, `${copy}$1`) : to;
}

/** Same name, other state: the first word becomes the state (added if there was none). */
export function withState(name, state) {
  if (!STATES.includes(state)) throw new Error(`unknown state: ${state}`);
  return renamed(name, (p) => ({ ...p, words: [state, ...(STATES.includes(p.words[0]) ? p.words.slice(1) : p.words)] }));
}

/**
 * Folder of an account inside within/ or quiet/. WHY the cleaning (26.11.): name and id come from a wavelet anyone may
 * have left in a drop (a hello, the note of an ambered drop); "/" or ".." in them must never lead out of the folder.
 */
const oneFolder = (s) => String(s ?? '').replace(/[\\/]/g, ' ').replace(/\.{2,}/g, '.').replace(/\s+/g, ' ').trim();
export const accountFolder = (person) => `@(${oneFolder(person.label)})!(${oneFolder(person.id)})`;

/**
 * Where is this person now? From paths only → 'none' | 'hello' | 'join' | 'within' | 'quiet', for the
 * growing icon. within/ and quiet/ match by n_; hello/ by the name; join/ by the u_ of her hello
 * (helloPath), because names in join/ stay hidden.
 */
export function stateOf(paths, person, { helloPath = null } = {}) {
  const u = helloPath ? readName(nameOf(helloPath))?.u : null;
  const inAccount = (folder) => paths.some((p) => p.startsWith(`${folder}/${accountFolder(person)}/`));
  const named = (folder) => paths.some((p) => {
    const n = p.startsWith(`${folder}/`) && readName(nameOf(p));
    return n && (n.person === person.label || n.words.join(' ').includes(person.label));
  });
  const answered = u && paths.some((p) => p.startsWith('join/') && readName(nameOf(p))?.words.includes(u));
  return inAccount('quiet') ? 'quiet' : inAccount('within') ? 'within' : answered ? 'join' : named('hello') ? 'hello' : 'none';
}
