// group-points.js — a group holds sharing points: where each of its people receives (29.11., user: "einzelne dürfen
//            ihre sharing points in eine Gruppe hinzufügen, und dann kann direkt dorthin gesendet werden – es taucht bei
//            der Person direkt in ihrem gewählten sharing point auf, der zu der Gruppe gehört · können auch mehrere
//            sharing points der Person sein · einschalten kann, wer Zugang dazu hat, also über + die nötigen Daten
//            einfügen kann").
//
// Purpose:   a group shows who is in it (hello/, swarm); whom I give to is mine to choose, person by person. Until now a
//            drop for one person lay at the group's tide and waited there. Now each person names, in the group, the
//            sharing points she receives in for it – one or several – and a drop goes straight into one of them:
//              hello/(sharing-point)'t(…)!(u_…).chain.sign      one entry, waveletmarked (y_) by the device that added it
//                :chain!(q_ n_ t_ u_ y_…)@(Lena)'t(…)
//                :sharing-point.1^(Lenas Pixel)!(q_… z_…)                         who added it
//                ((point <base32 of { for, label, drop, devices, gone }>) {:sharing-point.1})'t(…)
//              for       whose it is: { id (n_), label } – the person it is delivered to (not always who added it:
//                        whoever can type its access data in with + may add it, e.g. a distributor her cinemas)
//              label     its name as the group sees it
//              drop      how to put something in, never how to read it: a list entry the app opens like any other
//                        ({ label, path, key? }: a drop link of a Nextcloud folder, a gateway path with a grant "a")
//              devices   whose devices a drop is ambered for: [{ id (q_), viewKnot }] (her description's signers)
//              gone      true: taken out again (the newest entry of a point counts; nothing is deleted)
//            Everyone in the group reads the entries (they lie where the hellos lie); what they learn is the way IN.
//            The drop itself is amber-drop.js: ambered for her devices, the storage and the others learn that
//            something came and how much, never what. On her side, a drop from a device she knows (within one of
//            her groups) is taken into that sharing point by itself – it "appears there"; from a device she does not
//            know it waits, as before (takeKnown).
// Depends:   1-model (crypto, wavelet, ids, wavelet-name), amber-drop.js
// Test:      tests/drop.test.mjs ("a group holds sharing points …")
// Limits:    every entry read (29.11., no count) · an entry ≈ 0.6 KB + 0.1 KB per device · a point per (person, path):
//            the newest entry wins · several points of one person: a drop goes to each (she chose them all for this
//            group) · whoever reads the group can drop into her point (that is what the entry is for); a drop link
//            that stops working = the bubble shakes, the line says "not reachable" · a cinema server as a point gets
//            a KDM, not a drop (1-model/kdm.js) – its entry names its certificate in devices: [{ cert }].

import { signed, checkWitness } from '../1-model/crypto.js';
import { readWavelet, headLine, defLine, waveletText } from '../1-model/wavelet.js';
import { newId, writeId, uOf, toBase32, fromBase32 } from '../1-model/ids.js';
import { timeLabel, buildName, readName } from '../1-model/wavelet-name.js';
import { nameOf as waveletOf } from './state.js';
import { AmberedDrop, waitingDrops, acceptDrop } from './amber-drop.js';

const enc = new TextEncoder(), dec = new TextDecoder();
const ROW = /^\(\(point ([0-9A-Z]+)\) \{:sharing-point\.1\}\)/;
const isEntry = (path) => path.startsWith('hello/') && path.endsWith('.chain.sign') && waveletOf(path).startsWith('(sharing-point)');
const packed = (obj) => { const bytes = enc.encode(JSON.stringify(obj)); return `${bytes.length.toString(36).toUpperCase()}Z${toBase32(bytes)}`; };
const unpacked = (text) => {
  const at = text.indexOf('Z'), n = parseInt(text.slice(0, at), 36), out = new Uint8Array(n);
  let v = fromBase32(text.slice(at + 1));
  for (let i = n - 1; i >= 0; i--) { out[i] = Number(v & 255n); v >>= 8n; }
  return JSON.parse(dec.decode(out));
};

/**
 * Add (or take out: gone) a sharing point to a group. group: the group's store (its hello/ takes what anyone leaves) ·
 * point: { for: { id, label }, label, drop: { label, path, key? }, devices: [{ id, viewKnot }] | [{ cert }] } ·
 * by: { device: { id, label, key }, markKnot, person: { id, label } } → the entry's path
 */
export async function addPoint({ group, point, by, gone = false, now = Date.now() }) {
  if (!point?.for?.id || !point.drop?.path) throw new Error('a point needs whose it is (for) and how to put something in (drop)');
  if (!gone && !point.devices?.length) throw new Error('a point needs whose devices a drop is ambered for');
  const time = timeLabel(now), id = newId({ q: by.device.id, n: by.person.id, now });
  const body = { for: { id: point.for.id, label: point.for.label ?? '' }, label: point.label ?? point.drop.label ?? '', drop: { label: point.drop.label ?? '', path: point.drop.path, ...(point.drop.key ? { key: point.drop.key } : {}) }, devices: gone ? [] : point.devices, ...(gone ? { gone: true } : {}) };
  const text = await signed(by.markKnot, waveletText(headLine('chain', { '!': writeId(id), '@': by.person.label, "'t": time }),
    [defLine('sharing-point.1', { hint: by.device.label, id: `${by.device.id} z_${by.device.key}` })], [`((point ${packed(body)}) {:sharing-point.1})'t(${time})`]));
  const path = `hello/${buildName({ words: ['sharing-point'], time, u: uOf(id), kind: 'chain', ext: 'sign' })}`;
  await group.write(path, enc.encode(text));
  return path;
}

/** One entry's text → { for, label, drop, devices, gone, by: { id, key }, time } or null (not an entry). */
export function readEntry(text) {
  try {
    const f = readWavelet(String(text)), d = f.defs.get('sharing-point.1'), m = ROW.exec(f.rows[0]?.text ?? '');
    if (!m || !d?.id?.z) return null;
    return { ...unpacked(m[1]), by: { id: d.id.q, key: d.id.z.slice(2), label: d.hint ?? '', person: { id: f.head.id?.n ?? null, label: f.head['@'] ?? '' } }, time: f.rows[0].time };
  } catch { return null; }
}

/**
 * The sharing points a group holds, newest entry per (person, path); only entries waveletmarked by the device they name.
 * → [{ for, label, drop, devices, by, time, entry }] (gone ones left out), .junk = how many could not be read
 */
export async function pointsIn(group) {
  const paths = (await group.list('hello/').catch(() => [])).map((f) => f.path).filter(isEntry)
    .sort((a, b) => (readName(waveletOf(b))?.time ?? '').localeCompare(readName(waveletOf(a))?.time ?? '')); // every entry (29.11., no count)
  const seen = new Map(); let junk = 0;
  for (const path of paths) {
    const text = dec.decode(await group.read(path).catch(() => new Uint8Array()));
    const e = readEntry(text);
    if (!e || !(await checkWitness(e.by.key, text).catch(() => false))) { junk++; continue; }
    const k = `${e.for.id} ${e.drop.path}`;
    if (!seen.has(k)) seen.set(k, { ...e, entry: path }); // newest first: the first one counts
  }
  const out = [...seen.values()].filter((e) => !e.gone);
  Object.defineProperty(out, 'junk', { value: junk });
  return out;
}

/** Her points in this group: person id → [point]. */
export const pointsOf = (points) => points.reduce((m, p) => m.set(p.for.id, [...(m.get(p.for.id) ?? []), p]), new Map());

/**
 * A drop straight into one of her points. open(drop) → a store that writes into that sharing point (the app opens the
 * list entry; it may only put things in) · from: { person, device, markKnot }. → AmberedDrop (write wavelets, then send())
 */
export async function dropInto(point, { open, from, now = Date.now() }) {
  const devices = (point.devices ?? []).filter((d) => d.id && d.viewKnot);
  if (!devices.length) throw new Error('this point names no device to amber for (a cinema server gets a KDM instead)');
  const tide = await open(point.drop);
  if (!tide) throw new Error(`${point.label}: not reachable`);
  return new AmberedDrop({ tide, to: devices, from, now });
}

/**
 * Her side: drops waiting in one of her sharing points; those from a device she knows are taken into it by themselves,
 * the others wait (as before). store: that sharing point · known: { q_: z_ } of the devices within her groups.
 * → { taken: [path], waiting: n }
 */
export async function takeKnown({ store, known, device, viewKnotPrivate, into = store }) {
  const drops = await waitingDrops(store, { known, device });
  const taken = [];
  for (const d of drops) {
    if (!d.known || !d.mine) continue;
    await acceptDrop({ store, notePath: d.path, device, viewKnotPrivate, into });
    taken.push(d.path);
  }
  return { taken, waiting: drops.length - taken.length };
}
