// sending.js — what a take still owes its sharing points: sent in the background, kept until it is there (26.11.).
//
// Purpose:   until 26.11. a take was sent right after it was kept, all at once: every wavelet of it read into memory,
//            written to every (always) sharing point one after another, each take beside the ones before it. Closed
//            in between, or one write failed, the rest waited for the daily copy (up to 24 h). Now every wavelet a
//            sharing point shall get is a job in a list on this device:
//              kept       the list survives closing the app (the caller keeps it: load / save); a job leaves it when
//                         the wavelet is there (or was there already), when its sharing point left the list, or when
//                         the wavelet is no longer on this device
//              order      take by take, the oldest first; inside a take the small wavelets first (context, wake, other
//                         echoes), then sound, then picture, the chain last – so nothing ever points into nothing
//                         at the sharing point (SCHEMA B5: originals first, chain last)
//              lanes      one wavelet at a time per sharing point, at most LANES sharing points at once; a wavelet is read
//                         from the device when its turn comes, not before · each sharing point its own lane (22.12.): one that
//                         stands still for STILL_MS lets the next one go, so a silent one holds only itself
//              pieces     27.11.: a wavelet goes piece by piece (pieces.js): read from the device's disk as far as the
//                         sharing point asks, never whole in memory where the sharing point takes pieces (Nextcloud,
//                         object storage); after a break such a sharing point goes on where it stopped
//              not there  a sharing point that does not answer rests (30 s, doubling to 15 min) and nothing more of
//                         it is tried meanwhile; a wavelet the sharing point will not take (too large, refused) rests
//                         with the rest of its take for PARK_MS, the takes after it go on
//              saving     while the phone saves data only small wavelets go (context, wake, chain of takes without
//                         picture and sound); pictures and sound wait
// Depends:   pieces.js (writePieces); memory.js (ExistsError, MissingError); the device's read is passed in
// Test:      tests/sending.test.mjs
// Limits:    LANES = 2: at most two wavelets on their way at once; in memory of each one piece (8 MiB) where the
//            sharing point takes pieces, the whole wavelet where it does not (any other WebDAV server, an ambered
//            sharing point: up to 256 MiB, in the native app 48 MiB – beyond that the take rests, said in numbers;
//            in the native app with its Base64 ≈ 3.5 × what is in memory, dav-fetch.js) · no hash is summed on
//            the way (≈ 0.2 s per piece on a phone, and nobody asks for it here) · a large wavelet holds its sharing
//            point's lane until it is through: 1 GiB at 8 Mbit/s ≈ 18 min, the takes after it wait that long ·
//            the list: ≈ 200 B per job, at most MAX_JOBS =
//            5,000 (≈ 1,000 takes to one sharing point; beyond that the oldest leave the list and the daily copy
//            of that sharing point catches them up, upkeep.js) · what it costs the line: a take is ≈ 17 Mbit/s
//            (picture 15, sound raw 1.5), so sending as fast as taking needs that much upload per sharing point; at
//            8 Mbit/s a take of 4 s is there after ≈ 9 s, with two sharing points at once after ≈ 18 s.
// EXTEND(W2, take): what is computed in the background (landmarks :~l, mask :~m) becomes jobs of the same list – a
//            job then says what to make instead of where to send (SCHEMA §2 take: also an order, ask-take.js).

import { ExistsError, MissingError } from './memory.js';
import { piecesOf, writePieces, TooLargeError } from './pieces.js';

export const LANES = 2, MAX_JOBS = 5000, REST_MS = 30_000, REST_MAX_MS = 15 * 60_000, PARK_MS = 60 * 60_000;
export const STILL_MS = 4000, SILENT_MS = 60_000, SLOWEST = 16 * 1024; // a lane without a sign of life counts no longer as moving · a write without one is given up: 60 s, and as long as its piece takes at 16 KiB/s

/** A write watched for signs of life: on(bytes) = a piece of so many bytes goes now. silent rejects when nothing came for SILENT_MS and the time that piece may take. */
function stalled() {
  let timer = null, give = () => {};
  const silent = new Promise((_ok, no) => { give = no; });
  silent.catch(() => {}); // raced only while a write runs
  const off = () => clearTimeout(timer);
  return { silent, off, on(bytes) { off(); timer = setTimeout(() => give(new Error(`no answer for ${Math.round(SILENT_MS / 1000)} s`)), SILENT_MS + (bytes / SLOWEST) * 1000); timer.unref?.(); } };
}

/** Where a wavelet stands inside its take: the higher, the later it goes. The chain always last. */
export function weightOf(path) {
  if (/\.chain\.sign$/.test(path)) return 9;
  if (/\.v\.[a-z0-9]+$/.test(path)) return 4;
  if (/\.a\.wav$/.test(path)) return 3;
  if (/\.sign$/.test(path)) return 0;
  return /\.w\.jpg$/.test(path) ? 1 : 2;
}
/** Large = a picture or a sound: waits while the phone saves data. */
export const isLarge = (path) => weightOf(path) === 3 || weightOf(path) === 4;

/** The order jobs of one sharing point go in: take by take as they came, inside a take by weight (stable). */
export function orderOf(jobs) {
  const takes = [...new Set(jobs.map((j) => j.take))];
  return [...jobs].sort((a, b) => takes.indexOf(a.take) - takes.indexOf(b.take) || weightOf(a.path) - weightOf(b.path));
}

/** Is this failure about the wavelet (the sharing point answered and will not take it), not about reaching the sharing point? */
export function aboutWavelet(err) {
  const text = String(err?.message ?? err), code = Number(/: (\d{3})$/.exec(text)?.[1] ?? 0);
  return err instanceof TooLargeError || /too large|only whole/.test(text) || (code >= 400 && code < 500 && ![401, 403, 407, 408, 410, 423, 429].includes(code));
}

/**
 * read(path) → a wavelet of this device: its bytes, the wavelet on the disk (Blob) or its pieces (pieces.js piecesOf) · target(to) → { store, accepts(path) } of a sharing point that is open
 * now, null when it is not open now, undefined when it is no longer in the list · load() → the kept list ·
 * save(list) · allowed() → false while the phone saves data · now() ms · onSent({ to, path, bytes, ms }) ·
 * onFailed({ to, path, error, wavelet }).
 * → { add(jobs), run(), forget(to), waiting }
 */
export function sendingOf({ read, target, load = () => [], save = () => {}, allowed = () => true, now = () => Date.now(), onSent = () => {}, onFailed = () => {}, lanes = LANES, still = STILL_MS }) {
  let jobs = [];
  try { const had = load(); if (Array.isArray(had)) jobs = had.filter((j) => j && j.to && j.path); } catch { /* nothing kept */ }
  const rest = new Map(); // to → { until, tries }: a sharing point that did not answer
  const keepList = () => { try { save(jobs.map(({ to, path, take, parked }) => ({ to, path, take, ...(parked ? { parked } : {}) }))); } catch { /* not kept: the list lives as long as the app */ } };
  const drop = (job) => { jobs = jobs.filter((j) => j !== job); };

  /** New jobs: [{ to, path, take }] (take: what belongs together, the chain's path). The same wavelet to the same sharing point is one job. */
  function add(list) {
    const have = new Set(jobs.map((j) => `${j.to}\n${j.path}`));
    for (const j of list) if (j?.to && j.path && !have.has(`${j.to}\n${j.path}`)) { jobs.push({ to: j.to, path: j.path, take: j.take ?? j.path }); have.add(`${j.to}\n${j.path}`); }
    if (jobs.length > MAX_JOBS) jobs = jobs.slice(jobs.length - MAX_JOBS); // the oldest leave: the sharing point's daily copy catches them up
    keepList();
  }

  /** The next wavelet of a sharing point that may go, or null: parked, or held back while the phone saves data. */
  function nextOf(to) {
    const waits = new Set(); // takes of which a wavelet stays behind in this pass: nothing later of them goes (the chain least of all)
    for (const j of orderOf(jobs.filter((x) => x.to === to))) {
      if (waits.has(j.take)) continue;
      if ((j.parked ?? 0) > now() || (isLarge(j.path) && !allowed())) { waits.add(j.take); continue; }
      return j;
    }
    return null;
  }

  /** Everything of one sharing point that can go now, one wavelet after another. alive(): a sign that it moves. */
  async function lane(to, alive) {
    for (;;) {
      const t = target(to);
      if (t === undefined) { jobs = jobs.filter((j) => j.to !== to); keepList(); return; } // no longer in the list
      if (!t?.store) return; // not open now: tried with the next run
      if ((rest.get(to)?.until ?? 0) > now()) return;
      const job = nextOf(to);
      if (!job) return;
      if (t.accepts && !t.accepts(job.path)) { drop(job); keepList(); continue; } // this sharing point does not take this kind (its description says so)
      const t0 = now();
      let here = null; // what went wrong reading this device (not the sharing point's doing)
      try {
        let from;
        try { from = piecesOf(await read(job.path)); } catch (err) { here = err; throw err; }
        const watch = stalled(); // a server that takes the call and says nothing (22.12.): it rests like one that is not there
        const pieces = { size: from.size, async slice(a, b) { // as far as the sharing point asks: one piece, or the whole wavelet where it takes no pieces
          alive(); watch.on(b - a);
          try { const bytes = await from.slice(a, b); if (bytes.length !== Math.min(b, from.size) - a) throw new Error(`${job.path}: ${bytes.length} bytes read instead of ${Math.min(b, from.size) - a}`); return bytes; } catch (err) { here = err; throw err; }
        } };
        watch.on(0);
        try { await Promise.race([writePieces(t.store, job.path, pieces, { hash: false }), watch.silent]); } catch (err) { if (!(err instanceof ExistsError)) throw err; } finally { watch.off(); } // there already = there
        alive();
        drop(job); keepList();
        rest.delete(to);
        onSent({ to, path: job.path, take: job.take, bytes: from.size, ms: now() - t0 });
      } catch (err) {
        if (here instanceof MissingError || here?.name === 'NotFoundError') { drop(job); keepList(); continue; } // no longer on this device
        const wavelet = Boolean(here) || aboutWavelet(err);
        onFailed({ to, path: job.path, take: job.take, error: String(err?.message ?? err), file: wavelet });
        if (wavelet) { for (const j of jobs) if (j.to === to && j.take === job.take) j.parked = now() + PARK_MS; keepList(); continue; } // this take rests, the next ones go on
        const tries = (rest.get(to)?.tries ?? 0) + 1;
        rest.set(to, { tries, until: now() + Math.min(REST_MAX_MS, REST_MS * 2 ** (tries - 1)) });
        return;
      }
    }
  }

  // Every sharing point has its own lane (22.12.; before, one pass went over all of them, and a sharing point that stayed silent kept the
  // takes of every other one waiting): at most `lanes` of them move at once, and one that stands still for STILL_MS no longer counts.
  const flying = new Map(); // to → { done, moved: when it last showed a sign of life }
  let timer = null;
  function start() {
    clearTimeout(timer); timer = null;
    for (const to of new Set(jobs.map((j) => j.to))) {
      if (flying.has(to)) continue;
      if ([...flying.values()].filter((f) => now() - f.moved < still).length >= lanes) { timer = setTimeout(start, still); return; } // looked at again when a lane ends, or once one of them stands still
      const f = { moved: now() };
      f.done = lane(to, () => { f.moved = now(); }).finally(() => { flying.delete(to); });
      flying.set(to, f);
    }
  }
  /** Send what can go now. A call that comes while a lane runs is heard: its jobs go with it, or with one more pass after it. → Promise (nothing more can go now) */
  async function run() {
    start();
    while (flying.size) { await Promise.race([...flying.values()].map((f) => f.done)); if (jobs.some((j) => !flying.has(j.to) && canGo(j.to))) start(); }
  }
  /** Is this one worth another pass: open, not at rest, and something of it may go? */
  function canGo(to) {
    if ((rest.get(to)?.until ?? 0) > now()) return false;
    const t = target(to);
    return t === undefined || Boolean(t?.store && nextOf(to));
  }

  return {
    add, run,
    /** A sharing point left the list: nothing more goes there. */
    forget(to) { jobs = jobs.filter((j) => j.to !== to); rest.delete(to); keepList(); },
    /** A sharing point is reachable again (online, opened anew): its rest ends. */
    wake(to = null) { if (to == null) rest.clear(); else rest.delete(to); },
    get waiting() { return jobs.map((j) => ({ ...j })); },
    get running() { return flying.size > 0; },
  };
}
