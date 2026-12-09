// amber-drop.js — something ambered for the devices of one person, left at her tide (26.11., mechanics; no card uses
//            it yet).
//
// Purpose:   every sharing point of a signer has a tide: hello/ takes what anyone leaves there, and nobody but the
//            signer reads it (join.js, group.js). A person is the signer of her own sharing point. So sending her
//            something = leaving it at her tide, ambered for her devices: the storage and whoever else can look into
//            the drop learn who sent it and how much, never what.
//              hello/<26>.ambered                              each wavelet, ambered with its own wavelet key (1-model/amber.js:
//                                                             the same wavelet as in an ambered sharing point, same name)
//              hello/(ambered)'t(…)!(u_…).chain.sign           the note, waveletmarked (y_) by the sending device; no name in
//                                                             its path (advance() moves what carries a person's name)
//                :chain!(q_ n_ t_ u_ y_…)@(Anna)'t(…)
//                :sharing-point.1^(Annas Pixel)!(q_… z_…)                          who sends
//                ((ambered <tideline>) (<26>) (<26>) {:sharing-point.1})'t(…)             the tideline – a chain of ((add) …) lines
//                                                                                  (1-model/tideline.js) – ambered with a key drawn for
//                                                                                  this drop; then the wavelets it is about
//                ((key <name>) (q_<her device>) (ambered <eph> <iv> <data>))'t(…)    that key for each device of hers (the
//                                                                                  line of a key note, amber-keys.js)
//            Whose devices: the description of her sharing point names the view knot of each signer device
//            (sharing-point.js); the sender checks its waveletmark against the signers she knows before she ambers anything.
//            First she sees, then she takes: waitingDrops() shows who it is from and whether she knows that device
//            (within/ of her tide); nothing of it is opened or copied before
//              acceptDrop  ↑  the wavelets go into her own sharing point – into an ambered one as they are, only their wavelet
//                             keys are ambered again there; the note moves to within/<account>/, the tide is empty again
//              quietDrop   ↓  note and wavelets move to quiet/<account>/, unopened; nothing is deleted (as with a hello)
//            AmberedDrop is a store like every other (write never over), so what shares a take to a sharing point
//            (4-save/share-take.js) leaves it at a tide unchanged; send() writes the note last: whoever finds it finds
//            its files.
// Depends:   1-model (ambered, crypto, wavelet, ids, wavelet-name), 2-storage (memory, layout), join.js, state.js
// Test:      tests/drop.test.mjs
// Limits:    a note ≈ 0.3 KB + 0.3 KB per device of hers + ≈ 0.4 KB per wavelet (measured: a take of 4 wavelets for one
//            device = 2.1 KB) · any number of wavelets per drop (29.11.) · names of wavelets and keys: 130 bit · a drop is open to
//            anyone: every note is read, each once (once.js; 29.11.: no count), only those waveletmarked by the device they name are shown, the
//            rest is counted as junk · the wavelets of a drop lie whole in memory until send() (as a take does) · a drop
//            opens only on the devices its note names: a device she adds later reads it after she accepted it into her
//            sharing point, not before · the sender cannot take it back once it lies there (a drop is write only) ·
//            accepting checks every wavelet before it takes one: up to 64 MiB are held meanwhile, beyond that the rest is
//            read twice.

import { newKey, keyText, keyBytes, keyName, amberWavelet, openFile, nameOf, amberBytes, openBytes, amberViewAll, openViewAll } from '../1-model/amber.js';
import { signed, checkWitness } from '../1-model/crypto.js';
import { readWavelet, headLine, defLine, waveletText } from '../1-model/wavelet.js';
import { newId, writeId, uOf, toBase32, fromBase32 } from '../1-model/ids.js';
import { timeLabel, buildName, readName } from '../1-model/wavelet-name.js';
import { ExistsError, MissingError } from '../2-storage/memory.js';
import { partsOf } from '../2-storage/layout.js';
import { readHello } from './join.js';
import { withState, accountFolder, nameOf as waveletOf } from './state.js';
import { limit } from '../1-model/limits.js';
import { tidelineText, readTideline } from '../1-model/tideline.js';
import { once } from '../2-storage/once.js';

// ambered bytes kept in memory between checking a drop and taking it: limit('drop.hold'), 64 MiB
const LABEL = 'sign tideline 1';
const TIDELINE = /^\(\(ambered ([0-9A-Z]+)\)((?: \([0-9A-Z]{26}\))*) \{:sharing-point\.1\}\)/;
const KEY = /^\(\(key ([0-9A-Z]{26})\) \((q_[0-9A-Z]+)\) \(ambered ([0-9A-Z]+ [0-9A-Z]+ [0-9A-Z]+)\)\)/;
const LAID = /^(?:(?:take|echo)\/[a-z~]+|chain)\/\d{4}\.\d{2}\/[^/]+$/; // where a strand or a chain lies in every sharing point (layout.js)
const enc = new TextEncoder(), dec = new TextDecoder();
const bytesOf = (text) => { // Base32 → bytes, as long as toBase32 made them
  const out = new Uint8Array(Math.floor((text.length * 5) / 8));
  let v = fromBase32(text);
  for (let i = out.length - 1; i >= 0; i--) { out[i] = Number(v & 255n); v >>= 8n; }
  return out;
};
const amberedPath = (name) => `hello/${name}.ambered`;
const isNote = (path) => path.startsWith('hello/') && path.endsWith('.chain.sign') && waveletOf(path).startsWith('(ambered)');

/**
 * The devices something for this sharing point is ambered for: its signers with a view knot. description: from
 * readDescription, after trusted() said its waveletmark is a known signer's. → [{ id (q_), viewKnot }]
 */
export const devicesOf = (description) => (description?.signers ?? []).filter((s) => s.viewKnot).map((s) => ({ id: s.id, viewKnot: s.viewKnot }));

/**
 * A drop on its way: a store to write into, then send(). tide: her tide as the sender reaches it (write into hello/) ·
 * to: [{ id (q_), viewKnot }] her devices (devicesOf) · from: { person: { id, label }, device: { id, label, key }, markKnot }.
 */
export class AmberedDrop {
  constructor({ tide, to, from, now = Date.now() }) {
    if (!to?.length) throw new Error('nobody to amber for: her description names no view knot');
    Object.assign(this, { tide, to, from, now });
    this.dropOnly = true;
    this.held = new Map(); // path → { bytes, wavelet, key, size }
    this.sent = null;
  }

  /** Amber one wavelet with a key of its own and leave it at the tide. Never over. */
  async write(path, bytes) {
    if (this.sent) throw new Error('this drop is on its way: a new one for more');
    if (this.held.has(path)) throw new ExistsError(path);
    const plain = typeof bytes === 'string' ? enc.encode(bytes) : bytes;
    const key = newKey(), ambered = await amberWavelet(plain, key), wavelet = await nameOf(ambered);
    await this.tide.write(amberedPath(wavelet), ambered).catch((e) => { if (!(e instanceof ExistsError)) throw e; });
    this.held.set(path, { bytes: plain, file: wavelet, key, size: plain.length });
  }

  /** What this drop holds so far (what lies at the tide cannot be listed or read by the sender). */
  async list(prefix = '') {
    return [...this.held.entries()].filter(([p]) => p.startsWith(prefix)).map(([path, f]) => ({ path, size: f.size })).sort((a, b) => (a.path < b.path ? -1 : 1));
  }
  async read(path) {
    const f = this.held.get(path);
    if (!f?.bytes) throw new MissingError(path);
    return f.bytes;
  }
  async remove(path) { throw new Error(`a drop is write only: ${path}`); }
  async move(path) { throw new Error(`a drop is write only: ${path}`); }

  /** The note, last: the tideline ambered with a key of this drop, that key for each of her devices. → its path in hello/ */
  async send() {
    if (this.sent) return this.sent;
    if (!this.held.size) throw new Error('an empty drop');
    const { person, device, markKnot } = this.from, time = timeLabel(this.now);
    const key = newKey(), name = await keyName(key);
    const tideline = { at: this.now, add: [...this.held.entries()].map(([path, f]) => [path, f.file, keyText(f.key), f.size]) }; // a tideline is a chain (1-model/tideline.js)
    const wavelets = [...new Set(tideline.add.map((a) => a[1]))].map((f) => ` (${f})`).join('');
    const rows = [`((ambered ${toBase32(await amberBytes(enc.encode(tidelineText(tideline)), key, LABEL))})${wavelets} {:sharing-point.1})'t(${time})`];
    for (const d of this.to) rows.push(`((key ${name}) (${d.id}) (ambered ${await amberViewAll(d.viewKnot, key)}))'t(${time})`);
    const id = newId({ q: device.id, n: person.id, now: this.now });
    const text = await signed(markKnot, waveletText(headLine('chain', { '!': writeId(id), '@': person.label, "'t": time }),
      [defLine('sharing-point.1', { hint: device.label, id: `${device.id} z_${device.key}` })], rows));
    this.sent = `hello/${buildName({ words: ['ambered'], time, u: uOf(id), kind: 'chain', ext: 'sign' })}`;
    await this.tide.write(this.sent, enc.encode(text));
    for (const f of this.held.values()) f.bytes = null; // the device keeps its own wavelets; this copy has gone
    return this.sent;
  }
}

/** What a note says without opening anything: who, which wavelets, for which devices. → null if it is no note. */
export function readNote(text) {
  try {
    const f = readWavelet(String(text)), d = f.defs.get('sharing-point.1');
    const m = TIDELINE.exec(f.rows[0]?.text ?? '');
    if (!m || !d?.id?.z) return null;
    return {
      from: { person: { id: f.head.id.n, label: f.head['@'] ?? '' }, device: { label: d.hint ?? '', id: d.id.q, key: d.id.z.slice(2) } },
      tideline: m[1], files: [...m[2].matchAll(/\(([0-9A-Z]{26})\)/g)].map((x) => x[1]), time: f.rows[0].time,
      keys: f.rows.slice(1).map((r) => KEY.exec(r.text)).filter(Boolean).map((k) => ({ name: k[1], to: k[2], ambered: k[3] })),
    };
  } catch { return null; }
}

/**
 * The devices she knows already: everyone within/ her tide (their hellos lie there since she took them in).
 * → { q_…: z_ } Limits: one listing of within/ and one read per hello.
 */
export async function knownDevices(store) {
  const out = {};
  for (const f of (await store.list('within/').catch(() => [])).filter((x) => x.path.endsWith('.chain.sign'))) {
    try { const { device } = readHello(dec.decode(await store.read(f.path))); out[device.id] = device.key; } catch { /* a join marker, a consent, a note: no device */ }
  }
  return out;
}

/**
 * Her side: the drops waiting at her tide, newest first. store: her tide as she reaches it · known: { q_: z_ }
 * (knownDevices) · device: this device's q_ (is it one the drop was ambered for?).
 * → [{ path, from, known (a device within her tide), mine (ambered for this device), files: n, bytes, time }], .junk = n
 */
export async function waitingDrops(store, { known = {}, device = null } = {}) {
  const listed = await store.list('hello/');
  const size = new Map(listed.map((f) => [f.path, f.size]));
  const notes = listed.map((f) => f.path).filter(isNote);
  const newest = notes.sort((a, b) => (readName(waveletOf(b))?.time ?? '').localeCompare(readName(waveletOf(a))?.time ?? '')); // every note, each read once (once.js, 29.11.)
  const out = [];
  for (const path of newest) {
    const n = await once(store, { path, size: size.get(path) }, async () => { const text = dec.decode(await store.read(path)), x = readNote(text); return x && (await checkWitness(x.from.device.key, text).catch(() => false)) ? x : null; });
    if (!n) continue; // only a note waveletmarked by the device it names can come from that device
    out.push({ path, from: n.from, known: known[n.from.device.id] === n.from.device.key, mine: n.keys.some((k) => k.to === device),
      files: n.files.length, bytes: n.files.reduce((sum, f) => sum + (size.get(amberedPath(f)) ?? 0), 0), time: n.time });
  }
  Object.defineProperty(out, 'junk', { value: notes.length - out.length }); // named like a note, but not one
  return out;
}

/** Open the note of a drop with this device's view knot. Reads the note only. → { from, files: [{ path, wavelet, key, size }] } */
export async function openDrop({ store, notePath, device, viewKnotPrivate }) {
  const text = dec.decode(await store.read(notePath)), n = readNote(text);
  if (!n || !(await checkWitness(n.from.device.key, text).catch(() => false))) throw new Error('not a drop waveletmarked by the device it names');
  const line = n.keys.find((k) => k.to === device);
  if (!line) throw new Error('this drop is not ambered for this device');
  const key = await openViewAll(viewKnotPrivate, line.ambered);
  if (await keyName(key) !== line.name) throw new Error('the key of this drop is not the one it names');
  const tideline = readTideline(dec.decode(await openBytes(bytesOf(n.tideline), key, LABEL)));
  if (!tideline) throw new Error('the drop holds no tideline');
  const wavelets = (tideline.add ?? []).map(([path, wavelet, k, size]) => ({ path, file: wavelet, key: keyBytes(k), size }));
  for (const f of wavelets) {
    if (!LAID.test(f.path) || f.path.includes('..') || !partsOf(f.path)) throw new Error(`a drop brings strands and chains, nothing else: ${f.path}`); // never sharing-point.sign, amber/, within/ …
    if (!n.files.includes(f.file)) throw new Error('the tideline names a file the note does not');
  }
  return { from: n.from, files: wavelets };
}

/**
 * ↑ She takes it. into: her own sharing point – a AmberedStore gets the ambered bytes as they are (their wavelet keys are
 * ambered again under her view all, nothing is opened), any other store gets them opened. A path she has already
 * stays as it is (never over). Then the note moves to within/<account of the sender>/ and the ambered wavelets leave the
 * tide. leave: the tide is not hers to clear (a group's tide she only reads): nothing moves there, note = null.
 * → { from, paths: [taken], had: [paths she had already], note }
 */
export async function acceptDrop({ store, notePath, device, viewKnotPrivate, into, leave = false }) {
  const { from, files: wavelets } = await openDrop({ store, notePath, device, viewKnotPrivate });
  const paths = [], had = [], held = new Map();
  let holding = 0;
  const checked = async (f) => { // the note is waveletmarked by her device, the tideline names each wavelet by its hash: so the bytes are hers
    const ambered = held.get(f.file) ?? await store.read(amberedPath(f.file));
    if (!held.has(f.file) && await nameOf(ambered) !== f.file) throw new Error(`not the file the sender ambered: ${f.path}`);
    return ambered;
  };
  const hold = limit('drop.hold');
  for (const f of wavelets) { // all of it is checked before any of it gets in: a drop comes whole or not at all
    const ambered = await checked(f);
    if (!held.has(f.file) && (holding += ambered.length) <= hold) held.set(f.file, ambered);
  }
  for (const f of wavelets) {
    const ambered = await checked(f); // held from the check, or read and checked once more (beyond 64 MiB)
    try {
      if (typeof into.put === 'function') { await into.ready(); if (into.files.has(f.path)) throw new ExistsError(f.path); await into.put(f.path, ambered, f.key, f.size, f.file); }
      else await into.write(f.path, await openFile(ambered, f.key));
      paths.push(f.path);
    } catch (e) { if (!(e instanceof ExistsError)) throw e; had.push(f.path); }
  }
  if (leave) return { from, paths, had, note: null }; // a tide she only reads (a group's, 28.11.): the note stays, her device remembers it
  const note = `within/${accountFolder(from.person)}/${withState(waveletOf(notePath), 'within')}`;
  await store.move(notePath, note);
  for (const wavelet of new Set(wavelets.map((f) => f.file))) await store.remove(amberedPath(wavelet)).catch(() => {});
  return { from, paths, had, note };
}

/** ↓ Not now: the note and the wavelets it names move to quiet/<account of the sender>/, unopened. → [new paths] */
export async function quietDrop({ store, notePath }) {
  const n = readNote(dec.decode(await store.read(notePath)));
  if (!n) throw new Error('not a note of a drop');
  const folder = `quiet/${accountFolder(n.from.person)}/`, moved = [];
  for (const wavelet of n.files) {
    try { await store.move(amberedPath(wavelet), `${folder}${wavelet}.ambered`); moved.push(`${folder}${wavelet}.ambered`); } catch (e) { if (!(e instanceof MissingError || e instanceof ExistsError)) throw e; }
  }
  await store.move(notePath, `${folder}${withState(waveletOf(notePath), 'quiet')}`);
  return [...moved, `${folder}${withState(waveletOf(notePath), 'quiet')}`];
}
