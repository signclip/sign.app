// share-give.js — a group without a chain, at the surface (28.11., user: "Setze Oberfläche vollständig um"): what a
//            tap and a hold on a person in an open group do, and what waits for me at the doors of my groups.
//
// Purpose:   in an open group everyone within is a bubble (swarm-view.js). On her bubble:
//              tap    a take lies in the button → this take goes to her now: sealed for her device, left at the
//                     group's door (4-save/share-take.js into a SealedDrop)
//              hold   always ↔ off: my grant for my own folder to her device (8-join/give.js alwaysFor, giveAlways);
//                     held again = that grant is revoked at the gateway (it stops counting within ≤ 60 s)
//            What waits for this device at the doors of my groups shows as tiles that wait (dashed blue):
//              tap    a grant: her folder becomes a tile of mine (read only, shown in Similar), its chain with my keys
//                     · a take: its files come into my own files
//              ↓      not now: this device remembers the note and does not show it again
//            The door of a group is not mine to clear, so nothing moves there: what was taken or put aside is kept on
//            this device ('sign.taken'), what I gave too ('sign.given': her device → my grant's id).
// Depends:   8-join (give, sealed-drop, grant), 4-save/share-take.js, 2-storage/gateway-store.js, 1-model/ids.js;
//            the engine's ctx (s.entries, keychain, person, device, edit); everything else is handed in
// Test:      tests/gateway.test.mjs (two devices at one gateway, no browser)
// Limits:    object storage only: hello/ of the group must be listable by its members (a Nextcloud drop link is not)
//            · a bubble is one device: a person with two devices is held twice · her hello must be among the newest
//            50 of the group (share-swarm.js HELLOS), else her bubble shakes · ≤ 6 groups looked at per opening
//            (GROUPS), ≤ 50 notes per door (limit drop.notes) · what I gave and what I took is remembered on this
//            device only (≤ 500 and ≤ 200 entries): a second device of mine does not show it, the grant counts there
//            all the same · a grant given cannot be taken back from her door, only revoked.

import { alwaysFor, giveAlways, takeGiven, givenWaiting } from '../8-join/give.js';
import { SealedDrop, acceptDrop } from '../8-join/sealed-drop.js';
import { readGrant, chainOf, whenOf } from '../8-join/grant.js';
import { shareTake } from '../4-save/share-take.js';
import { GatewayStore, gatewayParts } from '../2-storage/gateway-store.js';
import { newSource } from '../1-model/ids.js';

export const GROUPS = 6, GIVEN = 500, TAKEN = 200;
const KINDS = ['v', 'a', 'x', 'l'];

/** My own folder in the object storage: the tile of mine there whose chain ends in my own grant (w, for my key alone). */
export async function ownFolder(entries, keychain) {
  for (const entry of entries) {
    const parts = gatewayParts(entry.path ?? '');
    if (!parts || parts.side) continue;
    const kept = await Promise.resolve(keychain.get(entry.id)).catch(() => null), chain = chainOf(kept), grant = readGrant(chain.at(-1) ?? '');
    if (grant && grant.rights.includes('w') && grant.access !== '*' && !/^(groups|admin)\//.test(grant.prefix) && parts.prefix.startsWith(grant.prefix)) return { entry, chain, grant, parts };
  }
  return null;
}

/**
 * ctx: the engine's (s, keychain, person, device, edit, draw) · own: this device's files · keys: async () => device keys
 * { device, pickup, access } · lastChain: async () => the take in the button (its chain's path) or null · once: the
 * strands held for this one share · sides(label): the group's stores { read: [], drop, full } · card(id): her hello
 * as read in the open group { label, id, key, pickup, access } · kept / keep: small things on this device.
 */
export function givePart(ctx, { own, keys, lastChain, once = () => null, sides, card, kept, keep, onTaken = () => {}, now = () => Date.now(), fetch = undefined }) {
  const st = { waiting: [] };
  const given = () => { const g = kept('sign.given'); return g && typeof g === 'object' && !Array.isArray(g) ? g : {}; };
  const taken = () => { const l = kept('sign.taken'); return Array.isArray(l) ? l : []; };
  const done = (path) => { keep('sign.taken', [...taken().filter((p) => p !== path), path].slice(-TAKEN)); st.waiting = st.waiting.filter((x) => x.path !== path); };
  const sender = (k) => ({ person: ctx.person, device: { id: ctx.device, label: ctx.person.label, key: k.device.public }, deviceKey: k.device });
  const doorOf = (label) => { const side = sides(label); return side.full ?? side.drop ?? null; };
  const pathOf = (label) => ctx.s.entries.find((e) => e.label === label && gatewayParts(e.path ?? ''))?.path ?? '';

  /** Tap on her: the take in the button goes to her now, sealed at the group's door. → 'sent' | 'nothing' (no take) | 'no' (her keys or the door are missing) */
  async function tap(label, id) {
    const c = card(id), door = doorOf(label), chainPath = await lastChain();
    if (!chainPath) return 'nothing';
    if (!c?.pickup || !door) return 'no';
    const k = await keys(), at = now(), drop = new SealedDrop({ door, to: [{ id: c.id, pickup: c.pickup }], from: sender(k), now: at });
    const r = await shareTake({ own, chainPath, device: ctx.device, person: ctx.person, now: at, once: once(), deviceKey: k.device,
      targets: [{ entry: { label: c.label, path: pathOf(label), id: c.id, always: KINDS }, description: { kinds: KINDS }, store: drop }] });
    if (!r.shared.length) return 'nothing';
    await drop.send();
    return 'sent';
  }

  /** Hold on her: always ↔ off. → 'always' | 'off' | 'no' (no folder of mine there, or her hello names no access key) */
  async function hold(label, id) {
    const c = card(id), door = doorOf(label), mine = await ownFolder(ctx.s.entries, ctx.keychain);
    if (!mine) return 'no';
    const k = await keys(), all = given(), had = all[id];
    if (had) { // held again: that grant counts no longer
      const store = new GatewayStore({ path: `${mine.parts.base}/s3/${mine.grant.prefix}`, access: async () => k.access, grant: mine.chain, name: mine.entry.label, ...(fetch ? { fetch } : {}) });
      await store.revoke(had.grant);
      const { [id]: _gone, ...rest } = all;
      keep('sign.given', rest);
      return 'off';
    }
    if (!c?.pickup || !c.access || !door) return 'no';
    const at = now();
    const chain = await alwaysFor({ mine: mine.chain, signer: { device: ctx.device, person: ctx.person, deviceKey: k.device }, to: { access: c.access, device: { label: c.label, id: c.id, key: c.key } }, now: at });
    await giveAlways({ door, to: [{ id: c.id, pickup: c.pickup }], sender: sender(k), chain, now: at });
    const next = Object.entries({ ...all, [id]: { grant: readGrant(chain.at(-1)).id, label: c.label, group: label, at } }).sort((a, b) => a[1].at - b[1].at).slice(-GIVEN);
    keep('sign.given', Object.fromEntries(next));
    return 'always';
  }

  /** One look at the doors of these groups: what was left there for this device. */
  async function look(labels) {
    const k = await keys(), skip = new Set(taken()), out = [];
    for (const label of [...new Set(labels)].slice(0, GROUPS)) {
      const store = sides(label).read[0];
      if (!store) continue;
      const list = await givenWaiting({ store, device: ctx.device, pickupKey: k.pickup.privateKey, skip }).catch(() => []);
      out.push(...list.map((x) => ({ ...x, group: label, label: x.from.person.label })));
    }
    st.waiting = out;
    return out;
  }

  /** Tap on a tile that waits: taken. A grant → her folder as a tile of mine; a take → into my own files. → { kind, label, until } */
  async function take(i) {
    const x = st.waiting[i], store = x && sides(x.group).read[0];
    if (!x || !store) return null;
    const k = await keys(), pickupKey = k.pickup.privateKey;
    if (x.kind === 'grant') {
      const g = await takeGiven({ store, notePath: x.path, device: ctx.device, pickupKey });
      const base = gatewayParts(pathOf(x.group))?.base;
      if (!base) throw new Error('this group lies in no object storage');
      const path = `${base}/s3/${g.grant.prefix}#read`, there = ctx.s.entries.find((e) => e.path === path);
      const id = there?.id ?? newSource();
      await ctx.keychain.set(id, JSON.stringify(g.chain)); // with my keys, never in my sharing point
      if (!there) {
        const names = new Set(ctx.s.entries.map((e) => e.label));
        let label = g.from.person.label || 'Sign';
        for (let n = 2; names.has(label); n++) label = `${g.from.person.label} ${n}`; // two tiles of one name would read as a group (share-menu.js groups)
        await ctx.edit({ add: { label, path, id }, marks: ['show'] });
      }
      done(x.path);
      onTaken();
      return { kind: 'grant', label: x.label, until: whenOf({ all: g.chain.map(readGrant) })[1] || null };
    }
    await acceptDrop({ store, notePath: x.path, device: ctx.device, pickupKey, into: own, leave: true });
    done(x.path);
    onTaken();
    return { kind: 'take', label: x.label, until: null };
  }

  /** ↓ on a tile that waits: not now. */
  function quiet(i) {
    const x = st.waiting[i];
    if (x) done(x.path);
    return Boolean(x);
  }

  return {
    tap, hold, look, take, quiet,
    waiting: () => st.waiting,
    /** For the open group: the devices I hold (always) and the devices something waits from. */
    marks: (label) => ({ always: new Set(Object.keys(given())), from: new Set(st.waiting.filter((x) => x.group === label).map((x) => x.from.device.id)) }),
  };
}
