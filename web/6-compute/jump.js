// jump.js — jump (06.12., user: „jump“ for body): how a person moves through the room as a vector: across the picture, into the distance, up and down,
//           how arms and legs bend (04.12., user: „wie sich jemand bewegt, so als Person durch den Raum, in die Weite
//           hinein, in der Landschaft hüpfen“).
//
// Purpose:   motion.js knows the hands; this knows the whole body, from the same landmarks (the pose of 33 points in
//            every picture of `:~l`). Per moment (16 over the take) eight numbers:
//              path     where the middle of the hips is, from where it began, in body heights (torso, shoulders to
//                       hips): walking across the picture
//              far      how much smaller or larger the body is than at the start (log): into the distance or nearer
//              bend     knees and elbows (each as the cosine of its angle): walking, jumping, dancing, reaching
//              lean     how the torso leans
//            and over the whole take eight more: how much it bounces up and down and how often (jumping, hopping),
//            how far it went, how fast, how much nearer or farther it got – a jump repeated ten times is seen even
//            when the 16 moments are too few to hold every jump.
// In / out:  jumpVector(frames) → Float32Array(136), length 1, or null (no body in ≥ 4 pictures) · METHOD = 'jump 1'
//            · frames: [{ t, pose: Float32Array(132) }] (as landmarks.js reads them, as holistic.js gives them)
// Test:      tests/compute.test.mjs ("body")
// Limits:    a body = shoulders and hips seen (visibility ≥ 0.3); fewer than 4 such pictures: null · one person (the
//            pose of the one MediaPipe sees) · the camera's own movement counts as the person's (a camera that
//            follows a runner sees her stand still) · measured on made-up bodies only (tests): walking across vs
//            walking away 0.44, walking vs hopping on the point 0.32, the same walk elsewhere and larger 0.99.

export const METHOD = 'jump 1', MOMENTS = 16, PER = 8, SUMMARY = 8, SIZE = MOMENTS * PER + SUMMARY;
const at = (p, i) => ({ x: p[i * 4], y: p[i * 4 + 1], v: p[i * 4] === 0 && p[i * 4 + 1] === 0 ? 0 : p[i * 4 + 3] || 1 }); // a point at 0,0 was not given; visibility 0 otherwise = not reported
const mid = (a, b) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
const cosAt = (a, b, c) => { const u = { x: a.x - b.x, y: a.y - b.y }, w = { x: c.x - b.x, y: c.y - b.y }, d = Math.hypot(u.x, u.y) * Math.hypot(w.x, w.y); return d > 1e-9 ? (u.x * w.x + u.y * w.y) / d : 0; };

/** One picture's body: hips' middle, torso length, the bends, the lean – or null when shoulders and hips are not seen. */
function bodyOf(pose) {
  if (!pose || pose.length < 132) return null;
  const P = (i) => at(pose, i), ls = P(11), rs = P(12), lh = P(23), rh = P(24);
  if (Math.min(ls.v, rs.v, lh.v, rh.v) < 0.3) return null;
  const sh = mid(ls, rs), hip = mid(lh, rh), torso = Math.hypot(sh.x - hip.x, sh.y - hip.y);
  if (torso < 1e-4) return null;
  return {
    hip, torso,
    bend: [cosAt(P(23), P(25), P(27)), cosAt(P(24), P(26), P(28)), cosAt(P(11), P(13), P(15)), cosAt(P(12), P(14), P(16))],
    lean: Math.atan2(sh.x - hip.x, hip.y - sh.y), // upright = 0
  };
}

/** The value of a series at a fraction of its length (linear between its samples). */
const sample = (xs, f) => { const i = f * (xs.length - 1), a = Math.floor(i), b = Math.min(xs.length - 1, a + 1); return xs[a] + (xs[b] - xs[a]) * (i - a); };

export function jumpVector(frames) {
  const seen = [];
  for (const f of frames ?? []) { const b = bodyOf(f.pose); if (b) seen.push({ t: f.t ?? 0, ...b }); }
  if (seen.length < 4) return null;
  const first = seen[0], H = first.torso;
  const px = seen.map((b) => (b.hip.x - first.hip.x) / H), py = seen.map((b) => (b.hip.y - first.hip.y) / H);
  const far = seen.map((b) => Math.log(b.torso / H));
  const bends = [0, 1, 2, 3].map((k) => seen.map((b) => b.bend[k])), lean = seen.map((b) => b.lean);
  const out = new Float32Array(SIZE);
  for (let m = 0; m < MOMENTS; m++) {
    const f = m / (MOMENTS - 1), o = m * PER;
    out[o] = sample(px, f); out[o + 1] = sample(py, f); out[o + 2] = 2 * sample(far, f);
    for (let k = 0; k < 4; k++) out[o + 3 + k] = 0.5 * sample(bends[k], f);
    out[o + 7] = 0.5 * sample(lean, f);
  }
  // over the whole take: bouncing (the hips' height minus its slow course), how often it turns, distance and speed
  const secs = Math.max(0.1, (seen.at(-1).t - first.t) / 1000), slow = py.map((_, i) => { let s = 0, n = 0; for (let j = Math.max(0, i - 4); j <= Math.min(py.length - 1, i + 4); j++) { s += py[j]; n += 1; } return s / n; });
  const bounce = py.map((y, i) => y - slow[i]), energy = Math.sqrt(bounce.reduce((s, b) => s + b * b, 0) / bounce.length);
  let turns = 0;
  for (let i = 1; i < bounce.length; i++) if (Math.sign(bounce[i]) !== Math.sign(bounce[i - 1]) && Math.abs(bounce[i] - bounce[i - 1]) > 0.02) turns += 1;
  let path = 0;
  for (let i = 1; i < seen.length; i++) path += Math.hypot(px[i] - px[i - 1], py[i] - py[i - 1]);
  const o = MOMENTS * PER, k = 4; // the summary weighs as much as about four moments
  out[o] = k * Math.min(1, energy * 4); out[o + 1] = k * Math.min(1, turns / secs / 6); out[o + 2] = k * Math.tanh(path / 4); out[o + 3] = k * Math.tanh(path / secs / 2);
  out[o + 4] = k * Math.tanh(far.at(-1)); out[o + 5] = k * Math.tanh(px.at(-1) / 2); out[o + 6] = k * Math.tanh(py.at(-1) / 2); out[o + 7] = k * Math.tanh((Math.max(...far) - Math.min(...far)) * 2);
  let len = 0;
  for (const x of out) len += x * x;
  len = Math.sqrt(len) || 1;
  for (let i = 0; i < out.length; i++) out[i] /= len;
  return out;
}
