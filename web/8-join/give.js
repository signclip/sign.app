// give.js — a group without a chain (28.11., user: "können wir umsetzen"): each shares from his own sharing point,
//            person by person; no Startpoint has to be there, and the depth of a group is free.
//
// Purpose:   in a group everyone sees the others. What I share, I share from my own folder, to one person at a time:
//              hold on her   = always  a grant from me to her for my folder – my own grant and mine for her: a chain
//                                      of 2 (project → me → her) however deep the group is (alwaysFor, giveAlways)
//              tap on her    = now     this take, sealed at her door: 8-join/sealed-drop.js, as it is
//              nothing       = visible she stays in the group, I can choose her at any time
//            The grant travels the way a take travels to her: a sealed drop at her door (hello/), opened only by her
//            devices, seen first, then taken. On her side takeGiven() opens it and gives back the chain to keep with
//            her keys (the keychain, as a group's grant), never in her sharing point. With it her device reads my
//            folder through the gateway; my seal and the project's are what the gateway checks.
//            A time (from … until, like a KDM, grant.js): handed over at once, counts only in its window.
//              alwaysFor({ mine, signer, to, rights, from, until })   → the chain [my own grant …, mine for her]
//              giveAlways({ door, to, sender, chain })               → the note's path at her door
//              takeGiven({ store, notePath, device, pickupKey })     → { from, chain, grant } – the chain in order
//              inviteTo({ door, to, sender, label, text })           → a group's invitation for one person, sealed
//                                                                      (28.11., user: someone dragged onto a group tile)
//              takeInvitation({ store, notePath, device, pickupKey })→ { from, label, text } – the text a paste would bring
//              givenWaiting({ store, device, pickupKey, skip })      → what waits for this device at a door it reads
//                                                                      (a group's): [{ path, from, kind, files, time }]
// Depends:   grant.js, sealed-drop.js, 1-model (crypto, filename)
// Test:      tests/gateway.test.mjs
// Limits:    one grant ≈ 0.35 KB, a drop of 2 ≈ 2.4 KB · all to all in a group of 50 = 2,450 grants, ≈ 49 per person
//            (≈ 17 KB), the gateway keeps none – it checks the chain it is shown · only a holder of w on her own
//            folder gives (her own grant from the admin: rw) · rights r or ra, never w: what I give cannot be given
//            on · a grant given cannot be called back from her door; it is revoked by its id (gateway: op revoke).

import { makeGrant, readGrant, chainOf } from './grant.js';
import { SealedDrop, openDrop, waitingDrops } from './sealed-drop.js';
import { checkWitness } from '../1-model/crypto.js';
import { openFile } from '../1-model/sealed.js';
import { buildName, timeLabel, readName } from '../1-model/filename.js';
import { newPerson } from '../1-model/ids.js';

const enc = new TextEncoder(), dec = new TextDecoder();

/**
 * Always (hold on her): my folder for her device's access key. mine: my own chain (from the admin, rw on my folder)
 * · signer: { person, device, deviceKey } of this device · to: { access, device: { label, id, key } } from her hello.
 */
export async function alwaysFor({ mine, signer, to, rights = 'r', from = null, until = null, now = Date.now() }) {
  const chain = chainOf(mine), own = readGrant(chain.at(-1) ?? '');
  if (!own || !own.rights.includes('w') || own.access === '*') throw new Error('only the holder of w on her own folder gives grants');
  if (!/^(r|ra)$/.test(rights)) throw new Error('what I give is r or ra, never w: it cannot be given on');
  if (!to?.access) throw new Error('no access key of hers: it comes with her hello');
  return [...chain, await makeGrant({ signer, device: to.device ?? null, access: to.access, prefix: own.prefix, rights, now, from, until })];
}

/** Leave a chain at her door, sealed for her devices (to: devicesOf(her description)). Each grant is a chain file. → the note's path */
export async function giveAlways({ door, to, sender, chain, now = Date.now() }) {
  const drop = new SealedDrop({ door, to, from: sender, now }), time = timeLabel(now);
  for (const text of chainOf(chain)) {
    const g = readGrant(text);
    if (!g) throw new Error('not a grant');
    await drop.write(`chain/${time.slice(0, 7)}/${buildName({ words: ['grant'], time, u: g.id, kind: 'chain', ext: 'sign' })}`, enc.encode(text));
  }
  return drop.send();
}

/**
 * A group for her (28.11., user: "jemand einer Gruppe zuordnen durch Draufziehen auf die Gruppenkachel"): the invitation
 * of the group – name, read side, add side, as group.js invitation() writes it – sealed for her devices at a door we
 * share. Nothing is shown and nothing is copied: she taps her tile that waits and the group comes in as if pasted.
 * The text carries the door grants (access *): whoever holds it may say hello there, as with every invitation.
 */
export async function inviteTo({ door, to, sender, label, text, now = Date.now() }) {
  if (!String(text ?? '').includes('\n')) throw new Error('an invitation has a name and two sides');
  const drop = new SealedDrop({ door, to, from: sender, now }), time = timeLabel(now);
  await drop.write(`chain/${time.slice(0, 7)}/${buildName({ words: ['door'], time, u: `u_${newPerson().slice(2)}`, kind: 'chain', ext: 'sign' })}`, enc.encode(String(text)));
  return drop.send();
}

/** Her side: the invitation in a drop. → { from, label, text } */
export async function takeInvitation({ store, notePath, device, pickupKey }) {
  const { from, files } = await openDrop({ store, notePath, device, pickupKey });
  const f = files.find((x) => kindOf(x.path) === 'door');
  if (!f) throw new Error('this drop brings no invitation');
  const text = dec.decode(await openFile(await store.read(`hello/${f.file}.sealed`), f.key));
  return { from, label: text.split('\n')[0].trim(), text };
}

const kindOf = (path) => readName(path.slice(path.lastIndexOf('/') + 1))?.words?.[0] ?? null;

/** Her side: open the drop, read its grants, put them in order (root first: each next one sealed by the holder of the one before). */
export async function takeGiven({ store, notePath, device, pickupKey }) {
  const { from, files } = await openDrop({ store, notePath, device, pickupKey });
  const texts = [];
  for (const f of files) {
    const text = dec.decode(await openFile(await store.read(`hello/${f.file}.sealed`), f.key));
    if (readGrant(text)) texts.push(text);
  }
  if (!texts.length) throw new Error('this drop brings no grant');
  const chain = await inOrder(texts);
  return { from, chain, grant: readGrant(chain.at(-1)) };
}

/**
 * Her side, one look at a door she reads (28.11.): the drops sealed for this device, each opened as far as its note –
 * nothing of it is read or copied. kind: 'grant' (only grants: someone holds her = always) · 'door' (a group's
 * invitation; group = its name, the one file read) · 'take' (a take, now).
 * skip: note paths this device has taken or put aside already (the door of a group is not hers to clear).
 * → [{ path, from: { person, device }, kind, group, files (number), time }], newest first; ≤ limit('drop.notes') notes read.
 */
export async function givenWaiting({ store, device, pickupKey, skip = new Set() }) {
  const out = [];
  for (const d of await waitingDrops(store, { device })) {
    if (!d.mine || skip.has(d.path)) continue;
    const open = await openDrop({ store, notePath: d.path, device, pickupKey }).catch(() => null);
    if (!open?.files.length) continue; // sealed for this device's name, not for its key
    const chains = open.files.every((f) => f.path.startsWith('chain/')), kind = chains && open.files.every((f) => kindOf(f.path) === 'grant') ? 'grant' : chains && open.files.some((f) => kindOf(f.path) === 'door') ? 'door' : 'take';
    let group = null;
    if (kind === 'door') { const inv = await takeInvitation({ store, notePath: d.path, device, pickupKey }).catch(() => null); if (!inv) continue; group = inv.label; } // its name on her tile
    out.push({ path: d.path, from: d.from, kind, group, files: open.files.length, time: d.time });
  }
  return out;
}

async function inOrder(texts) {
  const all = texts.map((t) => ({ t, g: readGrant(t) }));
  const sealedBy = async (a, b) => Boolean(a.g.device?.key) && (await checkWitness(a.g.device.key, b.t).catch(() => false)); // b sealed by the holder of a
  const next = new Map();
  for (const a of all) for (const b of all) if (a !== b && (await sealedBy(a, b))) next.set(a, b);
  const roots = all.filter((x) => ![...next.values()].includes(x));
  if (roots.length !== 1) throw new Error('these grants are no chain');
  const out = [roots[0]];
  while (next.has(out.at(-1)) && out.length <= all.length) out.push(next.get(out.at(-1)));
  if (out.length !== all.length) throw new Error('these grants are no chain');
  return out.map((x) => x.t);
}
