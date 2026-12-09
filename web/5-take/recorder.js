// recorder.js — one Take in the browser: picture and sound in parallel, sound raw.
//
// Purpose:   one permission for camera and microphone, then two ways (decision 07.11.):
//              picture → MediaRecorder (MP4/H.264 first) → .v.mp4, no sound in it
//              sound   → AudioWorklet: the browser's own float numbers, untouched → .a.wav
//                        and a copy for Whisper (resample.js), never stored
//            Frame times are counted (requestVideoFrameCallback) to know the real fps.
// Depends:   settings.js, resample.js; browser: MediaRecorder, AudioContext, AudioWorklet.
//            Browser objects are passed in, so the logic runs in tests with fakes.
// Test:      tests/take.test.mjs (fakes) · on real phones: Session 2 test day.
// Limits:    sound is kept in memory until the end: 10 min mono 48 kHz ≈ 115 MB · picture chunks
//            arrive every second (timeslice 1000 ms), so a crash loses at most ~1 s.
// Away and back (09.12.): relayOf – a new camera goes on in the same take: Chrome and Android WebView pass the
//            pictures through (MediaStreamTrackProcessor → Generator), an iPhone draws them onto a canvas (captureStream).
// Live words (26.11.): the tap tells its length and gives any range of what it has (9-ui/heard.js reads pieces
//            of it for Whisper while the take runs).

import { constraints, pickVideoType, recorderOptions, measuredFps, deliveredLabel } from './settings.js';
import { soundOn } from './sound-on.js';

/** Code of the AudioWorklet: passes every block of samples to the page, unchanged. */
export const TAP_WORKLET = `registerProcessor('sign-tap', class extends AudioWorkletProcessor {
  process(inputs) { const i = inputs[0]; if (i && i.length) this.port.postMessage(i.map((c) => c.slice(0))); return true; }
});`;

/** Ask for camera and microphone with the Take settings. */
export function openDevices(mediaDevices, options = {}) {
  return mediaDevices.getUserMedia(constraints(options));
}

/**
 * A relay between the camera and the recorder (09.12., user: „als wenn die beiden Teile vereinigt werden und in ui
 * zusammen“): the recorder records a track of its own; the camera's pictures are passed into it one by one. When the
 * app was away the phone stops the camera – a new camera is passed into the same track (swap), the take goes on in
 * the same wavelet. MediaStreamTrackProcessor and MediaStreamTrackGenerator (Chrome, Android WebView); an iPhone draws
 * onto a canvas (canvasRelay); with neither null – then the recorder takes the camera directly. env: the browser classes.
 * → { track, swap(newTrack), stop() } or null
 */
export function relayOf(track, env = globalThis) {
  const { MediaStreamTrackProcessor: P, MediaStreamTrackGenerator: G } = env;
  if (!track) return null;
  if (!P || !G) return canvasRelay(track, env);
  const out = new G({ kind: 'video' }), writer = out.writable.getWriter();
  let run = 0;
  const pass = async (src) => {
    const mine = ++run, reader = new P({ track: src }).readable.getReader();
    try {
      for (;;) {
        const { value, done } = await reader.read();
        if (done || mine !== run) { value?.close?.(); break; }
        await writer.write(value); // the generator takes the picture over (and closes it)
      }
    } catch { /* the camera went away: the next swap brings a new one */ } finally { try { reader.releaseLock(); } catch { /* released */ } }
  };
  pass(track);
  return {
    track: out,
    swap(next) { if (next) pass(next); },
    stop() { run += 1; try { writer.close(); } catch { /* closed */ } try { out.stop(); } catch { /* stopped */ } },
  };
}

/**
 * The relay on an iPhone (09.12., user: „Bau auch auf iPhone“): Safari has no MediaStreamTrackProcessor; there the
 * camera plays in a hidden video and each of its pictures is drawn onto a canvas whose stream the recorder records
 * (canvas.captureStream, at the camera's frame rate). A new camera = the hidden video gets the new stream. Costs one
 * drawing per picture on the GPU (1080 × 1080 at 30 fps ≈ 1–2 ms each). env.document needed; else null.
 */
function canvasRelay(track, env) {
  const doc = env.document, Stream = env.MediaStream;
  if (!doc?.createElement || !Stream) return null;
  const canvas = doc.createElement('canvas');
  if (typeof canvas.captureStream !== 'function') return null;
  const s = track.getSettings?.() ?? {}, fps = Math.round(s.frameRate || 30);
  canvas.width = s.width || 1080; canvas.height = s.height || 1080;
  const g = canvas.getContext('2d'), video = doc.createElement('video');
  Object.assign(video, { muted: true, playsInline: true, autoplay: true });
  video.setAttribute('playsinline', '');
  let on = true;
  const feed = (t) => { video.srcObject = new Stream([t]); video.play?.().catch?.(() => {}); };
  const draw = () => {
    if (!on) return;
    if (video.readyState >= 2) {
      if (video.videoWidth && (canvas.width !== video.videoWidth || canvas.height !== video.videoHeight)) { canvas.width = video.videoWidth; canvas.height = video.videoHeight; }
      g.drawImage(video, 0, 0, canvas.width, canvas.height);
    }
    if (video.requestVideoFrameCallback) video.requestVideoFrameCallback(draw); else env.requestAnimationFrame?.(draw);
  };
  feed(track); draw();
  const out = canvas.captureStream(fps).getVideoTracks()[0];
  return {
    track: out,
    swap(next) { if (next) { feed(next); if (video.requestVideoFrameCallback) video.requestVideoFrameCallback(draw); } },
    stop() { on = false; try { out.stop(); } catch { /* stopped */ } video.srcObject = null; },
  };
}

/**
 * Start a Take. env: { MediaRecorder, tapAudio, now } – tapAudio(stream) → { stop() → { channels, sampleRate } }.
 * Returns { frame(ts), pause(), resume(), paused, stop() → { video, ext, audio, lengthMs, fps, delivered } };
 * a pause (14.11.) holds picture and sound together; lengthMs counts only the recorded time.
 */
export function startTake(stream, env) {
  const { MediaRecorder, tapAudio, now = () => Date.now() } = env;
  let videoTrack = stream.getVideoTracks()[0];
  const { type, ext } = pickVideoType((t) => MediaRecorder.isTypeSupported(t));
  const relay = env.relay === false ? null : relayOf(videoTrack, env.relayEnv ?? globalThis);
  const picture = new MediaRecorder(new globalThis.MediaStream([relay?.track ?? videoTrack]), recorderOptions(type));
  const chunks = [];
  picture.ondataavailable = (e) => { if (e.data?.size) chunks.push(e.data); };
  const sound = stream.getAudioTracks().length ? tapAudio(stream) : null;
  const frames = [];
  const started = now();
  let pausedAt = null, pausedMs = 0;
  picture.start(1000);
  return {
    get paused() { return pausedAt != null; },
    /** Can a new camera go on in this take (relayOf)? */
    get relayed() { return Boolean(relay); },
    /** A new camera after being away: its pictures and its sound go on in this take. → true when it could */
    swap(next) {
      if (!relay || !next) return false;
      videoTrack = next.getVideoTracks()[0] ?? videoTrack;
      relay.swap(videoTrack);
      sound?.swap?.(next);
      return true;
    },
    pause() { if (pausedAt != null) return; pausedAt = now(); picture.pause?.(); sound?.pause?.(); },
    resume() { if (pausedAt == null) return; pausedMs += now() - pausedAt; pausedAt = null; picture.resume?.(); sound?.resume?.(); },
    frame(ts) { if (pausedAt == null) frames.push(ts); },
    stop() {
      return new Promise((resolve) => {
        picture.onstop = async () => {
          const video = new Uint8Array(await new Blob(chunks, { type }).arrayBuffer());
          const fps = measuredFps(frames);
          if (pausedAt != null) { pausedMs += now() - pausedAt; pausedAt = null; }
          resolve({ video, ext, audio: sound ? sound.stop() : null, lengthMs: now() - started - pausedMs, fps, delivered: deliveredLabel(videoTrack.getSettings(), fps, ext) });
          relay?.stop();
        };
        picture.stop();
      });
    },
  };
}

/** Real sound tap in the browser (AudioWorklet). Not used in tests. */
export async function browserTap(stream, AudioContextClass = globalThis.AudioContext) {
  const ctx = soundOn(new AudioContextClass()); // iPhone: suspended until a touch, stopped by a call – sound-on.js (28.11.)
  await ctx.audioWorklet.addModule(URL.createObjectURL(new Blob([TAP_WORKLET], { type: 'text/javascript' })));
  const node = new AudioWorkletNode(ctx, 'sign-tap');
  const blocks = [];
  let held = false; // paused: the blocks are let go
  node.port.onmessage = (e) => { if (!held) blocks.push(e.data); };
  let source = ctx.createMediaStreamSource(stream);
  source.connect(node);
  /** The samples from `from` to `to` (counted in recorded samples, pauses left out), as channels. */
  const range = (from = 0, to = Infinity) => {
    const count = blocks[0]?.length ?? 1, total = blocks.reduce((n, b) => n + b[0].length, 0), end = Math.min(total, to), start = Math.max(0, Math.min(from, end));
    const channels = Array.from({ length: count }, () => new Float32Array(end - start));
    let at = 0;
    for (const b of blocks) {
      const len = b[0].length;
      if (at + len > start && at < end) { const a = Math.max(start, at), z = Math.min(end, at + len); b.forEach((c, i) => channels[i].set(c.subarray(a - at, z - at), a - start)); }
      at += len;
      if (at >= end) break;
    }
    return { channels, sampleRate: ctx.sampleRate };
  };
  return {
    pause() { held = true; },
    resume() { held = false; ctx.resume?.().catch?.(() => {}); },
    /** A new microphone after being away (09.12.): its samples go on in the same row. */
    swap(next) {
      try { source.disconnect(); } catch { /* gone */ }
      source = ctx.createMediaStreamSource(next);
      source.connect(node);
      ctx.resume?.().catch?.(() => {});
    },
    /** How many samples are recorded so far (live words, 26.11.: Whisper reads the take while it runs). */
    get length() { return blocks.reduce((n, b) => n + b[0].length, 0); },
    get sampleRate() { return ctx.sampleRate; },
    range,
    stop() { ctx.close(); return range(); },
  };
}
