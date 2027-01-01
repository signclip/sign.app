// crypto.js — keys, signatures, ambering, secure randomness. Only what the platform has built in.
//
// Purpose:   every key is P-256 (ECDSA to sign, ECDH to agree; 30.11., user: fresh start, one curve): the curve the
//            phones' secure hardware has, Android Keystore and StrongBox, iOS Secure Enclave; z_ = 33 bytes compressed,
//            always 53 characters: sign wavelets, confirm devices (join), sign wishes to a gateway, the paper's signer key
//            (keyFromSeed: same code, same key). A key handle may be native (9-ui/native-keys.js):
//            { sign(bytes) → raw r‖s } or { agree(peer65) → shared bits }, then the private half sits in the Keystore ·
//            viewKnot (ECIES): the moon APK ambers a device app password so only the asking device
//            can open it: ECDH P-256 → HKDF-SHA-256 → AES-256-GCM · viewKnotFromSeed (11.12.): the same pair from
//            given bytes, on every device that holds them (a dolphin's view knot, dolphin.js) ·
//            amberWith (01.01.): text ambered with a word of 260 bits only two devices hold – it stays shut even when a view knot opens one day ·
//            secure randomness for codes, numbers and random draws (never Math.random) · codeOf: a device by 4 characters, to compare by eye.
// Depends:   Web Crypto (every current browser, Node 20+). No library.
// Test:      tests/model.test.mjs
// Limits:    keyFromSeed ≈ 35 ms on a server, est. 100–200 ms on a phone, once (BigInt point math, not constant time: only on the device where the code
//            is typed) · signature 64 bytes (r‖s, 103 characters), ~0.1–1 ms in the browser, ≈ 5–50 ms in the Keystore · ambered app
//            password ~150 bytes · private keys non-extractable: they never leave the device (storage holds the handle).
// Witness:   y_ inside !( ) of the own head (decision 08.11.): signature over the whole wavelet
//            without its y_ token; copies keep it; checked with the public key of device q_.

import { toBase32, fromBase32 } from './ids.js';

const subtle = () => globalThis.crypto.subtle;
const enc = new TextEncoder();
const b32 = (buf) => toBase32(new Uint8Array(buf));
const bytesOf = (text, length) => {
  let v = fromBase32(text);
  const out = new Uint8Array(length);
  for (let i = length - 1; i >= 0; i--) { out[i] = Number(v & 255n); v >>= 8n; }
  return out;
};

const P = 2n ** 256n - 2n ** 224n + 2n ** 192n + 2n ** 96n - 1n, B = 0x5ac635d8aa3a93e7b3ebbd55769886bc651d06b0cc53b0f63bce3c3e27d2604bn;
const pow = (b, e) => { let r = 1n; b %= P; for (; e > 0n; e >>= 1n, b = (b * b) % P) if (e & 1n) r = (r * b) % P; return r; };
const big = (bytes) => bytes.reduce((v, x) => (v << 8n) | BigInt(x), 0n), bytes32 = (v) => Uint8Array.from({ length: 32 }, (_, i) => Number((v >> BigInt(8 * (31 - i))) & 255n));
/** P-256 public key: 65 raw bytes (04 x y) → 33 (02|03 x). */
export const compressP256 = (raw) => Uint8Array.from([2 + (raw[64] & 1), ...raw.slice(1, 33)]);
/** P-256 public key: 33 bytes → 65 raw bytes; y = √(x³ − 3x + b) mod p (p ≡ 3 mod 4). */
export function decompressP256(c) {
  const x = big(c.slice(1)), y2 = (((x * x % P) * x - 3n * x + B) % P + P) % P;
  let y = pow(y2, (P + 1n) / 4n);
  if ((y * y) % P !== y2) throw new Error('not a P-256 key');
  if (Number(y & 1n) !== (c[0] & 1)) y = P - y;
  return Uint8Array.from([4, ...bytes32(x), ...bytes32(y)]);
}

// A P-256 key from given bytes (the paper). Web Crypto makes P-256 keys only at random; a key from given bytes needs
// its public point, which Web Crypto does not compute – so here by hand: affine coordinates, double-and-add.
const N = 0xffffffff00000000ffffffffffffffffbce6faada7179e84f3b9cac2fc632551n;
const G = [0x6b17d1f2e12c4247f8bce6e563a440f277037d812deb33a0f4a13945d898c296n, 0x4fe342e2fe1a7f9b8ee7eb4a7c0f9e162bce33576b315ececbb6406837bf51f5n];
const m = (v) => ((v % P) + P) % P, inv = (a) => pow(m(a), P - 2n);
function add(p, q) {
  if (!p) return q;
  if (!q) return p;
  const [x1, y1] = p, [x2, y2] = q;
  if (x1 === x2 && m(y1 + y2) === 0n) return null;
  const l = x1 === x2 ? m((3n * x1 * x1 - 3n) * inv(2n * y1)) : m((y2 - y1) * inv(x2 - x1));
  const x3 = m(l * l - x1 - x2);
  return [x3, m(l * (x1 - x3) - y1)];
}
const times = (k) => { let r = null; for (let p = G; k > 0n; k >>= 1n, p = add(p, p)) if (k & 1n) r = add(r, p); return r; };
const url64 = (bytes) => btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');

/** 32 given bytes as a P-256 key: its number d and its public point, the same on every device. */
function pointOf(seed) {
  const d = (big(seed) % (N - 1n)) + 1n; // 1 ≤ d < n; the remainder's bias ≈ 2⁻³²
  const [x, y] = times(d);
  return { jwk: { kty: 'EC', crv: 'P-256', d: url64(bytes32(d)), x: url64(bytes32(x)), y: url64(bytes32(y)) }, whole: Uint8Array.from([4, ...bytes32(x), ...bytes32(y)]) };
}

/** A P-256 signing key from 32 bytes: same bytes, same key on every device → { privateKey (sign only), raw: 33 bytes, public: their Base32 }. */
export async function keyFromSeed(seed) {
  const { jwk, whole } = pointOf(seed);
  const privateKey = await subtle().importKey('jwk', jwk, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign']);
  const raw = compressP256(whole);
  return { privateKey, raw, public: b32(raw) };
}

/**
 * A view knot from 32 bytes (11.12., a dolphin's: 1-model/dolphin.js): same bytes, same pair on every device that holds
 * them → { privateKey (agree only), public: Base32 of the 65 raw bytes } – the form newViewKnot() gives, so amber() and
 * unamber() take it as they take a device's. Never the bytes of a mark knot: one pair has one task.
 */
export async function viewKnotFromSeed(seed) {
  const { jwk, whole } = pointOf(seed);
  const privateKey = await subtle().importKey('jwk', jwk, { name: 'ECDH', namedCurve: 'P-256' }, false, ['deriveBits']);
  return { privateKey, public: b32(whole) };
}

/** Mark knot (also the line knot): { privateKey (handle, never leaves), publicKey, public: Base32 of 33 bytes }. */
export async function newMarkKnot() {
  const k = await subtle().generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign', 'verify']);
  return { privateKey: k.privateKey, publicKey: k.publicKey, public: b32(compressP256(new Uint8Array(await subtle().exportKey('raw', k.publicKey)))) };
}

/** Sign bytes or text; returns the signature in Base32 (103 characters). privateKey: a CryptoKey or a native handle. */
export async function sign(privateKey, data) {
  const bytes = typeof data === 'string' ? enc.encode(data) : data;
  if (typeof privateKey?.sign === 'function') return b32(await privateKey.sign(bytes)); // native: the Keystore signs
  if (privateKey?.algorithm?.name !== 'ECDSA') throw new Error('not a P-256 key');
  return b32(await subtle().sign({ name: 'ECDSA', hash: 'SHA-256' }, privateKey, bytes));
}

/**
 * Check a signature against a P-256 public key given in Base32 (53 characters). Anything that is no key or no signature
 * counts for nothing: false, never an error (17.12., review: a y_ with a U in it, or a z_ off the curve, threw – and one
 * such wavelet in a shared folder stopped the whole index, a rename or a move note from being read).
 */
export async function verify(publicB32, data, signatureB32) {
  if (String(publicB32).length !== 53 || !/^[0-9A-Z]+$/.test(String(signatureB32 ?? ''))) return false;
  try {
    const bytes = typeof data === 'string' ? enc.encode(data) : data, sig = bytesOf(signatureB32, 64);
    const key = await subtle().importKey('raw', decompressP256(bytesOf(publicB32, 33)), { name: 'ECDSA', namedCurve: 'P-256' }, false, ['verify']);
    return await subtle().verify({ name: 'ECDSA', hash: 'SHA-256' }, key, sig, bytes);
  } catch { return false; }
}

/** View knot of the asking device: ECDH P-256. public: Base32 of the 65 raw bytes. */
export async function newViewKnot() {
  const k = await subtle().generateKey({ name: 'ECDH', namedCurve: 'P-256' }, false, ['deriveBits']);
  return { privateKey: k.privateKey, public: b32(await subtle().exportKey('raw', k.publicKey)) };
}

async function aesKey(privateKey, publicRaw) {
  const shared = typeof privateKey?.agree === 'function' ? await privateKey.agree(publicRaw) // native: the Keystore agrees, the key stays inside
    : await subtle().deriveBits({ name: 'ECDH', public: await subtle().importKey('raw', publicRaw, { name: 'ECDH', namedCurve: 'P-256' }, false, []) }, privateKey, 256);
  const hkdf = await subtle().importKey('raw', shared, 'HKDF', false, ['deriveKey']);
  return subtle().deriveKey({ name: 'HKDF', hash: 'SHA-256', salt: new Uint8Array(32), info: enc.encode('sign viewKnot 1') }, hkdf, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
}

/** Moon side: amber text for the device whose viewKnot public key is given. Returns one line of text. */
export async function amber(devicePublicB32, text) {
  const eph = await subtle().generateKey({ name: 'ECDH', namedCurve: 'P-256' }, false, ['deriveBits']);
  const key = await aesKey(eph.privateKey, bytesOf(devicePublicB32, 65));
  const iv = globalThis.crypto.getRandomValues(new Uint8Array(12));
  const data = await subtle().encrypt({ name: 'AES-GCM', iv }, key, enc.encode(text));
  return [b32(await subtle().exportKey('raw', eph.publicKey)), b32(iv), b32(data)].join(' ');
}

/** Device side: open what was ambered for it. Fails if anything was changed on the way. */
export async function unamber(privateKey, ambered) {
  const [ephB32, ivB32, dataB32] = ambered.split(' ');
  const key = await aesKey(privateKey, bytesOf(ephB32, 65));
  const dataLen = Math.floor((dataB32.length * 5) / 8);
  const plain = await subtle().decrypt({ name: 'AES-GCM', iv: bytesOf(ivB32, 12) }, key, bytesOf(dataB32, dataLen));
  return new TextDecoder().decode(plain);
}

/**
 * Amber with a word two devices hold and nobody else (01.01.): one drew it (52 characters, 260 bits) and brought it to the other ambered for its
 * view knot. HKDF-SHA-256 with a fresh salt → AES-256-GCM. → 'salt iv data' in Base32. What lies in the open in this form asks for the word itself:
 * the view knot of the device alone opens nothing.
 */
async function wordKey(word, salt, use) {
  if (String(word).length < 52) throw new Error('a word of 52 characters'); // nothing short, nothing typed: it is not stretched
  const base = await subtle().importKey('raw', enc.encode(word), 'HKDF', false, ['deriveKey']);
  return subtle().deriveKey({ name: 'HKDF', hash: 'SHA-256', salt, info: enc.encode('sign word 1') }, base, { name: 'AES-GCM', length: 256 }, false, [use]);
}
export async function amberWith(word, text) {
  const salt = globalThis.crypto.getRandomValues(new Uint8Array(16)), iv = globalThis.crypto.getRandomValues(new Uint8Array(12));
  return [b32(salt), b32(iv), b32(await subtle().encrypt({ name: 'AES-GCM', iv }, await wordKey(word, salt, 'encrypt'), enc.encode(text)))].join(' ');
}
export async function unamberWith(word, ambered) {
  const [salt, iv, data] = String(ambered).split(' ');
  return new TextDecoder().decode(await subtle().decrypt({ name: 'AES-GCM', iv: bytesOf(iv, 12) }, await wordKey(word, bytesOf(salt, 16), 'decrypt'), bytesOf(data, Math.floor((data.length * 5) / 8))));
}

/** A device by 4 characters, the same on both devices (Crockford Base32 of SHA-256 of its view knot, 20 bits): who stands beside it compares them by eye. */
export async function codeOf(viewKnot) {
  const h = new Uint8Array(await subtle().digest('SHA-256', enc.encode(String(viewKnot)))), bits = (h[0] << 12) | (h[1] << 4) | (h[2] >> 4);
  return [15, 10, 5, 0].map((sh) => '0123456789ABCDEFGHJKMNPQRSTVWXYZ'[(bits >> sh) & 31]).join('');
}

const W = / y_[0-9A-Z]+(?=[ )])/;

/** The wavelet without its witness: what is signed and checked. */
export function unwitnessed(text) {
  const [head, ...rest] = text.split('\n');
  return [head.replace(W, ''), ...rest].join('\n');
}

/** Sign a .sign text: the witness y_ goes into !( ) of the head line. */
export async function witness(privateKey, text) {
  const plain = unwitnessed(text);
  const w = await sign(privateKey, plain);
  const [head, ...rest] = plain.split('\n');
  const at = head.indexOf('!(');
  if (at < 0) throw new Error('head without !( )');
  const close = head.indexOf(')', at);
  return [head.slice(0, close) + ` y_${w}` + head.slice(close), ...rest].join('\n');
}

/** Witness the text if a mark knot is there, else leave it (before the first key, foreign tools). */
export async function signed(markKnot, text) {
  return markKnot ? witness(markKnot.privateKey, text) : text;
}

/** Is the witness of this text right for the public key of its device? */
export async function checkWitness(publicB32, text) {
  const m = /y_([0-9A-Z]+)/.exec(text.split('\n')[0]);
  return m ? verify(publicB32, unwitnessed(text), m[1]) : false;
}

/** A password for a link (read-only link, wavelet drop): 26 Base32 characters = 130 bits. */
export function newPassword() {
  return toBase32(globalThis.crypto.getRandomValues(new Uint8Array(17))).slice(-26);
}

/** A secure random integer 0 ≤ n < max (no modulo bias). */
export function randomInt(max) {
  const limit = 2 ** 32 - (2 ** 32 % max);
  const buf = new Uint32Array(1);
  do globalThis.crypto.getRandomValues(buf); while (buf[0] >= limit);
  return buf[0] % max;
}

/**
 * A password of digits alone (01.01., user: „dass die next Cloud nur mit Zahlen genutzt wird“): 12 of them = 10¹² numbers, for a server that counts who
 * tries – a Nextcloud turns an address away for 30 min after 10 tries. Nothing is ambered with it: whoever could try offline would find it.
 */
export const newNumber = (n = 12) => Array.from({ length: n }, () => randomInt(10)).join('');

/** Draw n different items at random (password gestures, ~(random 3)). */
export function draw(list, n) {
  const pool = [...list];
  const out = [];
  while (out.length < n && pool.length) out.push(pool.splice(randomInt(pool.length), 1)[0]);
  return out;
}
