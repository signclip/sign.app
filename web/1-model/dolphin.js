// dolphin.js — a dolphin: one secret of 32 bytes, three knots (11.12., user: „Dolphin ist eine Zusammenfassung von
//            schlüsseln für jeden der zu“ · „Verschiedene dolphin Mark und Amber View oder kombination“ · „Dolphin
//            signieren“ · „Wir setzen dann auch um“).
//
// Purpose:   until now a dolphin was an amber knot only: 32 bytes that amber keys, held whole or in parts
//            (2-storage/amber-keys.js). Whoever held it laid keys under it; nobody else could give it anything, and it
//            signed nothing. Now the same 32 bytes give three knots, each by its task (loom §2):
//              amber   the bytes themselves                                    lays keys under it, as before
//              view    a P-256 pair from HKDF(bytes, "sign dolphin view 1")      others amber for its public half
//              mark    a P-256 pair from the bytes and a second thing          waveletmarks as the dolphin; its public
//                      (PBKDF2, as the paper's mark knot: 8-join/signers.js)   half z_ stands where a device's would
//            What others see of it: { id, viewKnot, key (z_) }, the public halves of its knots – the form of a device
//            in every description, hello and list of holders. So a line for a dolphin is a line for a device,
//            `(q_…) (ambered …)`, and every module that ambers for devices reaches a dolphin unchanged: key notes,
//            views, drops, the hello back.
//            Inside, one line per holder that belongs to it (amber-keys.js giveDolphin): a device, the paper, a
//            passkey, a thing, another dolphin – whole (any one opens) or in parts (several together).
//            One sees, two decide (user 08.12.: two things of mine for every widening): the view knot needs the bytes
//            alone, the mark knot the bytes and a second thing – my thoughts as typed, or the 32 bytes of a thing.
//            `alone`: a dolphin whose holders each waveletmark for it (a service, the Startpoints of a swarm) – its
//            mark knot comes from the bytes alone.
// In / out:  dolphinKnots(key, { second, alone }) → { name, id, viewKnot: { public, privateKey }, markKnot: { public,
//            privateKey } | null (neither second nor alone) }
//            dolphinId(name) → q_ + the first 16 chars of its name: whoever reads a note can tell that a line for
//            this id is a line for that dolphin, without holding it
//            holderOf(knots) → { id, viewKnot } as devices are listed · signerOf(knots, label) → { label, id, key,
//            viewKnot } as a description lists a signer · signsAs(knots, person) → { person, device, markKnot } as
//            notes and versions are waveletmarked
//            clean(text) → what was typed in one form (NFC, spaces as one, nothing around it)
// Depends:   crypto.js (keyFromSeed, viewKnotFromSeed), amber.js (keyName, keyBytes), Web Crypto (HKDF, PBKDF2)
// Test:      tests/dolphin.test.mjs
// Limits:    its knots ≈ 35 ms on a server for each pair (the point by hand, crypto.js), a phone 100–200 ms
//            (estimate), and ≈ 0.3 s more for a mark knot with a second thing (PBKDF2-SHA-256, 200,000 rounds, on purpose) · the id
//            carries 80 of the name's 130 bits: two dolphins with one id among 10⁶ ≈ 4 · 10⁻¹³ · whoever holds the bytes
//            and the public half of the mark knot can guess a typed second thing offline (≈ 15 bits = seconds on a
//            graphics card, ≈ 48 bits ≈ 180 years); the 32 bytes of a thing are beyond guessing · the private halves
//            are made from the bytes each time: they live in memory while used, never in the keystore (a device's own
//            knots stay there).

import { keyFromSeed, viewKnotFromSeed } from './crypto.js';
import { keyName, keyBytes } from './amber.js';

const subtle = () => globalThis.crypto.subtle;
const enc = new TextEncoder();
const ROUNDS = 200_000;
const raw = (k) => (typeof k === 'string' ? keyBytes(k) : k);

/** What was typed, made the same on any device: one form of letters, spaces as one, nothing around it. */
export const clean = (text) => String(text ?? '').normalize('NFC').trim().replace(/\s+/g, ' ');

/** The id a dolphin goes by in lines and descriptions, from its name alone. */
export const dolphinId = (name) => `q_${String(name).slice(0, 16)}`;

async function hkdf(key, info) {
  const base = await subtle().importKey('raw', key, 'HKDF', false, ['deriveBits']);
  return new Uint8Array(await subtle().deriveBits({ name: 'HKDF', hash: 'SHA-256', salt: new Uint8Array(32), info: enc.encode(info) }, base, 256));
}

/** The second thing as bytes: thoughts as typed (cleaned), or what a thing gives (32 bytes). Empty = none. */
function secondBytes(second) {
  if (second instanceof Uint8Array) return second;
  return enc.encode(clean(second));
}

/**
 * The knots of a dolphin from its 32 bytes. second: my thoughts (text) or a thing's 32 bytes – with it the dolphin has
 * a mark knot that only both together give. alone: its mark knot from the bytes alone. Neither: it sees and signs nothing.
 */
export async function dolphinKnots(key, { second = null, alone = false } = {}) {
  const bytes = raw(key);
  if (!(bytes instanceof Uint8Array) || bytes.length !== 32) throw new Error('a dolphin is 32 bytes');
  const name = await keyName(bytes), viewKnot = await viewKnotFromSeed(await hkdf(bytes, 'sign dolphin view 1'));
  let markKnot = null;
  if (alone) {
    const k = await keyFromSeed(await hkdf(bytes, 'sign dolphin mark alone 1'));
    markKnot = { public: k.public, privateKey: k.privateKey };
  } else if (second != null) {
    const more = secondBytes(second);
    if (!more.length) throw new Error('a mark knot needs its second thing');
    const both = new Uint8Array(32 + 1 + more.length);
    both.set(bytes); both[32] = 10; both.set(more, 33);
    const base = await subtle().importKey('raw', both, 'PBKDF2', false, ['deriveBits']);
    const seed = new Uint8Array(await subtle().deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: enc.encode('sign dolphin mark 1'), iterations: ROUNDS }, base, 256));
    const k = await keyFromSeed(seed);
    markKnot = { public: k.public, privateKey: k.privateKey };
  }
  return { name, id: dolphinId(name), viewKnot, markKnot };
}

/** A dolphin among holders: listed like a device, opened by whoever holds it. */
export const holderOf = (knots) => ({ id: knots.id, viewKnot: knots.viewKnot.public });

/** A dolphin among the signers of a description (2-storage/sharing-point.js describe). */
export function signerOf(knots, label) {
  if (!knots.markKnot) throw new Error('this dolphin has no mark knot');
  return { label, id: knots.id, key: knots.markKnot.public, viewKnot: knots.viewKnot.public };
}

/** Who waveletmarks when the dolphin does: the form giveKeys, giveView and newVersion take as signer. */
export function signsAs(knots, person, label = null) {
  if (!knots.markKnot) throw new Error('this dolphin has no mark knot');
  return { person, device: knots.id, markKnot: knots.markKnot, ...(label ? { label } : {}) };
}
