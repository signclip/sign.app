// holistic.js — landmarks from pictures by MediaPipe's Holistic Landmarker (ARCHITECTURE: hands, body, face in one).
//
// Purpose:   the engine behind :~l. One picture in, one frame of a landmarks strand out (landmarks.js): pose 33
//            (picture and metres), both hands 21 (picture and metres), face 478, 52 blendshapes. Nothing is chosen or
//            thinned here: every point the engine gives is kept (27.11., user).
//              frameOf(result, t)   MediaPipe's answer → a frame; pure, tested without a browser
//              loadHolistic()       the engine in its own worker (holistic-worker.js), so the app does not stand
//                                   still: begin() before each take (a fresh task: nothing of the take before
//                                   follows into this one), detect(picture, t) picture by picture, close()
//            The library and the model lie beside the app (lib/mediapipe/, put there at build and checked there,
//            sign.app native/libs.sh; IMPORTS.md). The label names what ran: "holistic 1.2.3 3F9A2C1D" – version of
//            the library, first 8 of the model wavelet's SHA-256; it stands in the `~( )` of every strand made.
// In / out:  loadHolistic({ library, model, worker }) → { label, begin(), detect(image, tMs) → frame, close() }
// Depends:   landmarks.js (the frame's parts); in the browser: Worker, ImageBitmap
// Test:      tests/compute.test.mjs (frameOf, and the whole way with an engine that answers like this one);
//            the real engine needs a browser and the model
// Limits:    one person a picture (the first found) · the model ≈ 14 MB, the library ≈ 15 MB, both loaded once ·
//            a picture ≈ 30–100 ms on a phone, faster with a graphics card (GPU first, else CPU) · left and right as
//            the engine names them · no model beside the app: loadHolistic rejects, nothing is computed.

export const VERSION = '1.2.3';
export const LIBRARY = new URL('../lib/mediapipe/vision_bundle.mjs', import.meta.url).href;
export const MODEL = new URL('../lib/mediapipe/holistic_landmarker.task', import.meta.url).href;

/** Points of the first person as floats: per 3 = x y z, per 4 = x y z visibility. Nothing found → null */
function points(list, per) {
  const p = list?.[0];
  if (!p?.length) return null;
  const out = new Float32Array(p.length * per);
  for (let i = 0; i < p.length; i++) {
    out[i * per] = p[i].x; out[i * per + 1] = p[i].y; out[i * per + 2] = p[i].z;
    if (per === 4) out[i * per + 3] = p[i].visibility ?? 0;
  }
  return out;
}

/** result: a HolisticLandmarkerResult (MediaPipe tasks-vision) · t: ms in the take → a frame for landmarkWriter */
export function frameOf(result, t) {
  const blend = result.faceBlendshapes?.[0]?.categories;
  return {
    t,
    pose: points(result.poseLandmarks, 4), pose_m: points(result.poseWorldLandmarks, 3),
    left: points(result.leftHandLandmarks, 3), left_m: points(result.leftHandWorldLandmarks, 3),
    right: points(result.rightHandLandmarks, 3), right_m: points(result.rightHandWorldLandmarks, 3),
    face: points(result.faceLandmarks, 3),
    face_blend: blend?.length ? Float32Array.from(blend, (c) => c.score) : null,
  };
}

/**
 * The mask of a result: for every point of the picture how sure the engine is that the person is there.
 * → { width, height, data: Uint8Array (0 = not there … 255 = there, row by row) } or null (nobody found)
 */
export function maskOf(result) {
  const m = result.poseSegmentationMasks?.[0];
  if (!m) return null;
  const sure = m.getAsFloat32Array(), data = new Uint8Array(sure.length);
  for (let i = 0; i < sure.length; i++) data[i] = Math.max(0, Math.min(255, Math.round(sure[i] * 255)));
  const out = { width: m.width, height: m.height, data };
  m.close?.();
  return out;
}

/** The engine in its worker. worker: for tests, anything with postMessage / onmessage / terminate. */
export async function loadHolistic({ library = LIBRARY, model = MODEL, worker = null, delegate = null } = {}) {
  const w = worker ?? new Worker(new URL('./holistic-worker.js', import.meta.url), { type: 'module' });
  const waiting = new Map();
  let n = 0;
  w.onmessage = ({ data }) => { const p = waiting.get(data.id); if (!p) return; waiting.delete(data.id); if (data.error) p.no(new Error(data.error)); else p.ok(data); };
  w.onerror = (e) => { for (const p of waiting.values()) p.no(new Error(e.message ?? 'landmarks: the worker stopped')); waiting.clear(); };
  const ask = (msg, give = []) => new Promise((ok, no) => { const id = ++n; waiting.set(id, { ok, no }); w.postMessage({ id, ...msg }, give); });
  const { label } = await ask({ load: { library, model, version: VERSION, ...(delegate ? { delegate } : {}) } });
  return {
    label,
    begin: () => ask({ begin: true }),
    /** image: an ImageBitmap (given away to the worker and closed there) · t: ms in the take, rising */
    detect: async (image, t) => (await ask({ detect: { image, t } }, [image])).frame,
    close: () => w.terminate(),
  };
}
