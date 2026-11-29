// listen.js — the last seconds of the microphone, kept round and round, with their level (28.11.): what voice.js needs
//             to hear a command also while no take records.
//
// Purpose:   the take's own tap (recorder.js browserTap) keeps everything from start to stop. A command can come at any
//            time, so this tap keeps only the last few seconds (a ring) and tells the level of every block, so
//            voice.js Utterances can notice a short utterance between two quiets; then range() gives exactly that
//            stretch to read.
// Depends:   recorder.js (TAP_WORKLET), voice.js (levelOf), sound-on.js
// Test:      the ring itself in tests/take.test.mjs ("voice", ringOf); the worklet needs a browser
// Limits:    keeps `seconds` (4) at the device's rate: 4 s × 48 kHz × 4 B ≈ 0.8 MB per channel · one level per block of
//            128 samples (≈ 2.7 ms) · times in ms since the tap began (wall: startedAt + ms).

import { TAP_WORKLET } from './recorder.js';
import { levelOf } from './voice.js';
import { soundOn } from './sound-on.js';

/** A ring of blocks: push(block of channels) · range(fromMs, toMs) → channels · ms (how long it has run). Pure. */
export function ringOf(rate, seconds = 4) {
  const keep = Math.round(rate * seconds), blocks = [];
  let total = 0;
  return {
    push(block) {
      blocks.push({ at: total, block });
      total += block[0].length;
      while (blocks.length && total - (blocks[0].at + blocks[0].block[0].length) > keep) blocks.shift();
    },
    get ms() { return (total / rate) * 1000; },
    range(fromMs, toMs) {
      const from = Math.max(blocks[0]?.at ?? 0, Math.round((fromMs * rate) / 1000)), to = Math.min(total, Math.round((toMs * rate) / 1000));
      const n = blocks[0]?.block.length ?? 1, out = Array.from({ length: n }, () => new Float32Array(Math.max(0, to - from)));
      for (const { at, block } of blocks) {
        const len = block[0].length, a = Math.max(from, at), z = Math.min(to, at + len);
        if (z > a) block.forEach((c, i) => out[i]?.set(c.subarray(a - at, z - at), a - from));
      }
      return out;
    },
  };
}

/**
 * Listen to a stream's sound. onLevel(db, ms) for every block. → { range(fromMs, toMs) → channels, sampleRate,
 * startedAt (wall ms when it began), stop() }
 */
export async function listenTap(stream, { seconds = 4, onLevel = () => {}, AudioContextClass = globalThis.AudioContext } = {}) {
  const ctx = soundOn(new AudioContextClass());
  await ctx.audioWorklet.addModule(URL.createObjectURL(new Blob([TAP_WORKLET], { type: 'text/javascript' })));
  const node = new AudioWorkletNode(ctx, 'sign-tap');
  const ring = ringOf(ctx.sampleRate, seconds), startedAt = Date.now();
  node.port.onmessage = (e) => { ring.push(e.data); onLevel(levelOf(e.data[0]), ring.ms); };
  const source = ctx.createMediaStreamSource(stream);
  source.connect(node);
  return { range: (a, b) => ring.range(a, b), sampleRate: ctx.sampleRate, startedAt, stop() { try { source.disconnect(); node.disconnect(); } catch { /* gone */ } ctx.close().catch(() => {}); } };
}
