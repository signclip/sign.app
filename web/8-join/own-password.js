// own-password.js — the password of an account is made on the device that asks for it (28.12., user: „Konto erstellt wird
// sicher … durch tippen das Konto hinzugefügt Passwort neu von iPados nextcloud Konto“).
//
// Purpose:   join/ is read by everyone who holds its link, and that link stands in project.json. In the APK the app password
//            that came along there was swapped at once (welcome.js rotate); in a browser it stayed the one that counts:
//            a Nextcloud answers a page of another address on its WebDAV only, each of its OCS addresses says 405
//            (measured at 34.0.6). So what opens an account no longer lies there at all:
//              device  ownPassword()   makes the password and keeps it in its keychain; its hello brings it ambered for each moon
//                                      the tide names (key-for.js moonsOf). hello/ is a drop: only the moon's account reads it
//              moon    openPassword()  opens it with its view knot, the account is made with exactly this password
//                      layAccess()     asks for the device's app password and lays it into her account, ambered for her view
//                                      knot, beside Sign/ (that one atlas reads) – the answer in join/ says server and user
//              device  takeAccess()    the tap on join: in with its own password, the app password taken, the wavelet goes
//            Why an app password at all: a request with the login password costs the server its slow hash, 500 ms instead
//            of 54 (measured) · and it stays when a next device of hers brings a password of its own – the login password is
//            then that one, the app passwords of her other devices go on (measured, also after Nextcloud's own check at 5 min).
// Depends:   1-model/crypto (amber, newPassword), 2-storage (webdav, nextcloud)
// Test:      tests/own-password.test.mjs (against the fake Nextcloud, with the browser's rules)
// Limits:    a tide whose moon has not shown its view knot yet, or a moon app before 28.12.: the way before this one, the app
//            password ambered in join/ – the moon shows it as soon as it looks at its tide (share-group.js showMoon) · 12 moons ·
//            ≈ 270 characters per moon in the hello · lost with the browser's storage before join: a hello anew.

import { amber, unamber, newPassword } from '../1-model/crypto.js';
import { newSource } from '../1-model/ids.js';
import { WebDavStore } from '../2-storage/webdav.js';
import { webdavUrl } from '../2-storage/nextcloud.js';
import { MissingError } from '../2-storage/memory.js';
import { MOONS } from './key-for.js';

const LAID = '.sign/'; // beside Sign/, hidden in the Nextcloud's own list
const MADE = /^[0-9A-HJKMNP-TV-Z]{52}$/; // as ownPassword makes it: twice 130 bits
const dec = new TextDecoder();
const inside = ({ server, user }, password, fetch) => new WebDavStore({ base: webdavUrl(server, user), user, password, fetch: (...a) => fetch(...a), name: user });

/** Where the keychain keeps it until the account is in: per person and tide. */
export const ownId = (person, label) => `own ${person?.id ?? ''} ${label}`;

/**
 * Device: the password of the account it asks for at this tide – made once, the same in every hello until the account is in
 * (a moon may answer an earlier one). moons: [{ viewKnot }] of the tide → the texts for its hello, one per moon; none = none
 */
export async function ownPassword({ keychain, id, moons = [] }) {
  if (!moons.length) return [];
  const password = (await keychain.get(id)) ?? newPassword() + newPassword();
  await keychain.set(id, password); // kept before it leaves
  return Promise.all(moons.slice(0, MOONS).map((m) => amber(m.viewKnot, password)));
}

/** Moon: the password this hello brings for me. ask: readHello of it → the password, or null (none, or none for this moon) */
export async function openPassword(ask, viewKnotPrivate) {
  if (!viewKnotPrivate) return null;
  for (const text of (ask.own ?? []).slice(0, MOONS)) {
    try { const p = await unamber(viewKnotPrivate, text); if (MADE.test(p)) return p; } catch { /* for another moon */ }
  }
  return null;
}

/** Moon: the device's app password into her account, ambered for the device. → where it lies there (for the answer) */
export async function layAccess({ server, user }, { viewKnot, appPassword }, { fetch = globalThis.fetch } = {}) {
  const path = `${LAID}${newSource()}`;
  await inside({ server, user }, appPassword, fetch).write(path, await amber(viewKnot, appPassword));
  return path;
}

/**
 * Device: in with its own password, the app password taken. → { appPassword, done } – done() once it is kept: the wavelet goes.
 * It is gone already (taken, and the app closed right after): the own password opens as well.
 */
export async function takeAccess({ server, user, laid }, { password, viewKnotPrivate }, { fetch = globalThis.fetch } = {}) {
  if (!password) throw new Error('the password this device made is not here any more');
  let text;
  try { text = dec.decode(await inside({ server, user }, password, fetch).read(laid)); }
  catch (err) { if (err instanceof MissingError) return { appPassword: password, done: async () => {} }; throw err; }
  const appPassword = await unamber(viewKnotPrivate, text);
  return { appPassword, done: () => inside({ server, user }, appPassword, fetch).remove(laid) };
}
