// share-group.js — groups in the sharing menu: a folder with a read link and a drop link (8-join/group.js).
//
// Purpose:   signer: ↑ on the card of my own Nextcloud folder = it becomes a group (read link + drop link);
//                    ↑ again = new links (the old stop), a new ambered join for everyone who joined.
//                    The invitation (name, read link, drop link) goes onto the clipboard to send.
//                    Each hello in the folder shows as a circle; a tap welcomes (ambered join with both links).
//            member: one paste of the invitation brings the group in as one card and says hello into the
//                    drop (my keys, my name); when the signer's join is there, the app takes it and follows
//                    renewed links by itself. The circles beside the card show where it stands:
//                    one = hello sent · two = joined (the sharing icon growing).
// Depends:   browser; 2-storage (nextcloud, sharing-point, spec), 8-join (group, join), 9-ui (device-keys,
//            system-share)
// Test:      the parts in tests/join.test.mjs; this needs a browser.
// Name sign:  the first take of the onboarding goes with the hello as a take of its own (join.js sayHello, 15.11.).
// Several tides (22.12.): every sharing point with a moon has its own tide and signer (8-join/tides.js); ctx.points() names them,
//            ctx.signerFor(label) whose answer counts there. They are looked at side by side: a silent one holds itself only.
// Limits:    one hello per device and group; a renew reaches members on their next start · one look at a tide ≤ LOOK_MS.

import { note as debugNote } from './debug.js';
import { work } from './bloom-work.js';
import { WebDavStore } from '../2-storage/webdav.js';
import { webdavUrl } from '../2-storage/nextcloud.js';
import { Nextcloud } from '../2-storage/nextcloud.js';
import { readDescription, signerKeys } from '../2-storage/sharing-point.js';
import { readPaste } from '../2-storage/spec.js';
import { connect } from '../2-storage/connect.js';
import { SELF } from '../2-storage/layout.js';
import { MissingError } from '../2-storage/memory.js';
import { describeNew, within } from '../2-storage/sharing-points.js';
import { trustedSigners, certificatesIn } from '../8-join/signers.js';
import { makeGroup, renewGroup, invitation, waitingHellos, welcomeToGroup, tideLinks, describeJoin, gatewayGroup, gatewayTide, TIDE_THERE, tidesOf, gatewayOf, gatewaysOf } from '../8-join/group.js';
import { readGrant, chainOf, makeGrant } from '../8-join/grant.js';
import { GatewayStore } from '../2-storage/gateway-store.js';
import { gatewayParts } from '../2-storage/spec.js';
import { askGateway } from '../2-storage/gateway-ask.js';
import { sayHello, answerFor, answered, join, advance, joinMarkers, readHello, quieted, takeWavelets as wavelets } from '../8-join/join.js';
import { honorRemove } from '../8-join/remove-request.js';
import { welcome as welcomeWithAccount, welcomeDevice, welcomeThere, arrive, nextcloudPlace, deviceAccess } from '../8-join/welcome.js';
import { ownId, ownPassword, loginId, keepAccess } from '../8-join/own-password.js';
import { keepNumber, sayNumber, numberNow, tellDevices, knotsOf } from '../8-join/number-note.js';
import { welcomeBack, listAccounts, setEnabled } from '../8-join/accounts.js';
import { wholeGrant, tideGrant } from '../8-join/fjord.js';
import { knownFolder, userOf, handedOn, besideOf, handedKey } from '../8-join/known.js';
import { isAgain, tideView, tideKey, wayIn, askAgain, askedOf, answersAgain } from '../8-join/tide.js';
import { moveTarget, moveAim, movedFor, movesFor, movedTo, askQuiet, quietAsks, allMoved } from '../8-join/move.js';
import { ruleKey } from '../2-storage/upkeep.js';
import { mirrorTides } from '../8-join/mirror.js';
import { fairPoint, projectAddress, nameOfHost, shown as pointShown } from '../8-join/tides.js';
import { sayRename } from '../8-join/rename.js';
import { QUOTA } from '../8-join/provision.js';
import { readName, timeLabel } from '../1-model/wavelet-name.js';
import { moonsOf, nameMoon } from '../8-join/key-for.js';
import { newSource } from '../1-model/ids.js';
import { deviceKeys, joins, lineKnot } from './device-keys.js';
import { copy } from './system-share.js';
import { signerLook, touchOnWelcome } from './share-swarm.js';
import { pocket } from '../2-storage/pocket.js';

const dec = new TextDecoder();
/** How long one look at one tide may take before it counts as silent (22.12.). */
export const LOOK_MS = 12_000;

/** The group of a label in the list: its read and drop entries (both links), or null. */
export function groupOf(ctx, label) {
  const cards = (ctx.every ?? ctx.all)().filter((t) => t.label === label);
  const read = cards.find((t) => t.drop);
  return read ? { read, drop: ctx.cardOf(read.drop) } : null;
}

export const signerOf = async (ctx) => {
  const keys = await deviceKeys();
  return { device: ctx.device, person: ctx.person, markKnot: keys.markKnot };
};

/** My check key as it stands in a sharing-point.sign: "q_… z_…" (public; ↑ on the own card copies it for project.json). */
export async function checkKey(ctx) {
  return `${ctx.device} z_${(await deviceKeys()).markKnot.public}`;
}

/**
 * Is this device a signer the project's devices trust (21.11., phone test: the join answers of a moon device that was
 * not the one in project.json were refused, and a tap on join did nothing)? Trusted = project.json's signer, or
 * certified by it in the tide's join/signer/. No signer named = yes (the description in join/ counts).
 */
export async function trustedHere(ctx, store) {
  const pinned = signerOfText(ctx.tideSigner);
  if (!pinned) return true;
  const trusted = await trustedSigners(pinned, await certificatesIn(store).catch(() => []));
  return trusted[ctx.device] === (await deviceKeys()).markKnot.public;
}

/**
 * Whose waveletmark counts at this tide, as this moon device reads it (25.12.): project.json's signer and whoever it certified;
 * a tide that names none: the signers its description names, and this device. → { q_: z_ }
 */
export async function signersHere(ctx, store) {
  const pinned = signerOfText(ctx.tideSigner);
  if (pinned) return trustedSigners(pinned, await certificatesIn(store).catch(() => []));
  const named = await store.read(SELF).then((b) => signerKeys(readDescription(dec.decode(b))), () => ({}));
  return { ...named, [ctx.device]: (await deviceKeys()).markKnot.public };
}

/**
 * project.json signer → { q_…: key, … } as signerKeys gives it, or null. One tidemark ("q_… z_…") or several (22.11.: the
 * moon device and the paper): a list, or one text with a line or comma between them. Only public halves: the paper's
 * private half is the code on the sheet.
 */
export function signerOfText(text) {
  const all = (Array.isArray(text) ? text : String(text ?? '').split(/[\n,]+/)).map((x) => /^(q_\S+)\s+z_(\S+)$/.exec(String(x).trim())).filter(Boolean);
  return all.length ? Object.fromEntries(all.map((m) => [m[1], m[2]])) : null;
}

/**
 * The moons of the project's tide (30.11., 8-join/key-for.js moonsOf): whom a device gives its key to when an ambered
 * sharing point of its own is also consented. Read through the tide's link (its description, the copy in join/),
 * believed only when a signer the project trusts ambered it. label (22.12.): which tide, the project's when none is named.
 * Asked at most every 5 min per tide. → [{ id, label, viewKnot }]
 */
const moonsKept = new Map(); // tide's label → { at, list }
export async function moonsOfTide(ctx, { now = Date.now(), again = false, label = ctx.tideLabel } = {}) {
  const kept = moonsKept.get(label) ?? { at: 0, list: [] };
  if (!again && now - kept.at < 5 * 60_000) return kept.list;
  const g = label ? groupOf(ctx, label) : null, read = g ? ctx.s.open.get(g.read.n)?.store : null;
  if (!read) return kept.list;
  const tide = tideLinks(read, null), pinned = signerOfText(signerFor(ctx, label));
  const text = dec.decode(await tide.read(`join/${SELF}`));
  const list = await moonsOf(text, pinned ? await trustedSigners(pinned, await certificatesIn(tide).catch(() => [])) : null);
  moonsKept.set(label, { at: now, list });
  return list;
}
/** Whose waveletmark counts at a tide (22.12.): its own point's signer; a label no point has = the project's. */
const signerFor = (ctx, label) => (ctx.signerFor ? ctx.signerFor(label) : ctx.tideSigner);

/** Moon: the view all a known person gave this device (she consented at her ambered folder), for the hello back of her next device; null when there is none or it cannot be read now. */
// The moon gives a known person's next device the access to her account, never her keys (05.12., user: „sollte direkt von
// Gerät zu Gerät sein“): her keys come from a device of hers (share-amber.js giveDevice) or her paper. Her choice to be
// helped by the moon as well lands here, when it is built (TODO sharing point: restore by the moon).
const herKey = async () => null;

/**
 * Moon: this device stands in the tide's description with its view knot (30.11.) – before every welcome, so whoever
 * comes in can give it her key. store: the tide's folder. A tide just laid – a bucket's, a new moon device's – has no
 * description yet: this device writes it, as its signer (22.12.). → true when the description changed
 */
export async function nameThisMoon(ctx, store) {
  const keys = await deviceKeys();
  await store.read(SELF).catch((err) => (err instanceof MissingError ? describeNew(store, { id: newSource(), label: ctx.project?.label || 'Sign', time: timeLabel(Date.now()), signer: { device: ctx.device, label: ctx.person.label, markKnot: keys.markKnot } }) : null));
  return nameMoon({ store, signer: { device: ctx.device, markKnot: keys.markKnot, label: ctx.person.label },
    moon: { id: ctx.device, key: keys.markKnot.public, viewKnot: keys.viewKnot.public, label: ctx.person.label }, time: timeLabel(Date.now()) });
}

/**
 * Moon: its view knot can be read in join/ as soon as it looks at its tide (28.12.) – before, only from the first welcome on, and
 * the first hello had nobody to amber the password for that its device made (own-password.js). Once per session and tide.
 * → true when join/ says it now, false when it did before or this device is not the tide's signer
 */
const shown = new Set();
export async function showMoon(ctx, store) {
  const keys = await deviceKeys(), at = `${ctx.device} ${store.where ?? store.name}`;
  if (shown.has(at) || !(await trustedHere(ctx, store))) return false;
  const signers = await signersHere(ctx, store), here = async () => (await store.read(`join/${SELF}`).then((b) => moonsOf(dec.decode(b), signers), (err) => { if (err instanceof MissingError) return []; throw err; })).some((m) => m.id === ctx.device && m.viewKnot === keys.viewKnot.public);
  const was = await here();
  if (!was) {
    await nameThisMoon(ctx, store); // writes the copy in join/ when the description did not name this device
    if (!(await here())) { await store.remove(`join/${SELF}`); await describeJoin(store); } // it did: the copy lagged, or was missing
  }
  shown.add(at);
  return !was;
}

/** Signer: ↑ on my own Nextcloud folder → make the group, or renew its links. */
export async function makeOrRenew(ctx, n) {
  const { s, keychain, say, t, edit } = ctx;
  const sp = s.open.get(n);
  const label = sp.entry.label;
  if (sp.spec?.kind === 'gateway') return makeOrRenewHere(ctx, n); // object storage (22.11.): tide grants instead of links
  const nc = new Nextcloud({ server: sp.spec.server, user: sp.spec.user, password: await keychain.get(sp.entry.id) });
  const folder = sp.spec.folder;
  const before = groupOf(ctx, label);
  let group;
  if (before) { // renew: new links, the old stop, a new join for everyone who joined
    const paths = (await sp.store.list()).map((f) => f.path);
    const members = paths.filter((p) => p.startsWith('hello/') && p.endsWith('.chain.sign') && answered(paths, p));
    const tokens = [before.read.n, before.drop.n].map((x) => /\/public\.php\/dav\/files\/([^/]+)/.exec(s.entries[x - 1]?.path ?? '')?.[1]).filter(Boolean); // the group's own links: a link given out to view stays
    ({ group } = await renewGroup(nc, { folder, label, tokens, store: sp.store, members, signer: await signerOf(ctx) }));
    await ctx.renewKey?.(n).catch(() => {}); // ambered: a new key for my devices within now (28.11.)
    for (const x of [Math.max(before.read.n, before.drop.n), Math.min(before.read.n, before.drop.n)]) await edit({ remove: x });
  } else {
    group = await makeGroup(nc, { folder, label });
  }
  for (const link of group.sharingPoints) await edit({ add: { ...link, id: newSource() }, marks: link === group.sharingPoints[0] ? ['show'] : [] });
  await copy(invitation(label, group));
  return say(t('copied'));
}

/**
 * Signer, object storage (22.11.): ↑ on my own folder behind the gateway → the group's two cards with tide grants (anyone
 * with the invitation reads and adds), the invitation copied. Again = renew: new tide grants, the old ones revoked at the
 * gateway; members keep their own grants (from their hello back), so nobody needs a new join.
 */
async function makeOrRenewHere(ctx, n) {
  const { s, keychain, say, t, edit } = ctx;
  const sp = s.open.get(n), label = sp.entry.label;
  const before = groupOf(ctx, label);
  const group = await gatewayGroup({ path: sp.entry.path, grants: await keychain.get(sp.entry.id), label, signer: await signerOf(ctx) });
  if (before) {
    for (const x of [before.read, before.drop]) {
      const tide = readGrant(chainOf(await keychain.get(s.entries[x.n - 1].id).catch(() => null)).at(-1));
      if (tide?.lineKnot === '*') await sp.store.revoke(tide.id).catch(() => {}); // the old invitation opens nothing any more
    }
    await ctx.renewKey?.(n).catch(() => {}); // ambered: a new key for my devices within now (28.11.)
    for (const x of [Math.max(before.read.n, before.drop.n), Math.min(before.read.n, before.drop.n)]) await edit({ remove: x });
  }
  for (const [i, link] of group.sharingPoints.entries()) {
    const id = newSource();
    await keychain.set(id, JSON.stringify((i ? group.drop : group.read).chain));
    await edit({ add: { ...link, id }, marks: i ? [] : ['show'] });
  }
  await copy(invitation(label, group));
  return say(t('copied'));
}

/**
 * Groups in the object storage (22.11., user: "Gruppen als eigenständige Ordner wie bei Nextcloud"): the moon's device,
 * the project's signer, keeps a Groups card at <gateway>/s3/groups/ with a grant it ambers itself (rw groups/). ← on it =
 * a new folder groups/<name>/ (share-accounts newGroup): a group outlives the account of any one person.
 */
export async function ensureGroupsHere(ctx, project) {
  if (!gatewayOf(project) || !ctx.moon) return null;
  const path = `${gatewayOf(project).replace(/\/$/, '')}/s3/groups/`;
  const there = ctx.s.entries.find((e) => e.path === path);
  if (there) return there;
  const pinned = signerOfText(ctx.tideSigner), keys = await deviceKeys();
  if (pinned && pinned[ctx.device] !== keys.markKnot.public) return null; // only the project's signer ambers it for itself
  return cardOnce(ctx, { label: project.groups || 'Groups', path, prefix: 'groups/' });
}

const cardsComing = new Map(); // path → the card on its way (22.12.): two looks side by side put it into the list twice
/** A card in the object storage this device gives itself: the grant into the keychain, the card into the list – once per path, however many ask. add: how it comes into the list. */
function cardOnce(ctx, { label, path, prefix }, add = (e) => ctx.edit({ add: e })) {
  const key = `${ctx.person?.id ?? ''} ${path}`;
  if (!cardsComing.has(key)) cardsComing.set(key, (async () => {
    const keys = await deviceKeys(), id = newSource();
    await ctx.keychain.set(id, await makeGrant({ signer: await signerOf(ctx), device: { label: ctx.person?.label ?? '', id: ctx.device, key: keys.markKnot.public }, lineKnot: keys.lineKnot.public, prefix }));
    await add({ label, path, id });
    return ctx.s.entries.find((e) => e.path === path) ?? null;
  })().finally(() => cardsComing.delete(key)));
  return cardsComing.get(key);
}

/**
 * Is this device the project's signer (27.11.)? project.json names the tidemarks: only they amber grants the gateway
 * counts. Nothing named yet (a project being set up): a device holding the moon's Nextcloud login may, as before.
 */
export async function signerHere(ctx) {
  const pinned = signerOfText(ctx.tideSigner), keys = await deviceKeys();
  return pinned ? pinned[ctx.device] === keys.markKnot.public : Boolean(ctx.moon?.server);
}

let whole = null, tideHeld = null; // the moon's grant over the whole bucket, made once per session (the gateway remembers a chain it checked)
/** The moon's access to the object storage (27.11.): its own grant over the whole bucket; only the signer's device has one that counts. → { grant, access } or null */
export async function wholeHere(ctx) {
  if (!(await signerHere(ctx))) return null;
  const keys = await deviceKeys();
  whole ??= await wholeGrant(await signerOf(ctx), keys); // g m over the bucket: gives and manages, reads nothing (29.11.)
  tideHeld ??= await tideGrant(await signerOf(ctx), keys); // rw moon/: its tide
  return { grant: whole, tide: tideHeld, lineKnot: async () => keys.lineKnot };
}

/**
 * The moon in the object storage (27.11., user: "die tide ist ein Ordner im moon-Konto oder auf dem Objektspeicher"):
 * the signer's device keeps a card at <gateway>/s3/moon/ with a grant it ambers itself (rw moon/). Its hello/ join/
 * within/ quiet/ are the project's tide there. add (22.12.): how the card comes into the list – from inside a load it is
 * written straight (sharing-engine.js), an edit there would wait for that very load. → the entry, or null (no gateway,
 * or not the signer's device)
 */
export async function ensureMoonHere(ctx, project, add = undefined) {
  if (!gatewayOf(project) || !(await signerHere(ctx))) return null;
  const path = `${gatewayOf(project).replace(/\/$/, '')}/s3/${TIDE_THERE}`;
  return ctx.s.entries.find((e) => e.path === path) ?? cardOnce(ctx, { label: project.moon || 'Moon', path, prefix: TIDE_THERE }, add);
}

/** The tide in the object storage as the moon reaches it: one store over moon/ (hello/ join/ within/ quiet/). */
export async function tideThereOf(ctx, project, gateway = gatewayOf(project)) {
  const w = await wholeHere(ctx);
  return w && gateway ? Object.assign(new GatewayStore({ path: `${gateway.replace(/\/$/, '')}/s3/${TIDE_THERE}`, lineKnot: w.lineKnot, grant: w.tide, name: 'tide' }), { gateway }) : null;
}

/** Several buckets (29.11., user): the tide moon/ of each gateway in project.json, in its order. → [store] (each knows .gateway) */
export async function tidesThereOf(ctx, project) {
  return (await Promise.all(gatewaysOf(project).map((g) => tideThereOf(ctx, project, g).catch(() => null)))).filter(Boolean);
}

/** The bucket a person lies in (29.11.): moved there (a move note's hash, move.js movedTo), else the first one – where she came in. */
export const locateIn = (ctx, project) => async (user) => {
  const first = projectTides(ctx, ctx.moonStore?.())[0];
  return (first ? await movedTo(first, user, gatewaysOf(project)).catch(() => null) : null) ?? gatewayOf(project);
};

/** The tides there – one per bucket (29.11.), as project.json keeps them in "tides" (public: they open only join/ to read and hello/ to add). → [{ read, drop }] (8-join/group.js tideText makes the text) */
export async function tidesThereLinks(ctx, project) {
  if (!gatewayOf(project) || !(await signerHere(ctx))) return [];
  const signer = await signerOf(ctx), all = [];
  for (const gateway of gatewaysOf(project)) all.push(await gatewayTide({ gateway, signer }));
  return all;
}

/**
 * A bucket's gateway at a pasted address whose signer is this device (22.12.): asked for its tide with the grant this device gives
 * itself – the gateway answers only a signer it knows (SIGNERS in its gateway.env). label: its name, else its host.
 * → a point without tides (the moon's account makes them, tidesOfMine), or null: no gateway there, or another signer's
 */
export async function bucketOfMine(ctx, text, { label = '' } = {}) {
  const at = projectAddress(text)?.replace(/\/project\.json$/, '');
  if (!at) return null;
  const keys = await deviceKeys();
  try {
    await within(LOOK_MS, new GatewayStore({ path: `${at}/s3/${TIDE_THERE}`, lineKnot, grant: await tideGrant(await signerOf(ctx), keys), name: 'tide' }).list('hello/'));
    return fairPoint({ label: label || nameOfHost(new URL(at).hostname), gateways: [at], signer: `${ctx.device} z_${keys.markKnot.public}` });
  } catch { return null; }
}

/**
 * What a bucket says at its address (22.12.): <gateway>/project.json shows moon/project.json – its name, its tides, its signer –, so its
 * domain on + is enough to bring it in. The moon lays it there when it is missing, or when the name, the way in or the
 * signer changed. → true when it was laid anew
 */
export async function pointThere(tide, point) {
  const text = JSON.stringify(pointShown(point), null, 2), there = await tide.read('project.json').then((b) => dec.decode(b), (err) => (err instanceof MissingError ? null : undefined));
  if (there === undefined || there === text || !point.tides?.length) return false; // not reachable now, or said already
  if (there !== null) await tide.remove('project.json');
  await tide.write('project.json', new TextEncoder().encode(text));
  return true;
}

/** The chain that may give grants for a gateway path: a card of mine there without a side, whose prefix holds it (own folder or Groups). */
async function ownerChainFor(ctx, path) {
  const q = gatewayParts(path);
  const mine = q && ctx.s.entries.filter((e) => { const p = gatewayParts(e.path); return p && !p.side && p.base === q.base && q.prefix.startsWith(p.prefix); }).sort((a, b) => b.path.length - a.path.length)[0];
  return mine ? ctx.keychain.get(mine.id).catch(() => null) : null;
}

/** Group folders in groups/ of the object storage (their read cards) with the Groups chain → [[n, store]]. */
async function groupsHere(ctx) {
  const out = [];
  for (const [n, sp] of ctx.s.open) {
    const p = gatewayParts(sp.entry.path);
    if (p?.side !== 'read' || !p.prefix.startsWith('groups/')) continue;
    const grant = await ownerChainFor(ctx, sp.entry.path);
    if (readGrant(chainOf(grant).at(-1))?.rights === 'rw') out.push([n, new GatewayStore({ path: `${p.base}/s3/${p.prefix}`, lineKnot, grant, name: sp.entry.label })]);
  }
  return out;
}

/** The moon's two tides – its Nextcloud tide and the one in the first bucket – the first of project.json first (28.11.). */
export function projectTides(ctx, tide) {
  const all = [tide, ...(ctx.tidesThere ?? [ctx.tideThere])].filter((d, i, list) => d && list.indexOf(d) === i), first = tidesOf(ctx.project)[0];
  const at = first ? all.findIndex((d) => d.gateway && first.read.startsWith(d.gateway)) : -1; // the first of project.json first
  return at > 0 ? [all[at], ...all.filter((_, i) => i !== at)] : all;
}
/** Is this store one of the project's tides (the Nextcloud one or one in a bucket)? */
const isProjectTide = (ctx, store, tide) => store === tide || (ctx.tidesThere ?? [ctx.tideThere]).includes(store);

/** Signer: the hellos in my group folders and the project's tides → [{ n, store, helloPath, name, aside? }], those set aside (22.12.) marked: they are never welcomed by a rule. */
export async function hellosToWelcome(ctx, { onStep = null } = {}) { // onStep(checked, of): the hellos of the project's tide being checked (17.12.)
  const out = [], junk = [], arriving = [];
  const tide = ctx.moon ? ctx.moonStore?.() : null; // the moon: the tide's folder (found from its links, 15.11.)
  const groupsAt = (label) => (ctx.groups ? new WebDavStore({ base: webdavUrl(ctx.groups.server, ctx.groups.user, label), user: ctx.groups.user, password: ctx.groups.password, name: label }) : null); // Groups (16.11.): its own folders, with rights to move and to honour remove requests
  const look = [...[...ctx.s.open].filter(([, sp]) => (sp.spec?.kind === 'nextcloud' || (sp.spec?.kind === 'gateway' && !/#(read|add)$/.test(sp.entry.path)) || (ctx.groups && sp.spec?.kind === 'link' && !sp.store?.dropOnly)) && groupOf(ctx, sp.entry.label)) // gateway: my own folder there, not the group's two cards.filter(([, sp], i, all) => all.findIndex(([, x]) => x.entry.label === sp.entry.label) === i) // one look per group
      .map(([n, sp]) => [n, sp.spec?.kind === 'link' ? groupsAt(sp.entry.label) : sp.store]),
    ...projectTides(ctx, tide).map((store) => [ctx.s.moonN, store]), // the Nextcloud tide and the one in the object storage (27.11.), the first of project.json first (28.11.)
    ...(await groupsHere(ctx))];
  for (const [n, store] of look) {
    try {
      const waiting = await waitingHellos(store, { onStep: isProjectTide(ctx, store, tide) ? onStep : null });
      if (isProjectTide(ctx, store, tide)) { junk.push(...(waiting.junkPaths ?? [])); arriving.push(...(waiting.arriving ?? []).filter((x) => !arriving.some((y) => y.name === x.name))); } // what came, seen: unchecked hellos and hellos on their way (a spare tide holds the same: once)
      const taken = isProjectTide(ctx, store, tide) ? [] // the project's tide keeps its signer: an account is made there
        : await signerLook({ store, description: ctx.s.open.get(n)?.description, waiting, welcome: (helloPath) => welcome(ctx, { n, helloPath, store }) }).catch(() => []); // a group's swarm (26.11.): touches published, who is within by its rule welcomed without a tap
      const mirrored = (p) => isProjectTide(ctx, store, tide) && out.some((o) => tideKey(o) === tideKey({ helloPath: p }) && isProjectTide(ctx, o.store, tide)); // the same hello in a spare tide (mirror.js): once, by its u_ (set aside here, the spare follows later)
      for (const helloPath of [...waiting.filter((p) => !taken.includes(p)), ...waiting.aside].filter((p) => !mirrored(p))) out.push({ n, store, helloPath, name: /@\(([^)]*)\)/.exec(helloPath)?.[1] ?? '?', ...(waiting.aside.includes(helloPath) ? { aside: true } : {}) });
      await groupUpkeep(store);
    } catch { /* not reachable now */ }
  }
  Object.defineProperty(out, 'junk', { value: [...new Set(junk)] });
  Object.defineProperty(out, 'arriving', { value: arriving });
  return out;
}

/**
 * Signer, on every look (14.11.): whoever joined moves to within/ (advance: hello, its takes, answer, marker); a remove request
 * is honoured by itself where its own device may take back what it names, anything else waits in hello/.
 * What lies in hello/ came through the drop link, from anyone who holds it (25.12., user: „Entwickler so wie es sein soll“): a
 * marker counts by the mark knot of a hello the moon let in (join.js joinMarkers), a request by the mark knot it is
 * waveletmarked by (remove-request.js honorRemove) – before, both were believed by the names they carried.
 * Limits: one list each of hello/ and within/, join/ when a marker lies there, the whole tide when a request does · requests:
 * 20 new ones per look, one that waits is looked at once while the page lives.
 */
const waits = new WeakMap(); // store → the requests that wait here, looked at already (path and size)
export async function groupUpkeep(store) {
  const hello = await store.list('hello/'), paths = hello.map((f) => f.path);
  const name = (p) => readName(p.slice(p.lastIndexOf('/') + 1));
  const first = (p) => name(p)?.words?.[0];
  if (paths.some((x) => first(x) === 'join' && x.endsWith('.chain.sign'))) {
    const within = await store.list('within/').catch(() => []);
    // whoever joined or consented: by the hello each marker stands for – its n_, and the folder it lies in if the moon moved it already
    const persons = new Map();
    for (const m of await joinMarkers(store, { within }).catch(() => [])) {
      const p = persons.get(m.n) ?? persons.set(m.n, { person: { id: m.n, label: m.label }, us: new Set() }).get(m.n);
      p.us.add(m.u);
    }
    for (const { person, us } of persons.values()) {
      try {
        const chosen = [...us].map((u) => choices.get(u)).find((x) => x !== undefined); // the moon's choice in the single view (16.11.), else her account by ID
        await advance({ store, person, folder: (chosen !== undefined ? chosen : await knownFolder(store, person.label, person.id)) ?? undefined, within });
      } catch { /* wait */ }
    }
  }
  const seen = waits.get(store) ?? waits.set(store, new Set()).get(store), mark = (f) => `${f.path} ${f.size ?? ''}`;
  const asks = hello.filter((f) => first(f.path) === 'quiet' && f.path.endsWith('.chain.sign') && !seen.has(mark(f))).slice(0, 20);
  if (!asks.length) return;
  const all = await store.list();
  for (const f of asks) {
    const r = await honorRemove({ store, requestPath: f.path, all }).catch(() => null); // not to be read now: again at the next look
    if (r?.waiting.length) seen.add(mark(f));
  }
}

/**
 * The moon's choice in the single view (16.11.), kept on the moon device by the u_ of the hello: the account folder above
 * that ↑ confirmed (same person), or '' = single view squeezed away, a new account. join ↑ and the upkeep follow it later.
 * Limits: ≤ 500 choices kept, the oldest go first; another moon device does not know them (it falls back to the ID).
 */
const uOfHello = (helloPath) => readName(helloPath.slice(helloPath.lastIndexOf('/') + 1))?.u ?? helloPath; // a path, or the u_ itself
export const choices = {
  read() { return pocket.json('sign.into', {}) ?? {}; },
  get(helloPath) { const v = this.read()[uOfHello(helloPath)]; return v === undefined ? undefined : v || null; },
  set(helloPath, into) {
    if (into === undefined) return;
    const all = Object.entries({ ...this.read(), [uOfHello(helloPath)]: into ?? '' }).slice(-500);
    pocket.set('sign.into', Object.fromEntries(all));
  },
};

/**
 * The accounts this moon device made, by the u_ of the hello each was made for (25.12.). join ↓ takes back only such an
 * account (share-tide.js takeBack): before, it deleted whatever account her n_ named as long as no folder of hers lay in
 * within/ – the account of someone at rest in quiet/, or one made for her first device while her second stood in join.
 * Limits: ≤ 500 kept, the oldest go first; another moon device knows none of them and deletes none.
 */
export const madeFor = {
  read() { return pocket.json('sign.made', []) ?? []; },
  has(helloPath) { return this.read().includes(uOfHello(helloPath)); },
  add(helloPath) { pocket.set('sign.made', [...this.read().filter((u) => u !== uOfHello(helloPath)), uOfHello(helloPath)].slice(-500)); },
  drop(helloPath) { pocket.set('sign.made', this.read().filter((u) => u !== uOfHello(helloPath))); },
};

/** Moon: the number of an account where every moon of this tide reads it (01.01., number-note.js): in her folder in within/, or in hello/ until she has one. */
export async function noteNumber(ctx, store, { user, password, folder = null }) {
  return keepNumber({ store, signer: await signerOf(ctx), signers: await signersHere(ctx, store), mine: (await deviceKeys()).viewKnot.public, user, password, folder });
}

/**
 * Signer: tap on a hello circle = welcome: both links ambered for that device. into (moon, 16.11.): the account confirmed in the single view,
 * null = new. sure (01.01., user: „dass ich als Moon einem Gerät den Zugang zu einem bestehenden nextcloudkonto gebe“): the moon chose that account
 * itself, for the device it knows by its code – it comes in at once, nothing is asked first.
 */
export async function welcome(ctx, { n, helloPath, store = null }, { into, sure = false } = {}) {
  const sp = { ...ctx.s.open.get(n), ...(store ? { store } : {}) }; // the tide's folder when the moon welcomes (15.11.)
  const g = groupOf(ctx, sp.entry.label);
  const sharingPoints = g ? [g.read, g.drop].map((x) => ({ label: x.label, path: ctx.s.entries[x.n - 1].path, id: null })) : [];
  if (ctx.moon) { // the moon app (14.11.): an own account for the person (QUOTA), its app password ambered into the answer
    // the moon sees it go (17.12., user: „die Bestätigung mit eigenem Konto anlegen und Rückgabe an die Person … visuell erkennbar: das in
    // Arbeit und das fertig“): the join pile fills – the checks first (four of ten), then account, folder, password, answer
    const at = (f) => work.set('pile:join', 'welcome', f), inner = (k, of) => at(0.4 + (0.6 * k) / Math.max(1, of));
    at(0);
    if (!(await trustedHere(ctx, sp.store))) { // her device would refuse the answer: no account made for nothing (21.11.)
      debugNote({ method: 'join', where: 'welcome', error: `this device ${ctx.device} is not the project's signer`, ms: 0 });
      work.fail('pile:join', 'welcome'); // grey and still: nothing was made
      throw new Error(ctx.t('tide.notSigner')); // 22.12.: said as it is – before, it looked done and she went out of the line
    }
    at(0.1);
    await describeJoin(sp.store); // the signer's keys readable through the tide
    at(0.2);
    await nameThisMoon(ctx, sp.store).catch((err) => debugNote({ method: 'join', where: 'moon viewKnot', error: String(err?.message ?? err).slice(0, 200), ms: 0 })); // and its view knot (30.11.): whoever consents with an ambered sharing point gives it her key
    const hello = readHello(new TextDecoder().decode(await sp.store.read(helloPath))), asker = hello.person;
    at(0.3);
    // into an account that exists a device comes with the takes this moon asked for (25.12., user: „Entwickler so wie es sein soll“;
    // tide.js wayIn): ↑ on a hello beside one asks first – her hello aside, the note with two drawn words in join/ –, ↑ on the
    // hello that brings them lets it in. Whose account: the moon's choice in the single view (16.11.), else her ID (paper)
    const signers = await signersHere(ctx, sp.store), way = await wayIn(sp.store, helloPath, { into, signers });
    const askFirst = async () => {
      const asked = await askAgain(sp.store, helloPath, { signer: await signerOf(ctx) });
      work.fail('pile:join', 'welcome'); // nothing was made: join stays still
      ctx.say(ctx.t('hello.asked', { words: asked.words.join(' · ') }));
      return { aside: true, group: asked.hello, asked: asked.words };
    };
    if (way.way === 'ask' && !(sure && way.known)) return askFirst();
    // and what it brings was made on it (22.12., known.js handedOn): a recording that lies in her account already, or one a
    // chain gives to another device, opens nothing of hers – and a hello that cannot be read whole keeps her account shut (25.12.).
    // Someone new as well: what the moon saw of her hello is what it names by its bytes (besideOf) – these takes are what her
    // account is known by from now on
    const handed = await (way.folder ? handedOn(sp.store, helloPath, way.folder) : besideOf(sp.store, helloPath)).catch(() => 'unread');
    if (handed === 'beside') return askFirst(); // not what it names: new takes, under names nobody knows yet
    if (handed) { work.fail('pile:join', 'welcome'); throw new Error(ctx.t(handedKey(handed))); }
    const known = way.known; // her account, a new app password
    choices.set(helloPath, into); // join ↑ and the upkeep follow the same choice
    const user = known ? userOf(known) : asker.id.toLowerCase();
    await welcomeBack(ctx.moon, user, hello.device?.id ?? null, { gateway: await locateIn(ctx, ctx.project)(user).catch(() => null) }).catch(() => {}); // object storage: her account awake, this device counts (again)
    at(0.4);
    if (!ctx.moon.server || (ctx.tidesThere ?? [ctx.tideThere]).includes(sp.store)) { // the object storage alone (27.11.): no Nextcloud account – her folder there and a grant for this device
      const gateway = (known ? await locateIn(ctx, ctx.project)(user).catch(() => null) : null) ?? sp.store?.gateway ?? ctx.gateway; // a known person's new device: her bucket; someone new: the bucket of the tide she came through (29.11.)
      await welcomeThere({ tide: sp.store, helloPath, signer: await signerOf(ctx), gateway, user: known ? user : null, also: sharingPoints, whole: (await wholeHere(ctx))?.grant ?? null, key: known ? await herKey(ctx, user) : null, onStep: inner });
      if (way.way === 'new') madeFor.add(helloPath); // her folder there was made for this hello: join ↓ may take it back
      return ctx.say(`${ctx.t('share')} → ${/@\(([^)]*)\)/.exec(helloPath)?.[1] ?? ''}`);
    }
    // a hello through the Nextcloud tide makes a Nextcloud account – and nothing in a bucket (28.11., user: one person, one location;
    // to a bucket later only by a move, project.json "accounts", 8-join/move.js)
    let asked = null;
    const viewKnotPrivate = (await deviceKeys()).viewKnot.privateKey; // opens the number her device drew (28.12.)
    const missed = (what, err) => debugNote({ method: 'join', where: what, error: String(err?.message ?? err).slice(0, 200), ms: 0 });
    /** The account stands (01.01.): the moon's own way in, and the number that counts kept where it is read. said: her hello says it already */
    const kept = (folder, { anew = false } = {}) => async (login, said) => {
      await keepAccess(ctx, login, { anew }).catch((err) => missed('moon', err));
      if (!said) await noteNumber(ctx, sp.store, { ...login, folder }).catch((err) => missed('number', err));
    };
    /** A device into an account that exists: the account stays as it is, number and all – only where nobody knows the number it takes a new one, and her devices are told. */
    const intoAccount = async (account, folder) => {
      const password = await numberNow(sp.store, { server: ctx.moon.server, folder, user: account }, viewKnotPrivate), keep = kept(folder);
      return welcomeDevice({ tide: sp.store, helloPath, moon: ctx.moon, signer: await signerOf(ctx), viewKnotPrivate, also: sharingPoints, user: account, password, key: await herKey(ctx, account), onStep: inner,
        onLogin: async (login, said) => { await keep(login, said); if (!password) await tellDevices(login, await knotsOf(sp.store, account)).catch((err) => missed('devices', err)); } });
    };
    if (known) await intoAccount(userOf(known), known);
    else await welcomeWithAccount({ tide: sp.store, helloPath, moon: ctx.moon, signer: await signerOf(ctx), viewKnotPrivate, also: sharingPoints, quota: ctx.quota ?? QUOTA, atlas: ctx.atlasUser, group: ctx.group, onStep: inner, onLogin: kept(null, { anew: true }), onMiss: missed })
      .then(() => { if (way.way === 'new') madeFor.add(helloPath); }, async (e) => {
        if (!/exist/i.test(e.message)) throw e;
        // the Nextcloud has an account under her n_ already: one at rest in quiet/, one being made for her first device, one whose
        // welcome broke off midway, one that outlived its folders in the tide. An account that exists – in with asked takes only
        // (25.12.; before, any hello under her n_ got an app password for it here)
        if (way.way !== 'in' && !(await answersAgain(sp.store, helloPath, signers))) { asked = await askFirst(); return null; }
        return intoAccount(asker.id.toLowerCase(), null);
      });
    if (asked) return asked;
  } else if (sharingPoints.length) {
    const here = sp.spec?.kind === 'gateway' ? { gateway: { grants: await ownerChainFor(ctx, sp.entry.path) } } : {}; // object storage: her own grant, chained to mine (own folder or Groups)
    const signer = await signerOf(ctx);
    const asker = readHello(new TextDecoder().decode(await sp.store.read(helloPath))).person; // ambered (28.11.): my key only for a device of mine – others I give singly (share-views.js)
    const key = asker?.id === ctx.person.id ? await ctx.viewAll?.(n) ?? null : null;
    await welcomeToGroup({ store: sp.store, helloPath, group: { sharingPoints, ...here, ...(key ? { key } : {}) }, signer });
    await touchOnWelcome({ store: sp.store, helloPath, group: sp.entry.label, by: { person: signer.person, device: { id: signer.device, key: signer.markKnot.public, label: signer.person.label }, markKnot: signer.markKnot } })
      .catch(() => {}); // my welcome is my touch: the swarm shows her within, taken in by me (26.11.)
  } else return null;
  return ctx.say(`${ctx.t('share')} → ${/@\(([^)]*)\)/.exec(helloPath)?.[1] ?? ''}`);
}

/** Member: a pasted invitation (name, read link, drop link) → one group card, and hello into the drop. */
export async function bringInvitation(ctx, text, secret = null) {
  const lines = String(text).split('\n').map((l) => l.trim()).filter(Boolean);
  const links = lines.map(readPaste).filter((x) => x?.kind === 'link' || (x?.kind === 'gateway' && x.grant)); // object storage (22.11.): the two cards with their tide grants
  if (links.length !== 2) return false;
  const label = lines.find((l) => !/^https?:/.test(l)) ?? new URL(links[0].path).host;
  for (const link of links) {
    const id = newSource();
    if (link.grant) await ctx.keychain.set(id, link.grant); // the tide's grant: read, or add
    else if (secret) await ctx.keychain.set(id, secret); // one password for both links, pasted with them
    await ctx.edit({ add: { label, path: link.path, id }, marks: link === links[0] ? ['show'] : [] });
  }
  await sayHelloTo(ctx, label);
  return true;
}

/**
 * The first group of the onboarding is the project's own Nextcloud (decided 13.11.): the app knows its tide
 * (project.json: read link + drop link), so no group text is needed. As soon as the name sign exists, the tide
 * comes into the list and the hello goes out; the sharing icon grows; with hello back the own Nextcloud folder
 * appears. → true when it was started now.
 */
export async function joinProject(ctx, project, { reachable = tideAnswers(), memory = joins, report = () => {} } = {}) {
  const tides = tidesOf(project);
  if (!tides.length) return false; // no tide configured: group texts as before
  const label = project.label || 'Sign', gone = goneTide(ctx, label, tides);
  if (gone.length) { // 01.01.: my list holds the links of an earlier tide, and it is gone: today's come instead. A hello that waited there went with it and goes anew; whoever is within stays within
    if ((await memory.get(label))?.state === 'hello') await memory.set(label, null);
    return tideIn(ctx, { label, tides, reachable, report, instead: gone });
  }
  if (await memory.get(label)) return false; // the hello went out already
  if (!(await ctx.nameSign?.())) { report('join: no name sign yet'); return false; } // the hello carries the name sign: it comes first
  if (ctx.s.entries.some((e) => e.label === label)) return false; // the tide is there: it waits as a hello bubble (helloToTide)
  return tideIn(ctx, { label, tides, reachable, report });
}

/**
 * The links of an earlier tide in my list (01.01.): its moon laid a new one, project.json names that one's links, and what my list
 * names is gone at its server – asked and told so (sharing-points.js gone), never by comparing alone: sign.app and sign.lite
 * share one list, and the one published later may name other links than the one before. → their numbers, the last first
 */
function goneTide(ctx, label, tides) {
  const now = new Set(tides.flatMap((d) => [d.read, d.drop]).map((x) => readPaste(x)?.path));
  const mine = ctx.s.entries.map((e, i) => ({ path: e.path ?? '', n: i + 1, e })).filter((x) => x.e.label === label && (readPaste(x.path)?.kind === 'link' || /#(read|add)$/.test(x.path)));
  return mine.some((x) => ctx.s.open?.get(x.n)?.gone && !now.has(x.path)) ? mine.map((x) => x.n).reverse() : [];
}

/**
 * A further sharing point's tide comes into the list (22.12., brought in at +): one card with its name, its hello waits for a
 * tap. In the list already: its links are renewed where the point names others now. Once at a time per point: the link opened and the
 * list just read asked for it side by side, and it stood there twice. → true when it came in now
 */
const bringing = new Map(); // person and label → the tide on its way into the list
export function bringTide(ctx, point, opts = {}) {
  const key = `${ctx.person?.id ?? ''} ${point.label}`;
  if (!bringing.has(key)) bringing.set(key, bringOnce(ctx, point, opts).finally(() => bringing.delete(key)));
  return bringing.get(key);
}
async function bringOnce(ctx, point, { reachable = tideAnswers(), report = () => {} }) {
  const label = point.label, tides = tidesOf(point), there = ctx.s.entries.map((e, i) => ({ e, n: i + 1 })).filter(({ e }) => e.label === label && ['link', 'gateway'].includes(readPaste(e.path ?? '')?.kind));
  if (!tides.length) return false;
  if (there.length === 1) await ctx.edit({ remove: there[0].n }); // the app was closed between its two links: both come anew
  else if (there.length) {
    const now = new Map(tides.flatMap((d) => [d.read, d.drop].map((x) => readPaste(x))).filter(Boolean).map((x) => [x.path, x.grant ?? null]));
    if (there.every(({ e }) => now.has(e.path))) { for (const { e } of there) if (now.get(e.path)) await ctx.keychain.set(e.id, now.get(e.path)); return false; } // the same way in: a bucket's grants as they are now
    await editAll(ctx, there.reverse().map(({ n }) => ({ remove: n })));
  }
  return tideIn(ctx, { label, tides, reachable, report });
}

/** Several changes of the list that belong together: written one after another, the sharing points opened once (22.12.: two links of a tide opened every sharing point twice). */
const editAll = async (ctx, changes) => { if (ctx.editAll) return ctx.editAll(changes); for (const c of changes) await ctx.edit(c); return null; };

/** The first of a point's tides that answers, as its two links in the list. instead: the numbers that leave it with this. → true when it came in */
async function tideIn(ctx, { label, tides, reachable, report, instead = [] }) {
  let tide = null, locked = false, later = null; // later: the first that says nothing now and may answer soon
  for (const d of tides) {
    const answer = await reachable(d); // true · 'password' · false (a tide may be gone: revoked, moved)
    if (answer) { tide = d; locked = answer === 'password'; break; }
    if (answersLater(reachable.why)) later ??= { tide: d, why: reachable.why };
  }
  let silent = null;
  if (!tide) { // 16.11.: said, no longer silent · 18.12. (user: „Es steht Tide does Not answer“): said in the app's language, with why
    const why = later?.why ?? reachable.why ?? 'error';
    const code = why === 'error' && reachable.code ? ` (${reachable.code})` : ''; // 19.12. (user: „Warum nicht gefunden“): what the server answered, in the note itself
    report((ctx.t?.(why === 'error' ? 'menu.noTide' : `menu.tide.${why}`) ?? `join: tide does not answer (${tides.length})`) + code);
    // 19.12. (user: „bubble wird gar nicht angezeigt“): blocked in the browser or no network = the tide still comes in as
    // the hello bubble, the hello goes once it answers (sharing-engine asks again); a link gone (404) stays out. 01.01.: so
    // does one whose server turns my address away for now (user 31.12.: „tide nicht gefunden (500)“)
    if (!later) return false;
    tide = later.tide; silent = why;
  }
  const path = (url) => readPaste(url)?.path ?? url; // /s/<token> → its WebDAV path
  const readId = newSource(), dropId = newSource();
  for (const [id, url] of [[readId, tide.read], [dropId, tide.drop]]) { const grant = readPaste(url)?.grant; if (grant) await ctx.keychain.set(id, grant); } // a tide in the object storage: its two grants (read join/, add to hello/)
  await editAll(ctx, [...instead.map((n) => ({ remove: n })), { add: { label, path: path(tide.read), id: readId }, marks: ['show'] }, { add: { label, path: path(tide.drop), id: dropId } }]);
  if (silent) { (ctx.s.silent ??= new Map()).set(label, silent); return true; } // drawn as a hello bubble that waits; no hello into a tide that is silent
  ctx.s.silent?.delete(label);
  if (locked) { // a password given privately: paste it on +, then the hello goes out (share-add.js waitSecret)
    ctx.s.waitSecret = readId;
    ctx.s.waitSecretAlso = [dropId]; // both links of the tide open with the same password
    ctx.say(ctx.t('menu.secret'));
    return false;
  }
  return true; // the tide came in: drawn as a hello bubble; the own card dragged onto it says hello (helloToTide)
}

/** Onboarding (14.11.): the own card dragged onto the tide's hello bubble = hello, with the name sign. */
export async function helloToTide(ctx, label) {
  await sayHelloTo(ctx, label, { tide: true });
  return joins.get(label);
}

/** Why a tide that says nothing now is worth waiting for: its bubble stays, the hello goes by itself once it answers. */
export const answersLater = (why) => ['browser', 'offline', 'held'].includes(why);
/**
 * Does a tide answer? → true · 'password' (it asks for one: 401) · false. Why not stands in .why (18.12.):
 * 'gone' (404, 410: the link revoked or moved) · 'held' (429: its server turns my address away for now, 2-storage/refused.js, 01.01.) · 'offline' (the device has no network, or nothing came for LOOK_MS) · 'browser' (the web
 * app: the browser stopped the request before any answer – a Nextcloud without CORS for this page; the APK asks directly) · 'error'.
 * One asker per question (22.12.): several tides asked side by side each keep their own why.
 */
function tideAnswers() {
  const ask = async (tide) => {
    ask.why = null; ask.code = null;
    try {
      const p = readPaste(tide.read);
      const { store } = p?.kind === 'gateway' ? connect(p, { secret: p.grant, lineKnot }) : connect(p, {}); // object storage: the tide's read grant, asked with this device's line knot
      await within(LOOK_MS, store.list('')); // a server that takes the call and says nothing (22.12.): it counts as silent
      return true;
    } catch (err) {
      const text = String(err?.message ?? err);
      if (/: 401\b/.test(text)) return 'password';
      debugNote({ method: 'tide', where: 'read link', error: text.slice(0, 300), ms: 0 }); // 16.11.: why, in sign-debug.txt (CORS in the browser shows here)
      ask.why = silenceOf(err);
      ask.code = /: (\d{3})\b/.exec(text)?.[1] ?? (err?.name && err.name !== 'Error' ? err.name : null); // the status, else the kind of error
      return false;
    }
  };
  return ask;
}
/** Why a request came back without an answer (18.12.): 'gone' · 'held' (01.01.) · 'offline' · 'browser' · 'error'. */
export function silenceOf(err, { online = globalThis.navigator?.onLine, native = Boolean(globalThis.Capacitor?.isNativePlatform?.()) } = {}) {
  const text = String(err?.message ?? err ?? '');
  if (/: (404|410)\b/.test(text)) return 'gone';
  if (/: 429\b/.test(text)) return 'held';
  if (online === false || /^not reached in /.test(text)) return 'offline';
  if (err?.name === 'TypeError' || /Failed to fetch|Load failed|NetworkError|network error/i.test(text)) return native ? 'offline' : 'browser'; // no answer at all: in a browser that is CORS (the page may not ask that server), in the app the network
  return 'error';
}

/** A group's drop link, opened for writing: it only takes wavelets in and may refuse to be looked at (403), so it is not probed (14.11.). */
async function dropStoreOf(ctx, n) {
  const sp = ctx.s.open.get(n), entry = ctx.s.entries[n - 1], spec = sp?.spec ?? readPaste(entry?.path ?? '');
  if (spec?.kind !== 'link') return sp?.store ?? null;
  return connect({ ...spec, write: true, drop: true }, { secret: await ctx.keychain.get(entry.id) }).store;
}

const helloOut = new Map(); // label → the hello on its way (17.11.): a second call while it runs gets the same one, never a second hello
function sayHelloTo(ctx, label, opts = {}) {
  const key = `${ctx.person?.id ?? ''} ${label}`;
  if (!helloOut.has(key)) helloOut.set(key, sayHelloOnce(ctx, label, opts).finally(() => helloOut.delete(key)));
  return helloOut.get(key);
}
async function sayHelloOnce(ctx, label, { tide = false } = {}) {
  const before = await joins.get(label).catch(() => null);
  if (before?.helloPath && before.state === 'hello') return; // it is out and waits for its answer: said once
  const g = groupOf(ctx, label);
  if (!g) return;
  const open = await dropStoreOf(ctx, g.drop.n);
  if (!open) return;
  const drop = tide ? tideLinks(ctx.s.open.get(g.read.n)?.store, open) : open; // a tide's drop link is hello/ itself
  const keys = await deviceKeys();
  const device = { id: ctx.device, label: ctx.person.label, key: keys.markKnot.public };
  const takes = await ctx.helloTakes?.({ tide }).catch(() => []) ?? []; // the same to every moon (22.12., flow.js HELLO_TAKES)
  // the password of the account I ask for is made here (28.12., own-password.js), for the eyes of the moons this tide names: nothing that opens it comes back through join/
  const own = tide ? await moonsOfTide(ctx, { label, again: true }).then((moons) => ownPassword({ keychain: ctx.keychain, id: ownId(ctx.person, label), moons })).catch((err) => { debugNote({ method: 'hello', where: label, error: `no password of its own: ${String(err?.message ?? err).slice(0, 160)}`, ms: 0 }); return []; }) : [];
  const helloPath = await sayHello({ store: drop, device, markKnot: keys.markKnot, person: ctx.person, target: label, viewKnot: keys.viewKnot.public, lineKnot: keys.lineKnot.public, own, takes,
    onFile: (n) => { ctx.s.sent = n; ctx.draw?.(); } }); // name sign (and at the tide the password gestures) as takes of their own; a dot per wavelet on the line
  const us = [];
  for (const x of takes) for (const p of await wavelets(x.from, x.visual).catch(() => [x.visual])) us.push(readName(p.slice(p.lastIndexOf('/') + 1))?.u);
  await joins.set(label, { helloPath, state: 'hello', tide, ...(takes.length ? { takes: takes.map((x) => x.visual), us: us.filter(Boolean) } : {}) }); // takes, us: what went there, by the u_ of every wavelet, so that exactly this can be taken back – a moon who asked anew got others (withdrawAt)
}

/**
 * Member: for every group and every tide I said hello to, look for my join in join/ (through the read link); take it
 * and follow renewed links. → Map(label → 'tide' | 'hello' | 'ready' | 'join' | 'join-own' | 'within'), drawn as the growing
 * sharing icon (view/points.js): join-own = my own sharing point came along; shown complete once, then 'within'.
 * All at once (22.12.): a sharing point that stays silent holds its own state for LOOK_MS, the others are told meanwhile; a look
 * at it still under way is never doubled (following), so an answer is taken once.
 */
const following = new Map(); // person and label → the look at that tide under way
export async function followJoins(ctx) {
  const states = new Map(), looks = [];
  const points = ctx.points ? ctx.points().map((p) => p.label) : [ctx.tideLabel].filter(Boolean);
  for (const label of points) if (ctx.s.entries.some((e) => e.label === label) && !(await joins.get(label))) states.set(label, 'tide'); // in the list, no hello yet: a bubble to drag onto
  for (const t of (ctx.every ?? ctx.all)().filter((x) => x.drop)) { // every(): the tide too once it is no card any more (17.11.: its state was lost and the card came back)
    const mine = await joins.get(t.label);
    if (!mine) continue;
    states.set(t.label, mine.state);
    if (mine.state === 'join-own') await joins.set(t.label, { ...mine, state: 'within' }); // complete once more, then cards
    if (mine.state !== 'hello' && !(mine.tide && mine.account)) continue; // only a hello still waits for its answer; a joined device looks for a quiet note
    const read = ctx.s.open.get(t.n)?.store;
    const drop = await dropStoreOf(ctx, t.drop);
    if (read && drop) looks.push({ t, mine, read, drop });
  }
  await Promise.all(looks.map(({ t, mine, read, drop }) => {
    const key = `${ctx.person?.id ?? ''} ${t.label}`;
    if (!following.has(key)) following.set(key, followOne(ctx, states, { t, mine, read, drop }).finally(() => following.delete(key)));
    return within(LOOK_MS, following.get(key)).catch(() => { if (mine.state === 'hello' && mine.tapped) { states.set(t.label, 'ready'); ctx.s.joinWhy = 'notReachable'; } }); // silent: as it was – a tapped answer can be tapped again
  }));
  return states;
}

/** One of them: her answer taken, or – joined – a quiet note, a move, a new name. What changed goes into states. */
async function followOne(ctx, states, { t, mine, read, drop }) {
  const pinned = signerOfText(signerFor(ctx, t.label)); // the point names its signer: only what it (or whoever it certified) ambered counts here (27.11.)
  if (mine.state !== 'hello') { // the moon quieted this device (15.11.): it logs itself out, keys away, the tide again
    try {
      const u = readName(mine.helloPath.slice(mine.helloPath.lastIndexOf('/') + 1))?.u, tide = tideLinks(read, drop);
      const note = await quieted(tide, u, pinned ? await trustedSigners(pinned, await certificatesIn(tide).catch(() => [])) : null);
      if (note) { await ctx.logout?.(mine.account); await joins.set(t.label, null); states.set(t.label, 'tide'); return; }
      // her sharing point goes to another location (28.11., move.js): (always) = taken and connected now, the copy runs in the
      // background; (ask) = a card that waits until she taps it (takeMove). Once per note.
      const moved = await movedFor(tide, u, { viewKnotPrivate: (await deviceKeys()).viewKnot.privateKey, signers: pinned ? await trustedSigners(pinned, await certificatesIn(tide).catch(() => [])) : null }).catch(() => null);
      if (mine.moving && (await moveOver(ctx, mine.moving, tide).catch(() => false))) { await joins.set(t.label, { ...mine, moving: null }); return; } // everything over: the old location asked to go quiet (29.11.)
      if (moved && mine.moved !== moved.path) {
        if (moved.mark === 'ask') (ctx.s.movesWaiting ??= new Map()).set(moved.path, { ...moved, tide: t.label });
        else { await takeMove(ctx, moved); await joins.set(t.label, { ...mine, moved: moved.path, moving: { from: moved.from, to: moved.to.path } }); return; }
      }
      if (!mine.label) await joins.set(t.label, { ...mine, label: ctx.person.label }); // the name it joined with
      else if (ctx.person.label && mine.label !== ctx.person.label) { // renamed (15.11.): the moon is told, ambered, with the new name sign; the ID stays
        const keys = await deviceKeys();
        await sayRename({ store: tideLinks(read, drop), device: { id: ctx.device, label: ctx.person.label, key: keys.markKnot.public }, markKnot: keys.markKnot, person: ctx.person, account: mine.account.user, old: mine.label, takes: (await ctx.helloTakes?.({ tide: false }).catch(() => []) ?? []).map((x) => ({ ...x, words: ['rename'] })) }); // the name sign as a take of its own
        await joins.set(t.label, { ...mine, label: ctx.person.label });
      }
    } catch { /* not reachable now */ }
    return;
  }
  try {
    const both = mine.tide ? tideLinks(read, drop) // the tide: read link = join/, drop link = hello/
      : { read: (p) => read.read(p), write: (p, b) => drop.write(p, b), list: (p) => read.list(p) }; // read through one link, write through the other
    const paths = (await both.list('join/')).map((f) => f.path);
    const answer = answerFor(paths, mine.helloPath);
    if (!answer || answer === mine.answer) return;
    if (mine.tide && !mine.tapped && !isAgain(answer)) { states.set(t.label, 'ready'); return; } // the answer is there: a tap on join takes it (15.11.)
    const signersNow = async () => (mine.tide && pinned ? trustedSigners(pinned, await certificatesIn(both)) // the tidemark and whoever it certified (second device, paper)
      : signerKeys(readDescription(dec.decode(await both.read(mine.tide ? `join/${SELF}` : SELF)))));
    if (isAgain(answer)) { // the moon asks for new takes (15.11.): the hello bubble breathes again; tapped, my registration begins anew (22.12.)
      // 25.12.: with the two words it drew – and only a note a signer of this tide waveletmarked, about this very hello, says so
      // (as a quiet note): whoever merely reaches the storage, or lays a note for another hello under my name, moves nothing here
      const asked = await askedOf(both, answer, mine.helloPath, await signersNow());
      if (!asked) { debugNote({ method: 'join', where: t.label, error: 'an again-note that no signer of this tide waveletmarked for this hello: it says nothing', ms: 0 }); return; }
      const went = { helloPath: mine.helloPath, takes: mine.takes ?? [], us: mine.us ?? [] };
      await joins.setTries(t.label, [...(await joins.tries(t.label).catch(() => null) ?? []), went]).catch(() => {}); // what went there stays known: asked back with my hello (withdrawAt) – before, the first takes stayed with a moon who asked anew
      if (mine.tide) ctx.askAnew?.(t.label, asked.words);
      await joins.set(t.label, null);
      if (mine.tide) states.set(t.label, 'tide'); else states.delete(t.label);
      return;
    }
    const signers = await signersNow();
    const keys = await deviceKeys();
    const r = await join({ store: both, joinPath: answer, viewKnotPrivate: keys.viewKnot.privateKey, signers, device: { id: ctx.device }, markKnot: keys.markKnot, person: ctx.person });
    const own = await takeOwn(ctx, r, mine.tide ? t.label : null); // an account came along: my own Nextcloud appears (welcome.arrive)
    if (!mine.tide) await follow(ctx, groupOf(ctx, t.label)?.read ?? t, (r.sharingPoints ?? []).filter((sp) => sp.label === t.label)); // a group's renewed links; the tide stays as it is
    const state = own ? 'join-own' : 'join';
    await joins.set(t.label, { ...mine, answer, state, account: own || undefined });
    if (mine.tide) await ctx.keychain.remove?.(ownId(ctx.person, t.label)).catch(() => {}); // in, and said so: the word this device drew has done its work (01.01.: taken away before, a closed app stood there with an answer it could not open)
    await joins.setTries(t.label, null).catch(() => {}); // in: what I said before lies in my account there, the moon decides about it
    states.set(t.label, state);
  } catch (e) { // not there yet, or not waveletmarked by a signer: wait – and say why on the next tap (21.11.)
    const why = String(e?.message ?? e);
    if (mine.tapped) { states.set(t.label, 'ready'); ctx.s.joinWhy = /waveletmarked by a signer/.test(why) ? 'join.notSigner' : 'notReachable'; }
    debugNote({ method: 'join', where: t.label, error: why.slice(0, 200), ms: 0 });
  }
}

/**
 * The answer carried an account (secret with server, user, app password): the app password is swapped at once,
 * kept in the keychain, and my own Nextcloud comes into the list as a writable sharing point. tide: the label of the tide it
 * came through, or null (a group). → true if so.
 */
async function takeOwn(ctx, r, tide = null) {
  let s = null;
  try { s = r.secret ? JSON.parse(r.secret) : null; } catch { return false; }
  if (!s?.server && !Object.keys(s?.grants ?? {}).length) return false;
  const own = tide ? await ctx.keychain.get(ownId(ctx.person, tide)) : null; // the way in opens with the word this device drew (own-password.js)
  const { entries, password } = await arrive({ secret: r.secret, sharingPoints: r.sharingPoints ?? [], keychain: ctx.keychain, own });
  if (password) await ctx.keychain.set(loginId(s.server, s.user), password).catch(() => {}); // the number of my account stays here (01.01.): it is shown, and with it I set one of my own
  const mine = entries.find((e) => e.kind === 'gateway' && s.user && gatewayParts(e.path)?.prefix.startsWith(`${s.user}/`)); // her own folder in a bucket, new here or there already (22.12.: only a new one counted, so an answer read twice left her without an account)
  let added = false;
  for (const e of entries.filter((x) => ['nextcloud', 'gateway'].includes(x.kind))) { // gateway: own sharing point in the object storage, with its grant (21.11.)
    const there = ctx.s.entries.find((y) => y.path === e.path);
    if (there) { if (s.grants?.[e.id]) await ctx.keychain.set(there.id, s.grants[e.id]); continue; } // a group card (22.11.): her own grant replaces the tide's
    const hers = e.id === s.id || (s.user && gatewayParts(e.path)?.prefix.startsWith(`${s.user}/`)), away = hers && tide && tide !== ctx.tideLabel; // at a further sharing point (22.12.) her folder carries its name: two cards of one name were taken for the two links of a group
    await ctx.edit({ add: { label: away ? `${tide} · ${e.label}` : e.label, path: e.path, id: e.id }, marks: ['show', 'write'] });
    added = true;
  }
  return s.server || mine || added ? { server: s.server ?? null, user: s.user ?? null, ...(mine ? { path: mine.path } : {}) } : false; // kept with the join: a quiet note later logs exactly this account out; path: her folder in the bucket (22.12.)
}

/**
 * Device: a number of my account to the moons of the tide it came through (01.01., number-note.js). set = it counts already, this app set it; else the
 * moon is asked to – a page cannot, and a device that does not know the number that counts cannot either. → true once it is out; false = no moon to tell
 */
export async function sayNumberTo(ctx, label, { user, password, set }) {
  const tide = (ctx.every ?? ctx.all)().find((x) => x.label === label && x.drop), drop = tide ? await dropStoreOf(ctx, tide.drop) : null; // joined, the tide is no card any more: found among all (followJoins)
  if (!drop) throw new Error(`no drop link of ${label}`);
  const moons = await moonsOfTide(ctx, { label, again: true }), { markKnot } = await deviceKeys();
  return Boolean(await sayNumber({ store: tideLinks(ctx.s.open.get(tide.n)?.store, drop), by: ctx.person, device: ctx.device, markKnot, user, password, set, moons }));
}

/** A path without its last slash, to compare two ways of writing the same folder. */
const samePath = (a, b) => String(a ?? '').replace(/\/+$/, '') === String(b ?? '').replace(/\/+$/, '');

/**
 * Device: take a move (28.11., move.js) – the new sharing point comes into the list with its grant (welcome.arrive),
 * and the old one is connected to it: {} old → new (always), everything so far too; upkeep copies in the background.
 * A waiting (ask) move is taken by a tap. → true when the new sharing point is in the list
 */
export async function takeMove(ctx, moved, { tide = null } = {}) {
  const { entries } = await arrive({ secret: moved.secret, sharingPoints: [{ label: moved.to.label, path: moved.to.path, id: moved.to.id }], keychain: ctx.keychain });
  const e = entries.find((x) => samePath(x.path, moved.to.path));
  if (!e) return false;
  let to = ctx.s.entries.findIndex((x) => samePath(x.path, e.path)) + 1;
  if (!to) { await ctx.edit({ add: { label: e.label, path: e.path, id: e.id }, marks: ['show', 'write'] }); to = ctx.s.entries.findIndex((x) => samePath(x.path, e.path)) + 1; }
  const from = ctx.s.entries.findIndex((x) => samePath(x.path, moved.from.path)) + 1;
  if (from && to && from !== to) await ctx.edit({ rule: { from, to, mark: 'always', kinds: [], all: true }, on: true });
  if (tide) { const mine = await joins.get(tide); if (mine) await joins.set(tide, { ...mine, moved: moved.path, moving: { from: moved.from, to: moved.to.path } }); } // until everything is over (moveOver)
  ctx.s.movesWaiting?.delete(moved.path);
  return Boolean(to);
}

/**
 * Moon, in the background (28.11., user: where someone lies is not shown in the app): project.json "accounts" says
 * where accounts go; for every person in within/ of a tide who lies elsewhere, each of her devices gets a move note
 * (move.js movesFor). A target is one of project.json "gateways"; "(ask)" after it = she confirms. Into a Nextcloud:
 * not yet. At most every 5 min. → how many notes were written
 */
let moveLook = 0;
export async function movesDue(ctx, project, { now = Date.now(), every = 5 * 60_000 } = {}) {
  if (!project?.accounts || !ctx.moon || now - moveLook < every) return 0;
  moveLook = now;
  if (!(await signerHere(ctx))) return 0;
  const signer = await signerOf(ctx), buckets = gatewaysOf(project), first = projectTides(ctx, ctx.moonStore?.())[0];
  if (!first) return 0;
  // who lies where (29.11.): a Nextcloud account, else her bucket (locateIn); the notes go into the first tide only –
  // the spares get them by mirror.js, her device reads them where it joined
  const accounts = await listAccounts(ctx.moon, { tideThere: ctx.tideThere, locate: locateIn(ctx, project), skip: [project?.atlas, project?.moon, project?.groups, ctx.moon?.user] }).catch(() => []);
  const at = new Map(accounts.map((a) => [a.user.toLowerCase(), a.only === 'there' ? a.gateway : 'nextcloud']));
  const view = await tideView(first).catch(() => null);
  let n = 0;
  for (const f of view?.within ?? []) {
    const user = userOf(f.folder), aim = moveTarget(project.accounts, user);
    if (!user || !aim) continue;
    const { target, mark } = moveAim(aim), now_ = at.get(user) ?? (ctx.moon.server ? 'nextcloud' : gatewayOf(project));
    if (now_ === target || !(buckets.includes(target) || (target === 'nextcloud' && ctx.moon.server))) continue; // a bucket of the project or its Nextcloud, and not where she lies
    const from = now_ === 'nextcloud' ? { label: f.name, path: webdavUrl(ctx.moon.server, user, 'Sign') } : { label: f.name, path: `${now_.replace(/\/$/, '')}/s3/${user}/Sign/` };
    if (target === 'nextcloud') { // into the Nextcloud (29.11.): her account made or woken once, an app password per device
      const path = webdavUrl(ctx.moon.server, user, 'Sign');
      if (await allMoved(first, user, path).catch(() => true)) continue; // every device has its note: no new login password
      const placed = await nextcloudPlace({ moon: ctx.moon, person: { id: user, label: f.name }, quota: ctx.quota ?? QUOTA, atlas: ctx.atlasUser, group: ctx.group }).catch(() => null);
      if (!placed) continue;
      await noteNumber(ctx, first, { ...placed.login, folder: f.folder }).catch(() => {}); // drawn here: kept where the moon reads it (01.01.)
      n += await movesFor({ tide: first, user, label: f.name, from, into: { path: placed.path, secret: (ask, id) => deviceAccess(placed.login, id) }, mark, signer, now }).catch(() => 0);
      continue;
    }
    n += await movesFor({ tide: first, user, label: f.name, from, gateway: target, mark, signer, whole: (await wholeHere(ctx))?.grant ?? null, now }).catch(() => 0);
  }
  return n;
}

/**
 * Moon, in the background (28.11., user: any instance can stand alone): the spare tide keeps the same hello/ join/
 * within/ quiet/ as the first (project.json "tides": the first is where people come in) – 8-join/mirror.js. Both
 * tides must be reachable for the moon: the Nextcloud tide (its folder, from the links) and the tide moon/ of the first
 * bucket. At most every 5 min. → the counts, or null when there is nothing to mirror
 */
let mirrorLook = 0;
export async function mirrorDue(ctx, project, { now = Date.now(), every = 5 * 60_000 } = {}) {
  const all = projectTides(ctx, ctx.moonStore?.());
  if (!ctx.moon || !tidesOf(project).length || all.length < 2 || now - mirrorLook < every) return null;
  mirrorLook = now;
  return mirrorTides(all[0], all.slice(1)).catch(() => null); // the first of project.json → the Nextcloud tide and every bucket's (29.11.)
}

/**
 * Device (29.11.): is everything over at the new location? The rule old → new has run since it was made and copied
 * nothing more (upkeep: ok, 0). Then the old location is asked to go quiet (move.js askQuiet, waveletmarked by this device,
 * into the tide's hello/), the rule and the old card go – a removed card leaves its move note as before. → true when asked
 */
async function moveOver(ctx, moving, tide) {
  const from = ctx.s.entries.findIndex((x) => samePath(x.path, moving.from.path)) + 1, to = ctx.s.entries.findIndex((x) => samePath(x.path, moving.to)) + 1;
  if (!to) return false;
  if (!from) return true; // the old card is gone already: nothing left to ask for
  const rule = ctx.s.rules?.find((r) => r.from === from && r.to === to && r.mark === 'always');
  const run = ctx.s.runs?.get(to);
  if (!rule || !ctx.s.last?.[ruleKey(rule)] || run?.state !== 'ok' || run.copied) return false; // not run yet, or still copying
  const keys = await deviceKeys();
  await askQuiet({ store: tide, from: moving.from, device: ctx.device, person: ctx.person, markKnot: keys.markKnot });
  await ctx.edit({ rule, on: false }).catch(() => {});
  await ctx.edit({ remove: from }).catch(() => {});
  return true;
}

/**
 * Moon, in the background (29.11.): an old location asked to go quiet by one of her own devices (move.js quietAsks) –
 * her old Nextcloud account rests (nothing in a bucket), or her fjord in the old bucket rests. The ask moves to quiet/
 * as the record. Only in the first tide (the spares get it by mirror.js). → how many went quiet
 */
export async function quietDue(ctx, project) {
  const first = projectTides(ctx, ctx.moonStore?.())[0];
  if (!ctx.moon || !first) return 0;
  let n = 0;
  for (const ask of await quietAsks(first)) {
    const bucket = gatewaysOf(project).find((g) => ask.from.path.startsWith(g));
    const done = bucket ? setEnabled(ctx.moon, ask.user, false, { thereOnly: true, gateway: bucket })
      : ctx.moon.server && ask.from.path.includes('/remote.php/dav/files/') ? setEnabled(ctx.moon, ask.user, false, { nextcloudOnly: true }) : null;
    if (!done) continue;
    try { await done; await first.move(ask.path, `quiet/${ask.path.slice(ask.path.lastIndexOf('/') + 1)}`); n += 1; } catch { /* again at the next look */ }
  }
  return n;
}

/** Renewed links in a join: replace the group's two entries when the paths changed. */
async function follow(ctx, card, sharingPoints) {
  const now = [card.n, card.drop].map((n) => ctx.s.entries[n - 1].path);
  const next = sharingPoints.map((x) => x.path);
  if (next.every((p) => now.includes(p))) return;
  for (const x of [Math.max(card.n, card.drop), Math.min(card.n, card.drop)]) await ctx.edit({ remove: x });
  for (const [i, sp] of sharingPoints.entries()) await ctx.edit({ add: { label: card.label, path: sp.path, id: newSource() }, marks: i === 0 ? ['show'] : [] });
}

/**
 * A person taken off this device (16.11., ↓ on her small circle): her hello at every tide where it still waits goes back – a remove
 * request for the hello and every wavelet of the takes that went with it, waveletmarked by this device (the signer's app honours
 * it by itself: groupUpkeep → honorRemove). points (22.12.): the sharing points with a moon she knows, the project's when none are named.
 * → true if a request went out. The person's wavelets on the device stay.
 */
export async function withdrawHello(ctx, who, { points = [ctx.project], ...tools }) {
  const sent = await Promise.all(points.filter(Boolean).map((p) => withdrawAt(ctx, who, p, tools).catch((err) => { debugNote({ method: 'withdraw', where: p.label || 'Sign', error: String(err?.message ?? err).slice(0, 200), ms: 0 }); return false; })));
  return sent.some(Boolean);
}
async function withdrawAt(ctx, who, point, { own, takeWavelets, askRemove }) {
  const label = point.label || 'Sign';
  const mine = await joins.getFor(label, who.id).catch(() => null), tries = await joins.triesFor(label, who.id).catch(() => null) ?? [];
  if (mine?.state === 'within' || (!mine?.helloPath && !tries.length)) return false; // nothing waiting at the tide (in within/ she is an account: the moon decides)
  const keyOf = (k) => globalThis.signPersons?.keyOf?.(k, who.id) ?? k;
  let visuals = mine?.takes ?? []; // what went with this hello (22.12.); one said before that: the takes kept now
  if (mine?.helloPath && !visuals.length) try { visuals = [pocket.get(keyOf('sign.nameSign')), ...pocket.json(keyOf('sign.passwords'), [])].filter(Boolean); } catch { /* none */ }
  // and what went before a moon asked for new takes (25.12.): her earlier hellos there and their takes come back with it
  const us = await withdrawUs([...(mine?.helloPath ? [{ ...mine, takes: visuals }] : []), ...tries], (v) => takeWavelets(own, v));
  const strands = us.map((u, i) => ({ name: `chain.${i + 1}`, id: { q: ctx.device, n: who.id, u } }));
  const d = tidesOf(point)[0], to = d ? readPaste(d.drop) : null;
  if (!to || !strands.length) return false;
  const drop = to.kind === 'gateway' ? connect({ ...to, drop: true }, { secret: to.grant, lineKnot }).store // a bucket's tide (22.12.): asked with its grant and this device's line knot – before, the request never went out
    : connect({ ...to, write: true, drop: true }, {}).store;
  const keys = await deviceKeys();
  await askRemove({ store: tideLinks(drop, drop), strands, device: ctx.device, person: { id: who.id, label: who.label }, markKnot: keys.markKnot });
  await joins.setFor(label, who.id, null);
  await joins.setTriesFor(label, who.id, null).catch(() => {});
  return true;
}
/**
 * The u_ of everything some hellos brought: each hello's own, and every wavelet of the takes that went with it – as kept when
 * it went (us), else read from the takes on the device (waveletsOf(visual) → paths; a take that left the device: its visual alone).
 * said: [{ helloPath, takes: [visual paths], us? }] → [u_…], each once
 */
export async function withdrawUs(said, waveletsOf) {
  const us = new Set(), uOf = (p) => readName(p.slice(p.lastIndexOf('/') + 1))?.u;
  for (const h of said) {
    us.add(uOf(h.helloPath));
    if (h.us?.length) { for (const u of h.us) us.add(u); continue; }
    for (const v of h.takes ?? []) for (const p of await Promise.resolve(waveletsOf(v)).catch(() => [v])) us.add(uOf(p));
  }
  return [...us].filter(Boolean);
}

/**
 * Keys that wait in her folders (29.11., gateway PIN=on, gateway [Code SharingPoints]/pins.mjs): a key the moon gave past her waits for her
 * yes or no, else counts after 14 days. Asked at every own gateway card without a side in an account folder, at most
 * every 5 min. → how many wait (in ctx.s.pinsWaiting: key → { root, key, by, since, api, grant }), or null when not due.
 * Limits: one ask per own folder per look; a gateway without PIN answers 400, taken as nothing waiting.
 */
export async function pinsDue(ctx, { now = Date.now(), every = 5 * 60_000, fetch = globalThis.fetch.bind(globalThis) } = {}) {
  if (now - (ctx.s.pinsAt ?? 0) < every) return null;
  ctx.s.pinsAt = now;
  const out = new Map();
  for (const e of ctx.s.entries ?? []) {
    const p = gatewayParts(e.path);
    if (!p || p.side || !p.prefix || /^(moon|groups|atlas)\//.test(p.prefix)) continue;
    const root = `${p.prefix.split('/')[0]}/`, grant = await ctx.keychain.get(e.id).catch(() => null);
    if (!grant) continue;
    try {
      const r = await askGateway({ api: p.api, lineKnot, fetch }, 'pins', root, null, null, { grant });
      for (const w of r.waiting ?? []) if (!w.no) out.set(w.key, { ...w, root, api: p.api, grant });
    } catch { /* PIN off there, or not reachable now */ }
  }
  ctx.s.pinsWaiting = out;
  return out.size;
}

/** Her yes (the key counts now) or no (it never counts, until yes) to a key waiting in her folder. */
export async function answerPin(ctx, w, yes, { fetch = globalThis.fetch.bind(globalThis) } = {}) {
  await askGateway({ api: w.api, lineKnot, fetch }, 'pin', w.root, w.key, yes ? 'yes' : 'no', { grant: w.grant });
  ctx.s.pinsWaiting?.delete(w.key);
}
