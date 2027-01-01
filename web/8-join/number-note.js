// number-note.js — one number per account, and everyone who may know it does: its moon and each of her devices (01.01., user: „dass
// ich das Passwort was dann appspezifisch ist jedoch auslesen kann“).
//
// Purpose:   the number a device draws comes to the moon in its hello (own-password.js). Every later one goes its own way:
//              to the moon   a note of one line, ((password) (n_…) (set) (ambered …)), one text per moon of the tide:
//                              her device   sayNumber()  drops it into hello/, as it dropped its hello · (set) = it counts already, the
//                                           app set it · (ask) = a page cannot (own-password.js), the moon sets it at its next look
//                              the moon     lays one of its own where it drew the number
//                            the moon's app files it into her folder in within/ (9-ui/share-number.js); there numberNow() reads the newest
//                            first, notes and hellos alike, and the first one the Nextcloud takes is it. It is never read by a name: what counts is the mark knot of a device whose
//                            hello lies in that folder, or of a signer of this tide (believed)
//              to her        tellDevices()  the moon writes the number that counts into her own account, .sign/password beside Sign/, one
//                            text per device of hers, ambered for its view knot; toldNumber() opens mine. not · why: a number she asked
//                            for that the Nextcloud does not take, in its words
// Depends:   1-model (wavelet, wavelet-name, crypto), 2-storage (webdav, nextcloud, memory), join.js, own-password.js
// Test:      tests/number.test.mjs
// Limits:    a note ≈ 0.5 KB + 130 characters per moon (12 at most) · numberNow: one listing, mostly one read, 6 at most, and ≤ 3 numbers tried · .sign/password is written
//            anew with each number: gone for the moment between two requests, then her device shows what it kept · a clock set wrong on
//            a device puts its note out of order: then the number of the nest does not count, and the moon sets a new one.

import { readWavelet } from '../1-model/wavelet.js';
import { readName, ownName } from '../1-model/wavelet-name.js';
import { amber, checkWitness } from '../1-model/crypto.js';
import { MissingError } from '../2-storage/memory.js';
import { WebDavStore } from '../2-storage/webdav.js';
import { webdavUrl } from '../2-storage/nextcloud.js';
import { SELF } from '../2-storage/layout.js';
import { MOONS, moonsOf } from './key-for.js';
import { chainWavelet, devicesOf, readHello } from './join.js';
import { isAside } from './state.js';
import { openMine, openPassword, counts } from './own-password.js';

const enc = new TextEncoder(), dec = new TextDecoder();
const NOTE = /^\(\(password\) \(([^()\s]+)\) \((set|ask)\)/, NUMBER = /^\d{10,64}$/;
const parts = (path) => readName(ownName(path.slice(path.lastIndexOf('/') + 1)).name);
/** The account a note is about, from its name: '(password n_…)' as it comes, '(within password n_…)' as it may lie → n_… small, or null: no note */
export function noteFor(path) {
  const n = parts(path), i = n?.words?.indexOf('password') ?? -1;
  return path.endsWith('.sign') && n?.kind === 'chain' && !n.part && i >= 0 && i < 2 && /^n_/i.test(n.words[i + 1] ?? '') ? n.words[i + 1].toLowerCase() : null;
}

/**
 * A number on its way to the moon. by: who says it { id, label } · device, markKnot: of that device · user: the account ·
 * set: it counts already (false = please set it) · moons: [{ viewKnot }] of the tide · folder: where to lay it – hello/, or the moon
 * itself straight into her folder. → its path; null = no moon to tell
 */
export async function sayNumber({ store, by, device, markKnot, user, password, set = true, moons = [], folder = 'hello/', now = Date.now() }) {
  if (!moons.length) return null;
  const f = await chainWavelet({ by, device, markKnot, now, words: ['password', user.toLowerCase()],
    line: ['password', user.toLowerCase(), set ? 'set' : 'ask', ...(await Promise.all(moons.slice(0, MOONS).map(async (m) => `ambered ${await amber(m.viewKnot, password)}`)))] });
  await store.write(`${folder}${f.name}`, enc.encode(f.text));
  return `${folder}${f.name}`;
}

/**
 * Moon: a number it drew itself, or the one that goes on counting beside a next device's hello, kept where every moon of this tide reads
 * it: in her folder in within/, or – she is not there yet – in hello/, from where it is filed like a note of hers. store: the tide ·
 * signer: { device, person, markKnot } · signers: { q_: z_ } of the tide · mine: this moon's view knot. → its path
 */
export async function keepNumber({ store, signer, signers, mine, user, password, folder = null, now = Date.now() }) {
  const moons = await store.read(`join/${SELF}`).then((b) => moonsOf(dec.decode(b), signers), () => []);
  return sayNumber({ store, by: signer.person, device: signer.device, markKnot: signer.markKnot, user, password, moons: [{ viewKnot: mine }, ...moons.filter((m) => m.viewKnot !== mine)], folder: folder ? `within/${folder}/` : 'hello/', now });
}

/** What a note says → { user, set, own (its texts, one per moon), q (the device it is by), text } or null: none */
export function readNote(text) {
  let f = null;
  try { f = readWavelet(text); } catch { return null; }
  const row = f.rows[0]?.text ?? '', m = NOTE.exec(row);
  return m && f.head.id?.q ? { user: m[1].toLowerCase(), set: m[2] === 'set', own: [...row.matchAll(/\(ambered ([0-9A-Z]+ [0-9A-Z]+ [0-9A-Z]+)\)/g)].map((x) => x[1]), q: f.head.id.q, text } : null;
}
/** The number of a note, opened by the moon → digits, or null (for another moon, or nothing of the kind) */
export const numberIn = async (note, viewKnotPrivate) => { const n = await openMine(note.own, viewKnotPrivate); return NUMBER.test(n ?? '') ? n : null; };

/** May this note say something about that account? By the mark knot of a device whose hello lies in her folder (devices: join.js devicesOf), or of a signer of the tide ({ q_: z_ }). */
export async function believed(note, devices, signers = {}) {
  const keys = [...devices.filter((d) => d.device.id === note.q).map((d) => d.device.key), ...(signers[note.q] ? [signers[note.q]] : [])];
  for (const key of new Set(keys)) if (await checkWitness(key, note.text).catch(() => false)) return true;
  return false;
}
/** The notes that wait in hello/, the oldest first → [{ path, size, user }] */
export const notesIn = (files) => files.map((f) => ({ ...f, user: f.path.startsWith('hello/') ? noteFor(f.path) : null })).filter((f) => f.user).sort((a, b) => (parts(a.path).time ?? '').localeCompare(parts(b.path).time ?? ''));

/**
 * Moon: the numbers of an account as her notes and hellos in within/ brought them, the newest first, each once. folder: hers there, as
 * the tide names it · user alone: all of within/ is looked through. Each is read only when it is asked for.
 */
export async function* numbersOf(store, { folder = null, user = null }, viewKnotPrivate, { most = 6 } = {}) {
  const hers = folder ? '' : `!(${String(user).toLowerCase()})/`, had = new Set();
  const files = (await store.list(folder ? `within/${folder}/` : 'within/')).map((f) => f.path).filter((p) => {
    const n = p.endsWith('.chain.sign') && p.toLowerCase().includes(hers) ? parts(p) : null;
    return n && !n.part && !isAside(p) && !n.words.some((w) => /^u_/.test(w)); // a part: one of her takes, a hello set aside · u_: an answer, the word that it came
  }).sort((a, b) => (parts(b).time ?? '').localeCompare(parts(a).time ?? ''));
  for (const p of files.slice(0, most)) {
    const text = dec.decode(await store.read(p)), note = readNote(text);
    let number = note ? await numberIn(note, viewKnotPrivate) : null;
    if (!note) try { number = (await openPassword(readHello(text), viewKnotPrivate))?.password ?? null; } catch { /* a consent lies there too */ }
    if (number && !had.has(number)) { had.add(number); yield number; }
  }
}

const MOST = 3; // numbers tried at the Nextcloud: each wrong one is one of the ten tries this address has
/** Moon: the number that counts there now, among those. server: of the Nextcloud → digits, or null: none of them does; throws when the tide or the Nextcloud does not answer */
export async function numberNow(store, { server, folder = null, user }, viewKnotPrivate) {
  let tried = 0;
  for await (const password of numbersOf(store, { folder, user }, viewKnotPrivate)) { if (await counts({ server, user, password })) return password; if (++tried === MOST) break; }
  return null;
}

// ---------- what her devices are told ----------

const TOLD = '.sign/password'; // beside Sign/, hidden in the Nextcloud's own list; atlas, who reads Sign/, does not see it
const inside = ({ server, user, password }, fetch) => new WebDavStore({ base: webdavUrl(server, user), user, password, fetch: (...a) => fetch(...a), name: user });

/** Her devices within and the view knot each of them opens with (the tide's store) → for tellDevices */
export const knotsOf = async (store, user) => [...new Set((await devicesOf(store, user)).map((d) => d.viewKnot))];
/** Moon: the number that counts, into her account for each device of hers. way: { server, user, password } – the number itself, or any way in with the number beside it (number; null = not known) · not, why: the one she asked for, and what the Nextcloud has against it */
export async function tellDevices(way, viewKnots, { number = way.password, not = null, why = null, fetch = globalThis.fetch } = {}) {
  if (!viewKnots.length) return false;
  const store = inside(way, fetch), says = JSON.stringify({ password: number, ...(not ? { not, why } : {}) });
  const text = (await Promise.all(viewKnots.map((k) => amber(k, says)))).join('\n');
  await forgetTold(way, { fetch });
  await store.write(TOLD, enc.encode(text));
  return true;
}
/** Device: what it was told → { password (null = not known there either), not?, why? }, or null: nothing, or nothing for this one. login: with its app password */
export async function toldNumber(login, viewKnotPrivate, { fetch = globalThis.fetch } = {}) {
  let text;
  try { text = dec.decode(await inside(login, fetch).read(TOLD)); } catch (err) { if (err instanceof MissingError) return null; throw err; }
  for (const line of text.split('\n')) { const says = await openMine([line], viewKnotPrivate); if (says) return JSON.parse(says); }
  return null;
}
/** What was told is over: another number counts. */
export async function forgetTold(login, { fetch = globalThis.fetch } = {}) { try { await inside(login, fetch).remove(TOLD); } catch { /* nothing was told */ } }
