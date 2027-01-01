// share-number.js — the moon's app keeps the number of every account (01.01., user: „dass ich das Passwort was dann appspezifisch ist
// jedoch auslesen kann“): what her devices leave in hello/ goes into her folder, and where nobody knows a number the moon draws one.
//
// Purpose:   fileNumbers   on every look at the tide (share-tide.js): each note in hello/ (8-join/number-note.js) is read. Said by a device
//                          whose hello lies in her folder, or by a signer of this tide: (set) = it is filed there · (ask) = the moon sets
//                          that number first, a page cannot · one the Nextcloud does not take goes to quiet/, and her devices hear why.
//                          Of several for one account the last counts, the ones before are filed as they came
//            newNumberFor  the chip „neue Zahl“ in within (share-login.js): an account whose number nobody here knows, from before
//                          28.12. or set on the Nextcloud's own page – drawn, set, kept, her devices told
// Depends:   8-join (number-note, own-password, join), share-group.js (noteNumber, signersHere), device-keys.js
// Test:      tests/number.test.mjs
// Limits:    the Nextcloud alone: an account in a bucket has no number · one listing of hello/, and when a note lies there one of within/ and
//            a read per note and hello of hers · a note nobody here believes stays in hello/ and is looked at again only when something came into her
//            folder – her takes land there before her hello does, and a next device may send its number before its own hello is there ·
//            a note that waits for her folder (she has not tapped join yet) is asked for again at each look: its name alone is read · one look at a
//            time per tide: the menu's and that of the nest side by side moved one note twice.

import { note as debugNote } from './debug.js';
import { devicesOf } from '../8-join/join.js';
import { userOf } from '../8-join/known.js';
import { accessId, drawNumber, setNumber } from '../8-join/own-password.js';
import { believed, knotsOf, notesIn, noteFor, numberIn, numberNow, readNote, tellDevices } from '../8-join/number-note.js';
import { readName } from '../1-model/wavelet-name.js';
import { noteNumber, signersHere } from './share-group.js';
import { deviceKeys } from './device-keys.js';

const dec = new TextDecoder();
const nameOf = (p) => p.slice(p.lastIndexOf('/') + 1), timeOf = (p) => readName(nameOf(p))?.time ?? '';
const looked = new WeakMap(), under = new WeakMap(); // tide → the notes nobody here believed, as her folder stood then · tide → the look under way
const say = (where, error) => debugNote({ method: 'number', where, error: String(error?.message ?? error).slice(0, 200), ms: 0 });

/** Moon, on every look: the numbers her devices sent, each into her folder. store: the tide on the Nextcloud → how many were filed */
export function fileNumbers(ctx, store) {
  if (!ctx.moon?.server) return Promise.resolve(0);
  const mine = (under.get(store) ?? Promise.resolve()).catch(() => 0).then(() => fileNow(ctx, store));
  under.set(store, mine);
  return mine;
}
async function fileNow(ctx, store) {
  const waiting = notesIn(await store.list('hello/'));
  if (!waiting.length) return 0;
  const within = (await store.list('within/')).map((f) => f.path), folders = new Map(within.map((p) => p.split('/')[1]).map((folder) => [userOf(folder), folder]));
  const seen = looked.get(store) ?? looked.set(store, new Set()).get(store), holds = (user) => within.filter((p) => p.startsWith(`within/${folders.get(user)}/`)).length, mark = (f) => `${f.path} ${f.size ?? ''} ${holds(f.user)}`;
  const notes = waiting.filter((f) => folders.has(f.user) && !seen.has(mark(f))); // not within yet: her note waits with her hello
  if (!notes.length) return 0;
  const signers = await signersHere(ctx, store), { viewKnot } = await deviceKeys();
  let filed = 0;
  for (const user of new Set(notes.map((f) => f.user))) {
    const folder = folders.get(user), devices = await devicesOf(store, user), hers = [];
    for (const f of notes.filter((x) => x.user === user)) { // first whose word counts: one laid there by someone else is no later one of hers
      try {
        const note = readNote(dec.decode(await store.read(f.path)));
        if (note?.user === user && await believed(note, devices, signers)) hers.push({ f, note }); else seen.add(mark(f));
      } catch (err) { say(user, err); }
    }
    const before = within.filter((p) => p.startsWith(`within/${folder}/`) && noteFor(p)).map(timeOf).sort().at(-1) ?? ''; // the last one kept there
    for (const [i, { f, note }] of hers.entries()) {
      try {
        const last = i === hers.length - 1 && timeOf(f.path) >= before, number = last ? await numberIn(note, viewKnot.privateKey) : null;
        if (last && !note.set && !number) continue; // asked of another moon of this tide
        const why = number && !note.set ? await setNumber(ctx.moon, user, number) : '';
        if (why) { await refusedNumber(ctx, store, { user, folder, not: number, why }); await store.move(f.path, `quiet/${nameOf(f.path)}`); continue; }
        await store.move(f.path, `within/${folder}/${nameOf(f.path)}`);
        filed += 1;
        if (number) await tellDevices({ server: ctx.moon.server, user, password: number }, devices.map((d) => d.viewKnot)).catch((err) => say(user, err));
      } catch (err) { say(user, err); } // not to be reached now: again at the next look
    }
  }
  return filed;
}

/** The Nextcloud does not take the number she asked for: the one from before goes on, and her devices are told why. Without any way into the account they wait on. */
async function refusedNumber(ctx, store, { user, folder, not, why }) {
  say(user, why);
  const { server } = ctx.moon, number = await numberNow(store, { server, folder, user }, (await deviceKeys()).viewKnot.privateKey).catch(() => null);
  const password = number ?? await ctx.keychain.get(accessId(server, user)).catch(() => null);
  if (password) await tellDevices({ server, user, password }, await knotsOf(store, user), { number, not, why }).catch((err) => say(user, err));
}

/** Moon: a new number for an account whose number nobody here knows. Her devices go on with their app passwords (own-password.js setNumber). → { server, user, password }; throws in the Nextcloud's words */
export async function newNumberFor(ctx, { store, folder = null, user }) {
  const login = { server: ctx.moon.server, user, password: await drawNumber(ctx.moon, user) };
  await noteNumber(ctx, store, { user, password: login.password, folder });
  await tellDevices(login, await knotsOf(store, user)).catch((err) => say(user, err));
  return login;
}
