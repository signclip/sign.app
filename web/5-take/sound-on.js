// sound-on.js — an AudioContext that hears, also on iPhone and iPad (28.11.).
//
// Purpose:   Safari (and Chrome, when the page was not touched yet) makes every new AudioContext "suspended" unless it
//            was made inside a touch. Sign makes them without one: the tap of a take's sound (recorder.js), "is
//            something moving or sounding" (9-ui/ready.js) and the level at the ring (9-ui/level.js) start when the app
//            opens, and a take may start by itself (countdown). A suspended context gives silence: the take's sound
//            would be empty and "start on sound" would never start. Safari also stops a context ("interrupted") when
//            a call comes or the app goes to the background. So: each context is asked to run now; where it may not
//            yet, it runs at the next touch or key anywhere on the page, or when the app is seen again.
// Depends:   nothing (the document and the context are given; tests give fakes)
// Test:      tests/take.test.mjs ("sound on")
// Limits:    the first touch after the start turns the sound on – what was before it is not heard (a take started by
//            itself before any touch has its picture, its sound begins with the first touch) · ≈ 0 cost: three
//            listeners while a context waits, none after.

const waiting = new Set();
let armed = null;

const running = (ctx) => ctx.state === 'running';

/** Ask every waiting context to run (inside a touch this is allowed); those that run or closed leave the list. */
function wake() {
  for (const ctx of [...waiting]) {
    if (ctx.state === 'closed' || running(ctx)) { waiting.delete(ctx); continue; }
    Promise.resolve(ctx.resume?.()).then(() => { if (running(ctx)) waiting.delete(ctx); disarmIfDone(); }, () => {});
  }
  disarmIfDone();
}

function disarmIfDone() {
  if (waiting.size || !armed) return;
  armed();
  armed = null;
}

function arm(doc) {
  if (armed || !doc?.addEventListener) return;
  const opts = true; // heard first, before any handler of the app can stop it
  const seen = () => { if (!doc.hidden) wake(); };
  for (const type of ['pointerdown', 'touchend', 'keydown']) doc.addEventListener(type, wake, opts);
  doc.addEventListener('visibilitychange', seen);
  armed = () => {
    for (const type of ['pointerdown', 'touchend', 'keydown']) doc.removeEventListener(type, wake, opts);
    doc.removeEventListener('visibilitychange', seen);
  };
}

/**
 * Keep ctx hearing: run it now if the browser lets it, else at the next touch; again after Safari stopped it
 * (a call, the background). → ctx
 */
export function soundOn(ctx, doc = globalThis.document) {
  if (!ctx) return ctx;
  const check = () => {
    if (ctx.state === 'closed') { waiting.delete(ctx); disarmIfDone(); return; }
    if (running(ctx)) return;
    waiting.add(ctx);
    arm(doc);
    Promise.resolve(ctx.resume?.()).then(() => { if (running(ctx)) { waiting.delete(ctx); disarmIfDone(); } }, () => {});
  };
  ctx.addEventListener?.('statechange', check);
  check();
  return ctx;
}

/** How many contexts still wait for a touch (tests, and a hint at the ring one day). */
export const stillSilent = () => waiting.size;
