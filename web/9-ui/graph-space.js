// graph-space.js — the graph in space: nodes that pull together along their lines, laid on two or three axes of
//            metadata, turned with the fingers, a hand or a word (28.11., user: "die Lage: nahe bewegen und nach
//            mehrdimensionalen Metadaten, 2 bis 3 Dimensionen – Ort eine, Zeit eine, wer eine, Anfangsbuchstaben;
//            Sortierung nach beliebiger Ordnung, z. B. einer Reihenfolge; Clusterung, Schachtelung; drehbar durch
//            Gesten, mehrere Finger, Audio oder eine Hand, die eine Drehung zeigt").
//
// Purpose:   three coordinates per node in −1 … 1:
//              axes      the first three respects of the graph lie on x (across), y (upright), z (depth); a date always
//                        across. On an axis a node lies where its value stands in that respect's order: letters A → Z,
//                        dates early → late, spots west → east, who by name, a template (a chosen sequence of words,
//                        "Reihenfolge") in the order it was given; the rail's arrow turns the order (backwards)
//              lines     every line pulls its two nodes together, the more the stronger it is (graph-lines.js)
//              room      every two nodes push apart, so none lies on another
//            Each axis pulls with AXIS, the lines with LINE: the metadata say roughly where, the content what lies
//            next to what. The same takes lie the same way every time (fixed start, fixed number of rounds).
//            turn = { yaw, pitch, roll } in degrees: the view's rotation; project() gives screen spots, a size factor
//            by depth (nearer = larger) and the order to draw in (far first).
// In / out:  space(nodes, axes, lines, { rounds }) → [[x, y, z]] · project(points, turn, box) → [{ i, x, y, s, z }]
//            axesOf(nodes, respects, f) → [{ by, at: (node) → −1…1, ticks }] · snap / twistOf for the gestures
// Depends:   nothing
// Test:      tests/ui.test.mjs ("the graph in space …")
// Limits:    O(n²) per round: 40 nodes × 120 rounds ≈ 0.2 million steps (< 5 ms); 300 nodes ≈ 11 million (≈ 60–100 ms on
//            a phone, estimate) – computed once per arrangement, turning only projects (n steps per frame) ·
//            perspective: a node at the back is drawn at 0.7 ×, at the front 1.3 × its size · at most 3 axes.

export const STRETCH = 2.5, AXIS = 0.9, LINE = 0.35, ROOM = 0.012, ROUNDS = 120, DEPTH = 3.2;
export const FACES = [{ yaw: 0, pitch: 0 }, { yaw: -90, pitch: 0 }, { yaw: 0, pitch: 90 }]; // x·y in front, then z·y, then x·z
const rad = (d) => (d * Math.PI) / 180;

/** Where a node lies on one respect's axis: where its key stands in the order of all keys there. */
export function axesOf(nodes, respects, { backwards = () => false, order = () => null } = {}) {
  const list = respects.slice(0, 3);
  const dateFirst = list.findIndex((r) => r.by === 'date');
  if (dateFirst > 0) list.unshift(list.splice(dateFirst, 1)[0]); // a time runs across
  return list.map((r) => {
    const i = respects.indexOf(r), keys = [...new Set(nodes.map((x) => x.keys?.[i]).filter((k) => k != null && k !== '–'))];
    const given = order(r); // a chosen sequence: its own order, the rest after it
    keys.sort((a, b) => {
      const pa = given ? given.indexOf(a) : -1, pb = given ? given.indexOf(b) : -1;
      if (pa >= 0 || pb >= 0) return (pa < 0 ? 1e9 : pa) - (pb < 0 ? 1e9 : pb);
      return a.localeCompare(b, 'de', { numeric: true });
    });
    if (backwards(r)) keys.reverse();
    const rank = new Map(keys.map((k, j) => [k, keys.length > 1 ? (j / (keys.length - 1)) * 2 - 1 : 0]));
    return { by: r.by, index: i, ticks: keys, at: (x) => (x.keys ? rank.get(x.keys[i]) ?? null : null) };
  });
}

/** Three coordinates per node. axes: axesOf · lines: [{ a, b, w }] */
export function space(nodes, axes, lines = [], { rounds = ROUNDS } = {}) {
  const n = nodes.length, want = nodes.map((x) => [0, 1, 2].map((d) => (axes[d] ? axes[d].at(x) : null)));
  let P = nodes.map((_, i) => { const t = i * 2.399963, r = Math.sqrt((i + 0.5) / Math.max(1, n)); return [r * Math.cos(t), r * Math.sin(t), ((i * 0.618034) % 1) * 2 - 1]; });
  P = P.map((p, i) => p.map((v, d) => (want[i][d] ?? v * 0.6)));
  const room = ROOM * Math.max(1, 40 / Math.max(1, n));
  for (let it = 0; it < rounds; it++) {
    const cool = 1 - it / rounds, F = P.map(() => [0, 0, 0]);
    for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) { // room
      const d = [0, 1, 2].map((k) => P[i][k] - P[j][k]), len2 = d[0] ** 2 + d[1] ** 2 + d[2] ** 2 + 1e-4, push = room / len2;
      for (let k = 0; k < 3; k++) { F[i][k] += d[k] * push; F[j][k] -= d[k] * push; }
    }
    for (const l of lines) { // lines pull
      const d = [0, 1, 2].map((k) => P[l.b][k] - P[l.a][k]);
      for (let k = 0; k < 3; k++) { const pull = d[k] * LINE * (0.3 + 0.7 * l.w); F[l.a][k] += pull; F[l.b][k] -= pull; }
    }
    for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) { // axes pull, the rest to the middle a little
      const w = want[i][k];
      F[i][k] += w == null ? -P[i][k] * 0.05 : (w - P[i][k]) * AXIS;
      P[i][k] = Math.max(-1.15, Math.min(1.15, P[i][k] + F[i][k] * 0.35 * cool));
    }
  }
  return P;
}

/** The rotation of a point by turn = { yaw, pitch, roll } (degrees): yaw round y, pitch round x, roll round z. */
export function rotate([x, y, z], { yaw = 0, pitch = 0, roll = 0 } = {}) {
  const [cy, sy, cp, sp, cr, sr] = [Math.cos(rad(yaw)), Math.sin(rad(yaw)), Math.cos(rad(pitch)), Math.sin(rad(pitch)), Math.cos(rad(roll)), Math.sin(rad(roll))];
  let X = x * cy + z * sy, Z = -x * sy + z * cy; // yaw
  let Y = y * cp - Z * sp; Z = y * sp + Z * cp; // pitch
  return [X * cr - Y * sr, X * sr + Y * cr, Z]; // roll
}

/**
 * Screen spots in a box: turned, seen in perspective (nearer = larger), then fitted into the box (minus pad) – one
 * scale for both directions, a flat box stretches the longer one up to STRETCH × – so nothing leaves it however it is turned. → [{ i, x, y, z, s }] far first
 */
export function project(points, turn, box, { pad = 0, fit = null } = {}) {
  const raw = points.map((p, i) => { const [X, Y, Z] = rotate(p, turn), persp = DEPTH / (DEPTH - Z); return { i, X: X * persp, Y: -Y * persp, z: Z, s: Math.max(0.7, Math.min(1.3, persp)) }; });
  const f = fit ?? fitOf(raw, box, pad);
  return raw.map((r) => ({ i: r.i, x: f.cx + (r.X - f.mx) * f.kx, y: f.cy + (r.Y - f.my) * f.ky, z: r.z, s: r.s })).sort((a, b) => a.z - b.z);
}
/** The scale and middle that fit projected points into a box. */
export function fitOf(raw, box, pad = 0) {
  const xs = raw.map((r) => r.X), ys = raw.map((r) => r.Y);
  const x0 = Math.min(...xs, -0.3), x1 = Math.max(...xs, 0.3), y0 = Math.min(...ys, -0.3), y1 = Math.max(...ys, 0.3);
  let kx = Math.max(1, (box.w - 2 * pad) / (x1 - x0)), ky = Math.max(1, (box.h - 2 * pad) / (y1 - y0));
  if (kx > STRETCH * ky) kx = STRETCH * ky; else if (ky > STRETCH * kx) ky = STRETCH * kx; // a flat box: stretched, at most 2.5 ×
  return { kx, ky, mx: (x0 + x1) / 2, my: (y0 + y1) / 2, cx: box.x + box.w / 2, cy: box.y + box.h / 2 };
}

/** The end of an axis on the screen (for its label). → { x, y } */
export const axisEnd = (d, turn, box, pad = 0, fit = null) => project([[0, 1, 2].map((k) => (k === d ? 1.2 : 0))], turn, box, { pad, fit })[0];

/** Swiped: the next face to the front (x·y → z·y → x·z), or back. → turn */
export function snap(turn, step) {
  const near = FACES.reduce((best, f, i) => { const d = Math.abs(((turn.yaw - f.yaw + 540) % 360) - 180) + Math.abs(((turn.pitch - f.pitch + 540) % 360) - 180); return d < best.d ? { i, d } : best; }, { i: 0, d: Infinity }).i;
  const face = FACES[(near + step + FACES.length) % FACES.length];
  return { yaw: face.yaw, pitch: face.pitch, roll: 0 };
}

/** Two fingers turned: by how many degrees, from where they lay at the start (at) to now. */
export function twistOf(at, now) {
  if (at?.length !== 2 || now?.length !== 2) return 0;
  const a0 = Math.atan2(at[1].y - at[0].y, at[1].x - at[0].x), a1 = Math.atan2(now[1].y - now[0].y, now[1].x - now[0].x);
  return ((((a1 - a0) * 180) / Math.PI + 540) % 360) - 180;
}

/** One finger dragged by dx, dy pixels: the turn follows (half a degree per pixel). */
export const dragTurn = (turn, dx, dy) => ({ ...turn, yaw: (turn.yaw ?? 0) + dx * 0.5, pitch: Math.max(-90, Math.min(90, (turn.pitch ?? 0) - dy * 0.5)) });
