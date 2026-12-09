// light.js — a device's mark as a light sign at the ring, read by another device's camera; and as three words when the
//            light does not get through (28.11., decided: „vor Ort Lichtzeichen am Ring, kein QR-Code“; Plan step 4a).
//
// Purpose:   two people stand together; one takes the other into a group (a touch, 8-join/swarm.js). The touch needs
//            the other device's card – its name, q_ and key. Her hello already lies at the group's tide with that card
//            (waiting), so only enough to find it among the waiting ones has to travel from device to device:
//              mark      33 bits of SHA-256(q_ + " " + key): among 50 waiting hellos two share one with
//                        probability ≈ 50² / 2³⁴ ≈ 1.5 × 10⁻⁷
//              code      the mark + 7 bits CRC = 40 bits → 26 digits of three values (3²⁶ ≈ 2.5 × 10¹² ≥ 2⁴⁰)
//              light     the ring shows one colour after the other: white = start, then 26 colours of the app (coral,
//                        blue, mint, yellow). Each colour differs from the one before; which of the three others comes
//                        is the digit – so the reader needs no clock, only "the colour changed", and a slow camera reads a
//                        fast screen as long as each colour stands ≥ 2 pictures
//              words     the same 33 bits as three made-up words of 4 letters (consonant vowel consonant vowel, 12 bits
//                        each: „bake fila tomo“) – said aloud or typed when the light does not reach
// Depends:   nothing (pure; the hash is given in by the caller, e.g. crypto.subtle)
// Test:      tests/swarm.test.mjs ("light")
// Limits:    27 colours a round · at 150 ms a colour ≈ 4 s a round (the ring repeats it; the reader takes the first round
//            whose CRC holds) · CRC-7 lets ≈ 1 in 128 wrong rounds through: a found mark is only a hint – the touch
//            itself still names the card and is ambered (swarm.js) · colours read from the middle of the picture: the
//            ring must stand there · in bright sun the colours fade: to be measured (TODO „Wege“).

export const COLOURS = Object.freeze(['coral', 'blue', 'mint', 'yellow']);
export const RGB = Object.freeze({ white: [255, 255, 255], coral: [240, 128, 100], blue: [100, 150, 230], mint: [80, 200, 150], yellow: [240, 200, 70] });
export const DIGITS = 26, MARK_BITS = 33;

/** CRC-7 (polynomial x⁷ + x³ + 1) over the 33 bits of a mark, as a number 0…127. */
export function crc7(mark) {
  let crc = 0;
  for (let i = MARK_BITS - 1; i >= 0; i--) {
    const bit = Math.floor(mark / 2 ** i) % 2;
    const top = (crc >> 6) & 1;
    crc = ((crc << 1) & 0x7f) ^ ((top ^ bit) ? 0x09 : 0);
  }
  return crc;
}

/** The mark of a device: the first 33 bits of the SHA-256 of "q_… key" (digest: Uint8Array of 32 bytes). → number */
export function markOf(digest) {
  return digest[0] * 2 ** 25 + digest[1] * 2 ** 17 + digest[2] * 2 ** 9 + digest[3] * 2 + (digest[4] >> 7);
}

/** The text whose SHA-256 is the mark (the caller hashes it). */
export const markText = ({ id, key }) => `${id} ${key}`;

/** mark (0 … 2³³−1) → the colours of one round: ['white', 26 colours] */
export function lightOf(mark) {
  let code = BigInt(mark) * 128n + BigInt(crc7(mark));
  const digits = [];
  for (let i = 0; i < DIGITS; i++) { digits.push(Number(code % 3n)); code /= 3n; }
  const out = ['white'];
  let at = 0; // the colour before the first: coral
  for (const d of digits) { at = (at + 1 + d) % 4; out.push(COLOURS[at]); }
  return out;
}

/** Colours read one after another (runs of the same colour are one; null = nothing clear) → the first mark whose CRC holds, or null */
export function markFromLight(seen) {
  const runs = [];
  for (const c of seen) if (c && c !== runs.at(-1)) runs.push(c);
  for (let s = runs.indexOf('white'); s >= 0 && s < runs.length; s = runs.indexOf('white', s + 1)) {
    const round = runs.slice(s + 1, s + 1 + DIGITS);
    if (round.length < DIGITS || round.includes('white')) continue;
    let at = 0, code = 0n, weight = 1n, ok = true;
    for (const c of round) {
      const next = COLOURS.indexOf(c), d = (next - at - 1 + 4) % 4;
      if (next < 0 || d > 2) { ok = false; break; } // the same colour twice cannot be (runs) – a misread
      code += BigInt(d) * weight; weight *= 3n; at = next;
    }
    if (!ok || code >= 2n ** 40n) continue;
    const mark = Number(code / 128n), crc = Number(code % 128n);
    if (crc7(mark) === crc) return mark;
  }
  return null;
}

/** One picture's colour in the middle (mean r g b, 0–255) → the nearest colour of the light, or null when none is near. */
export function colourOf([r, g, b], { most = 70 } = {}) {
  const bright = Math.max(r, g, b);
  if (bright < 90) return null; // too dark: no light sign there
  const k = 255 / bright, [x, y, z] = [r * k, g * k, b * k]; // as bright as the brightest: a dimmer screen reads the same
  let best = null, near = Infinity;
  for (const [name, [R, G, B]] of Object.entries(RGB)) {
    const kk = 255 / Math.max(R, G, B), d = Math.hypot(x - R * kk, y - G * kk, z - B * kk);
    if (d < near) { near = d; best = name; }
  }
  return near <= most ? best : null;
}

const CONSONANTS = 'bdfghklmnprstvwz', VOWELS = 'aeio';

/** mark → three words of 4 letters („bake fila tomo“), 12 bits each (the top 3 bits of the third are 0). */
export function wordsOf(mark) {
  const word = (n) => CONSONANTS[(n >> 8) & 15] + VOWELS[(n >> 6) & 3] + CONSONANTS[(n >> 2) & 15] + VOWELS[n & 3];
  const hi = Math.floor(mark / 2 ** 24), mid = Math.floor(mark / 2 ** 12) % 4096, lo = mark % 4096;
  return [word(hi), word(mid), word(lo)];
}

/** Three words → the mark, or null (a word that is not of this form). Case and spaces do not matter. */
export function markFromWords(words) {
  const list = (Array.isArray(words) ? words : String(words).trim().split(/\s+/)).map((w) => w.toLowerCase());
  if (list.length !== 3) return null;
  const nums = list.map((w) => {
    if (!/^[a-z]{4}$/.test(w)) return null;
    const [a, b, c, d] = [CONSONANTS.indexOf(w[0]), VOWELS.indexOf(w[1]), CONSONANTS.indexOf(w[2]), VOWELS.indexOf(w[3])];
    return [a, b, c, d].some((x) => x < 0) ? null : (a << 8) | (b << 6) | (c << 2) | d;
  });
  if (nums.some((n) => n == null) || nums[0] >= 2 ** 9) return null;
  return nums[0] * 2 ** 24 + nums[1] * 2 ** 12 + nums[2];
}
