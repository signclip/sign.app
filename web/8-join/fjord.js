// fjord.js — an account's fjord in the object storage, set by the moon (27.11., user: "Objektspeicher auch individuell,
// fließende Grenzen in 10-GB-Schritten").
//
// Purpose:   the same zoom on an account that moves its Nextcloud quota moves its fjord in the object storage: the
//            account's first folder there (<user>/, where its Sign/ lies) gets the same number of bytes. The gateway
//            keeps it in the bucket (gateway [Code SharingPoints]/fjords.mjs); without one, QUOTA_BYTES of gateway.env counts.
//            The moon asks with a grant it ambers for itself over the whole bucket (rw ''): only the project's signer
//            can make one that counts, and it gives nothing the signer could not already give.
// Depends:   2-storage/gateway-ask.js, 2-storage/spec.js, grant.js
// Test:      tests/gateway.test.mjs
// Limits:    one ask per change (≈ 1 round trip) and one per look · counts on every gateway ≤ 60 s later ·
//            what an account holds is listed by the gateway at most every 10 min.

import { askGateway } from '../2-storage/gateway-ask.js';
import { gatewayParts } from '../2-storage/spec.js';
import { makeGrant, chainOf } from './grant.js';

export const GB = 2 ** 30;
/** "60 GB" → bytes; "none" → null (no fjord of its own). */
export const bytesOf = (quota) => (quota === 'none' || quota == null ? null : Math.round(Number.parseFloat(quota) * GB));
/** An account's root in the object storage: its first folder. */
export const rootOf = (user) => `${String(user).replace(/\/+$/, '')}/`;

/**
 * The moon's own grant over the whole bucket (29.11., user: g and m): it gives grants (g) and manages (m: fjord, rest,
 * a device quiet, what an account holds) – it reads and writes nothing with it. signer: { device, person, markKnot } ·
 * keys: the device's { markKnot, lineKnot }.
 */
export const wholeGrant = (signer, keys) => makeGrant({ signer, device: { label: signer.person?.label ?? '', id: signer.device, key: keys.markKnot.public }, lineKnot: keys.lineKnot.public, prefix: '', rights: 'gm' });
/** The moon's grant for its tide in a bucket: moon/ (hello/ join/ within/ quiet/), read and write. */
export const tideGrant = (signer, keys, prefix = 'moon/') => makeGrant({ signer, device: { label: signer.person?.label ?? '', id: signer.device, key: keys.markKnot.public }, lineKnot: keys.lineKnot.public, prefix, rights: 'rw' });
/** A grant for someone's device, given through the moon's whole grant (g): the chain [whole, this] as one text. */
export async function givenGrant({ whole, signer, device, lineKnot, prefix, rights = 'rw', now = Date.now() }) {
  return JSON.stringify([...chainOf(whole), await makeGrant({ signer, device, lineKnot, prefix, rights, now })]);
}

/** One ask with the moon's grant. where: { gateway (https://gateway.<domain>), lineKnot: async () => key, grant, fetch } */
export const askThere = ({ gateway, lineKnot, grant, fetch = globalThis.fetch.bind(globalThis) }, op, a, b = null, c = null) => {
  const p = gatewayParts(`${String(gateway).replace(/\/$/, '')}/s3/`);
  if (!p) throw new Error(`not a gateway: ${gateway}`);
  return askGateway({ api: p.api, lineKnot, fetch }, op, a, b, c, { grant });
};
const ask = askThere;

/** Set the fjord of a root: bytes, or null = back to QUOTA_BYTES. → { root, fjord } */
export const setFjord = (where, root, bytes) => ask(where, 'fjord', root, bytes == null ? null : String(bytes));

/** What a root holds and may hold. → { root, used, fjord (null = no limit), rests } */
export const fjordHeld = (where, root) => ask(where, 'held', root);

/** The streams in a span of days (05.12., gateway [Code SharingPoints]/flows.mjs): from, to = 'YYYY-MM-DD', ≤ 31 days. Per hour, device → account
 *  (in) and account → device (out). → { from, to, entries: [{ t, root, device, in, out, reads, writes }], total } */
export const flowsThere = (where, from, to = from) => ask(where, 'flows', from, to);

/** Each wavelet once, what happened to it in a span of days, any length (11.12., gateway touched op, 2-storage/touched.js sumsOf) → { from, to, touched: { root: sums | null } } */
export const touchedThere = (where, from, to = from) => ask(where, 'touched', from, to);

/** What the bucket gives: → { fjords (how many set), given (their bytes), quota (QUOTA_BYTES), total (TOTAL_BYTES, what is paid for) } */
export const usageThere = (where) => ask(where, 'usage');
