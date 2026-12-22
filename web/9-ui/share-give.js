// share-give.js — a group without a chain, at the surface (28.11., user: "Setze Oberfläche vollständig um"): what a
//            tap and a hold on a person in an open group do, and what waits for me at the tides of my groups.
//
// Purpose:   in an open group everyone within is a bubble (swarm-view.js). On her bubble:
//              tap    a take lies in the button → this take goes to her now: ambered for her device, left at the
//                     group's tide (4-save/share-take.js into a AmberedDrop)
//              hold   always ↔ off: my grant for my own folder to her device (8-join/give.js alwaysFor, giveAlways);
//                     held again = that grant is revoked at the gateway (it stops counting within ≤ 60 s)
//            What waits for this device at the tides of my groups shows as cards that wait (dashed blue):
//              tap    a grant: her folder becomes a card of mine (read only, shown in Similar), its chain with my keys
//                     · a take: its wavelets come into my own wavelets
//              ↓      not now: this device remembers the note and does not show it again
//            Someone onto a group card (28.11., user: "jemand einer Gruppe zuordnen durch Draufziehen"): her bubble
//            carried out of an open group, or her card (a grant I took from her), dropped on another group's card =
//            that group's invitation, ambered for her device at the tide of a group we share. On her side a card that
//            waits with the group's name: tap = the group comes in and her hello goes out (share-group.js
//            bringInvitation), as if she had pasted the invitation.
//            The tide of a group is not mine to clear, so nothing moves there: what was taken or put aside is kept on
//            this device ('sign.taken'), what I gave too ('sign.given': her device → my grant's id).
// Depends:   8-join (give, amber-drop, grant), 4-save/share-take.js, 2-storage/gateway-store.js, 1-model/ids.js;
//            the engine's ctx (s.entries, keychain, person, device, edit); everything else is handed in
// Test:      tests/gateway.test.mjs (two devices at one gateway, no browser)
// Limits:    object storage only: hello/ of the group must be listable by its members (a Nextcloud drop link is not)
//            · a bubble is one device: a person with two devices is held twice · her hello must be among the newest
//            50 of the group (share-swarm.js HELLOS), else her bubble shakes · ≤ 6 groups looked at per opening
//            (GROUPS), ≤ 50 notes per tide (limit drop.notes) · what I gave and what I took is remembered on this
//            device only (≤ 500 and ≤ 200 entries): a second device of mine does not show it, the grant counts there
//            all the same · a grant given cannot be taken back from her tide, only revoked · an invitation goes only
//            where I hold the group's tide (its tide grants, or w on its folder: then new tide grants are made) – a
//            member whose cards hold her own grant cannot pass the group on; a Nextcloud group with a password neither.

import { alwaysFor, giveAlways, takeGiven, givenWaiting } from '../8-join/give.js';
import { AmberedDrop, acceptDrop } from '../8-join/amber-drop.js';
import { dropInto } from '../8-join/group-points.js';
import { readGrant, chainOf, whenOf } from '../8-join/grant.js';
import { shareTake } from '../4-save/share-take.js';
import { GatewayStore, gatewayParts } from '../2-storage/gateway-store.js';
import { newSource } from '../1-model/ids.js';
import { inviteTo, takeInvitation } from '../8-join/give.js';
import { invitation, gatewayGroup } from '../8-join/group.js';
import { bringInvitation } from './share-group.js';
import { packGrant } from '../2-storage/spec.js';

export const GROUPS = 6, GIVEN = 500, TAKEN = 200, CARDS = 200;
const KINDS = ['v', 'a', 'x', 'l'];

/** My own folder in the object storage: the card of mine there whose chain ends in my own grant (w, for my key alone). at (22.12.): a path in the bucket that comes first when I have a folder in several. */
export async function ownFolder(entries, keychain, { at = null } = {}) {
  const base = gatewayParts(at ?? '')?.base, there = (e) => Number(gatewayParts(e.path ?? '')?.base === base);
  for (const entry of base ? [...entries].sort((a, b) => there(b) - there(a)) : entries) {
    const parts = gatewayParts(entry.path ?? '');
    if (!parts || parts.side) continue;
    const kept = await Promise.resolve(keychain.get(entry.id)).catch(() => null), chain = chainOf(kept), grant = readGrant(chain.at(-1) ?? '');
    if (grant && grant.rights.includes('w') && grant.lineKnot !== '*' && !/^(groups|moon)\//.test(grant.prefix) && parts.prefix.startsWith(grant.prefix)) return { entry, chain, grant, parts };
  }
  return null;
}

/**
 * ctx: the engine's (s, keychain, person, device, edit, draw) · own: this device's wavelets · keys: async () => mark knots
 * { markKnot, viewKnot, lineKnot } · lastChain: async () => the take in the button (its chain's path) or null · once: the
 * strands held for this one share · sides(label): the group's stores { read: [], drop, full } · card(id): her hello
 * as read in the open group { label, id, key, viewKnot, lineKnot } · kept / keep: small things on this device.
 */
export function givePart(ctx, { own, keys, lastChain, once = () => null, sides, card, kept, keep, onTaken = () => {}, see = async () => null, pointsFor = async () => [], openDrop = async () => null, now = () => Date.now(), fetch = undefined }) {
  const st = { waiting: [] };
  const given = () => { const g = kept('sign.given'); return g && typeof g === 'object' && !Array.isArray(g) ? g : {}; };
  const taken = () => { const l = kept('sign.taken'); return Array.isArray(l) ? l : []; };
  const done = (path) => { keep('sign.taken', [...taken().filter((p) => p !== path), path].slice(-TAKEN)); st.waiting = st.waiting.filter((x) => x.path !== path); };
  const sender = (k) => ({ person: ctx.person, device: { id: ctx.device, label: ctx.person.label, key: k.markKnot.public }, markKnot: k.markKnot });
  const tideOf = (label) => { const side = sides(label); return side.full ?? side.drop ?? null; };
  const pathOf = (label) => ctx.s.entries.find((e) => e.label === label && gatewayParts(e.path ?? ''))?.path ?? '';

  /** Tap on her: the take in the button goes to her now, ambered at the group's tide. → 'sent' | 'nothing' (no take) | 'no' (her keys or the tide are missing) */
  async function tap(label, id) {
    const c = card(id), tide = tideOf(label), chainPath = await lastChain();
    if (!chainPath) return 'nothing';
    const points = c ? await pointsFor(label, c.person?.id ?? c.id).catch(() => []) : []; // where she receives in this group (29.11., group-points.js): straight there
    if (points.length) {
      const k = await keys(), at = now();
      let sent = 0;
      for (const p of points) {
        const drop = await dropInto(p, { open: openDrop, from: sender(k), now: at }).catch(() => null);
        if (!drop) continue;
        const r = await shareTake({ own, chainPath, device: ctx.device, person: ctx.person, now: at, once: once(), markKnot: k.markKnot,
          targets: [{ entry: { label: p.label, path: p.drop.path, id: p.for.id, always: KINDS }, description: { kinds: KINDS }, store: drop }] });
        if (r.shared.length) { await drop.send(); sent++; }
      }
      return sent ? 'sent' : 'no';
    }
    if (!c?.viewKnot || !tide) return 'no';
    const k = await keys(), at = now(), drop = new AmberedDrop({ tide, to: [{ id: c.id, viewKnot: c.viewKnot }], from: sender(k), now: at });
    const r = await shareTake({ own, chainPath, device: ctx.device, person: ctx.person, now: at, once: once(), markKnot: k.markKnot,
      targets: [{ entry: { label: c.label, path: pathOf(label), id: c.id, always: KINDS }, description: { kinds: KINDS }, store: drop }] });
    if (!r.shared.length) return 'nothing';
    await drop.send();
    return 'sent';
  }

  /** Hold on her: always ↔ off. → 'always' | 'off' | 'no' (no folder of mine there, or her hello names no line knot) */
  async function hold(label, id) {
    const c = card(id), tide = tideOf(label), mine = await ownFolder(ctx.s.entries, ctx.keychain, { at: pathOf(label) });
    if (!mine) return 'no';
    const k = await keys(), all = given(), had = all[id];
    if (had) { // held again: that grant counts no longer
      const store = new GatewayStore({ path: `${mine.parts.base}/s3/${mine.grant.prefix}`, lineKnot: async () => k.lineKnot, grant: mine.chain, name: mine.entry.label, ...(fetch ? { fetch } : {}) });
      await store.revoke(had.grant);
      const { [id]: _gone, ...rest } = all;
      keep('sign.given', rest);
      await see(c ?? { id, label: had.label }, false).catch(() => null); // ambered: her view goes too (28.11.)
      return 'off';
    }
    if (!c?.viewKnot || !c.lineKnot || !tide) return 'no';
    const at = now();
    const chain = await alwaysFor({ mine: mine.chain, signer: { device: ctx.device, person: ctx.person, markKnot: k.markKnot }, to: { lineKnot: c.lineKnot, device: { label: c.label, id: c.id, key: c.key } }, now: at });
    await giveAlways({ tide, to: [{ id: c.id, viewKnot: c.viewKnot }], sender: sender(k), chain, now: at });
    const next = Object.entries({ ...all, [id]: { grant: readGrant(chain.at(-1)).id, label: c.label, group: label, at } }).sort((a, b) => a[1].at - b[1].at).slice(-GIVEN);
    keep('sign.given', Object.fromEntries(next));
    await see(c, true).catch(() => null); // my folder ambered (28.11.): her own view, every new wavelet named in it
    return 'always';
  }

  const cards = () => { const c = kept('sign.cards'); return c && typeof c === 'object' && !Array.isArray(c) ? c : {}; };
  /** The person behind a card of mine (a grant I took from her): her card and the group we share. */
  const contactOf = (label) => { const c = cards()[label]; return c ? { ...c, card: card(c.card?.id) ?? c.card } : null; };

  /** The invitation of one of my groups, as a paste would bring it – or null when I do not hold its tide. */
  async function invitationOf(label) {
    const cards = ctx.s.entries.filter((e) => e.label === label);
    const read = cards.find((e) => /#read$/.test(e.path ?? '')), add = cards.find((e) => /#add$/.test(e.path ?? ''));
    if (read && add) { // object storage: two sides with their grants
      const chains = await Promise.all([read, add].map(async (e) => chainOf(await Promise.resolve(ctx.keychain.get(e.id)).catch(() => null))));
      if (chains.every((c) => readGrant(c.at(-1) ?? '')?.lineKnot === '*')) return [label, `${read.path}=${packGrant(chains[0])}`, `${add.path}=${packGrant(chains[1])}`].join('\n'); // the tide grants I came in with
      const own = chains.find((c) => readGrant(c.at(-1) ?? '')?.rights.includes('w'));
      if (!own) return null; // my own grant for the group: mine alone, not to pass on
      const k = await keys();
      return invitation(label, await gatewayGroup({ path: read.path.replace(/#read$/, ''), grants: own, label, signer: { device: ctx.device, person: ctx.person, markKnot: k.markKnot }, now: now() })); // I own its folder: new tide grants
    }
    if (cards.length === 2 && cards.every((e) => /^https?:/.test(e.path ?? '') && !gatewayParts(e.path))) { // Nextcloud: two links
      const secret = await Promise.all(cards.map((e) => Promise.resolve(ctx.keychain.get(e.id)).catch(() => null)));
      return secret.some(Boolean) ? null : [label, ...cards.map((e) => e.path)].join('\n');
    }
    return null;
  }

  /** Her card onto a group card: that group's invitation, ambered for her at the tide of `via` (a group we share). → 'invited' | 'no' (no card or no tide) | 'not-mine' (I hold no tide of that group) | 'there' (she is in it) */
  async function invite(c, via, label) {
    if (!c?.viewKnot || !tideOf(via)) return 'no';
    if (via === label) return 'there';
    const text = await invitationOf(label);
    if (!text) return 'not-mine';
    const k = await keys();
    await inviteTo({ tide: tideOf(via), to: [{ id: c.id, viewKnot: c.viewKnot }], sender: sender(k), label, text, now: now() });
    return 'invited';
  }

  /** One look at the tides of these groups: what was left there for this device. */
  async function look(labels) {
    const k = await keys(), skip = new Set(taken()), out = [];
    for (const label of [...new Set(labels)].slice(0, GROUPS)) {
      const store = sides(label).read[0];
      if (!store) continue;
      const list = await givenWaiting({ store, device: ctx.device, viewKnotPrivate: k.viewKnot.privateKey, skip }).catch(() => []);
      out.push(...list.map((x) => ({ ...x, tide: x.group, group: label, label: x.kind === 'tide' ? x.group : x.from.person.label }))); // an invitation shows the group's name
    }
    st.waiting = out;
    return out;
  }

  /** Tap on a card that waits: taken. A grant → her folder as a card of mine; a take → into my own files. → { kind, label, until } */
  async function take(i) {
    const x = st.waiting[i], store = x && sides(x.group).read[0];
    if (!x || !store) return null;
    const k = await keys(), viewKnotPrivate = k.viewKnot.privateKey;
    if (x.kind === 'grant') {
      const g = await takeGiven({ store, notePath: x.path, device: ctx.device, viewKnotPrivate });
      await keepGrant({ group: x.group, chain: g.chain, grant: g.grant, from: g.from, label: x.label });
      done(x.path);
      return { kind: 'grant', label: x.label, until: whenOf({ all: g.chain.map(readGrant) })[1] || null };
    }
    if (x.kind === 'tide') { // a group for me: it comes in as if pasted, and my hello goes out
      const inv = await takeInvitation({ store, notePath: x.path, device: ctx.device, viewKnotPrivate });
      if (!(await bringInvitation(ctx, inv.text))) throw new Error('this invitation brings no group');
      done(x.path);
      onTaken();
      return { kind: 'tide', label: inv.label, until: null };
    }
    await acceptDrop({ store, notePath: x.path, device: ctx.device, viewKnotPrivate, into: own, leave: true });
    done(x.path);
    onTaken();
    return { kind: 'take', label: x.label, until: null };
  }


  /**
   * A grant for me (a chain ending in a grant for my line knot): her folder becomes a card of mine, read only, its chain
   * with my keys. From her tide (take) or straight through a direct connection (30.11., 9-ui/direct.js). → the card's label
   */
  async function keepGrant({ group, chain, grant = null, from, label = '' }) {
    const list = typeof chain === 'string' ? JSON.parse(chain) : chain, g = grant ?? readGrant(list.at(-1));
    const base = gatewayParts(pathOf(group))?.base ?? gatewayParts(ctx.s.entries.find((e) => gatewayParts(e.path ?? ''))?.path ?? '')?.base;
    if (!base) throw new Error('this group lies in no object storage');
    const path = `${base}/s3/${g.prefix}#read`, there = ctx.s.entries.find((e) => e.path === path);
    const id = there?.id ?? newSource();
    await ctx.keychain.set(id, JSON.stringify(list)); // with my keys, never in my sharing point
    let name = there?.label;
    if (!there) {
      const names = new Set(ctx.s.entries.map((e) => e.label));
      name = from?.person?.label || 'Sign';
      for (let n = 2; names.has(name); n++) name = `${from?.person?.label} ${n}`; // two cards of one name would read as a group (share-menu.js groups)
      await ctx.edit({ add: { label: name, path, id }, marks: ['show'] });
    }
    const known = card(from?.device?.id); // who she is: so her card can be dragged onto a group of mine later
    keep('sign.cards', Object.fromEntries(Object.entries({ ...cards(), [name]: { group, card: known ?? { id: from?.device?.id, label: label || from?.person?.label } } }).slice(-CARDS)));
    onTaken();
    return name;
  }

  /** My grant for my own folder to her device, as a chain – to hand over directly (30.11.); remembered like hold's. → chain | null */
  async function chainFor(label, id) {
    const c = card(id), mine = await ownFolder(ctx.s.entries, ctx.keychain, { at: pathOf(label) });
    if (!mine || !c?.lineKnot) return null;
    const k = await keys(), at = now();
    const chain = await alwaysFor({ mine: mine.chain, signer: { device: ctx.device, person: ctx.person, markKnot: k.markKnot }, to: { lineKnot: c.lineKnot, device: { label: c.label, id: c.id, key: c.key } }, now: at });
    keep('sign.given', Object.fromEntries(Object.entries({ ...given(), [id]: { grant: readGrant(chain.at(-1)).id, label: c.label, group: label, at } }).sort((x, y) => x[1].at - y[1].at).slice(-GIVEN)));
    await see(c, true).catch(() => null);
    return chain;
  }

  /** ↓ on a card that waits: not now. */
  function quiet(i) {
    const x = st.waiting[i];
    if (x) done(x.path);
    return Boolean(x);
  }

  return {
    tap, hold, look, take, quiet, invite, invitationOf, contactOf, keepGrant, chainFor,
    waiting: () => st.waiting,
    /** For the open group: the devices I hold (always) and the devices something waits from. */
    marks: (label) => ({ always: new Set(Object.keys(given())), from: new Set(st.waiting.filter((x) => x.group === label).map((x) => x.from.device.id)) }),
  };
}
