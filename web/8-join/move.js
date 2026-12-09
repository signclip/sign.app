// move.js — a person's own sharing point goes to another location (28.11., user: "wie was und von nach wie beim sharing
//            point geordnet", "bestätigt von jedem individuell oder im Hintergrund und die App erkennt es").
//
// Purpose:   the moon tells each device of a person where her sharing point goes – with the sharing line of SCHEMA G4a:
//              {} {:sharing-point.1} {:sharing-point.2} (always)   from her location to the new one, everything
//            (ask) instead of (always) = she confirms it herself. The sharing line, both locations and the access to the new
//            one (a grant for this device's line knot) are ambered for the device's view knot and laid in join/ as
//              join/(join u_<her hello> sharing-point to<8>)…chain.sign   ·   ((sharing-point) (u_…) (ambered …))
//            to<8>: the first 8 signs of the new path's hash – so the moon knows a note for this location is there,
//            and nobody reading join/ learns the path.
//            waveletmarked by the moon (a signer), like the quiet note. join/ is readable through its link: outside the amber
//            stands only the u_ of her hello. Her device (share-group.js followJoins) takes the new sharing point and,
//            with (always), connects the two – the copy runs in the background (2-storage/upkeep.js); with (ask) it
//            waits as a card until she taps it.
//            Where a person lies is never shown in the app: project.json "accounts" says where accounts go (all, or
//            one person), the moon's device writes the notes by itself (moveTarget, movesFor).
//            When everything is over (the rule old → new ran and copied nothing more), her device asks for the old
//            location to go quiet – like a remove request (remove-request.js), dropped into the tide's hello/:
//              hello/(quiet sharing-point)@(Name)…chain.sign   ·   :sharing-point.1=(…) · {:sharing-point.1} (quiet)
//            waveletmarked by her device; the moon honours it when the waveletmark is one of her devices (askQuiet, quietAsks).
// Depends:   join.js (readHello, devicesOf), grant.js, 1-model (wavelet, ids, crypto, wavelet-name), 2-storage/sharing-line.js
// Test:      tests/move.test.mjs
// Limits:    one note per device: a note for a new location replaces the earlier one · into a Nextcloud: one new login
//            password for her account per move, one app password per device · the 20 newest notes for a device are
//            read · a target is a bucket (a gateway of project.json "gateways") or the project's Nextcloud ("nextcloud").

import { readWavelet, headLine, defLine, waveletText } from '../1-model/wavelet.js';
import { newId, writeId, uOf, newSource } from '../1-model/ids.js';
import { signed, amber, unamber, checkWitness } from '../1-model/crypto.js';
import { timeLabel, buildName, readName } from '../1-model/wavelet-name.js';
import { writeSharingLine, readSharingLine } from '../2-storage/sharing-line.js';
import { nameOf } from './state.js';
import { readHello, devicesOf } from './join.js';
import { makeGrant } from './grant.js';
import { givenGrant } from './fjord.js';
import { hashBytes } from '../1-model/hash.js';

const enc = new TextEncoder(), dec = new TextDecoder();
export const MARK_WORD = 'sharing-point'; // the third word of the note's name: (join u_… sharing-point)

/**
 * Where the accounts go (project.json "accounts"): a text = everyone, an object = by person ({ "n_lena": …, "*": … }).
 * A value is "nextcloud" or a gateway (https://gateway.<domain>). → the location for this user, or null (stay)
 */
export function moveTarget(accounts, user) {
  if (!accounts) return null;
  if (typeof accounts === 'string') return accounts;
  return accounts[String(user).toLowerCase()] ?? accounts[user] ?? accounts['*'] ?? null;
}

/** "https://gateway-b.<domain> (ask)" → { target, mark }: the mark after the location, (always) when none is written. */
export function moveAim(aim) {
  const text = String(aim ?? '').trim();
  return { target: text.replace(/\s*\((ask|always)\)\s*$/, ''), mark: /\(ask\)\s*$/.test(text) ? 'ask' : 'always' };
}

/**
 * Moon: the note for one device. helloPath: the device's hello (within/…) · from: { label, path } her location now ·
 * to: { label, path, id } · secret: what opens the new location (as in hello back: JSON) · mark: 'always' | 'ask'.
 * → the path in join/
 */
export async function moveNote({ store, helloPath, from, to, secret, mark = 'always', signer, now = Date.now() }) {
  if (!['always', 'ask'].includes(mark)) throw new Error(`a move is always or ask, not ${mark}`);
  const ask = readHello(dec.decode(await store.read(helloPath))), u = readName(nameOf(helloPath))?.u;
  if (!u) throw new Error('the hello has no u_');
  const payload = [secret,
    defLine('sharing-point.1', { hint: from.label, path: from.path }),
    defLine('sharing-point.2', { hint: to.label, path: to.path, id: to.id }),
    writeSharingLine({ what: [], from: 1, to: 2, marks: [mark] })].join('\n');
  const at = timeLabel(now), id = newId({ q: signer.device, n: signer.person.id, now }), to8 = await locationWord(to.path);
  const text = await signed(signer.markKnot, waveletText(headLine('chain', { '!': writeId(id), '@': signer.person.label, "'t": at }), [],
    [`((${MARK_WORD}) (${u}) (ambered ${await amber(ask.viewKnot, payload)}))'t(${at})`]));
  const path = `join/${buildName({ words: ['join', u, MARK_WORD, to8], time: at, u: uOf(id), kind: 'chain', ext: 'sign' })}`;
  const before = await notesFor(store, u);
  await store.write(path, enc.encode(text));
  for (const old of before) await store.remove?.(old).catch(() => {}); // a later note replaces the earlier one: one note per device
  return path;
}

/** A location as one word for the note's name: 'to' + 8 signs of its hash (nothing of the path readable). */
const locationWord = async (path) => `to${String(await hashBytes(enc.encode(String(path)))).replace(/[^0-9a-z]/gi, '').slice(0, 8).toLowerCase()}`;

/** The notes in join/ for the device whose hello is u (newest last). */
const notesFor = async (store, u) => (await store.list('join/')).map((f) => f.path)
  .filter((p) => { const n = readName(nameOf(p)); return n?.words?.includes(u) && n.words.includes(MARK_WORD); })
  .sort(); // one note per device (moveNote takes the earlier away); more only when that failed

/**
 * Device: the newest note for it, waveletmarked by a trusted signer (signers: { q_: z_ }), opened with its view knot.
 * → { path, from: { label, path }, to: { label, path, id }, secret, mark } or null
 */
export async function movedFor(store, u, { viewKnotPrivate, signers }) {
  if (!u || !signers) return null;
  for (const p of (await notesFor(store, u)).slice(-20).reverse()) {
    try {
      const text = dec.decode(await store.read(p)), f = readWavelet(text), by = f.head.id.q;
      if (!signers[by] || !(await checkWitness(signers[by], text))) continue;
      const m = new RegExp(`^\\(\\(${MARK_WORD}\\) \\(${u}\\) \\(ambered ([0-9A-Z]+ [0-9A-Z]+ [0-9A-Z]+)\\)\\)`).exec(f.rows[0]?.text ?? '');
      if (!m) continue;
      const [secret, ...rest] = (await unamber(viewKnotPrivate, m[1])).split('\n');
      const defs = readWavelet([':chain', ...rest.filter((l) => l.startsWith(':'))].join('\n')).defs;
      const rel = readSharingLine(rest.find((l) => l.startsWith('{')) ?? '');
      const one = defs.get('sharing-point.1'), two = defs.get('sharing-point.2');
      if (!rel || rel.from !== 1 || rel.to !== 2 || !two?.path) continue;
      return { path: p, from: { label: one?.hint ?? '', path: one?.path ?? '' }, to: { label: two.hint ?? '', path: two.path, id: two.id?.q ?? newSource() }, secret, mark: rel.marks.includes('ask') ? 'ask' : 'always' };
    } catch { /* not readable, not for me: says nothing */ }
  }
  return null;
}

/**
 * Moon: notes for every device of one person whose location is to change. tide: where her hellos lie (within/) ·
 * user: n_… · from: { label, path } · gateway: the new object storage · mark · signer. A device that already has a
 * note for this location gets none again; a device without a line knot (older than 21.11.) cannot use a grant.
 * → how many notes were written
 */
export async function movesFor({ tide, user, label = '', from, gateway = null, into = null, mark = 'always', signer, whole = null, now = Date.now() }) {
  // the new location: a bucket (gateway – a grant per device) or another location (into: { path, secret(ask, id) }, e.g. a
  // Nextcloud – an app password per device, welcome.js nextcloudPlace/deviceAccess)
  const prefix = `${String(user).toLowerCase()}/Sign/`, path = into?.path ?? `${String(gateway).replace(/\/$/, '')}/s3/${prefix}`;
  let written = 0;
  for (const d of await devicesOf(tide, user)) {
    const u = readName(nameOf(d.helloPath))?.u;
    const ask = readHello(dec.decode(await tide.read(d.helloPath)));
    if (!u || (!into && !ask.lineKnot)) continue; // a grant needs the device's line knot (since 21.11.)
    if (await sameTarget(tide, u, path)) continue; // this device has its note for this location already
    const to = { label: label || ask.person.label, path, id: newSource() };
    const secret = into ? await into.secret(ask, to.id)
      : JSON.stringify({ user: String(user).toLowerCase(), grants: { [to.id]: whole ? await givenGrant({ whole, signer, device: ask.device, lineKnot: ask.lineKnot, prefix, now }) : await makeGrant({ signer, device: ask.device, lineKnot: ask.lineKnot, prefix, now }) } }); // through the moon's g (29.11.)
    await moveNote({ store: tide, helloPath: d.helloPath, from, to, secret, mark, signer, now });
    written += 1;
  }
  return written;
}

/** Moon: do all devices of hers have their note for this location already? (then nothing new has to be made for her) */
export async function allMoved(tide, user, path) {
  for (const d of await devicesOf(tide, user)) { const u = readName(nameOf(d.helloPath))?.u; if (u && !(await sameTarget(tide, u, path))) return false; }
  return true;
}

/**
 * Moon: the bucket a person was moved to (29.11., several buckets): the newest move note of any of her devices whose
 * hash word belongs to one of the gateways. → that gateway, or null (never moved: she lies where she came in)
 */
export async function movedTo(tide, user, gateways) {
  const words = new Map(await Promise.all((gateways ?? []).map(async (g) => [await locationWord(`${String(g).replace(/\/$/, '')}/s3/${String(user).toLowerCase()}/Sign/`), g])));
  let best = null;
  for (const d of await devicesOf(tide, user).catch(() => [])) {
    const u = readName(nameOf(d.helloPath))?.u;
    for (const p of u ? await notesFor(tide, u) : []) {
      const n = readName(nameOf(p)), g = n?.words?.map((w) => words.get(w)).find(Boolean);
      if (g && (!best || n.time > best.time)) best = { time: n.time, g };
    }
  }
  return best?.g ?? null;
}

/** Was a note for this location written for this device already? (the hash word in the name, see locationWord) */
async function sameTarget(tide, u, path) {
  const w = await locationWord(path);
  return (await notesFor(tide, u)).some((p) => readName(nameOf(p))?.words?.includes(w));
}

/** Device: everything is over – the old location may go quiet. from: { label, path } · → path in hello/ */
export async function askQuiet({ store, from, device, person, markKnot, now = Date.now() }) {
  const id = newId({ q: device, n: person.id, now }), at = timeLabel(now);
  const text = await signed(markKnot, waveletText(headLine('chain', { '!': writeId(id), '@': person.label, "'t": at }),
    [defLine('sharing-point.1', { hint: from.label, path: from.path })], [`{:sharing-point.1} (quiet)'t(${at})`]));
  const path = `hello/${buildName({ words: ['quiet', MARK_WORD], person: person.label, time: at, u: uOf(id), kind: 'chain', ext: 'sign' })}`;
  await store.write(path, enc.encode(text));
  return path;
}

/**
 * Moon: the asks in hello/ for an old location to go quiet, each checked against the devices of the person who
 * asks (her hellos in within/ – only one of her own devices may ask). → [{ path, user, from: { label, path } }]
 */
export async function quietAsks(tide) {
  const out = [];
  for (const f of await tide.list('hello/').catch(() => [])) {
    const n = readName(nameOf(f.path));
    if (!n?.words?.includes('quiet') || !n.words.includes(MARK_WORD)) continue;
    try {
      const text = dec.decode(await tide.read(f.path)), wavelet = readWavelet(text), user = String(wavelet.head.id.n ?? '').toLowerCase();
      const one = wavelet.defs.get('sharing-point.1');
      if (!user || !one?.path || !/^\{:sharing-point\.1\} \(quiet\)/.test(wavelet.rows[0]?.text ?? '')) continue;
      const keys = (await devicesOf(tide, user)).filter((d) => d.device?.id === wavelet.head.id.q).map((d) => d.device.key);
      if (!keys.length || !(await checkWitness(keys[0], text))) continue; // not waveletmarked by one of her devices: says nothing
      out.push({ path: f.path, user, from: { label: one.hint ?? '', path: one.path } });
    } catch { /* not readable: says nothing */ }
  }
  return out;
}
