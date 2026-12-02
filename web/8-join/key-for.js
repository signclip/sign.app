// key-for.js — the moons of a tide, and a view all given to them by a person, with her consent (27.11., user).
//
// Purpose:   end to end means the moon and every server see sizes and months only. For what needs reading — building
//            the index of a sealed sharing point on a server, counting for atlas, helping after a lost device — a
//            person can give her view all to the moons: her device writes it as one more holder line in her key note
//            (2-storage/sealed-keys.js), like her own devices and the paper (01.12., user: „der Schlüssel für den moon
//            ist eine Schlüssel-Notiz“ – one form for every holder, no file of its own):
//              e2e/key/(key)'t(…)!(u_…).chain.sign   ((key <name>) (q_<moon device>) (sealed …))'t(<since>)
//            sealed for the moon's pickup key (crypto.js seal: ECDH P-256 + AES-GCM), the note sealed (y_) by her
//            device as a signer of her sharing point. Taking it back: the note goes – but a key once opened is known;
//            to really end it she renews her key (renewKey) and the moon keeps only what it could open before.
//            Whom she gives it to, and who opens (30.11., user: „das Gerät gibt den Schlüssel an den moon, atlas
//            öffnet ihn“; the pickup key stands in the description of the tide – „jeder Speicher hat seine eigene tide
//            und damit seine eigene Beschreibung mit eigenen moons“):
//              moonsOf      the moons of a tide: every device its description (sharing-point.sign, the copy in join/)
//                           names with a pickup key – the moon's phone, a second one, a device without a person that
//                           computes for atlas. Believed only when a signer the project trusts sealed that description
//                           (project.json's anchors and whoever they certified): the storage or a link cannot add a reader.
//              nameMoon     the moon's device writes such a line: a new version of the description, the copy in join/ anew
//              giveToMoons  her device, when her sealed sharing point is also consented (←): one key note for the moons
//                           that lack her newest key
//              takeBackAll  consent taken back: the notes this device wrote for the moons go
//              openGiven    a moon reads her sharing point: the key lines for its device open it sealed
//            A moon gets the view all of her own sharing point – all of it, as her consent says. What one person may
//            see of it is a view instead (sealed-keys.js giveView): a key of its own that names chosen files.
// Depends:   2-storage (sealed-keys, sharing-point, signer, sealed-beside, layout)
// Test:      tests/e2e-on.test.mjs
// Limits:    a moon added later reads nothing until her device has run once more (it gives at every load) · a moon
//            taken out of the description keeps what it opened: to end it she renews her key (↑) · ≤ MOONS = 12 moons
//            per tide are given to (a description that names more: the first 12, said in the result) ·
//            one note ≈ 0.3 KB + 324 B per moon (sealed-keys.js) · the moon's pickup key must be one that stays (kept
//            in the Keystore of the moon device; a gateway service: its key file) – a new pickup key opens nothing
//            given before, until her device runs again and gives to the new line in the description · the signers
//            openGiven believes are those her sharing point's own description names (a moon has no other list of her
//            devices): a note sealed by another key counts for nothing.

import { giveKeys, openKeys } from '../2-storage/sealed-keys.js';
import { readDescription, signerKeys, trusted } from '../2-storage/sharing-point.js';
import { newVersion } from '../2-storage/signer.js';
import { SealedBeside } from '../2-storage/sealed-beside.js';
import { SELF } from '../2-storage/layout.js';

export const MOONS = 12;

const enc = new TextEncoder(), dec = new TextDecoder();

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
 * Her device: her view all for every moon of the tide (her sharing point is sealed, she signs it and consented).
 * store: the backing store of her sharing point · key, name, at: her newest view all · moons: moonsOf() · signer: her
 * device { person: { id }, device (q_), deviceKey } · given: { pickup 26: { name, paths } } what this device gave before
 * (kept on the device) – the same key again writes nothing, a newer key one note more (the note before stays: a service
 * keeps no key between starts and needs it for what that key sealed). → { given: the record to keep, wrote: moons given to now, more: moons beyond MOONS that got nothing }
 */
export async function giveToMoons({ store, key, name, at = null, moons, signer, given = {}, now = Date.now() }) {
  const out = { ...given };
  const lack = moons.slice(0, MOONS).filter((m) => out[m.pickup.slice(0, 26)]?.name !== name);
  if (lack.length) {
    const { path } = await giveKeys({ store, signer, keys: [{ key, at: at ?? now }], devices: lack.map((m) => ({ id: m.id, pickup: m.pickup })), now });
    for (const m of lack) { const id = m.pickup.slice(0, 26); out[id] = { name, paths: [...(out[id]?.paths ?? []), path] }; }
  }
  return { given: out, wrote: lack.length, more: Math.max(0, moons.length - MOONS) };
}

/** Her device: consent taken back – the notes this device wrote for the moons go (who opened one already knows that key). → moons taken back */
export async function takeBackAll({ store, given = {} }) {
  for (const path of new Set(Object.values(given).flatMap((g) => g.paths ?? []))) await store.remove(path).catch(() => {}); // not there: gone already
  return Object.keys(given).length;
}

/**
 * A sharing point as a moon reads it: every key line for its device there opens it sealed (join and description stay
 * in the open, sealed-beside.js); none = the store as it lies – readable content, or sealed and closed to this reader.
 * moon: { device (q_), privateKey (its pickup key) } · signers: { q_: z_ } whose notes count (default: the signers her
 * sharing point's description names). → { store, given: keys taken, keys: [{ key, at }] oldest first }
 */
export async function openGiven(store, moon, { signers = null } = {}) {
  if (!moon?.device || !moon?.privateKey) return { store, given: 0, keys: [] };
  let by = signers;
  if (!by) {
    try { const text = dec.decode(await store.read(SELF)), d = readDescription(text); by = signerKeys(d); if (!(await trusted(text, by))) by = null; } catch { by = null; }
  }
  if (!by || !Object.keys(by).length) return { store, given: 0, keys: [] };
  const got = await openKeys({ store, signers: by, device: moon.device, pickupKey: moon.privateKey }).catch(() => ({ keys: [] }));
  if (!got.keys.length) return { store, given: 0, keys: [] };
  const list = got.keys.map((k) => ({ key: k.key, at: k.at }));
  return { store: await new SealedBeside({ store, keys: list, name: store.name }).load(), given: list.length, keys: list };
}
