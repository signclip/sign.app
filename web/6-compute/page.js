// page.js — the engine's side of a server that computes: a page with no face, opened by gateway [Code SharingPoints]/compute.mjs.
//
// Purpose:   a server has no camera and no screen, but a browser without a window runs the very code a device runs
//            (27.11., user: "Baue so"): one way of computing, one form of the result. The server's program keeps the
//            stores, the keys and the chains; this page gets one visual at a time and gives back the bytes of its
//            strand. window.signCompute:
//              load()                       → the engine's label (library and model beside the page, lib/mediapipe/)
//              landmarks({ from, to, of, mask })  fetch the visual at `from`, compute, POST the .l.parquet to `to`
//                                           and before it the mask .m.mp4 to `to`?mask (mask: false = none)
//                                           → { frames, bytes, seen (pictures with pose, hands, face), detectMs, mask }
//              maskTry()                    → does this browser's encoder pack a mask (30 pictures, the wavelet back)
//              sample()                     → a second of moving picture made here (Base64 webm), to try the way through
//              vectors({ hash, from, text }) → { label, text, visual } the vectors of one take (embed.js), as plain numbers
//              vectorsTry({ hash })         does the LiteRT-LM library start here; with its model: three texts and a
//                                           picture, how long each takes, and whether the nearer text comes out nearer
//            page.html?gpu: the server has a graphics card (without it the engine computes on the processor: a
//            browser without a window would otherwise draw the "graphics card" in software, slower than that).
//            page.html?try: made-up points instead of the engine – the pictures of a visual are still really read
//            (frames.js), so everything but the model is tried on that server.
// Depends:   holistic.js, frames.js, compute.js (strandOf), mask.js, embed.js
// Test:      tests/compute.test.mjs (the server's side, with a page of the test's own); this page itself in Chrome
// Limits:    one visual at a time · the visual and its strand lie in the page's memory while it is computed.

import { loadHolistic } from './holistic.js';
import { framesOf, stillsOf } from './frames.js';
import { loadEmbed, embedTake, LIBRARY, WASM } from './embed.js';
import { strandOf } from './compute.js';
import { PARTS } from './landmarks.js';
import { maskWriter } from './mask.js';

const asked = new URLSearchParams(location.search), trying = asked.has('try');
/** Made-up points: every part, each picture a little different. Says so in its label – such a strand is never kept. */
const madeUp = { label: 'try 0 00000000', async begin() {}, async detect(image, t) { image.close?.(); return Object.fromEntries([['t', t], ...PARTS.map((p) => [p.name, Float32Array.from({ length: p.points * p.per }, (_, i) => (i + t) / 1000)])]); } };
let engine = null, embedder = null;
const plain = (v) => (v ? Array.from(v) : null), dot = (a, b) => a.reduce((s, x, i) => s + x * b[i], 0);

window.signCompute = {
  async load() { engine ??= trying ? madeUp : await loadHolistic({ delegate: asked.has('gpu') ? null : 'CPU' }); return engine.label; },
  async landmarks({ from, to, of, mask = true }) {
    const got = await fetch(from);
    if (!got.ok) throw new Error(`compute page: the visual did not come (${got.status})`);
    let detectMs = 0; // the engine's own time, apart from reading the visual
    const timed = { label: engine.label, begin: () => engine.begin(), async detect(image, t) { const s = performance.now(); try { return await engine.detect(image, t); } finally { detectMs += performance.now() - s; } } };
    const made = await strandOf({ blob: await got.blob(), of, engine: timed, frames: framesOf, mask });
    if (made.mask && !(await fetch(`${to}?mask`, { method: 'POST', body: made.mask })).ok) throw new Error('compute page: the mask was not taken');
    const put = await fetch(to, { method: 'POST', body: made.bytes });
    if (!put.ok) throw new Error(`compute page: the strand was not taken (${put.status})`);
    return { frames: made.frames, bytes: made.bytes.length, seen: made.seen, detectMs: Math.round(detectMs), mask: made.mask?.length ?? 0, maskError: made.maskError ?? null };
  },
  /** Does this browser pack a mask: 30 pictures of a disc that moves, through the real encoder → the wavelet as Base64. */
  async maskTry() {
    const w = maskWriter({ width: 256, height: 256 }), data = new Uint8Array(256 * 256), began = performance.now();
    for (let i = 0; i < 30; i++) {
      for (let y = 0; y < 256; y++) for (let x = 0; x < 256; x++) data[y * 256 + x] = (x - 60 - 4 * i) ** 2 + (y - 128) ** 2 < 1600 ? 255 : 0;
      await w.add({ width: 256, height: 256, data }, Math.round((i * 1000) / 30));
    }
    const bytes = await w.finish();
    let text = ''; for (let i = 0; i < bytes.length; i += 0x8000) text += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
    return { file: btoa(text), ms: Math.round(performance.now() - began) };
  },
  async vectors({ hash = null, gpu = false, from = null, text = '' }) {
    embedder ??= await loadEmbed({ hash, gpu });
    let stills = [];
    if (from) { const got = await fetch(from); if (!got.ok) throw new Error(`compute page: the visual did not come (${got.status})`); stills = await stillsOf(await got.blob()); }
    const made = await embedTake({ engine: embedder, text, stills });
    return { label: embedder.label, text: plain(made.text), visual: made.visual?.map(plain) ?? null };
  },
  async vectorsTry({ hash = null } = {}) {
    const out = {};
    let began = performance.now();
    const core = await import(LIBRARY);
    await core.loadLiteRtLm(WASM);
    out.libraryMs = Math.round(performance.now() - began);
    if (!hash) return out; // no model beside the app: the library alone was tried
    began = performance.now();
    const e = await loadEmbed({ hash, core }); out.label = e.label; out.modelMs = Math.round(performance.now() - began);
    began = performance.now();
    const coffee = await e.text('Kaffee trinken'), bike = await e.text('Fahrrad fahren'), asked = await e.text('coffee', { query: true });
    out.textMs = Math.round((performance.now() - began) / 3); out.near = dot(asked, coffee); out.far = dot(asked, bike);
    const canvas = new OffscreenCanvas(384, 384), c = canvas.getContext('2d'); c.fillStyle = '#e66'; c.fillRect(0, 0, 384, 384); c.fillStyle = '#fff'; c.fillRect(96, 96, 192, 192);
    began = performance.now();
    out.numbers = (await e.picture(await canvas.convertToBlob({ type: 'image/jpeg' }))).length; out.pictureMs = Math.round(performance.now() - began);
    await e.close();
    return out;
  },
  async sample() {
    const canvas = Object.assign(document.createElement('canvas'), { width: 160, height: 160 }), c = canvas.getContext('2d');
    const rec = new MediaRecorder(canvas.captureStream(30), { mimeType: 'video/webm' }), parts = [];
    rec.ondataavailable = (e) => parts.push(e.data);
    const done = new Promise((ok) => { rec.onstop = ok; });
    rec.start();
    for (let i = 0; i < 30; i++) { c.fillStyle = `hsl(${i * 12} 70% 60%)`; c.fillRect(0, 0, 160, 160); c.fillStyle = '#000'; c.fillRect(i * 4, 60, 40, 40); await new Promise((r) => setTimeout(r, 33)); }
    rec.stop(); await done;
    const bytes = new Uint8Array(await new Blob(parts).arrayBuffer());
    let text = ''; for (let i = 0; i < bytes.length; i += 0x8000) text += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
    return btoa(text);
  },
};
