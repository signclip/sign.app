// film.js — a take whose strands are free, or a whole line, written out as one film: one file, MP4 where the device makes it.
//
// Purpose:   the user (16.12.): „Das ausschreiben in datei und Modul damit als mp4“. What the player shows by its clock
//            (player.js showFree) is drawn frame by frame onto a canvas – the picture behind, the one in front as far as it
//            shows, turned, small, moved, as each part says – and every sound part sounds into one track at its loudness.
//            The browser's own recorder (MediaRecorder) writes canvas and sound into one file while the film runs: it takes
//            as long as the film is. MP4 (H.264 + AAC) where the browser writes it (Chrome from 2024, the Android WebView,
//            Safari on iPhone); else WebM.
// In / out:  framesOf(take, ms, W, H) → [{ id, at, rate, alpha, dark, turn, rect: { x, y, w, h } }] behind first (pure, tested)
//            mimeFor(isTypeSupported) → { mime, ext } · writeFilm(take, { sourceOf, soundOf, size, fps, onTime, signal })
//            → Promise<{ blob, mime, ext, ms }> · sourceOf(id) → Promise<{ url, picture }> · soundOf(id) → Promise<url | null>
// Depends:   strands.js (nowOf, lengthOf, strandsOf); x-strands.js (overAt: the text over the picture, 17.12.); browser: canvas, <video>, <audio>, AudioContext, MediaRecorder
// Test:      tests/film.test.mjs (framesOf, mimeFor); writing itself needs a browser (checked in Chrome).
// Limits:    in real time: a film of 60 s takes 60 s · 720 px on its long side, 30 frames a second, ≈ 4 Mbit/s (a minute
//            ≈ 30 MB) · a part from far away is read before the film begins (all wavelets once) · a sound slower or faster
//            keeps its pitch (the browser's) · the window's round form is not cut out: the film is the whole picture ·
//            17.12.: handed out and kept as a take of mine at the end of the line (take-flow.js filmIntoLine), one wavelet with its sound inside.

import { nowOf, lengthOf, strandsOf } from './strands.js';
import { overAt } from './x-strands.js';

/** Which file the browser writes: MP4 first. */
export function mimeFor(isTypeSupported = (m) => globalThis.MediaRecorder?.isTypeSupported?.(m) ?? false) {
  for (const mime of ['video/mp4;codecs=avc1.42E01E,mp4a.40.2', 'video/mp4;codecs=avc1,mp4a.40.2', 'video/mp4', 'video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm'])
    if (isTypeSupported(mime)) return { mime, ext: mime.startsWith('video/mp4') ? 'mp4' : 'webm' };
  return null;
}

/**
 * The text of the moment over the picture (17.12.), as the window shows it (look.css #over): white with a shadow,
 * centred, its last line 16 % above the bottom, a line wrapped where it would pass 88 % of the width.
 */
function say(ctx, lines, W, H) {
  if (!lines.length) return;
  const px = Math.round(Math.max(15, Math.min(W, H) * 0.055)), most = W * 0.88, rows = [];
  ctx.font = `600 ${px}px system-ui, sans-serif`;
  for (const line of lines) {
    let row = '';
    for (const word of line.split(/\s+/)) {
      const next = row ? `${row} ${word}` : word;
      if (row && ctx.measureText(next).width > most) { rows.push(row); row = word; } else row = next;
    }
    if (row) rows.push(row);
  }
  ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic'; ctx.fillStyle = '#fff';
  ctx.shadowColor = 'rgba(0,0,0,.75)'; ctx.shadowBlur = px * 0.4; ctx.shadowOffsetY = 1;
  const step = px * 1.25, last = H * 0.84;
  rows.forEach((r, i) => ctx.fillText(r, W / 2, last - (rows.length - 1 - i) * step));
  ctx.shadowColor = 'transparent'; ctx.shadowBlur = 0; ctx.shadowOffsetY = 0;
}

/** Does the picture in front let the one behind show (as player.js letsThrough). */
const through = (h) => !h || h.level < 1 || Boolean(h.fit && (h.fit.s < 1 || h.fit.x || h.fit.y));

/**
 * What is drawn at the moment ms onto W × H: the picture behind (where the one in front lets it show), then the one in front.
 * rect = where its picture lies, covering the frame at size 1, before its turn (drawn turned round the rect's middle).
 */
export function framesOf(take, ms, W, H) {
  const { vs } = nowOf(take, ms), out = [];
  const one = (h, behind) => {
    const f = h.fit ?? { s: 1, x: 0, y: 0 }, s = behind ? 1 : f.s;
    const w = W * s, hh = H * s, cx = W / 2 + (behind ? 0 : f.x * W), cy = H / 2 + (behind ? 0 : f.y * H);
    // behind: whole, its own soft edge into the dark · in front: as far as it shows over what lies behind
    return { id: h.id, at: h.at, rate: h.rate ?? 1, alpha: behind ? 1 : h.level, dark: behind ? 1 - h.level : 0, turn: h.turn ?? 0, rect: { x: cx - w / 2, y: cy - hh / 2, w, h: hh } };
  };
  if (vs[1] && through(vs[0])) out.push(one(vs[1], true));
  if (vs[0]) out.push(one(vs[0], false));
  return out;
}

/** A picture drawn so that it covers its rect, turned by quarters round the rect's middle. */
function draw(ctx, el, r, turn) {
  const iw = el.videoWidth || el.naturalWidth || 1, ih = el.videoHeight || el.naturalHeight || 1;
  const side = turn % 2 ? [r.h, r.w] : [r.w, r.h], k = Math.max(side[0] / iw, side[1] / ih), w = iw * k, h = ih * k;
  ctx.save();
  ctx.beginPath(); ctx.rect(r.x, r.y, r.w, r.h); ctx.clip();
  ctx.translate(r.x + r.w / 2, r.y + r.h / 2); ctx.rotate((turn * Math.PI) / 2);
  ctx.drawImage(el, -w / 2, -h / 2, w, h);
  ctx.restore();
}

const once = (el, ev, ms = 8000) => new Promise((ok) => { const t = setTimeout(ok, ms); el.addEventListener(ev, () => { clearTimeout(t); ok(); }, { once: true }); });

/**
 * The film written. size: its long side in px (720) · fps (30) · onTime(ms): where it is · signal: an AbortSignal (stopped =
 * rejected with AbortError). The size and form come from the first picture: upright stays upright.
 */
export async function writeFilm(take, { sourceOf, soundOf = async () => null, size = 720, fps = 30, onTime = null, signal = null, bits = 4e6 } = {}) {
  const kind = mimeFor();
  if (!kind) throw new Error('this browser writes no film');
  const L = lengthOf(take), strands = strandsOf(take);
  // every picture once, before it begins
  const pics = new Map();
  for (const id of new Set(strands.filter((s) => s.kind === 'v').flatMap((s) => s.parts.map((p) => p.id)))) {
    const f = await sourceOf(id).catch(() => null);
    if (!f?.url) continue;
    if (f.picture) { const img = new Image(); img.src = f.url; await img.decode().catch(() => {}); pics.set(id, img); continue; }
    const v = document.createElement('video');
    v.muted = true; v.playsInline = true; v.preload = 'auto'; v.src = f.url;
    await once(v, 'loadeddata');
    pics.set(id, v);
  }
  const first = [...pics.values()][0], fw = first?.videoWidth || first?.naturalWidth || 720, fh = first?.videoHeight || first?.naturalHeight || 1280;
  const k = size / Math.max(fw, fh), W = Math.round((fw * k) / 2) * 2, H = Math.round((fh * k) / 2) * 2;
  const canvas = document.createElement('canvas');
  canvas.width = W; canvas.height = H;
  const ctx = canvas.getContext('2d');
  // the sound: each sound strand an <audio> into one track, at its loudness; nothing goes to the speakers
  const ac = new AudioContext(), dest = ac.createMediaStreamDestination(), ears = new Map(), urls = new Map();
  for (const id of new Set(strands.filter((s) => s.kind === 'a').flatMap((s) => s.parts.map((p) => p.id)))) urls.set(id, await soundOf(id).catch(() => null));
  strands.forEach((s, i) => {
    if (s.kind !== 'a') return;
    const a = new Audio(); a.crossOrigin = 'anonymous'; a.preload = 'auto';
    const g = ac.createGain(); ac.createMediaElementSource(a).connect(g); g.connect(dest);
    ears.set(i, { a, g });
  });
  await ac.resume().catch(() => {});
  const stream = new MediaStream([...canvas.captureStream(fps).getVideoTracks(), ...dest.stream.getAudioTracks()]);
  const rec = new MediaRecorder(stream, { mimeType: kind.mime, videoBitsPerSecond: bits, audioBitsPerSecond: 128000 }), chunks = [];
  rec.ondataavailable = (e) => { if (e.data?.size) chunks.push(e.data); };
  const done = new Promise((ok) => { rec.onstop = ok; });
  const stopAll = () => { for (const v of pics.values()) v.pause?.(); for (const { a } of ears.values()) a.pause(); };

  const frame = (t) => {
    ctx.fillStyle = '#000'; ctx.fillRect(0, 0, W, H);
    const used = new Set();
    for (const d of framesOf(take, t, W, H)) {
      const el = pics.get(d.id);
      if (!el) continue;
      used.add(d.id);
      if (el.tagName === 'VIDEO') {
        if (el.playbackRate !== d.rate) el.playbackRate = d.rate;
        if (Math.abs(el.currentTime * 1000 - d.at) > 150 * Math.max(1, d.rate)) el.currentTime = d.at / 1000;
        if (el.paused) el.play().catch(() => {});
      }
      ctx.globalAlpha = d.alpha; draw(ctx, el, d.rect, d.turn); ctx.globalAlpha = 1;
      if (d.dark > 0) { ctx.fillStyle = `rgba(0,0,0,${d.dark.toFixed(3)})`; ctx.fillRect(d.rect.x, d.rect.y, d.rect.w, d.rect.h); }
    }
    say(ctx, overAt(take, t), W, H);
    for (const [id, el] of pics) if (!used.has(id) && el.tagName === 'VIDEO' && !el.paused) el.pause();
    const here = new Set();
    for (const h of nowOf(take, t).a) {
      const ear = ears.get(h.i), url = urls.get(h.id);
      if (!ear || !url) continue;
      here.add(h.i);
      ear.g.gain.value = Math.max(0, (h.level ?? 1) * (h.gain ?? 1));
      if (ear.a.dataset.id !== h.id) { ear.a.dataset.id = h.id; ear.a.src = url; }
      if (ear.a.playbackRate !== h.rate) ear.a.playbackRate = h.rate;
      if (ear.a.paused) { ear.a.currentTime = h.at / 1000; ear.a.play().catch(() => {}); }
      else if (Math.abs(ear.a.currentTime * 1000 - h.at) > 150 * Math.max(1, h.rate)) ear.a.currentTime = h.at / 1000;
    }
    for (const [i, { a }] of ears) if (!here.has(i) && !a.paused) a.pause();
  };

  frame(0);
  rec.start(1000);
  const began = performance.now();
  await new Promise((ok, no) => {
    const step = () => {
      if (signal?.aborted) { stopAll(); rec.stop(); return no(Object.assign(new Error('stopped'), { name: 'AbortError' })); }
      const t = Math.min(L, performance.now() - began);
      frame(t); onTime?.(t);
      if (t >= L) return ok();
      requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  });
  stopAll();
  rec.stop();
  await done;
  ac.close().catch(() => {});
  return { blob: new Blob(chunks, { type: kind.mime.split(';')[0] }), mime: kind.mime, ext: kind.ext, ms: L, w: W, h: H };
}
