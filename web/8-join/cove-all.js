// cove-all.js — the whole cove for the moon: every account as a card with fjord given and used, every stream as an
// entry (05.12., user: „als moon für den gesamten sharing point, Nextcloud oder Bucket … wie werden die Ströme gemessen
// und wie die Gesamtauslastung, direkt Nextcloud und Bucket, gegebenenfalls im Index speichern“).
//
// Purpose:   where each number comes from, straight from the coves (1-model/cove-line.js shows them):
//              given · used   Nextcloud: its accounts as listed (provision.js, quota) · bucket: fjord and what it holds
//                             (accounts.js, the gateway's held) · on days gone by: atlas's count of that day (its summary)
//              streams        bucket: the gateway counted every link per hour, device → account and back
//                             (gateway [Code SharingPoints]/flows.mjs) · Nextcloud: each device left a day's sums as a name in the account
//                             (2-storage/flow-count.js), atlas read them into its summary – the index
//              total          Nextcloud: used + the free room its serverinfo tells (only to its administrator) ·
//                             bucket: TOTAL_BYTES of the gateway (what is paid for) · told by nobody: null
// Depends:   accounts.js, fjord.js, provision.js
// Test:      tests/cove.test.mjs
// Limits:    as listAccounts (Nextcloud ≤ 500 accounts a look; bucket 8 at a time, 200 ≈ 2–5 s) · the gateway's
//            entries ≤ 31 days per ask, so a longer span asks once per 31 days · Nextcloud's streams by day, as fresh
//            as atlas's last count (≤ 1 h), only with an Atlas login on this device.

import { listAccounts } from './accounts.js';
import { flowsThere, usageThere, touchedThere } from './fjord.js';
import { serverFjord } from './provision.js';

const dayOf = (ms) => new Date(ms).toISOString().slice(0, 10);
const idOfRoot = (root) => String(root).replace(/\/+$/, '');

/** The accounts as cards. atlas: Map(user → its summary) → [{ id, label, group, given, used, days, rests }] */
export function itemsOf(accounts, { atlas = new Map() } = {}) {
  return accounts.map((a) => ({ id: a.user, label: a.label ?? a.user, group: a.groups?.[0] ?? null, given: a.quota >= 0 ? a.quota : null, used: a.used ?? 0, days: atlas.get(a.user)?.days ?? null, rests: a.enabled === false, account: a, cove: a.only === 'there' ? 'bucket' : 'Nextcloud' }));
}

/** The gateway's entries as streams: device → account (in), account → device (out). */
export function streamsOfGateway(entries) {
  const out = [];
  for (const e of entries) {
    const id = idOfRoot(e.root), [devId, whose = ''] = String(e.device).split('\u0001'), dev = `q:${devId}`;
    if (e.writes) out.push({ t: e.t, from: dev, to: id, bytes: e.in, n: e.writes, whose });
    const views = Math.min(e.out ?? 0, e.views ?? 0); // a take's own wavelets read: views · the rest: index, keys, other (06.12.)
    if (views) out.push({ t: e.t, from: id, to: dev, bytes: views, n: 0, whose, kind: 'view' });
    if (e.reads && (e.out - views > 0 || !views)) out.push({ t: e.t, from: id, to: dev, bytes: e.out - views, n: e.reads, whose });
  }
  return out;
}
/** atlas's days as streams of a whole day: the devices → account, account → the devices. */
export function streamsOfAtlas(atlas) {
  const out = [];
  for (const [user, a] of atlas) for (const [day, v] of Object.entries(a.days ?? {})) {
    const t = Date.parse(`${day}T00:00:00Z`);
    if (v[4]) out.push({ t, from: 'q:*', to: user, bytes: v[1], n: v[4] });
    if (v[3]) out.push({ t, from: user, to: 'q:*', bytes: v[2], n: v[3] });
  }
  return out;
}

/** The frame of the cove: total, given, used. server: serverFjord's answer · usage: the gateways' usage summed. */
export function frameOf(items, { server = null, usage = null } = {}) {
  const used = items.reduce((s, x) => s + (x.used ?? 0), 0), given = items.reduce((s, x) => s + (x.given ?? 0), 0);
  const total = server ? used + server.free : usage?.total ?? null;
  return { total, given, used, told: server ? 'serverinfo' : usage?.total != null ? 'TOTAL_BYTES' : null };
}

/** The gateways' entries from … to (ms), 31 days per ask. wheres: [{ gateway, lineKnot, grant, fetch }] */
export async function gatewayStreams(wheres, from, to) {
  const out = [];
  for (const where of wheres) {
    for (let a = from; a <= to; a += 31 * 864e5) {
      const b = Math.min(to, a + 30 * 864e5);
      try {
        const f = await flowsThere(where, dayOf(a), dayOf(b));
        out.push(...streamsOfGateway(f.entries ?? []));
      } catch { break; } // not reachable now
    }
    try { // each wavelet once, over the whole span, however long (07.12. · 11.12.)
      const f = await touchedThere(where, dayOf(from), dayOf(to));
      for (const [root, v] of Object.entries(f.touched ?? {})) if (v) out.push({ t: from, from: idOfRoot(root), to: idOfRoot(root), bytes: 0, n: 0, kind: 'touched', ...v });
    } catch { /* not reachable now */ }
  }
  return out;
}

/**
 * The moon's cove, read now. moon: { server?, user, password, there?, theres? } · o: what listAccounts takes · summary:
 * atlas's, as readSummary gives it (or null). → { items, frame, load(from, to) → entries }
 */
export async function coveAll(moon, { summary = null, ...o } = {}) {
  const accounts = await listAccounts(moon, o), atlas = summary ?? new Map();
  const wheres = (moon?.theres?.length ? moon.theres : [moon?.there]).filter(Boolean);
  let usage = null;
  for (const where of wheres) {
    try { const u = await usageThere(where); usage = { total: u.total == null && usage?.total == null ? null : (usage?.total ?? 0) + (u.total ?? 0) }; } catch { /* not reachable now */ }
  }
  const server = moon?.server ? await serverFjord(moon) : null, items = itemsOf(accounts, { atlas });
  const fromAtlas = streamsOfAtlas(atlas);
  return { items, frame: frameOf(items, { server, usage }), load: async (from, to) => [...fromAtlas, ...await gatewayStreams(wheres, from, to)] };
}
