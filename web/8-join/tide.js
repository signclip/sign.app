// tide.js — the moon's tide as four piles (15.11.): hello · join · within · quiet, and the step a swipe makes.
//            hello ↑ = welcome (share-group) · ↓ = aside: it stays in hello/, marked in its name, ↑ brings it back (22.12.,
//            user: „andere Hellos gesondert beiseite“ · „Button nach unten klingt gut“; quiet holds earlier withins only)
//            · join ↑ = within at once (no waiting for the device's ((join)); the answer stays in join/ until the device
//            took it, then groupUpkeep moves it after, 15.11.) · join ↓ = back: her hello lies aside, an again-note
//            (join u_ again) asks the device to say hello anew · within ↓ = quiet · quiet ↑ = within again.
//            Nothing is deleted, every move changes the state word.
//
// Depends:   1-model (wavelet-name, ids), state.js, join.js, known.js
// Test:      tests/join.test.mjs
// Limits:    one list of the tide per look; an account folder by ID or by the moon's choice in the Doppel (16.11.).

import { buildName, readName, timeLabel } from '../1-model/wavelet-name.js';
import { newPerson } from '../1-model/ids.js';
import { withState, nameOf, accountFolder, isAside, markAside, renamed } from './state.js';
import { answerFor, answered, readHello, withHello, hellosOf, triesOf, takesOnlyOf, inside } from './join.js';
import { knownFolder } from './known.js';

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

/**
 * join ↓: her answer is taken back, her hello lies in hello/ again, aside (22.12.; before, it went to quiet/ though she was never
 * within), and the again-note in join/ tells the device to say hello anew (new takes): that one waits. The answer stays as a
 * record in quiet/ itself, in no account folder. → the note's path
 */
export async function backToHello(store, helloPath, { now = Date.now() } = {}) {
  for (const p of await notesOf(store, [helloPath])) await store.move(p, `quiet/${nameOf(p)}`); // first: from here on nobody comes in with it
  await setAside(store, helloPath);
  const note = buildName({ words: ['join', readName(nameOf(helloPath)).u, 'again'], time: timeLabel(now), u: `u_${newPerson().slice(2)}`, kind: 'chain', ext: 'sign' }); // a u_ of its own: the spares know every wavelet by it (mirror.js)
  await store.write(`join/${note}`, enc.encode(`:chain't(${timeLabel(now)})\n((again))\n`));
  return `join/${note}`;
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
