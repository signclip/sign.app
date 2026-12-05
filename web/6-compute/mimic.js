// mimic.js — a take's face, head and upper body as one vector beside motion (02.12., user: „Mimik als eigenen Vektor
//            daneben, sodass wir alle landmarks nutzen“).
//
// Purpose:   motion.js reads the hands and the shoulders. A sign also lives in what is not the hands: the brows (a
//            question), the eyes and where they look, the mouth (mouthing, a puffed cheek), the head (a nod, a tilt) and
//            the upper body (a lean, an elbow out). mimicVector() reads the rest of the landmarks :~l – the face's 52
//            values (face_blend, the engine's blendshapes, made from all 478 points of the face), the face's points for
//            the head, the body's points for shoulders, elbows and hips – and makes one vector per take, so that two
//            takes with the same face and bearing come out near, wherever the person stood:
//              face      the 51 values (all but _neutral) as 31: a value the face has on both sides (brow down left,
//                        right …) once, as their mean; jaw and mouth to the left or right as one value (right − left);
//                        the rest as they are – eyes and where they look, cheeks, jaw, mouth, nose
//              head      turned (roll: the line through the eyes' outer corners; yaw: the nose between the cheeks' edges;
//                        pitch: the nose between forehead and chin) and where it is from the shoulders' middle, in
//                        shoulder widths
//              body      the shoulders' tilt, the lean (shoulders' middle over hips' middle, when the hips are seen), each
//                        elbow from its shoulder
//              when      8 moments, evenly over the stretch where a hand is seen (the sign; stillness before and after
//                        does not count), else over every picture with a face
//              change    what moves: each number less its mean over the 8 moments; the mean itself once more at half
//                        weight (a face held through the whole sign counts, less than how it changes) – as motion.js does
//              length    one length for every vector (numbers around zero, as 3-index/vectors.js needs for its bits)
//            A first method, chosen to be simple and explainable; vectors of different methods are never compared.
// In / out:  mimicVector(frames) → Float32Array(SIZE) or null (no face_blend in any picture) · METHOD = 'mimic 1'
// Depends:   nothing
// Test:      tests/compute.test.mjs ("mimic")
// Limits:    SIZE = 8 moments × 48 = 384 numbers (bits 48 B, fine 384 B per vector in vectors.js) · 4 s at 30 pictures
//            ≈ 120 pictures ≈ 1 ms · the angles from x and y as the engine gives them (a picture not 1:1 tilts them a
//            little; Sign records 1:1) · without shoulders where the head is and the body count 0, the face still counts · legs,
//            the face's z and the hands' own points (motion.js) are not read here · two faces that differ only inside
//            one eighth of the time look alike.

export const METHOD = 'mimic 1', MOMENTS = 8, PER = 48, SIZE = MOMENTS * PER;
export const FACE = 31, HEAD = 5, BODY = 6, CHANGE = FACE + HEAD + BODY; // 42 numbers a moment, 6 slots a moment carry the means
const MEAN = 0.5, BODY_WEIGHT = 0.5, REST = 0.15; // the held face and the body count half as much as how the face changes; REST: a face value at rest (most lie near 0, blinking and squinting higher)

// the engine's 52 blendshapes, in its order (MediaPipe Face Landmarker): pairs as [left, right], one sided as [i]
const BOTH = [[1, 2], [4, 5], [7, 8], [9, 10], [11, 12], [13, 14], [15, 16], [17, 18], [19, 20], [21, 22], [28, 29], [30, 31], [34, 35], [36, 37], [44, 45], [46, 47], [48, 49], [50, 51]];
const SIDES = [[24, 26], [33, 39]]; // jawLeft / jawRight, mouthLeft / mouthRight: right − left
const ONE = [3, 6, 23, 25, 27, 32, 38, 40, 41, 42, 43]; // browInnerUp, cheekPuff, jawForward, jawOpen, mouthClose, mouthFunnel, mouthPucker, mouthRollLower, mouthRollUpper, mouthShrugLower, mouthShrugUpper
const EYE_R = 33, EYE_L = 263, NOSE = 1, CHIN = 152, BROW_TOP = 10, CHEEK_R = 234, CHEEK_L = 454; // points of the face mesh
const SHOULDER_L = 11, SHOULDER_R = 12, ELBOW_L = 13, ELBOW_R = 14, HIP_L = 23, HIP_R = 24; // points of the body (4 numbers each)

const at = (list, i, per) => ({ x: list[i * per], y: list[i * per + 1], seen: per < 4 || list[i * per + 3] == null || list[i * per + 3] > 0.5 });

/** One picture → CHANGE numbers, or null without the face's values. */
function momentOf(f) {
  const b = f?.face_blend;
  if (!b || b.length < 52) return null;
  const out = new Float32Array(CHANGE);
  let o = 0;
  for (const [l, r] of BOTH) out[o++] = (b[l] + b[r]) / 2;
  for (const [l, r] of SIDES) out[o++] = b[r] - b[l];
  for (const i of ONE) out[o++] = b[i];
  const face = f.face && f.face.length >= 455 * 3 ? f.face : null, pose = f.pose && f.pose.length >= 25 * 4 ? f.pose : null;
  if (face) {
    const er = at(face, EYE_R, 3), el = at(face, EYE_L, 3), n = at(face, NOSE, 3), c = at(face, CHIN, 3), t = at(face, BROW_TOP, 3), cr = at(face, CHEEK_R, 3), cl = at(face, CHEEK_L, 3);
    out[o] = Math.atan2(el.y - er.y, el.x - er.x); // roll
    out[o + 1] = 2 * ((n.x - cr.x) / ((cl.x - cr.x) || 1) - 0.5); // yaw
    out[o + 2] = 2 * ((n.y - t.y) / ((c.y - t.y) || 1) - 0.55); // pitch
  }
  const sl = pose && at(pose, SHOULDER_L, 4), sr = pose && at(pose, SHOULDER_R, 4);
  const width = sl && sr ? Math.hypot(sl.x - sr.x, sl.y - sr.y) : 0, mid = width > 1e-4 ? { x: (sl.x + sr.x) / 2, y: (sl.y + sr.y) / 2 } : null;
  if (mid && face) { const n = at(face, NOSE, 3); out[o + 3] = (n.x - mid.x) / width; out[o + 4] = (n.y - mid.y) / width + 0.9; } // the head over the shoulders: nose ≈ 0.9 shoulder widths above their middle
  o += HEAD;
  if (mid) {
    const tilt = Math.atan2(sl.y - sr.y, sl.x - sr.x); out[o] = BODY_WEIGHT * (tilt > Math.PI / 2 ? tilt - Math.PI : tilt < -Math.PI / 2 ? tilt + Math.PI : tilt); // which shoulder is higher, whichever way round
    const hl = at(pose, HIP_L, 4), hr = at(pose, HIP_R, 4);
    if (hl.seen && hr.seen) out[o + 1] = BODY_WEIGHT * (mid.x - (hl.x + hr.x) / 2) / width; // the lean
    [[ELBOW_L, sl], [ELBOW_R, sr]].forEach(([e, s], k) => { const p = at(pose, e, 4); if (p.seen) { out[o + 2 + 2 * k] = BODY_WEIGHT * (p.x - s.x) / width; out[o + 3 + 2 * k] = BODY_WEIGHT * ((p.y - s.y) / width - 0.9); } }); // an elbow hanging ≈ 0.9 shoulder widths under its shoulder
  }
  return out;
}

/** frames: as readLandmarks gives them ({ t, pose, left, right, face, face_blend, … }) → Float32Array(SIZE) or null */
export function mimicVector(frames) {
  const signing = frames.filter((f) => f.left || f.right), pictures = (signing.length && signing.some((f) => f.face_blend) ? signing : frames).map(momentOf).filter(Boolean);
  if (!pictures.length) return null;
  const pick = (m) => { const x = pictures.length === 1 ? 0 : (m * (pictures.length - 1)) / (MOMENTS - 1), lo = Math.floor(x), hi = Math.min(pictures.length - 1, lo + 1), k = x - lo; return pictures[lo].map((v, j) => v * (1 - k) + pictures[hi][j] * k); }; // between two pictures: in between
  const moments = Array.from({ length: MOMENTS }, (_, m) => pick(m));
  const mean = new Float32Array(CHANGE);
  for (let j = 0; j < CHANGE; j++) mean[j] = moments.reduce((n, m) => n + m[j], 0) / MOMENTS;
  const out = new Float32Array(SIZE), slots = PER - CHANGE;
  for (let m = 0; m < MOMENTS; m++) {
    for (let j = 0; j < CHANGE; j++) out[m * PER + j] = moments[m][j] - mean[j]; // how it changes
    for (let s = 0; s < slots; s++) { const j = m * slots + s; if (j < CHANGE) out[m * PER + CHANGE + s] = MEAN * (mean[j] - (j < FACE ? REST : 0)); } // the held face, once, spread over the moments' free slots; a face value counted from REST, so the numbers lie around zero (vectors.js bits)
  }
  let len = 0;
  for (const x of out) len += x * x;
  len = Math.sqrt(len) || 1;
  for (let i = 0; i < SIZE; i++) out[i] /= len;
  return out;
}
