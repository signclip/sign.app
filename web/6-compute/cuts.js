// cuts.js — how a video is cut, as a vector: its shots, how long they last, and what the picture does between two
//           frames – a cut, a zoom in or out, a pan or a swipe to a side, a blur, and in which order (04.12., user:
//           „wie das Video geschnitten ist, welche Abfolgen, wie in das Video zoomen, Schnitte, zur Seite wischen, Blur“).
//
// Purpose:   social media videos are known by their cutting as much as by what they show. From small grey pictures
//            (48 × 27, ≈ 10 a second) each step from one picture to the next is one of:
//              cut      the picture is another (no shift and no zoom explains it)
//              zoom     the next picture is this one larger (in) or smaller (out), about its middle
//              pan      the next picture is this one shifted (a swipe is a fast pan: its size is kept in `by`)
//              blur     the picture is far less sharp than the shot usually is
//              still    nothing of these
//            The vector (52 numbers): how long the shots are (6 bins: < ½, ½–1, 1–2, 2–4, 4–8, > 8 s), cuts per 10 s,
//            the share of each step kind (9), and which kind of shot follows which (6 × 6: still, sideways, upwards,
//            in, out, blurred) – the order of a video's moves.
// In / out:  stepOf(a, b, w, h) → { kind, by } · editsOf(grays, { w, h, fps }) → { steps, shots, vector } ·
//            cutsVector(grays, opts) → Float32Array(52) | null · graysOf(blob, { fps, most }) → { grays, w, h, fps }
//            (browser: 6-compute/frames.js) · METHOD = 'cuts 1'
// Test:      tests/compute.test.mjs ("cuts")
// Limits:    ≥ 4 pictures, else null · ≤ 600 pictures (most): a longer video is read at fewer pictures a second
//            (10 min ≈ 1 a second – then cuts are found, fast moves are not) · shifts up to 4 of 48 points and zooms
//            of 2, 4 and 8 % per picture are tried; a slower zoom adds up over the shot as still · a cross-fade is
//            read as a short blur or a cut · measured on made-up pictures only (tests).

export const METHOD = 'cuts 1', W = 48, H = 27, SIZE = 52, FPS = 10, MOST = 600;
const KINDS = ['still', 'cut', 'left', 'right', 'up', 'down', 'in', 'out', 'blur'];
const SHOTS = ['still', 'side', 'vertical', 'in', 'out', 'blur'];
const CUT = 0.11;

/** Mean absolute difference of b against a shifted by (dx, dy) – over the part both cover. */
function shiftErr(a, b, w, h, dx, dy) {
  let s = 0, n = 0;
  for (let y = Math.max(0, -dy); y < Math.min(h, h - dy); y++) for (let x = Math.max(0, -dx); x < Math.min(w, w - dx); x++) { s += Math.abs(a[y * w + x] - b[(y + dy) * w + x + dx]); n += 1; }
  return n ? s / n : 1;
}

/** Mean absolute difference of b against a scaled by k about the middle (k > 1: b shows a larger, a zoom in). */
function zoomErr(a, b, w, h, k) {
  let s = 0, n = 0;
  const cx = (w - 1) / 2, cy = (h - 1) / 2;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const fx = cx + (x - cx) / k, fy = cy + (y - cy) / k, x0 = Math.floor(fx), y0 = Math.floor(fy), u = fx - x0, t = fy - y0;
    if (x0 < 0 || y0 < 0 || x0 + 1 >= w || y0 + 1 >= h) continue;
    const i = y0 * w + x0, va = a[i] * (1 - u) * (1 - t) + a[i + 1] * u * (1 - t) + a[i + w] * (1 - u) * t + a[i + w + 1] * u * t; // between the four points
    s += Math.abs(va - b[y * w + x]); n += 1;
  }
  return n ? s / n : 1;
}

/** How sharp a picture is: the mean size of its second differences (a blurred picture has small ones). */
export function sharpness(g, w, h) {
  let s = 0, n = 0;
  for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) { const i = y * w + x; s += Math.abs(4 * g[i] - g[i - 1] - g[i + 1] - g[i - w] - g[i + w]); n += 1; }
  return n ? s / n : 0;
}

/** One step from picture a to picture b. → { kind (KINDS), by } */
export function stepOf(a, b, w = W, h = H) {
  const same = shiftErr(a, b, w, h, 0, 0);
  if (same < 0.012) return { kind: 'still', by: 0 };
  let best = { err: same, kind: 'still', by: 0 };
  for (let dy = -4; dy <= 4; dy++) for (let dx = -4; dx <= 4; dx++) {
    if (!dx && !dy) continue;
    const e = shiftErr(a, b, w, h, dx, dy) + 0.002 * Math.hypot(dx, dy); // a little against shifting for nothing
    if (e < best.err) best = { err: e, kind: Math.abs(dx) >= Math.abs(dy) ? (dx < 0 ? 'left' : 'right') : (dy < 0 ? 'up' : 'down'), by: Math.hypot(dx, dy) };
  }
  for (const k of [0.92, 0.96, 0.98, 1.02, 1.04, 1.08]) {
    const e = zoomErr(a, b, w, h, k) + 0.002;
    if (e < best.err) best = { err: e, kind: k > 1 ? 'in' : 'out', by: k };
  }
  if (best.err > CUT && same > CUT) return { kind: 'cut', by: same };
  if (best.err > 0.85 * same) return { kind: same > 0.05 ? 'cut' : 'still', by: same }; // nothing explains it better than the picture as it is
  return { kind: best.kind, by: best.by };
}

/** All steps and shots of a video's grey pictures, and its vector. */
export function editsOf(grays, { w = W, h = H, fps = FPS } = {}) {
  if (!grays || grays.length < 4) return null;
  const sharp = grays.map((g) => sharpness(g, w, h)), steps = [];
  for (let i = 1; i < grays.length; i++) steps.push(stepOf(grays[i - 1], grays[i], w, h));
  // a picture far less sharp than its shot's middle is blurred
  const shots = [];
  let begin = 0;
  const close = (end) => {
    const seg = steps.slice(begin, end), s = sharp.slice(begin, end + 1).slice().sort((x, y) => x - y), typical = s[Math.floor(s.length * 0.75)] || 0;
    for (let i = begin; i < end; i++) if (steps[i].kind === 'still' && typical > 0 && sharp[i + 1] < 0.45 * typical) steps[i] = { kind: 'blur', by: sharp[i + 1] / typical };
    const count = (ks) => seg.filter((x) => ks.includes(x.kind)).length, len = Math.max(1, end - begin);
    const kinds = [['side', count(['left', 'right'])], ['vertical', count(['up', 'down'])], ['in', count(['in'])], ['out', count(['out'])], ['blur', count(['blur'])]].sort((x, y) => y[1] - x[1]);
    shots.push({ from: begin / fps, secs: (end - begin + 1) / fps, kind: kinds[0][1] >= 0.25 * len ? kinds[0][0] : 'still' });
  };
  for (let i = 0; i < steps.length; i++) if (steps[i].kind === 'cut') { close(i); begin = i + 1; }
  close(steps.length);
  const v = new Float32Array(SIZE), bins = [0.5, 1, 2, 4, 8];
  for (const s of shots) v[bins.findIndex((b) => s.secs < b) >= 0 ? bins.findIndex((b) => s.secs < b) : 5] += 1 / shots.length;
  const secs = grays.length / fps, cuts = steps.filter((s) => s.kind === 'cut').length;
  v[6] = Math.tanh((cuts / secs) * 10 / 10);
  for (const s of steps) {
    const k = KINDS.indexOf(s.kind);
    if (k >= 0) v[7 + k] += 1 / steps.length;
  }
  for (let i = 1; i < shots.length; i++) v[16 + SHOTS.indexOf(shots[i - 1].kind) * 6 + SHOTS.indexOf(shots[i].kind)] += 1 / (shots.length - 1);
  let len = 0;
  for (const x of v) len += x * x;
  len = Math.sqrt(len) || 1;
  for (let i = 0; i < v.length; i++) v[i] /= len;
  return { steps, shots, vector: v };
}

export const cutsVector = (grays, opts) => editsOf(grays, opts)?.vector ?? null;

/** A video's small grey pictures (browser): ≈ fps a second, ≤ most in all, W × H. */
export async function graysOf(blob, { fps = FPS, most = MOST, doc = globalThis.document } = {}) {
  const { framesOf } = await import('./frames.js');
  const canvas = new OffscreenCanvas(W, H), ctx = canvas.getContext('2d', { willReadFrequently: true }), grays = [];
  let rate = fps, last = 0;
  for await (const f of framesOf(blob, { fps, most, doc })) {
    ctx.drawImage(f.image, 0, 0, W, H); f.image.close?.();
    const px = ctx.getImageData(0, 0, W, H).data, g = new Float32Array(W * H);
    for (let i = 0; i < g.length; i++) g[i] = (0.299 * px[i * 4] + 0.587 * px[i * 4 + 1] + 0.114 * px[i * 4 + 2]) / 255;
    grays.push(g);
    if (grays.length === 2) rate = 1000 / Math.max(1, f.t - last);
    last = f.t;
  }
  return { grays, w: W, h: H, fps: rate };
}
