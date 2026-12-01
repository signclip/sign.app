// key-for.js — a view all given to the moon, by a member, with her consent (27.11., user).
//
// Purpose:   end to end means the moon and every server see sizes and months only. For what needs reading — building
//            the index of a sealed group on a server, helping after a lost device — a member can give the view all:
//            her device seals it for the moon's pickup key and signs what it did. Nothing else can produce this file.
//              e2e/for/<moon key, 26>/<device key, 26>.json   { group, for, z, at, sealed, sig }
//              sealed   the view all, readable only with the private half of `for` (crypto.js seal: ECDH P-256 + AES-GCM)
//              sig      her device key over all other fields: who gave the view all of which sharing point to whom, and when
//            The moon opens it with takeKey, which first checks the signature and that the file is meant for this key.
//            Taking it back: remove the file — but a key once opened is known. To really end it the group gets a new
//            key (renewGroup) and the old files stay readable to whoever had the old one.
//            Whom she gives it to, and who opens (30.11., user: „das Gerät gibt den Schlüssel an den moon, atlas
//            öffnet ihn“; the pickup key stands in the description of the tide – „jeder Speicher hat seine eigene tide
//            und damit seine eigene Beschreibung mit eigenen moons“):
//              moonsOf      the moons of a tide: every device its description (sharing-point.sign, the copy in join/)
//                           names with a pickup key – the moon's phone, a second one, a device without a person that
//                           computes for atlas. Believed only when a signer the project trusts sealed that description
//                           (project.json's anchors and whoever they certified): the storage or a link cannot add a reader.
//              nameMoon     the moon's device writes such a line: a new version of the description, the copy in join/ anew
//              giveToMoons  her device, when her sealed sharing point is also consented (←): one file per moon
//              openGiven    a moon reads her sharing point: the keys given to its pickup key open it sealed
//            A moon gets the view all of her own sharing point – all of it, as her consent says. What one person may
//            see of it is a view instead (sealed-keys.js giveView): a key of its own that names chosen files.
// Depends:   1-model/crypto.js, 1-model/sealed.js, 2-storage (sharing-point, signer, sealed-beside, layout)
// Test:      tests/e2e-on.test.mjs
// Limits:    a moon added later reads nothing until her device has run once more (it gives at every load) · a moon
//            taken out of the description keeps what it opened: to end it she renews her key (↑) · ≤ MOONS = 12 moons
//            per tide are given to (a description that names more: the first 12, said in the result) ·
//            one file ≈ 0.6 KB per member and moon key · the moon's pickup key must be one that stays (kept in the
//            Keystore of the moon device); a lost moon key opens nothing given before · known: without the list of
//            the group's device keys takeKey can only say the signature fits the key named in the file, not whose it is.

import { seal, unseal, sign, verify } from '../1-model/crypto.js';
import { keyText, keyBytes } from '../1-model/sealed.js';
import { readDescription, signerKeys, trusted } from '../2-storage/sharing-point.js';
import { newVersion } from '../2-storage/signer.js';
import { SealedBeside } from '../2-storage/sealed-beside.js';
import { SELF } from '../2-storage/layout.js';

export const MOONS = 12;

export const KEYS_FOR = 'e2e/for/';
const said = (b) => ['sign key for 1', b.group, b.for, b.z, b.at, b.sealed].join('\n');
const enc = new TextEncoder(), dec = new TextDecoder();

/** Where the file lies inside the group's sharing point (outside the sealed part: the moon has no view all yet). */
export const keyPath = (to, z) => `${KEYS_FOR}${to.slice(0, 26)}/${z.slice(0, 26)}.json`;

/**
 * Member: give the view all to `to` (the moon's pickup public key). store: the group's backing store (not the
 * sealed one) · deviceKey: her device key · group: its label. → path
 */
export async function giveKey({ store, key, to, deviceKey, group, now = Date.now() }) {
  const body = { group, for: to, z: deviceKey.public, at: new Date(now).toISOString(), sealed: await seal(to, keyText(typeof key === 'string' ? keyBytes(key) : key)) };
  const path = keyPath(to, deviceKey.public);
  await store.write(path, enc.encode(JSON.stringify({ ...body, sig: await sign(deviceKey.privateKey, said(body)) })));
  return path;
}

/**
 * Moon: open what was given. pickup: { privateKey, public } · known: device keys of the group's members (z without
 * z_), if at hand. → { key (32 bytes), group, by (her device key), at, known (true | false | null = not checked) }
 */
export async function takeKey({ store, path, pickup, known = null }) {
  const b = JSON.parse(dec.decode(await store.read(path)));
  if (b.for !== pickup.public) throw new Error('this key was given to another key');
  if (!(await verify(b.z, said(b), b.sig))) throw new Error('not signed by the device it names');
  return { key: keyBytes(await unseal(pickup.privateKey, b.sealed)), group: b.group, by: b.z, at: b.at, known: known ? known.includes(b.z) : null };
}

/** Every key given to this moon key in a sharing point. → [path] */
export const givenKeys = async (store, to) => (await store.list(`${KEYS_FOR}${to.slice(0, 26)}/`)).map((f) => f.path);

/** Member: take it back (see Purpose: this stops new readers, not one who already opened it). */
export const takeBack = (store, to, deviceKey) => store.remove(keyPath(to, deviceKey.public));

/**
 * The moons of a tide. text: its sharing-point.sign · signers: { q_: key } the project trusts (project.json's anchors
 * and whoever they certified, 8-join/signers.js trustedSigners); null = the description's own signers (a project
 * that names no anchor). → [{ id, label, pickup }], none when the description is not sealed by one of them.
 */
export async function moonsOf(text, signers = null) {
  let d;
  try { d = readDescription(text); } catch { return []; }
  const by = signers ?? signerKeys(d);
  if (!Object.keys(by ?? {}).length || !(await trusted(text, by))) return [];
  return d.signers.filter((x) => x.pickup).map((x) => ({ id: x.id, label: x.label, pickup: x.pickup }));
}

/**
 * The moon's device names a device in the tide's description with its pickup key (itself; a second device; a device
 * without a person that computes for atlas). store: the tide's folder (the moon's own, written) · signer: { device,
 * deviceKey, label } · moon: { id (q_), key (z without z_), pickup, label }. The copy in join/ – what every device
 * reads through the tide's link – is written anew. → true when the description changed
 */
export async function nameMoon({ store, signer, moon, now = Date.now(), time }) {
  const old = readDescription(dec.decode(await store.read(SELF)));
  const had = old.signers.find((x) => x.id === moon.id);
  if (had?.pickup === moon.pickup && had.key === moon.key) return false;
  const signers = had ? old.signers.map((x) => (x.id === moon.id ? { ...x, key: moon.key, pickup: moon.pickup } : x)) : [...old.signers, { label: moon.label, id: moon.id, key: moon.key, pickup: moon.pickup }];
  const { text } = await newVersion({ store, signer, change: { signers }, now, time });
  await store.remove(`join/${SELF}`).catch(() => {});
  await store.write(`join/${SELF}`, enc.encode(text));
  return true;
}

/**
 * Member: her view all for every moon of the tide (her sharing point is sealed and she consented). store: the backing
 * store of her sharing point · moons: moonsOf() · given: { pickup 26: name of the key given } what this device gave
 * before (kept on the device) – the same key again writes nothing, another key replaces the file.
 * → { given: the record to keep, wrote: files written, more: moons beyond MOONS that got nothing }
 */
export async function giveToMoons({ store, key, name, moons, deviceKey, group, given = {}, now = Date.now() }) {
  const out = { ...given };
  let wrote = 0;
  for (const m of moons.slice(0, MOONS)) {
    const id = m.pickup.slice(0, 26);
    if (out[id] === name) continue;
    await store.remove(keyPath(m.pickup, deviceKey.public)).catch(() => {}); // a key given before (she renewed hers since)
    await giveKey({ store, key, to: m.pickup, deviceKey, group, now });
    out[id] = name; wrote += 1;
  }
  return { given: out, wrote, more: Math.max(0, moons.length - MOONS) };
}

/** Member: consent taken back – what this device gave is removed (see Purpose: who opened it already knows that key). → files removed */
export async function takeBackAll({ store, deviceKey, given = {} }) {
  let gone = 0;
  for (const id of Object.keys(given)) { try { await store.remove(`${KEYS_FOR}${id}/${deviceKey.public.slice(0, 26)}.json`); gone += 1; } catch { /* not there */ } }
  return gone;
}

/**
 * A sharing point as a moon reads it: every key given to its pickup key there opens it sealed (join and description
 * stay in the open, sealed-beside.js); none given = the store as it lies – readable content, or sealed and closed to
 * this reader. pickup: { privateKey, public } · known: device keys of its person, if at hand.
 * → { store, given: keys taken, keys: [{ key, at }] oldest first, by: [device keys that gave], refused: files that did not open }
 */
export async function openGiven(store, pickup, { known = null } = {}) {
  const keys = new Map(), by = [];
  let refused = 0;
  for (const path of await givenKeys(store, pickup.public).catch(() => [])) {
    try {
      const got = await takeKey({ store, path, pickup, known });
      if (got.known === false) { refused += 1; continue; } // signed, but by no device of hers
      keys.set(keyText(got.key), { key: got.key, at: Date.parse(got.at) || 0 }); by.push(got.by);
    } catch { refused += 1; }
  }
  if (!keys.size) return { store, given: 0, keys: [], by, refused };
  const list = [...keys.values()].sort((a, b) => a.at - b.at);
  return { store: await new SealedBeside({ store, keys: list, name: store.name }).load(), given: list.length, keys: list, by, refused };
}
