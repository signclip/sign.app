// key-for.js — the moons of a tide, and a view all given to them by a person, with her consent (27.11., user).
//
// Purpose:   end to end means the moon and every server see sizes and months only. For what needs reading — building
//            the index of an ambered sharing point on a server, counting for atlas, helping after a lost device — a
//            person can give her view all to the moons: her device writes it as one more holder line in her key note
//            (2-storage/amber-keys.js), like her own devices and the paper (01.12., user: „der Schlüssel für den moon
//            ist eine Schlüssel-Notiz“ – one form for every holder, no wavelet of its own):
//              amber/knot/(key)'t(…)!(u_…).chain.sign   ((key <name>) (q_<moon device>) (ambered …))'t(<since>)
//            ambered for the moon's view knot (crypto.js amber: ECDH P-256 + AES-GCM), the note waveletmarked (y_) by her
//            device as a signer of her sharing point. Taking it back: the note goes – but a key once opened is known;
//            to really end it she renews her key (renewKey) and the moon keeps only what it could open before.
//            Whom she gives it to, and who opens (30.11., user: „das Gerät gibt den Schlüssel an den moon, atlas
//            öffnet ihn“; the view knot stands in the description of the tide – „jeder Speicher hat seine eigene tide
//            und damit seine eigene Beschreibung mit eigenen moons“):
//              moonsOf      the moons of a tide: every device its description (sharing-point.sign, the copy in join/)
//                           names with a view knot – the moon's phone, a second one, a device without a person that
//                           computes for atlas. Believed only when a signer the project trusts ambered that description
//                           (project.json's tidemarks and whoever they certified): the storage or a link cannot add a reader.
//              nameMoon     the moon's device writes such a line: a new version of the description, the copy in join/ anew
//              giveToMoons  her device, when her ambered sharing point is also consented (←): one key note for the moons
//                           that lack her newest key
//              takeBackAll  consent taken back: the notes this device wrote for the moons go
//              openGiven    a moon reads her sharing point: the key lines for its device open it ambered
//            A moon gets the view all of her own sharing point – all of it, as her consent says. What one person may
//            see of it is a view instead (amber-keys.js giveView): a key of its own that names chosen files.
// Depends:   2-storage (amber-keys, sharing-point, signer, amber-beside, layout)
// Test:      tests/e2e-on.test.mjs
// Limits:    a moon added later reads nothing until her device has run once more (it gives at every load) · a moon
//            taken out of the description keeps what it opened: to end it she renews her key (↑) · ≤ MOONS = 12 moons
//            per tide are given to (a description that names more: the first 12, said in the result) ·
//            one note ≈ 0.3 KB + 324 B per moon (amber-keys.js) · the moon's view knot must be one that stays (kept
//            in the Keystore of the moon device; a gateway service: its key wavelet) – a new view knot opens nothing
//            given before, until her device runs again and gives to the new line in the description · the signers
//            openGiven believes are those her sharing point's own description names (a moon has no other list of her
//            devices): a note waveletmarked by another key counts for nothing.

import { giveKeys, openKeys } from '../2-storage/amber-keys.js';
import { readDescription, signerKeys, trusted } from '../2-storage/sharing-point.js';
import { newVersion } from '../2-storage/signer.js';
import { AmberedBeside } from '../2-storage/amber-beside.js';
import { SELF } from '../2-storage/layout.js';

export const MOONS = 12;

const enc = new TextEncoder(), dec = new TextDecoder();

/**
 * The moons of a tide. text: its sharing-point.sign · signers: { q_: key } the project trusts (project.json's tidemarks
 * and whoever they certified, 8-join/signers.js trustedSigners); null = the description's own signers (a project
 * that names no tidemark). → [{ id, label, viewKnot }], none when the description is not waveletmarked by one of them.
 */
export async function moonsOf(text, signers = null) {
  let d;
  try { d = readDescription(text); } catch { return []; }
  const by = signers ?? signerKeys(d);
  if (!Object.keys(by ?? {}).length || !(await trusted(text, by))) return [];
  return d.signers.filter((x) => x.viewKnot).map((x) => ({ id: x.id, label: x.label, viewKnot: x.viewKnot }));
}

/**
 * The moon's device names a device in the tide's description with its view knot (itself; a second device; a device
 * without a person that computes for atlas). store: the tide's folder (the moon's own, written) · signer: { device,
 * markKnot, label } · moon: { id (q_), key (z without z_), viewKnot, label }. The copy in join/ – what every device
 * reads through the tide's link – is written anew. → true when the description changed
 */
export async function nameMoon({ store, signer, moon, now = Date.now(), time }) {
  const old = readDescription(dec.decode(await store.read(SELF)));
  const had = old.signers.find((x) => x.id === moon.id);
  if (had?.viewKnot === moon.viewKnot && had.key === moon.key) return false;
  const signers = had ? old.signers.map((x) => (x.id === moon.id ? { ...x, key: moon.key, viewKnot: moon.viewKnot } : x)) : [...old.signers, { label: moon.label, id: moon.id, key: moon.key, viewKnot: moon.viewKnot }];
  const { text } = await newVersion({ store, signer, change: { signers }, now, time });
  await store.remove(`join/${SELF}`).catch(() => {});
  await store.write(`join/${SELF}`, enc.encode(text));
  return true;
}

/**
 * Her device: her view all for every moon of the tide (her sharing point is ambered, she signs it and consented).
 * store: the backing store of her sharing point · key, name, at: her newest view all · moons: moonsOf() · signer: her
 * device { person: { id }, device (q_), markKnot } · given: { viewKnot 26: { name, paths } } what this device gave before
 * (kept on the device) – the same key again writes nothing, a newer key one note more (the note before stays: a service
 * keeps no key between starts and needs it for what that key ambered). → { given: the record to keep, wrote: moons given to now, more: moons beyond MOONS that got nothing }
 */
export async function giveToMoons({ store, key, name, at = null, moons, signer, given = {}, now = Date.now() }) {
  const out = { ...given };
  const lack = moons.slice(0, MOONS).filter((m) => out[m.viewKnot.slice(0, 26)]?.name !== name);
  if (lack.length) {
    const { path } = await giveKeys({ store, signer, keys: [{ key, at: at ?? now }], devices: lack.map((m) => ({ id: m.id, viewKnot: m.viewKnot })), now });
    for (const m of lack) { const id = m.viewKnot.slice(0, 26); out[id] = { name, paths: [...(out[id]?.paths ?? []), path] }; }
  }
  return { given: out, wrote: lack.length, more: Math.max(0, moons.length - MOONS) };
}

/** Her device: consent taken back – the notes this device wrote for the moons go (who opened one already knows that key). → moons taken back */
export async function takeBackAll({ store, given = {} }) {
  for (const path of new Set(Object.values(given).flatMap((g) => g.paths ?? []))) await store.remove(path).catch(() => {}); // not there: gone already
  return Object.keys(given).length;
}

/**
 * A sharing point as a moon reads it: every key line for its device there opens it ambered (join and description stay
 * in the open, amber-beside.js); none = the store as it lies – readable content, or ambered and closed to this reader.
 * moon: { device (q_), privateKey (its view knot), dolphins?: [key] the dolphins this device keeps (11.12.: a tide that
 * names the moon's dolphin gets one line for it from each person – a moon's phone that comes later reads with it, and
 * nobody's device has to run again) } · signers: { q_: z_ } whose notes count (default: the signers her
 * sharing point's description names). → { store, given: keys taken, keys: [{ key, at }] oldest first }
 */
export async function openGiven(store, moon, { signers = null } = {}) {
  if (!moon?.device || !moon?.privateKey) return { store, given: 0, keys: [] };
  let by = signers;
  if (!by) {
    try { const text = dec.decode(await store.read(SELF)), d = readDescription(text); by = signerKeys(d); if (!(await trusted(text, by))) by = null; } catch { by = null; }
  }
  if (!by || !Object.keys(by).length) return { store, given: 0, keys: [] };
  const got = await openKeys({ store, signers: by, device: moon.device, viewKnotPrivate: moon.privateKey, dolphins: moon.dolphins ?? [] }).catch(() => ({ keys: [] }));
  if (!got.keys.length) return { store, given: 0, keys: [] };
  const list = got.keys.map((k) => ({ key: k.key, at: k.at }));
  return { store: await new AmberedBeside({ store, keys: list, name: store.name }).load(), given: list.length, keys: list };
}
