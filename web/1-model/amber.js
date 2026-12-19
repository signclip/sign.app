// ambered.js — end to end (22.11., built as mechanics, switched on in no group yet): a key per wavelet, pieces of 8 MiB,
//            wavelet keys kept by a view all.
//
// Purpose:   a group's wavelets are ambered on the device before they leave; Nextcloud, Hetzner, the gateway and the
//            moon see sizes, times and month folders only. Three levels (md [Overview]/infrastructure-setup.svg §9):
//              view knot (P-256, crypto.js)  opens the view all once: it came ambered in the hello back
//              view all (AES-256, 32 bytes)  opens the group's runs (2-storage/amber-store.js), which hold the wavelet keys
//              wavelet key (AES-256, 32 bytes)   drawn new for every wavelet; opens that wavelet's pieces, nothing else
//            An ambered wavelet = its pieces one after the other, each AES-256-GCM. Nonce = piece number: a wavelet key ambers
//            one wavelet only, so a counter never repeats. Piece number and "last" are bound into every piece: a piece
//            moved, swapped or cut off never opens. Name = SHA-256 of the ambered bytes: the same ambered wavelet has the
//            same name everywhere, so a copy into another group moves the bytes as they are and only the 32-byte wavelet
//            key is ambered again (≈ 0.1 ms).
//            Key name (26.11.): a view all has a name, 26 Base32 chars of SHA-256("sign key 1" + key). It says which
//            key ambers a run and nothing about the key, so a sharing point can have its view alls one after the
//            other (2-storage/amber-keys.js: someone leaves, a device is lost) and each device knows which one opens.
//            Paper (01.12., from backup-key.js: the backup is an ambered sharing point, 2-storage/routes.js): the paper
//            password is one more holder of a key note – PBKDF2-SHA-256, 210,000 rounds → AES-256-GCM, ≈ 0.2 s a line
//            on a phone on purpose (guessing stays slow); 26 Base32 chars ≈ 130 bit; printed in groups of four.
// Depends:   Web Crypto, ids.js (Base32), crypto.js (amber/unamber for the view knot, newPassword), hash-stream.js (the name of a wavelet that comes in pieces)
// Test:      tests/amber.test.mjs
// Limits:    PIECE = 8 MiB plain → 8 MiB + 16 bytes ambered (1 GB: 128 pieces, 2 KB more) · ≤ 2³² pieces per wavelet ·
//            openPiece holds one piece (seek in a video); amberWavelet/openFile hold the whole wavelet ·
//            amberedPieces (30.11.): the ambered wavelet piece by piece from pieces of the plain one – one plain and one
//            ambered piece in memory (16 MiB), whatever the size; the same key and the same plain bytes give the same
//            ambered bytes (the nonce is the piece number), so a range asked twice comes out the same and a broken
//            upload goes on. That is also why a wavelet key must never amber other bytes: amber-store.js keeps key and
//            wavelet together · amberedName: SHA-256 of all ambered bytes without holding them (hash-stream.js, the
//            slowest step: ≈ 165 MB/s on a server CPU, a phone ≈ 35–55 MB/s, so 1 GB ≈ 20–30 s there) ·
//            measured with Web Crypto on a server CPU: ≈ 2.4 GB/s ambering, ≈ 1.4 GB/s opening, 0.07 ms per key;
//            a phone a few 100 MB/s (estimate, not measured).

import { toBase32, fromBase32 } from './ids.js';
import { amber, unamber, newPassword } from './crypto.js';
import { hashStream } from './hash-stream.js';

export const PIECE = 8 * 1024 * 1024;
const TAG = 16;
const STEP = PIECE + TAG;
const subtle = () => globalThis.crypto.subtle;
const enc = new TextEncoder();

/** A new key of 32 random bytes: a view all or a wavelet key. Nothing is derived, no password. */
export const newKey = () => globalThis.crypto.getRandomValues(new Uint8Array(32));

/** 32 bytes ↔ 52 Base32 chars (as the backup key). */
export const keyText = (key) => toBase32(key);
export function keyBytes(text) {
  if (!/^[0-9A-Z]{52}$/.test(text ?? '')) throw new Error('a key is 52 Base32 chars (32 bytes)');
  let v = fromBase32(text);
  const out = new Uint8Array(32);
  for (let i = 31; i >= 0; i--) { out[i] = Number(v & 255n); v >>= 8n; }
  return out;
}

const aes = (raw, use) => subtle().importKey('raw', raw, 'AES-GCM', false, use);
function nonce(i) {
  const n = new Uint8Array(12);
  new DataView(n.buffer).setUint32(8, i);
  return n;
}
function bound(i, last) { // what every piece carries along unseen: which wavelet format, which piece, the last one or not
  const a = new Uint8Array(16);
  a.set(enc.encode('sign file 1'));
  new DataView(a.buffer).setUint32(11, i);
  a[15] = last ? 1 : 0;
  return a;
}

/** The name of a view all: which key ambers a run (amber-store.js), which key a note gives (amber-keys.js). 130 bit. */
export async function keyName(key) {
  const mark = enc.encode('sign key 1');
  const all = new Uint8Array(mark.length + 32);
  all.set(mark); all.set(typeof key === 'string' ? keyBytes(key) : key, mark.length);
  return toBase32(new Uint8Array(await subtle().digest('SHA-256', all))).slice(0, 26);
}
/** How many pieces n plain bytes become (at least one, also for 0 bytes) and how long the ambered wavelet is. */
export const piecesOf = (n) => Math.max(1, Math.ceil(n / PIECE));
export const amberedSize = (n) => n + TAG * piecesOf(n);
/** Where piece i lies in an ambered wavelet of the given length: [start, end) – for reading one piece only. */
export const pieceRange = (length, i) => [i * STEP, Math.min(length, (i + 1) * STEP)];
const piecesIn = (length) => Math.ceil(length / STEP);

/** Amber piece i of a file: its plain bytes → PIECE + 16 ambered ones (less for the last). k: the key once imported, for many pieces. */
export async function amberPiece(part, waveletKey, i, last, k = null) {
  const key = k ?? await aes(waveletKey, ['encrypt']);
  return new Uint8Array(await subtle().encrypt({ name: 'AES-GCM', iv: nonce(i), additionalData: bound(i, last) }, key, part));
}

/** Amber plain bytes with a wavelet key → the ambered file. */
export async function amberWavelet(bytes, waveletKey) {
  const k = await aes(waveletKey, ['encrypt']);
  const n = piecesOf(bytes.length);
  const out = new Uint8Array(amberedSize(bytes.length));
  for (let i = 0; i < n; i++) out.set(await amberPiece(bytes.subarray(i * PIECE, Math.min(bytes.length, (i + 1) * PIECE)), null, i, i === n - 1, k), i * STEP);
  return out;
}

/**
 * The ambered wavelet as pieces (2-storage/pieces.js: { size, slice(from, to) }), made from the pieces of the plain wavelet
 * when a range is asked for – the same bytes amberWavelet gives, never all of them at once. Any range, in any order,
 * as often as asked (a store that goes on after a break asks again): one plain piece is read and ambered per ambered
 * piece touched, the last one is kept.
 */
export function amberedPieces(plain, waveletKey) {
  const n = piecesOf(plain.size), size = amberedSize(plain.size);
  let k = null, kept = null; // kept: { i, bytes } the ambered piece made last
  const piece = async (i) => {
    if (kept?.i === i) return kept.bytes;
    k ??= await aes(waveletKey, ['encrypt']);
    const part = await plain.slice(i * PIECE, Math.min(plain.size, (i + 1) * PIECE));
    kept = { i, bytes: await amberPiece(part instanceof Uint8Array ? part : new Uint8Array(part), null, i, i === n - 1, k) };
    return kept.bytes;
  };
  return {
    size,
    async slice(from, to) {
      const a = Math.max(0, from), b = Math.min(to, size);
      if (b <= a) return new Uint8Array(0);
      const first = Math.floor(a / STEP), end = Math.floor((b - 1) / STEP);
      if (first === end) return (await piece(first)).subarray(a - first * STEP, b - first * STEP);
      const out = new Uint8Array(b - a);
      for (let i = first; i <= end; i++) {
        const bytes = await piece(i), x = Math.max(a, i * STEP), y = Math.min(b, i * STEP + bytes.length);
        out.set(bytes.subarray(x - i * STEP, y - i * STEP), x - a);
      }
      return out;
    },
  };
}

/** The name of an ambered wavelet that comes in pieces: as nameOf, summed while one ambered piece after the other passes. */
export async function amberedName(ambered) {
  const sum = hashStream();
  for (let at = 0; at < ambered.size; at += STEP) sum.add(await ambered.slice(at, Math.min(at + STEP, ambered.size)));
  return sum.done().slice(0, 26);
}

/** Open piece i of an ambered wavelet (the whole wavelet, or only that piece's bytes from pieceRange: give length then). */
export async function openPiece(amberedOrPiece, waveletKey, i, length = amberedOrPiece.length, k = null) {
  const [a, b] = pieceRange(length, i);
  const piece = amberedOrPiece.length === length ? amberedOrPiece.subarray(a, b) : amberedOrPiece;
  const key = k ?? await aes(waveletKey, ['decrypt']);
  const last = i === piecesIn(length) - 1;
  return new Uint8Array(await subtle().decrypt({ name: 'AES-GCM', iv: nonce(i), additionalData: bound(i, last) }, key, piece));
}

/** Open a whole ambered file. Fails if a single byte was changed, a piece moved or the end cut off. */
export async function openFile(ambered, waveletKey) {
  if (!ambered?.length) throw new Error('not an ambered file');
  const k = await aes(waveletKey, ['decrypt']);
  const n = piecesIn(ambered.length);
  const out = new Uint8Array(ambered.length - TAG * n);
  for (let i = 0; i < n; i++) out.set(await openPiece(ambered, null, i, ambered.length, k), i * PIECE);
  return out;
}

/** The name of an ambered file: 26 Base32 chars of its SHA-256 (130 bit). Says nothing about the content. */
export async function nameOf(ambered) {
  return toBase32(new Uint8Array(await subtle().digest('SHA-256', ambered))).slice(0, 26);
}

/** Amber small bytes (a run, a key) with a 32-byte key: 12 bytes nonce + data + 16 bytes check. label binds the use. */
export async function amberBytes(bytes, key, label) {
  const iv = globalThis.crypto.getRandomValues(new Uint8Array(12));
  const data = new Uint8Array(await subtle().encrypt({ name: 'AES-GCM', iv, additionalData: enc.encode(label) }, await aes(key, ['encrypt']), bytes));
  const out = new Uint8Array(12 + data.length);
  out.set(iv); out.set(data, 12);
  return out;
}
export async function openBytes(ambered, key, label) {
  return new Uint8Array(await subtle().decrypt({ name: 'AES-GCM', iv: ambered.subarray(0, 12), additionalData: enc.encode(label) }, await aes(key, ['decrypt']), ambered.subarray(12)));
}

/** The view all for one device: ambered for its view knot (ECDH P-256 → HKDF → AES-GCM, crypto.js), one line. */
export const amberViewAll = (viewKnotB32, viewAll) => amber(viewKnotB32, keyText(viewAll));
export const openViewAll = async (viewKnotPrivate, line) => keyBytes(await unamber(viewKnotPrivate, line));

/**
 * 32 bytes (a key, a part of one) ambered with a secret of 32 bytes – what a passkey gives, a card or stick, or the
 * dolphin itself (amber-keys.js): HKDF-SHA-256 with a fresh salt → AES-256-GCM. label binds what the line says it
 * holds. → 'salt iv data' in Base32, the shape of a paper line. No password is stretched here: the secret is random.
 */
const fixed = (text, n) => { let v = fromBase32(text); const out = new Uint8Array(n); for (let i = n - 1; i >= 0; i--) { out[i] = Number(v & 255n); v >>= 8n; } return out; };
async function secretKey(secret, salt, use) {
  if (!(secret instanceof Uint8Array) || secret.length !== 32) throw new Error('a secret is 32 bytes');
  const base = await subtle().importKey('raw', secret, 'HKDF', false, ['deriveKey']);
  return subtle().deriveKey({ name: 'HKDF', hash: 'SHA-256', salt, info: enc.encode('sign secret 1') }, base, { name: 'AES-GCM', length: 256 }, false, use);
}
export async function amberWithSecret(bytes, secret, label) {
  if (bytes?.length !== 32) throw new Error('what is ambered for a holder is 32 bytes');
  const salt = globalThis.crypto.getRandomValues(new Uint8Array(16)), iv = globalThis.crypto.getRandomValues(new Uint8Array(12));
  const data = new Uint8Array(await subtle().encrypt({ name: 'AES-GCM', iv, additionalData: enc.encode(label) }, await secretKey(secret, salt, ['encrypt']), bytes));
  return [toBase32(salt), toBase32(iv), toBase32(data)].join(' ');
}
export async function openWithSecret(text, secret, label) {
  const [salt, iv, data] = String(text).split(' ');
  return new Uint8Array(await subtle().decrypt({ name: 'AES-GCM', iv: fixed(iv, 12), additionalData: enc.encode(label) }, await secretKey(secret, fixed(salt, 16), ['decrypt']), fixed(data, 48)));
}

/** A new paper password (26 chars). Printed on the emergency sheet, never shown on screen. */
export const newPaperPassword = newPassword;
const ROUNDS = 210_000;
async function paperKey(password, salt) { // spaces and dashes as printed in groups do not count, nor small letters
  const base = await subtle().importKey('raw', enc.encode(password.replace(/[\s-]+/g, '').toUpperCase()), 'PBKDF2', false, ['deriveKey']);
  return subtle().deriveKey({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations: ROUNDS }, base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
}
/** A key text of 52 chars ambered with the paper password → 'salt iv data' in Base32 (one holder in a key note). */
export async function amberForPaper(keyText, paper) {
  const salt = globalThis.crypto.getRandomValues(new Uint8Array(16)), iv = globalThis.crypto.getRandomValues(new Uint8Array(12));
  const data = new Uint8Array(await subtle().encrypt({ name: 'AES-GCM', iv }, await paperKey(paper, salt), enc.encode(keyText)));
  return [toBase32(salt), toBase32(iv), toBase32(data)].join(' ');
}
export async function openWithPaper(line, paper) {
  const [salt, iv, data] = String(line).split(' '); // data: key text (52) + 16 tag bytes = 68 bytes
  return new TextDecoder().decode(await subtle().decrypt({ name: 'AES-GCM', iv: fixed(iv, 12) }, await paperKey(paper, fixed(salt, 16)), fixed(data, 68)));
}
