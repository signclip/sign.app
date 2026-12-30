// take-flow.js — the take with the devices: camera, recording, pause, photo, keep (←), anew (↓ far), replay.
//
// Purpose:   what the button does to the hardware and the wavelets; the state stays in take-state.js (A.dispatch).
//            The camera opens after the first paint (15.11.: the start is the background with the window, never a bare
//            camera picture). Without a camera (a desktop, a page in a frame) a take still works with the strands that
//            are there: context alone is a take too. Keep = the take onto the line at once (27.11., fix), then saveTake
//            behind it (originals first, chain last): a series is one line in the chain (add-line.js), the next take lays on it.
//            Onboarding: the first take is the name sign (pocket sign.nameSign), the next three the password
//            gestures (sign.passwords); after the third the hello goes to the project's tide (engine.joinProject).
//            The camera after being away (26.11., user: the picture stood still when coming back to the take): the
//            phone takes the camera from an app in the background, the stream then ends or simply stops giving
//            pictures. So the camera is let go when the app is no longer seen (no take running), opened again when
//            it is seen, and checked whenever the window goes back to the live picture: a stream that ended, or that
//            gives no new picture within STILL_MS, is closed and opened anew (liveAgain).
// Depends:   browser; 4-save (save-take, add-line), 5-take (recorder, where), 9-ui (frame, device-keys, chips)
// Test:      the state it drives is tested in tests/ui.test.mjs; the recorder in tests/take.test.mjs; devices on a phone.
// Limits:    one take records at a time; a photo is 1080 × 1080 PNG (lossless); wake 96 × 96 JPEG after 150 ms;
//            a camera that stands still is noticed after STILL_MS = 900 ms, opening it anew takes ≈ 0.3–1 s; back from
//            away it is tried 4 times 400 ms apart and looked at once more after 1.2 s; going away is a pause: what came
//            lies on the line, a tap goes on as the next take of the line.

import { openDevices, startTake, browserTap } from '../5-take/recorder.js';
import { createWhere } from '../5-take/where.js';
import { saveTake } from '../4-save/save-take.js';
import { addLine } from '../4-save/add-line.js';
import { stillOf } from './frame.js';
import { mainLens } from './camera.js';
import { deviceKeys } from './device-keys.js';
import { contextForTake } from './chips.js';
import { leadOf } from '../1-model/context.js';
import { count } from './take-state.js';
import { withContext } from './line.js';
import { addStrand as strandBeside, withTake, lengthOf } from './strands.js';
import { FREE_MS } from './lines-full.js';
import { lineTake, takesBack } from './line-clip.js';

const amberKey = async () => (await deviceKeys().catch(() => null))?.markKnot ?? null;

/** One picture from the live video: the middle square, 1080 × 1080, PNG. → bytes */
async function snapshot(video, side = 1080) {
  const s = Math.min(video.videoWidth, video.videoHeight) || side;
  const c = Object.assign(document.createElement('canvas'), { width: side, height: side });
  c.getContext('2d').drawImage(video, (video.videoWidth - s) / 2, (video.videoHeight - s) / 2, s, s, 0, 0, side, side);
  const blob = await new Promise((done) => c.toBlob(done, 'image/png'));
  return new Uint8Array(await blob.arrayBuffer());
}

export function takeFlow(A) {
  A.amberKey = amberKey; // also for the words from the sound (heard.js)
  const live = document.querySelector('#live');
  const here = createWhere();
  const t = { camera: null, recorder: null, began: 0, wake: null, lineChain: A.st.lines.at(-1)?.chain ?? null }; // the line's chain is kept with the line (20.11.): it survives a restart

  const STILL_MS = 900;
  const alive = (stream) => { const v = stream?.getVideoTracks?.()[0]; return Boolean(v && v.readyState === 'live'); };
  /** Let the camera go (tracks stopped, the window empty). */
  function closeCamera() {
    const s = t.camera;
    t.camera = null;
    try { s?.getTracks().forEach((x) => x.stop()); } catch { /* gone already */ }
    if (live.srcObject === s) live.srcObject = null;
  }
  async function openCamera() {
    if (t.camera && alive(t.camera)) return t.camera;
    if (t.camera) closeCamera(); // it ended while away (the phone took it): a new one
    t.opening ??= (async () => { // once, even when the button is tapped while it opens
      const facing = t.facing ?? A.settings.facing;
      const s = await openDevices(navigator.mediaDevices, { facing }).catch(() => null);
      t.camera = s && await mainLens(s, facing).catch(() => s); // the main lens at 1×, never wide angle (20.11.)
      if (t.camera) {
        live.srcObject = t.camera; live.play?.().catch(() => {});
        const cam = t.camera, track = cam.getVideoTracks()[0];
        if (track) track.onended = () => { if (t.camera === cam && !t.recorder) { closeCamera(); liveAgain(); } }; // taken away: opened again as soon as the app is seen
      }
      t.opening = null;
      return t.camera;
    })();
    return t.opening;
  }
  /** Does the live picture stand still? → true when no new picture came within ms. */
  function still(ms = STILL_MS) {
    return new Promise((done) => {
      let over = false;
      const end = (v) => { if (!over) { over = true; done(v); } };
      const from = live.currentTime;
      if (live.requestVideoFrameCallback) live.requestVideoFrameCallback(() => end(false));
      const poll = setInterval(() => { if (live.currentTime !== from) { clearInterval(poll); end(false); } }, 80);
      setTimeout(() => { clearInterval(poll); end(true); }, ms);
    });
  }
  /**
   * The live picture is wanted again (the app is seen again, the window goes back from an earlier take, a take is
   * about to start): open what was let go, start what was paused, and replace a camera that gives no pictures.
   * Never while a take runs – its stream is not touched. → the stream or null
   */
  let again = null;
  const pauseMs = (ms) => new Promise((r) => setTimeout(r, ms));
  /** Opened again after being away (09.12., user: „wenn App in Background und wieder öffnet ist das takefenster
   *  eingefroren“): right after the app comes back the phone may still hold the camera – tried 4 times, 400 ms apart. */
  async function openAgain() {
    for (let i = 0; i < 4; i += 1) {
      const s = await openCamera();
      if (s || document.visibilityState !== 'visible') return s;
      await pauseMs(400);
    }
    return null;
  }
  function liveAgain() {
    if (document.visibilityState !== 'visible' || t.recorder) return Promise.resolve(t.camera);
    again ??= (async () => {
      try {
        if (!t.camera || !alive(t.camera)) return await openAgain();
        if (live.srcObject !== t.camera) live.srcObject = t.camera;
        if (live.paused) await live.play().catch(() => {});
        if (await still()) { if (t.recorder) return t.camera; closeCamera(); return await openAgain(); }
        return t.camera;
      } finally { again = null; }
    })();
    return again;
  }
  // away = the camera is let go (the phone would take it anyway, and nobody is filmed unseen); back = it comes again.
  // A take running while the app goes away is kept as far as it came (09.12.: back, the window was frozen – the phone had
  // stopped the camera under the recorder); back, the live picture opens anew and the next take starts at once.
  // 09.12. (user: „Geht die App weg kann das als Pause werten und dann daran ansetzen“ · „als wenn die beiden Teile
  // vereinigt werden“): away = a pause. Where the recorder records through a relay (5-take/recorder.js relayOf: Chrome,
  // Android WebView) the take waits, back a new camera goes on in the same wavelet. Elsewhere (Safari) what came goes
  // onto the line and a tap goes on as the next take of the same line, with the same words.
  function away() {
    if (t.goOn || t.swapBack) return void closeCamera();
    if (t.recorder?.relayed) { // one take across the pause (relayOf): the recorder waits, the camera is let go, back it goes on in the same wavelet
      if (A.st.rec === 'recording') { t.recorder.pause(); A.dispatch({ type: 'rec', to: 'paused' }); }
      t.swapBack = true;
      return void closeCamera();
    }
    if (t.recorder || A.st.rec !== 'idle') {
      const words = A.st.context, kept = keep('inner', { auto: true }); // the state is idle at once, the saving follows
      A.dispatch({ type: 'context', text: words }); // the same words go on
      t.goOn = true; A.dispatch({ type: 'rec', to: 'paused' });
      return void Promise.resolve(kept).finally(() => { if (document.visibilityState !== 'visible' && !t.recorder) closeCamera(); });
    }
    closeCamera();
  }
  /** Back to the take that waits across the pause: a new camera, passed into the same recorder. */
  let swapping = null;
  function swapAgain() {
    swapping ??= (async () => {
      try {
        const rec = t.recorder;
        if (!rec || !t.swapBack || document.visibilityState !== 'visible') return;
        const s = await openAgain();
        if (s && t.recorder === rec && rec.swap(s)) t.swapBack = false;
      } finally { swapping = null; }
    })();
    return swapping;
  }
  function back() {
    if (t.swapBack) { swapAgain(); setTimeout(() => { if (t.swapBack) swapAgain(); }, 1200); return; }
    liveAgain();
    setTimeout(() => { if (!t.recorder) liveAgain(); }, 1200); // once more: some phones give the camera back only a moment later
  }
  document.addEventListener('visibilitychange', () => (document.visibilityState === 'visible' ? back() : away()));
  addEventListener('pageshow', () => { back(); });
  globalThis.Capacitor?.Plugins?.App?.addListener?.('pause', () => { away(); }); // the native app goes to the back
  globalThis.Capacitor?.Plugins?.App?.addListener?.('resume', () => { back(); }); // the native app comes to the front

  // One at a time (27.11., user: start by itself, pause, go on and the stillness end together hung): a start and a drop
  // each take a while (camera, recorder) before the state says so – meanwhile calm.js ticks every 100 ms and a finger
  // taps. While one runs, another start or drop gets the same promise; pause, go on and ← wait for it to end.
  let busy = null;
  const once = (fn) => (...args) => busy ?? (busy = Promise.resolve().then(() => fn(...args)).finally(() => { busy = null; }));
  const start = once(startNow);
  /**
   * The next take, taken out of the clip's lines (15.12., user: „neue Takes … dazu“ · „Takes strands laufen wie in der Line
   * durch“): it is taken in the large window like every take; kept, it lies at the end of that line – however long the
   * line lay still (line.js SERIES_GAP_MS counts here no longer) – and the lines fill the screen again, the whole line in
   * them, the mark where the new take begins. Dropped (↓): the lines again, as they were.
   * back: { by, zoom, line, at, ms } – how the lines lay (gestures-take.js takeAfter).
   */
  function startAfter(back) { t.backTo = back; return start(); }
  function linesAgain(back, took) {
    if (!back || A.st.rec !== 'idle' || A.st.share) return null; // the next take runs already, or who is open: nothing opens over it
    const n = A.st.lines.length - 1, line = A.st.lines[n];
    if (!line?.takes.length) return null;
    const whole = took || back.line;
    if (whole && A.st.chosenLine !== n) A.dispatch({ type: 'select-line', n });
    A.dispatch({ type: 'at', at: whole ? line.takes.length : Math.min(back.at, line.takes.length - 1) });
    const clip = whole ? lineTake(A.st.lines[n]) : A.st.lines[n].takes[A.st.at], ms = took ? clip.bounds?.at(-2) ?? 0 : back.ms ?? 0;
    A.dispatch({ type: 'wide', spread: 1, ms, zoom: back.zoom, ...(whole ? { line: true } : {}) });
    A.dispatch({ type: 'full', on: true, by: back.by });
    if (ms >= lengthOf(clip) - FREE_MS) { A.player.stop(); return liveAgain(); } // the mark at the end of all: the button free, the window shows the camera
    return A.player.show(clip, ms);
  }
  const anew = once(anewNow);
  async function startNow() {
    if (A.st.rec !== 'idle') return; // already recording (a second start arriving late)
    await liveAgain(); // a camera that went still while away is replaced before the take, not found black afterwards (26.11.)
    await openCamera();
    t.began = Date.now(); t.wake = null; A.data.buttonPic = null;
    if (t.camera) {
      const tap = await browserTap(t.camera).catch(() => null);
      t.recorder = startTake(t.camera, { MediaRecorder, tapAudio: () => tap });
      A.heard?.begin(tap); // the flow sound → context on: Whisper reads it while it runs (26.11.)
      const mine = t.recorder; // kept or dropped within 150 ms: the picture is not this take's any more – the button stays free
      setTimeout(() => stillOf(live).then((b) => { if (t.recorder !== mine) return; t.wake = b; A.data.buttonPic = URL.createObjectURL(new Blob([b], { type: 'image/jpeg' })); A.paint(); }, () => {}), 150);
    }
    here.refresh();
    navigator.vibrate?.(12);
    A.dispatch({ type: 'rec', to: 'recording' });
  }
  const pause = () => { if (busy || !t.recorder) return; t.recorder.pause(); A.dispatch({ type: 'rec', to: 'paused' }); };
  const resume = () => {
    if (busy) return;
    if (!t.recorder && t.goOn) { t.goOn = false; A.dispatch({ type: 'rec', to: 'idle' }); return start(); } // back from away: it goes on as the next take of the line
    if (!t.recorder) return;
    if (t.swapBack) return void swapAgain().then(() => { if (!t.swapBack && t.recorder) { t.recorder.resume(); A.dispatch({ type: 'rec', to: 'recording' }); } });
    t.recorder.resume(); A.dispatch({ type: 'rec', to: 'recording' });
  };

  /** ↓ while recording (26.11.: a little = the video anew, the context stays; far = the context goes too, all = true): the take is dropped, nothing is saved; the button starts fresh. */
  async function anewNow(all = false) {
    if (A.st.rec === 'idle' && !t.recorder) return; // dropped already
    t.goOn = false; t.swapBack = false; // paused by going away: ↓ ends the pause
    A.heard?.cut(); // what was read of it goes too
    if (t.recorder) await t.recorder.stop().catch(() => null);
    t.recorder = null; A.data.buttonPic = null;
    const back = t.backTo; t.backTo = null;
    navigator.vibrate?.(all ? [12, 50, 12, 50, 12] : [12, 50, 12]);
    A.dispatch({ type: 'discard' });
    if (all) A.dispatch({ type: 'clear-context' });
    if (back) linesAgain(back, false); // taken out of the clip's lines: they fill the screen again, as they were
  }

  /**
   * ← while recording or paused: kept. The button is free at once (17.11.): the next tap starts the next take, it no
   * longer pauses a take that is still being written. Takes are saved one after another, in the order they were made.
   * step (26.11.): 'inner' = the innermost of the series goes next (← a little) · 'whole' = the whole gesture (← far).
   */
  let saving = Promise.resolve();
  function keep(step = 'inner', { auto = false } = {}) { // auto: kept by the end without motion (calm.js), not by a hand
    if (busy) return busy.then(() => (A.st.rec !== 'idle' ? keep(step, { auto }) : null)); // still starting: kept once it runs
    if (A.st.rec === 'idle' && !t.recorder) return Promise.resolve(null); // kept already (a second ← arriving late)
    if (!t.recorder && t.goOn) { t.goOn = false; A.dispatch({ type: 'rec', to: 'idle' }); return Promise.resolve(null); } // paused by going away: what came is on the line already
    const rec = t.recorder, began = t.began, wake = t.wake, heard = A.heard?.cut() ?? null; // heard: what Whisper read of it so far
    t.recorder = null; t.swapBack = false;
    navigator.vibrate?.([15, 60, 15]);
    A.dispatch({ type: 'rec', to: 'idle' });
    const fixed = fix(step, began, Date.now() - began, auto);
    const ended = rec ? rec.stop() : Promise.resolve({ video: null, audio: null, lengthMs: Date.now() - began }); // its strands end now, however long the take before is still being written (22.12.: as long as held)
    ended.catch(() => {}); // told by run
    const run = saving.then(async () => {
      const r = await ended;
      const out = await save({ video: r.video, audio: r.audio, lengthMs: r.lengthMs, began, wake, fixed });
      if (fixed.back && out?.take) { await A.reindex?.().catch(() => {}); linesAgain(fixed.back, true); } // taken out of the clip's lines: written, they fill the screen again
      if (heard && r.audio && fixed.strands.a) A.heard.finish(heard, r.audio, out); // the rest of its words, then the echo – the next take need not wait
      A.computed?.after(out); // its landmarks and mask, once nothing records (computed.js)
      A.likeness?.after(out); // its faces (likeness-flow.js)
      return out;
    });
    saving = run.catch(() => {});
    return run;
  }

  /**
   * What a take keeps is fixed the moment it is kept (27.11.): its context, the result it answers, the strands on and
   * taken over – the save runs behind (a second or more over the network) and reads nothing that changed meanwhile.
   * The take lies on the line at once, with the button's picture, and glides out of the button to the left (A.slideIn);
   * the series shows its next word at once, so a take that starts by itself right after never shows the old word.
   * → what save() needs
   */
  function fix(step, began, ms, auto = false) {
    const st = A.st, adding = t.addTo, from = A.data.takeFrom, pic = A.data.buttonPic, back = t.backTo;
    t.addTo = null; t.backTo = null; A.data.takeFrom = null; A.data.buttonPic = null; // the button is free: its picture went with the take
    const fixed = { step, adding, from, back: adding ? null : back, typed: st.context, strands: { ...st.strands }, pending: null,
      context: st.strands.x ? contextForTake(st.context, st.sticky) : '',
      answering: st.similar === 'single' ? A.data.picked ?? (A.data.entries ?? []).find((x) => x.key === st.pick) ?? null : null };
    if (adding) return fixed; // a strand onto a take that lies on the line already: nothing new on it
    fixed.pending = `saving:${began}`;
    if (pic) A.data.thumbs[fixed.pending] = pic;
    A.dispatch({ type: 'kept', take: { id: fixed.pending, ms, t: began, context: fixed.context, kinds: Object.keys(st.strands).filter((k) => st.strands[k]), thumb: pic }, step, onto: Boolean(back) }); // onto: taken out of the clip's lines – onto that line
    const n = A.st.lines.length - 1;
    Object.assign(fixed, { n, first: A.st.lines[n].takes.length === 1, after: A.st.context }); // first of its line: its own chain, else onto the line's (save) · after: the series moved on to
    // a stop on the way (27.11., user): ← left a nesting – the next take has other prefixes – so the start by itself waits
    // for a touch: ((Obst)((Banane) (Apfel))) after Apfel → ((Obst)()) stops (more can be written into it); flat words never stop; the end neither.
    // 28.11. (user): only when the end without motion kept it – kept by a hand (←), the countdown begins at once
    if (auto && A.st.context && leadOf(fixed.context).join('\n') !== leadOf(contextForTake(A.st.context, A.st.sticky)).join('\n')) A.calm?.hold();
    A.slideIn?.();
    return fixed;
  }

  /**
   * One picture, kept at once (21.11.: ← or ↑ on the ready button, instead of the photo dot). Visual strand off: a take
   * of the other strands (its context) without a picture.
   */
  async function photo(step = 'inner') {
    if (!A.st.strands.v) { const began = Date.now(); return save({ lengthMs: 0, began, wake: null, fixed: fix(step, began, 0) }); }
    await openCamera();
    if (!t.camera) return A.shake('button');
    here.refresh(); // a picture has its dune like a take (29.12.)
    const picture = await snapshot(live);
    navigator.vibrate?.(8);
    const small = await stillOf(live).catch(() => null), began = Date.now();
    if (small) A.data.buttonPic = URL.createObjectURL(new Blob([small], { type: 'image/jpeg' })); // it lies on the line at once with its picture
    return save({ picture, lengthMs: 0, began, wake: small, fixed: fix(step, began, 0) });
  }
  /** → while recording or paused (26.11., user): kept, and at once played in the window – the take just made, in the button. */
  async function keepAndPlay() {
    const out = await keep('inner');
    const take = out?.take;
    if (!take) return null;
    const i = A.st.lines.at(-1).takes.findIndex((x) => x.id === take.id);
    if (i >= 0 && A.st.rec === 'idle') A.dispatch({ type: 'at', at: i });
    const back = () => { if (A.st.rec === 'idle' && A.st.lines.at(-1).takes[A.st.at]?.id === take.id) A.dispatch({ type: 'at', at: count(A.st) }); A.paint(); }; // played: ready again for the next
    const onLine = A.st.lines.at(-1).takes[i] ?? take; // as the line holds it (with its parts): what the player knows how to show
    if (!A.chainAt?.(onLine.id)) await A.reindex?.().catch(() => {}); // just written: the player finds its wavelet through the index
    return A.player.show(onLine, 0, { play: true, onEnd: back }).then((ok) => { if (!ok) back(); return ok; }, () => back());
  }

  async function save({ video = null, audio = null, picture = null, lengthMs, began, wake, fixed }) {
    if (fixed.adding) return addStrandSave(fixed.adding, { video, audio, lengthMs, wake });
    const on = fixed.strands, answering = fixed.answering, context = fixed.context;
    // strands taken over from a result (21.11.): each kept by reference, per strand; the text only while it was not changed
    const from = fixed.from;
    const keep = from ? from.kinds.filter((k) => k !== 'x' || fixed.typed === from.text) : [], kept = (k) => keep.includes(k);
    const cell = await here.soon(); // where it was taken: in the chain (o_) and on the line (17.12., the sense rows); waits while the phone still looks (29.12., where.js)
    let saved;
    try {
      saved = await saveTake({ onStep: fixed.pending ? (done, all) => A.work?.step(fixed.pending, 'write', done, all) : null, device: A.device, person: A.person, store: A.store, cell, now: began, lengthMs, context: kept('x') ? '' : context,
        video: on.v && !kept('v') ? video : null, picture: on.v && !kept('v') ? picture : null, audio: on.a && !kept('a') ? audio : null, markKnot: await amberKey(), wake: on.v && video && !kept('v') ? wake : null,
        ...(from && keep.length ? { onto: from.path, ontoStore: from.store, keep } : {}) });
    } catch (err) { // off the line again; a take that runs meanwhile goes on; its word comes back while nothing else changed – to be signed again
      console.warn('save', err);
      if (fixed.pending) A.work?.fail(fixed.pending, 'write');
      if (fixed.pending) A.dispatch({ type: 'unkept', id: fixed.pending });
      if (fixed.pending && A.st.rec === 'idle' && A.st.context === fixed.after) A.dispatch({ type: 'context', text: fixed.typed });
      return A.shake('button');
    }
    const thumb = wake ? URL.createObjectURL(new Blob([wake], { type: 'image/jpeg' })) : null;
    const take = { id: saved.chain.path, ms: lengthMs, t: began, context, kinds: Object.keys(on).filter((k) => on[k]), thumb, dune: cell, who: A.person?.label ?? null };
    if (thumb) A.data.thumbs[take.id] = thumb;
    A.dispatch({ type: 'took', take, replace: fixed.pending }); // where the one kept lies; the button's picture went already (fix)
    A.work?.done(take.id, 'write'); A.work?.done(fixed.pending, 'write'); // written: its card's stroke is whole a moment (it carries its new name, the chain's path); the waiting name goes
    // the series in the chain: the first take of a line is its own chain; the next ones lay onto the line (add-line.js).
    // Saves run one after another, so the line's chain is known (t.lineChain) when the second one gets here.
    if (fixed.first) remember(fixed.n, saved.chain.path);
    else remember(fixed.n, (await addLine({ own: A.store, chainPath: t.lineChain, elements: [{ bytes: await A.store.read(saved.chain.path) }], device: A.device, person: A.person, markKnot: await amberKey() }).catch(() => ({ chain: t.lineChain }))).chain);
    A.keepLines();
    if (answering) await answer(answering, saved.chain.path); // taken in the single view: one's own version, with a reference to that one (21.11.)
    await A.onboardTook(saved.paths, take);
    A.engine?.afterTake(saved.paths).catch(() => {});
    A.reindex();
    return { saved, take };
  }

  /**
   * The open line after a cut or a join (17.11.): a new line on top of its chain, every take by reference — a cut as two
   * parts of one take '(from_to), no wavelet is rewritten (add-line.js). Best effort: the line on the screen stays as it is.
   */
  async function saveLine() {
    const line = A.st.lines.at(-1);
    if (!line?.takes.length || !t.lineChain) return null;
    try {
      const elements = await elementsOf(line);
      if (elements.length > 64) return null;
      remember(A.st.lines.length - 1, (await addLine({ own: A.store, chainPath: t.lineChain, elements, device: A.device, person: A.person, markKnot: await amberKey() })).chain);
      A.reindex();
      return t.lineChain;
    } catch (err) { console.warn('line', err); return null; }
  }
  /** Every take of a line as an element (a cut: its part '(from_to); its strands free in time, 15.12.: each strand with its parts – add-line.js). */
  async function elementsOf(line) {
    const elements = [], read = new Map(), bytesOf = (id) => read.get(id) ?? read.set(id, A.store.read(id)).get(id); // a take chain read once
    for (const take of line.takes) {
      if (take.strands) {
        const strands = [];
        for (const x of take.strands) { const parts = []; for (const p of x.parts) parts.push({ bytes: await bytesOf(p.id), from: p.from, to: p.to, at: p.at }); strands.push({ kind: x.kind, parts }); }
        elements.push({ strands });
        continue;
      }
      for (const p of (take.parts ?? [{ id: take.id, from: 0, to: take.ms, len: take.ms }])) {
        elements.push({ bytes: await bytesOf(p.id), ...(p.from > 0 || p.to < (p.len ?? p.to) ? { part: [p.from, p.to] } : {}) });
      }
    }
    return elements;
  }
  /** The chain of line n now (20.11.): kept on the line itself, so a chosen older line and a restart find it. */
  function remember(n, chain) {
    if (!chain) return;
    if (n === A.st.lines.length - 1) t.lineChain = chain;
    if (A.st.lines[n] && A.st.lines[n].chain !== chain) A.dispatch({ type: 'lines', lines: A.st.lines.map((l, j) => (j === n ? { ...l, chain } : l)) });
    A.keepLines();
  }
  /**
   * The words written now onto every take of line n, or out of them (20.11.): a new line on top of its chain —
   * ((Essen))({:chain.2} {:chain.3}) or -((Essen))(…). A line without a chain yet gets one.
   */
  async function lineWith(n, words, without) {
    const line = A.st.lines[n];
    if (!line?.takes.length || !words.length) return null;
    try {
      const elements = await elementsOf(line);
      if (elements.length > 64) return null;
      const context = words.length === 1 ? `(${words[0]})` : `(${words.map((w) => `(${w})`).join(' ')})`; // the whole group in front: multiplied with every take
      const chainPath = line.chain ?? (n === A.st.lines.length - 1 ? t.lineChain : null);
      const chain = (await addLine({ own: A.store, chainPath, elements, context, without, device: A.device, person: A.person, markKnot: await amberKey() })).chain;
      remember(n, chain);
      A.reindex();
      return chain;
    } catch (err) { console.warn('line context', err); return null; }
  }
  /**
   * An earlier take's context changed afterwards (21.11., user: words deleted, brackets set later): one's own take = a
   * new chain on top of it – the picture and the sound kept by reference, the new context recorded, the old one stays
   * below ({:chain.1}); someone else's take (take.from: its store) = the same, but the new chain is one's own. The line
   * then points to it. edit: { n, i, text }
   */
  async function retext({ n, i, text }) {
    const line = A.st.lines[n], take = line?.takes[i];
    if (!take || (take.parts?.length ?? 0) > 1) return A.shake('context'); // two joined takes: their contexts stay their own
    const guest = A.data.guestAt?.[take.id]; // someone else's take, carried in from Similar: the new chain is one's own, with a reference
    const base = guest?.chainPath ?? take.parts?.[0]?.id ?? take.id, keep = (take.kinds ?? ['v', 'a']).filter((k) => k !== 'x');
    let saved;
    try {
      saved = await saveTake({ device: A.device, person: A.person, store: A.store, now: Date.now(), lengthMs: take.ms ?? 0, context: text,
        onto: base, ontoStore: guest?.chainStore ?? null, keep, markKnot: await amberKey() });
    } catch (err) { console.warn('retext', err); return A.shake('context'); }
    const id = saved.chain.path, next = { ...take, id, context: text, ...(take.parts ? { parts: [{ ...take.parts[0], id }] } : {}) };
    if (A.data.thumbs[take.id]) A.data.thumbs[id] = A.data.thumbs[take.id];
    A.dispatch({ type: 'lines', lines: A.st.lines.map((l, j) => (j === n ? { ...l, takes: l.takes.map((x, k) => (k === i ? next : x)) } : l)) });
    A.keepLines();
    if (n === A.st.lines.length - 1) await saveLine();
    A.reindex();
    return id;
  }
  /**
   * The words written now onto the element shown single, or out of it (26.11., user: as for a chosen line, ← far / ↓ far).
   * Like a changed context (retext): a new chain of mine on top of it, picture and sound by reference, the new context
   * recorded – someone else's take stays as it is (G4b). e: Similar's entry · → the new chain's path, or null
   */
  async function wordsOnElement(e, words, without) {
    const from = e?.chain?.from, store = (A.sources ?? []).find((x) => x.name === from?.store)?.store ?? null;
    if (!store || !from?.path || !words.length) return null;
    const had = (await Promise.resolve(A.media.contextTextOf?.(e.chain)).catch(() => null)) ?? (e.words ?? []).map((w) => `(${w})`).join(' '); // its context as written
    const lines = withContext([{ takes: [{ id: from.path, context: had }] }], 0, words, { without });
    const text = lines[0].takes[0].context;
    if (text === had) return null; // it has them all already / has none of them
    try {
      const saved = await saveTake({ device: A.device, person: A.person, store: A.store, now: Date.now(), lengthMs: e.ms ?? 0, context: text,
        onto: from.path, ontoStore: store, keep: (e.kinds ?? ['v', 'a']).filter((k) => k !== 'x'), markKnot: await amberKey() });
      await Promise.resolve(A.reindex()).catch(() => null); // the new chain is in the index before Similar looks again: the take shows as it is now
      return saved.chain.path;
    } catch (err) { console.warn('element words', err); return null; }
  }
  /**
   * A take taken in the single view (21.11.): a line of one's own with both, the result first – one's own version of
   * it, by reference; the other person's wavelets stay where they are. → the line's chain (↑ then sends it to her)
   */
  /**
   * Results of Similar laid into my line (16.12., user: „Ich kann ja in Sharingpoints spezifisch auswählen · Entwickle wie dann
   * aus similar einbinden“): chosen there by sharing point, date, dune, letters – each becomes a take of mine at the end of my
   * line: a chain of my own on top of it, its picture and sound by reference, its context as it is written; the other's wavelets
   * stay where they are (as retext). entries: Similar's entries · → how many lie in the line now
   */
  async function intoLine(entries) {
    const n = A.st.lines.length - 1;
    if (A.st.lines[n]?.guest) A.similar.dropGuest();
    const made = [];
    // its length as its wavelet is named ('t(… 0_4978)), its kinds as its chain names them (as Similar's guest line)
    const msOf = (e) => e.ms ?? (() => { const m = /'t\([^)]*?(\d+)_(\d+)\)/.exec(e.at?.path ?? e.chain?.from?.path ?? ''); return m ? Number(m[2]) - Number(m[1]) : 0; })();
    const kindsOf = (e) => e.kinds ?? (e.chain ? [...new Set([...e.chain.defs.values()].map((d) => d.kind).filter((k) => ['v', 'a', 'x'].includes(k)))] : ['v']);
    for (const e0 of entries) {
      const e = { ...e0, ms: msOf(e0), kinds: kindsOf(e0) };
      const from = e?.chain?.from, store = (A.sources ?? []).find((x) => x.name === from?.store)?.store ?? null;
      if (!store || !from?.path) continue;
      const context = (await Promise.resolve(A.media.contextTextOf?.(e.chain)).catch(() => null)) ?? (e.words ?? []).map((w) => `(${w})`).join(' ');
      try {
        const saved = await saveTake({ device: A.device, person: A.person, store: A.store, now: Date.now(), lengthMs: e.ms ?? 0, context,
          onto: from.path, ontoStore: store, keep: (e.kinds ?? ['v', 'a']).filter((k) => k !== 'x'), markKnot: await amberKey() });
        const id = saved.chain.path;
        if (e.thumb) A.data.thumbs[id] = e.thumb;
        made.push({ id, ms: e.ms ?? 0, t: Date.now(), context, kinds: e.kinds ?? ['v', 'a', 'x'], dune: e.dune ?? null, who: e.person || null }); // where it was taken, who is in it: theirs (17.12.)
      } catch (err) { console.warn('into line', err); }
    }
    if (!made.length) { A.shake('button'); return 0; }
    const last = A.st.lines.length - 1, lines = A.st.lines.map((l, j) => (j === last ? { ...l, takes: [...l.takes, ...made] } : l));
    navigator.vibrate?.([12, 40, 12]);
    A.dispatch({ type: 'lines', lines });
    A.dispatch({ type: 'at', at: lines[last].takes.length });
    A.keepLines();
    await saveLine();
    A.reindex();
    return made.length;
  }
  /**
   * The film written out (film.js; 16.12., „kept as a take of its own too, beside handing it out“): one wavelet, picture
   * and sound in it as they came (4-save/import-take.js) – a take of mine at the end of the line, where I am now, with
   * the words of what it shows. → the take on the line, or null
   */
  async function filmIntoLine({ blob, ms, name, context = '' }) {
    const { importTake } = await import('../4-save/import-take.js');
    here.refresh();
    const cell = await here.soon(), now = Date.now();
    let r;
    try {
      r = await importTake({ device: A.device, person: A.person, store: A.store, markKnot: await amberKey(), now, files: [{ data: new Uint8Array(await blob.arrayBuffer()), name, type: blob.type || 'video/mp4' }], context, lengthMs: ms, cell });
    } catch (err) { console.warn('film into line', err); return null; }
    const take = { id: r.chain.path, ms, t: now, context, kinds: ['v'], dune: cell, who: A.person?.label ?? null };
    const last = A.st.lines.length - 1, lines = A.st.lines.map((l, j) => (j === last ? { ...l, takes: [...l.takes, take] } : l));
    A.dispatch({ type: 'lines', lines });
    A.keepLines();
    await saveLine();
    A.engine?.afterTake(r.paths).catch(() => {});
    A.reindex();
    return take;
  }
  /** An older line tapped in the fan (22.11., user): it comes to the button; a change then writes a new line on top of it. */
  function showLine(n) {
    const line = A.st.lines[n];
    if (!line) return null;
    A.data.fan = false; A.data.fanShift = null; // the rows are counted anew next time: this line is the open one now
    A.dispatch({ type: 'show-line', n });
    t.lineChain = line.chain ?? null;
    navigator.vibrate?.(10);
    return A.paint();
  }
  /** ↑ with the take in the button (21.11.): that take goes over – its own chain, or a line of mine pointing to a guest. */
  async function shareTake() {
    const take = A.st.lines.at(-1)?.takes[A.st.at];
    if (!take) return null;
    const g = A.data.guestAt?.[take.id];
    try {
      if (g?.chainPath) { const line = await addLine({ own: A.store, elements: [{ bytes: await g.chainStore.read(g.chainPath) }], device: A.device, person: A.person, markKnot: await amberKey() }); A.data.shareChain = line.chain; }
      else if (take.strands) { const line = await addLine({ own: A.store, elements: await elementsOf({ takes: [take] }), device: A.device, person: A.person, markKnot: await amberKey() }); A.data.shareChain = line.chain; } // its strands free in time (15.12.): a line of its own that says how they lie
      else A.data.shareChain = take.parts?.[0]?.id ?? take.id;
      A.reindex();
      return A.data.shareChain;
    } catch (err) { console.warn('share take', err); return null; }
  }
  /** ↑ with an element shown single (21.11.): a line of mine pointing to it; her name offered. */
  async function shareElement(e) {
    if (await A.pass?.ask(e)) return 'asked'; // not hers to pass on: a request to the author instead (21.11.)
    const from = e.chain?.from, store = (A.sources ?? []).find((x) => x.name === from?.store)?.store ?? null;
    if (!store || !from?.path) return null;
    try {
      const line = await addLine({ own: A.store, elements: [{ bytes: await store.read(from.path) }], device: A.device, person: A.person, markKnot: await amberKey() });
      A.data.shareChain = line.chain; A.data.suggest = e.person || null;
      A.reindex();
      return line.chain;
    } catch (err) { console.warn('share element', err); return null; }
  }
  async function answer(e, mine) {
    const from = e.chain?.from; // { store: the sharing point's name, path } (3-index)
    try {
      const store = (A.sources ?? []).find((x) => x.name === from?.store)?.store ?? null, path = from?.path;
      if (!store || !path) return null;
      const line = await addLine({ own: A.store, elements: [{ bytes: await store.read(path) }, { bytes: await A.store.read(mine) }], device: A.device, person: A.person, markKnot: await amberKey() });
      A.data.shareChain = line.chain; A.data.suggest = e.person || null;
      A.reindex();
      return line.chain;
    } catch (err) { console.warn('answer', err); return null; }
  }
  /**
   * A strand of the result shown single, its arc dragged into the take window (21.11., user): the next take keeps it
   * by reference – the text comes into the row to check (changed = one's own text) – and records the rest.
   */
  function takeStrand(e, kind) {
    const f = e?.chain?.from, src = (A.sources ?? []).find((x) => x.name === f?.store);
    if (!src || !f?.path) return A.shake('window');
    const from = A.data.takeFrom?.path === f.path ? A.data.takeFrom : { store: src.store, path: f.path, kinds: [], text: null };
    if (!from.kinds.includes(kind)) from.kinds.push(kind);
    if (kind === 'x' && e.words?.length) { from.text = `(${e.words.map((w) => `(${w})`).join(' ')})`; A.dispatch({ type: 'context', text: from.text }); }
    A.data.takeFrom = from;
    navigator.vibrate?.(12);
    return A.paint();
  }
  /**
   * A strand of the earlier take in the button (21.11.): its arc tapped → the next take records only that, onto this take.
   * The take has it already (10.12., user: „renew visuell“): it is taken anew – a new chain on top, the new strand instead
   * of the old one, the others by reference; the old wavelets stay (nautilus). Two joined takes: each keeps its own.
   */
  function addStrand(kind, beside = null) {
    const n = A.st.lines.length - 1, i = A.st.at, whole = Boolean(A.st.wideLine && beside), take = whole ? lineTake(A.st.lines[n]) : A.st.lines[n]?.takes[i]; // the whole line in the clip (15.12., line-clip.js): beside all of it
    if (!take || !['v', 'a'].includes(kind)) return false;
    // the clip open (15.12., user: „Strands ergänzen“): that strand is taken from the mark on and lies beside what is there –
    // a further strand of the take, a take of its own in the chain; a sound taken so sees the take's picture run from the mark
    if (beside) {
      t.addTo = { n, i, kind, beside: true, at: Math.max(0, beside.at ?? 0), line: whole, full: A.st.full ? A.st.fullBy ?? 'time' : null, zoom: A.st.wideZoom ?? 1 }; // full: the lines filled the screen – they do again when it is kept
      navigator.vibrate?.(10);
      start().then(() => { if (kind === 'a' && t.addTo?.beside && A.st.rec === 'recording') A.player.show(take, t.addTo.at, { play: true, muted: true }); });
      return true;
    }
    const renew = (take.kinds ?? []).includes(kind);
    if (renew && (take.parts?.length ?? 0) > 1) return false;
    t.addTo = { n, i, kind, renew };
    navigator.vibrate?.(renew ? [10, 40, 10] : 10);
    start();
    return true;
  }
  async function addStrandSave(add, { video, audio, lengthMs, wake = null }) {
    if (add.beside && add.line) { // beside the whole line (15.12.): the new strand is a take of its own; every take of the line names of it what lies in its span
      A.player.stop();
      const line = A.st.lines[add.n];
      if (!line) return null;
      let own;
      try {
        own = await saveTake({ device: A.device, person: A.person, store: A.store, cell: await here.soon(), now: Date.now(), lengthMs, video: add.kind === 'v' ? video : null, audio: add.kind === 'a' ? audio : null,
          wake: add.kind === 'v' && video ? wake : null, markKnot: await amberKey() });
      } catch (err) { console.warn('strand beside the line', err); return A.shake('button'); }
      const part = own.chain.path, clip = lineTake(A.st.lines[add.n] ?? line);
      if (add.kind === 'v' && wake) A.data.thumbs[part] = URL.createObjectURL(new Blob([wake], { type: 'image/jpeg' }));
      const next = strandBeside(clip, add.kind, { id: part, from: 0, to: lengthMs, len: lengthMs }, add.at);
      if (next === clip) return A.shake('button');
      const takes = takesBack(A.st.lines[add.n], next);
      A.dispatch({ type: 'lines', lines: A.st.lines.map((l, j) => (j === add.n ? { ...l, takes } : l)) });
      A.dispatch({ type: 'at', at: takes.length }); // the button free: the line lies whole in the clip
      A.dispatch({ type: 'wide', spread: 1, ms: add.at, line: true, zoom: add.zoom });
      if (add.full) A.dispatch({ type: 'full', on: true, by: add.full });
      A.keepLines();
      await A.reindex?.();
      if (add.n === A.st.lines.length - 1 && !A.st.lines[add.n].guest) await saveLine();
      A.player.show(lineTake(A.st.lines[add.n]), add.at);
      return part;
    }
    const take = A.st.lines[add.n]?.takes[add.i];
    if (!take) return null;
    if (add.beside) { // beside what is there (15.12.): the new strand is a take of its own; the take in the button names it from the mark on
      A.player.stop();
      let own;
      try {
        own = await saveTake({ device: A.device, person: A.person, store: A.store, cell: await here.soon(), now: Date.now(), lengthMs, video: add.kind === 'v' ? video : null, audio: add.kind === 'a' ? audio : null,
          wake: add.kind === 'v' && video ? wake : null, markKnot: await amberKey() });
      } catch (err) { console.warn('strand beside', err); return A.shake('button'); }
      const part = own.chain.path, now = A.st.lines[add.n]?.takes[add.i] ?? take;
      if (add.kind === 'v' && wake) A.data.thumbs[part] = URL.createObjectURL(new Blob([wake], { type: 'image/jpeg' }));
      const next = strandBeside(now, add.kind, { id: part, from: 0, to: lengthMs, len: lengthMs }, add.at);
      if (next === now) return A.shake('button'); // nothing came of it (no length)
      A.dispatch({ type: 'lines', lines: withTake(A.st.lines, add.n, add.i, next) });
      A.dispatch({ type: 'at', at: add.i });
      A.dispatch({ type: 'wide', spread: 1, ms: Math.min(add.at, next.ms ?? add.at), zoom: add.zoom }); // the clip open again where it was taken from
      if (add.full) A.dispatch({ type: 'full', on: true, by: add.full }); // its lines filled the screen: they do again
      A.keepLines();
      await A.reindex?.(); // the new take's chain is in the index: the player finds its wavelet
      if (add.n === A.st.lines.length - 1 && !A.st.lines[add.n].guest) await saveLine();
      A.showAt(false);
      return part;
    }
    const guest = A.data.guestAt?.[take.id], base = guest?.chainPath ?? take.parts?.[0]?.id ?? take.id;
    const keep = add.renew ? (take.kinds ?? []).filter((k) => k !== add.kind) : take.kinds ?? []; // renewed: the old strand is not kept by reference
    const alone = add.renew && !keep.some((k) => k !== 'x'); // the renewed strand is the take's only one in time: its length is the new one
    const ms = alone ? lengthMs : take.ms || lengthMs;
    let saved;
    try {
      saved = await saveTake({ device: A.device, person: A.person, store: A.store, now: Date.now(), lengthMs: ms, video: add.kind === 'v' ? video : null, audio: add.kind === 'a' ? audio : null,
        wake: add.kind === 'v' && video ? wake : null, onto: base, ontoStore: guest?.chainStore ?? null, keep, markKnot: await amberKey() });
    } catch (err) { console.warn('add strand', err); return A.shake('button'); }
    const id = saved.chain.path, next = { ...take, id, ms, kinds: [...new Set([...(take.kinds ?? []), add.kind])], ...(take.parts ? { parts: [{ ...take.parts[0], id, ...(alone ? { from: 0, to: ms, len: ms } : {}) }] } : {}) };
    if (add.kind === 'v' && wake) A.data.thumbs[id] = URL.createObjectURL(new Blob([wake], { type: 'image/jpeg' })); // the new picture's wake
    else if (A.data.thumbs[take.id]) A.data.thumbs[id] = A.data.thumbs[take.id];
    A.dispatch({ type: 'lines', lines: A.st.lines.map((l, j) => (j === add.n ? { ...l, takes: l.takes.map((x, k) => (k === add.i ? next : x)) } : l)) });
    A.dispatch({ type: 'at', at: add.i });
    A.keepLines();
    if (add.n === A.st.lines.length - 1 && !A.st.lines[add.n].guest) await saveLine();
    A.reindex();
    return id;
  }
  /**
   * The series written in the row, kept as a template (21.11.): ↑ on the row = shared. A chain whose line is its
   * context and one empty take – waiting for takes (SCHEMA _( ) empty = waits). → path
   */
  async function saveTemplate(context) {
    if (!context) return null;
    const saved = await saveTake({ device: A.device, person: A.person, store: A.store, now: Date.now(), lengthMs: 0, context, markKnot: await amberKey(), waiting: true });
    A.data.shareChain = saved.chain.path;
    A.reindex();
    return saved.chain.path;
  }
  /** The chosen line's chain (↑ shares its make-up); one without a chain yet gets one first. → path or null */
  async function chosenChain() {
    const n = A.st.chosenLine, line = n == null ? null : A.st.lines[n];
    if (!line?.takes.length) return null;
    const have = line.chain ?? (n === A.st.lines.length - 1 ? t.lineChain : null);
    if (have) return have;
    try {
      const elements = await elementsOf(line);
      const chain = (await addLine({ own: A.store, elements, device: A.device, person: A.person, markKnot: await amberKey() })).chain;
      remember(n, chain);
      return chain;
    } catch { return null; }
  }

  /** The chain of the line in force (↑ on the button shares it). */
  const lastChain = async () => A.data.shareChain ?? (await chosenChain()) ?? t.lineChain; // what was just made to share (a search, an answer, a template), else a chosen line (20.11.)

  return { intoLine, filmIntoLine, get busy() { return Boolean(busy); }, settled: () => Promise.resolve(busy), /* a start or a drop on its way is through (22.12., the button let go while the camera opens) */ here: () => here.now?.() ?? null, herePoint: () => here.point?.() ?? null, hereAgain: () => here.refresh?.(), saveLine, lineWith, retext, addStrand, takeStrand, shareTake, shareElement, showLine, saveTemplate, setCamera: (stream, facing) => { t.camera = stream; if (facing) t.facing = facing; }, openCamera, liveAgain, start, startAfter, pause, resume, keep, keepAndPlay, anew, photo, wordsOnElement, lastChain, get camera() { return t.camera; } };
}
