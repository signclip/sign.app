// group.js — a group = one folder somewhere (a teacher's Sciebo, any Nextcloud) with two links.
//
// Purpose:   decided 13.11.: groups are no accounts on our Nextcloud. The person who owns the folder is
//            its signer and makes two public links once:
//              read link   everyone sees the group in Similar; join/ is read through it
//              drop link   "Wavelet drop": takes go in, nobody sees what is there; hello lands here too
//            Members get both links ambered in their join (hello back). Nobody is added or removed by
//            hand: the links are not personal. When a link is no longer safe, the signer renews both with
//            one tap: new links, old ones stopped, a new ambered join for every member still in.
// Depends:   2-storage/nextcloud.js (readOnlyLink, dropLink, stopShare), join.js (helloBack)
// Test:      tests/join.test.mjs
// Tide:      the project's tide (project.json) splits the links (decided 13.11.): the read link shows only the
//            folder join/ (with a copy of the description, for the signer's keys), the drop link takes only
//            into hello/. So nobody reads the hellos and name signs through the tide. tideLinks() maps both.
// Object storage (22.11., user: "auch für die Gruppen"): the folder lies in the owner's sharing point behind the gateway;
//            instead of two links two tide grants (grant.js: line *, r and a), chained to the owner's own grant and
//            waveletmarked by her mark knot, travel in the invitation. A member's hello back carries her own grant (her access
//            key, ra) for both cards: renewing the tide (new tide grants, the old ones revoked) leaves members as they are.
// Limits:    two shares per group on the owner's server; renewing = 2 + n requests (n members) · a drop is open
//            to anyone: every hello is read, each once (once.js; 29.11.: no count), only ambered ones are shown; the
//            rest is counted as junk (set a small quota on the drop's account so a flood cannot fill more).

import { keyText } from '../1-model/amber.js';
import { helloBack, answered, readHello } from './join.js';
import { nameOf, isAside } from './state.js';
import { readName } from '../1-model/wavelet-name.js';
import { msOf } from '../1-model/time.js';
import { checkWitness } from '../1-model/crypto.js';
import { SELF } from '../2-storage/layout.js';
import { ExistsError } from '../2-storage/memory.js';
import { gatewayParts, packGrant } from '../2-storage/spec.js';
import { newSource } from '../1-model/ids.js';
import { makeGrant, chainOf } from './grant.js';
import { once } from '../2-storage/once.js';

const dec = new TextDecoder();
/** Hellos read per look into a drop: the newest; a flood of junk costs at most this many reads. */

/**
 * Make the two links of a group folder. nc: the owner's Nextcloud · folder: path in the owner's tree ·
 * label: name of the group. → { read: { id, webdav }, drop: { id, webdav }, sharingPoints }
 * sharingPoints: the two definitions a member gets (same name = one card in the app).
 */
export async function makeGroup(nc, { folder, label, password = undefined }) {
  const read = await nc.readOnlyLink({ path: folder, password });
  const drop = await nc.dropLink({ path: folder, password });
  return { read, drop, sharingPoints: linksOf(label, read, drop) };
}

/**
 * A group in the object storage: path = the owner's sharing point there (the group folder), grants = her own chain
 * (w). → { gateway: { grants }, read: { chain }, drop: { chain }, sharingPoints } — chain = her chain + the tide grant.
 */
export async function gatewayGroup({ path, grants, label, signer, now = Date.now() }) {
  const p = gatewayParts(path), own = chainOf(grants);
  const tide = async (rights) => [...own, await makeGrant({ signer, lineKnot: '*', prefix: p.prefix, rights, now })];
  const at = `${p.base}/s3/${p.prefix}`;
  return { gateway: { grants: own }, read: { chain: await tide('r') }, drop: { chain: await tide('a') }, sharingPoints: [{ label, path: `${at}#read`, id: null }, { label, path: `${at}#add`, id: null }] };
}

/**
 * The project's tide in the object storage (27.11., user: "die tide ist einfach ein Ordner im moon-Konto oder auf dem
 * Objektspeicher"): the moon's own folder there, <gateway>/s3/moon/. Two grants waveletmarked by the signer, for any access
 * key: read only join/, add only into hello/ – so nobody reads the hellos and name signs through the tide, as with the
 * two links of a Nextcloud tide. → { read, drop }: the two lines project.json keeps in "tides", like a group's invitation.
 */
export async function gatewayTide({ gateway, signer, folder = TIDE_THERE, now = Date.now() }) {
  const at = `${String(gateway).replace(/\/$/, '')}/s3/${folder}`;
  const line = async (part, side, rights) => `${at}${part}/#${side}=${packGrant([await makeGrant({ signer, lineKnot: '*', prefix: `${folder}${part}/`, rights, now })])}`;
  return { read: await line('join', 'read', 'r'), drop: await line('hello', 'add', 'a') };
}
export const TIDE_THERE = 'moon/';

/**
 * The project's tides as project.json keeps them (28.11., user: everything is said by hello · join · within · quiet): "tides": [{ "hello": the drop link (hello/, add only), "join": the read link (join/) }], several =
 * tried in order. Only this form, no older keys. → [{ read, drop }] as the links are used inside (read = join/, drop = hello/).
 */
/**
 * The object storages of the project (28.11., user: "wir können auch mehrere Buckets haben"): project.json "gateways",
 * one gateway per bucket, each with its own tide moon/ and its own moon. The first is where the project's own
 * folders (tide, Groups) lie and where a hello through the object storage makes an account; the others are locations a
 * person's sharing point can go to (move.js). Only this key, no older one. → [url]
 */
export const gatewaysOf = (project) => (Array.isArray(project?.gateways) ? project.gateways : []).map((g) => String(g ?? '').trim()).filter(Boolean);
/** The first object storage of the project, or null. */
export const gatewayOf = (project) => gatewaysOf(project)[0] ?? null;

/**
 * What project.json takes from a moon device, as one text to paste (08.12., TODO tide: „the copied tide text carries the
 * signer line“): "tides" – the Nextcloud tide first (where people come in), then one per bucket in the order of
 * "gateways" – and "signer" – this device's tidemark and the paper's, each `q_… z_…`, one line each.
 * tides: [{ read, drop }] (null and doubles drop out) · signers: ['q_… z_…'] → text, or null when there is nothing to say
 */
export function tideText({ tides = [], signers = [] } = {}) {
  const seen = new Set(), t = tides.filter((d) => d?.read && d?.drop && !seen.has(d.read) && seen.add(d.read)).map((d) => ({ hello: d.drop, join: d.read }));
  const s = [...new Set(signers.map((x) => String(x ?? '').trim()).filter((x) => /^q_\S+ z_\S+$/.test(x)))];
  const parts = [...(t.length ? [`"tides": ${JSON.stringify(t, null, 2)}`] : []), ...(s.length ? [`"signer": ${JSON.stringify(s.join('\n'))}`] : [])];
  return parts.length ? parts.join(',\n') : null;
}

export const tidesOf = (project) => (Array.isArray(project?.tides) ? project.tides : []).filter((d) => d?.hello && d?.join).map((d) => ({ read: d.join, drop: d.hello }));

const linksOf = (label, read, drop) => [{ label, path: read.webdav, id: null }, { label, path: drop.webdav, id: null }];

/**
 * Hello back for one member: the group's two links, ambered for the asking device. store: the group
 * folder as the signer reaches it (own account) · helloPath: the member's hello in hello/.
 */
export async function welcomeToGroup({ store, helloPath, group, signer, now = Date.now() }) {
  await describeJoin(store);
  // group.key (27.11., user: end to end everywhere): the view all travels in the ambered hello back, per sharing point
  const keysFor = (sps) => (group.key ? { keys: Object.fromEntries(sps.map((x) => [x.id ?? x.path, keyText(group.key)])) } : {});
  if (!group.gateway) return helloBack({ store, helloPath, secret: group.key ? JSON.stringify(keysFor(group.sharingPoints)) : '', sharingPoints: group.sharingPoints, signer, now });
  const ask = readHello(dec.decode(await store.read(helloPath))), p = gatewayParts(group.sharingPoints[0].path);
  const sharingPoints = group.sharingPoints.map((x) => ({ ...x, id: newSource() }));
  const mine = ask.lineKnot ? JSON.stringify([...chainOf(group.gateway.grants), await makeGrant({ signer, device: ask.device, lineKnot: ask.lineKnot, prefix: p.prefix, rights: 'ra', now })]) : null; // her own grant; a device without line knot keeps the tide's
  const grants = Object.fromEntries(sharingPoints.map((x, i) => [x.id, mine ?? JSON.stringify((i ? group.drop : group.read)?.chain ?? [])]));
  return helloBack({ store, helloPath, secret: JSON.stringify({ grants, ...keysFor(sharingPoints) }), sharingPoints, signer, now });
}

/**
 * Renew both links (a link was passed on, someone has to go): new links, the old ones stopped, and a
 * new ambered join for every member still in. members: hello paths of those who stay. tokens: [token of the
 * group's own links] (16.11.: only those stop; a link given out to view, outside the app, stays as it is).
 * → { group (the new links), joins: [path] }
 */
export async function renewGroup(nc, { folder, label, tokens = [], store, members, signer, password = undefined, now = Date.now() }) {
  const before = (await nc.linksOf(folder)).filter((l) => tokens.includes(l.token)).map((l) => l.id); // only the group's own links
  const group = await makeGroup(nc, { folder, label, password });
  for (const id of before) await nc.stopShare(id);
  const joins = [];
  for (const helloPath of members) joins.push(await welcomeToGroup({ store, helloPath, group, signer, now }));
  return { group, joins };
}

/** The invitation a signer hands out (one paste brings the whole group in): name, read link, drop link (object storage: the two cards with their tide grants). */
export const invitation = (label, group) => (group.gateway
  ? [label, ...group.sharingPoints.map((x, i) => `${x.path}=${packGrant((i ? group.drop : group.read).chain)}`)]
  : [label, group.read.webdav, group.drop.webdav]).join('\n');

/**
 * Hellos in the group folder still without an answer in join/. store: the folder as the signer reaches
 * it. → [helloPath], with .aside = those the moon set aside (22.12., tide.js setAside; they wait for nothing by themselves). Of
 * what one device said for one person the newest counts: an earlier try is not shown, it goes where the newest goes.
 */
export async function waitingHellos(store, { onStep = null, now = Date.now() } = {}) { // onStep(checked, of): the moon sees the hellos being checked (17.12., bloom-work.js)
  const listed = await store.list(), paths = listed.map((f) => f.path), size = new Map(listed.map((f) => [f.path, f.size]));
  const named = paths.filter((p) => p.startsWith('hello/') && p.endsWith('.chain.sign') && /\(hello /.test(p));
  // the drop is open to anyone (spam): every hello is read, each once (once.js, 29.11.: all, one after another),
  // newest first; only a hello waveletmarked by the mark knot it names counts; everything else is only counted (junk)
  const newest = named.sort((a, b) => (readName(nameOf(b))?.time ?? '').localeCompare(readName(nameOf(a))?.time ?? ''));
  const out = [], aside = [], junk = [], said = new Set();
  let checked = 0;
  const asks = newest.filter((h) => !answered(paths, h)).length; // an answered one is read only to know what came before it
  onStep?.(0, asks);
  for (const h of newest) {
    const from = await once(store, { path: h, size: size.get(h) }, async () => saidBy(dec.decode(await store.read(h)))), waits = !answered(paths, h);
    if (waits) onStep?.(checked += 1, asks);
    if (!from) { if (waits) junk.push(h); continue; }
    if (waits && !said.has(from)) (isAside(h) ? aside : out).push(h);
    said.add(from);
  }
  Object.defineProperty(out, 'aside', { value: aside });
  Object.defineProperty(out, 'junk', { value: junk.length }); // named like a hello, but not one
  Object.defineProperty(out, 'junkPaths', { value: junk }); // which ones (17.12.: said in sign-debug.txt, so the moon sees what came)
  Object.defineProperty(out, 'arriving', { value: arrivingHellos(paths, now) });
  return out;
}

/** How long a hello's takes may lie in hello/ without their hello and still count as coming in (its upload runs): 15 min. */
export const ARRIVING_MS = 15 * 60_000;
/**
 * Someone is saying hello right now (17.12., user: „ich sehe als moon nicht das was in den Ordner aufgenommen wird“): her takes
 * land in hello/ first, the hello last (join.js) – takes of a person whose hello is not there yet, younger than ARRIVING_MS
 * by their names' time (UTC). paths: the tide's listing → [{ name, files }] (one per person)
 */
export function arrivingHellos(paths, now = Date.now()) {
  const here = paths.filter((p) => p.startsWith('hello/') && p.indexOf('/', 6) < 0);
  const helloOf = new Map(); // name → the time of her newest hello: a take from before it came with it, a later one is on its way (22.12.: a hello set aside stays for long)
  const second = (n) => (n.time ?? '').slice(0, 19); // a take's time carries its length behind
  for (const n of here.filter((p) => p.endsWith('.chain.sign') && /\(hello /.test(p)).map((p) => readName(nameOf(p)))) if (n?.person && !(helloOf.get(n.person) > second(n))) helloOf.set(n.person, second(n));
  const by = new Map();
  for (const p of here) {
    if (/\(hello |\(join |\(quiet |\(rename /.test(p) || p.endsWith('.chain.sign')) continue; // hellos, markers, requests: not a take on its way
    const n = readName(nameOf(p));
    if (!n?.person || second(n) <= (helloOf.get(n.person) ?? '')) continue;
    const at = n.time ? msOf(n.time.split(' ').slice(0, 2).join(' ')) : NaN;
    if (!Number.isFinite(at) || now - at > ARRIVING_MS) continue; // left behind long ago: an upload that broke off, not one coming
    by.set(n.person, (by.get(n.person) ?? 0) + 1);
  }
  return [...by].map(([name, files]) => ({ name, files }));
}

/** A hello counts only when it is waveletmarked (y_) by the mark knot it carries (it can only come from that device). */
export async function waveletmarkedHello(text) { return Boolean(await saidBy(text)); }

/** The devices that said hello in a store (28.12. from share-swarm.js: amber asks for them too, with or without a swarm), as cards → [{ label, id, key, path, viewKnot, lineKnot, person }]; a store that does not list hello/ = []. */
export async function hellosIn(store) {
  const wavelets = (await store.list('hello/').catch(() => [])).filter((f) => f.path.endsWith('.chain.sign') && /\(hello /.test(f.path))
    .sort((a, b) => (a.path < b.path ? 1 : -1)); // every hello (29.11., no count)
  const out = [];
  for (const f of wavelets) {
    try {
      const text = dec.decode(await store.read(f.path));
      if (!(await waveletmarkedHello(text))) continue;
      const h = readHello(text);
      out.push({ label: h.person.label, id: h.device.id, key: h.device.key, path: f.path, viewKnot: h.viewKnot, lineKnot: h.lineKnot, person: h.person }); // viewKnot, lineKnot: what sharing to her alone needs (share-give.js)
    } catch { /* not a hello */ }
  }
  return out;
}
/** Which device said a hello for whom: "z_ n_" of a hello that counts – by the key, so nobody else can say one that stands before hers –, else false. */
async function saidBy(text) {
  try { const h = readHello(text); return (await checkWitness(h.device.key, text)) && `${h.device.key} ${h.person.id}`; } catch { return false; }
}

/** A copy of the folder's description in join/: a tide's read link shows only join/, and the signer's keys are in it. */
export async function describeJoin(store) {
  let text;
  try { text = await store.read(SELF); } catch { return; } // a folder without description: nothing to copy
  try { await store.write(`join/${SELF}`, text); } catch (err) { if (!(err instanceof ExistsError)) throw err; }
}

/**
 * A tide's two links as one store with the usual paths: join/x is read at the root of the read link, hello/x is
 * written at the root of the drop link, the description is the copy in join/.
 */
export function tideLinks(read, drop) {
  const strip = (p, part) => (p.startsWith(part) ? p.slice(part.length) : p);
  return {
    list: async (p = '') => (p.startsWith('join/') ? (await read.list(strip(p, 'join/'))).map((f) => ({ ...f, path: `join/${f.path}` })) : read.list(p)),
    read: (p) => read.read(strip(p, 'join/')),
    write: (p, bytes) => drop.write(strip(p, 'hello/'), bytes),
  };
}
