// face.js — the engine for likeness in the browser: face-api (MIT, @vladmandic/face-api 1.7.15, TensorFlow.js
//           inside), loaded from beside the app the first time a take needs it (02.12.).
//
// Purpose:   detect(image) → [{ box, v }]: every face in one picture, box as 0…1 of the picture, v its 128 numbers
//            (6-compute/likeness.js). Three nets: SSD MobileNet v1 finds the faces (≈ 5.4 MB), the 68 points turn
//            each upright (≈ 0.35 MB), the recognition net makes the numbers (≈ 6.2 MB) – ≈ 12 MB, fetched once
//            from lib/face-api/ (sign.app native/libs.sh puts them there, pinned by hash).
// In / out:  loadFace({ base, backend }) → { label, detect(image) } · image: ImageBitmap, canvas, <img> or <video>
// Depends:   the browser, lib/face-api/face-api.esm.js (≈ 1.4 MB with TensorFlow.js)
// Test:      needs a browser and the model (tests/likeness.test.mjs tests what comes out of it, with numbers of its own)
// Limits:    a picture is looked at ≤ 640 px, a face smaller than 24 px there is left out · ≈ 1–3 s a picture on a phone (estimate) · WebGL if the browser
//            has it, else the CPU (≈ 3 × slower) · one engine per app.

import { LIKENESS } from './likeness.js';

let engine = null;
const SIDE = 640, MIN_FACE = 24; // a picture is looked at ≤ 640 px on its long side; a face < 24 px there (≈ 4 % of it) is left out
export async function loadFace({ base = new URL('../lib/face-api/', import.meta.url).href, backend = null, least = LIKENESS.least } = {}) {
  if (engine) return engine;
  const faceapi = await import(`${base}face-api.esm.js`);
  const tf = faceapi.tf;
  if (backend) await tf.setBackend(backend);
  await tf.ready();
  const model = base.replace(/\/$/, ''); // the nets lie beside the library (sign.app native/libs.sh copies them flat)
  await faceapi.nets.ssdMobilenetv1.loadFromUri(model);
  await faceapi.nets.faceLandmark68Net.loadFromUri(model);
  await faceapi.nets.faceRecognitionNet.loadFromUri(model);
  const options = new faceapi.SsdMobilenetv1Options({ minConfidence: least, maxResults: 20 });
  engine = {
    label: LIKENESS.method,
    async detect(image) {
      const W = image.width ?? image.videoWidth, H = image.height ?? image.videoHeight, k = Math.min(1, SIDE / Math.max(W, H)), w = Math.round(W * k), h = Math.round(H * k);
      const canvas = new OffscreenCanvas(w, h); canvas.getContext('2d').drawImage(image, 0, 0, w, h); // ≤ 640 px: 30 s → ≈ 3 s a picture without a GPU (02.12., headless Chromium)
      const input = tf.browser.fromPixels(canvas);
      try {
        const found = await faceapi.detectAllFaces(input, options).withFaceLandmarks().withFaceDescriptors();
        return found.filter((f) => Math.min(f.detection.box.width, f.detection.box.height) >= MIN_FACE)
          .map((f) => ({ box: [f.detection.box.x / w, f.detection.box.y / h, f.detection.box.width / w, f.detection.box.height / h], v: Float32Array.from(f.descriptor), score: f.detection.score }));
      } finally { input.dispose(); }
    },
  };
  return engine;
}
