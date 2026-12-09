// mp4.js — write a small classic MP4: one strand of H.264 pictures, each with its own time (for the mask :~m).
//
// Purpose:   the browser's encoder (WebCodecs) gives one packed picture after the other; a player wants them in a
//            file. Classic MP4, written when all pictures are there: ftyp · moov (one table of every picture: time,
//            size, key or not, where) · mdat (the pictures). The table comes first, so a player can start on the
//            first bytes. Nothing is encoded here; what goes in comes out, picture for picture, time for time.
// In / out:  mp4Writer({ width, height, config }) → { frames, add({ bytes, t (ms), key }), finish({ last }) → Uint8Array }
//            config: the encoder's description of its stream (the avcC record, VideoEncoder's decoderConfig.description)
// Depends:   nothing
// Test:      tests/compute.test.mjs (read back with 1-model/mp4-duration.js boxes); a wavelet made in Chrome was
//            checked with ffprobe: codec, size, number and times of the pictures
// Limits:    one video strand, no sound · times in ms, a wavelet ≤ 4 GB and ≤ 49 days · every picture in memory until
//            finish (a mask of 4 s ≈ 0.1–0.4 MB, of 10 min ≈ 15–60 MB).

const enc = new TextEncoder();
const u32 = (...v) => { const b = new Uint8Array(4 * v.length), d = new DataView(b.buffer); v.forEach((x, i) => d.setUint32(4 * i, x >>> 0)); return b; };
const u16 = (...v) => { const b = new Uint8Array(2 * v.length), d = new DataView(b.buffer); v.forEach((x, i) => d.setUint16(2 * i, x & 0xFFFF)); return b; };
const zeros = (n) => new Uint8Array(n);
const join = (parts) => { const out = new Uint8Array(parts.reduce((s, p) => s + p.length, 0)); let o = 0; for (const p of parts) { out.set(p, o); o += p.length; } return out; };
const box = (type, ...parts) => { const body = join(parts); return join([u32(body.length + 8), enc.encode(type), body]); };
const full = (type, version, flags, ...parts) => box(type, u32((version << 24) | flags), ...parts);
const MATRIX = u32(0x00010000, 0, 0, 0, 0x00010000, 0, 0, 0, 0x40000000);

export function mp4Writer({ width, height, config, timescale = 1000 }) {
  const samples = [];
  return {
    get frames() { return samples.length; },
    /** bytes: one packed picture as the encoder gave it (length-prefixed) · t: its time in ms · key: a picture that stands alone */
    add({ bytes, t, key = false }) { samples.push({ bytes, t, key }); },
    /** last: how long the last picture shows, ms (default: as long as the one before, or 33). */
    finish({ last = null } = {}) {
      if (!samples.length) throw new Error('mp4: no picture');
      if (!config?.length) throw new Error('mp4: the encoder gave no description of its stream');
      const n = samples.length, spans = samples.map((s, i) => (i + 1 < n ? Math.max(1, samples[i + 1].t - s.t) : 0));
      spans[n - 1] = last ?? (n > 1 ? spans[n - 2] : 33);
      const length = spans.reduce((s, d) => s + d, 0), runs = [];
      for (const d of spans) { const r = runs.at(-1); if (r && r[1] === d) r[0] += 1; else runs.push([1, d]); }
      const keys = samples.flatMap((s, i) => (s.key ? [i + 1] : []));
      const entry = box('avc1', zeros(6), u16(1), zeros(16), u16(width, height), u32(0x00480000, 0x00480000, 0), u16(1), zeros(32), u16(0x0018, 0xFFFF), box('avcC', config));
      const moov = (offset) => box('moov',
        full('mvhd', 0, 0, u32(0, 0, timescale, length, 0x00010000), u16(0x0100), zeros(10), MATRIX, zeros(24), u32(2)),
        box('trak',
          full('tkhd', 0, 3, u32(0, 0, 1, 0, length), zeros(8), u16(0, 0, 0, 0), MATRIX, u32(width << 16, height << 16)),
          box('mdia',
            full('mdhd', 0, 0, u32(0, 0, timescale, length), u16(0x55C4, 0)),
            full('hdlr', 0, 0, u32(0), enc.encode('vide'), zeros(12), enc.encode('VideoHandler\0')),
            box('minf',
              full('vmhd', 0, 1, u16(0, 0, 0, 0)),
              box('dinf', full('dref', 0, 0, u32(1), full('url ', 0, 1))),
              box('stbl',
                full('stsd', 0, 0, u32(1), entry),
                full('stts', 0, 0, u32(runs.length), ...runs.map(([c, d]) => u32(c, d))),
                full('stss', 0, 0, u32(keys.length), u32(...keys)),
                full('stsc', 0, 0, u32(1), u32(1, n, 1)),
                full('stsz', 0, 0, u32(0, n), u32(...samples.map((s) => s.bytes.length))),
                full('stco', 0, 0, u32(1), u32(offset)))))));
      const ftyp = box('ftyp', enc.encode('isom'), u32(0x200), enc.encode('isomiso2avc1mp41'));
      const table = moov(ftyp.length + moov(0).length + 8); // where the first picture lies: after ftyp, the table and the head of mdat
      return join([ftyp, table, box('mdat', ...samples.map((s) => s.bytes))]);
    },
  };
}
