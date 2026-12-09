// mask.js — the mask :~m of a visual: where the person is, picture by picture, as a small video (.m.mp4).
//
// Purpose:   27.11. (user): "Die Maske ebenso berechnen zu dem take". The engine that reads the landmarks also says
//            for every point of the picture how sure it is that the person is there (0 … 1). Here that becomes a
//            video without sound: white = the person, black = not, grey = unsure – one picture for every picture
//            of the visual, each at the same time as its row in the landmarks strand (SCHEMA B5: "nur genau").
//            H.264 by the browser's own encoder, picture after picture (not a recording in real time), put into a
//            wavelet by mp4.js. A picture in which nobody was found is black, so the count stays the same.
// In / out:  maskWriter({ width, height, fps }) → { frames, add(mask | null, t (ms)), finish() → Uint8Array (.m.mp4) }
//            mask: { width, height, data: Uint8Array (0 … 255, row by row) } as holistic.js maskOf gives it
// Depends:   mp4.js · VideoEncoder and VideoFrame of the browser (given in by a test)
// Test:      tests/compute.test.mjs (an encoder of the test's own); with the real encoder in Chrome: 30 pictures in,
//            30 out, read by ffprobe and ffmpeg
// Limits:    the size the engine gives, made even (H.264 wants that: one row or column less at most) · ≈ 0.03 bit a
//            point and picture, between 150 kbit/s and 2 Mbit/s: 1080 × 1080 at 30 a second ≈ 1 Mbit/s, a take of
//            4 s ≈ 0.5 MB at most (a calm mask far less) · a picture that stands alone every 60 · the edge of the
//            mask is as fine as the engine's own (MediaPipe works on 256 × 256 and scales up) · needs an H.264
//            encoder: Chrome and Android have one; where there is none, finish() says so and no mask is kept.

import { mp4Writer } from './mp4.js';

/** The H.264 name for a picture of this size: plain profile, the smallest level that holds it. */
export function avcFor(width, height) {
  const blocks = Math.ceil(width / 16) * Math.ceil(height / 16);
  return `avc1.4200${blocks <= 3600 ? '1f' : blocks <= 8192 ? '28' : blocks <= 22080 ? '32' : '33'}`;
}

export function maskWriter({ width, height, fps = 30, Encoder = globalThis.VideoEncoder, Frame = globalThis.VideoFrame }) {
  if (!Encoder || !Frame) throw new Error('mask: this browser has no video encoder');
  const w = width & ~1, h = height & ~1, samples = [];
  if (w < 2 || h < 2) throw new Error(`mask: too small (${width} × ${height})`);
  let config = null, failed = null, n = 0;
  const encoder = new Encoder({
    output(chunk, meta) {
      const d = meta?.decoderConfig?.description;
      if (d) config = d instanceof Uint8Array ? d.slice() : new Uint8Array(d.buffer ?? d, d.byteOffset ?? 0, d.byteLength).slice();
      const bytes = new Uint8Array(chunk.byteLength); chunk.copyTo(bytes);
      samples.push({ bytes, t: Math.round(chunk.timestamp / 1000), key: chunk.type === 'key' });
    },
    error(err) { failed = err; },
  });
  encoder.configure({ codec: avcFor(w, h), width: w, height: h, framerate: fps, bitrate: Math.round(Math.min(2e6, Math.max(150e3, w * h * fps * 0.03))), avc: { format: 'avc' }, latencyMode: 'quality' });
  return {
    get frames() { return n; },
    async add(mask, t) {
      if (failed) throw failed;
      const picture = new Uint8Array((w * h * 3) / 2); // light first (the mask itself), then colour: none (128)
      picture.fill(128, w * h);
      if (mask) {
        if (mask.width !== width || mask.height !== height) throw new Error(`mask: a picture of ${mask.width} × ${mask.height} among ${width} × ${height}`);
        for (let y = 0; y < h; y++) picture.set(mask.data.subarray(y * width, y * width + w), y * w);
      }
      const frame = new Frame(picture, { format: 'I420', codedWidth: w, codedHeight: h, timestamp: t * 1000 });
      encoder.encode(frame, { keyFrame: n % 60 === 0 }); frame.close(); n += 1;
      while (encoder.encodeQueueSize > 4 && !failed) await new Promise((r) => setTimeout(r, 2)); // the encoder keeps up, memory stays flat
    },
    async finish() {
      await encoder.flush();
      try { encoder.close(); } catch { /* closed by its own error */ }
      if (failed) throw failed;
      const wavelet = mp4Writer({ width: w, height: h, config });
      for (const s of samples.sort((a, b) => a.t - b.t)) wavelet.add(s);
      return wavelet.finish({ last: Math.round(1000 / fps) });
    },
  };
}
