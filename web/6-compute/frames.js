// frames.js — the pictures of a visual, one after the other, for an engine to read (browser only).
//
// Purpose:   compute.js asks for pictures of a take's :v (mp4, webm, a single picture). A <video> is set to each
//            moment in turn and its picture taken – exact and in order, not in real time: an engine slower than the
//            video loses nothing. A picture wavelet gives one picture at t = 0.
// In / out:  framesOf(blob, { fps, most }) → async iterator of { t (ms), image (ImageBitmap), width, height, of (count) }
//            stillsOf(blob, { each, most, side }) → a few pictures as JPEG wavelets (for an engine that takes files: embed.js)
// Depends:   document, createImageBitmap
// Test:      needs a browser (tests/compute.test.mjs runs compute.js with pictures of its own)
// Limits:    30 moments a second by default, each in the middle of its step: a video of 60 pictures a second gives
//            every second one, one of 25 gives some twice · a seek ≈ 20–100 ms, so a take of 4 s ≈ 3–12 s before
//            the engine's own time · a recorder's webm without a length is first played to its end once.

const once = (el, name) => new Promise((ok, no) => {
  const done = () => { el.removeEventListener(name, done); el.removeEventListener('error', fail); ok(); };
  const fail = () => { el.removeEventListener(name, done); el.removeEventListener('error', fail); no(new Error('frames: the visual cannot be played here')); };
  el.addEventListener(name, done); el.addEventListener('error', fail);
});

export async function* framesOf(blob, { fps = 30, most = Infinity, doc = globalThis.document } = {}) {
  if (blob.type.startsWith('image/')) { const image = await createImageBitmap(blob); yield { t: 0, image, width: image.width, height: image.height, of: 1 }; return; }
  const video = doc.createElement('video'), url = URL.createObjectURL(blob);
  Object.assign(video, { muted: true, playsInline: true, preload: 'auto' });
  try {
    video.src = url;
    await once(video, 'loadeddata');
    let length = video.duration;
    if (!Number.isFinite(length)) { video.currentTime = 1e7; await once(video, 'seeked'); length = video.currentTime; } // a recorder's webm: its end is its length
    const all = Math.max(1, Math.round(length * fps)), n = Math.min(all, most), step = n === all ? 1 / fps : length / n; // most: fewer, spread over the whole length
    for (let k = 0; k < n; k++) {
      video.currentTime = Math.min(Math.max(0, length - 0.001), (k + 0.5) * step);
      await once(video, 'seeked');
      yield { t: Math.round(k * 1000 * step), image: await createImageBitmap(video), width: video.videoWidth, height: video.videoHeight, of: n };
    }
  } finally { URL.revokeObjectURL(url); video.removeAttribute('src'); video.load?.(); }
}

/**
 * A few pictures of a visual as files: one every `each` ms, at most `most`, spread over its whole length, the longer
 * side at most `side` points. → [Blob (image/jpeg)]. A visual of 4 s gives 4 pictures; one of 10 min gives 8 (8 seeks).
 */
export async function stillsOf(blob, { each = 1000, most = 8, side = 768, doc = globalThis.document } = {}) {
  const all = [];
  for await (const f of framesOf(blob, { fps: 1000 / each, most, doc })) {
    const k = Math.min(1, side / Math.max(f.width, f.height)), canvas = new OffscreenCanvas(Math.max(1, Math.round(f.width * k)), Math.max(1, Math.round(f.height * k)));
    canvas.getContext('2d').drawImage(f.image, 0, 0, canvas.width, canvas.height);
    f.image.close?.();
    all.push(await canvas.convertToBlob({ type: 'image/jpeg', quality: 0.85 }));
  }
  return all;
}
