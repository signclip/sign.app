// similar-alike.js — which takes are alike, as a map: the vectors in, the map and its heaps out (02.12., user: „Bau das
//            in similar mal ein“ – Embedding Atlas; drawn as the lagoon since 04.12., similar-lagoon.js).
//
// Purpose:   the lagoon of Similar lays its takes by likeness (similar-lagoon.js). Here what it needs:
//              which vectors   the landmarks – motion.js (how the hands move) and mimic.js (face, head, upper body) of
//                              one take side by side (joined) – or seen.js (what is seen): of the two the one that knows
//                              more of the takes; landmarks and seen are never mixed (one kind per map)
//              the map         7-similar/alike.js: UMAP in a worker, three numbers per take; asked for all takes of the
//                              lagoon (similar-flow.js refresh), the last KEEP maps kept, so a rail chosen and let go finds
//                              its map again; while one is made, the lagoon shows what it has
//              senses        (04.12., user: „sowohl nach Anfangsbuchstaben bzw. Begriffsähnlichkeit und nach
//                              Datumsähnlichkeit und kombiniert“) the rails that are open count in the map: the letters'
//                              rail = the words (what they mean, EmbeddingGemma 2, else how they are spelled), the date's
//                              rail = when – each beside the likeness, each part of length 1 (7-similar/senses.js);
//                              no rail open = likeness alone; no likeness = the open rails alone (a lagoon also without
//                              landmarks) · the map's rail = where (06.12.) · how far each rail is zoomed says how coarse
//                              „the same“ is there (levels: letter · two · word, year · month · day, region · surroundings
//                              · cell): squeezed, heaps join; spread, they part (senses.js prefix, dayOf, duneVector)
//              the take        the take in the button (motion.js focusKey) joins with its vector as ANCHOR: where it
//                              lands in the lagoon
//              the heaps       (02.12., user: „die Clusterung, die Beschriftung, die Visualisierung“) Embedding Atlas
//                              finds the heaps by density and names each by the words said more in it than elsewhere
//                              (7-similar/alike.js clustersOf); four pastel tones in turn (TONES: mint, the nest's
//                              yellow, a deeper blue, sand – a take in no heap keeps Similar's blue)
// In / out:  vectorRows(entries, sources, anchor) → { name, rows } | null · senseRows(entries, sources, anchor, by,
//            { wordsOf }) → { name, rows } | null · joined(hands, face) → vector ·
//            alikeOf(A, { run, heaps }) → { ask(entries) → map | null, covers(entries), state }
// Depends:   7-similar/alike.js, 1-model/ids.js, debug.js
// Test:      tests/alike.test.mjs
// Limits:    one map at a time; asked again for another set while one is made = that set next, the ones between are
//            left out · KEEP = 6 maps kept (3 numbers × 8 B per take: 3,000 takes ≈ 72 KB each) · a map that failed (no
//            library, no worker) is not asked again for the same takes this session · the heaps follow the map in a
//            worker of their own (≈ 0.1–0.5 s, alike.js).

import { idKey } from '../1-model/ids.js';
import { LEAST, inWorker, heapsInWorker } from '../7-similar/alike.js';
import { lettersVector, timeVector, combined, dayOf, duneVector, WORDS, DAYS, DUNE } from '../7-similar/senses.js';
import { middleNow } from '../5-take/where.js';
import { parentCell } from './similar-range.js';
import { MAP_RES } from './dune-map.js';
import { step as logStep } from './debug.js';
import { railsOpen, levelOf } from './similar-zoom.js';
import { has } from '../1-model/has.js';

export const ANCHOR = '·take', TONES = Object.freeze(['var(--mint)', 'var(--nest)', 'var(--heap-blue)', 'var(--heap-sand)']), KEEP = 6;

/** The :v keys of a card's take (a take may hold more than one visual). */
const visualsOf = (e) => [...(e.chain?.defs?.values() ?? [])].filter((d) => d.kind === 'v' && !d.echo && d.id).map((d) => idKey(d.id));

/**
 * The vectors of the cards, from the source that knows most of them. sources: [{ name, vectorOf(key) }] ·
 * anchor: the :v key of the take in the button (its vector joins as ANCHOR) → { name, rows: [{ key, vector }] } | null
 */
export function vectorRows(entries, sources, anchor = null) {
  let best = null;
  for (const src of sources ?? []) {
    const rows = [];
    for (const e of entries ?? []) {
      const v = visualsOf(e).map((k) => src.vectorOf(k)).find(Boolean);
      if (v) rows.push({ key: e.key, vector: v });
    }
    if (rows.length && (!best || rows.length > best.rows.length)) best = { name: src.name, rows, anchor: anchor ? src.vectorOf(anchor) : null };
  }
  if (!best) return null;
  if (best.anchor) best.rows.push({ key: ANCHOR, vector: best.anchor });
  return { name: best.name, rows: best.rows };
}

/** The words of a take as they come: its chips (e.words) or its context. */
const wordsIn = (e) => (e.words?.length ? e.words : String(e.context ?? '').split(/\s+/).filter(Boolean));

/**
 * The rows of the map by the senses chosen (see Purpose). by: { words, date, dune } (open rails), levels: { initial,
 * date, dune } (how far each is zoomed, null = one by one) · wordsOf(key): the meaning of a take's words (seen.js,
 * EmbeddingGemma 2) · middleOf(o, level): [lat, lon] of a take's cell at that step → { name, rows } | null, the same form
 * as vectorRows.
 */
export function senseRows(entries, sources, anchor = null, by = {}, { wordsOf = null, middleOf = duneMiddle } = {}) {
  const like = vectorRows(entries, sources, anchor);
  if (!by.words && !by.date && !by.dune) return like;
  const lv = by.levels ?? {}, prefix = lv.initial === 0 ? 1 : lv.initial === 1 ? 2 : null;
  const likeOf = new Map(like?.rows.map((r) => [r.key, r.vector]) ?? []), likeSize = like?.rows[0]?.vector.length ?? 0;
  const meant = by.words && wordsOf && !prefix ? entries.map((e) => visualsOf(e).map((k) => wordsOf(k)).find(Boolean) ?? null) : null;
  const worded = entries.filter((e) => wordsIn(e).length).length, useMeaning = Boolean(meant) && meant.filter(Boolean).length >= 0.8 * Math.max(1, worded); // meaning only when nearly every take with words has it: one kind for all
  const wordSize = by.words ? (useMeaning ? meant.find(Boolean).length : WORDS) : 0, dateSize = by.date ? DAYS : 0, duneSize = by.dune ? DUNE : 0;
  const times = entries.map((e) => dayOf(e.t, lv.date)).filter((t) => t > 0), t0 = Math.min(...times), t1 = Math.max(...times);
  const wheres = by.dune ? entries.map((e) => (e.dune ? middleOf(e.dune, lv.dune) : null)) : [], found = wheres.filter(Boolean);
  const box = found.length ? { lat0: Math.min(...found.map((w) => w[0])), lat1: Math.max(...found.map((w) => w[0])), lon0: Math.min(...found.map((w) => w[1])), lon1: Math.max(...found.map((w) => w[1])) } : null;
  const sizes = [likeSize, wordSize, dateSize, duneSize], weights = [likeSize ? 1 : 0, by.words ? 1 : 0, by.date ? 1 : 0, by.dune && box ? 1 : 0], rows = [];
  entries.forEach((e, i) => {
    const words = by.words ? (useMeaning ? meant[i] : lettersVector(wordsIn(e), { prefix })) : null, when = by.date && times.length ? timeVector(dayOf(e.t, lv.date), t0, t1) : null;
    const where = box && wheres[i] ? duneVector(wheres[i], box) : null;
    const v = combined([likeOf.get(e.key) ?? null, words, when, where], weights, sizes);
    if (v) rows.push({ key: e.key, vector: v });
  });
  const a = likeOf.get(ANCHOR);
  if (a) rows.push({ key: ANCHOR, vector: combined([a, null, null, null], weights, sizes) });
  const step = (k) => (lv[k] == null ? '' : lv[k]); // the step is in the name: zoomed, it is another map
  const name = [like?.name, by.words && `${useMeaning ? 'meaning' : 'letters'}${step('initial')}`, by.date && `date${step('date')}`, by.dune && box && `dune${step('dune')}`].filter(Boolean).join('+');
  return rows.length ? { name, rows } : null;
}

/** The middle of a take's cell at a step of the map (06.12.): region, surroundings, cell (dune-map.js MAP_RES); null while h3 is not loaded. */
function duneMiddle(o, level = null) {
  const res = MAP_RES[Math.max(0, Math.min(MAP_RES.length - 1, level ?? MAP_RES.length - 1))];
  return middleNow(parentCell(o, res) ?? o);
}

/** One short name for a set of rows (FNV-1a over the keys in order): the same takes = the same map. */
export function idOf({ name, rows }) {
  let h = 0x811c9dc5;
  for (const r of rows) for (let i = 0; i < r.key.length; i++) h = Math.imul(h ^ r.key.charCodeAt(i), 0x01000193) >>> 0;
  return `${name}:${rows.length}:${h.toString(36)}`;
}

/**
 * All the landmarks of a take as one vector (02.12., user: „Mimik als eigenen Vektor daneben, sodass wir alle landmarks
 * nutzen“): the hands (motion.js, 256) and face, head, upper body (mimic.js, 384) one after the other, the face at FACE_WEIGHT;
 * what a take lacks stays 0 (a take without hands: only its face). Both are of length 1, so the two parts keep their weight.
 */
export const FACE_WEIGHT = 0.6, HANDS_SIZE = 256, FACE_SIZE = 384;
export function joined(hands, face) {
  if (!hands && !face) return null;
  const out = new Float32Array(HANDS_SIZE + FACE_SIZE);
  if (hands) out.set(hands.length === HANDS_SIZE ? hands : hands.slice(0, HANDS_SIZE), 0);
  if (face) for (let i = 0; i < FACE_SIZE && i < face.length; i++) out[HANDS_SIZE + i] = FACE_WEIGHT * face[i];
  return out;
}

/** Words of a card as one text for the names of the heaps. */
const textOf = (e) => (e.words ?? []).join(' ');

/**
 * When the map is made: ask(entries) gives the map for these takes when it is there, else null (and has it made, in a
 * worker; then A.data.alike = { id, name, map } and A.paint()). run: rows → Promise<Map | null> (tests give their own).
 */
export function alikeOf(A, { run = inWorker, heaps = heapsInWorker } = {}) {
  const s = { id: null, map: null, busy: null, next: null, failed: new Set(), kept: new Map() }; // kept: id → { name, map, heaps }
  /** The map's heaps, found and named by Embedding Atlas → [{ keys, words }] ([] when that fails: the map stays). */
  const heapsOf = async (map, texts) => {
    const keys = [...map.keys()].filter((key) => key !== ANCHOR);
    try {
      const found = await heaps(keys.map((key) => ({ x: (map.get(key)[0] + 1) / 2, y: (1 - map.get(key)[1]) / 2, text: texts.get(key) ?? '' })));
      return found.map((h) => ({ keys: h.members.map((i) => keys[i]), words: h.words }));
    } catch (err) { logStep('alike', `heaps failed: ${err?.message ?? err}`); return []; }
  };
  const sources = () => [...(A.motion?.vectorOf ? [{ name: 'landmarks', vectorOf: (k) => joined(A.motion.vectorOf(k), A.motion.mimicOf?.(k) ?? null) }] : []), ...(A.seen?.vectorOf ? [{ name: 'seen', vectorOf: A.seen.vectorOf }] : [])];

  function start(got, id) {
    s.busy = id;
    const began = Date.now();
    Promise.resolve().then(() => run(got.rows)).then(async (map) => {
      if (!map) { s.failed.add(id); return; }
      s.id = id; s.map = map;
      A.data.alike = { id, name: got.name, map, heaps: [] };
      logStep('alike', `map ${got.name} · ${got.rows.length} takes`, null, Date.now() - began);
      shown();
      const found = await heapsOf(map, got.texts);
      keep(id, { name: got.name, map, heaps: found });
      if (s.id !== id) return; // another set came meanwhile
      A.data.alike = { ...A.data.alike, heaps: found };
      logStep('alike', `heaps ${found.length}: ${found.slice(0, 5).map((h) => h.words.join(' ') || '·').join(' | ')}`, null, Date.now() - began);
      if (found.length) A.paint?.();
    }, (err) => { s.failed.add(id); logStep('alike', `failed: ${err?.message ?? err}`); }).finally(() => {
      s.busy = null;
      const n = s.next; s.next = null;
      if (n && n.id !== s.id && !s.failed.has(n.id)) start(n.got, n.id);
    });
  }

  /** A map there: the lagoon is laid anew (similar-flow.js: it no longer bundles by date) – or only painted. */
  const shown = () => (A.similar?.refresh ? A.similar.refresh() : A.paint?.());
  function keep(id, it) { s.kept.delete(id); s.kept.set(id, it); while (s.kept.size > KEEP) s.kept.delete(s.kept.keys().next().value); }

  function ask(entries) {
    if (!has('models')) return null; // the map's library did not come along (28.12.): the lagoon lies by its rails
    const open = new Set(railsOpen(A.st?.filters));
    const f = A.st?.filters, levels = { initial: levelOf(f, 'initial'), date: levelOf(f, 'date'), dune: levelOf(f, 'dune') };
    const got = senseRows(entries, sources(), A.motion?.focusKey?.() ?? null, { words: open.has('initial'), date: open.has('date'), dune: open.has('dune'), levels }, { wordsOf: A.seen?.wordsOf ?? null }); // the open rails count in the map (04.12.), each as wide as it is zoomed (06.12.)
    if (!got || got.rows.filter((r) => r.key !== ANCHOR).length < LEAST) return null;
    got.texts = new Map(entries.map((e) => [e.key, textOf(e)]));
    const id = idOf(got);
    if (id === s.id) return s.map;
    const had = s.kept.get(id);
    if (had) { s.id = id; s.map = had.map; A.data.alike = { id, ...had }; return had.map; } // a set seen before: its map again, at once
    if (s.failed.has(id) || s.busy === id) return null;
    if (s.busy) { s.next = { got, id }; return null; }
    start(got, id);
    return null;
  }

  /** Does the map there hold at least LEAST of these takes? */
  const covers = (entries) => Boolean(s.map) && (entries ?? []).filter((e) => s.map.has(e.key)).length >= LEAST;

  /** A card's visual vector (10.12.): the graph's lines by the picture while the visual strand is on – landmarks, else what was seen. */
  const vecOf = (e) => { for (const src of sources()) { const v = visualsOf(e).map((k) => src.vectorOf(k)).find(Boolean); if (v) return v; } return null; };

  /** A card's sound vector (10.12., user: „Audio soll Sound gesamt umfassen“): the graph's lines by sound while the audio strand is on. */
  const soundOf = (e) => { for (const k of visualsOf(e)) { const v = A.cutsMusic?.musicOf?.(k); if (v) return v; } return A.cutsMusic?.musicOf?.(e.key) ?? null; };

  return { ask, covers, vecOf, soundOf, get state() { return { id: s.id, busy: !!s.busy, failed: s.failed.size, takes: s.map ? s.map.size : 0 }; } };
}
