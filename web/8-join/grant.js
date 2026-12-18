// grant.js — a grant: a signer allows a line knot into a part of the object storage (21.11., user; groups 22.11.).
//
// Purpose:   a grant is a small chain, waveletmarked with the mark knot of whoever gives it (y_):
//              :chain!(q_<giver> u_<grant id> y_…)@(<giver>)'t(…)
//              :sharing-point.1^(<holder>)!(q_<device> z_<mark knot>)      whose line knot (missing for a tide)
//              ((grant) (line <line knot> | *) (r|a|ra|rw) (<prefix>))'t(…)
//            Rights: r = read and list · a = add new wavelets (never over, never away) · w = also remove, move, and give
//            grants beneath its prefix. `*` = any line knot: a group's tide (only r or a, never w).
//            Chains, root first: the root grant is waveletmarked by a signer the gateway trusts (SIGNERS in gateway.env); every
//            next one by the mark knot named in the one before, which holds w or g, inside its prefix, with no more rights
//            (g gives r, a, w without holding them – 29.11.).
//              moon → Lena (rw n_lena/Sign/)                          her own sharing point (hello back of the moon)
//              moon → Lena → * (ra n_lena/Sign/Kurs 3/)               her group's tide, in the invitation
//              moon → Lena → Anna (ra n_lena/Sign/Kurs 3/)            Anna's own grant, in Lena's hello back
//            A time (28.11., user: "Zeit ab bis wie bei KDM"): the grant's own 't( ) as a range, 't(from_until), UTC.
//            Like a KDM in a cinema it is made for one device and counts only inside its window; it may be handed
//            over at any moment before. A cinema server keeps the time in tamper-proof hardware – a phone has none, so the
//            gateway's clock decides, at every ask (countsNow): outside the window nothing is handed out; what was
//            loaded before stays with whoever loaded it. Every grant of a chain must count: a later one never
//            reaches beyond the one before. Without a range the 't( ) is the moment it was made: no end.
//            A grant is no secret: without the private half of the line knot it names it opens nothing (a tide grant
//            opens what a group link opened: anyone with the invitation).
// Depends:   1-model (wavelet, ids, crypto, wavelet-name)
// Test:      tests/gateway.test.mjs
// Limits:    ≈ 350 B each, a chain of any length (29.11., user: no count; one grant per step, "Tiefe frei"): the
//            gateway checks every amber, ≈ 0.2 ms each, and an ask's body stays ≤ 64 KiB (≈ 150 grants) · one prefix per grant · no end date: taken back by a revocation in the bucket
//            (gateway: op revoke, setup.mjs revoke) by the grant's id, its line knot, device or holder.

import { readWavelet, headLine, defLine, waveletText } from '../1-model/wavelet.js';
import { newId, writeId } from '../1-model/ids.js';
import { signed, checkWitness } from '../1-model/crypto.js';
import { timeLabel } from '../1-model/wavelet-name.js';
import { timeRange, inTime } from '../1-model/time.js';

const FOR_EVER = '9999.12.31 23.59.59'; // a window that only begins
const LINE = /^\(\(grant\) \(line ([0-9A-Z]+|\*)\) \(([rawgm]{1,5})\) \(([^()]*)\)\)/;

/** Signer (or holder of w): a grant. giver: { person, device, markKnot } · holder: { label, id, key } of the hello (null for a tide). */
export async function makeGrant({ signer, device = null, lineKnot, prefix, rights = 'rw', now = Date.now(), from = null, until = null }) {
  if (!/^([0-9A-Z]+|\*)$/.test(lineKnot ?? '')) throw new Error('no line knot in the hello');
  if (lineKnot === '*' && /[wgm]/.test(rights)) throw new Error('a tide never gives w, g or m');
  if (!RIGHTS.test(rights)) throw new Error(`rights not known: ${rights}`);
  if ((prefix && !String(prefix).endsWith('/')) || String(prefix).includes('..') || /[()]/.test(prefix)) throw new Error(`prefix not allowed: ${prefix}`);
  const at = timeLabel(now);
  if (until != null && until <= (from ?? now)) throw new Error('a time must end after it begins');
  const when = from == null && until == null ? at : `${timeLabel(from ?? now)}_${until == null ? FOR_EVER : timeLabel(until)}`; // a range = it counts only then
  const head = headLine('chain', { '!': writeId(newId({ q: signer.device, n: signer.person.id, now })), '@': signer.person.label, "'t": at });
  const defs = device ? [defLine('sharing-point.1', { hint: device.label, id: `${device.id} z_${device.key}` })] : [];
  return signed(signer.markKnot, waveletText(head, defs, [`((grant) (line ${lineKnot}) (${rights}) (${prefix}))'t(${when})`]));
}

/** What a grant says (not checked). → { id, lineKnot, rights, prefix, giver, device: { label, id, key } | null, window: [from, until] | null (written UTC times) } or null */
export function readGrant(text) {
  try {
    const f = readWavelet(String(text));
    const m = LINE.exec(f.rows[0]?.text ?? ''), d = f.defs.get('sharing-point.1');
    if (!m) return null;
    const when = String(f.rows[0]?.time ?? '');
    return { id: f.head.id.u, lineKnot: m[1], rights: m[2], prefix: m[3], giver: f.head['@'] ?? '', device: d ? { label: d.hint ?? '', id: d.id?.q ?? null, key: d.id?.z?.slice(2) ?? null } : null, window: when.includes('_') ? timeRange(when) : null };
  } catch { return null; }
}

/** Grants as kept and sent: one text, an array of texts (root first), or that array as JSON. → [text] */
export function chainOf(grants) {
  if (Array.isArray(grants)) return grants.map(String);
  const s = String(grants ?? '');
  if (s.startsWith('[')) { try { return JSON.parse(s).map(String); } catch { return []; } }
  return s ? [s] : [];
}

// the rights (29.11., user: g and m): r read · a add · w also remove, move · g give grants inside the prefix (r, a, w to
// others) without holding them · m manage: fjord, rest/wake, a device quiet, what an account holds – without reading.
// w holds g and m as before (a grant with w gives and manages, as until 29.11.).
export const RIGHTS = /^(?!.*(.).*\1)[rawgm]{1,5}$/;
const within = (inner, outer) => [...inner].every((r) => (r === 'a' ? /[aw]/.test(outer) : outer.includes(r)));
/** May a grant with these rights give a grant with those? g gives r, a, w; g and m only who holds them. */
const mayGive = (up, inner) => /[wg]/.test(up) && [...inner].every((r) => ('raw'.includes(r) && up.includes('g')) || within(r, up));

/**
 * A chain of grants checked: the root waveletmarked by one of the signers (public keys, Base32), every next one waveletmarked by the
 * holder of the one before (w, inside its prefix, no more rights). → { grant: the last, all: [every grant] } or null
 */
export async function checkChain(grants, signers = [], { now = null } = {}) {
  const texts = chainOf(grants);
  if (!texts.length) return null; // any length (29.11.: no count): one grant per step, however deep groups go; every waveletmark is checked
  const all = [];
  for (const [i, text] of texts.entries()) {
    const g = readGrant(text), up = all[i - 1];
    if (!g) return null;
    if (g.lineKnot === '*' && /[wgm]/.test(g.rights)) return null; // a tide opens for anyone with the invitation: r and a only, also when checked (17.12., review: until then only makeGrant said so – a holder of w could have waveletmarked a tide with w for everyone)
    if (g.prefix && !g.prefix.endsWith('/')) return null; // a prefix is a folder (makeGrant): n_a would else reach into n_ab/
    const keys = up ? [up.device?.key].filter(Boolean) : signers;
    if (up && !(up.lineKnot !== '*' && g.prefix.startsWith(up.prefix) && mayGive(up.rights, g.rights))) return null;
    let waveletmarked = false;
    for (const key of keys) waveletmarked ||= await checkWitness(key, text).catch(() => false);
    if (!waveletmarked) return null;
    all.push(g);
  }
  if (now != null && !countsNow({ all }, now)) return null; // asked for a moment: outside a window = no grant
  return { grant: all.at(-1), all };
}

/** Does a checked chain count at this moment? Every grant with a window must hold it. The ambers do not change with time: check them once, ask this every time. */
export function countsNow(chain, now = Date.now()) {
  const at = timeLabel(now);
  return Boolean(chain?.all) && chain.all.every((g) => !g.window || inTime(at, g.window));
}

/** From when until when a chain counts: the latest beginning and the earliest end of its grants. → [from, until] (written UTC times; '' = open) */
export function whenOf(chain) {
  const w = (chain?.all ?? []).map((g) => g.window).filter(Boolean);
  const from = w.map((x) => x[0]).sort().at(-1) ?? '', until = w.map((x) => x[1]).sort()[0] ?? '';
  return [from, until === FOR_EVER ? '' : until];
}

/** One grant waveletmarked by one of these signers? (a chain of one) → what it says, or null */
export const checkGrant = async (text, signers = []) => (await checkChain([text], signers))?.grant ?? null;

/** May this grant do this (r | a | w) with this object name? */
export const grantAllows = (g, name, right) => Boolean(g) && String(name).startsWith(g.prefix) && (right === 'a' ? /[aw]/.test(g.rights) : right === 'm' ? /[mw]/.test(g.rights) : g.rights.includes(right));

/**
 * What a root grant may carry at this gateway (29.11., gateway.env ROOT): "rw:moon/,groups/ gm:*" – a root waveletmarked by a
 * signer is refused when its rights or prefix lie beyond every entry. No ROOT = no limit (as until 29.11.).
 */
export function rootFits(g, root) {
  const entries = String(root ?? '').trim().split(/\s+/).filter(Boolean).map((e) => { const [r, p = '*'] = e.split(':'); return { r, prefixes: p.split(',').filter(Boolean) }; });
  if (!entries.length) return true;
  return entries.some((e) => [...g.rights].every((x) => e.r.includes(x)) && e.prefixes.some((p) => p === '*' || g.prefix.startsWith(p)));
}
