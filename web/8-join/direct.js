// direct.js — two devices agree on a direct connection through a sharing point they both read (30.11., user: „Direct
//            Connection … aus group, someone“).
//
// Purpose:   a WebRTC connection needs one offer and one answer (SDP) to pass between the two before anything goes
//            directly. They pass as small notes at the tide of a group both are in – where her hello lies, and where
//            her view knot (from her hello) ambers them:
//              hello/direct.<her q_>.<ms base36>.<random>.direct      ambered for her view knot (1-model/crypto.js
//                                                                    amber); inside { body, sig }: body = { v, kind,
//                                                                    session, sdp, group, at, from: { person,
//                                                                    device: { id, key, label } } }, sig = the
//                                                                    sending device's key over body
//            from.viewKnot: the sender's view knot, so the answer can be ambered for her without her hello.
//            kind: 'offer' (asks) · 'answer' (yes) · 'bye' (no, or gone). Only her devices open it; the storage and the
//            others in the group learn that a note for her device lies there and when, never what or from whom.
//            Read: notesFor() lists hello/direct.<my q_>.*, skips what is older than EXPIRE_MS or was read before,
//            opens, checks the signature against the mark knot the note names – and, when known is given, that this
//            device is the one the group knows by that id (its hello or swarm). A note that fails is junk, not shown.
//            Once one connection stands, a third device's notes go through it (1-model/direct-wire.js relay), not here.
// Depends:   1-model/crypto.js (amber, unamber, sign, verify)
// Test:      tests/direct.test.mjs
// Limits:    a note ≈ 4–9 KB (an SDP with video, ambered in base32) · EXPIRE_MS = 2 min: a call not answered by then is
//            gone · notes are never removed (a drop link cannot remove; ≈ 10 KB per call stays in hello/) · finding a
//            note takes one listing of hello/ per look (9-ui/direct.js: every 2 s while a call waits, every 15 s while a
//            group I am in is known) · an ambered note cannot be taken back once written.

import { amber, unamber, sign, verify } from '../1-model/crypto.js';

export const FOLDER = 'hello/', EXPIRE_MS = 120_000, KINDS = ['offer', 'answer', 'bye'];
const enc = new TextEncoder(), dec = new TextDecoder();
const rand = () => [...globalThis.crypto.getRandomValues(new Uint8Array(8))].map((b) => b.toString(36).padStart(2, '0')).join('').slice(0, 12);
const safe = (id) => String(id).replace(/[^A-Za-z0-9_]/g, '');
/** Where a note for this device lies. */
export const prefixFor = (device) => `${FOLDER}direct.${safe(device)}.`;
/** When a note was written, from its name. */
export const timeOfPath = (path) => { const m = /\.([0-9a-z]+)\.[0-9a-z]+\.direct$/.exec(path); return m ? parseInt(m[1], 36) : 0; };

/**
 * A note for her device. to: { id (q_), viewKnot } · from: { person: { id, label }, device: { id, key, label }, markKnot }
 * · kind · session (one id per connection, both sides use it) · sdp · group (its label, so she knows where it came from)
 * → { path, text }
 */
export async function directNote({ to, from, kind, session, sdp = '', group = '', now = Date.now() }) {
  if (!to?.viewKnot) throw new Error('her hello names no view knot');
  if (!KINDS.includes(kind)) throw new Error(`not a kind: ${kind}`);
  const body = JSON.stringify({ v: 1, kind, session, sdp, group, at: now, from: { person: { id: from.person?.id ?? null, label: from.person?.label ?? '' }, device: { id: from.device.id, key: from.device.key, label: from.device.label ?? '' }, viewKnot: from.viewKnot ?? null } }); // viewKnot: so she can answer without having read my hello
  const sig = await sign(from.markKnot.privateKey ?? from.markKnot, body);
  return { path: `${prefixFor(to.id)}${now.toString(36)}.${rand()}.direct`, text: await amber(to.viewKnot, JSON.stringify({ body, sig })) };
}

/** Leave it where she reads (the group's own side, or its drop). → its path */
export async function sendNote(store, note) {
  await store.write(note.path, enc.encode(note.text));
  return note.path;
}

/** Open one note's text with this device's view knot and check it. → the body, or null when it is not one */
export async function openNote(text, viewKnotPrivate) {
  try {
    const { body, sig } = JSON.parse(await unamber(viewKnotPrivate, text));
    const b = JSON.parse(body);
    if (b?.v !== 1 || !KINDS.includes(b.kind) || !b.from?.device?.key) return null;
    return (await verify(b.from.device.key, body, sig)) ? b : null;
  } catch { return null; }
}

/**
 * The notes for this device, newest last. stores: where to look (a group's read sides) · seen: paths read before (kept
 * by the caller) · known: Map device id → mark knot (her hello), or null = any device that signed what it names.
 * → [{ path, kind, session, sdp, group, at, from }]
 */
export async function notesFor(stores, { device, viewKnotPrivate, seen = new Set(), known = null, now = Date.now() }) {
  const prefix = prefixFor(device), out = [];
  for (const store of [].concat(stores)) {
    const listed = await store.list(FOLDER).catch(() => []);
    for (const f of listed) {
      if (!f.path.startsWith(prefix) || seen.has(f.path) || now - timeOfPath(f.path) > EXPIRE_MS) continue;
      seen.add(f.path);
      const b = await openNote(dec.decode(await store.read(f.path)), viewKnotPrivate).catch(() => null);
      if (!b || now - b.at > EXPIRE_MS) continue;
      if (known && known.get(b.from.device.id) !== b.from.device.key) continue; // not the device the group knows by that id
      out.push({ path: f.path, ...b });
    }
  }
  return out.sort((a, b) => a.at - b.at);
}
