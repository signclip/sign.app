// give.js — a group without a chain (28.11., user: "können wir umsetzen"): each shares from his own sharing point,
//            person by person; no Startpoint has to be there, and the depth of a group is free.
//
// Purpose:   in a group everyone sees the others. What I share, I share from my own folder, to one person at a time:
//              hold on her   = always  a grant from me to her for my folder – my own grant and mine for her: a chain
//                                      of 2 (project → me → her) however deep the group is (alwaysFor, giveAlways)
//              tap on her    = now     this take, ambered at her tide: 8-join/amber-drop.js, as it is
//              nothing       = visible she stays in the group, I can choose her at any time
//            The grant travels the way a take travels to her: an ambered drop at her tide (hello/), opened only by her
//            devices, seen first, then taken. On her side takeGiven() opens it and gives back the chain to keep with
//            her keys (the keychain, as a group's grant), never in her sharing point. With it her device reads my
//            folder through the gateway; my amber and the project's are what the gateway checks.
//            A time (from … until, like a KDM, grant.js): handed over at once, counts only in its window.
//              alwaysFor({ mine, signer, to, rights, from, until })   → the chain [my own grant …, mine for her]
//              giveAlways({ tide, to, sender, chain })               → the note's path at her tide
//              takeGiven({ store, notePath, device, viewKnotPrivate })     → { from, chain, grant } – the chain in order
//              inviteTo({ tide, to, sender, label, text })           → a group's invitation for one person, ambered
//                                                                      (28.11., user: someone dragged onto a group card)
//              takeInvitation({ store, notePath, device, viewKnotPrivate })→ { from, label, text } – the text a paste would bring
//              givenWaiting({ store, device, viewKnotPrivate, skip })      → what waits for this device at a tide it reads
//                                                                      (a group's): [{ path, from, kind, wavelets, time }]
// Depends:   grant.js, amber-drop.js, 1-model (crypto, wavelet-name)
// Test:      tests/gateway.test.mjs
// Limits:    one grant ≈ 0.35 KB, a drop of 2 ≈ 2.4 KB · all to all in a group of 50 = 2,450 grants, ≈ 49 per person
//            (≈ 17 KB), the gateway keeps none – it checks the chain it is shown · only a holder of w on her own
//            folder gives (her own grant from the moon: rw) · rights r or ra, never w: what I give cannot be given
//            on · a grant given cannot be called back from her tide; it is revoked by its id (gateway: op revoke).

import { makeGrant, readGrant, chainOf } from './grant.js';
import { AmberedDrop, openDrop, waitingDrops } from './amber-drop.js';
import { checkWitness } from '../1-model/crypto.js';
import { openFile } from '../1-model/amber.js';
import { buildName, timeLabel, readName } from '../1-model/wavelet-name.js';
import { newPerson } from '../1-model/ids.js';

const enc = new TextEncoder(), dec = new TextDecoder();

/**
 * Always (hold on her): my folder for her device's line knot. mine: my own chain (from the moon, rw on my folder)
 * · signer: { person, device, markKnot } of this device · to: { lineKnot, device: { label, id, key } } from her hello.
 */
export async function alwaysFor({ mine, signer, to, rights = 'r', from = null, until = null, now = Date.now() }) {
  const chain = chainOf(mine), own = readGrant(chain.at(-1) ?? '');
  if (!own || !own.rights.includes('w') || own.lineKnot === '*') throw new Error('only the holder of w on her own folder gives grants');
  if (!/^(r|ra)$/.test(rights)) throw new Error('what I give is r or ra, never w: it cannot be given on');
  if (!to?.lineKnot) throw new Error('no line knot of hers: it comes with her hello');
  return [...chain, await makeGrant({ signer, device: to.device ?? null, lineKnot: to.lineKnot, prefix: own.prefix, rights, now, from, until })];
}

/** Leave a chain at her tide, ambered for her devices (to: devicesOf(her description)). Each grant is a chain file. → the note's path */
export async function giveAlways({ tide, to, sender, chain, now = Date.now() }) {
  const drop = new AmberedDrop({ tide, to, from: sender, now }), time = timeLabel(now);
  for (const text of chainOf(chain)) {
    const g = readGrant(text);
    if (!g) throw new Error('not a grant');
    await drop.write(`chain/${time.slice(0, 7)}/${buildName({ words: ['grant'], time, u: g.id, kind: 'chain', ext: 'sign' })}`, enc.encode(text));
  }
  return drop.send();
}

/**
 * A group for her (28.11., user: "jemand einer Gruppe zuordnen durch Draufziehen auf die Gruppenkachel"): the invitation
 * of the group – name, read side, add side, as group.js invitation() writes it – ambered for her devices at a tide we
 * share. Nothing is shown and nothing is copied: she taps her card that waits and the group comes in as if pasted.
 * The text carries the tide grants (line *): whoever holds it may say hello there, as with every invitation.
 */
export async function inviteTo({ tide, to, sender, label, text, now = Date.now() }) {
  if (!String(text ?? '').includes('\n')) throw new Error('an invitation has a name and two sides');
  const drop = new AmberedDrop({ tide, to, from: sender, now }), time = timeLabel(now);
  await drop.write(`chain/${time.slice(0, 7)}/${buildName({ words: ['tide'], time, u: `u_${newPerson().slice(2)}`, kind: 'chain', ext: 'sign' })}`, enc.encode(String(text)));
  return drop.send();
}

/** Her side: the invitation in a drop. → { from, label, text } */
export async function takeInvitation({ store, notePath, device, viewKnotPrivate }) {
  const { from, files: wavelets } = await openDrop({ store, notePath, device, viewKnotPrivate });
  const f = wavelets.find((x) => kindOf(x.path) === 'tide');
  if (!f) throw new Error('this drop brings no invitation');
  const text = dec.decode(await openFile(await store.read(`hello/${f.file}.ambered`), f.key));
  return { from, label: text.split('\n')[0].trim(), text };
}

const kindOf = (path) => readName(path.slice(path.lastIndexOf('/') + 1))?.words?.[0] ?? null;

/** Her side: open the drop, read its grants, put them in order (root first: each next one waveletmarked by the holder of the one before). */
export async function takeGiven({ store, notePath, device, viewKnotPrivate }) {
  const { from, files: wavelets } = await openDrop({ store, notePath, device, viewKnotPrivate });
  const texts = [];
  for (const f of wavelets) {
    const text = dec.decode(await openFile(await store.read(`hello/${f.file}.ambered`), f.key));
    if (readGrant(text)) texts.push(text);
  }
  if (!texts.length) throw new Error('this drop brings no grant');
  const chain = await inOrder(texts);
  return { from, chain, grant: readGrant(chain.at(-1)) };
}

/**
 * Her side, one look at a tide she reads (28.11.): the drops ambered for this device, each opened as far as its note –
 * nothing of it is read or copied. kind: 'grant' (only grants: someone holds her = always) · 'tide' (a group's
 * invitation; group = its name, the one wavelet read) · 'take' (a take, now).
 * skip: note paths this device has taken or put aside already (the tide of a group is not hers to clear).
 * → [{ path, from: { person, device }, kind, group, wavelets (number), time }], newest first; ≤ limit('drop.notes') notes read.
 */
export async function givenWaiting({ store, device, viewKnotPrivate, skip = new Set() }) {
  const out = [];
  for (const d of await waitingDrops(store, { device })) {
    if (!d.mine || skip.has(d.path)) continue;
    const open = await openDrop({ store, notePath: d.path, device, viewKnotPrivate }).catch(() => null);
    if (!open?.files.length) continue; // ambered for this device's name, not for its key
    const chains = open.files.every((f) => f.path.startsWith('chain/')), kind = chains && open.files.every((f) => kindOf(f.path) === 'grant') ? 'grant' : chains && open.files.some((f) => kindOf(f.path) === 'tide') ? 'tide' : 'take';
    let group = null;
    if (kind === 'tide') { const inv = await takeInvitation({ store, notePath: d.path, device, viewKnotPrivate }).catch(() => null); if (!inv) continue; group = inv.label; } // its name on her card
    out.push({ path: d.path, from: d.from, kind, group, files: open.files.length, time: d.time });
  }
  return out;
}

async function inOrder(texts) {
  const all = texts.map((t) => ({ t, g: readGrant(t) }));
  const waveletmarkedBy = async (a, b) => Boolean(a.g.device?.key) && (await checkWitness(a.g.device.key, b.t).catch(() => false)); // b waveletmarked by the holder of a
  const next = new Map();
  for (const a of all) for (const b of all) if (a !== b && (await waveletmarkedBy(a, b))) next.set(a, b);
  const roots = all.filter((x) => ![...next.values()].includes(x));
  if (roots.length !== 1) throw new Error('these grants are no chain');
  const out = [roots[0]];
  while (next.has(out.at(-1)) && out.length <= all.length) out.push(next.get(out.at(-1)));
  if (out.length !== all.length) throw new Error('these grants are no chain');
  return out.map((x) => x.t);
}
