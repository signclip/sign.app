// bloom-work.js — what a touch set going, seen where it happens (17.12., user: „Die Gesten sollen direkt dort sichtbar
//                 sein, wo sie ausgeführt werden … so lange wie geladen wird, diese Linie vollständig werden“ · „Index
//                 nachführen, rechnen, senden … an den passenden UI-Stellen, visuell dezent“): a thin stroke along the
//                 element's own outline fills as the work goes on, and is gone a moment after it is done.
//
// Purpose:   bloom (bloom.js) shows what a touch leaves and what the button will do; this shows what the touch set going,
//            at the element where it goes on, until it is done. The grammar of look.css: waiting = dashed and running (how
//            much is still unknown), coming = solid as far as it came, done = whole for a moment, then gone, failed =
//            grey and still, then gone. The colour says whose it is, the stroke's form says it too (colour never alone):
//              write    coral, solid    a take's wavelets written on this device        its card on the line
//              compute  coral, dotted   landmarks and mask, picture by picture          its card on the line
//              send     blue, solid     a take on its way to its sharing points         its card on the line · each card in the menu
//              load     blue, solid     a far take coming in                            the window · the single view · the hello pile
//              read     grey, solid     a sharing point or the tide being looked at     its card · the moon's piles
//              index    grey, solid     the index following what came                   the top edge of Similar
//              welcome  blue, solid     the moon's yes: account, answer, back to her     the pile she goes to
//            Several at one element: the first of ORDER shows – what one waits for first.
// In / out:  workOf({ now, later }) → { set(key, kind, f), step(key, kind, done, total), done(key, kind), fail(key, kind),
//              of(key) → { kind, f, state, tone, dots } | null, running(kind) → [key], on(fn) → off } ·
//            work: the app's one registry (every flow writes into it, the painters read it) ·
//            workPath(d, run) → an SVG path along d (pathLength 100) · workBox(run) → the same around an HTML box
// Keys:      a take = its id (the chain's path; 'saving:<ms>' until it is written) · 'sp:<id>' = a sharing point ·
//            'load:<path>' = a wavelet coming in · 'index' · 'pile:<hello|join|within|quiet>'
// Depends:   nothing.
// Test:      tests/work.test.mjs
// Limits:    one stroke per element · a value moves in STEPS = 50 (2 %), the same value draws nothing anew · done stays
//            HOLD_DONE = 600 ms, failed HOLD_FAIL = 2,400 ms · a value only grows
//            while it runs (a piece read twice never draws it back) · how much is unknown runs dashed as long as the work
//            runs – nothing more is promised than what is known.

export const KINDS = Object.freeze({
  write: { tone: 'own' }, compute: { tone: 'own', dots: true }, send: { tone: 'share' }, load: { tone: 'share' },
  read: { tone: 'rest' }, index: { tone: 'rest' }, welcome: { tone: 'share' },
});
export const ORDER = Object.freeze(['write', 'welcome', 'load', 'compute', 'send', 'read', 'index']);
export const HOLD_DONE = 600, HOLD_FAIL = 2400, STEPS = 50;

const after = (fn, ms) => { const t = setTimeout(fn, ms); t?.unref?.(); return t; }; // a test's process never waits for a fading stroke

export function workOf({ now = () => Date.now(), later = after } = {}) {
  const runs = new Map(); // key → Map(kind → { f, state, at })
  const listeners = new Set();
  const tell = () => { for (const fn of listeners) { try { fn(); } catch { /* a painter that failed draws next time */ } } };
  function put(key, kind, f, state) {
    if (key == null || !KINDS[kind]) return;
    const m = runs.get(key) ?? runs.set(key, new Map()).get(key), had = m.get(kind);
    const v = f == null || !Number.isFinite(f) ? null : Math.round(Math.max(0, Math.min(1, f)) * STEPS) / STEPS; // in steps of 2 %: a take computing 30 pictures a second paints a few times a second, not 30
    const grows = had?.state === 'running' && had.f != null && v != null && state === 'running';
    const run = { f: grows ? Math.max(had.f, v) : v, state, at: now() };
    if (had && had.state === run.state && had.f === run.f) return; // nothing to draw anew
    m.set(kind, run);
    tell();
    if (state === 'running') return;
    later(() => { if (m.get(kind) !== run) return; m.delete(kind); if (!m.size && runs.get(key) === m) runs.delete(key); tell(); }, state === 'done' ? HOLD_DONE : HOLD_FAIL);
  }
  return {
    /** It runs: f = 0…1 as far as it came, null = how much is unknown (dashed, running). */
    set: (key, kind, f = null) => put(key, kind, f, 'running'),
    /** done of total (bytes, wavelets, pictures, steps); total 0 or unknown = running dashed. */
    step: (key, kind, done, total) => put(key, kind, total > 0 ? done / total : null, 'running'),
    /** Done: whole for HOLD_DONE ms, then gone. */
    done: (key, kind) => put(key, kind, 1, 'done'),
    /** Failed: grey and still for HOLD_FAIL ms, as far as it came, then gone. */
    fail: (key, kind) => put(key, kind, runs.get(key)?.get(kind)?.f ?? null, 'failed'),
    /** What one element shows: the first of ORDER that runs there, or null. */
    of(key) {
      const m = runs.get(key);
      const kind = m && ORDER.find((k) => m.has(k));
      if (!kind) return null;
      const r = m.get(kind);
      return { kind, f: r.f, state: r.state, tone: KINDS[kind].tone, dots: Boolean(KINDS[kind].dots) };
    },
    /** The keys where this kind runs now. */
    running: (kind) => [...runs].filter(([, m]) => m.get(kind)?.state === 'running').map(([k]) => k),
    /** Told on every change (the app paints anew, at most every few frames). → off */
    on(fn) { listeners.add(fn); return () => listeners.delete(fn); },
  };
}

/** The app's one registry. */
export const work = workOf();

/** The stroke of a run: its classes and how far it is drawn, on a path whose length counts 100. → { cls, dash } | null */
export function strokeOf(run) {
  if (!run) return null;
  const unknown = run.f == null && run.state === 'running';
  const cls = `work ${run.tone} ${run.state}${run.dots ? ' dots' : ''}${unknown ? ' unknown' : ''}`;
  const f = run.state === 'done' ? 1 : run.f;
  if (f == null) return { cls, dash: null }; // look.css draws it dashed (running, or still when it failed)
  const upTo = Math.round(f * 1000) / 10;
  if (!run.dots) return { cls, dash: `${upTo} 100` };
  const n = Math.round(upTo / 3); // picture by picture: a dot every 3 of 100 as far as it came
  return { cls, dash: `${'0 3 '.repeat(n)}0 200`.trim() };
}

/** The run drawn along d (an SVG path: the window, a card on the line, the top edge of Similar). '' when nothing runs. */
export function workPath(d, run) {
  const s = d ? strokeOf(run) : null;
  return s ? `<path class="${s.cls}" d="${d}" pathLength="100"${s.dash ? ` stroke-dasharray="${s.dash}"` : ''}/>` : '';
}

/** A box's outline from its top middle, clockwise, in 0…100 (an HTML card or pile scales it to itself). */
export const BOX = 'M50 1H81A18 18 0 0 1 99 19V81A18 18 0 0 1 81 99H19A18 18 0 0 1 1 81V19A18 18 0 0 1 19 1Z'; // corners ≈ the cards' and piles' own (16–18 px on 75–112 px)

/** The run around an HTML box (a card, a pile): an SVG laid over its edge. '' when nothing runs. */
export function workBox(run) {
  const p = workPath(BOX, run);
  return p ? `<svg class="work-box" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">${p}</svg>` : '';
}
