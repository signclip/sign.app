// near-media.js — picture and sound through the ambered pipe, where WebRTC cannot go (30.11., user: „Setze alle
//                 vollständig um“ – „Bild und Ton über WLAN Aware“; 01.12.: „auch Bild hindurchgehen“ – also to and
//                 from an iPhone; „Klappt Bild, Audio und Context von Android zu iPhone“ – sound too).
//
// Purpose:   Wi-Fi Aware gives the two phones only link-local IPv6 addresses; the browser's WebRTC takes none of those
//            for a connection (it cannot bind them), so camera and microphone are packed here instead and go through
//            the pipe (1-model/near-wire.js sendMedia / onmedia), ambered like everything else:
//              out   camera → every frame made small (long side ≤ SIDE) → H.264 or VP8 (WebCodecs VideoEncoder), a
//                    whole picture (key) every KEY_MS and whenever someone joins or fell behind · microphone → Opus.
//                    The frames come from MediaStreamTrackProcessor (Chromium, the Android app) or, where it is missing
//                    (Safari, the iPhone app), from a hidden <video> drawn onto a canvas FPS times a second.
//                    Encoded once, given to everyone connected this way (a sink each); the codec is the first of
//                    CODECS that I can encode and every sink can decode (she says what she can: takes()). A sink that
//                    is behind (its pipe holds > HIGH) gets nothing until the next whole picture.
//              in    pieces → VideoDecoder / AudioDecoder → one MediaStream: through MediaStreamTrackGenerator, or where
//                    it is missing (iPhone) the pictures are drawn onto a canvas whose captureStream is the track.
//                    direct.js shows it in her bubble exactly like a stream that came over WebRTC.
//              sound Opus (WebCodecs, Processor/Generator: Android ↔ Android) or, where one side lacks them (iPhone),
//                    plain samples: 16 kHz mono, 16 bit (256 kbit/s) – taken and played through WebAudio.
//            A piece: 1 byte kind (1 whole picture, 2 change, 3 sound) · 1 byte codec (0 VP8, 1 H.264; sound 0 Opus,
//            1 samples) ·
//            8 bytes time (µs, float64) · sound also 1 byte channels and 4 bytes rate · then the encoded bytes.
// In / out:  canSend() · canTake() · takes() → { video: ['avc', 'vp8'], audio: ['opus', 'pcm'] } · mediaOut(stream) → { add(sink),
//            remove(sink), size(), sinks(), stop(), stream } with sink = { send(bytes), busy(), video, audio, codecs, sounds } ·
//            mediaIn(onchange) → { stream, push(bytes), stop() }
// Depends:   browser: WebCodecs (Chromium; Safari 16.4+ for picture); MediaStreamTrackProcessor/Generator where there
// Test:      two pages in Chromium with a camera made up by the browser, one of them without the Processor/Generator
//            (as on an iPhone) – see the PR; no phone yet
// Limits:    ≤ 480 px long side, ≤ 15 pictures/s, ≈ 0.6 Mbit/s picture + 24 kbit/s sound (Opus) or 256 kbit/s
//            (samples, to and from an iPhone) per sink · samples: 16 kHz, telephone quality, ≈ 0.1–0.2 s more delay ·
//            the iPhone plays sound only after a first touch in the app (Safari's rule) · the delay is not measured on
//            phones yet · no jitter buffer for Opus: sound may crackle when the
//            link stalls · which way up a phone's picture arrives is to be seen on a phone · a camera changed during a
//            connection ends its picture until the connection is made anew (as in direct.js).

export const SIDE = 480, FPS = 15, VIDEO_BITS = 600_000, AUDIO_BITS = 24_000, KEY_MS = 2000, KEY_GAP_MS = 500, HIGH = 1024 * 1024;
export const CODECS = ['avc', 'vp8']; // H.264 first: Safari decodes it everywhere, Android phones encode it in hardware
const KEY = 1, DELTA = 2, AUDIO = 3, CODE = { vp8: 0, avc: 1 }, NAME = ['vp8', 'avc'], OPUS = 0, PCM = 1, PCM_RATE = 16000, SOUNDS = ['opus', 'pcm'];
const CONFIG = { vp8: { codec: 'vp8' }, avc: { codec: 'avc1.42E01F', avc: { format: 'annexb' } } }; // baseline 3.1, no description needed
const g = globalThis;

/** Can this browser pack my camera? */
export const canSend = () => Boolean(g.VideoEncoder && g.VideoFrame && (g.MediaStreamTrackProcessor || g.HTMLVideoElement));
/** Can this browser unpack her pieces into a picture? */
export const canTake = () => Boolean(g.VideoDecoder && (g.MediaStreamTrackGenerator || g.HTMLCanvasElement?.prototype.captureStream));
/** Either (direct.js: is it worth packing at all). */
export const canFrames = () => canSend() || canTake();
const AC = () => g.AudioContext ?? g.webkitAudioContext;
const opusOut = () => Boolean(g.AudioEncoder && g.MediaStreamTrackProcessor);
const opusIn = () => Boolean(g.AudioDecoder && g.MediaStreamTrackGenerator);
const pcmOut = () => Boolean(AC() && AC().prototype.createScriptProcessor && AC().prototype.createMediaStreamSource);
const pcmIn = () => Boolean(AC() && AC().prototype.createMediaStreamDestination);
const soundsOut = () => [...(opusOut() ? ['opus'] : []), ...(pcmOut() ? ['pcm'] : [])];
let ear = null; // one AudioContext for playing, opened by a touch (Safari plays nothing before one)
const wake = () => { try { ear ??= new (AC())(); ear.resume?.(); } catch { /* no sound here */ } };
if (g.addEventListener) for (const t of ['touchend', 'click']) g.addEventListener(t, wake, { passive: true });

/** What I can unpack – said to her once the pipe is open, so she packs what I can show. */
export async function takes() {
  const video = [];
  if (canTake()) for (const c of CODECS) { try { if ((await g.VideoDecoder.isConfigSupported({ codec: CONFIG[c].codec, optimizeForLatency: true })).supported) video.push(c); } catch { /* not this one */ } }
  return { video, audio: [...(opusIn() ? ['opus'] : []), ...(pcmIn() ? ['pcm'] : [])] };
}
const encodable = new Map();
function canEncode(c) {
  if (!encodable.has(c)) encodable.set(c, g.VideoEncoder.isConfigSupported({ ...CONFIG[c], width: 480, height: 360, bitrate: VIDEO_BITS, framerate: FPS, latencyMode: 'realtime' }).then((r) => r.supported).catch(() => false));
  return encodable.get(c);
}

/** Camera and microphone of stream, encoded once for every sink. */
export function mediaOut(stream) {
  const sinks = new Set(), readers = [];
  let stopped = false, wantKey = true, codec = null, sound = null, choosing = Promise.resolve();

  /** The codec every video sink can decode and I can encode – chosen anew when someone joins or leaves. */
  function choose() {
    choosing = choosing.then(async () => {
      const want = [...sinks].filter((s) => s.video);
      let next = null;
      for (const c of CODECS) if (want.every((s) => (s.codecs ?? CODECS).includes(c)) && (await canEncode(c))) { next = c; break; }
      if (next !== codec) { codec = next; wantKey = true; }
      const hear = [...sinks].filter((s) => s.audio), mine = soundsOut(); // the sound everyone listening can play: Opus where all can, else samples
      sound = SOUNDS.find((c) => mine.includes(c) && hear.every((s) => (s.sounds ?? []).includes(c))) ?? null;
      if (sound === 'opus') startOpus(); if (sound === 'pcm') startPcm();
    });
  }

  function give(bytes, kind) {
    for (const s of sinks) {
      if (kind === AUDIO ? !s.audio || !(s.sounds ?? []).includes(SOUNDS[bytes[1]]) : !s.video) continue;
      if (kind !== AUDIO && !(s.codecs ?? CODECS).includes(NAME[bytes[1]])) continue;
      if (s.busy()) { if (kind !== AUDIO) s.wait = true; continue; }
      if (kind === DELTA && s.wait) continue;
      if (kind === KEY) s.wait = false;
      s.send(bytes);
    }
    if (kind !== AUDIO && [...sinks].some((s) => s.video && s.wait)) wantKey = true;
  }

  // the encoder: one picture in, pieces out
  let enc = null, encCodec = null, w = 0, h = 0, canvas = null, ctx = null, last = -1e9, lastKey = -1e9;
  function encode(source, sw, sh, timestamp) {
    const t = performance.now();
    if (!codec || ![...sinks].some((s) => s.video) || t - last < (1000 / FPS) * 0.9) return;
    const k = Math.min(1, SIDE / Math.max(sw, sh));
    const nw = Math.max(2, Math.round((sw * k) / 2) * 2), nh = Math.max(2, Math.round((sh * k) / 2) * 2);
    if (nw !== w || nh !== h || !enc || enc.state === 'closed' || encCodec !== codec) { // first picture, the phone was turned, or another codec
      w = nw; h = nh; encCodec = codec;
      canvas = g.OffscreenCanvas ? new OffscreenCanvas(w, h) : Object.assign(document.createElement('canvas'), { width: w, height: h });
      ctx = canvas.getContext('2d');
      try { enc?.close(); } catch { /* closed */ }
      const code = CODE[codec];
      enc = new VideoEncoder({
        output: (chunk) => {
          const b = new Uint8Array(10 + chunk.byteLength);
          b[0] = chunk.type === 'key' ? KEY : DELTA; b[1] = code; new DataView(b.buffer).setFloat64(2, chunk.timestamp); chunk.copyTo(b.subarray(10));
          give(b, b[0]);
        },
        error: (e) => console.warn('near-media video', e),
      });
      enc.configure({ ...CONFIG[codec], width: w, height: h, bitrate: VIDEO_BITS, framerate: FPS, latencyMode: 'realtime' });
      wantKey = true;
    }
    if (enc.encodeQueueSize > 2) return; // the encoder is behind: this picture is left out
    last = t;
    ctx.drawImage(source, 0, 0, w, h);
    const small = new VideoFrame(canvas, { timestamp });
    const key = (wantKey && t - lastKey > KEY_GAP_MS) || t - lastKey > KEY_MS;
    if (key) { wantKey = false; lastKey = t; }
    enc.encode(small, { keyFrame: key });
    small.close();
  }

  /** Chromium: every frame of the camera as it comes. */
  async function videoByProcessor(track) {
    const reader = new MediaStreamTrackProcessor({ track }).readable.getReader();
    readers.push(reader);
    while (!stopped) {
      const { value: frame, done } = await reader.read();
      if (done) break;
      try { encode(frame, frame.displayWidth, frame.displayHeight, frame.timestamp); } catch (err) { console.warn('near-media video', err); } finally { frame.close(); }
    }
  }
  /** Safari (iPhone): a hidden <video> of the camera, drawn FPS times a second. */
  function videoByElement(track) {
    const v = document.createElement('video');
    v.muted = true; v.playsInline = true; v.autoplay = true; v.srcObject = new MediaStream([track]);
    v.play?.().catch(() => {});
    const tick = () => {
      if (stopped) return;
      try { if (v.videoWidth) encode(v, v.videoWidth, v.videoHeight, Math.round(performance.now() * 1000)); } catch (err) { console.warn('near-media video', err); }
      if (v.requestVideoFrameCallback) v.requestVideoFrameCallback(tick); else setTimeout(tick, 1000 / FPS);
    };
    tick();
    readers.push({ cancel: async () => { v.pause(); v.srcObject = null; } });
  }

  const a = stream.getAudioTracks()[0];
  let opusOn = false, pcmOn = false;
  /** Opus through WebCodecs (Chromium): started when someone listening can play it. */
  function startOpus() {
    if (opusOn || !a || !opusOut()) return;
    opusOn = true;
    (async () => {
      const reader = new MediaStreamTrackProcessor({ track: a }).readable.getReader();
      readers.push(reader);
      let aenc = null, rate = 0, ch = 0, bad = false;
      while (!stopped && !bad) {
        const { value: data, done } = await reader.read();
        if (done) break;
        try {
          if (sound !== 'opus') continue;
          if (!aenc || data.sampleRate !== rate || data.numberOfChannels !== ch) {
            rate = data.sampleRate; ch = data.numberOfChannels;
            try { aenc?.close(); } catch { /* closed */ }
            const r = rate, c = ch;
            aenc = new AudioEncoder({
              output: (chunk) => {
                const b = new Uint8Array(15 + chunk.byteLength), v = new DataView(b.buffer);
                b[0] = AUDIO; b[1] = OPUS; v.setFloat64(2, chunk.timestamp); b[10] = c; v.setUint32(11, r); chunk.copyTo(b.subarray(15));
                give(b, AUDIO);
              },
              error: (e) => { console.warn('near-media audio', e); bad = true; },
            });
            aenc.configure({ codec: 'opus', sampleRate: rate, numberOfChannels: ch, bitrate: AUDIO_BITS });
          }
          if (aenc.encodeQueueSize < 20) aenc.encode(data);
        } catch (err) { console.warn('near-media audio', err); bad = true; } finally { data.close(); }
      }
      try { aenc?.close(); } catch { /* closed */ }
    })().catch((err) => console.warn('near-media', err));
  }
  /** Samples through WebAudio (Safari, the iPhone app – and for anyone who can only play those): 16 kHz mono, 16 bit. */
  function startPcm() {
    if (pcmOn || !a || !pcmOut()) return;
    pcmOn = true;
    try {
      const ctx = new (AC())();
      const src = ctx.createMediaStreamSource(new MediaStream([a])), node = ctx.createScriptProcessor(4096, 1, 1), mute = ctx.createGain();
      mute.gain.value = 0; // the node must reach the speaker to run; silent
      const step = ctx.sampleRate / PCM_RATE;
      node.onaudioprocess = (e) => {
        if (stopped || sound !== 'pcm') return;
        const x = e.inputBuffer.getChannelData(0), n = Math.floor(x.length / step);
        const b = new Uint8Array(15 + n * 2), v = new DataView(b.buffer);
        b[0] = AUDIO; b[1] = PCM; v.setFloat64(2, Math.round(performance.now() * 1000)); b[10] = 1; v.setUint32(11, PCM_RATE);
        for (let i = 0; i < n; i++) { const s = Math.max(-1, Math.min(1, x[Math.floor(i * step)])); v.setInt16(15 + i * 2, s < 0 ? s * 0x8000 : s * 0x7fff, true); }
        give(b, AUDIO);
      };
      src.connect(node); node.connect(mute); mute.connect(ctx.destination);
      ctx.resume?.().catch(() => {});
      readers.push({ cancel: async () => { node.onaudioprocess = null; try { src.disconnect(); node.disconnect(); } catch { /* gone */ } ctx.close?.().catch(() => {}); } });
    } catch (err) { console.warn('near-media audio', err); }
  }

  const v = stream.getVideoTracks()[0];
  if (v && canSend()) (g.MediaStreamTrackProcessor ? videoByProcessor(v) : Promise.resolve(videoByElement(v))).catch((err) => console.warn('near-media', err));

  return {
    stream,
    /** sink: { send(bytes), busy(), video, audio, codecs } – she gets a whole picture first. */
    add(sink) { sink.wait = true; if (!soundsOut().some((c) => (sink.sounds ?? []).includes(c))) sink.audio = false; sinks.add(sink); wantKey = true; choose(); },
    remove(sink) { sinks.delete(sink); choose(); },
    size: () => sinks.size,
    sinks: () => [...sinks],
    codec: () => codec,
    sound: () => sound,
    stop() { stopped = true; for (const r of readers) r.cancel().catch(() => {}); sinks.clear(); try { enc?.close(); } catch { /* closed */ } },
  };
}

/** Her pieces → a MediaStream. onchange: a track came (the bubble shows her picture from now on). */
export function mediaIn(onchange = () => {}) {
  const stream = new MediaStream();
  let vtrack = null, vw = null, canvas = null, ctx = null, vdec = null, vcodec = -1, keyed = false, agen = null, aw = null, adec = null, rate = 0, ch = 0, out = null, next = 0;
  const shut = (x) => { try { x?.close(); } catch { /* closed */ } };

  /** Where her pictures go: a generator (Chromium) or a canvas and its captureStream (iPhone). */
  function show(f) {
    if (vw) { vw.write(f).catch(() => shut(f)); return; }
    if (canvas.width !== f.displayWidth || canvas.height !== f.displayHeight) { canvas.width = f.displayWidth; canvas.height = f.displayHeight; }
    ctx.drawImage(f, 0, 0); f.close();
    vtrack?.requestFrame?.();
  }
  function video(kind, code, time, data) {
    if (!vdec || vdec.state === 'closed' || code !== vcodec) {
      shut(vdec); vcodec = code;
      vdec = new VideoDecoder({ output: show, error: () => { keyed = false; } });
      vdec.configure({ codec: CONFIG[NAME[code] ?? 'vp8'].codec, optimizeForLatency: true });
      keyed = false;
    }
    if (kind === KEY) keyed = true; else if (!keyed) return; // a change without its whole picture shows nothing
    if (!vtrack) {
      if (g.MediaStreamTrackGenerator) { vtrack = new MediaStreamTrackGenerator({ kind: 'video' }); vw = vtrack.writable.getWriter(); }
      else { canvas = document.createElement('canvas'); canvas.width = 2; canvas.height = 2; ctx = canvas.getContext('2d'); vtrack = canvas.captureStream(0).getVideoTracks()[0]; } // 0: a frame each time one is drawn (requestFrame)
      stream.addTrack(vtrack); onchange();
    }
    if (vdec.decodeQueueSize > 8) { keyed = false; return; } // behind: wait for the next whole picture
    vdec.decode(new EncodedVideoChunk({ type: kind === KEY ? 'key' : 'delta', timestamp: time, data }));
  }
  /** Samples: played through WebAudio, queued gap-free; ≤ 0.4 s behind, else the queue starts anew. */
  function samples(c, r, data) {
    if (!pcmIn()) return;
    wake();
    if (!ear) return;
    if (!out) { out = ear.createMediaStreamDestination(); stream.addTrack(out.stream.getAudioTracks()[0]); onchange(); }
    const n = Math.floor(data.length / 2), v = new DataView(data.buffer, data.byteOffset, n * 2), buf = ear.createBuffer(1, n, r), x = buf.getChannelData(0);
    for (let i = 0; i < n; i++) x[i] = v.getInt16(i * 2, true) / 0x8000;
    const node = ear.createBufferSource(); node.buffer = buf; node.connect(out);
    const now = ear.currentTime;
    if (next < now + 0.02 || next > now + 0.4) next = now + 0.08;
    node.start(next); next += buf.duration;
  }
  function audio(time, c, r, data) {
    if (!opusIn()) return;
    if (!adec || adec.state === 'closed' || c !== ch || r !== rate) {
      shut(adec); ch = c; rate = r;
      adec = new AudioDecoder({ output: (d) => { aw.write(d).catch(() => shut(d)); }, error: () => {} });
      adec.configure({ codec: 'opus', sampleRate: r, numberOfChannels: c });
    }
    if (!agen) { agen = new MediaStreamTrackGenerator({ kind: 'audio' }); aw = agen.writable.getWriter(); stream.addTrack(agen); onchange(); }
    if (adec.decodeQueueSize > 25) return; // half a second behind: left out
    adec.decode(new EncodedAudioChunk({ type: 'key', timestamp: time, data }));
  }

  return {
    stream,
    push(bytes) {
      try {
        const v = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength), kind = bytes[0], time = v.getFloat64(2);
        if (kind === AUDIO) (bytes[1] === PCM ? samples(bytes[10], v.getUint32(11), bytes.subarray(15)) : audio(time, bytes[10], v.getUint32(11), bytes.subarray(15)));
        else if ((kind === KEY || kind === DELTA) && canTake()) video(kind, bytes[1], time, bytes.subarray(10));
      } catch (err) { console.warn('near-media in', err); keyed = false; }
    },
    stop() { shut(vdec); shut(adec); try { vtrack?.stop(); agen?.stop(); out?.disconnect(); } catch { /* stopped */ } },
  };
}
