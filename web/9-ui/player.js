// player.js — an earlier take of the line in the take window (17.11.): shown, played, moved through, part by part.
//
// Purpose:   a take of the line may be a whole wavelet, a cut (one part of a wavelet) or a join (several parts, line.js
//            partsOf). This plays what the take really is: each part from its beginning to its end, one after another,
//            and tells the moment inside the take (ms) while it runs, so the timeline in the spread button follows.
//            show() without play = the picture at that moment (moving the timeline by hand). A photo shows as a still.
// Depends:   browser (the #replay video inside the window); line.js (partsOf, locate); media.js through A
// Test:      locate/partsOf in tests/ui.test.mjs; playing needs a browser (checked in Chrome with the test camera).
// Limits:    one take at a time · a part's end is met within one animation frame (≈ 16 ms, at half speed ≈ 8 ms of
//            the take) · a video from far away plays while it comes (27.11., stream.js: its first seconds are here
//            when it was read ahead, as for the next 2 takes of the line; a moment not yet here waits until it has
//            come); a take of this device is not read at all, the browser plays it from the disk (26.11., media.js) ·
//            a new take fades in over the last frame (250 ms).
//            15.12. (user: „Strands beliebig“): a take whose strands are free in time (strands.js) plays by a clock of
//            its own – at every moment the picture in front (nowOf), a gap shows dark – and every take sounds: its
//            sound strands play along, each part at its own moment, put back in step when it drifts (> DRIFT), silent
//            when muted, while it runs slower or faster than it was made, or with the sound arc off.
//            Limits of that: one <audio> per sound strand · in step within ≈ 120 ms (a picture at 60 a second = 17 ms:
//            to check on the phone) · a part from another wavelet begins after its wavelet is here (a halt of a moment).
//            17.12.: what is written at the moment (x-strands.js overAt: the timed words of :x, each further strand's span)
//            stands over the picture, one line each, while it plays and while the timeline is moved by hand.

import { partsOf, locate } from './line.js';
import { nowOf, lengthOf, strandsOf } from './strands.js';
import { overAt } from './x-strands.js';
import { note as debugNote } from './debug.js';
import { nextOf, fadeOver, shown } from './ahead.js';

/** How far a sound or a picture may lie from the clock before it is put back in step (s). */
export const DRIFT = 0.12;
/** 0.05 s of nothing as a sound wavelet: an <audio> played once under a finger may play by itself afterwards (iPhone). */
const SILENCE = 'data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YQAAAAA=';
/** A black picture of 1 × 1 px: without any poster the Android WebView draws its own grey one with a play button. */
export const BLACK = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=';

export function playerOf(A, video) {
  const points = new Map(); // take chain path → { store, path } of its picture or video (the wavelet itself: A.media keeps the last few)
  let cur = null;

  const whereOf = (id) => {
    if (!points.has(id)) {
      if (A.data.guestAt?.[id]) return A.data.guestAt[id]; // a result carried into the window: its wavelet, wherever it lies
      const chain = A.chainAt?.(id) ?? [...(A.index?.tables.chains.values() ?? [])].find((c) => c.from?.path === id);
      const at = chain && A.media.visualOf(chain);
      if (!at) return null;
      points.set(id, at);
    }
    return points.get(id);
  };
  const waveletOf = (id) => { const at = whereOf(id); if (at) A.data.windowPath = at.path; return at ? A.media.playable(at, { soon: true }).catch(() => null) : Promise.resolve(null); }; // windowPath: a far one coming in fills the window's outline (17.12., bloom-work.js) // from far: it starts with its first piece (10.12., as in Similar)
  /** The next takes of the line are read while this one plays (21.11., user; ahead.js). */
  const readNext = (take) => A.media.ahead?.(nextOf(A.st.lines.at(-1)?.takes ?? [], take).flatMap(partsOf).map((p) => whereOf(p.id)).filter(Boolean));
  const ready = () => new Promise((done) => {
    if (video.readyState >= 1) return done();
    const ok = () => { video.removeEventListener('loadedmetadata', ok); video.removeEventListener('error', ok); done(); };
    video.addEventListener('loadedmetadata', ok); video.addEventListener('error', ok);
    setTimeout(ok, 3000);
  });

  // ---------- what a picture part carries, and the picture behind (16.12.) ----------
  /** Both pictures of the moment side by side (the tool 'both' in the full screen, lines-full.js). */
  const both = () => Boolean(A.st?.full && A.st?.both);
  /** A picture as its part says: as far as it shows (soft edge), turned by quarters, its size and spot in the window. */
  function dress(el, hit, { dark = false } = {}) {
    const box = el.parentElement, W = box?.clientWidth ?? 0, H = box?.clientHeight ?? 0, f = hit?.fit ?? null, turn = hit?.turn ?? 0;
    const k = turn % 2 && W && H ? Math.max(W / H, H / W) : 1; // a quarter turn fills the window still
    el.style.transform = hit && (f || turn) && !both() ? `translate(${((f?.x ?? 0) * 100).toFixed(2)}%, ${((f?.y ?? 0) * 100).toFixed(2)}%) scale(${((f?.s ?? 1) * k).toFixed(3)}) rotate(${turn * 90}deg)` : '';
    const level = hit && hit.level < 1 && !both() ? hit.level : 1;
    if (dark) { el.style.filter = level < 1 ? `brightness(${level.toFixed(3)})` : ''; el.style.opacity = ''; } // the one behind goes dark, it never lets the camera through
    else el.style.opacity = level < 1 ? level.toFixed(3) : '';
  }
  /** Does the picture in front let the one behind show: where it is soft, smaller than the window or off its middle, or with both side by side. */
  const letsThrough = (front) => Boolean(both()) || !front || front.level < 1 || Boolean(front.fit && (front.fit.s < 1 || front.fit.x || front.fit.y));
  // ---------- the text over the picture (17.12.) ----------
  let over = null, overSaid = '';
  /** What is written at the moment t of the take, over the picture; nothing written = the layer hidden. */
  function overText(take, t) {
    const lines = take ? overAt(take, t) : [], said = lines.join('\n');
    if (said === overSaid) return;
    overSaid = said;
    if (!over && !said) return;
    if (!over) { over = document.createElement('div'); over.id = 'over'; over.setAttribute('aria-live', 'polite'); video.parentElement.appendChild(over); }
    over.replaceChildren(...lines.map((l) => Object.assign(document.createElement('p'), { textContent: l })));
    over.hidden = !said;
  }
  let under = null; // the <video> under the one in front: the picture behind, or the dark
  const us = { file: null, key: '', busy: false };
  const underEl = () => {
    if (!under) {
      under = document.createElement('video');
      under.id = 'under'; under.className = 'free'; under.muted = true; under.hidden = true;
      under.setAttribute('playsinline', ''); under.disableRemotePlayback = true; under.poster = BLACK;
      video.parentElement.insertBefore(under, video);
    }
    return under;
  };
  const underOff = () => { if (under) { under.hidden = true; if (!under.paused) under.pause(); } video.classList.remove('free'); video.style.transform = ''; video.style.opacity = ''; video.parentElement?.classList.remove('both'); };
  /** The layer under the front picture at this moment: the picture behind (hit) at its own moment, or only the dark. */
  async function behind(me, hit, playing) {
    const u = underEl();
    u.hidden = false;
    video.parentElement.classList.toggle('both', Boolean(both()));
    if (!hit) { if (!u.paused) u.pause(); if (us.file) { u.removeAttribute('src'); u.poster = BLACK; u.load(); us.file = null; us.key = ''; } u.style.transform = ''; u.style.filter = ''; return; }
    dress(u, hit, { dark: true });
    if (us.file !== hit.id) {
      if (us.busy) return;
      us.busy = true;
      const f = await waveletOf(hit.id).catch(() => null);
      us.busy = false;
      if (cur !== me || !f) return;
      if (f.picture) { u.removeAttribute('src'); u.poster = f.url; u.load(); } else { u.poster = BLACK; u.src = f.url; }
      us.file = hit.id; us.key = '';
      u.addEventListener('loadedmetadata', () => { if (cur === me) { try { u.currentTime = hit.at / 1000; us.key = `${hit.i}.${hit.j}`; } catch { /* not seekable yet */ } } }, { once: true }); // standing still: it shows its own moment once it is here
    }
    const speed = me.rate * (hit.rate ?? 1), k = `${hit.i}.${hit.j}`;
    if (u.playbackRate !== speed) u.playbackRate = speed;
    if (u.readyState >= 1 && (us.key !== k || Math.abs(u.currentTime * 1000 - hit.at) > DRIFT * 1000 * Math.max(1, speed) * (playing ? 1 : 0.2))) { try { u.currentTime = hit.at / 1000; us.key = k; } catch { /* not seekable yet */ } }
    if (playing) { if (u.paused && u.readyState >= 2) u.play().catch(() => {}); } else if (!u.paused) u.pause();
  }

  // ---------- the sound strands (15.12.) ----------
  const ears = new Map(); // strand → the <audio> that plays its parts
  const earOf = (i) => {
    if (!ears.has(i)) {
      const a = document.createElement('audio');
      a.preload = 'auto';
      a.src = SILENCE; a.play?.()?.catch?.(() => {}); // touched once while a finger is down: an iPhone lets it play by itself after
      ears.set(i, a);
    }
    return ears.get(i);
  };
  const soundAt = (id) => { const chain = A.chainAt?.(id); return chain ? A.media.soundOf?.(chain) ?? null : null; };
  /** Called while the finger that asked for the take is still down: an <audio> for each of its sound strands. */
  const ready4sound = (take, on) => { if (on && A.st?.strands?.a !== false) strandsOf(take).forEach((x, i) => { if (x.kind === 'a') earOf(i); }); };
  /** How loud an <audio> sounds: up to as taken by its volume; louder than taken (16.12., gain up to 2) through a gain of the AudioContext, made the first time it is needed. */
  let ac = null;
  function loud(ear, g) {
    if (g <= 1 && !ear.boost) { ear.volume = g; return; }
    if (!ear.boost) { try { ac ??= new AudioContext(); const n = ac.createGain(); ac.createMediaElementSource(ear).connect(n); n.connect(ac.destination); ear.boost = n; ac.resume?.().catch(() => {}); } catch { ear.volume = Math.min(1, g); return; } }
    ear.volume = 1; ear.boost.gain.value = g;
  }
  /** Every sound stops (the picture stands, or it runs silent). */
  const quiet = () => { for (const a of ears.values()) if (!a.paused) a.pause(); };
  /** The sound of the moment ms inside the take: every sound part there plays from its own moment, the others rest. */
  function sound(me, ms) {
    if (me.muted || me.rate !== 1 || A.st?.strands?.a === false) return quiet();
    const here = new Set();
    for (const h of nowOf(me.take, ms).a) {
      here.add(h.i);
      const url = me.sounds.get(h.id);
      if (url === undefined) { // asked once per wavelet and run
        me.sounds.set(h.id, null);
        const where = soundAt(h.id);
        if (where) A.media.playable(where).then((f) => { if (cur === me && f?.url) me.sounds.set(h.id, f.url); }, () => {});
        continue;
      }
      if (!url) continue;
      const ear = earOf(h.i), want = h.at / 1000;
      loud(ear, Math.max(0, (h.level ?? 1) * (h.gain ?? 1))); // its soft edge: louder as it comes in, quieter as it goes out (15.12.) · how loud the part is (16.12.)
      if (ear.dataset.id !== h.id) { ear.dataset.id = h.id; ear.src = url; }
      if (ear.playbackRate !== (h.rate ?? 1)) ear.playbackRate = h.rate ?? 1; // the part's own tempo (16.12.); the browser keeps its pitch
      if (ear.paused) { try { ear.currentTime = want; } catch { /* not seekable yet */ } ear.play().catch(() => {}); }
      else if (Math.abs(ear.currentTime - want) > DRIFT * Math.max(1, h.rate ?? 1)) { try { ear.currentTime = want; } catch { /* not seekable yet */ } }
    }
    for (const [i, a] of ears) if (!here.has(i) && !a.paused) a.pause();
  }

  /** Back to the live picture. */
  function stop() {
    if (cur) cancelAnimationFrame(cur.raf);
    cur = null;
    quiet();
    underOff();
    overText(null, 0);
    video.classList.remove('gap');
    video.onended = null;
    if (!video.paused) video.pause();
    if (video.dataset.take && video.dataset.take !== 'compare') { video.hidden = true; delete video.dataset.take; }
  }

  /**
   * Show the take at ms. play: it runs from there · rate: speed · onTime(ms): the moment while it runs ·
   * onEnd(): its last part ended. → true if there is a picture to show
   */
  async function show(take, ms = 0, { play = false, rate = 1, onTime = null, onEnd = null, muted = false } = {}) {
    if (take.strands) return showFree(take, ms, { play, rate, onTime, onEnd, muted }); // its strands are free in time: by the clock (15.12.)
    underOff();
    if (cur) cancelAnimationFrame(cur.raf);
    video.classList.remove('gap');
    const open = !(take.ms > 0); // length not known (a guest from Similar): it plays to its own end
    const parts = partsOf(take), where = open ? { i: 0, id: take.id, at: 0, start: 0 } : locate(take, Math.max(0, Math.min(take.ms ?? 0, ms)));
    const me = cur = { take, i: where.i, raf: 0, onTime, onEnd, rate, playing: play, muted, sounds: cur?.take === take ? cur.sounds : new Map() };
    if (!play) quiet(); else if (!open) ready4sound(take, !muted && rate === 1);
    overText(take, ms);
    const still = A.thumbOf?.(take) || A.data.thumbs?.[take.id] || BLACK;
    const release = video.dataset.take !== take.id || video.dataset.file !== where.id ? fadeOver(video) : () => {}; // the last frame fades into the next (21.11.)
    if (video.dataset.take !== take.id) { // another take (20.11.): its small picture at once, while its wavelet is read – never the grey placeholder
      video.poster = still;
      if (video.getAttribute('src')) { video.removeAttribute('src'); delete video.dataset.file; video.load(); }
      video.dataset.take = take.id;
      video.hidden = false;
      video.classList.add('waking'); // its wake soft until the first frame (10.12.): the small picture drawn large is blocky
    }
    const f = await waveletOf(where.id);
    if (cur !== me) { release(); return false; } // another call came meanwhile
    if (!f) { release(); video.classList.remove('waking'); stop(); return false; }
    if (f.picture) { video.removeAttribute('src'); video.poster = f.url; video.dataset.file = ''; video.load(); video.classList.remove('waking'); release(); return true; }
    if (video.dataset.file !== where.id) { video.poster = still; video.src = f.url; video.dataset.file = where.id; await ready(); if (cur !== me) { release(); return false; } }
    video.muted = muted; video.loop = false; video.playbackRate = rate;
    try { video.currentTime = where.at / 1000; } catch { /* not seekable yet */ }
    shown(video).then(() => { release(); if (cur === me) video.classList.remove('waking'); });
    if (!play) { if (!video.paused) video.pause(); return true; }
    video.setAttribute('playsinline', ''); video.disableRemotePlayback = true; // iPhone feeds a coming take only so (stream.js)
    video.play().catch((err) => debugNote({ method: 'play', where: where.id, error: String(err?.message ?? err).slice(0, 200), ms: 0 }));
    readNext(take);
    const step = () => {
      if (cur !== me) return;
      const part = parts[me.i], start = parts.slice(0, me.i).reduce((n, p) => n + (p.to - p.from), 0);
      const t = video.currentTime * 1000;
      const inTake = open ? t : Math.max(0, Math.min(take.ms ?? 0, start + t - part.from));
      me.onTime?.(inTake);
      if (!video.seeking) overText(take, inTake); // while it seeks, its clock still stands at the old moment
      if ((!open && t >= part.to - 8) || video.ended) { // this part is through: the next one, or the end
        if (me.i + 1 < parts.length) { show(take, start + (part.to - part.from) + 1, { play: true, rate, onTime, onEnd, muted }); return; }
        video.pause(); quiet(); me.playing = false; me.onEnd?.(); return;
      }
      if (!open && !video.paused) sound(me, inTake); // its sound strand along with the picture (15.12.)
      me.raf = requestAnimationFrame(step);
    };
    me.raf = requestAnimationFrame(step);
    return true;
  }

  /**
   * A take whose strands are free in time (15.12., strands.js): a clock runs through it, at every moment the window
   * shows the picture in front (nowOf) at its own moment – a gap shows dark – and the sound parts of that moment sound.
   * Without play: the picture of the moment ms (the timeline moved by hand). The same answers as show().
   */
  async function showFree(take, ms = 0, { play = false, rate = 1, onTime = null, onEnd = null, muted = false } = {}) {
    if (cur) cancelAnimationFrame(cur.raf);
    const L = lengthOf(take), from = Math.max(0, Math.min(L, ms));
    const me = cur = { take, raf: 0, onTime, onEnd, rate, playing: play, muted, free: true, seat: 0, now: from, sounds: cur?.take === take ? cur.sounds : new Map() };
    ready4sound(take, play && !muted && rate === 1);
    video.classList.add('free'); // its opacity and form follow the clock frame by frame, with no glide of their own
    if (video.dataset.take !== take.id) { // another take: its small picture at once, never the grey placeholder
      video.poster = A.thumbOf?.(take) || A.data.thumbs?.[take.id] || BLACK;
      if (video.getAttribute('src')) { video.removeAttribute('src'); delete video.dataset.file; video.load(); }
      video.dataset.take = take.id;
      video.hidden = false;
    }
    /** The picture of the moment t into the window: the part in front there, at its own moment. → false when another call came */
    const seat = async (t) => {
      const all = nowOf(take, t), hit = all.v, mine = ++me.seat;
      video.classList.toggle('gap', !hit);
      dress(video, hit); // standing in a soft edge: as far as it shows there · turned, small, off the middle as its part says
      behind(me, letsThrough(hit) ? all.vs[1] ?? null : null, false);
      if (!hit) { if (!video.paused) video.pause(); return true; }
      const f = await waveletOf(hit.id);
      if (cur !== me || me.seat !== mine) return false;
      if (!f) return true; // its wavelet is not here: the others go on
      if (f.picture) { video.removeAttribute('src'); video.poster = f.url; video.dataset.file = ''; video.load(); return true; }
      if (video.dataset.file !== hit.id) { video.src = f.url; video.dataset.file = hit.id; await ready(); if (cur !== me || me.seat !== mine) return false; }
      video.muted = muted; video.loop = false; video.playbackRate = rate * (hit.rate ?? 1); // the part's own tempo (16.12.)
      const at = me.playing ? nowOf(take, me.now).v : hit; // it ran on while the wavelet came
      try { video.currentTime = (at?.id === hit.id ? at.at : hit.at) / 1000; } catch { /* not seekable yet */ }
      if (me.playing) { video.setAttribute('playsinline', ''); video.disableRemotePlayback = true; video.play().catch((err) => debugNote({ method: 'play', where: hit.id, error: String(err?.message ?? err).slice(0, 200), ms: 0 })); }
      else if (!video.paused) video.pause();
      return true;
    };
    const ok = await seat(from);
    if (cur !== me) return false;
    overText(take, from);
    if (!play) { quiet(); return ok; }
    readNext(take);
    const began = performance.now(), key = (h) => (h ? `${h.i}.${h.j}` : '');
    let seated = key(nowOf(take, from).v);
    const step = () => {
      if (cur !== me) return;
      const t = Math.min(L, from + (performance.now() - began) * rate), now = nowOf(take, t);
      me.now = t;
      dress(video, now.v); // a picture's soft edge: out of the dark or of the picture behind, into it
      behind(me, letsThrough(now.v) ? now.vs[1] ?? null : null, true);
      me.onTime?.(t);
      overText(take, t);
      if (t >= L - 1) { video.pause(); quiet(); me.playing = false; me.onEnd?.(); return; }
      if (key(now.v) !== seated) { seated = key(now.v); seat(t); } // another part in front, or a gap
      else if (now.v && video.dataset.file === now.v.id && !video.seeking && video.readyState >= 2) {
        if (video.paused) video.play().catch(() => {});
        else if (Math.abs(video.currentTime * 1000 - now.v.at) > DRIFT * 1000 * Math.max(1, rate * now.v.rate)) { try { video.currentTime = now.v.at / 1000; } catch { /* not seekable yet */ } }
        if (video.playbackRate !== rate * now.v.rate) video.playbackRate = rate * now.v.rate;
      }
      sound(me, t);
      me.raf = requestAnimationFrame(step);
    };
    me.raf = requestAnimationFrame(step);
    return true;
  }

  const pause = () => { if (cur) { cancelAnimationFrame(cur.raf); cur.playing = false; } quiet(); if (!video.paused) video.pause(); if (under && !under.paused) under.pause(); };

  /** For film.js (16.12.): a picture part's wavelet { url, picture } · a sound part's wavelet URL. */
  const sourceOf = (id) => waveletOf(id);
  const soundOf = async (id) => { const w = soundAt(id); return w ? (await A.media.playable(w).catch(() => null))?.url ?? null : null; };

  return { show, stop, pause, sourceOf, soundOf, get playing() { return Boolean(cur?.playing) && (!video.paused || Boolean(cur.free)); }, get take() { return cur?.take ?? null; }, get sounding() { return [...ears.values()].filter((a) => !a.paused).length; }, get loud() { return [...ears.values()].filter((a) => !a.paused).map((a) => a.volume); }, get under() { return under && !under.hidden && us.file ? { file: us.file, at: Math.round(under.currentTime * 1000), paused: under.paused } : null; } }; // playing: a free take also runs through a gap (no picture) · sounding: how many sound strands sound now
}
