// near-media.js — picture and sound through the sealed pipe, where WebRTC cannot go (30.11., user: „Setze alle
//                 vollständig um“ – the open point „Bild und Ton über WLAN Aware“).
//
// Purpose:   Wi-Fi Aware gives the two phones only link-local IPv6 addresses; the browser's WebRTC takes none of those
//            for a connection (it cannot bind them), so camera and microphone are packed here instead and go through
//            the pipe (1-model/near-wire.js sendMedia / onmedia), sealed like everything else:
//              out   camera → every frame made small (long side ≤ SIDE) → VP8 (WebCodecs VideoEncoder), a whole
//                    picture (key) every KEY_MS and whenever someone joins or fell behind · microphone → Opus
//                    Encoded once, given to everyone connected this way (a sink each). A sink that is behind
//                    (its pipe holds > HIGH) gets nothing until the next whole picture: late pictures are worth less
//                    than none.
//              in    pieces → VideoDecoder / AudioDecoder → two tracks of one MediaStream: direct.js shows it in her
//                    bubble exactly like a stream that came over WebRTC.
//            A piece: 1 byte kind (1 whole picture, 2 change, 3 sound) · 8 bytes time (µs, float64) · sound also
//            1 byte channels and 4 bytes rate · then the encoded bytes.
// In / out:  canFrames() · mediaOut(stream) → { add(sink), remove(sink), size(), stop(), stream } with
//            sink = { send(bytes), busy(), video, audio } · mediaIn(onchange) → { stream, push(bytes), stop() }
// Depends:   browser: WebCodecs, MediaStreamTrackProcessor, MediaStreamTrackGenerator (Chromium – the Android app's
//            web view; where they are missing canFrames() is false and only words and files go)
// Test:      two pages in Chromium with a camera made up by the browser (see the PR); no phone yet
// Limits:    ≤ 480 px long side, ≤ 15 pictures/s, ≈ 0.6 Mbit/s picture + 24 kbit/s sound per sink · the delay is not
//            measured on phones yet (two pages on one machine play on without falling behind) · no jitter buffer:
//            sound may crackle when the link stalls · which way up a phone's picture arrives is to be seen on a phone ·
//            not on iPhone (Safari has no MediaStreamTrackProcessor on the page) · a camera changed during a
//            connection ends its picture until the connection is made anew (as in direct.js).

export const SIDE = 480, FPS = 15, VIDEO_BITS = 600_000, AUDIO_BITS = 24_000, KEY_MS = 2000, KEY_GAP_MS = 500, HIGH = 1024 * 1024;
const KEY = 1, DELTA = 2, AUDIO = 3;

/** Can this browser pack and unpack picture and sound itself? */
export const canFrames = () => Boolean(globalThis.VideoEncoder && globalThis.VideoDecoder && globalThis.MediaStreamTrackProcessor && globalThis.MediaStreamTrackGenerator);

/** Camera and microphone of stream, encoded once for every sink. */
export function mediaOut(stream) {
  const sinks = new Set(), readers = [];
  let stopped = false, wantKey = true;

  function give(bytes, kind) {
    for (const s of sinks) {
      if (kind === AUDIO ? !s.audio : !s.video) continue;
      if (s.busy()) { if (kind !== AUDIO) s.wait = true; continue; }
      if (kind === DELTA && s.wait) continue;
      if (kind === KEY) s.wait = false;
      s.send(bytes);
    }
    if (kind !== AUDIO && [...sinks].some((s) => s.video && s.wait)) wantKey = true;
  }

  async function video(track) {
    const reader = new MediaStreamTrackProcessor({ track }).readable.getReader();
    readers.push(reader);
    let enc = null, w = 0, h = 0, canvas = null, ctx = null, last = -1e9, lastKey = -1e9;
    const out = (chunk) => {
      const b = new Uint8Array(9 + chunk.byteLength);
      b[0] = chunk.type === 'key' ? KEY : DELTA; new DataView(b.buffer).setFloat64(1, chunk.timestamp); chunk.copyTo(b.subarray(9));
      give(b, b[0]);
    };
    while (!stopped) {
      const { value: frame, done } = await reader.read();
      if (done) break;
      try {
        const t = performance.now();
        if (![...sinks].some((s) => s.video) || t - last < (1000 / FPS) * 0.9) continue;
        const k = Math.min(1, SIDE / Math.max(frame.displayWidth, frame.displayHeight));
        const nw = Math.max(2, Math.round((frame.displayWidth * k) / 2) * 2), nh = Math.max(2, Math.round((frame.displayHeight * k) / 2) * 2);
        if (nw !== w || nh !== h || !enc || enc.state === 'closed') { // first picture, or the phone was turned
          w = nw; h = nh; canvas = new OffscreenCanvas(w, h); ctx = canvas.getContext('2d');
          try { enc?.close(); } catch { /* closed */ }
          enc = new VideoEncoder({ output: out, error: (e) => console.warn('near-media video', e) });
          enc.configure({ codec: 'vp8', width: w, height: h, bitrate: VIDEO_BITS, framerate: FPS, latencyMode: 'realtime' });
          wantKey = true;
        }
        if (enc.encodeQueueSize > 2) continue; // the encoder is behind: this picture is left out
        last = t;
        ctx.drawImage(frame, 0, 0, w, h);
        const small = new VideoFrame(canvas, { timestamp: frame.timestamp });
        const key = (wantKey && t - lastKey > KEY_GAP_MS) || t - lastKey > KEY_MS;
        if (key) { wantKey = false; lastKey = t; }
        enc.encode(small, { keyFrame: key });
        small.close();
      } catch (err) { console.warn('near-media video', err); } finally { frame.close(); }
    }
    try { enc?.close(); } catch { /* closed */ }
  }

  async function audio(track) {
    const reader = new MediaStreamTrackProcessor({ track }).readable.getReader();
    readers.push(reader);
    let enc = null, rate = 0, ch = 0, bad = false;
    while (!stopped && !bad) {
      const { value: data, done } = await reader.read();
      if (done) break;
      try {
        if (![...sinks].some((s) => s.audio)) continue;
        if (!enc || data.sampleRate !== rate || data.numberOfChannels !== ch) {
          rate = data.sampleRate; ch = data.numberOfChannels;
          try { enc?.close(); } catch { /* closed */ }
          const r = rate, c = ch;
          enc = new AudioEncoder({
            output: (chunk) => {
              const b = new Uint8Array(14 + chunk.byteLength), v = new DataView(b.buffer);
              b[0] = AUDIO; v.setFloat64(1, chunk.timestamp); b[9] = c; v.setUint32(10, r); chunk.copyTo(b.subarray(14));
              give(b, AUDIO);
            },
            error: (e) => { console.warn('near-media audio', e); bad = true; },
          });
          enc.configure({ codec: 'opus', sampleRate: rate, numberOfChannels: ch, bitrate: AUDIO_BITS });
        }
        if (enc.encodeQueueSize < 20) enc.encode(data);
      } catch (err) { console.warn('near-media audio', err); bad = true; } finally { data.close(); }
    }
    try { enc?.close(); } catch { /* closed */ }
  }

  const v = stream.getVideoTracks()[0], a = stream.getAudioTracks()[0];
  if (v) video(v).catch((err) => console.warn('near-media', err));
  if (a && globalThis.AudioEncoder) audio(a).catch((err) => console.warn('near-media', err));

  return {
    stream,
    /** sink: { send(bytes), busy(), video, audio } – she gets a whole picture first. */
    add(sink) { sink.wait = true; sinks.add(sink); wantKey = true; },
    remove(sink) { sinks.delete(sink); },
    size: () => sinks.size,
    sinks: () => [...sinks],
    stop() { stopped = true; for (const r of readers) r.cancel().catch(() => {}); sinks.clear(); },
  };
}

/** Her pieces → a MediaStream. onchange: a track came (the bubble shows her picture from now on). */
export function mediaIn(onchange = () => {}) {
  const stream = new MediaStream();
  let vgen = null, vw = null, vdec = null, keyed = false, agen = null, aw = null, adec = null, rate = 0, ch = 0;
  const shut = (x) => { try { x?.close(); } catch { /* closed */ } };

  function video(kind, time, data) {
    if (!vdec || vdec.state === 'closed') {
      vdec = new VideoDecoder({ output: (f) => { vw.write(f).catch(() => shut(f)); }, error: () => { keyed = false; } });
      vdec.configure({ codec: 'vp8' });
      keyed = false;
    }
    if (kind === KEY) keyed = true; else if (!keyed) return; // a change without its whole picture shows nothing
    if (!vgen) { vgen = new MediaStreamTrackGenerator({ kind: 'video' }); vw = vgen.writable.getWriter(); stream.addTrack(vgen); onchange(); }
    if (vdec.decodeQueueSize > 8) { keyed = false; return; } // behind: wait for the next whole picture
    vdec.decode(new EncodedVideoChunk({ type: kind === KEY ? 'key' : 'delta', timestamp: time, data }));
  }
  function audio(time, c, r, data) {
    if (!globalThis.AudioDecoder) return;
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
        const v = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength), kind = bytes[0], time = v.getFloat64(1);
        if (kind === AUDIO) audio(time, bytes[9], v.getUint32(10), bytes.subarray(14));
        else if (kind === KEY || kind === DELTA) video(kind, time, bytes.subarray(9));
      } catch (err) { console.warn('near-media in', err); keyed = false; }
    },
    stop() { shut(vdec); shut(adec); try { vgen?.stop(); agen?.stop(); } catch { /* stopped */ } },
  };
}
