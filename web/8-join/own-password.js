// own-password.js — the login password of an account: a number made on the device that asks for it (28.12., user: „Konto erstellt
// wird sicher … Passwort neu von iPados nextcloud Konto“ · 01.01.: „dass die next Cloud nur mit Zahlen genutzt wird dass ich das
// Passwort was dann appspezifisch ist jedoch auslesen kann“).
//
// Purpose:   join/ is read by everyone who holds its link, and that link stands in project.json – and a page cannot swap an app
//            password (a Nextcloud answers a page of another address on its WebDAV only, each of its OCS addresses says 405,
//            34.0.6). So nothing that opens an account lies there for whoever gets past one lock:
//              device  ownPassword()   draws a number (12 digits) and a word (52 characters) and keeps both in its keychain; its
//                                      hello brings them ambered for each moon the tide names (key-for.js moonsOf). hello/ is a
//                                      drop: only the moon's account reads it
//              moon    openPassword()  opens them with its view knot. A new account is made with exactly this number; an account
//                                      that exists keeps its own (welcome.js)
//                      closeAccess()   the device's app password and the number that counts, ambered with the word; the answer in
//                                      join/ carries them so, ambered once more for the device's view knot
//              device  openAccess()    the tap on join: both locks open here alone, number and app password are kept, the word goes
//            Why an app password at all: a request with the login password costs the server its slow hash, 500 ms instead of 54
//            (measured) · and it goes on whatever number counts later.
//            The number belongs to this app alone: nobody uses it elsewhere, so the moon may read it, always (number-note.js).
//            Once the account is in:
//              device  keeps the number (loginId). With it, and with nothing else, a Nextcloud takes another one: an app
//                      password is refused (403, measured at 34.0.6). setNumber() sets mine; a page asks its moon for it (number-note.js)
//              moon    keepAccess()    a way in of its own into the account, in this phone's keychain: an app password, listed at her
//                      Nextcloud as „Sign (Moon)“ – the Nextcloud app opens with it
// Depends:   1-model/crypto (amber, amberWith, newNumber, newPassword), 2-storage/nextcloud, provision.js
// Test:      tests/own-password.test.mjs (against the fake Nextcloud, with the browser's rules), tests/login.test.mjs
// Limits:    12 digits = 10¹² numbers, and a Nextcloud turns an address away after 10 tries in 30 min; its own rules: 10 characters
//            at least, none of the million most common ones, none from a known leak (34.0.6; of 600 drawn with 12 digits none stood there,
//            of 300 with 10 digits one, asked 01.01.) – then the moon draws another of 16, which a rule of up to 16 characters takes as well; one that asks for letters
//            takes no number at all, and the moon reads that in its words · a tide whose moon has not shown its view knot yet, or an app from before 01.01. on one side: the
//            app password comes ambered for the view knot alone · 12 moons · ≈ 330 characters per moon in the hello · lost with the
//            browser's storage before join: a hello anew · a wrong login counts at the Nextcloud: asked once per look (enters).

import { amber, unamber, amberWith, unamberWith, newNumber, newPassword } from '../1-model/crypto.js';
import { webdavUrl } from '../2-storage/nextcloud.js';
import { MOONS } from './key-for.js';
import { appPasswordFor, basic, opens, setPassword } from './provision.js';

/** The fewest digits a Nextcloud takes (34: 10 characters). */
export const LEAST = 10;
/** Digits of the number drawn after a no: the first one stood in a list of known ones, or the rules there ask for more characters than twelve. */
export const LONGER = 16;
const BROUGHT = /^(\d{10,64}) ([0-9A-Z]{52})$/; // number and word, as a hello brings them

/** Where the keychain keeps both until the account is in: per person and tide. */
export const ownId = (person, label) => `own ${person?.id ?? ''} ${label}`;

/**
 * Device: the number of the account it asks for at this tide, and the word its way in comes back with – drawn once, the same in every
 * hello until the account is in (a moon may answer an earlier one). moons: [{ viewKnot }] of the tide → the texts for its hello, one per
 * moon; none = none
 */
export async function ownPassword({ keychain, id, moons = [] }) {
  if (!moons.length) return [];
  const had = await keychain.get(id), brings = BROUGHT.test(had ?? '') ? had : `${newNumber()} ${newPassword()}${newPassword()}`;
  await keychain.set(id, brings); // kept before it leaves
  return Promise.all(moons.slice(0, MOONS).map((m) => amber(m.viewKnot, brings)));
}

/** Moon: what this hello brings for me. ask: readHello of it → { password, word }, or null (none, or none for this moon) */
export async function openPassword(ask, viewKnotPrivate) {
  const m = BROUGHT.exec(await openMine(ask.own, viewKnotPrivate) ?? '');
  return m ? { password: m[1], word: m[2] } : null;
}
/** Of texts ambered for several view knots the one that is mine, opened; null = none is. */
export async function openMine(texts, viewKnotPrivate) {
  if (viewKnotPrivate) for (const text of (texts ?? []).slice(0, MOONS)) { try { return await unamber(viewKnotPrivate, text); } catch { /* for another one */ } }
  return null;
}

/** Moon: the way in for this device, ambered with its word: its app password and the number that counts. */
export const closeAccess = (word, { appPassword, password }) => amberWith(word, JSON.stringify({ appPassword, password }));
/** Device: opened with the word it drew. brings: what its keychain kept (ownId) → { appPassword, password }; throws when it is not for this device */
export async function openAccess(brings, ambered) {
  const word = BROUGHT.exec(brings ?? '')?.[2];
  if (!word) throw new Error('the word this device drew is not here any more');
  return JSON.parse(await unamberWith(word, ambered));
}

// ---------- once the account is in (01.01.) ----------

const at = (server, user) => `${String(server).replace(/\/$/, '')} ${String(user).toLowerCase()}`;
/** Where her device keeps the number of an account from join on, until she logs out. */
export const loginId = (server, user) => `login ${at(server, user)}`;
/** Where the moon's device keeps the way into an account it has for itself: an app password, listed there under the moon's name. */
export const accessId = (server, user) => `access ${at(server, user)}`;

/** Moon: the way in of its own into this account, in this phone's keychain → the app password. anew: the account was just made, one from before is dead. */
export async function keepAccess({ keychain, project = null }, login, { anew = false, fetch = globalThis.fetch } = {}) {
  const id = accessId(login.server, login.user), had = anew ? null : await keychain.get(id).catch(() => null);
  if (had) return had;
  const word = await appPasswordFor(login, { as: `Sign (${project?.moon || 'Moon'})`, fetch }); // its name, as her Nextcloud lists it
  await keychain.set(id, word);
  return word;
}
/** Moon: the account is deleted, its way in goes from the keychain. */
export async function dropAccess({ keychain, moon }, user) { if (moon?.server && user) try { await keychain.remove?.(accessId(moon.server, user)); } catch { /* nothing kept */ } }

/** Does this login open the account? Asked at its WebDAV, the one address a page may ask too; credentials omit: a no stays an answer, the browser opens no login window of its own. → true · false; throws when nobody answers */
export async function enters({ server, user, password }, { fetch = globalThis.fetch } = {}) {
  const res = await fetch(webdavUrl(server, user), { method: 'PROPFIND', credentials: 'omit', headers: { Authorization: basic(user, password), Depth: '0' } });
  if (res.status === 207) return true;
  if (res.status === 401) return false;
  throw new Error(`login: ${res.status}`);
}
const refused = new Set(), keyOf = ({ server, user, password }) => `${at(server, user)} ${password}`; // logins this Nextcloud refused
/** Does this number count now? Asked once while the app is open: every wrong login is one of the ten tries this address has. → true · false; throws when nobody answers */
export async function counts(login, how = {}) {
  if (!login.password || refused.has(keyOf(login))) return false;
  const yes = await enters(login, how);
  if (!yes) refused.add(keyOf(login));
  return yes;
}

/**
 * What keeps a number from being one of mine: 'short' (fewer than 10 digits) · 'simple' (one digit over and over, a run up or down, a few digits
 * repeated) · null = it may go. The Nextcloud keeps a longer list and has the last word; a page hears of it only after its moon has asked.
 */
export function wrongNumber(number) {
  const d = [...String(number)].map(Number);
  if (d.length < LEAST || !/^\d+$/.test(number)) return 'short';
  const step = (d[1] - d[0] + 10) % 10;
  if (d.every((x, i) => !i || (x - d[i - 1] + 10) % 10 === step)) return 'simple';
  for (let n = 1; n <= d.length / 2; n++) if (d.every((x, i) => i < n || x === d[i - n])) return 'simple';
  return new Set(d).size < 4 ? 'simple' : null;
}

/**
 * Another number for an account: by the moon (who: its login, it may for the accounts of its group), or by her own device with the
 * one that counts now (who: { server, user, password } of the account). → '' when the new one counts, else what the Nextcloud has
 * against it; throws when it could not be asked. The login with the new one right after renews what her devices hold: an app password carries the login password it was made with,
 * and the Nextcloud ends it at its next check (≤ 5 min) until someone came in with the new one (measured).
 */
export async function setNumber(who, user, next, { fetch = globalThis.fetch } = {}) {
  try { await setPassword(who, user, next, { fetch }); } catch (err) { if (err?.refused) return err.refused; throw err; }
  refused.delete(keyOf({ server: who.server, user, password: next }));
  for (let i = 0; i < 3; i++) if (await opens({ server: who.server, user, password: next }, { fetch }).catch(() => false)) break;
  return '';
}
/** Moon: a number drawn for an account that exists, the first one given or drawn here; one the Nextcloud does not take is drawn once more, longer. → the number that counts; throws in the Nextcloud's words */
export async function drawNumber(moon, user, { first = null, fetch = globalThis.fetch } = {}) {
  let why = '';
  for (const n of [first ?? newNumber(), newNumber(LONGER)]) { why = await setNumber(moon, user, n, { fetch }); if (!why) return n; }
  throw new Error(why);
}

/** The Nextcloud's login page with the name filled in. */
export const loginPage = (server, user) => `${String(server).replace(/\/$/, '')}/index.php/login?user=${encodeURIComponent(user)}`;
