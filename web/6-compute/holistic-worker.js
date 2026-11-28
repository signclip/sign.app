// holistic-worker.js — MediaPipe's Holistic Landmarker in its own thread (holistic.js loadHolistic).
//
// Purpose:   reading a picture takes 30–100 ms; here it holds up nothing. Messages (each answered with its id):
//              { load: { library, model, version, delegate? } } → { label }   the library, its runtime beside it, the model
//              { begin: true }                        → {}          a fresh task for the next take
//              { detect: { image, t } }               → { frame }   one picture (an ImageBitmap, closed here);
//                                                                   frame.mask: where the person is, or null
// Depends:   holistic.js (frameOf), the library and model in lib/mediapipe/
// Test:      needs a browser; holistic.js frameOf and the messages are tested in tests/compute.test.mjs
// Limits:    one task at a time · the model's bytes stay in memory (≈ 14 MB) for the next begin · a fresh task
//            ≈ 0.2–1 s (the runtime of 15 MB is read from the browser's cache and started anew).

import { frameOf, maskOf } from './holistic.js';

let vision = null, base = '', bytes = null, task = null, clock = 0, made = 0, used = false;

const hex8 = async (b) => [...new Uint8Array(await crypto.subtle.digest('SHA-256', b)).subarray(0, 4)].map((x) => x.toString(16).padStart(2, '0')).join('').toUpperCase();
/** A graphics card where there is one: decided before the task is made (a second try in the same runtime does not start). */
let delegate = (() => { try { return new OffscreenCanvas(1, 1).getContext('webgl2') ? 'GPU' : 'CPU'; } catch { return 'CPU'; } })();

/** A fresh task. The runtime is loaded anew each time (?n): MediaPipe starts one task per loaded runtime module. */
async function fresh() {
  task?.close(); task = null;
  const runtime = { wasmLoaderPath: `${base}vision_wasm_module_internal.js?${++made}`, wasmBinaryPath: `${base}vision_wasm_module_internal.wasm` };
  task = await vision.HolisticLandmarker.createFromOptions(runtime, { baseOptions: { modelAssetBuffer: bytes.slice(), delegate }, runningMode: 'VIDEO', outputFaceBlendshapes: true, outputPoseSegmentationMasks: true });
  clock = 0; used = false;
}

self.onmessage = async ({ data }) => {
  try {
    if (data.load) {
      if (data.load.delegate) delegate = data.load.delegate; // a server without a graphics card says CPU (page.js)
      vision = await import(data.load.library);
      base = new URL('./', data.load.library).href; // the runtime lies next to the library
      const got = await fetch(data.load.model);
      if (!got.ok) throw new Error(`landmarks: no model beside the app (${got.status})`);
      bytes = new Uint8Array(await got.arrayBuffer());
      const label = `holistic ${data.load.version} ${await hex8(bytes)}`;
      await fresh();
      return self.postMessage({ id: data.id, label });
    }
    if (data.begin) { if (used) await fresh(); return self.postMessage({ id: data.id }); } // nothing of the take before follows into this one
    if (data.detect) {
      const { image, t } = data.detect;
      clock = Math.max(clock + 1, t); used = true; // the engine wants rising time
      const result = task.detectForVideo(image, clock), frame = frameOf(result, t);
      frame.mask = maskOf(result); // the same look at the picture also says where the person is (mask.js)
      image.close?.();
      const give = [...Object.values(frame).filter((v) => v instanceof Float32Array).map((v) => v.buffer), ...(frame.mask ? [frame.mask.data.buffer] : [])];
      return self.postMessage({ id: data.id, frame }, give);
    }
    return self.postMessage({ id: data.id, error: 'landmarks: message not understood' });
  } catch (err) { return self.postMessage({ id: data.id, error: String(err?.message ?? err) }); }
};
