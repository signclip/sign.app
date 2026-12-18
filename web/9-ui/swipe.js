// swipe.js — what a finger did, from raw pointer points (no DOM, time passed in): tap, double tap, hold, swipe,
// drag and pinch. One finger = start point + direction (15.11., "Anfangsort plus Geste wohin"); two fingers = spread
// or squeeze around their middle.
//
// Purpose:   the same classifier for the take, Similar and the sharing menu, so a gesture means the same everywhere.
//            Each event carries the role where the finger started (data-role of the element under it).
//              tap     < TAP_PX moved, < HOLD_MS          double   two taps < DOUBLE_MS apart on the same role
//              hold    still for HOLD_MS (once)           drag     every move of one finger after it left TAP_PX
//              swipe   at the end, ≥ SWIPE_PX: dir 'up' | 'down' | 'left' | 'right', dist px, far = beyond FAR of
//                      the way to the screen edge in that direction (↓ a little = context away, ↓ far = take anew)
//              pinch   two fingers: scale (1 = start), centre, the roles under both; phase 'move' | 'end';
//                      fx / fy = how much further apart across / up-down than at the start, angle = how steep they
//                      lay at the start (0 side by side … 90 one above the other) – the window's form (20.11.)
//              release a hold lifted where it was held (it never moved)
//              cancel  the fingers were taken away (the system took the touch, the page went away): every gesture in
//                      flight lets go, nothing it began counts
//            Held, then moved (17.12., review): it ends as any move ends – 'swipe' or 'drag-end' – with held: true. Until
//            17.12. it ended as 'release', which no move knew: the lagoon's marking line stayed, the line stayed pulled
//            aside, a strand moved in the lines and a carried card in the sharing menu went on with the next touch.
// Depends:   nothing
// Test:      tests/ui.test.mjs · tests/touch.test.mjs (how a touch ends)
// Limits:    two fingers at most (a third is ignored); a double tap delays nothing: the first tap is reported at
//            once, the second comes as 'double' instead of a second 'tap'.

export const TAP_PX = 10, SWIPE_PX = 28, HOLD_MS = 450, DOUBLE_MS = 320, FAR = 0.45;

/**
 * A pinch in steps (17.12., review): scale = a pinch's scale (against where the fingers came down), from = its scale at the
 * last step taken. → +1 when they went `ratio` further apart than there, −1 when `ratio` closer, else 0: one step per
 * 25 % however many moves it took (the sharing menu counted every move's whole scale again until 17.12.).
 */
export const stepOf = (scale, from = 1, ratio = 1.25) => (scale / from >= ratio ? 1 : scale / from <= 1 / ratio ? -1 : 0);

/** Where a finger went from where it came down: the main direction, how far along it, and far = past FAR of the room to that edge. */
function wayOf(size, f, x, y) {
  const dx = x - f.x0, dy = y - f.y0;
  const dir = Math.abs(dx) > Math.abs(dy) ? (dx < 0 ? 'left' : 'right') : (dy < 0 ? 'up' : 'down');
  const room = { up: f.y0, down: size.h - f.y0, left: f.x0, right: size.w - f.x0 }[dir] || 1;
  const along = dir === 'up' || dir === 'down' ? Math.abs(dy) : Math.abs(dx);
  return { dir, along, far: along / room >= FAR };
}

/** The pinch between two fingers a, b (with their points at the pinch's start in p). */
function pinchOf(p, a, b, phase) {
  const x0 = Math.abs(p.at[0].x - p.at[1].x), y0 = Math.abs(p.at[0].y - p.at[1].y);
  const ratio = (now, then) => (then < 24 ? 1 : Math.max(0.2, now / then)); // too close in that direction to say
  return { type: 'pinch', phase, scale: Math.hypot(a.x - b.x, a.y - b.y) / p.d0, centre: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }, roles: p.roles, at: p.at, now: [{ x: a.x, y: a.y }, { x: b.x, y: b.y }], // at: where the two fingers went down (20.11.: free space or the take), now: where they are
    fx: ratio(Math.abs(a.x - b.x), x0), fy: ratio(Math.abs(a.y - b.y), y0), angle: (Math.atan2(y0, x0) * 180) / Math.PI };
}

export class Swipe {
  constructor({ w = 390, h = 844 } = {}) { this.size = { w, h }; this.fingers = new Map(); this.lastTap = null; this.pinch = null; }

  resize(w, h) { this.size = { w, h }; }

  /** A finger comes down. → [event] */
  down(id, x, y, t, role) {
    if (this.fingers.size >= 2) return [];
    this.fingers.set(id, { x0: x, y0: y, x, y, t0: t, role, moved: false, held: false });
    if (this.fingers.size === 2) {
      const [a, b] = [...this.fingers.values()];
      for (const f of [a, b]) f.moved = true; // no tap, no swipe from a pinch
      this.pinch = { d0: Math.hypot(a.x - b.x, a.y - b.y) || 1, roles: [a.role, b.role], at: [{ x: a.x, y: a.y }, { x: b.x, y: b.y }], ids: [...this.fingers.keys()] };
      return [];
    }
    return [];
  }

  /** A finger moves. → [event] */
  move(id, x, y, t) {
    const f = this.fingers.get(id);
    if (!f) return [];
    f.x = x; f.y = y;
    if (this.pinch && this.fingers.size === 2) {
      const [a, b] = this.pinch.ids.map((k) => this.fingers.get(k));
      return [pinchOf(this.pinch, a, b, 'move')];
    }
    if (!f.moved && Math.hypot(x - f.x0, y - f.y0) >= TAP_PX) f.moved = true;
    return f.moved && !this.pinch ? [{ type: 'drag', role: f.role, dx: x - f.x0, dy: y - f.y0, x, y, t, held: f.held }] : []; // held: it was held before it moved (02.12., an area marked on the map)
  }

  /** Called by a timer while fingers are down: a still finger becomes a hold, once. → [event] */
  tick(t) {
    const out = [];
    for (const f of this.fingers.values()) if (!f.moved && !f.held && !this.pinch && t - f.t0 >= HOLD_MS) { f.held = true; out.push({ type: 'hold', role: f.role, x: f.x, y: f.y }); }
    return out;
  }

  /** A finger lifts. → [event] */
  up(id, x, y, t) {
    const f = this.fingers.get(id);
    if (!f) return [];
    f.x = x; f.y = y;
    this.fingers.delete(id);
    if (this.pinch) {
      const out = [];
      if (this.fingers.size === 1) {
        const o = [...this.fingers.values()][0], gone = { x, y };
        const [a, b] = this.pinch.ids[0] === id ? [gone, o] : [o, gone];
        out.push(pinchOf(this.pinch, a, b, 'end'));
      }
      if (!this.fingers.size) this.pinch = null;
      return out;
    }
    if (f.held && !f.moved) return [{ type: 'release', role: f.role }];
    const dx = x - f.x0, dy = y - f.y0, dist = Math.hypot(dx, dy), held = f.held ? { held: true } : {};
    if (dist < TAP_PX && !f.moved) {
      const last = this.lastTap;
      if (last && last.role === f.role && t - last.t < DOUBLE_MS) { this.lastTap = null; return [{ type: 'double', role: f.role, x, y }]; }
      this.lastTap = { role: f.role, t };
      return [{ type: 'tap', role: f.role, x, y }];
    }
    if (dist < SWIPE_PX) return [{ type: 'drag-end', role: f.role, dx, dy, ...held }];
    const w = wayOf(this.size, f, x, y);
    return [{ type: 'swipe', role: f.role, dir: w.dir, dist: w.along, far: w.far, dx, dy, ...held }];
  }

  /** While a finger is down and has gone a swipe's way (≥ SWIPE_PX): which way, how far, far yet? (bloom.js shows it before the finger lifts) → { dir, along, far, x0, y0 } or null */
  reach(id) {
    const f = this.fingers.get(id);
    if (!f || this.pinch || Math.hypot(f.x - f.x0, f.y - f.y0) < SWIPE_PX) return null;
    const w = wayOf(this.size, f, f.x, f.y);
    return { dir: w.dir, along: w.along, far: w.far, x0: f.x0, y0: f.y0 };
  }

  /** All fingers gone without an up (the browser took them). → [{ type: 'cancel' }] when any was down: what they began lets go. */
  cancel() {
    const was = this.fingers.size > 0 || this.pinch != null;
    this.fingers.clear(); this.pinch = null;
    return was ? [{ type: 'cancel' }] : [];
  }
}
