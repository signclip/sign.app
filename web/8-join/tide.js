// tide.js — the moon's tide as four piles (15.11.): hello · join · within · quiet, and the step a swipe makes.
//            hello ↑ = welcome (share-group) · ↓ = quiet · join ↑ = within at once (no waiting for the device's ((join));
//            the answer stays in join/ until the device took it, then groupUpkeep moves it after, 15.11.)
//            · join ↓ = back: answer and hello to quiet/, an again-note (join u_ again) asks the device to say hello anew
//            · within ↓ = quiet · quiet ↑ = within again. Nothing is deleted, every move changes the state word.
//
// Depends:   1-model/wavelet-name, state.js, join.js, known.js
// Test:      tests/join.test.mjs
// Limits:    one list of the tide per look; an account folder by ID or by the moon's choice in the Doppel (16.11.).

import { buildName, readName, timeLabel } from '../1-model/wavelet-name.js';
import { withState, nameOf, accountFolder } from './state.js';
import { answerFor, readHello, withHello } from './join.js';
import { knownFolder } from './known.js';

const dec = new TextDecoder(), enc = new TextEncoder();
/**
 * One folder opened, the other three are searched for the same person (18.12., user: „aus sharingpoint within quiet join
 * gesucht (oder wenn anderes geöffnet entsprechend anders)“), in this order: is she in already, was she still, does an
 * answer wait, did she say hello anew.
 */
export const OTHERS = Object.freeze({ hello: ['within', 'quiet', 'join'], join: ['within', 'hello', 'quiet'], within: ['hello', 'join', 'quiet'], quiet: ['within', 'hello', 'join'] });
const folderName = (folder) => /^@\(([^)]*)\)/.exec(folder)?.[1] ?? folder;

/** → { hello: [{ helloPath, name }], join: [{ helloPath, name, answer }], within: [{ folder, name }], quiet: [...] } */
export async function tideView(store) {
  const paths = (await store.list()).map((f) => f.path);
  const hellos = paths.filter((p) => p.startsWith('hello/') && p.endsWith('.chain.sign') && /^\(hello /.test(nameOf(p)));
  const item = (p) => ({ helloPath: p, name: readName(nameOf(p))?.person ?? '?' });
  const folders = (base) => [...new Set(paths.filter((p) => p.startsWith(`${base}/`) && p.split('/').length > 2).map((p) => p.split('/')[1]))]
    .map((folder) => ({ folder, name: folderName(folder) }));
  return {
    hello: hellos.filter((p) => !answerFor(paths, p)).map(item),
    join: hellos.filter((p) => answerFor(paths, p)).map((p) => ({ ...item(p), answer: answerFor(paths, p) })),
    within: folders('within'), quiet: folders('quiet'),
  };
}

/**
 * Several tides seen as one (28./29.11.: the spares hold the same steps, mirror.js): each person once, from the first tide
 * that knows her. A hello and an answer are known by the hello's path, an account by its folder (22.12.: both kinds of hello
 * had no name here and counted as one – with a hello waiting, join stood empty though her answer lay there).
 * views: [{ store, view (tideView) }] → { hello, join, within, quiet }, each item with its store
 */
export function oneView(views) {
  const out = { hello: [], join: [], within: [], quiet: [] }, seen = new Set();
  for (const { store, view } of views) for (const k of Object.keys(out)) for (const x of view[k]) {
    const key = x.helloPath ?? x.folder;
    if (seen.has(key)) continue;
    seen.add(key); out[k].push({ ...x, store });
  }
  return out;
}

const moveAll = async (store, paths, base, folder, state, onStep = null) => { let k = 0; for (const p of paths) { await store.move(p, `${base}/${folder}/${withState(nameOf(p), state)}`); onStep?.(k += 1, paths.length); } return paths.length; }; // onStep(moved, of): the moon sees her go (17.12.)
const groupOf = async (store, helloPath) => {
  const { person } = readHello(dec.decode(await store.read(helloPath)));
  const answer = answerFor((await store.list('join/')).map((f) => f.path), helloPath);
  return { person, files: [helloPath, ...(await withHello(store, helloPath)), answer].filter(Boolean) };
};

/**
 * join ↑: hello and its takes into the account folder (a known one for a new device). The answer stays in join/:
 * the device reads it there through the tide; once its ((join)) is in hello/, groupUpkeep moves both after (15.11.).
 */
export async function toWithin(store, helloPath, { into, onStep = null } = {}) { // into: the account the moon confirmed in the Doppel (16.11.), null = her own new one
  const { person, files: wavelets } = await groupOf(store, helloPath);
  const answer = wavelets.find((p) => p.startsWith('join/'));
  const folder = into !== undefined ? into : await knownFolder(store, person.label, person.id);
  return moveAll(store, wavelets.filter((p) => p !== answer), 'within', folder ?? accountFolder(person), 'within', onStep);
}

/** join ↓: answer and hello to quiet/; the again-note in join/ tells the device to say hello anew (new takes). */
export async function backToHello(store, helloPath, { now = Date.now() } = {}) {
  const { person, files: wavelets } = await groupOf(store, helloPath);
  const u = readName(nameOf(helloPath)).u;
  await moveAll(store, wavelets, 'quiet', accountFolder(person), 'quiet');
  const note = buildName({ words: ['join', u, 'again'], time: timeLabel(now), u, kind: 'chain', ext: 'sign' });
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
  const hello = hellos.sort((a, b) => (readName(nameOf(b))?.time ?? '').localeCompare(readName(nameOf(a))?.time ?? ''))[0];
  if (!hello) return null;
  const back = (p, isHello) => {
    const n = readName(nameOf(p)), rest = n.words[0] === base ? n.words.slice(1) : n.words;
    return `hello/${buildName({ ...n, words: isHello ? ['hello', ...rest] : rest.length ? rest : ['hello'] })}`;
  };
  for (const p of await withHello(store, hello)) await store.move(p, back(p, false)); // the takes first, the hello last (as it came)
  const to = back(hello, true);
  await store.move(hello, to);
  return to;
}

/** Is this answer an again-note? (device: say hello anew) */
export const isAgain = (answerPath) => Boolean(readName(nameOf(answerPath ?? ''))?.words.includes('again'));

/** quiet ↓ twice (15.11., GDPR): every wavelet of the account folder in quiet/ is deleted for good. → how many */
export async function deleteFolder(store, folder, base = 'quiet') {
  const wavelets = (await store.list(`${base}/`)).map((f) => f.path).filter((p) => p.startsWith(`${base}/${folder}/`));
  for (const p of wavelets) await store.remove(p);
  return wavelets.length;
}

/** within ↓ quiet · quiet ↑ within: the whole account folder. */
export async function moveAccount(store, folder, from, to) {
  const wavelets = (await store.list(`${from}/`)).map((f) => f.path).filter((p) => p.startsWith(`${from}/${folder}/`));
  return moveAll(store, wavelets, to, folder, to);
}
