// ask-far.js — sharing points too large to read whole are asked from far, word by word and time by time (29.11., 3-index/shards.js).
//
// Purpose:   a build reads every sharing point whole (buildIndex through its parts). One whose shards say its parts
//            are more than limit('index.parts') (32 MiB ≈ 19,000 takes) is left out of the build: Similar asks it for
//            the words written instead, 0.25 s after the last letter, and what comes is added to the index (seals
//            checked, keys.json first); Similar is drawn again only when something new came. A new build (every few
//            minutes) starts from an empty index: what came from far is put into it again (again()).
//            Without words every take counts (29.11., user: „alle verfügbaren Takes, gegebenenfalls geclustert oder
//            scrollbar, zoombar“): the cloud is bundled by date (similar-zoom.js autoGroup) and a far sharing point's
//            takes are in its bundles as numbers (counts, from its shards.json – nothing else read); a date bundle
//            opened reads that time's takes, PAGE at a time (open); the plane moved to its far edge reads the next.
//              split(sources)        → { near, far }   near = read whole: the own store always, every small one
//              again(index)          → index           with everything that came from far
//              ask(words, { typing })                  once per new set of words, after `every` ms
//              further()             → takes added     the next ones for the same words (in turn, 29.11.)
//              counts(step, f)       → Map(date key → takes not here yet) | null   year · month · day
//              open(key, { count })  → takes added     a year, month or day ('2026', '2026.11', '2026.11.03'); count:
//                                                      only how many per day (a month opened into days)
// In / out:  askFarOf(A, { every, most, far, ask, time, times }) – A: { sources, index, lang, similar }
// Depends:   3-index/shards.js (isFar, askFar, askTime, timesOf), 3-index/index.js (addFiles, learnKeys)
// Test:      tests/ui.test.mjs ("far")
// Limits:    split: one small read per sharing point and 5 min (its shards.json; none there = read whole as before) ·
//            ask: `most` = 24 takes per similar, further() the next 24 when the plane reaches its far edge (every take of a
//            word comes, in turn) · open: PAGE = 39 takes ≈ 100 small
//            reads, 6 at once · counts honour a chosen time span and who; with letters or a spot chosen a far
//            sharing point counts nothing (its takes are not here to look at) · what came is kept while the app runs
//            (≈ 2 KB per take: 10,000 takes ≈ 20 MB).

import { isFar, askFar, askTime, timesOf, whenOf } from '../3-index/shards.js';
import { addFiles, learnKeys } from '../3-index/index.js';

export const PAGE = 39;
const STEPS = { year: 4, month: 7, day: 10 }; // a date key's length at each step

export function askFarOf(A, { every = 250, most = 24, far: isFarOf = isFar, ask: askOf = askFar, time: timeOf = askTime, times: timesOfStore = timesOf } = {}) {
  const far = new Map(); // name → source asked from far
  const came = new Map(); // name → { files: Map(path → file), keys: [texts] }
  const times = new Map(); // name → [{ when, n }] its takes by time (both layers, the larger count of a time)
  const got = new Map(); // name → Map(day → takes of that day that came)
  const opened = new Map(); // name + key → { n, skip } how far a time was read
  let timer = null, last = '', asked = null; // asked: { words, typing, skip, n } the words asked last and how far their takes came

  const into = async (index, name, files, keys) => {
    if (!index || !files.length) return 0;
    await learnKeys(index, keys);
    return (await addFiles(index, name, files)).length;
  };
  const take = async (name, answer) => {
    const c = came.get(name) ?? came.set(name, { files: new Map(), keys: [] }).get(name);
    if (answer.keys?.length) c.keys = answer.keys;
    const fresh = answer.files.filter((f) => !c.files.has(f.path));
    for (const f of fresh) {
      c.files.set(f.path, f);
      if (/\.x\.sign$/.test(f.path)) { const d = whenOf(f.path).slice(0, 10), m = got.get(name) ?? got.set(name, new Map()).get(name); m.set(d, (m.get(d) ?? 0) + 1); }
    }
    return into(A.index, name, fresh, c.keys);
  };

  const api = {
    get names() { return [...far.keys()]; },

    async split(sources = []) {
      const near = [], before = [...far.keys()].join();
      far.clear();
      for (const s of sources) {
        if (s.name === 'own') { near.push(s); continue; } // the LocalStorage of this device: always whole (follow.js follows it)
        let large = false;
        try { large = await isFarOf(s.store); } catch { /* not reachable now: read as before */ }
        if (!large) { near.push(s); continue; }
        far.set(s.name, s);
        try {
          const byWhen = new Map();
          for (const t of await timesOfStore(s.store)) byWhen.set(t.when, Math.max(byWhen.get(t.when) ?? 0, t.n));
          const read = (times.get(s.name) ?? []).filter((t) => t.when.length === 10 && !byWhen.has(t.when)); // days learnt by opening a month stay
          times.set(s.name, [...[...byWhen].map(([when, n]) => ({ when, n })), ...read].filter((t) => !(t.when.length === 7 && read.some((d) => d.when.startsWith(t.when)))));
        } catch { if (!times.has(s.name)) times.set(s.name, []); }
      }
      if ([...far.keys()].join() !== before) last = ''; // another set of far sharing points: the words are asked again
      return { near, far: [...far.values()] };
    },

    async again(index) {
      for (const [name, c] of came) if (far.has(name)) await into(index, name, [...c.files.values()], c.keys);
      return index;
    },

    ask(words = [], { typing = false } = {}) {
      const ws = words.map(String).filter(Boolean);
      if (!far.size || !ws.length) return; // without words: counts and open() instead
      const key = JSON.stringify([ws, typing]);
      if (key === last) return;
      last = key;
      clearTimeout(timer);
      timer = setTimeout(() => { api.now(ws, { typing }).catch(() => {}); }, every);
    },

    /** Similar was closed (app.js, 29.11.: the call was there, the method was not – every closing threw before the screen was painted): what waits to be asked is dropped, the same words are asked anew when it opens again. */
    closed() { clearTimeout(timer); timer = null; last = ''; },

    /** Ask now (ask() waits `every` ms first). → files added to the index */
    async now(words, { typing = false, skip = 0 } = {}) {
      let added = 0, n = 0;
      for (const [name, s] of far) {
        try { const r = await askOf(s.store, words, { typing, most, skip, lang: A.lang ?? 'de' }); n = Math.max(n, r.n ?? 0); added += await take(name, r); } catch { /* the next similar asks again */ }
      }
      asked = { words, typing, skip, n };
      if (added) A.similar?.refresh();
      return added;
    },

    /** The next takes for the words asked last (29.11., user: every take, one after another): the plane at its far edge. → files added */
    further() {
      if (!asked || asked.skip + most >= asked.n) return Promise.resolve(0);
      return api.now(asked.words, { typing: asked.typing, skip: asked.skip + most });
    },
    /** Do the words asked last have takes that have not come yet? */
    moreWords() { return Boolean(asked && asked.skip + most < asked.n); },

    /**
     * The far takes not here yet, per date key at a step (the cloud's bundles add them). f: the filters – a time span
     * narrows, who narrows to the far sharing points chosen, letters or a spot = null (cannot be told without the takes).
     */
    counts(step, f = null) {
      const len = STEPS[step], v = f?.value ?? {};
      if (!len || !far.size || v.initial?.length || v.spot?.length) return null;
      const who = [...(v.sharing ?? []), ...(v.name ?? [])], span = f?.on?.date && v.date ? v.date : null;
      const out = new Map();
      for (const [name, list] of times) {
        if (!far.has(name) || (who.length && !who.includes(name))) continue;
        const have = got.get(name) ?? new Map();
        for (const { when, n } of list) {
          if (when.length < len) continue; // a month counted whole cannot be told by day until it is opened
          if (span) { const [y, m, d] = when.split('.').map(Number), t0 = Date.UTC(y, (m || 1) - 1, d || 1), t1 = d ? t0 + 864e5 : Date.UTC(y, m || 12, 1); if (t1 <= span[0] || t0 > span[1]) continue; }
          const here = [...have].filter(([day]) => day.startsWith(when)).reduce((a, [, k]) => a + k, 0);
          const k = when.slice(0, len), left = Math.max(0, n - here);
          if (left) out.set(k, (out.get(k) ?? 0) + left);
        }
      }
      return out.size ? out : null;
    },

    /**
     * A date bundle opened (or the plane moved to its far edge): the next PAGE of its far takes. count: only how many per day
     * (a month opened into days: its time shard read, no take). → takes added
     */
    async open(key, { count = false } = {}) {
      let added = 0;
      for (const [name, s] of far) {
        const id = `${name}\u001f${key}`, o = opened.get(id) ?? { n: Infinity, skip: 0 };
        if (o.skip >= o.n && !count) continue;
        try {
          const r = await timeOf(s.store, key, { skip: o.skip, most: count ? 0 : PAGE });
          opened.set(id, { n: r.n, skip: o.skip + (count ? 0 : PAGE) });
          if (key.length === 7 && r.days?.size) { // a month read once: its days are known and it no longer counts as a whole month
            const list = (times.get(name) ?? []).filter((t) => t.when !== key);
            for (const [day, n] of r.days) if (!list.some((t) => t.when === day)) list.push({ when: day, n });
            times.set(name, list);
          }
          added += await take(name, r);
        } catch { /* the next opening tries again */ }
      }
      if (added || count) A.similar?.refresh();
      return added;
    },

    /** Has a far sharing point more takes in this time than came? */
    more(key) { return [...far.keys()].some((name) => { const o = opened.get(`${name}\u001f${key}`); return !o || o.skip < o.n; }); },
  };
  return api;
}
