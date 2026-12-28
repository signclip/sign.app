// tide.js — the moon's tide as four piles (15.11.): hello · join · within · quiet, and the step a swipe makes.
//            hello ↑ = welcome (share-group) · ↓ = aside: it stays in hello/, marked in its name, ↑ brings it back (22.12.,
//            user: „andere Hellos gesondert beiseite“ · „Button nach unten klingt gut“; quiet holds earlier withins only)
//            · join ↑ = within at once (no waiting for the device's ((join)); the answer stays in join/ until the device
//            took it, then groupUpkeep moves it after, 15.11.) · join ↓ = back: her hello lies aside, an again-note
//            (join u_ again) asks the device to say hello anew · within ↓ = quiet · quiet ↑ = within again.
//            Nothing is deleted, every move changes the state word.
//            The moon asks (25.12., user: „Entwickler so wie es sein soll“): an again-note names the hello it is about and two
//            words this moon drew, waveletmarked by a signer of the tide – `((again) (u_…) (Berg) (Weg))`. Her device takes
//            name sign and gestures anew with exactly these words; takes made before the question cannot show them. Into an
//            account that exists a device comes only so (wayIn): ↑ on a hello beside one asks first, ↑ on the hello that
//            brings the words lets it in. A recording can be copied, a question that comes after it cannot be answered by it.
//
// Depends:   1-model (wavelet, wavelet-name, ids, crypto, words), state.js, join.js, known.js
// Test:      tests/join.test.mjs, tests/aside.test.mjs, tests/again.test.mjs
// Limits:    one list of the tide per look; an account folder by ID or by the moon's choice in the Doppel (16.11.) ·
//            a question = 2 words out of 296 (1-model/words.js WORDS), none of them a word the tide holds of her already:
//            87,320 pairs in their order at most · the eye still decides whether she shows them, and whether it is she.

import { buildName, readName, timeLabel, ownName } from '../1-model/wavelet-name.js';
import { readWavelet, headLine, waveletText } from '../1-model/wavelet.js';
import { newId, writeId, uOf } from '../1-model/ids.js';
import { signed, checkWitness } from '../1-model/crypto.js';
import { drawWords, WORDS } from '../1-model/words.js';
import { withState, nameOf, accountFolder, isAside, markAside, renamed, STATES } from './state.js';
import { answerFor, answered, readHello, withHello, hellosOf, triesOf, takesOnlyOf, inside } from './join.js';
import { knownFolder, accountOf } from './known.js';

const dec = new TextDecoder(), enc = new TextEncoder();
/**
 * One folder opened, the other three are searched for the same person (18.12., user: „aus sharingpoint within quiet join
 * gesucht (oder wenn anderes geöffnet entsprechend anders)“), in this order: is she in already, was she still, does an
 * answer wait, did she say hello anew.
 */
export const OTHERS = Object.freeze({ hello: ['within', 'quiet', 'join'], join: ['within', 'hello', 'quiet'], within: ['hello', 'join', 'quiet'], quiet: ['within', 'hello', 'join'] });
const folderName = (folder) => /^@\(([^)]*)\)/.exec(folder)?.[1] ?? folder;

/** → { hello: [{ helloPath, name, aside? }], join: [{ helloPath, name, answer }], within: [{ folder, name }], quiet: [...] } */
export async function tideView(store) {
  const paths = (await store.list()).map((f) => f.path);
  const hellos = paths.filter((p) => p.startsWith('hello/') && p.endsWith('.chain.sign') && /^\(hello /.test(nameOf(p)));
  const item = (p) => ({ helloPath: p, name: readName(nameOf(p))?.person ?? '?', ...(isAside(p) ? { aside: true } : {}) });
  const idOf = (folder) => (/!\(([^()]*)\)$/.exec(folder)?.[1] ?? folder).toLowerCase();
  const folders = (base) => [...new Set(paths.filter((p) => p.startsWith(`${base}/`) && p.split('/').length > 2).map((p) => p.split('/')[1]))]
    .map((folder) => ({ folder, name: folderName(folder) }));
  const within = folders('within'), here = new Set(within.map((x) => idOf(x.folder)));
  return {
    hello: hellos.filter((p) => !answered(paths, p)).map(item),
    join: hellos.filter((p) => answered(paths, p)).map((p) => ({ ...item(p), answer: answerFor(paths, p) })),
    within, quiet: folders('quiet').filter((x) => !here.has(idOf(x.folder))), // earlier withins (22.12.): who has a device or a declined name in quiet/ and is still within is not one
  };
}

/** What a pile's item is known by, wherever it lies: a hello by its u_, an account by its folder, a rename by its path. */
export const tideKey = (x) => (x.helloPath ? readName(nameOf(x.helloPath))?.u ?? x.helloPath : x.folder ?? x.path);
/**
 * Several tides seen as one (28./29.11.: the spares hold the same steps, mirror.js): each person once, from the first tide
 * that knows her. A hello and an answer are known by the hello's u_ (its path changes when it is set aside, the spare follows
 * later), an account by its folder (22.12.: both kinds of hello had no name here and counted as one – with a hello waiting,
 * join stood empty though her answer lay there).
 * views: [{ store, view (tideView) }] → { hello, join, within, quiet }, each item with its store
 */
export function oneView(views) {
  const out = { hello: [], join: [], within: [], quiet: [] }, seen = new Set();
  for (const { store, view } of views) for (const k of Object.keys(out)) for (const x of view[k]) {
    const key = tideKey(x);
    if (seen.has(key)) continue;
    seen.add(key); out[k].push({ ...x, store });
  }
  return out;
}

const moveAll = async (store, paths, base, folder, state) => { for (const p of paths) await store.move(p, `${base}/${folder}/${withState(nameOf(p), state)}`); return paths.length; };

/**
 * join ↑: hello and its takes into the account folder (a known one for a new device), and her earlier tries from the same
 * device with them. The answer stays in join/: the device reads it there through the tide; once its ((join)) is in
 * hello/, groupUpkeep moves both after (15.11.). The takes go first, the hello last: broken off, she still stands in join.
 */
export async function toWithin(store, helloPath, { into, onStep = null } = {}) { // into: the account the moon confirmed in the Doppel (16.11.), null = her own new one
  const ask = readHello(dec.decode(await store.read(helloPath))), { person } = ask, tries = await triesOf(store, helloPath, ask);
  const folder = into !== undefined ? into : await knownFolder(store, person.label, person.id);
  const goes = [...await takesOnlyOf(store, [...tries, helloPath]), ...(tries.length ? (await notesOf(store, tries)).filter(isAgain) : []), ...tries, helloPath]; // an again-note has done its work: she said hello anew
  let k = 0;
  for (const p of goes) { await store.move(p, `within/${folder ?? accountFolder(person)}/${inside(p, tries.includes(p))}`); onStep?.(k += 1, goes.length); } // onStep(moved, of): the moon sees her go (17.12.)
  return goes.length;
}

/** What lies in join/ for these hellos: answers, again-notes. → [path] */
async function notesOf(store, hellos) {
  const us = hellos.map((p) => readName(nameOf(p)).u);
  return (await store.list('join/')).map((f) => f.path).filter((p) => us.some((u) => readName(nameOf(p))?.words.includes(u)));
}
/**
 * hello ↓ (22.12.): the hello stays in hello/ and stands aside – one move, its takes and its device notice nothing. ↑ on it =
 * among those waiting again; an again-note for it goes, so her device waits on instead of asking anew. → its path now
 */
export async function setAside(store, helloPath, on = true) {
  if (!on) for (const p of (await notesOf(store, [helloPath])).filter(isAgain)) await store.remove(p);
  const to = `hello/${markAside(nameOf(helloPath), on)}`;
  if (to !== helloPath) await store.move(helloPath, to);
  return to;
}

/** How many words the moon asks for, and what one is: letters as they stand in a context, no space, no bracket, ≤ 40. */
export const ASKED = 2;
const WORD = /^[^\s()]{1,40}$/u, AGAIN = /^\(\(again\) \((u_[0-9A-Z]+)\) \(([^()\s]+)\) \(([^()\s]+)\)\)/;
const nfc = (w) => String(w ?? '').normalize('NFC');
/** The words the tide holds of her: in the names of what lies in hello/ under her name and in her account folders (by her n_). What the moon asks for is none of them. */
async function wordsHeld(store, helloPath) {
  const { person } = readHello(dec.decode(await store.read(helloPath))), mark = `!(${String(person.id).toLowerCase()})`;
  const hers = (await store.list()).map((f) => f.path).filter((p) => (p.startsWith('hello/') ? readName(ownName(nameOf(p)).name)?.person === person.label : /^(within|quiet)\//.test(p) && (p.split('/')[1] ?? '').toLowerCase().endsWith(mark)));
  return new Set(hers.flatMap((p) => readName(ownName(nameOf(p)).name)?.words ?? []).map(nfc));
}
/**
 * The moon asks for new takes (25.12.): her hello lies in hello/, aside; what answered it before goes to quiet/ as a record, in
 * no account folder (22.12.: before, it went to an account folder though she was never within); the again-note in join/ tells
 * her device to say hello anew, with name sign and gestures taken for the two words it names. The note is waveletmarked by the
 * signer and names the hello inside, as a quiet note does: laid under another's name, or written by whoever only reaches the
 * storage, it says nothing to a device.
 * signer: { device, person, markKnot } of this tide · words: the two asked for – none given: drawn here, none of them a word
 * the tide holds of her. → { note (its path), hello (the hello's path now), words }
 */
export async function askAgain(store, helloPath, { signer = null, words = null, now = Date.now() } = {}) {
  if (!signer?.markKnot || !signer.device || !signer.person?.id) throw new Error('again: only a signer of the tide asks');
  const held = words ? null : await wordsHeld(store, helloPath), asks = (words ?? drawWords(ASKED, WORDS.filter((w) => !held.has(nfc(w))))).map(nfc);
  if (asks.length !== ASKED || asks[0] === asks[1] || !asks.every((w) => WORD.test(w))) throw new Error(`again: ${ASKED} words, each one word`);
  for (const p of await notesOf(store, [helloPath])) await store.move(p, `quiet/${nameOf(p)}`); // first: from here on nobody comes in with it
  const hello = await setAside(store, helloPath), u = readName(nameOf(helloPath)).u, at = timeLabel(now), id = newId({ q: signer.device, n: signer.person.id, now });
  const text = await signed(signer.markKnot, waveletText(headLine('chain', { '!': writeId(id), '@': signer.person.label, "'t": at }), [], [`((again) (${u}) ${asks.map((w) => `(${w})`).join(' ')})'t(${at})`]));
  const note = `join/${buildName({ words: ['join', u, 'again'], time: at, u: uOf(id), kind: 'chain', ext: 'sign' })}`; // a u_ of its own: the spares know every wavelet by it (mirror.js)
  await store.write(note, enc.encode(text));
  return { note, hello, words: asks };
}
/** join ↓: her answer is taken back, her hello lies aside, her device is asked for new takes (askAgain). → the note's path */
export const backToHello = async (store, helloPath, how = {}) => (await askAgain(store, helloPath, how)).note;

/**
 * What an again-note asks – read by the device it is meant for and by the moon who looks at the hello that answers it. It
 * counts when a signer of this tide waveletmarked it (signers: { q_: z_ }) and it says inside whose hello it is about and two
 * words. → { u, words: [2], by (q_), at (its time) } · null = it says nothing here. A note that cannot be fetched throws.
 */
export async function readAgain(store, path, signers) {
  const text = dec.decode(await store.read(path));
  try {
    const f = readWavelet(text), by = f.head.id?.q, m = AGAIN.exec(f.rows[0]?.text ?? '');
    if (!m || !by || !signers?.[by] || !(await checkWitness(signers[by], text))) return null;
    const words = [m[2], m[3]].map(nfc);
    return words[0] !== words[1] && words.every((w) => WORD.test(w)) ? { u: m[1], words, by, at: f.head["'t"] ?? '' } : null;
  } catch { return null; }
}
/** Device: is my moon asking me for new takes? notePath: what answerFor found for my hello. → { words } · null = this note is none of a signer's, or about another hello: I wait on. */
export async function askedOf(store, notePath, helloPath, signers) {
  if (!isAgain(notePath)) return null;
  const a = await readAgain(store, notePath, signers);
  return a && a.u === readName(nameOf(helloPath))?.u ? { words: a.words } : null;
}

const hellosName = (p) => p.endsWith('.chain.sign') && /^\((hello|within|quiet) /.test(nameOf(p));
/** What a take of a hello says and which piece it is, from its name: { part, word } – the state word in front left out. */
const pieceOf = (p) => { const n = readName(ownName(nameOf(p)).name), words = (n?.words ?? []).filter((w, i) => !(i === 0 && STATES.includes(w))); return n && /^(mp4|png|webm)$/.test(n.ext ?? '') ? { part: n.part ?? '', word: nfc(words.join(' ')) } : null; };
/**
 * Moon: how this hello stands to what was asked (25.12.).
 *   asked    a signer asked this very hello for new takes: it lies aside and waits for the one that answers → the two words
 *   answers  it brings what was asked: the newest question to this device – the same q_, the same mark knot, the same n_, its
 *            earlier hello waveletmarked by that knot – names the words its two gestures carry, in their order → the two words
 * Both null = nobody asked. The eye still decides whether the gestures show these words, and whether it is she.
 * Limits: one listing of the tide · every again-note read once (≈ 0.4 KB each), the asked hellos of this device once each.
 */
export async function againOf(store, helloPath, signers) {
  const text = dec.decode(await store.read(helloPath)), me = readHello(text), u = readName(nameOf(helloPath))?.u;
  const all = (await store.list()).map((f) => f.path), notes = [];
  for (const p of all.filter((x) => x.endsWith('.chain.sign') && isAgain(x))) { const a = await readAgain(store, p, signers).catch(() => null); if (a) notes.push(a); }
  const mine = notes.filter((a) => a.u === u).sort((a, b) => b.at.localeCompare(a.at))[0];
  if (mine) return { asked: mine.words, answers: null };
  if (!(await checkWitness(me.device.key, text).catch(() => false))) return { asked: null, answers: null };
  const before = [];
  for (const a of notes) {
    const path = all.find((x) => x !== helloPath && hellosName(x) && readName(ownName(nameOf(x)).name)?.u === a.u);
    if (!path) continue;
    try {
      const t = dec.decode(await store.read(path)), h = readHello(t);
      if (h.device.id === me.device.id && h.device.key === me.device.key && h.person.id === me.person.id && await checkWitness(h.device.key, t)) before.push(a);
    } catch { /* no hello, or gone meanwhile */ }
  }
  const newest = before.sort((a, b) => b.at.localeCompare(a.at))[0];
  if (!newest) return { asked: null, answers: null };
  const takes = (await withHello(store, helloPath)).map(pieceOf).filter(Boolean), said = (part) => [...new Set(takes.filter((x) => x.part === part).map((x) => x.word))]; // a copy the Nextcloud's drop made says the same word once
  const one = said('password gesture 1'), two = said('password gesture 2');
  const brings = one.length === 1 && two.length === 1 && one[0] === newest.words[0] && two[0] === newest.words[1];
  return { asked: null, answers: brings ? newest.words : null };
}
/** Moon: the words this hello brings as asked, or null (againOf). */
export const answersAgain = async (store, helloPath, signers) => (await againOf(store, helloPath, signers)).answers;

/** Is an account being made under her n_ already – another hello of hers answered and waiting in join? Then this one stands beside an account too. */
async function answeredBeside(store, helloPath, person) {
  const join = (await store.list('join/')).map((f) => f.path);
  return (await hellosOf(store, person.id)).some((x) => x.path !== helloPath && answered(join, x.path));
}
/**
 * How a hello comes in when the moon says ↑ (25.12., user: „Entwickler so wie es sein soll“):
 *   new   nobody is known under her n_ and nobody is being welcomed under it: an account of her own
 *   ask   it stands beside an account that exists and brings nothing that was asked: the moon asks first (askAgain)
 *   in    it brings the words this moon asked its device for: into that account
 * Beside an account = the one the moon confirmed above (into), else the one her n_ names – in within/, or at rest in quiet/ –,
 * else one being made for her n_ right now (another hello of hers stands in join). Every device comes into an account that exists by this way, also one that was
 * in before: the question costs her four takes and the moon one ↑, and there is one way to look at.
 * into: the moon's choice in the single view (undefined = none, null = a new account) · signers: { q_: z_ } of this tide
 * → { way, known (the folder ↑ means, as before: null = hers by her n_), folder (the account's; '' = being made; null = none), words }
 */
export async function wayIn(store, helloPath, { into = undefined, signers = {} } = {}) {
  const { person } = readHello(dec.decode(await store.read(helloPath)));
  const known = into !== undefined ? into : await knownFolder(store, person.label, person.id);
  // looked at under her n_ as well, in within/ and in quiet/: a new account with her n_ is her account, and one at rest is one too
  const folder = known ?? await accountOf(store, person.id) ?? ((await answeredBeside(store, helloPath, person)) ? '' : null);
  if (folder == null) return { way: 'new', known, folder: null, words: null };
  const words = await answersAgain(store, helloPath, signers);
  return { way: words ? 'in' : 'ask', known, folder, words };
}

/**
 * quiet ↑ for someone who never had an account (20.12., user: „Quiet zu Join entspricht quasi zu within“): her hello and its
 * takes back into hello/, as they came – the hello named hello again, a take without other words the name sign "(hello)",
 * every other take without the quiet word. Then the moon welcomes her as from hello (account + answer in join/).
 * → the hello's path in hello/, or null (no hello in that folder). Limits: one hello per folder (the newest).
 */
export async function fromQuiet(store, folder, base = 'quiet') {
  const paths = (await store.list(`${base}/`)).map((f) => f.path).filter((p) => p.startsWith(`${base}/${folder}/`) && p.split('/').length === 3);
  const hellos = [];
  for (const p of paths.filter((x) => x.endsWith('.chain.sign'))) { try { readHello(dec.decode(await store.read(p))); hellos.push(p); } catch { /* a take's chain, an answer */ } }
  const hello = hellos.sort((a, b) => isAside(a) - isAside(b) || (readName(nameOf(b))?.time ?? '').localeCompare(readName(nameOf(a))?.time ?? ''))[0];
  if (!hello) return null;
  const back = (p, isHello) => `hello/${renamed(nameOf(p), (n) => {
    const rest = n.words[0] === base ? n.words.slice(1) : n.words;
    return { ...n, words: isHello ? ['hello', ...rest] : rest.length ? rest : ['hello'], ...(isHello ? { part: undefined } : {}) };
  })}`;
  for (const p of await withHello(store, hello)) await store.move(p, back(p, false)); // the takes first, the hello last (as it came)
  const to = back(hello, true);
  await store.move(hello, to);
  return to;
}

/** Is this answer an again-note? (device: say hello anew) */
export const isAgain = (answerPath) => Boolean(readName(nameOf(answerPath ?? ''))?.words.includes('again'));

/**
 * quiet ↓ twice (15.11., GDPR): every wavelet of the account folder in quiet/ is deleted for good, and with it what lies
 * aside in hello/ from the same person (22.12.); a hello of hers that waits or stands in join stays, with the takes it points
 * to. → how many
 */
export async function deleteFolder(store, folder, base = 'quiet') {
  const id = /!\(([^()]*)\)$/.exec(folder)?.[1], hers = id ? await hellosOf(store, id) : [];
  const aside = hers.filter((x) => !x.live).map((x) => x.path), waits = hers.filter((x) => x.live).map((x) => x.path);
  const wavelets = [...(await store.list(`${base}/`)).map((f) => f.path).filter((p) => p.startsWith(`${base}/${folder}/`)), ...await takesOnlyOf(store, aside, waits), ...aside];
  for (const p of wavelets) await store.remove(p);
  return wavelets.length;
}

/** within ↓ quiet · quiet ↑ within: the whole account folder. */
export async function moveAccount(store, folder, from, to) {
  const wavelets = (await store.list(`${from}/`)).map((f) => f.path).filter((p) => p.startsWith(`${from}/${folder}/`));
  return moveAll(store, wavelets, to, folder, to);
}
