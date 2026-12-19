// signers.js — who may answer at the tide, without a new app when the moon device changes (14.11.).
//
// Purpose:   project.json names the first signer (q_ z_, the tidemark, built into the app). Every other signer comes
//            with a certificate in the tide's join/signer/: a small .sign naming q_ z_ of the new signer, waveletmarked by a
//            signer already trusted. Trust = the tidemark plus every certificate waveletmarked by someone trusted (a chain).
//              second device: the moon device certifies it (its check key q_ z_ on the clipboard, + tapped)
//              paper: a signer code printed on the emergency sheet; its key is derived from the code, the moon device
//                     certifies it once; a lost moon device → the code on a new device certifies that device
// Depends:   1-model (crypto, ids, wavelet, wavelet-name), Web Crypto (PBKDF2; the P-256 key from its 32 bytes: crypto.js keyFromSeed)
// Test:      tests/join.test.mjs
//            48 h (22.11., user: "B"): a new certificate counts 48 h after it appeared in the tide (the storage's own time,
//            which no signer can set), at once when another trusted signer approves ((signer ok)), never when a trusted
//            signer objects ((signer no)). Every signer device is told meanwhile (share-tide.js). A lost moon device:
//            the paper's new device counts after 48 h; a stolen paper: the real moon objects within them.
//            Junk in join/signer/ (22.11.): only wavelets named (signer …) are read, ≤ 200; one without a trusted amber
//            counts for nothing. Pushing the real ones out takes > 200 wavelets named so, written with the moon's account;
//            the paper as a second tidemark in project.json does not depend on any wavelet here.
//            The paper only (27.11., audit H3): the code stands on the sheet and nowhere else. The device keeps the
//            paper's public half (q_ z_) and where its certificate lies; a sheet made later names the paper
//            without its code.
//            Whose time (27.11., audit M1): a certificate's 48 h count from `stored`, the time the storage itself put on
//            the wavelet (Nextcloud nc:upload_time, an object storage's own time). `at` (WebDAV getlastmodified) can be set
//            by whoever writes (X-OC-MTime) and counts only where the storage names nothing else.
// Limits:    a wavelet moved inside the same storage keeps its `stored`: laid somewhere else 48 h earlier and moved in, a
//            certificate counts at once (needs the paper and the moon's account 48 h ahead; open, md [Overview]/TODO.md).
//            ≤ 200 certificates read, ≤ 10 links in a chain · the paper key: PBKDF2-SHA-256, 200 000 rounds (≈ 0.3 s on a
//            phone, guessing stays slow), code 26 Base32 characters (≈ 130 bit) · a certificate ≈ 0.4 KB.

import { signed, checkWitness, newPassword, keyFromSeed } from '../1-model/crypto.js';
import { newId, writeId, uOf, toBase32 } from '../1-model/ids.js';
import { headLine, defLine, waveletText, readWavelet } from '../1-model/wavelet.js';
import { buildName, timeLabel } from '../1-model/wavelet-name.js';
import { clean } from '../1-model/dolphin.js';

export const FOLDER = 'join/signer/', MOST = 200, WAIT_MS = 48 * 3600 * 1000;
const subtle = () => globalThis.crypto.subtle;
const enc = new TextEncoder();

/** The paper's name as a signer: its mark knot (09.12.). */
export const PAPER_LABEL = 'Papier';

/** My thoughts as typed, made the same on any device: one form of letters, spaces as one, nothing around it (1-model/dolphin.js clean: one form for the paper's mark knot and a dolphin's). */
export const cleanThoughts = clean;

/**
 * The paper's two knots (09.12., user: „bei paper viewknot und markknot separat“ · „Setze um“):
 *   view knot = the paper password alone – its line in every key note opens (1-model/sealed.js, as before);
 *   mark knot = the paper password and my thoughts together – a P-256 signer, the line `Papier` in sharing-point.sign:
 *   it writes a new phone in. Two things of mine for every widening (08.12.): the paper alone reads, it decides nothing.
 * Same paper, same thoughts → the same key on any device; my thoughts stand nowhere, only this public half.
 * → { id (q_…), key (z_ Base32), privateKey, label } · throws without thoughts
 * Limits: PBKDF2-SHA-256, 200 000 rounds ≈ 0.3 s on a phone; whoever holds the public half can guess offline –
 *   ≈ 15 bits of thoughts = seconds on a graphics card, ≈ 48 bits ≈ 180 years (09.12.).
 */
export async function markKnot(paper, thoughts) {
  const k = cleanThoughts(thoughts);
  if (!k) throw new Error('mark knot: thoughts needed');
  const clean = String(paper).replace(/[\s-]+/g, '').toUpperCase();
  const base = await subtle().importKey('raw', enc.encode(`${clean}\n${k}`), 'PBKDF2', false, ['deriveBits']);
  const seed = new Uint8Array(await subtle().deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: enc.encode('sign mark knot'), iterations: 200000 }, base, 256));
  const { privateKey, raw, public: key } = await keyFromSeed(seed); // P-256 like every key (30.11.)
  const id = `q_${toBase32(new Uint8Array(await subtle().digest('SHA-256', raw)).slice(0, 10))}`; // its name: from its key
  return { id, key, privateKey, label: PAPER_LABEL };
}

/**
 * A certificate: by (a trusted signer: { id, label, privateKey }) names signer ({ id, key, label }) → { path, text }.
 * person: { id, label } of the one who certifies.
 */
export async function certify({ by, signer, person, now = Date.now() }) {
  const id = newId({ q: by.id, n: person.id, now });
  const time = timeLabel(now);
  const text = await signed({ privateKey: by.privateKey }, waveletText(headLine('chain', { '!': writeId(id), '@': person.label, "'t": time }),
    [defLine('sharing-point.1', { hint: signer.label, id: `${signer.id} z_${signer.key}` })], [`((signer) {:sharing-point.1})'t(${time})`]));
  return { path: `${FOLDER}${buildName({ words: ['signer', signer.label], person: person.label, time, u: uOf(id), kind: 'chain', ext: 'sign' })}`, text };
}

/** Read a certificate → { u (its id), by (q_ of the waveletmarker), signer: { id, key, label } } or null. */
export function readCertificate(text) {
  try {
    const f = readWavelet(text);
    const d = f.defs.get('sharing-point.1');
    if (!/\(\(signer\)/.test(f.rows[0]?.text ?? '') || !d?.id?.z) return null;
    return { u: f.head.id.u, by: f.head.id.q, signer: { id: d.id.q, key: d.id.z.slice(2), label: d.hint } };
  } catch { return null; }
}

/** Read an approval or objection → { by (q_), ok: true | false, u (the certificate's id) } or null. */
export function readVerdict(text) {
  try {
    const f = readWavelet(text);
    const m = /^\(\(signer (ok|no)\) \((u_[0-9A-Z]+)\)\)/.exec(f.rows[0]?.text ?? '');
    return m ? { by: f.head.id.q, ok: m[1] === 'ok', u: m[2] } : null;
  } catch { return null; }
}

/** A trusted signer (by: { id, label, privateKey }) approves (ok) or objects to (no) certificate u → { path, text } for join/signer/. */
export async function verdict({ by, u, ok, person, now = Date.now() }) {
  const id = newId({ q: by.id, n: person.id, now });
  const time = timeLabel(now);
  const text = await signed({ privateKey: by.privateKey }, waveletText(headLine('chain', { '!': writeId(id), '@': person.label, "'t": time }), [], [`((signer ${ok ? 'ok' : 'no'}) (${u}))'t(${time})`]));
  return { path: `${FOLDER}${buildName({ words: ['signer', ok ? 'ok' : 'no'], person: person.label, time, u: uOf(id), kind: 'chain', ext: 'sign' })}`, text };
}

/**
 * The trusted signers: tidemark ({ q_: z_ } from project.json) plus every certificate waveletmarked by someone trusted, link by
 * link (≤ 10), that is 48 h old in the tide or approved by another trusted signer, and that no trusted signer objected
 * to. items: [{ text, at (ms, the storage's own time, see certificatesIn; Infinity = the tide names none: only an approval
 * counts) }] or texts alone (no tide, as between devices of a swarm: counts as old) (≤ 200). → { q_: z_ }
 */
export async function trustedSigners(tidemark, items = [], { now = Date.now(), wait = WAIT_MS } = {}) {
  return (await signerState(tidemark, items, { now, wait })).trusted;
}

/** Certificates waveletmarked by a trusted signer, still waiting (not 48 h old, not approved, not objected) → [{ u, signer, by,
 *  until (ms; Infinity: until another signer approves) }] */
export async function pendingSigners(tidemark, items = [], { now = Date.now(), wait = WAIT_MS } = {}) {
  return (await signerState(tidemark, items, { now, wait })).pending;
}

async function signerState(tidemark, items, { now, wait }) {
  const all = items.slice(0, MOST).map((x) => (typeof x === 'string' ? { text: x, at: null } : x));
  const certs = all.map((x) => ({ ...x, c: readCertificate(x.text) })).filter((x) => x.c);
  const verdicts = all.map((x) => ({ ...x, v: readVerdict(x.text) })).filter((x) => x.v);
  const waveletmarkedBy = async (trusted, q, text) => Boolean(trusted[q]) && checkWitness(trusted[q], text).catch(() => false);
  let out = [], objected = new Set();
  for (let pass = 0; pass < 5; pass++) { // objections can only come from someone trusted: trust, look at objections, again without
    const trusted = { ...(tidemark ?? {}) }, pending = [];
    for (let round = 0; round < 10; round++) {
      let added = false;
      for (const { text, at, c } of certs) {
        if (trusted[c.signer.id] || objected.has(c.u) || !(await waveletmarkedBy(trusted, c.by, text))) continue;
        let ok = false;
        for (const { text: vt, v } of verdicts) if (v.ok && v.u === c.u && v.by !== c.by && v.by !== c.signer.id && await waveletmarkedBy(trusted, v.by, vt)) ok = true;
        if (ok || at == null || now - at >= wait) { trusted[c.signer.id] = c.signer.key; added = true; }
        else if (!pending.some((p) => p.u === c.u)) pending.push({ u: c.u, signer: c.signer, by: c.by, until: at + wait });
      }
      if (!added) break;
    }
    const no = new Set(objected);
    for (const { text, v } of verdicts) if (!v.ok && await waveletmarkedBy(trusted, v.by, text)) for (const { c } of certs) if (c.u === v.u && v.by !== c.signer.id) no.add(c.u);
    out = { trusted, pending: pending.filter((p) => !no.has(p.u) && !trusted[p.signer.id]) };
    if (no.size === objected.size) break;
    objected = no;
  }
  return out;
}

/** The time a certificate counts from: the storage's own (stored) before the one a writer can set (at) → ms | null */
export const timeOf = (f) => (Number.isFinite(f?.stored) ? f.stored : Number.isFinite(f?.at) ? f.at : null);

/** All certificates, approvals and objections of a tide, read through store → [{ path, text, at (ms) }]. A tide that
 *  names no time for a wavelet (27.11., audit M1): at = Infinity, the certificate never counts by time, only by another
 *  signer's approval – a missing time must not read as "long ago". */
export async function certificatesIn(store) {
  const dec = new TextDecoder();
  const named = (p) => p.endsWith('.chain.sign') && p.slice(p.lastIndexOf('/') + 1).startsWith('(signer '); // as certify() and verdict() name them; anything else is not even read
  const wavelets = (await store.list(FOLDER).catch(() => [])).filter((f) => named(f.path)).slice(0, MOST);
  return Promise.all(wavelets.map(async (f) => ({ path: f.path, text: dec.decode(await store.read(f.path)), at: timeOf(f) ?? Infinity })));
}
