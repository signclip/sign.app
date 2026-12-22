// atolls.js — a large sharing point asked from far: only the words asked for are read, never its whole index (29.11.,
//             TODO „Von fern fragen“: 10⁶ takes ≈ 5 GB of tables, ≈ 1.7 GB of parts – no phone loads that).
//
// Purpose:   a device reads every sharing point whole through its parts (parts.js): ≈ 0.25 MB per person and month.
//            For a group of 500 people over years that is GBs. Such a sharing point now also holds its words cut into
//            atolls, beside its parts in index/ (a cache like a part, replaced when built anew):
//              index/words/atolls.json   { v: 1, built, parts: bytes of all its parts, takes, words, files: { key: bytes } }
//              index/words/<key>.json    { key, paths: [p, …], words: { word: { n, hits: [[x, chain, other wavelets …], …] } } }
//              index/words/keys.json     { texts: [ … ] }   every .sign that announces keys (sharing-point.sign, lists)
//              index/words/time/<when>.json   the takes of a month (a day, when the month is larger than a atoll),
//                                        oldest first – for Similar without words: every take, bundled by date
//                                        (29.11., user: „alle verfügbaren Takes, geclustert oder scrollbar, zoombar“)
//              index/words/dune/<o_…>.json   the takes of one dune (the H3 cell o_ in a take's id), oldest first
//              index/words/who/<n_…>.json    the takes of one person (30.11., user: „der Index eines großen sharing
//                                        points, aufgeteilt nach verschiedenen Metadatenauswahlen“ – letters, date,
//                                        dune, who: each selection of Similar has its atolls). One larger than a
//                                        atoll is cut by month: <key>~<2026.11>.json. atolls.json counts them:
//                                        dunes { o_: n } · who { n_: n } · letters { a: takes with a word in a… }
//              index/words/now/…         the same over the open months only (self.js: built often, every 5 min)
//            key = the word's first two letters, folded (Ä → a, ß → ss, anything not a–z 0–9 → _); a atoll larger than
//            limit('index.atoll') is cut by one more letter (ha → haa hab … ha_), up to 8. A word keeps every take
//            (29.11., user: no count): the newest that fit a quarter of a atoll in it, the rest in pages more/<key>~<i>.json,
//            read one after another when more are asked (lantern skip). A hit is every wavelet of one take: its :x, the
//            chains that define it, the wavelets of their strands (video, sound, landmarks, the chain below) – what the
//            device needs to show and play it.
//            Who builds: whoever builds the parts there (self.js; first the builder beside the gateway), for a
//            sharing point whose parts reach LIMITS['index.parts'].least (8 MiB ≈ 32 person-months).
//            Who reads: a device, for a sharing point whose atolls say its parts are more than limit('index.parts')
//            (32 MiB ≈ 128 person-months ≈ 19,000 takes): buildIndex leaves it out (9-ui/lantern.js), and every similar
//            asks its atolls for the words written – one read per word and layer, then the .sign of the newest hits
//            (≈ 2–3 per take, `most` takes). What came is added to the index (addFiles: waveletmarks checked against the
//            keys it trusts, keys.json first) and stays until the app closes.
//            Who may read the atolls is who may read the sharing point: nothing goes beyond it (an index over all
//            accounts stays with atlas).
// In / out:  atollsFrom(wavelets, { now }) → { manifest, files: Map(key → text), keys, times } · writeAtolls(store, built, { into })
//            · buildAtolls(store, { wavelets, under, into }) · keyOf(word, length) · leafOf(word, wavelets)
//            · manifestOf(store, { into }) · isFar(store) · lantern(store, words, { typing, most, lang })
//            · timesOf(store) → how many takes per month or day · askTime(store, within, { skip, most }) → those of a time
//            · bysOf(store, 'dune' | 'who' | 'letters') → Map(key → takes) · askBy(store, 'dune' | 'who', key, { skip, most })
// Depends:   parts.js, index.js (announcedKeys), 1-model (wavelet, ids, wavelet-name), 7-similar/words.js (stem), limits.js
// Test:      tests/index.test.mjs ("atolls")
// Limits:    building: ≈ 200 B in memory per take (one sharing point at a time: 10⁶ takes ≈ 200 MB) and one pass over its
//            parts · a path ≈ 100 B (the name carries the words), a hit 3–7 paths: atolls together ≤ 10⁶ takes × 8 words
//            × 5 × 100 B ≈ 4 GB (less: a path once per atoll), cut into atolls of ≤ 512 KiB (a word's first page ≤ 128 KiB,
//            ≈ 250 takes; the rest in more/) – about as much as the parts again · asking: one
//            atolls.json per sharing point and 5 min, one atoll per word and layer (kept while the app runs, ≤ 64),
//            24 takes ≈ 60 small reads, 6 at once · a similar without words counts by time/ (manifest), a date bundle opened reads its takes (askTime) ·
//            dune/ and who/ hold every take once more each (≈ the size of time/ twice); atolls.json grows by ≈ 30 B per dune,
//            person and month of a cut one (10,000 dunes ≈ 0.3 MB – read once per 5 min by every device that asks).

import { readThroughParts, PARTS } from './parts.js';
import { announcedKeys, belowOf, isBare } from './index.js';
import { readWavelet } from '../1-model/wavelet.js';
import { idKey, uOf } from '../1-model/ids.js';
import { readName, flatWords } from '../1-model/wavelet-name.js';
import { stem } from '../1-model/stem.js';
import { limit, LIMITS } from '../1-model/limits.js';

export const ATOLLS = `${PARTS}words/`, NOW = 'now/', TIME = 'time/', MORE = 'more/', MANIFEST = 'atolls.json', KEYS = 'keys.json';
/** The selections of Similar that have atolls of their own beside words and time (30.11.): folder → the part of a take's id. */
export const BY = { dune: 'o', who: 'n' };
export const LONGEST = 8, FRESH_MS = 5 * 60 * 1000, AT_ONCE = 6, KEPT = 64;
/** A sharing point whose parts reach this gets atolls (the least a device may set for index.parts): 8 MiB. */
export const ATOLLS_FROM = LIMITS['index.parts'].least;

const enc = new TextEncoder(), dec = new TextDecoder();
const norm = (w) => String(w ?? '').normalize('NFC').toLowerCase(); // as the index keeps a word (index.js)
const fold = (w) => norm(w).replace(/ä/g, 'a').replace(/ö/g, 'o').replace(/ü/g, 'u').replace(/ß/g, 'ss').replace(/[^a-z0-9]/g, '_');
const nameOf = (p) => p.slice(p.lastIndexOf('/') + 1);
/** When a take was: the time label in its name ('t(2026.11.03 12.00.00 …), else its path (sorts by month). */
export const whenOf = (path) => /'t\((\d{4}\.\d{2}\.\d{2} \d{2}\.\d{2}\.\d{2})/.exec(nameOf(path))?.[1] ?? path;
const monthIn = (path) => /\/(\d{4}\.\d{2})\//.exec(path)?.[1] ?? null;
const push = (map, k, v) => (map.get(k) ?? map.set(k, []).get(k)).push(v);

/** The atoll key of a word at a length: its first letters folded, short words filled with _ (ha at 3 → ha_). */
export const keyOf = (word, length = 2) => fold(word).padEnd(length, '_').slice(0, length);

/** The atoll that holds a word: the longest key of it that is a atoll. files: { key: bytes } → key | null */
export function leafOf(word, wavelets) {
  for (let n = LONGEST; n >= 1; n--) { const k = keyOf(word, n); if (Object.hasOwn(wavelets ?? {}, k)) return k; }
  return null;
}

/** The atolls that may hold words beginning with a prefix (typing), the largest first. */
export function leavesUnder(prefix, wavelets) {
  const p = fold(prefix).replace(/_+$/, '');
  if (p.length < 2) return [];
  return Object.entries(wavelets ?? {}).filter(([k]) => k.startsWith(p) || p.startsWith(k.replace(/_+$/, ''))).sort((a, b) => b[1] - a[1]).map(([k]) => k);
}

/**
 * The atolls of one sharing point from its wavelets (readThroughParts: [{ path, size, text? }]).
 * → { manifest, files: Map(key → JSON text), keys: [texts], times: Map(when → JSON text) }
 */
export function atollsFrom(wavelets, { now = Date.now(), parts = 0, size = limit('index.atoll') } = {}) {
  const byU = new Map(); // u_ → paths: where the wavelets of a strand lie
  for (const f of wavelets) { const u = readName(nameOf(f.path))?.u; if (u) push(byU, u, f.path); }
  const bare = new Map(), worded = new Set(); // a take without context: its chain's key → what a take with one gives (22.12.) · chains whose chamber above carries a context
  const xs = new Map(), chainsOf = new Map(), keys = []; // x key → { path, words } · x key → [{ path, wavelets }]
  for (const f of wavelets) {
    if (f.text == null) continue;
    if (announcedKeys(f.text).length) keys.push(f.text);
    if (f.path.endsWith('sharing-point.sign')) continue;
    let wavelet;
    try { wavelet = readWavelet(f.text); } catch { continue; } // a wavelet this version cannot read: as in index.js, it is skipped
    if (!wavelet.head?.id) continue;
    if (wavelet.kind === 'x') {
      const words = new Set();
      for (const row of wavelet.rows) for (const w of flatWords(row.text)) if (w) words.add(norm(w));
      xs.set(idKey(wavelet.head.id), { path: f.path, words, o: wavelet.head.id.o ?? null, n: wavelet.head.id.n ?? null });
    } else if (wavelet.kind === 'chain') {
      const own = [];
      for (const d of wavelet.defs.values()) if (d.id) for (const p of byU.get(uOf(d.id)) ?? []) if (p !== f.path) own.push(p);
      let words = false;
      for (const d of wavelet.defs.values()) if (d.id && d.kind === 'x') { words = true; push(chainsOf, idKey(d.id), { path: f.path, files: own }); }
      const below = belowOf(wavelet);
      if (words && below) worded.add(below);
      if (isBare(wavelet)) bare.set(idKey(wavelet.head.id), { path: f.path, files: own, o: wavelet.head.id.o ?? null, n: wavelet.head.id.n ?? null });
    }
  }
  for (const [k, b] of bare) if (!worded.has(k)) { xs.set(k, { path: b.path, words: new Set(), o: b.o, n: b.n }); push(chainsOf, k, { path: b.path, files: b.files }); } // found by time, dune and person
  const byWord = new Map(); // word → x keys
  for (const [k, x] of xs) for (const w of x.words) push(byWord, w, k);
  const hitOf = (k) => { const x = xs.get(k), out = [x.path]; for (const c of chainsOf.get(k) ?? []) out.push(c.path, ...c.files); return [...new Set(out)]; };
  const rows = new Map(); // word → { n, hits: [[paths]] }, newest first (x paths: take/x/<month>/<name>, so the path sorts by month)
  for (const [w, ks] of byWord) {
    ks.sort((a, b) => (whenOf(xs.get(a).path) < whenOf(xs.get(b).path) ? 1 : -1)); // the newest first
    rows.set(w, { n: ks.length, hits: ks.map(hitOf) }); // every take (29.11., user: no count; the rest of a long word in more/)
  }
  // a word with many takes: the newest as many as fit a quarter of a atoll stay in it, the rest follow in pages
  // more/<key>~<i>.json, one after another, newest first – everything is there, only in turn (29.11., user: „nacheinander“)
  const chunksOf = (hits) => {
    const out = [[]];
    let bytes = 0;
    for (const h of hits) {
      const b = h.reduce((sum, p) => sum + p.length + 8, 4);
      if (out.at(-1).length && bytes + b > size / 4) { out.push([]); bytes = 0; }
      out.at(-1).push(h); bytes += b;
    }
    return out;
  };
  const pageText = (name, word, hits) => {
    const paths = [], at = new Map();
    const idx = (p) => at.get(p) ?? (at.set(p, paths.length), paths.push(p), paths.length - 1);
    return JSON.stringify({ key: name, paths, words: { [word]: { hits: hits.map((h) => h.map(idx)) } } });
  };
  const textOf = (key, words) => {
    const paths = [], at = new Map(), out = {}, pages = new Map();
    const idx = (p) => at.get(p) ?? (at.set(p, paths.length), paths.push(p), paths.length - 1);
    for (const w of words.sort()) {
      const r = rows.get(w), [first, ...rest] = chunksOf(r.hits), more = rest.map((hits) => { const name = `${key}~${pages.size + 1}`; pages.set(name, pageText(name, w, hits)); return name; });
      out[w] = { n: r.n, hits: first.map((h) => h.map(idx)), ...(more.length ? { more } : {}) };
    }
    return { text: JSON.stringify({ key, paths, words: out }), pages };
  };
  const byKey = new Map(), pages = new Map();
  const cut = (words, n) => {
    const groups = new Map();
    for (const w of words) push(groups, keyOf(w, n), w);
    for (const [key, ws] of groups) {
      const { text, pages: more } = textOf(key, ws);
      if (enc.encode(text).length > size && n < LONGEST && ws.some((w) => fold(w).length > n)) cut(ws, n + 1); // one more letter
      else { byKey.set(key, text); for (const [k, t] of more) pages.set(k, t); }
    }
  };
  cut([...rows.keys()], 2);
  // the takes by time: a month per atoll, a day when the month is larger (oldest first: a moment = a position in the list)
  const times = new Map(), byMonth = new Map();
  for (const [k, x] of xs) { const m = monthIn(x.path); if (m) push(byMonth, m, k); }
  const timeText = (key, ks) => {
    const paths = [], at = new Map();
    const idx = (p) => at.get(p) ?? (at.set(p, paths.length), paths.push(p), paths.length - 1);
    return JSON.stringify({ key, paths, takes: ks.map((k) => hitOf(k).map(idx)) });
  };
  for (const [m, ks] of byMonth) {
    ks.sort((a, b) => (whenOf(xs.get(a).path) < whenOf(xs.get(b).path) ? -1 : 1));
    const text = timeText(m, ks);
    if (enc.encode(text).length <= size) { times.set(m, { text, n: ks.length }); continue; }
    const byDay = new Map();
    for (const k of ks) push(byDay, whenOf(xs.get(k).path).slice(0, 10), k);
    for (const [d, dks] of byDay) times.set(d, { text: timeText(d, dks), n: dks.length });
  }
  // the takes by dune and by who (30.11.): one atoll per dune and per person, cut by month when it is larger than a atoll
  const by = {}, counts = {};
  for (const [what, part] of Object.entries(BY)) {
    const groups = new Map(), made = new Map();
    for (const [k, x] of xs) if (x[part]) push(groups, x[part], k);
    for (const [key, ks] of groups) {
      ks.sort((a, b) => (whenOf(xs.get(a).path) < whenOf(xs.get(b).path) ? -1 : 1));
      const text = timeText(key, ks);
      if (enc.encode(text).length <= size) { made.set(key, { text, n: ks.length }); continue; }
      const months = new Map();
      for (const k of ks) push(months, whenOf(xs.get(k).path).slice(0, 7), k);
      for (const [m, mks] of months) made.set(`${key}~${m}`, { text: timeText(`${key}~${m}`, mks), n: mks.length });
    }
    by[what] = new Map([...made].map(([k, t]) => [k, t.text]));
    counts[what] = Object.fromEntries([...made].map(([k, t]) => [k, t.n]));
  }
  const letters = new Map(); // first letter (folded) → takes that have a word beginning with it
  for (const x of xs.values()) for (const l of new Set([...x.words].map((w) => fold(w).charAt(0)).filter(Boolean))) letters.set(l, (letters.get(l) ?? 0) + 1);
  const manifest = { v: 1, built: now, parts, takes: xs.size, words: rows.size, files: Object.fromEntries([...byKey].map(([k, t]) => [k, enc.encode(t).length])), times: Object.fromEntries([...times].map(([k, t]) => [k, t.n])), more: pages.size,
    dunes: counts.dune, who: counts.who, letters: Object.fromEntries([...letters].sort()) };
  return { manifest, files: byKey, keys, times: new Map([...times].map(([k, t]) => [k, t.text])), pages, by };
}

const replace = async (store, path, text) => { await store.remove(path).catch(() => {}); await store.write(path, enc.encode(text)); };

/** Write atolls into a sharing point: the atolls, then keys.json, then the manifest; atolls no longer named go. */
export async function writeAtolls(store, built, { into = ATOLLS } = {}) {
  const here = (p, sub = '') => p.startsWith(into + sub) && !p.slice((into + sub).length).includes('/');
  const subs = Object.keys(BY).map((w) => `${w}/`);
  const had = (await store.list(into).catch(() => [])).map((f) => f.path).filter((p) => here(p) || here(p, TIME) || here(p, MORE) || subs.some((sub) => here(p, sub)));
  for (const [key, text] of built.files) await replace(store, `${into}${key}.json`, text);
  for (const [key, text] of built.times ?? []) await replace(store, `${into}${TIME}${key}.json`, text);
  for (const [key, text] of built.pages ?? []) await replace(store, `${into}${MORE}${key}.json`, text);
  for (const [what, atolls] of Object.entries(built.by ?? {})) for (const [key, text] of atolls) await replace(store, `${into}${what}/${key}.json`, text);
  await replace(store, `${into}${KEYS}`, JSON.stringify({ texts: built.keys }));
  await replace(store, `${into}${MANIFEST}`, JSON.stringify(built.manifest));
  const keep = new Set([...built.files.keys()].map((k) => `${into}${k}.json`).concat([...(built.times?.keys() ?? [])].map((k) => `${into}${TIME}${k}.json`), [...(built.pages?.keys() ?? [])].map((k) => `${into}${MORE}${k}.json`), Object.entries(built.by ?? {}).flatMap(([what, atolls]) => [...atolls.keys()].map((k) => `${into}${what}/${k}.json`)), `${into}${KEYS}`, `${into}${MANIFEST}`));
  for (const p of had) if (!keep.has(p)) await store.remove(p).catch(() => {});
  return built.manifest;
}

/** How many bytes the parts of a sharing point hold (its own index/, without the atolls). */
export async function partsBytes(store) {
  return (await store.list(PARTS).catch(() => [])).filter((f) => !f.path.startsWith(ATOLLS)).reduce((sum, f) => sum + (f.size ?? 0), 0);
}

/**
 * Build and write the atolls of one sharing point. files: what readThroughParts gave (else it reads them) · under:
 * only these folders (the now/ layer) · into: ATOLLS or ATOLLS + NOW. → the manifest
 */
export async function buildAtolls(store, { files: wavelets = null, under = null, into = under ? ATOLLS + NOW : ATOLLS, now = Date.now(), parts = null, size } = {}) {
  const all = wavelets ?? (await readThroughParts(store, { under })).files;
  return writeAtolls(store, atollsFrom(all, { now, parts: parts ?? await partsBytes(store), size }), { into });
}

// ── asking from far (the device) ─────────────────────────────────────────────────────────────────────────────────

const asked = new WeakMap(); // store → { manifests: Map(into → { at, m }), kept: Map(into+key+built → atoll), texts: Map(path → text), keys: Map(built → texts) }
const mine = (store) => asked.get(store) ?? asked.set(store, { manifests: new Map(), kept: new Map(), texts: new Map(), keys: new Map() }).get(store);
const readJson = async (store, path) => { try { return JSON.parse(dec.decode(await store.read(path))); } catch { return null; } };

/** The manifest of a layer (null: none), read at most once per FRESH_MS. */
export async function manifestOf(store, { into = ATOLLS, now = Date.now() } = {}) {
  const m = mine(store), had = m.manifests.get(into);
  if (had && now - had.at < FRESH_MS) return had.m;
  const got = await readJson(store, `${into}${MANIFEST}`);
  m.manifests.set(into, { at: now, m: got?.v === 1 ? got : null });
  return m.manifests.get(into).m;
}

/** Is this sharing point asked from far rather than read whole? Its atolls say its parts are more than index.parts. */
export async function isFar(store, { now = Date.now() } = {}) {
  const m = await manifestOf(store, { now });
  return Boolean(m && (m.parts ?? 0) > limit('index.parts'));
}

async function atollOf(store, into, key, built, sub = '') {
  const m = mine(store), id = `${into}${sub}${key}@${built}`;
  if (m.kept.has(id)) return m.kept.get(id);
  const s = await readJson(store, `${into}${sub}${key}.json`);
  if (m.kept.size >= KEPT) m.kept.delete(m.kept.keys().next().value); // the oldest asked goes
  m.kept.set(id, s);
  return s;
}

/**
 * Ask a far sharing point for words. words: as written · typing: the last one is still being typed (its beginning
 * counts) · most: takes this time · skip: takes already shown (the next ones, in turn: 29.11., every take of a word is
 * there – the rest of a long word comes from its pages more/ one after another) · lang: for the stem.
 * → { files: [{ path, text? }], keys: [texts], words: [the words found], n: takes there are for them }
 */
export async function lantern(store, words, { typing = false, most = 24, skip = 0, lang = 'de', now = Date.now() } = {}) {
  const ws = words.map(norm).filter(Boolean);
  if (!ws.length) return { files: [], keys: [], words: [], n: 0 };
  const layers = [];
  for (const into of [ATOLLS + NOW, ATOLLS]) { const man = await manifestOf(store, { into, now }); if (man) layers.push({ into, man }); }
  const found = new Map(); // word → { n, hits: [[paths]], exact }
  for (const { into, man } of layers) {
    for (const [i, w] of ws.entries()) {
      const last = typing && i === ws.length - 1;
      const keys = [...new Set([leafOf(w, man.files), ...(last ? leavesUnder(w, man.files).slice(0, 4) : [])].filter(Boolean))];
      const st = w.length >= 4 ? stem(w, lang) : null;
      for (const key of keys) {
        const s = await atollOf(store, into, key, man.built);
        if (!s) continue;
        for (const [word, r] of Object.entries(s.words)) {
          const exact = word === w, near = (last && word.startsWith(w)) || (st && word.length >= 4 && stem(word, lang) === st);
          if (!exact && !near) continue;
          const have = found.get(word) ?? found.set(word, { n: 0, hits: [], exact, more: [] }).get(word);
          have.n = Math.max(have.n, r.n);
          have.hits.push(...r.hits.map((h) => h.map((j) => s.paths[j])));
          for (const name of r.more ?? []) have.more.push({ into, name, built: man.built, word });
        }
      }
    }
  }
  // the exact words first, then the most used; from each the newest, until skip + most takes
  const order = [...found].sort((a, b) => Number(b[1].exact) - Number(a[1].exact) || b[1].n - a[1].n);
  const need = skip + most, known = () => new Set(order.flatMap(([, r]) => r.hits.map((h) => h[0]))).size;
  for (let next = order.find(([, r]) => r.more.length); next && known() < need; next = order.find(([, r]) => r.more.length)) { // the next page of the first word that has one
    const [, r] = next, pg = r.more.shift(), page = await atollOf(store, pg.into, pg.name, pg.built, MORE);
    const w = page?.words?.[pg.word];
    if (w) r.hits.push(...w.hits.map((h) => h.map((j) => page.paths[j])));
  }
  const takes = new Map(), each = Math.max(1, Math.ceil(need / Math.max(1, order.length)));
  for (let round = 0; takes.size < need && round < 2; round++) {
    for (const [, r] of order) {
      let took = 0;
      for (const h of r.hits) { if (takes.size >= need || (round === 0 && took >= each)) break; if (!takes.has(h[0])) { takes.set(h[0], h); took += 1; } }
    }
  }
  const { files: wavelets, keys } = await filesOf(store, layers, [...takes.values()].slice(skip));
  return { files: wavelets, keys, words: order.map(([w]) => w), n: order.reduce((sum, [, r]) => sum + r.n, 0) };
}

/** The wavelets of these takes ([[paths]]): .sign with its text (6 reads at once, kept), the rest by name; and keys.json. */
async function filesOf(store, layers, takes) {
  const m = mine(store), paths = [...new Set(takes.flat())];
  const todo = paths.filter((p) => p.endsWith('.sign') && !m.texts.has(p));
  const next = async () => { for (let p = todo.shift(); p; p = todo.shift()) { try { m.texts.set(p, dec.decode(await store.read(p))); } catch { m.texts.set(p, null); } } };
  await Promise.all(Array.from({ length: AT_ONCE }, next));
  const base = layers.find((l) => l.into === ATOLLS) ?? layers[0];
  let keys = [];
  if (base) { if (!m.keys.has(base.man.built)) m.keys.set(base.man.built, (await readJson(store, `${base.into}${KEYS}`))?.texts ?? []); keys = m.keys.get(base.man.built); }
  const bare = new Set(takes.map((t) => t[0]).filter((p) => p?.endsWith('.chain.sign'))); // a take without context is named by its chain (22.12.)
  const wavelets = paths.map((p) => (p.endsWith('.sign') ? (m.texts.get(p) != null ? { path: p, text: m.texts.get(p), ...(bare.has(p) ? { bare: true } : {}) } : null) : { path: p })).filter(Boolean);
  return { files: wavelets, keys };
}

/** The takes of a far sharing point by time, both layers: [{ into, built, when: '2026.11' | '2026.11.03', n }]. */
export async function timesOf(store, { now = Date.now() } = {}) {
  const out = [];
  for (const into of [ATOLLS + NOW, ATOLLS]) { const man = await manifestOf(store, { into, now }); for (const [when, n] of Object.entries(man?.times ?? {})) out.push({ into, built: man.built, when, n }); }
  return out;
}

/**
 * How many takes a far sharing point holds per dune, per person or per first letter (30.11.) – from its atolls.json,
 * nothing else read; both layers, the larger count of a key. what: 'dune' | 'who' | 'letters'. A dune or person cut by
 * month counts as one. → Map(key → takes)
 */
export async function bysOf(store, what, { now = Date.now() } = {}) {
  const out = new Map(), field = what === 'dune' ? 'dunes' : what;
  for (const into of [ATOLLS + NOW, ATOLLS]) {
    const man = await manifestOf(store, { into, now }), layer = new Map();
    for (const [k, n] of Object.entries(man?.[field] ?? {})) { const key = k.split('~')[0]; layer.set(key, (layer.get(key) ?? 0) + n); }
    for (const [key, n] of layer) out.set(key, Math.max(out.get(key) ?? 0, n));
  }
  return out;
}

/**
 * The takes of one dune (o_…) or one person (n_…) in a far sharing point, newest first, `most` of them from `skip` –
 * as askTime gives those of a time: the atolls of that key are read (no texts for counting), then the .sign of those
 * `most`. what: 'dune' | 'who'. → { wavelets, keys, n: takes of that key }
 */
export async function askBy(store, what, key, { skip = 0, most = 39, now = Date.now() } = {}) {
  if (!BY[what]) throw new Error(`no atolls by ${what}`);
  const field = what === 'dune' ? 'dunes' : what, hits = new Map(), layers = [];
  for (const into of [ATOLLS + NOW, ATOLLS]) {
    const man = await manifestOf(store, { into, now });
    if (!man) continue;
    layers.push({ into, man });
    for (const k of Object.keys(man[field] ?? {})) {
      if (k.split('~')[0] !== key) continue;
      const s = await atollOf(store, `${into}${what}/`, k, man.built);
      for (const h of s?.takes ?? []) { const paths = h.map((j) => s.paths[j]); hits.set(paths[0], paths); }
    }
  }
  const all = [...hits.values()].sort((a, b) => (whenOf(a[0]) < whenOf(b[0]) ? 1 : -1));
  const { files: wavelets, keys } = await filesOf(store, layers, all.slice(skip, skip + most));
  return { files: wavelets, keys, n: all.length };
}

/**
 * All takes (29.11., user: „alle verfügbaren Takes, gegebenenfalls geclustert oder scrollbar, zoombar“): the takes of a
 * far sharing point within a time – a year, a month or a day as Similar's date bundles name it ('2026', '2026.11',
 * '2026.11.03') – newest first, `most` of them from `skip`. Reads the time atolls that cover it (no texts for counting),
 * then the .sign of those `most`. → { wavelets, keys, n: takes within, days: Map('2026.11.03' → n) }
 */
export async function askTime(store, within, { skip = 0, most = 39, now = Date.now() } = {}) {
  const key = String(within ?? '');
  const times = (await timesOf(store, { now })).filter((t) => t.when.startsWith(key) || key.startsWith(t.when));
  const hits = new Map(); // x path → [paths]
  for (const t of times) {
    const s = await atollOf(store, `${t.into}${TIME}`, t.when, t.built);
    for (const h of s?.takes ?? []) { const paths = h.map((j) => s.paths[j]); if (whenOf(paths[0]).startsWith(key)) hits.set(paths[0], paths); }
  }
  const all = [...hits.values()].sort((a, b) => (whenOf(a[0]) < whenOf(b[0]) ? 1 : -1));
  const days = new Map();
  for (const h of all) { const d = whenOf(h[0]).slice(0, 10); days.set(d, (days.get(d) ?? 0) + 1); }
  const layers = [...new Map(times.map((t) => [t.into, { into: t.into, man: { built: t.built } }])).values()];
  const { files: wavelets, keys } = await filesOf(store, layers, all.slice(skip, skip + most));
  return { files: wavelets, keys, n: all.length, days };
}
