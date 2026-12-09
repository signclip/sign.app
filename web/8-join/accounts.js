// accounts.js — the accounts of a project, wherever they lie (27.11., user: "der Objektspeicher parallel oder ganz
// separat mit eigenen Usern; die Kontrolllisten nicht nur bei Nextcloud").
//
// Purpose:   one set of calls for the moon's menu. Each does its work on every system this moon holds:
//              moon.server (a Nextcloud login)          the account there (provision.js), as before
//              moon.there  { gateway, lineKnot, grant }   the account's folder <user>/ in the object storage, asked with
//              moon.theres [{ gateway, … }]            several buckets (29.11.): o.gateway picks hers, else the first;
//                                                         the signer's own grant over the whole bucket (fjord.js)
//            In the object storage an account is no login. It is the folder <user>/Sign/, one grant per device, and
//            what the tide keeps of the person (within/). So there:
//              made          welcome.js welcomeThere: a grant for the asking device
//              listed        the tide's within/ and quiet/ (who) + what the gateway says each holds (how much)
//              space         its fjord, in the same 10-GB steps
//              rests · wakes every grant inside <user>/ stops counting · counts again
//              device quiet  that device counts nowhere in the bucket · welcomed again: it counts again
//              deleted       it rests, then its wavelets are cleared, 1,000 per ask
//            thereOnly: the account lives only in the object storage (it came through the tide there): Nextcloud is
//            not asked. Without it a Nextcloud administrator is asked first, and its refusal is the answer.
// Depends:   provision.js, fjord.js, tide.js, known.js
// Test:      tests/gateway.test.mjs
// Limits:    listing = 1 look at the tide + 1 ask per account, 8 at a time: 200 accounts ≈ 2–5 s; what an account
//            holds is counted by the gateway at most every 10 min · clearing 20,000 Takes (≈ 60,000 wavelets) = 60 asks ≈
//            1–2 min, at most 200,000 wavelets per call · rests, wakes and a quiet device count on a second gateway ≤ 60 s
//            later · Nextcloud's groups (groupsOf, setGroup) and display name exist only there.

import * as nextcloud from './provision.js';
import { askThere, setFjord, fjordHeld, rootOf, bytesOf } from './fjord.js';
import { tideView } from './tide.js';
import { userOf } from './known.js';

const onNextcloud = (moon, o = {}) => Boolean(moon?.server) && !o.thereOnly;
const there = (moon) => moon?.there ?? null;
// several buckets (29.11., user): moon.theres = one { gateway, lineKnot, grant } per gateway of project.json; an account
// lies in one of them – o.gateway names it, else the first (moon.there)
const thereFor = (moon, o = {}) => (o.gateway && moon?.theres?.find((w) => w.gateway === o.gateway)) || there(moon);
const allThere = (moon) => (moon?.theres?.length ? moon.theres : [there(moon)]).filter(Boolean);
const everyoneAt = '*'; // revoked.mjs: every grant inside a root

/**
 * The accounts with their space, as provision.listAccounts gives them: [{ user, label, used, quota (bytes, −3 = no
 * limit), enabled, lastLogin, groups, only? }]. tideThere: the tide in the object storage (the moon's own folder
 * there) – accounts that came through it and have no Nextcloud account are added with only: 'there'.
 */
export async function listAccounts(moon, { tideThere = null, locate = null, ...opts } = {}) {
  const out = onNextcloud(moon) ? await nextcloud.listAccounts(moon, opts) : [];
  if (!there(moon) || !tideThere) return out;
  const have = new Set(out.map((a) => a.user.toLowerCase())), found = new Map();
  const view = await tideView(tideThere);
  for (const [pile, enabled] of [['within', true], ['quiet', false]]) {
    for (const f of view[pile]) {
      const user = userOf(f.folder);
      if (user && !have.has(user) && !found.has(user)) found.set(user, { user, label: f.name, enabled });
    }
  }
  const list = [...found.values()], more = [];
  for (let i = 0; i < list.length; i += 8) {
    more.push(...await Promise.all(list.slice(i, i + 8).map(async (a) => {
      const where = thereFor(moon, { gateway: await Promise.resolve(locate?.(a.user)).catch(() => null) }); // her bucket (29.11.: several)
      const h = await fjordHeld(where, rootOf(a.user)).catch(() => null);
      return { user: a.user, label: a.label, used: h?.used ?? 0, quota: h?.fjord ?? -3, lastLogin: 0, enabled: h ? !h.rests : a.enabled, groups: [], only: 'there', gateway: where.gateway };
    })));
  }
  return [...out, ...more.sort((a, b) => b.used - a.used)];
}

/** An account's space: "60 GB" (a step of provision.nextQuota). In the object storage: the fjord of <user>/. */
export async function setQuota(moon, user, quota, o = {}) {
  if (onNextcloud(moon, o)) await nextcloud.setQuota(moon, user, quota, o.fetch ? { fetch: o.fetch } : {});
  if (thereFor(moon, o)) await setFjord(thereFor(moon, o), rootOf(user), bytesOf(quota));
}

/** An account rests (on = false) or wakes (true). In the object storage: every grant inside <user>/ stops counting, or counts again. */
export async function setEnabled(moon, user, on, o = {}) {
  if (onNextcloud(moon, o)) await nextcloud.setEnabled(moon, user, on, o.fetch ? { fetch: o.fetch } : {});
  if (!o.nextcloudOnly && thereFor(moon, o)) await askThere(thereFor(moon, o), 'revoke', everyoneAt, rootOf(user), on ? 'off' : null); // nextcloudOnly: her old Nextcloud account goes quiet, her bucket stays (29.11.)
}

/** What an account holds in the object storage. → { root, used, fjord, rests } or null (no access there) */
export const held = (moon, user, o = {}) => (thereFor(moon, o) ? fjordHeld(thereFor(moon, o), rootOf(user)) : null);

/** A device goes quiet ("Gerät sperren"): in the object storage no grant naming it counts any more, anywhere in the bucket. */
export const quietDeviceThere = (moon, deviceId) => (deviceId && allThere(moon).length ? Promise.all(allThere(moon).map((w) => askThere(w, 'revoke', deviceId, ''))) : null); // in every bucket (29.11.)

/** Before a device is welcomed (again): its account is awake and the device itself counts – both taken back if they were set. */
export async function welcomeBack(moon, user, deviceId, o = {}) {
  if (!thereFor(moon, o)) return;
  await askThere(thereFor(moon, o), 'revoke', everyoneAt, rootOf(user), 'off');
  if (deviceId) for (const w of allThere(moon)) await askThere(w, 'revoke', deviceId, '', 'off'); // the device counts again in every bucket
}

/**
 * An account deleted for good (GDPR). Nextcloud: the account with its files. Object storage: <user>/ rests, then
 * its wavelets go, 1,000 per ask. → how many wavelets went there
 */
export async function deleteAccount(moon, user, o = {}) {
  if (onNextcloud(moon, o)) await nextcloud.deleteAccount(moon, user, o.fetch ? { fetch: o.fetch } : {});
  const where = thereFor(moon, o);
  if (!where) return 0;
  await askThere(where, 'revoke', everyoneAt, rootOf(user));
  let gone = 0;
  for (let i = 0; i < 200; i++) {
    const r = await askThere(where, 'clear', rootOf(user));
    gone += r.removed ?? 0;
    if (!r.left) return gone;
  }
  throw new Error(`more than 200,000 files in ${rootOf(user)}: call again`);
}

/** Nextcloud only: the groups of an account ({ all, mine }); nowhere else there are such groups. */
export const groupsOf = (moon, user, o = {}) => (onNextcloud(moon, o) ? nextcloud.groupsOf(moon, user) : Promise.resolve({ all: [], mine: [] }));
export const setGroup = (moon, user, group, on) => nextcloud.setGroup(moon, user, group, on);
/** Nextcloud only: the name shown there. In the object storage the name stands in the person's own files. */
export const setDisplayName = (moon, user, name, o = {}) => (onNextcloud(moon, o) ? nextcloud.setDisplayName(moon, user, name) : Promise.resolve());
