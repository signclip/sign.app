// similar-flow.js — what Similar shows: results for what the take window holds now, or a sharing point's content
// (a card tapped in the sharing menu, the moon's piles), with pictures and chips filled in as they load.
//
// Purpose:   results = 7-similar/filter.js similar() over the index, for the words of the take now (sticky, the series'
//            element, what is being typed), then the selection views (similar-view.js passes / ordered). A pile of the
//            moon's tide comes as items from the sharing engine (onLookAll): one card per hello or account (its name sign
//            and password gestures), one name side by side; a tap opens the single view and plays her pieces from the first;
//            a known person on a new device shows her original beside it. The button then decides (16.11.):
//              hello  ↑ = the sharing menu opens, join pulses, a tap on it = account + answer · ↓ = aside (22.12.): she
//                     stands apart in hello, ↑ = among those waiting again
//              join   ↑ = within · ↓ = back to hello, aside   within ↓ = quiet        quiet ↑ = within
// Depends:   browser; 1-model (ids), 7-similar/filter.js, similar-view.js, chips.js, media.js
// Test:      the filters in tests/ui.test.mjs and tests/similar.test.mjs; pictures need a browser.
// Limits:    every take found (29.11.: no longer the first 40); ≤ 40 in the box at once – bundles by date or
//            a plane that moves; pictures only for what is in sight (≈ 30–40 cards, ≤ 4 per bundle × 40 = 160), one after another (≈ 10 ms each).

import { has } from '../1-model/has.js';
import { idKey } from '../1-model/ids.js';
import { similar } from '../7-similar/filter.js';
import { chosenIn, passes, ordered, byPerson, pileOrder, apartOf, asideRow, EARLIER_MAX, MANY, lagoonPoints, planePoints, panWithin, seenOn, duneNear, changedSince } from './similar-view.js';
import { lagoonPlane } from './similar-lagoon.js';
import { middleNow } from '../5-take/where.js';
import { layoutOf } from './similar-arrange.js';
import { inBundle, inCell, sortedBy, railsOpen, bundled, autoGroup, bundlesOf, LADDERS } from './similar-zoom.js';
import { areasOf, aroundOf, NO_DUNE, swarmMarks, pointMarks, withSwarms, nestOf, MAP_RES } from './dune-map.js';
import { baseOf, warmTiles, middleGuess, townsOf, townNamed } from './basemap.js';
import { step as logStep } from './debug.js';
import { dunesIn, duneOf } from '../1-model/dune-text.js';
import { wideOpen, wordWeights, applyRange, parentCell } from './similar-range.js';
import { withinMotion } from './motion.js';
import { nowWords, seriesRow } from './chips.js';
import { saveSimilar, readSimilar } from '../4-save/save-similar.js';
import { deviceKeys } from './device-keys.js';
import { writeId as writeIdOf } from '../1-model/ids.js';

const amberKey = async () => (await deviceKeys().catch(() => null))?.markKnot ?? null;
import { readContext, chipTexts } from '../1-model/context.js';
import { takeWords } from '../1-model/context-edit.js';
import { msOf } from '../1-model/time.js';
import { BLACK } from './player.js';
import { knownTakes, searchKnown, handedOn, handedKey } from '../8-join/known.js';
import { OTHERS } from '../8-join/tide.js';
import { readHello } from '../8-join/join.js';
import { inOneLook } from '../2-storage/webdav.js';
import { work } from './bloom-work.js';
import { note as debugNote } from './debug.js';
import { firstOf, fadeOver, shown, allowed } from './ahead.js';
import { isEcho } from './media.js';

export function similarFlow(A) {
  const s = { look: null, entries: [], playing: null, cmp: null, carried: null };
  // 20.11.: what a card shows (picture, chips) is kept per take, not per result: while one types, the results change
  // with every letter (and are empty in between); a take that comes back gets its picture and chips at once. Before,
  // a key loaded once was never loaded again, and a take that came back stayed empty.
  const got = new Map(), loading = new Map(); // take → { thumb, words, at } · take → true while it loads
  const WAIT_MS = 8000, AT_ONCE = 8; // 22.12.: 4 – behind a line of 80 ms a picture takes ≈ 0.3 s, most of it waiting
  const takeKey = (e) => e.chain?.key ?? e.pieces?.[0]?.path ?? e.key;
  const dress = (e) => { const g = got.get(takeKey(e)); if (g) Object.assign(e, g); return e; };
  /** The words of a take straight from the index (30.11., user: in the browser the cards showed no chips – they waited for
   * the context wavelet, which from a sharing point far away may come late or not at all). The wavelet still fills in later. */
  const wordsOfChain = (c) => { const out = []; for (const d of c?.defs?.values() ?? []) if (d.kind === 'x' && d.id) out.push(...(A.index.tables.strands.get(idKey(d.id))?.words ?? [])); return [...new Set(out)].slice(0, 6); };

  /** The take chain that holds a strand (x) key, from the index. */
  const chainOf = (key) => {
    const { index } = A;
    if (index.tables.chains.has(key)) return index.tables.chains.get(key);
    for (const k of index.tables.weave.get(key) ?? []) { const c = index.tables.chains.get(k); if (c) return c; } // the chains that define it, in the order they came (22.12.: every chain was gone through for every hit – 600 takes ≈ 1 s, 2,000 ≈ 10 s, on every refresh)
    return null;
  };
  const words = () => [...nowWords(A.st.context, A.st.sticky).map((w) => w.text), ...String(A.data.typing ?? '').split(/\s+/)].filter(Boolean);

  // ---------- chains in the lagoon (21.11., user): what lies on top decides where it opens ----------
  /** search: ?( ) on top · template: an empty take _() waiting · series: a line of two takes or more. */
  const kindOf = (c) => { const top = c?.lines?.[0]?.text ?? ''; if (/\{:\?\.\d+\}|\?\(/.test(top)) return 'search'; if (/_\(\)/.test(top)) return 'template'; return (top.match(/:chain\.\d+/g) ?? []).length >= 2 ? 'series' : null; };
  const wordsOfSearch = (c) => (c?.defs.get('?.1')?.body?.items ?? []).filter((i) => i.t === 'value').map((i) => i.text);
  const timeOf = (c) => { try { return msOf(String(c?.head?.["'t"] ?? '')) || 0; } catch { return 0; } };
  /** The series holding the results, and the searches for these words (none typed: the newest six). */
  function chainsBeside(takes, ws) {
    const { index } = A, out = [], seen = new Set(takes.map((e) => e.key));
    const put = (c, kind, extra = {}) => { if (!c || seen.has(c.key)) return; seen.add(c.key); out.push(dress({ key: c.key, kind, chain: c, words: [], t: timeOf(c), person: c.head?.['@'] ?? '', device: c.head?.id?.q ?? null, sharing: [c.from?.store].filter(Boolean), thumb: null, ...extra })); };
    for (const e of takes) for (const k of index.tables.weave.get(e.chain?.key) ?? []) { const c = index.tables.chains.get(k); if (kindOf(c) === 'series') put(c, 'series'); }
    const want = new Set(ws.map((w) => w.toLowerCase()));
    const searches = [...index.tables.similar].map((k) => index.tables.chains.get(k)).filter(Boolean).sort((a, b) => timeOf(b) - timeOf(a));
    for (const c of want.size ? searches.filter((c) => wordsOfSearch(c).some((w) => want.has(w.toLowerCase()))) : searches.slice(0, 6)) put(c, 'search', { words: wordsOfSearch(c) });
    return out.slice(0, 40);
  }
  /**
   * A saved similar opened (21.11., G4c): its words and choices, its Weite – and what its top line shows: the take
   * window with its take or line (as a guest), the lagoon with its elements exactly so, the element shown single.
   */
  async function openSearch(e) {
    const at = waveletOf(e.chain);
    let r = null;
    try { r = at ? readSimilar(new TextDecoder().decode(await at.store.read(at.path))) : null; } catch { r = null; }
    s.search = { key: e.key, words: r?.words ?? wordsOfSearch(e.chain) };
    A.data.search = s.search; A.data.kindLagoon = null;
    navigator.vibrate?.(8);
    if (r) {
      A.dispatch({ type: 'filters', filters: chosenIn(r, A.st.filters) });
      const v = r.view, chainNamed = (name) => { const d = e.chain?.defs.get(name); return d?.id ? A.index.chain(writeIdOf(d.id)) : null; };
      const focus = v.focus ? chainNamed(v.focus) : null;
      if (focus) { const refs = kindOf(focus) === 'series' ? [...new Set((focus.lines?.[0]?.text ?? '').match(/:chain\.\d+/g) ?? [])].map((n) => focus.defs.get(n.slice(1))?.id).filter(Boolean).map((id) => A.index.chain(writeIdOf(id))).filter(Boolean) : [focus]; guestLine(refs, false); }
      s.lookRun = (s.lookRun ?? 0) + 1; // no pile of the tide any more
      s.look = v.elements.length ? v.elements.map(chainNamed).filter(Boolean).map((c) => dress({ key: c.key, chain: c, words: [], t: timeOf(c), person: c.head?.['@'] ?? '', device: c.head?.id?.q ?? null, sharing: [c.from?.store].filter(Boolean), thumb: null })) : null;
      A.dispatch({ type: 'similar', level: !focus && !v.empty ? 'full' : 'many' });
      refresh();
      if (v.pick) { const target = s.entries[v.pick - 1]; if (target) pick(target.key); }
      return true;
    }
    return refresh();
  }
  function closeSearch() { s.search = null; A.data.search = null; s.look = null; refresh(); }
  /** A kind's bubble spread or tapped: its own lagoon in Similar (21.11.); pulled down = the lagoon of takes again. */
  function openKind(k) { A.data.kindLagoon = k; navigator.vibrate?.(8); if (A.st.similar === 'closed') A.dispatch({ type: 'similar', level: 'many' }); refresh(); }
  function closeKind() { A.data.kindLagoon = null; refresh(); }
  /** Where a chain's wavelet lies: { store, path } (the sharing point by its name). */
  const waveletOf = (c) => { const f = c?.from; const src = (A.sources ?? []).find((x) => x.name === f?.store); return src && f?.path ? { store: src.store, path: f.path } : null; };
  /** A series card: its takes into the line (an earlier sequence taken over, 21.11.), as someone else's (a guest line) until changed. */
  async function seriesToLine(e) {
    const c = e.chain, top = c?.lines?.[0]?.text ?? '';
    const names = [...new Set(top.match(/:chain\.\d+/g) ?? [])].map((n) => n.slice(1));
    const chains = names.map((n) => c.defs.get(n)?.id).filter(Boolean).map((id) => A.index.chain(writeIdOf(id))).filter(Boolean);
    return guestLine(chains, true);
  }
  /** Chains (takes) into the line as someone else's (a guest line) until changed; close: Similar goes. */
  function guestLine(chains, close) {
    if (!chains.length) return false;
    A.data.guestAt ??= {};
    const takes = chains.map((tc, i) => {
      const at = A.media.visualOf(tc), lies = waveletOf(tc), id = `guest:${lies?.path ?? tc.key}`;
      A.data.guestAt[id] = { ...(at ?? {}), chainStore: lies?.store ?? null, chainPath: lies?.path ?? null };
      if (at) A.media.picOf(at).then((url) => { if (url) { A.data.thumbs[id] = url; A.paint(); } }, () => {});
      return { id, ms: 0, t: i, context: '', kinds: [...tc.defs.values()].map((d) => d.kind).filter((k) => ['v', 'a', 'x'].includes(k)) };
    });
    for (const [i, tc] of chains.entries()) A.media.contextTextOf(tc).then((text) => { if (!text) return; A.dispatch({ type: 'lines', lines: A.st.lines.map((l) => (l.guest ? { ...l, takes: l.takes.map((x, k) => (k === i ? { ...x, context: text } : x)) } : l)) }); }, () => {});
    navigator.vibrate?.(15);
    A.dispatch({ type: 'lines', lines: [...A.st.lines.filter((l) => !l.guest), { id: 'guest', guest: true, sticky: '', takes }] });
    A.dispatch({ type: 'at', at: 0 });
    if (close) A.dispatch({ type: 'similar', level: 'closed' });
    return true;
  }
  /** A template card: its context becomes one's own series – the takes are taken one after another (21.11.). */
  async function takeOver(e) {
    const text = await A.media.contextTextOf(e.chain).catch(() => '');
    if (!text) return A.shake('context');
    navigator.vibrate?.(15);
    A.dispatch({ type: 'context', text });
    return A.dispatch({ type: 'similar', level: 'closed' });
  }
  /** Spread on a template card: the lagoon bundled by its elements, in its order. */
  async function bundleBy(e) {
    const text = await A.media.contextTextOf(e.chain).catch(() => '');
    const elements = seriesRow(text ?? '', '').flatMap(function flat(n) { return n.take ? [n.words.map((w) => w.text)] : n.children.flatMap(flat); });
    if (!elements.length) return null;
    return A.dispatch({ type: 'filters', filters: { ...A.st.filters, group: { by: 'template', level: 0 }, cross: null, value: { ...A.st.filters.value, template: elements, cell: null }, open: null } });
  }
  /**
   * ↑ with Similar open (21.11., G4c): the take window and the lagoon as they are, as a similar chain to share – the
   * take in the window (the chosen line, an earlier take) or empty, the element shown single, and – the lagoon chosen –
   * its elements exactly so; words, strands, choices and the Weite as its meta. → path
   */
  /**
   * The lagoon chosen, ↑ (21.11., user: what goes over is the choice): its question – words, kinds, sharing points, who,
   * time, letters, dune, how far – opening as it is seen (full or many, the take window empty for her own take); no
   * line of mine, no results: she sees what she may see (G4c).
   */
  async function shareLagoon() {
    const st = A.st, f = st.filters;
    const ws = s.search ? s.search.words : st.strands.x ? words() : [];
    const day = (ms) => new Date(ms).toISOString().slice(0, 10).replace(/-/g, '.');
    const meta = { words: ws, kinds: ['v', 'x', 'a'].filter((k) => st.strands[k]), persons: f.value.name ?? [], sharingPoints: (f.value.sharing ?? []).map((label) => ({ label })), // persons chosen are sharing points now (27.11.)
      time: f.on.date && f.value.date ? `${day(f.value.date[0])}_${day(f.value.date[1])}` : null, letters: f.value.initial ?? [], dune: f.value.dune?.[0] ?? null, weite: f.range ?? null };
    const saved = await saveSimilar(A.store, meta, { device: A.device, person: A.person, markKnot: await amberKey(), empty: st.similar !== 'full' }).catch((err) => { console.warn('lagoon', err); return null; });
    if (!saved) return null;
    A.data.shareChain = saved.path;
    A.reindex();
    return saved.path;
  }
  /** The element shown single, ↑ (21.11.): it goes over as a line of mine pointing to it; her name offered (foreign: G4a). */
  async function shareElement() {
    const e = A.data.picked ?? (A.data.entries ?? []).find((x) => x.key === A.st.pick);
    return e ? A.take.shareElement(e) : null;
  }
  /** The single view plays the lagoon's elements one after another when they were kept (21.11.): the next after this one. */
  function playOn() {
    if (A.st.similar !== 'single' || !s.look) return;
    const i = s.entries.findIndex((e) => e.key === A.st.pick), next = s.entries[i + 1];
    if (next) setTimeout(() => { if (A.st.similar === 'single') pick(next.key); }, 500);
  }

  /** Results now, as view entries (pictures and chips fill in later). */
  function compute() {
    const f = A.st.filters;
    A.likeness?.apply(A.index); // a named face is a word of the takes it is seen in (likeness-flow.js, 02.12.)
    if (s.look) { choices(s.look); const shown = s.look.filter((e) => passes(e, f) && inBundle(e, f.value.bundle, f)); for (const e of shown) e.near = null; const all = byDunes(shown, f), apart = apartOf(all, A.data.compose); return apart ? [...all.filter((e) => !e.aside), ...all.filter((e) => e.aside)] : all; } // those set aside last, whatever sorts the others (22.12.)
    const range = { ...wideOpen(), ...f.range }; // how far it looks in each sense (21.11., similar-range.js)
    // the earlier ones of a strand (27.11., user: zoomed open on the context, the picture, the sound = what came before,
    // by date, chosen by the rails): one's own takes with that strand, newest first – only what is being typed narrows them
    const back = f.earlier ?? null;
    const wrote = back ? String(A.data.typing ?? '').split(/\s+/).filter(Boolean) : s.search ? s.search.words : A.st.strands.x ? words() : []; // the take's context strand on = its words count (21.11., user); a search chain opened: its words
    let at = has('map') ? dunesIn(wrote) : { rest: wrote, dunes: [] }; // a dune written as text (29.11., user: coordinates, a map link, geo:, ///): no word to look for – it chooses where, as a tap on the map does. No map in this app (1-model/has.js): a word like any other, a choice nobody could see or lift is none (29.12.)
    if (has('map') && !at.dunes.length && !back && !s.search && A.st.strands.x) { // bare words are takes of their own: "50.94, 6.96" written with a blank lies in the first two to four of the series
      const lead = String(A.st.context ?? '').trim().split(/\s+/);
      for (const n of [4, 3, 2]) { const p = lead.length >= n ? duneOf(lead.slice(0, n).join(' ')) : null; if (p) { at = { rest: wrote.filter((w) => !lead.slice(0, n).includes(w)), dunes: [p] }; break; } }
    }
    // a town's name written while a map is shown (29.11., user: „nach Ortsbezeichnungen suchen“ · „Instagram-Export … meist
    // Ortsnamen“): its surroundings are chosen, as written coordinates are, and it is no word to look for – with no map
    // shown the word stays a word (a take may be called so). The towns: those of the base map in the app (basemap.js townsOf)
    if (towns && !back && !s.search && mapShown(f)) {
      const named = at.rest.map((w) => [w, townNamed(towns, w)]);
      if (named.some(([, t]) => t)) at = { rest: named.filter(([, t]) => !t).map(([w]) => w), dunes: [...at.dunes, ...named.filter(([, t]) => t).map(([, t]) => ({ lat: t.lat, lon: t.lon }))] };
    }
    const written = at.rest;
    writtenDunes(at.dunes);
    const typing = Boolean(A.st.typing); // the last word is still being typed: its beginning counts (28.11., Textsuche ①)
    if (A.st.similar !== 'closed') A.lantern?.ask(written, { typing }); // large sharing points are asked for these words from far (29.11., lantern.js)
    if (A.st.similar !== 'closed' && A.lantern?.names.length) A.lantern.chosen(f).catch(() => {}); // … and for the dune or person chosen (30.11.: their takes come from the atolls by dune and by who)
    if (A.st.similar !== 'closed' && A.lantern?.names.length && !written.length) { A.lantern.span?.(f).catch(() => {}); A.lantern.letters?.(f).catch(() => {}); } // every search shows takes, never only numbers (04.12., user): a time span, letters – their takes, all of them
    s.written = written;
    // every word with how near it is to what was written (29.11., user: „von direkt langsam abfaden“): the card fades by it
    const weights = written.length ? wordWeights(written, range.x, A.index.tables.context, { typing, lang: A.lang ?? 'de' }) : null;
    const ws = weights ? [...weights.keys()] : written, nearOf = new Map();
    for (const [w, k] of weights ?? []) for (const key of A.index.tables.context.get(w) ?? []) if ((nearOf.get(key) ?? -1) < k) nearOf.set(key, k);
    const hits = similar(A.index, { words: ws, limit: back ? EARLIER_MAX : Infinity }); // all takes (29.11., user): the lagoon bundles or pages what does not fit
    { // the same person as in the take in the button (02.12., user: „ein Bild von der Person … alle finden“): the takes a face of it is seen in again, named or not
      const inButton = A.st.at < (A.st.lines.at(-1)?.takes.length ?? 0) ? A.st.lines.at(-1).takes[A.st.at] : null;
      let vKey = null; // its visual's key, from the chain it was kept as (take.id = the chain's path)
      if (inButton) for (const c of A.index.tables.chains.values()) if (c.from?.path === inButton.id) { const v = [...c.defs.values()].find((d) => d.kind === 'v' && d.id && !d.echo); vKey = v ? idKey(v.id) : null; break; }
      const have = new Set(hits.map((h) => h.key));
      for (const a of vKey && !back ? A.likeness?.alikeOf(vKey) ?? [] : []) {
        const entry = A.index.tables.strands.get(a.key);
        if (entry && !have.has(a.key)) { hits.push({ key: a.key, score: 1 - a.d, entry }); have.add(a.key); if (weights) nearOf.set(a.key, Math.max(nearOf.get(a.key) ?? 0, 1 - a.d)); }
      }
    }
    const before = new Map((s.all ?? s.entries).map((e) => [e.key, e]));
    const list = hits.map((h) => {
      let chain = chainOf(h.key), heardBy = false;
      if (isEcho(chain) && A.index.tables.chains.has(chain.below)) { chain = A.index.tables.chains.get(chain.below); heardBy = true; } // found by what was said in it (Whisper, 26.11.): the take itself
      const head = (heardBy ? chain.head : h.entry.head) ?? {};
      const old = before.get(h.key), near = weights ? (nearOf.get(h.key) ?? 0) * (heardBy ? 0.8 : 1) : null; // heard by Whisper: found through a model, a little further
      if (old) { old.near = near; return old; }
      return dress({ key: h.key, words: wordsOfChain(chain), t: (() => { try { return msOf(String(head["'t"] ?? '')) || 0; } catch { return 0; } })(), person: head['@'] ?? '', device: head.id?.q ?? null, sharing: [h.entry.from?.store].filter(Boolean), dune: head.id?.o ?? null, where: head['°'] ?? null, thumb: null, chain, heardBy, near });
    });
    const seen = new Set(), one = list.filter((e) => { const k = e.chain?.key ?? e.key; if (seen.has(k)) return false; seen.add(k); return true; }); // a take once, however many of its strands matched
    const own = (c) => !c || [...c.defs.values()].some((d) => ['v', 'a', 'x', 'l'].includes(d.kind)); // a line (only references to takes) is no result of its own (17.11.: every take showed twice)
    const now = (e) => !changedSince(e.chain, A.index.tables, (c) => own(c) && !isEcho(c)); // a take changed by the person it is from: once, as it is now (29.11., similar-view.js)
    const earlier = A.st.at < (A.st.lines.at(-1)?.takes.length ?? 0) ? A.st.lines.at(-1).takes[A.st.at] : null;
    const focus = { t: earlier?.t ?? Date.now(), cell: A.take?.here?.() ?? null, person: A.person?.label ?? '' }; // round the take in the button, else now
    const reach = { own: ['own'], write: (A.sources ?? []).filter((x) => x.write && x.name !== 'own').map((x) => x.name) };
    const strandOf = (e, k) => (k === 'x' ? Boolean(e.words?.length) || [...(e.chain?.defs?.values() ?? [])].some((d) => d.kind === 'x') : [...(e.chain?.defs?.values() ?? [])].some((d) => d.kind === k));
    const mine = (e) => (e.sharing ?? []).includes('own');
    const want = !back && range.v > 0 && A.motion ? `${range.v} ${A.motion.focusKey()}` : null; // the Weite of the picture: the nearest movements of the take in the button (motion.js, 28.11.)
    if (want !== s.motionAsked) { s.motionAsked = want; (want ? A.motion.focus(range.v) : Promise.resolve(A.data.motion = null)).then(() => refresh(), () => {}); }
    const hear = !back && range.a > 0 && A.cutsMusic ? `${range.a} ${A.motion?.focusKey?.()}` : null; // the Weite of Ton: alike music (cuts-music.js, 04.12.)
    if (hear !== s.soundAsked) { s.soundAsked = hear; (hear ? A.cutsMusic.focus(range.a) : Promise.resolve(A.data.sound = null)).then(() => refresh(), () => {}); }
    const found = (back ? one.filter((e) => own(e.chain) && now(e) && mine(e) && strandOf(e, back)) : withinMotion(withinMotion(applyRange(one.filter((e) => own(e.chain) && now(e)), range, focus, reach), range.v > 0 ? A.data.motion : null), range.a > 0 ? A.data.sound : null)).map((e) => { const k = kindOf(e.chain); if (k) e.kind = k; return e; });
    const beside = chainsBeside(found, ws);
    // 21.11. (user): the lagoon holds takes only; templates, series and saved similar lie as a bubble where they are used
    // (the row, the line, the top of Similar) – spread on it = their own lagoon, to choose from
    // my lines as a lagoon of their own (10.12., user: „über diese gelben Bubbles … suchen und nach Metadatenauswahl, z. B. nach Datum sortiert, mir … die lines anzeigen lassen“):
    // each line a card – its newest take's picture and time, the words of all its takes; what is written narrows them, the rails sort them
    const lineCards = (A.st.lines ?? []).map((l, n) => ({ l, n })).filter(({ l }) => l.takes?.length).map(({ l, n }) => {
      const last = l.takes.at(-1), wordsOfLine = [...new Set(l.takes.flatMap((t) => chipTexts(t.context ?? '').flat()))];
      return { key: `line:${n}`, kind: 'line', n, words: wordsOfLine.slice(0, 6), all: wordsOfLine, t: last.t ?? 0, person: A.person?.label ?? '', sharing: ['own'], dune: last.dune ?? last.o ?? null, get thumb() { return A.thumbOf?.(last) ?? A.data.thumbs?.[last.id] ?? null; }, count: l.takes.length }; // thumb read at every paint: the wake arrives later (10.12.)
    }).filter((e) => !written.length || written.every((w) => e.all.some((x) => x.toLocaleLowerCase('de').startsWith(String(w).toLocaleLowerCase('de')))));
    const kinds = { template: found.filter((e) => e.kind === 'template'), series: beside.filter((e) => e.kind === 'series'), search: beside.filter((e) => e.kind === 'search'), ask: A.pass?.entries(dress) ?? [], line: lineCards }; // ask: requests to pass on my takes (pass-flow.js)
    A.data.kindCounts = Object.fromEntries(Object.entries(kinds).map(([k, list]) => [k, list.length]));
    A.data.kindPics = Object.fromEntries(Object.entries(kinds).map(([k, list]) => [k, list.map((e) => e.thumb).filter(Boolean).slice(0, 4)]));
    const only = A.data.kindLagoon; // a kind's own lagoon is open
    const takes = only ? kinds[only] ?? [] : found.filter((e) => !e.kind);
    choices(takes);
    const shown = takes.filter((e) => passes(e, f) && inBundle(e, f.value.bundle, f) && inCell(e, f.value.cell, f)); // cell: a cell of the arranged lagoon opened (28.11.)
    return byDunes(shown, f);
  }
  /**
   * The order of what is shown. Dunes chosen (29.11., user: „abgefadet bei Ort; bei mehreren gewählten zuerst aus
   * allen gewählten und dann gleichmäßig von allen weiter weg“): nothing is cut off – what lies in a chosen area
   * comes first, then the others by how far they lie from the nearest chosen one, each fading with it (on top of how
   * alike its words are); the map's arrow turned = the farthest first. The lagoon sorted by another sense keeps that
   * order and still fades. No dune chosen: as before – zoomed in a zone = sorted by it, Ort near → far from here.
   */
  function byDunes(shown, f) {
    const chosen = f.on.dune ? f.value.dune ?? [] : [];
    if (!chosen.length) return f.group ? sortedBy(shown, f, { near: A.take?.here?.() }) : ordered(shown, f); // zoomed in a zone: sorted by it (21.11.); Ort: near → far from here (26.11.)
    const near = duneNear(shown, chosen, middleNow);
    for (const e of shown) e.near = (e.near ?? 1) * (near.get(e.key) ?? 0);
    if (f.group && f.group.by !== 'dune') return sortedBy(shown, f, { near: A.take?.here?.() });
    const dir = f.order?.dune === 'za' ? 1 : -1;
    return shown.map((e, i) => [e, i]).sort((a, b) => dir * ((near.get(a[0].key) ?? 0) - (near.get(b[0].key) ?? 0)) || a[1] - b[1]).map(([e]) => e);
  }

  /**
   * What the selection views offer to choose (17.11., they were empty): every name, sharing point and dune among the
   * results before the selection narrows them, so a choice can always be taken back. ≤ 12 each (the strip).
   */
  function choices(all) {
    const uniq = (xs) => [...new Set(xs.filter(Boolean))].slice(0, 12).map((x) => ({ id: x, label: x }));
    const stores = (A.sources ?? []).map((x) => x.name);
    A.data.similarLists = { ...(A.data.similarLists ?? {}), names: uniq(all.map((e) => e.person)), sharing: uniq([...stores, ...all.flatMap((e) => e.sharing ?? [])]), dunes: uniq(all.map((e) => e.dune)) };
    A.data.similarLists.all = all; // what the rails list: every result before a choice narrows them (26.11.)
    marksNow();
    const members = {}; // who appears in which sharing point – a sharing point's persons in the who strip (26.11.; rings 21.11.)
    for (const e of all) for (const sp of e.sharing ?? []) if (e.person) (members[sp] ??= new Set()).add(e.person);
    A.data.similarLists.reach = (A.sources ?? []).map((x) => ({ name: x.name, write: Boolean(x.write), own: x.name === 'own', persons: [...(members[x.name] ?? [])].slice(0, 6) }));
    // the swarm, concretely (18.12., user: „Person (alle Geräte und andere metadaten … dieser) oder gerät (alle Personen die
    // darauf Zugang …)“): someone's devices, a device's someones, the devices that brought takes to a sharing point – read
    // from who made which take on which device; one step only, so a choice never spreads to everything
    const devicesOf = {}, personsOf = {}, spDevices = {}, put = (m, k, v) => (m[k] ??= new Set()).add(v), arrays = (m) => Object.fromEntries(Object.entries(m).map(([k, v]) => [k, [...v]]));
    for (const e of all) { if (e.person && e.device) { put(devicesOf, e.person, e.device); put(personsOf, e.device, e.person); } if (e.device) for (const sp of e.sharing ?? []) if (sp !== 'own') put(spDevices, sp, e.device); }
    Object.assign(A.data.similarLists, { devicesOf: arrays(devicesOf), personsOf: arrays(personsOf), spDevices: arrays(spDevices) });
    mapOf(all.map((e) => e.dune));
  }

  /**
   * Dunes written as text (29.11., 1-model/dune-text.js) choose where: each becomes the area round it (H3 resolution 4,
   * ≈ 1,770 km² ≈ 42 km across – the cell of a take, ≈ 250 km², would miss what lies just over its edge), chosen like
   * a tap on the map; the dune's rail opens so it is seen. Taken out of the text again = no longer chosen. Three
   * words (///) cannot be looked up here: said once in the line below, nothing chosen.
   */
  let dunesKey = '', dunesOf = [];
  let towns = null; // the base map's towns, once a map was shown
  const mapShown = (f) => railsOpen(f).includes('dune') || f.full === 'dune' || [f.group, f.cross, ...(f.more ?? [])].some((g) => g?.by === 'dune');
  /**
   * A dune written under the map (30.11.): coordinates, a map link, geo: (1-model/dune-text.js) or a town of the base map –
   * its surroundings (H3 resolution 4, ≈ 1,800 km²) join what is chosen; ///what3words: said that it needs its key.
   * → true = chosen · false = not understood
   */
  async function chooseWritten(text) {
    const p = duneOf(text) ?? townNamed(await townsOf().catch(() => []), text);
    if (p?.w3w) { A.say?.(A.t?.('dune.w3w') ?? '///'); return false; }
    if (p?.lat == null) return false;
    const cell = await import('../5-take/where.js').then(({ cellAt }) => cellAt(p.lat, p.lon, 4)).catch(() => null);
    if (!cell) return false;
    const f = A.st.filters, now = [...new Set([...(f.value.dune ?? []), cell])];
    A.dispatch({ type: 'filters', filters: { ...f, value: { ...f.value, dune: now }, on: { ...f.on, dune: true }, open: 'dune', opened: [...railsOpen(f).filter((z) => z !== 'dune'), 'dune'] } });
    return true;
  }
  function writtenDunes(list) {
    const key = JSON.stringify(list);
    if (key === dunesKey) return;
    dunesKey = key;
    if (list.some((p) => p.w3w)) A.say?.(A.t?.('dune.w3w') ?? '///');
    const points = list.filter((p) => p.lat != null);
    import('../5-take/where.js').then(({ cellAt }) => Promise.all(points.map((p) => cellAt(p.lat, p.lon, 4)))).then((cells) => {
      if (key !== dunesKey) return;
      const f = A.st.filters, kept = (f.value.dune ?? []).filter((id) => !dunesOf.includes(id)), now = [...new Set([...kept, ...cells])];
      const same = now.length === (f.value.dune ?? []).length && now.every((id) => (f.value.dune ?? []).includes(id));
      dunesOf = cells;
      if (same) return;
      A.dispatch({ type: 'filters', filters: { ...f, value: { ...f.value, dune: now }, on: { ...f.on, dune: now.length > 0 }, ...(cells.length ? { open: 'dune', opened: [...railsOpen(f).filter((z) => z !== 'dune'), 'dune'] } : {}) } });
    }).catch(() => {});
  }

  /** The dunes as a map (22.11.): when Ort is open, the areas at its zoom step, their outlines from h3 (loaded once). */
  let mapKey = '';
  /**
   * The groups' bubbles for the map (29.11., user: „auf der Karte someones und sharing points“): what the engine last
   * read of every group (sharing-engine.js whereAll) as marks for the time chosen and what is chosen at wer; each with
   * the middle of its cell (null until the library is loaded: not drawn). Kept beside the lists the painters get.
   */
  /** The land under a map moved by the fingers (30.11.): the cards of what it shows now and of what lay round the takes, together. */
  function landFor(id, moved = null) { // moved (10.12., user: „die Karte soll laden, wenn ich sie bewege“): (view) → the view the fingers show now – its tiles are read while they move, drawn when they let go
    import('./paint-over.js').then(({ shownView }) => {
      const v0 = shownView(id), a = aroundOf(A.data.duneMap ?? []);
      if (!v0) return;
      if (moved) { warmTiles(moved(v0)).catch(() => {}); return; } // nothing drawn under the fingers: it would reset the map they hold
      const v = v0;
      const view = a ? { lon0: Math.min(v.lon0, a.lon0), lon1: Math.max(v.lon1, a.lon1), lat0: Math.min(v.lat0, a.lat0), lat1: Math.max(v.lat1, a.lat1) } : v;
      baseOf(view).then((base) => { if (base) { A.data.duneBase = base; A.paint(); } }, () => {});
    }, () => {});
  }
  function marksNow() {
    const f = A.st.filters, wheres = A.engine?.whereAll?.() ?? [];
    const span = f.on.date ? f.value.date : null, chosen = f.on.sharing ? f.value.sharing ?? [] : [];
    const swarms = wheres.length ? swarmMarks(wheres, { span, chosen }) : [];
    // every sharing point where its takes were made (05.12., user: „Sharing points und swarm auf der map“): a card beside the groups' bubbles; a group that shows as a swarm keeps its bubble
    const points = withSwarms(pointMarks(A.data.similarLists?.all ?? [], { span, chosen, skip: [...new Set(swarms.map((m) => m.label))], texts: { own: A.person?.label || 'own' } }), wheres, { span, chosen }); // a group without a dune of its own: there, with its swarm
    const marks = [...swarms, ...points].map((m) => ({ ...m, at: middleNow(m.cell) })).filter((m) => m.at);
    // the bubble that is open (gestures-take.js onMapWho): still there in this time? its someone still among them? her connections for the ring
    const was = A.data.mapWho ?? null, i = was ? marks.findIndex((m) => m.label === was.label && m.cell === was.cell) : -1;
    const one = i >= 0 && was.someone ? marks[i].who.findIndex((p) => (p.id ?? p.label) === was.someone) : -1;
    if (was && i < 0) A.data.mapWho = null;
    const opened = i < 0 ? null : { i, j: one >= 0 ? one : null, kinds: one >= 0 ? [...new Set((A.engine?.waysFor?.(marks[i].who[one]) ?? []).map((x) => x.kind))] : [] };
    A.data.similarLists = { ...(A.data.similarLists ?? {}), marks, opened, nest: wheres.length ? Object.fromEntries(nestOf(wheres)) : {} };
  }
  /** One look at the groups for the map: at most every minute while a map is shown (the engine reads ≤ 6 groups, each at most every 5 min). */
  let lookedWhere = 0;
  function lookWhere() {
    if (!A.engine?.lookWhere || Date.now() - lookedWhere < 60_000) return;
    lookedWhere = Date.now();
    const before = JSON.stringify(A.engine.whereAll?.() ?? []);
    Promise.resolve(A.engine.lookWhere()).then(() => { if (JSON.stringify(A.engine.whereAll?.() ?? []) !== before) { mapKey = ''; refresh(); } }, () => {});
  }
  /** The map made ready ahead (02.12., user: „das Karten laden dauert sehr lange“): the h3 library (≈ 550 kB), the towns (one
   *  wavelet) and the cards round here (≤ 16 tiles; 22.12.: before, every tile of the world, and the wakes waited behind them)
   *  are loaded in idle time a few seconds after the start – opening the map then only draws. */
  function warmMap() {
    if (!has('map')) return;
    if (!towns) townsOf().then((t) => { towns = t; }, () => {});
    import('../5-take/where.js').then((w) => w.warm?.(), () => {});
    const p = A.take?.herePoint?.() ?? middleGuess(), [lat, lon] = Array.isArray(p) ? p : [p.lat, p.lon];
    warmTiles({ lat0: lat - 6, lat1: lat + 6, lon0: lon - 7, lon1: lon + 7 }).catch(() => {});
  }
  let askedHere = 0;
  function mapOf(dunes) {
    const f = A.st.filters;
    const by = [f.group, f.cross, ...(f.more ?? [])].find((g) => g?.by === 'dune' && bundled(g)) ?? null; // the dune arranges the lagoon (28.11.): the map fills it, at that step
    if (!by && !railsOpen(f).includes('dune')) return;
    const level = by ? by.level : f.group?.by === 'dune' ? f.group.level : 2, taken = areasOf(dunes, level);
    lookWhere();
    if (A.settings?.showHere !== false && !A.take?.herePoint?.() && Date.now() - askedHere > 60_000) { askedHere = Date.now(); Promise.resolve(A.take?.hereAgain?.()).then(() => { if (A.take?.herePoint?.()) A.paint(); }, () => {}); } // the own position for the map, once a minute at most while it is shown (02.12.)
    if (!towns) townsOf().then((t) => { towns = t; }, () => {}); // for a town written by its name (compute)
    // where groups took someone in, at any time (29.11.): their areas belong to the map too, so it need not move when a group's bubble appears with the time
    const met = [...new Set(swarmMarks(A.engine?.whereAll?.() ?? []).map((m) => parentCell(m.cell, MAP_RES[Math.max(0, Math.min(2, level))])).filter(Boolean).map((id) => `o_${id}`))].filter((id) => !taken.some((a) => a.id === id));
    const areas = [...taken, ...met.map((id) => ({ id, n: 0 })), ...(f.value.dune ?? []).filter((id) => /^o_[0-9a-f]{15,16}$/i.test(id) && !taken.some((a) => a.id === id) && !met.includes(id)).map((id) => ({ id, n: 0, exact: true }))]; // a chosen area without takes (a dune written as text, 29.11.; marked by a finger, 02.12.): its outline on the map all the same – as it lies, never drawn larger or moved (exact, 05.12.), so what a finger marked stays one piece
    const here = areas.length ? null : A.take?.here?.() ?? null;
    const key = areas.length ? areas.map((a) => a.id + a.n + (a.exact ? 'x' : '')).join() : `none:${here ?? ''}`;
    if (key === mapKey) return;
    mapKey = key;
    import('../5-take/where.js').then(async ({ outlineOf, centre }) => {
      const shapes = [], began = Date.now();
      let lost = null;
      for (const [a, poly] of await Promise.all(areas.map(async (a) => [a, await outlineOf(a.id).catch((err) => { lost ??= err; return null; })]))) if (poly) shapes.push({ ...a, poly }); // all at once (02.12.)
      logStep('map', `areas ${areas.length} drawn ${shapes.length}`, areas.length && !shapes.length ? lost ?? 'no outline' : null, Date.now() - began); // 30.11.: in the APK the map stayed empty – the log says where it stopped
      if (!shapes.length) { // no take carries a dune (29.11., user: in the APK the map stayed empty): the land all the same – round where this device is, else the middle of the base map – with no hexagon on it
        const c = here ? await centre(here).then((x) => [x.lat, x.lon], () => null) : middleGuess(); // no position (Safari, 18.12.): the device's time zone, not the sea at 0° 0°
        if (c) { const d = here ? 0.6 : 1; shapes.push({ id: NO_DUNE, n: 0, poly: [[c[0] - d, c[1] - d], [c[0] - d, c[1] + d], [c[0] + d, c[1] + d], [c[0] + d, c[1] - d]] }); }
      }
      if (mapKey !== key) return;
      A.data.duneMap = shapes;
      marksNow(); // the library is there now: the groups' bubbles know their middles
      A.paint();
      const mid = shapes[0]?.id === NO_DUNE ? shapes[0].poly : null; // no take with a dune: the cards 9° up and down, 12° left and right of the middle (≤ 30) – the rail is far wider than high
      const base = await baseOf(mid ? { lon0: mid[0][1] - 12, lon1: mid[2][1] + 12, lat0: mid[0][0] - 9, lat1: mid[2][0] + 9 } : aroundOf(shapes)).catch((err) => { logStep('map', 'land', err); return null; }); // the land under them, from the cards in the app (26.11.)
      logStep('map', `land ${base ? `${base.land?.length ?? 0} shapes, ${base.town?.length ?? 0} towns` : 'none'}`, base ? null : 'no cards');
      if (mapKey === key && base) { A.data.duneBase = base; A.paint(); }
    }).catch((err) => { logStep('map', 'where.js', err); A.data.duneMap = null; });
  }

  /**
   * Picture and chips of one take (20.11.), each as soon as it is there. Each read has its own time limit, so one
   * slow or hanging wavelet (a sharing point far away) no longer keeps every other card empty; what is missing is asked
   * again at the next change. → { at, words?, thumb?, sound }
   */
  const limit = (job, ms) => Promise.race([job, new Promise((done) => setTimeout(() => done(null), ms))]);
  async function load(e, put) {
    // 26.11. (user: cards stayed without picture): what arrives after the limit is still put into its card – the limit
    // only frees its turn in the queue, it no longer throws the late answer away.
    if (e.chain) {
      const at = A.media.visualOf(e.chain);
      const text = A.media.contextTextOf(e.chain).catch(() => null), pic = A.media.picOf(at).catch(() => null);
      text.then((t) => { if (t != null) put({ at, sound: A.media.soundOf?.(e.chain) ?? null, words: readContext(t).gestures.flatMap((g) => g.chips.map((c) => c.text)).slice(0, 6) }); });
      A.media.heardOf?.(e.chain).then((h) => { if (h) put({ heard: takeWords(h).map((w) => w.text).slice(0, 8) }); }, () => {}); // what was said in it (Whisper, 26.11.)
      pic.then((thumb) => { if (thumb) put({ at, thumb }); });
      await Promise.all([limit(text, WAIT_MS), limit(pic, WAIT_MS)]); // chips and picture each on their own: one that hangs does not hold the other
      return;
    }
    if (e.pieces?.length) { /* a card with nothing to show (an account found, its takes elsewhere) stays plain */ const pic = A.media.picOf({ store: e.pieces[0].from, path: e.pieces[0].path }).catch(() => null); pic.then((thumb) => { if (thumb) put({ thumb }); }); await limit(pic, WAIT_MS); }
  }
  /** Fill the cards, AT_ONCE takes at a time (before: one after another, and a hanging one stopped all). */
  async function fill(list) {
    const todo = list.filter((e) => e.kind !== 'line').filter((e) => { const g = got.get(takeKey(e)); if (g) dress(e); return !(g?.thumb && g?.words) && !loading.has(takeKey(e)); });
    const put = (k) => (g) => {
      got.set(k, { ...got.get(k), ...g });
      for (const x of [...s.entries, ...(s.look ?? [])]) if (takeKey(x) === k) Object.assign(x, x.pieces ? { thumb: g.thumb ?? x.thumb } : g); // every card of this take, also the one shown now
      if (A.data.picked && takeKey(A.data.picked) === k) { Object.assign(A.data.picked, A.data.picked.pieces ? { thumb: g.thumb ?? A.data.picked.thumb } : g); sound(); }
      A.paint();
    };
    const next = async () => {
      for (let e = todo.shift(); e; e = todo.shift()) {
        const k = takeKey(e);
        if (loading.has(k)) continue;
        loading.set(k, true);
        try { await load(e, put(k)); } finally { loading.delete(k); }
      }
    };
    await Promise.all(Array.from({ length: AT_ONCE }, next));
  }

  /** The four pictures of every bundle: of what is here, and the newest of the far sharing points for the times whose bundle holds fewer (lantern.js peek, 22.12.). */
  function bundlePictures(all, eff, extra) {
    const list = bundlesOf(all, eff) ?? [];
    fill(list.flatMap((g) => g.entries.slice(0, 4)));
    const step = eff.group.by === 'date' ? LADDERS.date[eff.group.level] : null, there = step && extra ? extra(step) : null;
    if (!there?.size) return;
    const have = new Map(list.map((g) => [g.key, g.entries.length]));
    A.lantern.peek?.([...there.keys()].filter((k) => (have.get(k) ?? 0) < 4)).catch(() => {});
  }
  /** So few takes that nothing is bundled: those of the far sharing points come whole (22.12.: they were counted but never shown – a sharing point with fewer than MANY takes stayed invisible until a word found them). */
  function fewThere(f, extra) {
    if (!extra || f.group || f.value?.bundle || f.value?.cell) return;
    const there = extra('year');
    if (there?.size) A.lantern.peek?.([...there.keys()], MANY).catch(() => {});
  }
  /**
   * What Similar opens with, ahead (22.12., user: „lines direkt verfügbar wakes ansehbar“): WARM_MS after the index changed, while it is
   * closed, nothing is taken and the phone saves no data – the pictures of its bundles, or of the first takes, are read and kept.
   */
  const WARM_MS = 1500, WARM_TAKES = 24;
  function warm() {
    clearTimeout(s.warmTimer);
    s.warmTimer = setTimeout(() => {
      if (A.st.similar !== 'closed' || A.st.rec !== 'idle' || !A.index || !allowed()) return;
      try {
        const f = A.st.filters, extra = lanternCounts(f), all = compute(), eff = autoGroup(f, all, { extra });
        if (bundled(eff.group)) bundlePictures(all, eff, extra); else { fewThere(f, extra); fill(all.slice(0, WARM_TAKES)); }
      } catch { /* not ready: at the next change */ }
    }, WARM_MS);
  }

  /** The far takes per date key, only when nothing narrows but time and who (lantern.js counts): (step) → Map | null. */
  function lanternCounts(f) {
    if (!A.lantern?.names.length || s.written?.length || f.earlier) return null;
    return (step) => A.lantern.counts(step, f);
  }
  /** Which bundle, cell and grouping the lagoon shows: another one = the plane starts unmoved. */
  const planeKey = (f) => JSON.stringify([f.value?.bundle ?? null, f.value?.cell?.parts ?? null, f.group ?? null, s.written ?? []]);
  /**
   * The lagoon one by one as a larger plane (29.11., user: „statt +n weiter scrollen oder mich bewegen wie in einer größeren
   * Ebene“): null while all cards fit the box (lagoonPoints), else { points, range, box } (similar-view.js planePoints).
   * With a map of likeness (similar-alike.js) the lagoon of Embedding Atlas instead (04.12., similar-lagoon.js): every take
   * a point where alike lies near, cards where there is room, turned and zoomed by A.data.lagoonView.
   */
  function plane() {
    const L = A.L, c = A.data.lagoon, f = c?.of === A.st.filters ? c.eff : A.st.filters, apart = apartOf(s.entries, A.data.compose), n = s.entries.length - apart; // those set aside have a row of their own (22.12.)
    if (!L?.similarBox || !n || bundled(f.group) || A.st.similar === 'single' || A.st.similar === 'closed') return null;
    const opts = { beside: L.wide && !L.full, k: L.k }, box = asideRow(apart, layoutOf(L.similarBox, f, L.k, A.data.duneMap ?? null, L.bottom).parts.inner, opts).rest;
    if (lagoonPoints(n, box, opts).length >= n) return null;
    const C = lagoonPlane(apart ? s.entries.slice(0, n) : s.entries, A.data.alike?.map ?? null, { box, view: A.data.lagoonView ?? {}, s: 52 * L.k, heaps: A.data.alike?.heaps ?? null, k: L.k });
    return C ?? { ...planePoints(n, box, opts), box };
  }
  /** After the plane moved (and after a refresh): pictures for what is in sight; at its far edge a far sharing point gives its next takes of that time. */
  function seen() {
    const P = plane();
    if (!P) return;
    const pan = panWithin(A.data.pan, P.range), shown = seenOn(P, P.box, pan);
    fill([...shown.map((p) => s.entries[p.i]).filter(Boolean), ...s.entries.slice(s.entries.length - apartOf(s.entries, A.data.compose))]);
    const b = A.st.filters.value?.bundle, edge = shown.some((p) => p.i >= s.entries.length - 6); // the last few in sight: more from far
    if (b && edge && A.lantern?.more(b.key)) A.lantern.open(b.key);
    else if (!b && edge && A.lantern?.moreWords?.()) A.lantern.further(); // words written: the next takes of a far sharing point, in turn (29.11.)
  }

  /** Refresh after the take or the filters changed. */
  function refresh() {
    if (A.st.similar === 'closed') { if (A.index) { try { compute(); } catch { /* not ready */ } A.paint(); warm(); } return; } // closed: only how many templates and series there are, for their bubbles (21.11.) – and the pictures it will open with (22.12.)
    const all = compute(), f = A.st.filters;
    s.all = all;
    // all takes (29.11., user: „alle verfügbaren Takes, gegebenenfalls geclustert oder scrollbar, zoombar“): bundled by date
    // when more than fit (a far sharing point's takes counted in), else one by one – more than the box holds lie on a plane that moves
    if (!s.look) A.alike?.ask(all); // the map of likeness for all of them (similar-alike.js): with it the lagoon (similar-lagoon.js)
    const lagoon = !s.look && A.alike?.covers?.(all), extra = s.look ? null : lanternCounts(f), eff = s.look || lagoon ? f : autoGroup(f, all, { extra }); // a lagoon of likeness shows every take as a point: no bundles by date (04.12.)
    A.data.lagoon = { of: f, eff, extra }; // what paint-similar.js draws and gestures-take.js opens
    s.entries = all;
    A.data.entries = s.entries;
    if (A.data.planeOf !== planeKey(f)) { A.data.planeOf = planeKey(f); A.data.pan = { x: 0, y: 0 }; A.data.lagoonView = { zoom: 1, yaw: A.data.lagoonView?.yaw ?? 0, pitch: A.data.lagoonView?.pitch ?? 0 }; } // another set: the plane starts unmoved, the lagoon whole (its turn stays)
    if (bundled(eff.group)) bundlePictures(all, eff, extra); // pictures only for what is seen: ≤ 4 per bundle
    else { fewThere(f, extra); if (plane()) seen(); else fill(s.entries); } // on the plane or the lagoon: what is in sight
    clearTimeout(s.aheadTimer); // the first results are read once they stay for 0.6 s (not at every typed letter), so a tap plays at once (21.11.)
    s.aheadTimer = setTimeout(() => A.media.ahead?.(firstOf(s.entries)), 600);
    A.paint();
  }

  /** The cards of a pile: one per hello or account, her takes in it. */
  const cardsOf = (items, from = 0) => byPerson(items.map((x) => ({ ...x, person: x.name ?? '' }))).map((g, i) => ({ key: `look:${from + i}`, person: g.person, words: [g.person].filter(Boolean), t: 0, sharing: [], pieces: g.entries, thumb: null, aside: Boolean(g.entries[0].aside) }));
  /** What who's rail over the button says of a pile: its folder, and how many wait there – those set aside wait for nothing. */
  const pileRail = (pile) => ({ pile, from: [{ key: `tide:${pile}`, label: pile, found: (s.look ?? []).filter((e) => !e.aside).length }], by: [] });
  /**
   * The moon's pile (or any sharing point's wavelets) as Similar, one card per hello or account. → more(items): cards that
   * were read later (those set aside, share-tide.js lookPile) come to them, as long as this pile is looked at (22.12.)
   */
  function lookAt(items) {
    const run = (s.lookRun = (s.lookRun ?? 0) + 1), pile = items[0]?.pile ?? null; // the moon opened a folder of its tide (18.12.): from it, heaped by who – the folder named on who's rail over the button
    s.look = pileOrder(cardsOf(items));
    let made = s.look.length;
    s.pileLook = null;
    A.data.compose = pile ? pileRail(pile) : null;
    A.dispatch({ type: 'similar', level: 'many' });
    refresh();
    s.entries = compute(); A.data.entries = s.entries; // the cards are there before one is picked
    const known = s.look.findIndex((e) => !e.aside && e.pieces.some((p) => p.pair || p.candidates?.length));
    if (known >= 0) pick(s.look[known].key);
    return (later) => {
      if (s.lookRun !== run || !(s.look || s.pileLook) || !later.length) return;
      const cards = cardsOf(later, made), add = (list) => pileOrder([...list, ...cards]);
      made += cards.length;
      if (s.pileLook) { s.pileLook = add(s.pileLook); return; } // someone lies in the line: they stand there when she is decided
      s.look = add(s.look ?? []);
      refresh();
    };
  }

  /**
   * A card tapped: the single view, it plays (a person's pieces one after another, from the first).
   * A hello whose person may be known already (her ID, or her name: known.js candidates), 16.11./17.11.: the account that
   * exists plays above (its first name sign and password gestures), the new device's takes play below in the take window.
   * ← → above = the next account of that name · ↑ on the button = the same person (her account, a new app password) ·
   * the single view squeezed away, then ↑ = a new account.
   */
  async function pick(key) {
    unasked();
    A.dispatch({ type: 'pick', key });
    const e = s.entries.find((x) => x.key === key);
    A.data.picked = e ?? null; // the single view keeps its result while the results change (20.11.)
    A.notePage?.open(e ?? null); // a note: read and shown whole in its window (note-view.js, 05.12.)
    const mine = queueOf(e);
    const folders = e?.pieces?.[0]?.pile === 'hello' ? e.pieces[0].candidates ?? [] : [];
    s.cmp = folders.length ? { key, folders, i: 0, from: e.pieces[0].from, mine } : null;
    if (!s.carried) recordedThere(e, folders[0] ?? null);
    if (s.cmp) { playBelow(mine); return showCandidate(); }
    stopBelow();
    tell();
    s.playing = { key, queue: mine, i: 0 };
    A.paint();
    const i = s.entries.indexOf(e); // the ones a swipe brings next (10.12., user: „direkt abspielen … wie wenn ich nach links und rechts wische“): their beginnings are read while this one plays
    if (i >= 0 && s.entries.length > 1) A.media.ahead?.([s.entries[(i + 1) % s.entries.length], s.entries[(i - 1 + s.entries.length) % s.entries.length]].map((x) => queueOf(x)[0]).filter(Boolean));
    await play();
  }
  /** What a result plays: a person's pieces one after another, else its take. */
  function queueOf(e) { return e?.pieces ? e.pieces.map((p) => ({ store: p.from, path: p.path })) : e?.at ? [e.at] : []; }
  /** The account above: its takes from within/, oldest first – the ones its own hellos name by their bytes (25.12., known.js knownTakes checked): ↑ is decided on them. */
  async function showCandidate() {
    const c = s.cmp;
    if (!c) return;
    const folder = c.folders[c.i];
    const takes = await inOneLook(c.from, () => knownTakes(c.from, folder, 'within', { checked: true })).catch(() => []);
    if (s.cmp !== c || c.folders[c.i] !== folder) return; // moved on meanwhile
    s.playing = { key: c.key, queue: takes.map((path) => ({ store: c.from, path })), i: 0 };
    tell();
    A.paint();
    await play();
  }
  /** ← → on the single view: the next / the one before of the accounts that may be hers. → true if there is another */
  function step(dir) {
    const c = s.cmp;
    if (!c || c.folders.length < 2) return false;
    c.i = (c.i + (dir === 'left' ? 1 : -1) + c.folders.length) % c.folders.length;
    navigator.vibrate?.(8);
    recordedThere(s.entries.find((x) => x.key === c.key), c.folders[c.i]);
    showCandidate();
    return true;
  }
  /**
   * Were her takes recorded on the device that says hello? (22.12., known.js handedOn) Asked when a hello is opened or carried into the
   * line, for the account it is held beside (folder). If not, the single view says it, or the window when none is open; ↑ into
   * an account that exists stays shut then (share-group.js welcome) – also while a wavelet of hers cannot be read (25.12.).
   * And how her hello stands to what a moon asked (25.12., tide.js againOf): asked itself = it waits for new takes · it brings
   * the asked words = ↑ lets it in · beside an account and nothing asked yet = ↑ asks first. The single view says which.
   */
  function recordedThere(e, folder = null) {
    const h = e?.pieces?.[0], run = (s.handedRun = (s.handedRun ?? 0) + 1);
    s.handed = null; s.again = null;
    if (h?.pile !== 'hello' || !h.group || !h.from) return;
    inOneLook(h.from, () => Promise.all([ // both read the same hellos (28.12.): each goes out once, each says its answer as soon as it is there
      handedOn(h.from, h.group, folder).catch(() => 'unread').then((why) => {
        if (s.handedRun !== run || !why) return;
        s.handed = why; tell(); A.paint();
        if (A.st.similar !== 'single') A.say?.(A.t?.(handedKey(why)) ?? '', 6000);
      }),
      h.stands?.().then((a) => {
        if (s.handedRun !== run) return;
        s.again = a?.asked ? { key: 'hello.asked', words: a.asked } : a?.answers ? { key: 'hello.answers', words: a.answers } : folder ? { key: 'hello.toAsk', words: [] } : null;
        if (!s.again) return;
        tell(); A.paint();
        if (A.st.similar !== 'single' && s.again.words.length) A.say?.(againText(), 6000);
      }, () => {}),
    ]));
  }
  const againText = () => (s.again ? A.t?.(s.again.key, { words: s.again.words.join(' · ') }) ?? '' : null);
  /** What the view shows about the comparison: the account's name, which of how many; whether her takes came from another device; what was asked. */
  function tell() {
    const c = s.cmp;
    A.data.similarLists = { ...(A.data.similarLists ?? {}), compare: c ? { label: /^@\(([^)]*)\)/.exec(c.folders[c.i])?.[1] ?? '', id: /!\(([^()]*)\)$/.exec(c.folders[c.i])?.[1]?.slice(2, 6) ?? '', i: c.i, n: c.folders.length } : null, handed: s.handed ? A.t?.(handedKey(s.handed)) ?? '' : null, asked: c?.sure ? A.t?.('hello.gives', { name: /^@\(([^)]*)\)/.exec(c.folders[c.i])?.[1] ?? '' }) ?? '' : againText(), chip: chipOf()?.label ?? null };
  }
  /** The moon's chip at the person looked at (01.01., share-tide.js): within = her login, hello = whose device it is → { label, open }, or null. A hello set aside has none: ↑ brings it back first. */
  const chipOf = () => { const e = A.data.picked, p = e?.pieces?.[0]; return p?.chip && !(p.pile === 'hello' && e.aside) ? p.chip : null; };
  /**
   * The moon says itself whose device it is (01.01., user: „dass ich als Moon einem Gerät den Zugang zu einem bestehenden nextcloudkonto gebe“): that
   * account stands above, as if it had been found, and ↑ gives it to the device at once (share-group.js welcome, sure).
   */
  function giveTo(folder) {
    const e = A.data.picked, from = e?.pieces?.[0]?.from;
    if (!from) return null;
    s.cmp = { key: e.key, folders: [folder], i: 0, from, mine: queueOf(e), sure: true };
    navigator.vibrate?.(8);
    recordedThere(e, folder); tell(); A.paint(); // said at once: her takes come a moment later
    playBelow(s.cmp.mine);
    return showCandidate();
  }
  const below = () => document.querySelector('#replay');
  /** The new takes in the take window, one after another, round and round (muted: two videos at once). */
  async function playBelow(queue, i = 0) {
    const v = below();
    if (!v || !queue.length) return;
    const { url, picture } = await A.media.playable(queue[i % queue.length]).catch(() => ({}));
    if (!s.cmp || s.cmp.mine !== queue) return;
    if (!url || picture) { if (queue.length > 1) setTimeout(() => playBelow(queue, i + 1), 1200); return; }
    v.src = url; v.muted = true; v.hidden = false; v.dataset.take = 'compare'; v.loop = queue.length === 1;
    v.onended = () => playBelow(queue, i + 1);
    v.play().catch(() => {});
  }
  function stopBelow() {
    const v = below();
    if (v?.dataset.take === 'compare') { v.onended = null; v.pause(); v.hidden = true; delete v.dataset.take; }
  }
  /** Start a video and say why if it does not run (17.11.: into sign-debug.txt as 'play', a phone showed nothing). */
  function start(v, where) {
    v.muted = true; v.setAttribute('playsinline', ''); v.autoplay = true; v.disableRemotePlayback = true; // no AirPlay: iPhone feeds a coming take only so (stream.js)
    v.onerror = () => debugNote({ method: 'play', where, error: `media error ${v.error?.code ?? '?'} ${v.error?.message ?? ''}`.trim(), ms: 0 });
    const go = () => v.play().catch((err) => debugNote({ method: 'play', where, error: String(err?.message ?? err).slice(0, 200), ms: 0 }));
    if (v.readyState >= 2) go(); else { v.onloadeddata = go; v.load(); }
  }
  async function play() {
    const v = document.querySelector('#pickvideo'), p = s.playing;
    if (!v || !p?.queue.length) return;
    const one = p.queue[p.i % p.queue.length];
    // 10.12. (user: „direkt abspielen … bisher verpixelt und so, als würde es lange laden, eingefroren“): the one before stops
    // at once and the new one's wake shows soft (it is 96 px – drawn large it was blocky), sharp from its first frame; a
    // video from far starts with its first piece instead of waiting until it could play through without a halt
    if (p.i === 0 || !v.src) { v.pause(); v.removeAttribute('src'); v.poster = A.data.picked?.thumb || BLACK; v.classList.add('waking'); v.hidden = false; v.load(); }
    let f = null;
    A.data.singlePath = one.path; // the single view's outline fills while a far one comes (17.12., bloom-work.js)
    try { f = await A.media.playable(one, { soon: true }); } catch (err) { debugNote({ method: 'play', where: one.path, error: `read: ${err?.message ?? err}`, ms: 0 }); }
    if (s.playing !== p) return;
    if (!f?.url) return;
    const onward = () => { p.i += 1; if (s.look && p.i >= p.queue.length) return playOn(); return play(); }; // kept elements: the next one plays after (21.11.)
    if (f.picture) { v.removeAttribute('src'); v.poster = f.url; v.classList.remove('waking'); v.load(); if (p.queue.length > 1 || s.look) setTimeout(() => { if (s.playing === p) onward(); }, 1500); return; }
    const release = p.i > 0 ? fadeOver(v) : () => {}; // within one result: the last frame of the piece before fades into this one (21.11.)
    v.poster = A.data.picked?.thumb || BLACK; // its picture, or black, until the first frame (20.11.: no grey placeholder)
    v.hidden = false; v.src = f.url; v.loop = p.queue.length === 1 && !s.look;
    v.onended = onward;
    start(v, one.path);
    shown(v).then(() => { release(); if (s.playing === p) v.classList.remove('waking'); });
    A.media.ahead?.([p.queue[(p.i + 1) % p.queue.length]]); // and the next one is read meanwhile
  }

  /**
   * A result carried into the take window (17.11., user): it lies there as a line — each of its takes one element, the
   * first in the button, the picture playing in the window, one after another. For a hello: name sign and password
   * gestures. Then the button decides as before (↑ = on: the sharing menu, join pulses). The line is a guest: it is not
   * kept on the device and goes when the person is decided or a new take starts.
   */
  /**
   * Several results marked in the lagoon by a finger drawn over them (30.11., user: „mehrere in Similar durch drüber
   * wischen auswählen wie bei Karte Bereich auswählen und dann in line ziehen“): carried into the take window together =
   * one guest line, their takes one after another in the order the lagoon shows them. Series, templates and searches
   * among them stay where they are (they bring lines of their own). → true = the line lies there
   */
  async function toLineMany(keys) {
    const list = s.entries.filter((x) => keys.includes(x.key) && !['template', 'series', 'search'].includes(x.kind));
    if (list.length < 2) return toLine(list[0]?.key ?? keys[0]);
    A.data.guestAt ??= {};
    const takes = [];
    for (const e of list) {
      const wavelets = e.pieces ? e.pieces.map((p) => ({ store: p.from, path: p.path })) : e.at ? [e.at] : [], lies = waveletOf(e.chain), context = e.words?.length ? `(${e.words.map((w) => `(${w})`).join(' ')})` : '';
      for (const at of wavelets) { const id = `guest:${at.path}`; A.data.guestAt[id] = { ...at, chainStore: lies?.store ?? null, chainPath: lies?.path ?? null }; takes.push({ id, ms: 0, t: takes.length, context, kinds: e.chain ? [...e.chain.defs.values()].map((d) => d.kind).filter((k) => ['v', 'a', 'x'].includes(k)) : ['v'] }); }
    }
    if (!takes.length) return false;
    for (const t of takes) A.media.picOf(A.data.guestAt[t.id]).then((url) => { if (url) { A.data.thumbs[t.id] = url; A.paint(); } }, () => {});
    s.carried = list[0]; s.beside = list.slice(1); s.cmp = null; stopBelow(); tell();
    navigator.vibrate?.([15, 40, 15]);
    A.dispatch({ type: 'lines', lines: [...A.st.lines.filter((l) => !l.guest), { id: 'guest', guest: true, sticky: '', takes }] });
    A.dispatch({ type: 'at', at: 0 });
    if (A.st.similar === 'single') A.dispatch({ type: 'similar', level: 'many' });
    runLine(0);
    return true;
  }
  async function toLine(key) {
    const e = s.entries.find((x) => x.key === key);
    if (e?.kind === 'template') return takeOver(e); // dragged into the take: a template becomes the series (21.11.)
    if (e?.kind === 'series') return seriesToLine(e); // a series lies in the line
    if (e?.kind === 'search') return openSearch(e);
    const wavelets = e?.pieces ? e.pieces.map((p) => ({ store: p.from, path: p.path })) : e?.at ? [e.at] : [];
    if (!wavelets.length) return false;
    A.data.guestAt ??= {};
    const lies = waveletOf(e.chain), context = e.words?.length ? `(${e.words.map((w) => `(${w})`).join(' ')})` : ''; // its own context, to change afterwards (21.11.)
    const takes = wavelets.map((at, i) => { const id = `guest:${at.path}`; A.data.guestAt[id] = { ...at, chainStore: lies?.store ?? null, chainPath: lies?.path ?? null }; return { id, ms: 0, t: i, context, kinds: e.chain ? [...e.chain.defs.values()].map((d) => d.kind).filter((k) => ['v', 'a', 'x'].includes(k)) : ['v'] }; });
    for (const t of takes) A.media.picOf(A.data.guestAt[t.id]).then((url) => { if (url) { A.data.thumbs[t.id] = url; A.paint(); } }, () => {});
    s.carried = e; s.beside = []; s.cmp = null; stopBelow(); tell();
    navigator.vibrate?.(15);
    A.dispatch({ type: 'lines', lines: [...A.st.lines.filter((l) => !l.guest), { id: 'guest', guest: true, sticky: '', takes }] });
    A.dispatch({ type: 'at', at: 0 });
    // its context as it is written in its wavelet, brackets and all (26.11.): the words of the card alone lost the nesting,
    // so "Arbeit (Computer Besprechung)" came back as one word "Arbeit Besprechung" when it was changed afterwards
    if (e.chain && takes.length === 1) A.media.contextTextOf(e.chain).then((text) => { if (text && A.st.lines.at(-1)?.guest && A.st.lines.at(-1).takes[0]?.id === takes[0].id) A.dispatch({ type: 'lines', lines: A.st.lines.map((l) => (l.guest ? { ...l, takes: l.takes.map((x, i) => (i === 0 ? { ...x, context: text } : x)) } : l)) }); }, () => {});
    if (A.st.similar === 'single') A.dispatch({ type: 'similar', level: 'many' });
    runLine(0);
    if (e.pieces?.[0]?.pile && OTHERS[e.pieces[0].pile]) compareFrom(e).catch((err) => debugNote({ method: 'tide', where: 'search', error: String(err?.message ?? err).slice(0, 200), ms: 0 })); // she lies below: Similar above searches where else the tide knows her (18.12.)
    return true;
  }

  /**
   * The moon carried someone into the line (18.12., user: „wird dann in line gezogen und direkt aus spezifischen sharingpoints
   * similar gesucht nach aussehen, gerät … (Metadateneigenschaft)“ · „In Button liegen Metadaten sharingpoint und swarms
   * (group gerät)“): Similar above searches the tide's other three folders (tide.js OTHERS) for her – by who (her ID, else
   * her name) and her device (the q_ her hello names). Folders, her name and her device stand on who's rail over the button
   * (who's rail over the button, paint-similar.js whoRailHtml); each folder reads with its edge filling (bloom-work.js). What it finds stands above as cards,
   * the strongest picked and playing – the known above, she below in the line (16.11.). look (faces) comes with likeness.
   * The pile's cards come back when she is decided.
   */
  async function compareFrom(e) {
    const run = (s.searchRun = (s.searchRun ?? 0) + 1), first = e.pieces[0], pile = first.pile, from = first.from, helloPath = first.group ?? null;
    const before = A.data.compose?.carried === e.key ? A.data.compose : null, off = before?.off ?? [], byOff = before?.byOff ?? [], folders = OTHERS[pile].filter((f) => !off.includes(f));
    const named = /^@\(([^)]*)\)!\(([^)]*)\)/.exec(helloPath ?? ''); // within, quiet: her account folder names her and her ID
    let her = named ? { id: named[2], label: named[1], device: null } : { id: null, label: e.person ?? first.name ?? '', device: null };
    if (helloPath?.endsWith('.chain.sign')) { try { const h = readHello(new TextDecoder().decode(await from.read(helloPath))); her = { id: h.person?.id ?? null, label: h.person?.label ?? her.label, device: h.device?.id ?? null }; } catch { /* her name alone */ } }
    const by = [her.id || her.label ? { key: 'by:who', label: her.label || '?', kind: 'who', on: !byOff.includes('who') } : null, her.device ? { key: 'by:device', label: A.t?.('open.deviceChip') ?? 'device', kind: 'device', on: !byOff.includes('device') } : null].filter(Boolean);
    const ask = { id: byOff.includes('who') ? null : her.id, label: byOff.includes('who') ? '' : her.label, device: byOff.includes('device') ? null : her.device }; // taken out on the ring = searched without it
    s.pileLook ??= s.look;
    A.data.compose = { pile, carried: e.key, off, byOff, from: OTHERS[pile].map((f) => ({ key: `tide:${f}`, label: f, on: folders.includes(f), found: 0 })), by };
    for (const f of folders) work.set(`from:tide:${f}`, 'read', null);
    A.paint();
    const found = await searchKnown(from, ask, folders, { skip: helloPath, onFolder: (f) => work.done(`from:tide:${f}`, 'read') });
    if (s.carried !== e || s.searchRun !== run) return; // decided, let go, or searched anew meanwhile
    A.data.compose = { ...A.data.compose, from: A.data.compose.from.map((x) => ({ ...x, found: found.filter((c) => `tide:${c.base}` === x.key).length })), by: A.data.compose.by.map((x) => ({ ...x, found: found.filter((c) => c.by.includes(x.kind === 'who' ? 'who' : 'device') || (x.kind === 'who' && c.by.includes('name'))).length })) };
    s.look = found.map((c, i) => ({ key: `found:${i}`, person: c.label, words: [c.label], t: 0, sharing: [c.base], pieces: (c.takes.length ? c.takes : c.helloPath ? [c.helloPath] : []).map((path) => ({ path, from, pile: c.base })), thumb: null, found: c, aside: Boolean(c.aside) })); // a hello without takes: its chain stands for it
    refresh();
    s.entries = compute(); A.data.entries = s.entries;
    debugNote({ method: 'tide', where: 'search', status: `${her.label} in ${folders.join(' ')} by ${['who', 'device'].filter((b) => !byOff.includes(b)).join(' ')}: ${found.map((c) => `${c.base} ${c.label} (${c.by.join(' ')})`).join(' · ') || 'none'}`, ms: 0 });
    recordedThere(e, found.find((c) => c.base === 'within')?.folder ?? null);
    if (s.look.length) await pick(s.look[0].key); else { A.dispatch({ type: 'pick', key: null }); A.paint(); }
  }
  /**
   * Where the opened take comes from (18.12., user: „Das geöffnete Take woher kann an Button“): the card open in the single
   * view, else the person carried into the line while her takes play → { sharing: [names], tide, person, device } · null
   * for one's own takes (from here, by me). device: her q_, or 'her' when the moon's search found her by it.
   */
  function woher() {
    const e = A.st.similar === 'single' ? s.entries?.find((x) => x.key === A.st.pick) : s.carried && A.st.lines.at(-1)?.guest ? s.carried : null;
    if (!e) return null;
    if (e.found) return { sharing: [], tide: e.found.base, person: e.found.label || null, device: e.found.by.includes('device') ? 'her' : null };
    if (e.pieces?.[0]?.pile) return { sharing: [], tide: e.pieces[0].pile, person: e.person || null, device: null };
    const sharing = (e.sharing ?? []).filter((x) => x && x !== 'own');
    return sharing.length ? { sharing, tide: null, person: e.person || null, device: e.device ?? null } : null; // only 'own': mine, from here
  }
  /**
   * A name on who's rail tapped (18.12.): in the moon's search a folder of the tide, her ID or her device out of the
   * search or back in – one folder and one of the two stay at least · a device chosen = out again (where a take lands,
   * tapped at the take, brings it in: gestures-take.js liesTap) · anything else (a sharing point, a person, +n) →
   * undefined: who opens.
   */
  function fromTap(key) {
    if (key.startsWith('device:')) return A.chooseSwarm?.('device', key.slice(7)) ?? null;
    const c = A.data.compose, folder = key.startsWith('tide:'), sense = key.startsWith('by:');
    if (!c || !(folder || sense)) return undefined;
    if (!c.carried || !s.carried) { navigator.vibrate?.(5); return null; } // the folder that is open: it stays
    const x = key.slice(folder ? 5 : 3), list = folder ? c.off : c.byOff, next = list.includes(x) ? list.filter((y) => y !== x) : [...list, x];
    if (next.length >= (folder ? OTHERS[c.pile].length : c.by.length)) { navigator.vibrate?.([12, 40, 12]); return null; } // one at least stays
    navigator.vibrate?.(8);
    A.data.compose = folder ? { ...c, off: next } : { ...c, byOff: next };
    return compareFrom(s.carried);
  }
  /** The guest line plays through, take after take, and begins again. */
  function runLine(i) {
    const line = A.st.lines.at(-1);
    if (!line?.guest || !s.carried) return;
    const take = line.takes[i % line.takes.length];
    if (A.st.at !== i % line.takes.length) A.dispatch({ type: 'at', at: i % line.takes.length });
    A.player.show(take, 0, { play: true, muted: true, onEnd: () => setTimeout(() => runLine(i + 1), 250) });
  }
  /** What ↓ once more would delete is no longer asked: she was decided, or let go. */
  function unasked() { if (s.asked && A.data.note === s.asked) A.say('', 0); s.asked = null; }
  /** The guest line goes (decided, or a new take starts). */
  function dropGuest() {
    unasked();
    if (!s.carried && !A.st.lines.some((l) => l.guest)) return;
    if (s.pileLook) { s.look = s.pileLook; s.pileLook = null; } // the pile's cards again (18.12.)
    if (A.data.compose?.carried) A.data.compose = pileRail(A.data.compose.pile);
    s.carried = null; s.beside = [];
    const rest = A.st.lines.filter((l) => !l.guest);
    A.player.stop();
    A.dispatch({ type: 'lines', lines: rest.length ? rest : [{ id: 'l0', takes: [], sticky: '' }] });
    A.dispatch({ type: 'at', at: A.st.lines.at(-1).takes.length });
  }

  /** The button decides about the person looked at (moon). → true if it did something */
  async function decide(dir) {
    if (s.deciding) { navigator.vibrate?.(5); return true; } // one step at a time (22.12.): ↓ again while she is still on her way moved what was no longer there
    s.deciding = true;
    try { return await decideOnce(dir); } finally { s.deciding = false; }
  }
  async function decideOnce(dir) {
    const e = s.carried ?? s.entries.find((x) => x.key === A.st.pick); // the one carried into the window, else the one picked
    const at = e?.pieces?.[0];
    if (!at) return false;
    const pile = at.pile;
    // whose account (16.11.): the one above confirmed by ↑ · the single view squeezed away = a new one · nobody known = by her ID
    const into = s.cmp?.key === e.key ? (A.st.similar === 'single' ? { into: s.cmp.folders[s.cmp.i], ...(s.cmp.sure ? { sure: true } : {}) } : { into: null }) : foundInto(e);
    // ↑ on a hello: the sharing menu opens, join breathes; the account is made when join is tapped there. Only then is
    // she decided (17.11.: the line carried into the window stayed after the account was made).
    const decided = async (run) => {
      const r = await run();
      if (r?.aside != null) { e.aside = r.aside; for (const p of e.pieces) Object.assign(p, r); } // beside an account that exists the moon asked first (25.12.): she stays in hello, aside, until her new takes come
      done(e, r?.aside != null);
      return r;
    };
    if (dir === 'up' && pile === 'hello' && !e.aside) { A.engine.show(true); A.engine.hold({ pile, up: () => decided(() => at.up(into)), down: null }); A.dispatch({ type: 'share', open: true }); return true; }
    const go = dir === 'up' ? at.up : e.aside ? null : at.down; // set aside already: there is no further down
    if (!go) { navigator.vibrate?.([12, 40, 12]); return false; }
    // hellos carried into the line together go aside together, and come back together (22.12.); any other step is hers alone
    const hello = (x) => x.pieces?.[0]?.pile === 'hello' && x.pieces[0].tideKey, all = hello(e) && s.carried === e ? [e, ...(s.beside ?? []).filter((x) => hello(x) && Boolean(x.aside) === Boolean(e.aside))] : [e];
    let stays = false;
    try {
      for (const x of all) {
        const r = await x.pieces[0][dir](dir === 'down' ? {} : undefined);
        if (r === 'wait') { navigator.vibrate?.([15, 60, 15]); s.asked = A.t?.('tide.deleteAsk', { name: x.person }) ?? ''; A.say(s.asked, 15_000); return true; } // quiet ↓ (15.11.): said what ↓ once more does, she stays – it counts as long as the text stands there (22.12.; before, she left the cards and nothing said why)
        if (r?.aside == null) continue;
        x.aside = r.aside; for (const p of x.pieces) Object.assign(p, r); // r: { aside, group: the hello's path now } – her card stays in hello, it only stands elsewhere
        stays = true;
      }
      navigator.vibrate?.(dir === 'up' ? 20 : [12, 50, 12]);
    } catch (err) { navigator.vibrate?.([40, 40, 40]); A.say(String(err?.message ?? err).slice(0, 60)); refresh(); return true; } // she stays where she is, to be decided again (22.12.; before, she left the cards though nothing had moved)
    done(e, stays);
    return true;
  }
  /**
   * Whose account ↑ means, from what the search found (18.12.): an account of within picked above = the same person · found,
   * but the single view squeezed away = a new account (16.11.: „Doppel zusammengezogen + ↑ = neues Konto“) · nothing found,
   * or a hello of join or an account of quiet above = by her ID, as before (welcome() finds her account by it).
   */
  function foundInto(e) {
    if (A.data.compose?.carried !== e.key || !s.look?.some((x) => x.found)) return {};
    if (A.st.similar !== 'single') return { into: null }; // found, the single view squeezed away = a new account (16.11.)
    const picked = s.entries.find((x) => x.key === A.st.pick);
    return picked?.found?.base === 'within' ? { into: picked.found.folder } : {}; // her account above = hers · a hello of join, an account of quiet above = by her ID, as before
  }
  /** A person decided: out of the pile looked at – set aside or brought back (stays): where she stands now –, the single view and the window empty again, the rest of the pile anew. */
  function done(e, stays = false) {
    recordedThere(null);
    if (s.pileLook) { s.look = s.pileLook; s.pileLook = null; } // the search ends with her: the pile's cards again (18.12.)
    s.look = stays ? pileOrder(s.look ?? []) : (s.look ?? []).filter((x) => x !== e);
    if (A.data.compose) A.data.compose = pileRail(A.data.compose.pile);
    s.cmp = null; stopBelow(); tell(); dropGuest(); A.data.picked = null;
    A.dispatch({ type: 'pick', key: null });
    refresh();
  }

  /**
   * The sound of the result in the single view (20.11.): its own .a.wav, playing along with the picture when the sound
   * strand is on — started, paused and moved with the video, put back in step when they drift (> 0.3 s).
   */
  let soundFor = null, mirrored = false;
  async function sound() {
    const a = document.querySelector('#pickaudio'), v = document.querySelector('#pickvideo'), e = A.data.picked;
    if (!a || !v) return;
    if (!mirrored) {
      mirrored = true;
      const on = () => a.dataset.on === '1';
      v.addEventListener('play', () => { if (on()) { a.currentTime = v.currentTime; a.play().catch(() => {}); } });
      v.addEventListener('pause', () => a.pause());
      v.addEventListener('ended', () => a.pause());
      v.addEventListener('seeked', () => { if (on()) a.currentTime = v.currentTime; });
      v.addEventListener('timeupdate', () => { if (on() && Math.abs(a.currentTime - v.currentTime) > 0.3) a.currentTime = v.currentTime; if (on() && a.paused && !v.paused) a.play().catch(() => {}); });
    }
    const want = A.st.similar === 'single' && A.st.dstrands?.a && e?.sound;
    a.dataset.on = want ? '1' : '';
    if (!want) { a.pause(); return; }
    if (soundFor !== e.sound.path) {
      soundFor = e.sound.path;
      const f = await A.media.playable(e.sound).catch((err) => { debugNote({ method: 'play', where: e.sound.path, error: `sound: ${err?.message ?? err}`, ms: 0 }); return null; });
      if (!f?.url || soundFor !== e.sound.path) return;
      a.src = f.url;
    }
    a.currentTime = v.currentTime || 0;
    if (!v.paused) a.play().catch((err) => debugNote({ method: 'play', where: e.sound.path, error: String(err?.message ?? err).slice(0, 200), ms: 0 }));
  }

  const close = () => { if (s.carried) return; unasked(); recordedThere(null); s.look = null; s.pileLook = null; A.data.compose = null; s.playing = null; s.cmp = null; A.data.picked = null; A.notePage?.close(); stopBelow(); tell(); }; // someone lies in the window: her pile stays until she is decided
  return { fromTap, woher, wakeOf: (path) => (path ? got.get(path)?.thumb ?? null : null), warmMap, toLineMany, chooseWritten, landFor, refresh, plane, seen, lookAt, pick, decide, close, step, toLine, dropGuest, sound, openSearch, closeSearch, openKind, closeKind, seriesToLine, takeOver, bundleBy, shareLagoon, shareElement, openChip: () => { navigator.vibrate?.(8); return chipOf()?.open(giveTo) ?? null; }, saveSearch: (...a) => shareLagoon(...a), playOn, get carried() { return Boolean(s.carried); }, get looking() { return Boolean(s.look); }, /** how many of the entries stand apart, the last ones (22.12.) */ get apart() { return apartOf(s.entries ?? [], A.data.compose); }, /** the tide pile of the person the moon decides about now (17.12., bloom.js) – 'aside' = a hello set aside –, or null */ deciding() { const e = s.carried ?? s.entries.find((x) => x.key === A.st.pick), pile = e?.pieces?.[0]?.pile ?? null; return pile === 'hello' && e.aside ? 'aside' : pile; }, get comparing() { return Boolean(s.cmp); } };
}
