// landmarks.js — the form of a landmarks strand :~l: every point of body, hands and face, picture by picture.
//
// Purpose:   SCHEMA B5: `.l.parquet` in echo/l/ – "Bildpunkte, Meter-3D, Gesicht 478, 52 Mimik-Werte, Sicherheiten".
//            27.11. (user): complete, with all points; the visual it came from stays as it is. One row = one picture
//            of the take, one column = one part (PARTS), each a list of floats:
//              t           ms in the take
//              pose        33 points × (x y z visibility): x y in parts of the picture (0–1 from its upper left),
//                          z in the scale of x (smaller = nearer), visibility 0–1
//              pose_m      33 × (x y z) in metres, the middle of the hips = 0
//              left right  21 × (x y z) each, as pose; the signer's own left and right hand
//              left_m right_m  21 × (x y z) in metres, the middle of the hand = 0
//              face        478 × (x y z), as pose (468 on an engine without the irises)
//              face_blend  52 values 0–1 (brow, eye, jaw, mouth …, in the engine's order)
//            A part not seen in a picture is an empty list, never a guess. Nothing is left out, rounded or smoothed:
//            what the engine gave, as 32 bit floats. The footer says where it came from (method = the `~( )` of its
//            definition, of = the :v, the picture's size, pictures per second, PARTS) and, since 04.12. (user: „in
//            den landmarks sollte doch alles drin sein … die Bewegung liegt auch gerne mit rein“), the movement of
//            the whole take as vectors: `sign.vector motion 2` (the hands, 6-compute/motion.js, 256 numbers) and
//            `sign.vector jump 1` (jump: the whole body, 6-compute/jump.js, 136 numbers), each Base64 of float32 little
//            endian – made when the wavelet is made, so the index and Similar need not read every picture for them.
//            landmarkWriter packs every 300 pictures (10 s) and keeps the packed bytes, and of each picture the pose
//            and the hands (≈ 1 KB) for the vectors.
// In / out:  landmarkWriter(meta) → { add(frame), finish() → bytes, frames } · writeLandmarks(frames, meta) → bytes
//            readLandmarks(bytes) → { method, of, width, height, fps, parts, vectors: { 'motion 2': Float32Array, … },
//            frames: [{ t, pose, … }] }
// Depends:   parquet.js, motion.js, jump.js
// Test:      tests/compute.test.mjs
// Limits:    all parts seen = 1,969 floats = 7,876 bytes a picture unpacked; a take of 4 s at 30 pictures a second
//            ≈ 0.95 MB unpacked, ≈ 0.85 MB as a wavelet (gzip gains ≈ 10 % on floats; measured with made-up moving
//            points, not yet with a real take) – about two thirds of its visual at 2.5 Mbit/s. 1,000 hours ≈ 0.8 TB
//            (the 75 GB in INFRASTRUCTURE were hands, pose and lips as 16 bit). In memory: the packed wavelet plus one
//            group (≤ 2.4 MB). A take of 10 min ≈ 140 MB: read and written as one wavelet, as every strand is.

import { parquetWriter, readParquet } from './parquet.js';
import { motionVector, METHOD as MOTION } from './motion.js';
import { jumpVector, METHOD as JUMP } from './jump.js';

const toB64 = (v) => { const b = new Uint8Array(v.buffer, v.byteOffset, v.byteLength); let s = ''; for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode(...b.subarray(i, i + 0x8000)); return btoa(s); };
const fromB64 = (s) => { const bin = atob(s), b = new Uint8Array(bin.length); for (let i = 0; i < b.length; i++) b[i] = bin.charCodeAt(i); return new Float32Array(b.buffer); }; // float32 in the order of the platform: little endian on every device we run on

export const PARTS = [
  { name: 'pose', points: 33, per: 4, what: 'x y z visibility; x y in parts of the picture, z in the scale of x' },
  { name: 'pose_m', points: 33, per: 3, what: 'x y z in metres, the middle of the hips = 0' },
  { name: 'left', points: 21, per: 3, what: 'x y z as pose; the left hand' },
  { name: 'left_m', points: 21, per: 3, what: 'x y z in metres, the middle of the hand = 0' },
  { name: 'right', points: 21, per: 3, what: 'x y z as pose; the right hand' },
  { name: 'right_m', points: 21, per: 3, what: 'x y z in metres, the middle of the hand = 0' },
  { name: 'face', points: 478, per: 3, what: 'x y z as pose' },
  { name: 'face_blend', points: 52, per: 1, what: 'values 0–1 in the order of the engine' },
];
export const GROUP = 300; // pictures per row group: 10 s at 30 a second
export const FLOATS = PARTS.reduce((n, p) => n + p.points * p.per, 0); // 1,969 with every part seen

const COLUMNS = [{ name: 't', type: 'int32' }, ...PARTS.map((p) => ({ name: p.name, type: 'floats' }))];

/** A part as it may be written: nothing, or floats in whole points. */
function fair(part, list) {
  if (list == null || list.length === 0) return null;
  if (!(list instanceof Float32Array) || list.length % part.per) throw new Error(`landmarks: ${part.name} is not ${part.per} floats a point`);
  return list;
}

/**
 * meta: { method (as in ~( ): "holistic 1.2.3 3F9A2C1D"), of (id of the :v it came from), width, height, fps }
 * add({ t, pose, pose_m, left, left_m, right, right_m, face, face_blend }) in rising t · finish() → the .l.parquet
 */
export function landmarkWriter(meta = {}) {
  const info = { ...meta };
  let held = [], n = 0, last = -1, writer = null;
  const light = []; // of each picture the pose and the hands, for the vectors of the whole take
  const open = () => (writer ??= parquetWriter(COLUMNS));
  const said = () => {
    const m = {
      'sign.kind': ':~l', 'sign.method': info.method ?? '', 'sign.of': info.of ?? '', 'sign.width': info.width ?? '', 'sign.height': info.height ?? '',
      'sign.fps': info.fps ?? '', 'sign.parts': JSON.stringify(PARTS),
    };
    const hands = motionVector(light), jump = jumpVector(light); // the movement of the whole take, when there is one
    if (hands) m[`sign.vector ${MOTION}`] = toB64(hands);
    if (jump) m[`sign.vector ${JUMP}`] = toB64(jump);
    return m;
  };
  const flush = async () => {
    if (!held.length) return;
    const data = { t: Int32Array.from(held, (f) => f.t) };
    for (const p of PARTS) data[p.name] = held.map((f) => f[p.name]);
    const rows = held.length;
    held = [];
    await open().add({ rows, data });
  };
  return {
    get frames() { return n; },
    /** What is known only along the way: the picture's size, pictures a second. */
    say(more) { Object.assign(info, more); },
    async add(frame) {
      if (!Number.isInteger(frame.t) || frame.t <= last) throw new Error('landmarks: t in whole ms, rising');
      last = frame.t;
      const row = { t: frame.t };
      for (const p of PARTS) row[p.name] = fair(p, frame[p.name]);
      held.push(row); n += 1;
      light.push({ t: frame.t, pose: row.pose, left: row.left, right: row.right });
      if (held.length >= GROUP) await flush();
    },
    async finish() { await flush(); return open().finish(said()); },
  };
}

export async function writeLandmarks(frames, meta = {}) {
  const w = landmarkWriter(meta);
  for (const f of frames) await w.add(f);
  return w.finish();
}

/** bytes of a .l.parquet → what it says; a part not seen is null. */
export async function readLandmarks(bytes) {
  const wavelet = await readParquet(bytes), m = wavelet.meta;
  if (m['sign.kind'] !== ':~l') throw new Error('landmarks: not a landmarks strand');
  const names = wavelet.columns.filter((c) => c.type === 'floats').map((c) => c.name), frames = [];
  for (let i = 0; i < wavelet.rows; i++) {
    const f = { t: wavelet.data.t[i] };
    for (const name of names) f[name] = wavelet.data[name][i].length ? wavelet.data[name][i] : null;
    frames.push(f);
  }
  const num = (k) => (m[k] === '' || m[k] == null ? null : Number(m[k]));
  const vectors = Object.fromEntries(Object.keys(m).filter((k) => k.startsWith('sign.vector ')).map((k) => [k.slice(12), fromB64(m[k])]));
  return { method: m['sign.method'], of: m['sign.of'], width: num('sign.width'), height: num('sign.height'), fps: num('sign.fps'), parts: JSON.parse(m['sign.parts'] ?? '[]'), vectors, frames };
}
