// lantern.js — sharing points too large to read whole are asked from far, word by word and time by time (29.11., 3-index/atolls.js).
//
// Purpose:   a build reads every sharing point whole (buildIndex through its parts). One whose atolls say its parts
//            are more than limit('index.parts') (32 MiB ≈ 19,000 takes) is left out of the build: Similar asks it for
//            the words written instead, 0.25 s after the last letter, and what comes is added to the index (ambers
//            checked, keys.json first); Similar is drawn again only when something new came. A new build (every few
//            minutes) starts from an empty index: what came from far is put into it again (again()).
//            Without words every take counts (29.11., user: „alle verfügbaren Takes, gegebenenfalls geclustert oder
//            scrollbar, zoombar“): the lagoon is bundled by date (similar-zoom.js autoGroup) and a far sharing point's
//            takes are in its bundles as numbers (counts, from its atolls.json – nothing else read); a date bundle
//            opened reads that time's takes, PAGE at a time (open); the plane moved to its far edge reads the next.
//              split(sources)        → { near, far }   near = read whole: the own store always, every small one
//              again(index)          → index           with everything that came from far
//              ask(words, { typing })                  once per new set of words, after `every` ms
//              further()             → takes added     the next ones for the same words (in turn, 29.11.)
//              counts(step, f)       → Map(date key → takes not here yet) | null   year · month · day
//              peek(keys, few)       → takes added     the newest `few` of these times: a bundle's pictures (22.12.)
//              renew(name)           → true            new takes landed in the tables: counted anew and shown (22.12.)
//              open(key, { count })  → takes added     a year, month or day ('2026', '2026.11', '2026.11.03'); count:
//                                                      only how many per day (a month opened into days)
//            Kept on the device instead of asked from far (30.11., user: „was ist mit dem Index auf dem Gerät“): a
//            sharing point that has no atolls lands in the tables of the SQLite database on this device (≈ 5 KB per
//            take, on storage) instead of the index in memory (≈ 8.6 KB per take, measured) – since 04.12. every one,
//            the small ones too (user: „gerne überall SQL“; limit('index.memory') = 0, app.js keptOf). kept(source)
//            fills it and gives the tables' answers: the same surface, nothing read from the sharing point for an answer.
//              by(what)              → Map(key → takes) how many takes the far sharing points hold per dune (o_…), per
//                                                      person (n_…) or per first letter – from their atolls.json (30.11.)
//              chosen(f)             → takes added     a dune or a person chosen in Similar: the next PAGE of the takes
//                                                      of the far sharing points that lie there or are hers (30.11.,
//                                                      user: the index split by the selections of Similar)
//            Every search shows takes, all of them (04.12., user: „similar dauerhaft, sobald ich etwas suche, … die
//            entsprechenden Takes … anzeigt“): with all, a search does not stop at its first page – words, a dune or a
//            person, a time span, letters each bring their takes page after page in the background, `pause` ms apart,
//            until every one came or the search changed (a new search stops the one before).
//              span(f)               → takes added     a time span chosen without words: its months, page by page
//              letters(f)            → takes added     letters chosen without words: words that begin with them
// In / out:  lanternOf(A, { every, most, all, pause, far, ask, time, times }) – A: { sources, index, lang, similar }
// Depends:   3-index/atolls.js (isFar, lantern, askTime, timesOf), 3-index/index.js (addFiles, learnKeys)
// Test:      tests/ui.test.mjs ("far")
// Limits:    split: one small read per sharing point and 5 min (its atolls.json; none there = read whole as before) ·
//            ask: `most` = 24 takes per similar, further() the next 24 when the plane reaches its far edge (every take of a
//            word comes, in turn) · open: PAGE = 39 takes ≈ 100 small
//            reads, 6 at once · counts honour a chosen time span and who; with letters or a dune chosen a far
//            sharing point counts nothing by date (its takes are not here to look at) – its own counts per dune,
//            person and letter: by() · chosen: PAGE takes per chosen dune or person and call, at most the cells of
//            its atolls.json that lie in the chosen areas · not yet drawn (TODO): the map and the rails do not show
//            by() – a dune only a far sharing point holds cannot be chosen there yet · what came is kept while the app runs
//            (≈ 2 KB per take: 10,000 takes ≈ 20 MB).

import { isFar, lantern, askTime, timesOf, whenOf, bysOf, askBy } from '../3-index/atolls.js';
import { inArea } from './dune-map.js';
import { addFiles, learnKeys } from '../3-index/index.js';

export const PAGE = 39;
const STEPS = { year: 4, month: 7, day: 10 }; // a date key's length at each step

export function lanternOf(A, { every = 250, most = 24, all = false, pause = 150, silent = 600, far: isFarOf = isFar, ask: askOf = lantern, time: timeOf = askTime, times: timesOfStore = timesOf, bys: bysOfStore = bysOf, by: byOf = askBy, kept: keptOf = null } = {}) {
  // who answers for a sharing point (30.11.): its atolls, read from far – or, for one that has none and is too large
  // for this device's memory, the tables in SQLite on this device (3-index/tables.js asks; kept(source) gives them)
  const q = (s) => s.asks ?? { ask: (...a) => askOf(s.store, ...a), time: (...a) => timeOf(s.store, ...a), times: () => timesOfStore(s.store), bys: (what) => bysOfStore(s.store, what), by: (...a) => byOf(s.store, ...a) };
  const kinds = new Map(); // name → { dune: Map(o_ → n), who: Map(n_ → n), letters: Map(letter → n) } from its atolls.json
  const far = new Map(); // name → source asked from far
  const came = new Map(); // name → { files: Map(path → wavelet), keys: [texts] }
  const times = new Map(); // name → [{ when, n }] its takes by time (both layers, the larger count of a time)
  const got = new Map(); // name → Map(day → takes of that day that came)
  const opened = new Map(); // name + key → { n, skip } how far a time was read
  const peeked = new Map(); // name + key → how many takes that time had when its newest were asked for (peek)
  let timer = null, last = '', asked = null; // asked: { words, typing, skip, n } the words asked last and how far their takes came
  const rounds = { words: 0, chosen: 0, span: 0, letters: 0 }; // a new search of a kind stops the one before (04.12.)
  const begun = { chosen: '', span: '', letters: '' }; // all: the search of each kind that runs – Similar asks at every refresh, only a new one starts
  const fresh = (kind, key) => { if (!all) return true; if (begun[kind] === key) return false; begun[kind] = key; return true; };
  /** all: the next page after this one, `pause` ms apart, while `more()` and the round is still this one. */
  const onward = async (kind, my, more, page) => {
    if (!all) return;
    while (my === rounds[kind] && (await more())) {
      await new Promise((go) => setTimeout(go, pause));
      if (my !== rounds[kind]) return;
      await page().catch(() => {});
    }
  };

  const into = async (index, name, wavelets, keys) => {
    if (!index || !wavelets.length) return 0;
    await learnKeys(index, keys);
    return (await addFiles(index, name, wavelets)).length;
  };
  const take = async (name, answer) => {
    const c = came.get(name) ?? came.set(name, { files: new Map(), keys: [] }).get(name);
    if (answer.keys?.length) c.keys = answer.keys;
    const fresh = answer.files.filter((f) => !c.files.has(f.path));
    for (const f of fresh) {
      c.files.set(f.path, f);
      if (/\.x\.sign$/.test(f.path) || f.bare) { const d = whenOf(f.path).slice(0, 10), m = got.get(name) ?? got.set(name, new Map()).get(name); m.set(d, (m.get(d) ?? 0) + 1); } // a take: its context, or its chain when it has none (22.12.)
    }
    return into(A.index, name, fresh, c.keys);
  };

  /** How many takes a far sharing point holds, by time, dune, person and letter: from its atolls, or the tables on this device. */
  async function learn(s) {
    try {
      const byWhen = new Map();
      for (const t of await q(s).times()) byWhen.set(t.when, Math.max(byWhen.get(t.when) ?? 0, t.n));
      const read = (times.get(s.name) ?? []).filter((t) => t.when.length === 10 && !byWhen.has(t.when)); // days learnt by opening a month stay
      times.set(s.name, [...[...byWhen].map(([when, n]) => ({ when, n })), ...read].filter((t) => !(t.when.length === 7 && read.some((d) => d.when.startsWith(t.when)))));
    } catch { if (!times.has(s.name)) times.set(s.name, []); }
    try { kinds.set(s.name, { dune: await q(s).bys('dune'), who: await q(s).bys('who'), letters: await q(s).bys('letters') }); } catch { if (!kinds.has(s.name)) kinds.set(s.name, { dune: new Map(), who: new Map(), letters: new Map() }); }
  }

  let splitting = Promise.resolve();
  const grown = new Set(); // names of those the tables hold that became large enough to have atolls
  /**
   * Which sharing points are read whole, which are asked. Side by side (22.12.): one after another, a sharing point that stayed silent held all
   * behind it. One whose takes the tables on this device hold already answers from them at once, reachable or not; whether it
   * has atolls now, and what came new there, is looked at beside. One that says nothing for `silent` ms joins when it answers.
   */
  async function splitNow(sources) {
    const near = [], before = [...far.keys()].join();
    const large = (one) => Promise.resolve().then(() => isFarOf(one.store)).catch(() => false); // not reachable now: read as before
    const tables = (one, how) => (keptOf ? Promise.resolve().then(() => keptOf(one, how)).catch(() => null) : null); // the tables are not there now: read as before
    const looked = await Promise.all(sources.map(async (one) => {
      if (one.name === 'own') return { s: one, near: true }; // the LocalStorage of this device: always whole (follow.js follows it)
      const here = await tables(one, { fill: false });
      if (here && await Promise.resolve(here.takes?.()).catch(() => 0)) {
        large(one).then((big) => { // what came new there fills the tables, then it is counted and shown (renew)
          if (!big) return tables(one);
          if (!grown.has(one.name)) { grown.add(one.name); A.reindex?.({ all: true }); } // it has atolls since: asked from there from now on
          return null;
        });
        if (!grown.has(one.name)) return { s: { ...one, asks: here } };
      }
      const look = (async () => {
        const big = await large(one), asks = big ? null : await tables(one);
        return big || asks ? { s: asks ? { ...one, asks } : one } : { s: one, near: true };
      })();
      let timer = 0, over = false;
      const late = new Promise((go) => { timer = setTimeout(() => { over = true; go({ s: here ? { ...one, asks: here } : null }); }, silent); });
      look.then(async (r) => { // it answered after the others were shown: it joins them, or – to be read whole – the index is built with it
        if (!over || !A.sources?.some((x) => x.name === one.name)) return;
        if (r.near) return A.reindex?.({ all: true });
        far.set(one.name, r.s); await learn(r.s); A.similar?.refresh();
      }).catch(() => {});
      try { return await Promise.race([look, late]); } finally { clearTimeout(timer); }
    }));
    far.clear();
    await Promise.all(looked.map(async ({ s, near: whole }) => {
      if (!s) return;
      if (whole) { near.push(s); return; }
      far.set(s.name, s);
      await learn(s);
    }));
    if ([...far.keys()].join() !== before) last = ''; // another set of far sharing points: the words are asked again
    return { near, far: [...far.values()] };
  }

  const api = {
    get names() { return [...far.keys()]; },

    /**
     * New takes of a sharing point landed in the tables (22.12.): counted anew and shown – also while its first filling still
     * runs, month by month. Before, every change built the whole index of this device again. → true when it is one asked from far
     */
    async renew(name) {
      const s = far.get(name);
      if (!s) return false;
      const days = (times.get(name) ?? []).filter((t) => t.when.length === 10).length;
      if (days) times.set(name, (times.get(name) ?? []).filter((t) => t.when.length !== 10)); // a month read by day is counted anew: its days come again when it is opened
      await learn(s);
      for (const id of [...opened.keys(), ...peeked.keys()]) if (id.startsWith(`${name}\u001f`)) { opened.delete(id); peeked.delete(id); }
      last = '';
      A.similar?.refresh();
      return true;
    },

    /**
     * The newest takes of these times – a year, month or day, as counts() names them –, up to `most` of every far sharing point (22.12.,
     * user: „lines direkt verfügbar wakes ansehbar“): a bundle by date shows their pictures; before, a bundle of a far one was a
     * number until it was opened. Asked once per time and count. → takes added
     */
    async peek(keys = [], few = 4) {
      const added = await Promise.all([...far].map(async ([name, s]) => {
        let sum = 0;
        for (const key of keys) {
          const n = (times.get(name) ?? []).filter((t) => t.when.startsWith(key) || key.startsWith(t.when)).reduce((a, t) => a + t.n, 0), id = `${name}\u001f${key}`;
          if (!n || peeked.get(id) === n) continue;
          peeked.set(id, n);
          try { sum += await take(name, await q(s).time(key, { most: few })); } catch { peeked.delete(id); }
        }
        return sum;
      }));
      const sum = added.reduce((a, b) => a + b, 0);
      if (sum) A.similar?.refresh();
      return sum;
    },

    /** One after the other (22.12.): two side by side, the older one's sources stood over the newer one's. */
    split: (sources = []) => (splitting = splitting.catch(() => {}).then(() => splitNow(sources))),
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
      const my = ++rounds.words;
      timer = setTimeout(() => { api.now(ws, { typing }).then(() => onward('words', my, async () => api.moreWords(), () => api.further()), () => {}); }, every);
    },

    /** Similar was closed (app.js, 29.11.: the call was there, the method was not – every closing threw before the screen was painted): what waits to be asked is dropped, the same words are asked anew when it opens again. */
    closed() { clearTimeout(timer); timer = null; last = ''; for (const k of Object.keys(rounds)) rounds[k] += 1; for (const k of Object.keys(begun)) begun[k] = ''; },

    /** Ask now (ask() waits `every` ms first). → wavelets added to the index */
    async now(words, { typing = false, skip = 0 } = {}) {
      let added = 0, n = 0;
      for (const [name, s] of far) {
        try { const r = await q(s).ask(words, { typing, most, skip, lang: A.lang ?? 'de' }); n = Math.max(n, r.n ?? 0); added += await take(name, r); } catch { /* the next similar asks again */ }
      }
      asked = { words, typing, skip, n };
      if (added) A.similar?.refresh();
      return added;
    },

    /** The next takes for the words asked last (29.11., user: every take, one after another): the plane at its far edge. → wavelets added */
    further() {
      if (!asked || asked.skip + most >= asked.n) return Promise.resolve(0);
      return api.now(asked.words, { typing: asked.typing, skip: asked.skip + most });
    },
    /** Do the words asked last have takes that have not come yet? */
    moreWords() { return Boolean(asked && asked.skip + most < asked.n); },

    /**
     * The far takes not here yet, per date key at a step (the lagoon's bundles add them). f: the filters – a time span
     * narrows, who narrows to the far sharing points chosen, letters or a dune = null (cannot be told without the takes).
     */
    counts(step, f = null) {
      const len = STEPS[step], v = f?.value ?? {};
      if (!len || !far.size || v.initial?.length || v.dune?.length) return null;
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
     * (a month opened into days: its time atoll read, no take). → takes added
     */
    async open(key, { count = false } = {}) {
      let added = 0;
      for (const [name, s] of far) {
        const id = `${name}\u001f${key}`, o = opened.get(id) ?? { n: Infinity, skip: 0 };
        if (o.skip >= o.n && !count) continue;
        try {
          const r = await q(s).time(key, { skip: o.skip, most: count ? 0 : PAGE });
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

    /** How many takes the far sharing points hold per dune, person or first letter ('dune' | 'who' | 'letters'). → Map(key → takes) */
    by(what) {
      const out = new Map();
      for (const [name, k] of kinds) if (far.has(name)) for (const [key, n] of k[what] ?? []) out.set(key, (out.get(key) ?? 0) + n);
      return out;
    },
    /** The same for one far sharing point (cove, 06.12.: its dunes and its takes as clusters). → Map(key → takes) | null */
    byOf(name, what) { return far.has(name) ? kinds.get(name)?.[what] ?? null : null; },

    /**
     * A dune or a person chosen (f: the filters of Similar): from every far sharing point the next PAGE of the takes
     * that lie in a chosen area (its cells from atolls.json, dune-map.js inArea) or are a chosen person's. Asked once
     * per choice and key; called again with the same choice it brings the next page. → takes added
     */
    async chosen(f) {
      if (!fresh('chosen', JSON.stringify(chosenTodo(f).map((x) => [x[0], x[2], x[3]])))) return 0;
      const my = ++rounds.chosen, added = await chosenPage(f);
      onward('chosen', my, async () => chosenLeft(f), () => chosenPage(f));
      return added;
    },

    /** A time span chosen without words (04.12.): every month of the far sharing points that lies in it, page by page. → takes added */
    async span(f) {
      const keys = spanKeys(f);
      if (!fresh('span', keys.join()) || !keys.length) return 0;
      const my = ++rounds.span, page = async () => { let added = 0; for (const key of keys) if (api.more(key)) added += await api.open(key); return added; };
      const added = await page();
      onward('span', my, async () => keys.some((key) => api.more(key)), page);
      return added;
    },

    /** Letters chosen without words (04.12.): the takes whose words begin with them, page by page. → takes added */
    async letters(f) {
      const ls = f?.on?.initial ? [...new Set((f.value?.initial ?? []).map((l) => String(l).toLowerCase()).filter(Boolean))] : [];
      if (!fresh('letters', ls.join()) || !far.size || !ls.length) return 0;
      const my = ++rounds.letters, page = () => lettersPage(ls);
      const added = await page();
      onward('letters', my, async () => lettersLeft(ls), page);
      return added;
    },

    /** Has a far sharing point more takes in this time than came? */
    more(key) { return [...far.keys()].some((name) => { const o = opened.get(`${name}\u001f${key}`); return !o || o.skip < o.n; }); },
  };

  /** What a choice of dunes and persons asks at each far sharing point: [name, s, what, key]. */
  const chosenTodo = (f) => {
    const v = f?.value ?? {}, areas = f?.on?.dune ? v.dune ?? [] : [], who = [...(f?.on?.sharing ? v.sharing ?? [] : []), ...(f?.on?.name ? v.name ?? [] : [])];
    if (!far.size || (!areas.length && !who.length)) return [];
    const out = [];
    for (const [name, s] of far) {
      const k = kinds.get(name);
      for (const cell of k?.dune.keys() ?? []) if (areas.some((a) => inArea(cell, a))) out.push([name, s, 'dune', cell]);
      for (const n of k?.who.keys() ?? []) if (who.includes(n)) out.push([name, s, 'who', n]);
    }
    return out;
  };
  const left = (id) => { const o = opened.get(id); return !o || o.skip < o.n; };
  const chosenLeft = (f) => chosenTodo(f).some(([name, , what, key]) => left(`${name}\u001f${what}\u001f${key}`));
  async function chosenPage(f) {
      const todo0 = chosenTodo(f);
      if (!todo0.length) return 0;
      let added = 0;
      for (const [name, s] of far) {
        const todo = todo0.filter((t) => t[0] === name).map((t) => [t[2], t[3]]);
        for (const [what, key] of todo) {
          const id = `${name}\u001f${what}\u001f${key}`, o = opened.get(id) ?? { n: Infinity, skip: 0 };
          if (o.skip >= o.n) continue;
          try { const r = await q(s).by(what, key, { skip: o.skip, most: PAGE }); opened.set(id, { n: r.n, skip: o.skip + PAGE }); added += await take(name, r); } catch { /* the next choice tries again */ }
        }
      }
      if (added) A.similar?.refresh();
      return added;
  }

  /** The months (or days, once a month was read by day) of the far sharing points that lie in the chosen time span. */
  const spanKeys = (f) => {
    const span = f?.on?.date && f.value?.date ? f.value.date : null;
    if (!span || !far.size) return [];
    const keys = new Set();
    for (const [name, list] of times) {
      if (!far.has(name)) continue;
      for (const { when } of list) {
        const [y, m, d] = when.split('.').map(Number), t0 = Date.UTC(y, (m || 1) - 1, d || 1), t1 = d ? t0 + 864e5 : Date.UTC(y, m || 12, 1);
        if (t1 > span[0] && t0 <= span[1]) keys.add(when);
      }
    }
    return [...keys].sort().reverse(); // the newest first
  };

  /** One page of the takes whose words begin with these letters, from every far sharing point. */
  async function lettersPage(ls) {
    let added = 0;
    for (const [name, s] of far) for (const l of ls) {
      const id = `${name}\u001fletter\u001f${l}`, o = opened.get(id) ?? { n: Infinity, skip: 0 };
      if (o.skip >= o.n) continue;
      try { const r = await q(s).ask([l], { typing: true, most, skip: o.skip, lang: A.lang ?? 'de' }); opened.set(id, { n: r.n ?? 0, skip: o.skip + most }); added += await take(name, r); } catch { /* the next choice tries again */ }
    }
    if (added) A.similar?.refresh();
    return added;
  }
  const lettersLeft = (ls) => [...far.keys()].some((name) => ls.some((l) => left(`${name}\u001fletter\u001f${l}`)));

  return api;
}
