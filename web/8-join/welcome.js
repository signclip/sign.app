// welcome.js — the whole way from hello to a working sharing point, both sides together:
//   signer app  welcome(): account + app password (provision.js) → hello back with the person's own
//               Nextcloud sharing point and the ones the signer adds (Kurs 3, …); with a gateway (project.json,
//               21.11.) also her own sharing point in the object storage: <gateway>/s3/<user>/Sign/ and a grant for
//               the line knot of the asking device (grant.js), both inside the ambered answer
//   device      arrive(): after join → secret and grants into the keychain, entries for the person's list, stores
//   28.12.: her device draws the password of the account itself (own-password.js); 01.01.: a number, and its way in comes back ambered
//   with a word it drew as well · an account that exists keeps its number, a next device of hers learns it with the same answer
//   01.01.: onLogin(login, said) hands the login of the account to the moon's app: a way in of its own, and the number kept where it is
//   read (9-ui/share-number.js). said = her hello in within/ says it already
// Depends:   provision.js, own-password.js, join.js, grant.js, 2-storage (connect, nextcloud)
// Test:      tests/connect.test.mjs, tests/gateway.test.mjs, tests/own-password.test.mjs
// Limits:    the secret travels only ambered (join.js); keychain = { set(q_, secret) } given by the app ·
//            a grant needs a hello that names a line knot (devices since 21.11.).

import { keyText } from '../1-model/amber.js';
import { keyId } from '../2-storage/amber-store.js';
import { createAccount, appPasswordFor, makeFolder, shareFolder, setEnabled, setQuota, opens, QUOTA, inBrowser } from './provision.js';
import { openPassword, closeAccess, openAccess, drawNumber, LONGER } from './own-password.js';
import { newNumber } from '../1-model/crypto.js';
/** Each person's own folder in her account. */
export const FOLDER = 'Sign';
import { helloBack, readHello } from './join.js';
import { connect } from '../2-storage/connect.js';
import { webdavUrl } from '../2-storage/nextcloud.js';
import { newSource } from '../1-model/ids.js';
import { makeGrant } from './grant.js';
import { givenGrant } from './fjord.js';

const dec = new TextDecoder();

/** The person's own sharing point in the object storage, mirrored on her Nextcloud path (<user>/Sign/), with a grant. */
async function inGateway({ ask, gateway, user, signer, whole = null, now }) {
  if (!gateway || !ask.lineKnot) return { also: [], grants: {} };
  const prefix = `${user}/${FOLDER}/`, sp = { label: ask.person.label, path: `${gateway.replace(/\/$/, '')}/s3/${prefix}`, id: newSource() };
  // through the moon's whole grant (g, 29.11.): the chain [whole, hers] – else a root of its own (no ROOT at the gateway)
  const grant = whole ? await givenGrant({ whole, signer, device: ask.device, lineKnot: ask.lineKnot, prefix, now }) : await makeGrant({ signer, device: ask.device, lineKnot: ask.lineKnot, prefix, now });
  return { also: [sp], grants: { [sp.id]: grant } };
}

/**
 * Signer app. tide: store with hello/ join/ · moon: { server, user, password } of the instance ·
 * also: more sharing points for this person [{ path, id, person }] · atlas: user that reads every Sign/ (or null) ·
 * → path of the answer in join/.
 */
export async function welcome({ tide, helloPath, moon, signer, viewKnotPrivate = null, also = [], quota = QUOTA, atlas = null, group, gateway = null, fetch = globalThis.fetch, now = Date.now(), onStep = null, onMiss = null, onLogin = null }) { // onStep(k, of): each step done – the moon sees it go (17.12.) · onMiss(what, error): it goes on without · viewKnotPrivate: the moon's, for the password her device made (28.12.) · onLogin(login): the account stands (01.01.)
  const ask = readHello(dec.decode(await tide.read(helloPath))), hers = await openPassword(ask, viewKnotPrivate);
  const account = await accountWith(hers?.password ?? newNumber(), moon, ask.person, { quota, fetch, group }).catch(async (err) => {
    // an account under her n_ that opens with the number of this very hello was made for it: the welcome broke off midway and goes on
    const made = { user: ask.person.id.toLowerCase(), password: hers?.password };
    if (!hers || !/exist/i.test(err.message) || !(await opens({ server: moon.server, ...made }, { fetch }).catch(() => false))) throw err;
    if (quota) await setQuota(moon, made.user, quota, { fetch }).catch(() => {});
    return made;
  });
  onStep?.(1, 6);
  const login = { server: moon.server, ...account };
  await makeFolder(login, FOLDER, { fetch }); // the own Nextcloud of the person is Sign/, not the account's root (14.11.)
  onStep?.(2, 6);
  if (atlas) await shareFolder(login, FOLDER, atlas, { fetch }).catch((err) => onMiss?.('atlas', err)); // read only to atlas: the index over all (SCHEMA B6); what atlas counts stays with atlas (28.11.) · no atlas there (28.12.): said, and she comes in all the same – before, her account stood there and no answer came
  onStep?.(3, 6);
  const access = await accessOf(login, ask, hers, { fetch });
  await Promise.resolve(onLogin?.(login, login.password === hers?.password)).catch((err) => onMiss?.('moon', err)); // she comes in all the same
  onStep?.(4, 6);
  const own = { label: ask.person.label, path: webdavUrl(moon.server, account.user, FOLDER), id: newSource() };
  const g = await inGateway({ ask, gateway, user: account.user, signer, now });
  onStep?.(5, 6);
  const secret = JSON.stringify({ server: moon.server, user: account.user, ...access, id: own.id, grants: g.grants });
  const answer = await helloBack({ store: tide, helloPath, secret, sharingPoints: [own, ...g.also, ...also], signer, now });
  onStep?.(6, 6);
  return answer;
}

const WEAK = 107; // the Nextcloud's own word for a password it does not take
/** A new account with this number; one the Nextcloud does not take – it stands in a list of known ones, or is too short for the rules there – gives way to a longer one: she learns it with the answer. */
async function accountWith(number, moon, person, { quota, group = null, fetch }) {
  const make = (password) => createAccount(moon, person, { quota, fetch, password, ...(group ? { groups: [group] } : {}) });
  return make(number).catch((err) => { if (err.code !== WEAK) throw err; return make(newNumber(LONGER)); });
}
/**
 * What the answer says of the way in (28.12.): her device drew a word → its app password and the number of the account come ambered with
 * it ({ ambered }, 01.01.: before, the app password lay in her account, and a next device of hers could fetch it only after the account
 * had taken that device's password); a hello without one (a tide whose moon showed no view knot, an app from before) → the app password
 * comes along ambered for the view knot alone ({ appPassword }).
 */
async function accessOf(login, ask, hers, { fetch }) {
  const appPassword = await appPasswordFor(login, { fetch, as: `Sign (${ask.device.label || ask.person.label})` }); // her device's, by its name (01.01.)
  return hers ? { ambered: await closeAccess(hers.word, { appPassword, password: login.password }) } : { appPassword };
}

/**
 * Moon, a person moves into the Nextcloud (29.11., move.js): her account there – made, or (she was here before) awake
 * again with a new number –, her Sign/ (read only to atlas). → { login: { server, user, password }, path }
 * Each of her devices gets its own app password from it (deviceAccess).
 */
export async function nextcloudPlace({ moon, person, quota, atlas = null, group = null, fetch = globalThis.fetch }) {
  const user = person.id.toLowerCase();
  let login;
  try { login = { server: moon.server, ...(await accountWith(newNumber(), moon, person, { quota, fetch, group })) }; }
  catch {
    await setEnabled(moon, user, true, { fetch }).catch(() => {}); // awake first: the login with the new number right after renews what her devices hold (own-password.js setNumber), asleep it opens nothing
    login = { server: moon.server, user, password: await drawNumber(moon, user, { fetch }) };
  }
  await makeFolder(login, FOLDER, { fetch }).catch(() => {});
  if (atlas) await shareFolder(login, FOLDER, atlas, { fetch }).catch(() => {});
  return { login, path: webdavUrl(moon.server, user, FOLDER) };
}

/** An app password for one more device of hers, as the secret a move note carries. id: the new sharing point's id. */
export async function deviceAccess(login, id, { fetch = globalThis.fetch } = {}) {
  return JSON.stringify({ server: login.server, user: login.user, appPassword: await appPasswordFor(login, { fetch }), id });
}

/**
 * Signer app, a known person on a new device (15.11.): no new account, and the account stays as it is – the device gets its own app
 * password for the same Sign/. user: the account (n_ small) the moon compared the takes with · password: the number that counts there
 * (01.01.; 9-ui/share-number.js). Nobody knows it: the account takes the number this device drew, else one drawn here; her other
 * devices go on with their app passwords.
 */
export async function welcomeDevice({ tide, helloPath, moon, signer, user, password = null, viewKnotPrivate = null, also = [], gateway = null, key = null, fetch = globalThis.fetch, now = Date.now(), onStep = null, onLogin = null }) {
  const ask = readHello(dec.decode(await tide.read(helloPath))), hers = await openPassword(ask, viewKnotPrivate);
  const login = { server: moon.server, user, password: password ?? await drawNumber(moon, user, { first: hers?.password, fetch }) };
  onStep?.(1, 4);
  const access = await accessOf(login, ask, hers, { fetch });
  await Promise.resolve(onLogin?.(login, login.password === hers?.password)).catch(() => {});
  onStep?.(2, 4);
  const own = { label: ask.person.label, path: webdavUrl(moon.server, user, FOLDER), id: newSource() };
  const g = await inGateway({ ask, gateway, user, signer, now });
  onStep?.(3, 4);
  const secret = JSON.stringify({ server: moon.server, user, ...access, id: own.id, grants: g.grants, ...keysFor(key, [own, ...g.also]) });
  const answer = await helloBack({ store: tide, helloPath, secret, sharingPoints: [own, ...g.also, ...also], signer, now });
  onStep?.(4, 4);
  return answer;
}

/**
 * Her own sharing point is ambered and the moon holds her view all (she consented there: 8-join/key-for.js) – then it
 * travels to her next device in the same ambered answer as the access (30.11., user: „warum kann ein zweites eigenes
 * Gerät den versiegelten eigenen Ordner noch nicht öffnen“): arrive() keeps it beside the access, the folder opens
 * at once. key: bytes or its text; null = nothing (not ambered, or she never gave the moon her key: then her first
 * device answers a hello at her own folder, or the paper opens it).
 */
const keysFor = (key, own) => (key ? { keys: Object.fromEntries(own.map((x) => [x.id, typeof key === 'string' ? key : keyText(key)])) } : {});

/**
 * Signer app, the object storage alone (27.11., user: "separat mit eigenen Usern"): no Nextcloud account. The person's
 * account is her folder <user>/Sign/ behind the gateway and a grant for the line knot of the asking device; a known
 * person on a new device (user given) gets a grant for the same folder. Nothing secret travels: the answer is ambered
 * as always, the grant opens nothing without the device's own line knot.
 * tide: store with hello/ join/ (the moon's folder in the bucket) · gateway: https://gateway.<domain>
 */
export async function welcomeThere({ tide, helloPath, signer, gateway, user = null, also = [], whole = null, key = null, now = Date.now(), onStep = null }) {
  const ask = readHello(dec.decode(await tide.read(helloPath)));
  if (!gateway) throw new Error('no gateway in project.json');
  if (!ask.lineKnot) throw new Error('no line knot in the hello');
  const u = user ?? ask.person.id.toLowerCase();
  const g = await inGateway({ ask, gateway, user: u, signer, whole, now });
  onStep?.(1, 2);
  const answer = await helloBack({ store: tide, helloPath, secret: JSON.stringify({ user: u, grants: g.grants, ...keysFor(user ? key : null, g.also) }), sharingPoints: [...g.also, ...also], signer, now });
  onStep?.(2, 2);
  return answer;
}

/**
 * The app password came through the read folder, ambered for this device's view knot alone. Swap it for a new one right away
 * (Nextcloud: POST /ocs/v2.php/core/apppassword/rotate): whoever reads the folder and one day opens the waveletmark finds
 * a dead password. The native app only (28.12.): a Nextcloud answers a page of another address on its WebDAV alone, OCS says 405 –
 * and where a server took the request and the browser held its answer back, the new password would be lost and the old one dead.
 * In a browser the word the device drew keeps it shut (own-password.js).
 */
export async function rotate({ server, user, appPassword }, fetch = globalThis.fetch) {
  try {
    const res = await fetch(`${server.replace(/\/$/, '')}/ocs/v2.php/core/apppassword/rotate?format=json`, {
      method: 'POST', headers: { Authorization: `Basic ${btoa(`${user}:${appPassword}`)}`, 'OCS-APIRequest': 'true', Accept: 'application/json' } });
    if (!res.ok) return appPassword;
    return (await res.json())?.ocs?.data?.apppassword ?? appPassword;
  } catch { return appPassword; }
}

/**
 * Device, after join(): keep the secret in the keychain (by the id of the own sharing point) and
 * make the stores. → { entries (for listText), stores: Map(id → store), password: the number of the account }
 */
export async function arrive({ secret, sharingPoints, keychain, own = null, fetch = globalThis.fetch }) { // own: what this device drew for the account it asked for, as its keychain kept it (own-password.js ownId)
  const s = secret ? JSON.parse(secret) : {}; // a group of links only brings no account
  const { appPassword = s.appPassword, password = null } = s.ambered ? await openAccess(own, s.ambered) : {}; // opened with the word it drew (01.01.): the same answer read twice says the same
  s.appPassword = appPassword;
  if (s.appPassword && !s.ambered && !inBrowser()) s.appPassword = await rotate(s, fetch); // ambered for the view knot alone: the one that travelled is dead from now on
  if (s.appPassword) await keychain.set(s.id, s.appPassword);
  const entries = [], stores = new Map();
  // an ambered group: its key came in the same ambered answer and is kept beside the access, never in the list (sharing-points.js opens with it)
  for (const sp of sharingPoints) { const key = s.keys?.[sp.id ?? sp.path]; if (key && sp.id) await keychain.set(keyId(sp.id), key); }
  for (const sp of sharingPoints) {
    const grant = s.grants?.[sp.id];
    if (grant) { await keychain.set(sp.id, grant); entries.push({ ...sp, kind: 'gateway' }); continue; } // opened with the line knot + grant (sharing-points.js)
    const own = Boolean(s.server) && (sp.id === s.id || sp.path.startsWith(`${s.server.replace(/\/$/, '')}/remote.php/dav/files/${s.user}/`));
    if (!own) { entries.push({ ...sp, kind: sp.path.startsWith('cloud:') ? 'cloud' : 'webdav' }); continue; } // reached later with its own access; cloud: = an account the signer cleared, its shares are taken in
    const folder = decodeURIComponent(sp.path.split(`/files/${s.user}/`)[1] ?? '').replace(/\/$/, '');
    const { entry, store } = connect({ kind: 'nextcloud', label: sp.label, id: sp.id, server: s.server, user: s.user, folder }, { secret: s.appPassword, fetch });
    if (sp.id !== s.id) await keychain.set(sp.id, s.appPassword); // each folder of the own account opens with the same login
    entries.push(entry); stores.set(sp.id, store);
  }
  return { entries, stores, password }; // password: the number of the account (01.01.), null = it came without one
}
