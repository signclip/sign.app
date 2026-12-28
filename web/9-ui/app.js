// app.js — the web app (rewritten 16.11.): wiring only. What the screen is: take-state.js · where: layout.js · how it
// looks: paint*.js · what a gesture means: gestures-take.js · the devices: take-flow.js · Similar: similar-flow.js ·
// the sharing menu: sharing-engine.js (its logic taken over from the version until 16.11.).
//
// Start (15.11.): the background with the take window centred, then the shapes, then the camera fades in inside it.
// Kept on the device per person (persons.js PERSONAL): the strands (settings.auto), the line, the series, sticky,
// the onboarding (name, name sign, password gestures, the two drawn words).
// Depends:   browser; 0-i18n, 2-storage/local, 3-index, 9-ui
// Test:      every part without a screen in tests/ui.test.mjs; the whole in Chrome and on the phone.
// Limits:    one paint per animation frame at most; what this device writes is in the index at once (26.11.,
//            3-index/follow.js), every sharing point is read again every 5 min while seen (21.11.), one build at a time.

import './persons-boot.js';
import { translator } from '../0-i18n/t.js';
import { LocalStorage, lasting } from '../2-storage/local-storage.js';
import { ownFolder } from '../2-storage/own-folder.js';
import { keepTouchedIn } from '../2-storage/flow-count.js';
import { folders, canPick, canReadOnce } from './folders.js';
import { buildIndex, Index } from '../3-index/index.js';
import { followIndex } from '../3-index/follow.js';
import { cachePrefix, partsSize } from '../3-index/parts.js';
import { tablesOf, fillSource, inTables, followFolders } from '../3-index/tables.js';
import { openDevice } from '../3-index/sqlite.js';
import { mergedOf } from '../3-index/merged.js';
import { newPerson, newSource } from '../1-model/ids.js';
import { drawWords, WORDS } from '../1-model/words.js';
import { normalize } from './settings.js';
import { deviceKeys } from './device-keys.js';
import { keychain } from './keychain.js';
import { installDebug, note as debugNote } from './debug.js';
import { initial, next } from './take-state.js';
import { takeLayout, markedButton, wideButton, lineSlots, CHIP_GAP, KEYBOARD_GUESS, railFloor, railFoot } from './layout.js';
import { linesLayout, linesSvg } from './lines-full.js';
import { lineTake, takeAt } from './line-clip.js';
import { outline } from './form.js';
import { takeSvg, nowHtml, rowHtml, typingTone } from './paint.js';
import { tideMoves, flyTide } from './tide-motion.js';
import { similarHtml, railHtml } from './paint-similar.js';
import { morph } from './morph.js';
import { arrangementOf, turnOf, layoutOf, whoRailOut, railFloorOut } from './similar-arrange.js';
import { railsOpen } from './similar-zoom.js';
import { before as nestBefore, after as nestAfter } from './nest.js';
import { leaving, turn } from './turn.js';
import { overHtml, quickHtml, personMarks } from './paint-over.js';
import { sharingView } from './paint-sharing.js';
import { seriesRow, nowWords } from './chips.js';
import { takeWords } from '../1-model/context-edit.js';
import { chipTexts } from '../1-model/context.js';
import { stackOrder, panWithin } from './similar-view.js';
import { hintOf, onboardingSeries, onboardingView, onboardingRow, onboardingNow } from './onboarding-steps.js';
import { listen } from './touch.js';
import { bloomOf, twinVibrate } from './bloom.js';
import { work } from './bloom-work.js';
import { compositionOf } from './similar-view.js';
import { takeFlow } from './take-flow.js';
import { motionOf } from './motion.js';
import { seenOf } from './seen.js';
import { alikeOf } from './similar-alike.js';
import { drawLagoon } from './similar-lagoon.js';
import { swellWords } from './swell-words.js';
import { cutsMusicOf } from './cuts-music.js';
import { channelsOf } from './channels.js';
import { insets, within, noPageZoom } from './safe.js';
import { intakeOf } from './intake.js';
import { similarFlow } from './similar-flow.js';
import { coveOf } from './cove-app.js';
import { notePageOf } from './note-view.js';
import { lanternOf } from './lantern.js';
import { passFlow } from './pass-flow.js';
import { mediaOf } from './media.js';
import { playerOf } from './player.js';
import { live as isLive, count as takesOn, buttonMeaning } from './take-state.js';
import { thumbKey } from './line.js';
import { gesturesOf, ZW } from './gestures-take.js';
import { calmOf } from './calm.js';
import { coloursOf } from './colour-ring.js';
import { closingOf } from './closing.js';
import { applyTones } from './colours.js';
import { levelMeter } from './level.js';
import { heardOf } from './heard.js';
import { computedOf } from './computed.js';
import { likenessOf } from './likeness-flow.js';
import { mountSharing } from './sharing-engine.js';
import { PASSWORD_PARTS, helloTakesOf } from '../8-join/flow.js';
import { hintSvg, firstHint } from './hint.js';
import { directPart, DEFAULT_ICE } from './direct.js';
import { nearPart } from './near.js';
import { installOneLogin } from '../2-storage/one-login.js';
import { installDavFetch } from '../2-storage/dav-fetch.js';
import { adjustAll, limitsNow, limit } from '../1-model/limits.js';
import { keptLimits, keepLimit } from './limits-kept.js';
import { pocket } from '../2-storage/pocket.js';
import { MissingError } from '../2-storage/memory.js';
import { openAsk, passkeyOf } from './open-ask.js';
import { askThoughts } from './thoughts-ask.js';

installOneLogin(); // native app: each login its own session at a Nextcloud – before, a new person's account was asked as Moon (22.12.)
installDavFetch(); // native app: PROPFIND, MKCOL, MOVE through the app's own plugin (17.11.: lost in the rewrite, so the tide never answered in the APK)
installDebug();
const $ = (sel) => document.querySelector(sel);
const kept = (key, make) => { const had = pocket.get(key); if (had != null) return had; const made = make(); pocket.set(key, made); return made; };
const keep = (key, value) => pocket.set(key, value);
const read = (key, d) => pocket.json(key, d);

export async function start({ locales, lang = navigator.language.slice(0, 2) }) {
  const t = translator(locales, lang);
  const settings = normalize(read('sign.settings', {}));
  applyTones(settings.colours); // my colours, before anything shows (22.12.) – and again when the phone goes dark or light
  globalThis.matchMedia?.('(prefers-color-scheme: dark)').addEventListener?.('change', () => applyTones(settings.colours));
  const person = { id: kept('sign.person', newPerson), label: pocket.get('sign.name') || '' };
  const device = kept('sign.device', newSource);
  // My own takes (06.12., user: „den Speicher … auswählen … auch ein Ordner irgendwo dateisystem“): in the app's private
  // storage, or in a folder I chose – then the folder holds everything and the private storage keeps the small things
  // too (chains, words, small pictures, a stub per large wavelet), for the index and the lagoon at the device's speed.
  const near = new LocalStorage(await navigator.storage.getDirectory());
  keepTouchedIn(near); // the wavelets this device touched, each once: kept here, as many as it holds (11.12.)
  const chosen = settings.own?.folder ? await folders.open(settings.own.folder).catch(() => null) : null;
  // the folder away (06.12., user: „ohne Neustart und das hinüber kopieren im Background“): takes land whole on the
  // device; when it is back, attach() and fill() copy them over in the background – the screen stays as it is
  const store = ownFolder(chosen, near, { onAway: () => ownGone() }); // no folder chosen = the device alone, as before
  store.lasting = chosen ? true : await lasting();
  const A = { t, settings, person, device, store, sources: [{ name: 'own', store, write: true }], index: null, engine: null,
    st: initial(), data: { thumbs: {}, buttonPic: null, entries: [], typing: '', hint: null, sharing: null, drag: null } };
  A.work = work; // what a touch set going, seen where it goes on (bloom-work.js, 17.12.): every flow writes into it, the painters read it
  const ownKeys = await deviceKeys().then((k) => ({ [device]: k.markKnot.public }), () => ({}));
  let indexedAt = Date.now();
  // The index follows this device (26.11., user: the app hung): a take just written is in it when the write returns –
  // no build after every take. A.reindex() after own writes only waits for those; A.reindex({ all: true }) reads every
  // sharing point again (start, every SYNC_MS, new sharing points, something written elsewhere), one build at a time.
  const asked = new Map(), looked = new Map(); // small pictures asked for (A.thumbOf below)
  // A sharing point without atolls lands in the tables of the SQLite database on this device (30.11. the large ones,
  // user: „was ist mit dem Index auf dem Gerät“; since 04.12. every one, user: „gerne überall SQL“ – limit('index.memory'),
  // 0 = all; 3-index/tables.js inTables, fillSource, asks): filled folder by folder beside the app, asked like a far
  // one – never built into the index in memory. Until the database is open, and for the LocalStorage of this device
  // itself (follow.js follows it take by take), everything is as before.
  const filling = new Map(); // name → the filling under way (one per sharing point)
  // The LocalStorage of this device in the tables too (17.12.; 04.12., user: „Ja, auch in SQLite“): the index in memory
  // still answers the line and playing at once; the tables hold the same takes for every sense asked together
  // (3-index/ask-senses.js). Filled with each build of all, followed folder by folder after every write.
  let fillingOwn = null;
  const ownInTables = () => {
    if (!A.tables || !A.merged || fillingOwn) return;
    A.ownTables ??= followFolders(A.tables, A.sources[0], { cache: A.merged.store, pause: () => new Promise((go) => setTimeout(go, 12)) });
    const began = Date.now();
    fillingOwn = A.ownTables.fill().catch((err) => debugNote({ method: 'sqlite', where: 'tables own', error: String(err?.message ?? err).slice(0, 200), ms: Date.now() - began })).finally(() => { fillingOwn = null; });
  };
  const DB_MS = 4000; // how long a sharing point waits for the database of this device to open at the start (≈ 0.3–0.6 s); then it is read as before
  const keptOf = async (s, { fill = true } = {}) => { // fill: false = only what the tables hold already, nothing asked from the sharing point (22.12.)
    if (!A.tables && A.dbReady) await Promise.race([A.dbReady, new Promise((go) => setTimeout(go, DB_MS))]);
    if (!A.tables || !A.merged) return null;
    const cache = { store: A.merged.store, prefix: cachePrefix(s.id ?? s.name) };
    const memory = limit('index.memory');
    if (!inTables(memory && fill ? await partsSize(s.store, cache) : 0, memory && fill ? memory : 0)) return null; // 0: no size read, every one lands in the tables
    if (fill && !filling.has(s.name)) {
      const began = Date.now();
      filling.set(s.name, fillSource(A.tables, s, { cache: A.merged.store, pause: () => new Promise((go) => setTimeout(go, 12)), onSome: () => A.lantern.renew(s.name) }) // the newest month shows while the others still come (22.12.)
        .then((r) => (r.changed || r.gone ? A.lantern.renew(s.name) : null), // what came new is counted and shown (22.12.: from the tables alone; before, the whole index of this device was built again for it)
          (err) => debugNote({ method: 'sqlite', where: `tables ${s.name}`, error: String(err?.message ?? err).slice(0, 200), ms: Date.now() - began }))
        .finally(() => filling.delete(s.name)));
    }
    return A.tables.asks(s.name, { keys: () => keysOf(s) });
  };
  /**
   * Who signs at a sharing point (its sharing-point.sign), kept beside its parts on this device (22.12.): every answer of the tables needs
   * it, and until then it was read over the network each time – 0.3 s per question, and nothing at all from one that stayed silent.
   * Known = at once, asked again beside it once per session; not known = at most KEYS_MS.
   */
  const KEYS_MS = 3000, keysKnown = new Map(), keysAsked = new Map(); // id → its text · id → the asking under way or done
  async function keysOf(s) {
    const id = s.id ?? s.name, at = `${cachePrefix(id)}sharing-point.sign`, dec = new TextDecoder();
    if (!keysKnown.has(id)) { const had = await A.merged.store.read(at).then((b) => dec.decode(b), () => null); if (had !== null && !keysKnown.has(id)) keysKnown.set(id, had); }
    const learnt = async (text) => { if (keysKnown.get(id) === text) return; keysKnown.set(id, text); await A.merged.store.remove(at).catch(() => {}); await A.merged.store.write(at, text).catch(() => {}); };
    if (!keysAsked.has(id)) keysAsked.set(id, s.store.read('sharing-point.sign').then((b) => learnt(dec.decode(b)), (err) => (err instanceof MissingError ? learnt('') : void setTimeout(() => keysAsked.delete(id), 60_000)))); // '' = nobody described it · not reachable: asked again in a minute
    if (!keysKnown.has(id)) await Promise.race([keysAsked.get(id), new Promise((go) => setTimeout(go, KEYS_MS))]);
    return keysKnown.get(id) ? [keysKnown.get(id)] : [];
  }
  A.lantern = lanternOf(A, { kept: keptOf, all: true }); // a sharing point not read whole is asked word by word (29.11., lantern.js) · all: every take of a search comes, page after page (04.12., user: „similar dauerhaft, sobald ich etwas suche“)
  const follower = followIndex({
    first: new Index(), // empty until the first build is in: the start does not wait for it
    build: async ({ early }) => { // the index follows (17.12., bloom-work.js): Similar's top edge fills sharing point by sharing point, each card in the menu while it is read
      indexedAt = Date.now();
      const { near } = await A.lantern.split(A.sources);
      const seen = (read, of, sp) => { work.step('index', 'index', read, of); const k = sp.id ? `sp:${sp.id}` : null; if (k) (sp.done ? (sp.failed ? work.fail(k, 'read') : work.done(k, 'read')) : work.set(k, 'read', null)); };
      try { const r = A.lantern.again(await buildIndex(near, { keys: ownKeys, cache: A.merged?.store ?? store, onStore: seen, onRead: early })); work.done('index', 'index'); return r; }
      catch (err) { work.fail('index', 'index'); throw err; }
    },
    onEarly: (index) => { A.index = index; looked.clear(); asked.clear(); A.similar?.refresh(); A.paint?.(); }, // read, its ambers still being checked (22.12.): the line and Similar show it already
    onIndex: (index, { all }) => {
      A.index = index;
      A.similar?.refresh();
      if (all) { asked.clear(); looked.clear(); keepWakes(); A.pass?.scan().catch(() => {}); A.paint?.(); ownInTables(); } // pictures that waited for the index are asked again · requests to pass on her takes (21.11.) · the own folders in the tables (17.12.)
    },
    onChange: (path) => A.ownTables?.changed(path), // what this device writes: its folder into the tables a little later (17.12.)
  });
  follower.follow(store);
  A.reindex = (how) => { const r = follower.reindex(how); Promise.resolve(r).then(() => { A.motion?.fill(); A.seen?.fill(); A.cutsMusic?.fill(); }, () => {}); return r; }; // new landmarks in the index: their movement vectors follow (motion.js)
  // All sharing points in one SQLite database on the device (21.11., user; 3-index/merged.js). Opened beside the start,
  // never in its way: until it is there (and if it cannot be: no OPFS, library not loadable) the parts stay as files.
  if (globalThis.Worker && navigator.storage?.getDirectory) {
    const db = openDevice();
    A.dbReady = mergedOf(db).then(async (m) => { A.merged = m; A.tables = await tablesOf(db); ownInTables(); return db; }).catch((err) => { if (!A.merged) db.close(); debugNote({ method: 'sqlite', where: 'open', error: String(err?.message ?? err).slice(0, 200), ms: 0 }); return null; }); // the sound's vectors keep there too (cuts-music.js, 10.12.)
  }
  // New takes of others also while the app is open (21.11., user): every SYNC_MS when seen, at once when coming back
  // (after ≥ 1 min away); never while recording. Cost: one listing per folder of each sharing point (parts.js).
  const SYNC_MS = 5 * 60 * 1000, freshen = (after) => { if (document.visibilityState === 'visible' && A.st.rec === 'idle' && Date.now() - indexedAt > after) A.reindex({ all: true }).catch(() => {}); };
  setInterval(() => freshen(SYNC_MS), 60 * 1000);
  document.addEventListener('visibilitychange', () => freshen(60 * 1000));
  let wakes = read('sign.wakes', {}) ?? {}; // a small picture's key (line.js thumbKey) → where it lies on this device
  const WAKES_KEPT = 80;
  A.index = follower.index;
  A.reindex({ all: true }).catch(() => {}); // beside the start, never in its way (26.11.)
  A.media = mediaOf(store, () => A);
  /** The chain whose wavelet lies at a path of a sharing point (a take's id on the line), found once per index. */
  const byPath = new WeakMap();
  A.chainAt = (path) => {
    if (!A.index) return null;
    const chains = A.index.tables.chains;
    let m = byPath.get(A.index);
    if (!m || m.count !== chains.size) { // also when chains were added to the same index (26.11.): found anew, ≈ 1 ms per 10,000 chains
      m = { count: chains.size, at: new Map() };
      for (const c of chains.values()) if (c?.from?.path && !m.at.has(c.from.path)) m.at.set(c.from.path, c);
      byPath.set(A.index, m);
    }
    return m.at.get(path) ?? null;
  };
  /**
   * The small picture of a take on the line (26.11., user: they were black after a cut and after a restart). What it
   * shows is said by line.js thumbKey: the frame its first part begins with – a cut's right half the picture at the
   * cut, a join the first take's. One that is not there yet is asked for here, whenever it is painted without one
   * (again after ASK_AGAIN_MS at the earliest), and painted when it arrives. → URL or null
   */
  const ASK_AGAIN_MS = 15_000;
  A.thumbOf = (take) => {
    if (!take) return null;
    const k = thumbKey(take), have = A.data.thumbs[k.key] ?? (k.at ? null : A.data.thumbs[take.id]);
    if (have) return have;
    if (A.data.guestAt?.[take.id]) return A.data.thumbs[take.id] ?? null; // a guest from Similar: similar-flow.js brings its picture
    if (Date.now() - (asked.get(k.key) ?? 0) < ASK_AGAIN_MS) return A.data.thumbs[take.id] ?? null; // meanwhile: the whole take's picture, if there is one
    // 10.12. (user: „die wake im Button und in Similar da“): a take whose chain the index does not know yet (the start, a take
    // just kept) is looked for again a second later – before, the 15 s pause began before anything was asked, the line stayed black
    if (Date.now() - (looked.get(k.key) ?? 0) < 1000) return A.data.thumbs[take.id] ?? null;
    looked.set(k.key, Date.now());
    if (wakes[k.key]) { // seen before (22.12., user: „lines direkt verfügbar wakes ansehbar“): read from where it lies, no index needed – with 600 takes the line stayed black for 3–11 s
      const path = wakes[k.key];
      asked.set(k.key, Date.now());
      A.media.picAt(path).then((url) => { if (url) { A.data.thumbs[k.key] = url; A.paint(); } else { delete wakes[k.key]; asked.delete(k.key); looked.delete(k.key); A.paint(); } }); // gone from there: found anew through the index
      return A.data.thumbs[take.id] ?? null;
    }
    const chain = A.chainAt(k.id), where = chain && A.media.visualOf(chain);
    if (!where) return A.data.thumbs[take.id] ?? null;
    asked.set(k.key, Date.now());
    A.media.picOf(where, k.at).then((url) => { if (url) { A.data.thumbs[k.key] = url; A.paint(); keepWakes(); } else asked.delete(k.key); }, () => asked.delete(k.key)); // no picture yet (its wavelet still coming): asked again at the next paint, a second later
    return A.data.thumbs[take.id] ?? null;
  };

  // ---------- state, kept on the device ----------
  let st = { ...A.st, form: settings.shape, strands: { v: settings.auto.includes('v'), a: settings.auto.includes('a'), x: settings.auto.includes('x') } };
  const lines = read('sign.lines', null);
  if (lines?.length) st = { ...st, lines, at: lines.at(-1).takes.length };
  st = { ...st, context: pocket.get('sign.series') ?? '', sticky: pocket.get('sign.sticky') ?? '' };
  const words = read('sign.words', null) ?? drawWords(PASSWORD_PARTS.length - 1); // the two drawn words, and one's own once its take is kept (22.12.: the hello to a further sharing point goes days later)
  keep('sign.words', words);
  const nameSign = Boolean(pocket.get('sign.nameSign')), gestures = read('sign.passwords', []).length;
  st = { ...st, onboard: { ...st.onboard, on: settings.onboarding && (!nameSign || gestures < PASSWORD_PARTS.length), name: person.label, nameSign, gestures, words: words.slice(0, PASSWORD_PARTS.length - 1), asked: read('sign.points', []).some((p) => p.wanted) } }; // asked: a hello was tapped and waits for what is still to take (sharing-engine.js register), also after the app was closed in between
  if (st.onboard.on) st = { ...st, context: onboardingSeries({ ...st.onboard, own: '' }) };
  A.st = st;
  /**
   * Where the small pictures of the lines lie on this device (22.12.), kept beside the lines: the next start reads them from there.
   * Of the newest takes, WAKES_KEPT in all (≈ 200 B each); a take whose path is not known yet is asked for once the index is there.
   */
  let wakesTimer = 0;
  function keepWakes() {
    clearTimeout(wakesTimer);
    wakesTimer = setTimeout(async () => {
      const on = [...new Map(A.st.lines.filter((l) => !l.guest).flatMap((l) => l.takes.slice(-WAKES_KEPT)).filter((x) => !x.saving).map((x) => { const k = thumbKey(x); return [k.key, k]; })).values()].slice(-WAKES_KEPT);
      const next = {};
      for (const k of on) {
        if (wakes[k.key]) { next[k.key] = wakes[k.key]; continue; }
        const chain = A.chainAt(k.id), where = chain && A.media.visualOf(chain);
        if (where && !A.media.wakePath(where, k.at)) await A.media.picOf(where, k.at).catch(() => null);
        const path = where && A.media.wakePath(where, k.at);
        if (path) next[k.key] = path;
      }
      if (JSON.stringify(next) !== JSON.stringify(wakes)) { wakes = next; keep('sign.wakes', wakes); }
    }, 1500);
  }
  A.keepLines = () => { keepWakes(); return keep('sign.lines', A.st.lines.filter((l) => !l.guest).map((l) => ({ ...l, takes: l.takes.filter((x) => !x.saving).map(({ thumb, ...x }) => x) }))); }; // a take still being written is not kept: it has no wavelet yet (27.11.)

  let frame = 0, up = false; // up: the start is through (26.11.: the index or a sharing point may answer before the first paint)
  A.paint = () => { if (up && !frame) frame = requestAnimationFrame(() => { frame = 0; paint(); }); };
  /** Similar full (21.11., user): the take's drawing slides there and back in 0.32 s (layout.js fullOf, t = A.data.fullT). */
  function glideFull(to) {
    const from = A.data.fullT ?? (to ? 0 : 1), t0 = performance.now(), id = t0;
    A.data.gliding = id; document.body.classList.add('gliding');
    const step = (now) => {
      if (A.data.gliding !== id) return;
      const f = Math.min(1, (now - t0) / 320), e = 1 - (1 - f) ** 3;
      A.data.fullT = from + (to - from) * e;
      if (f >= 1) { A.data.gliding = 0; A.data.fullT = to ? 1 : 0; document.body.classList.remove('gliding'); }
      A.paint();
      if (f < 1) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  }
  /**
   * A take kept (27.11., user: "automatisch speichern und nach links auf Line"): it glides out of the button onto the
   * line, the older ones one take on, in 0.3 s – the line shifted by one take, back to none (layout.js lineSlots).
   * A finger on the line takes over (gestures-take.js pull).
   */
  A.slideIn = () => {
    if (matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
    const t0 = performance.now(), id = t0;
    A.data.sliding = id; A.data.lineShift = 1;
    const step = (now) => {
      if (A.data.sliding !== id) return;
      const f = Math.min(1, (now - t0) / 300);
      A.data.lineShift = f >= 1 ? 0 : (1 - f) ** 3;
      if (f >= 1) A.data.sliding = null;
      A.paint();
      if (f < 1) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  };
  A.dispatch = (e) => {
    const before = A.st;
    A.st = next(A.st, e);
    if (A.st.strands !== before.strands || A.st.form !== before.form) { settings.auto = Object.keys(A.st.strands).filter((k) => A.st.strands[k]); settings.shape = A.st.form; keep('sign.settings', settings); }
    if (A.st.context !== before.context && !A.st.onboard.on) keep('sign.series', A.st.context);
    if (A.st.similar !== before.similar || A.st.filters !== before.filters || A.st.context !== before.context || A.st.strands !== before.strands) A.similar?.refresh(); // strands on/off = what counts as similar (21.11.)
    if ((A.st.similar === 'full') !== (before.similar === 'full')) glideFull(A.st.similar === 'full' ? 1 : 0); // the button slides down, the arcs to the screen's edges (21.11.)
    if (A.st.similar === 'closed' && before.similar !== 'closed') { A.similar?.close(); A.lantern?.closed(); A.data.ranging = false; A.data.kindLagoon = null; }
    if (!A.st.share && before.share) { A.data.shareChain = null; A.data.suggest = null; } // what was made to share is shared (or not): the next ↑ shares the line again
    if ((A.st.at !== before.at || (A.st.rec !== before.rec && isLive(A.st))) && A.st.wide < 0.02 && !A.similar?.comparing) A.showAt?.(); // the take running pauses while an earlier one plays: that one plays on
    if (A.st.dstrands !== before.dstrands || A.st.pick !== before.pick || A.st.similar !== before.similar) A.similar?.sound?.(); // the single view's sound (20.11.)
    A.paint();
  };
  A.shake = (role) => { const el = document.querySelector(`[data-role="${role}"]`); el?.classList.add('shake'); setTimeout(() => el?.classList.remove('shake'), 400); navigator.vibrate?.([40, 40, 40]); };
  A.say = (text, ms = 2600) => { A.data.note = text; A.paint(); setTimeout(() => { if (A.data.note === text) { A.data.note = ''; A.paint(); } }, ms); };
  // Safari clears what a page keeps after 7 days without use; on the home screen it stays (17.12., TODO Take): said once, at a start in Safari on an iPhone or iPad
  // 18.12. (user: „Der Hinweis zu Beginn umgeschrieben in Existenz … Separat was in Cloud gelegt ist mit etwas Ladezeit dauerhaft wiederzufinden · Eine App wird … Speicherung/Syncronisation in Dateisystem … Connectivitat zwischen Geräten · Echtzeit“): three sentences that say what is – 14 s to read
  const onIos = /iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1), installed = navigator.standalone === true || Boolean(globalThis.matchMedia?.('(display-mode: standalone)')?.matches);
  if (onIos && !installed && !globalThis.Capacitor?.isNativePlatform?.()) { const seen = new Set(read('sign.seen', [])); if (!seen.has('home')) { seen.add('home'); keep('sign.seen', [...seen]); setTimeout(() => A.say(t('homeHint'), 14000), 4000); } }
  A.keepSettings = () => keep('sign.settings', settings);
  /** This device's card held (06.12.): the picker – the folder chosen holds all my takes from now on, everything so far moves over in the background. */
  A.chooseOwn = async () => {
    if (!canPick()) return false;
    try { const { name } = await folders.pick('own'); settings.own = { folder: 'own', name }; A.keepSettings(); } catch { return false; } // closed the picker: as it was
    const folder = await folders.open('own', { ask: true }).catch(() => null);
    if (!folder) { location.reload(); return true; }
    store.attach(folder);
    A.say?.(t('own.back', { name: settings.own.name ?? '' }));
    fillOwn();
    return true;
  };
  const fillOwn = () => store.fill({ pause: () => new Promise((go) => setTimeout(go, 4)) }).then((r) => { if (r.toFar || r.toNear) A.reindex?.({ all: true }); }, (err) => console.warn('own folder', err));
  if (!store.away) setTimeout(fillOwn, 3000); // what is missing on either side, once after the start
  // my own folder back (06.12.): looked at every OWN_MS while it is away and Sign is in front, and when Sign comes to
  // the front – there again = attach, and fill() copies over in the background
  const OWN_MS = 3000; // a reach() of the plugin or a look into the folder: a few ms
  let looking = null;
  const ownBack = async () => {
    if (!settings.own?.folder || !store.away || globalThis.document?.visibilityState === 'hidden') return;
    const folder = await folders.open(settings.own.folder).catch(() => null);
    if (!folder || !store.away) return;
    store.attach(folder);
    clearInterval(looking); looking = null;
    A.say?.(t('own.back', { name: settings.own.name ?? '' }));
    fillOwn();
  };
  function ownGone() {
    A.say?.(t('own.away', { name: settings.own?.name ?? '' }));
    looking ??= setInterval(ownBack, OWN_MS);
  }
  if (settings.own?.folder) {
    globalThis.document?.addEventListener?.('visibilitychange', () => ownBack());
    globalThis.Capacitor?.Plugins?.App?.addListener?.('resume', () => ownBack());
    if (store.away) setTimeout(ownGone, 1500);
  }
  const hereNow = () => ({ on: settings.showHere !== false, point: settings.showHere !== false ? A.take?.herePoint?.() ?? null : null }); // this device's own position on its map (29.11.); on/off by tapping ◎ while the map is shown (02.12.)
  A.lang = lang;
  // the rows of the senses in the full screen (17.12.): a dune named by the town nearest its middle, found once; a day as this device writes it
  const duneNames = new Map();
  const duneName = (o) => {
    if (!o || duneNames.has(o)) return duneNames.get(o) ?? null;
    duneNames.set(o, null);
    (async () => {
      const where = await import('../5-take/where.js');
      await where.warm();
      const mid = where.middleNow(o), town = mid ? await (await import('./basemap.js')).townNear(mid[0], mid[1]) : null;
      if (town) { duneNames.set(o, town.name?.[lang] ?? town.name?.de ?? town.name?.en ?? null); A.paint(); }
    })().catch(() => {});
    return null;
  };
  const dayLabel = (d) => { try { return new Date(`${d}T12:00`).toLocaleDateString(lang, { day: 'numeric', month: 'short', year: '2-digit' }); } catch { return d; } };
  A.t = t; // the texts of the line below, for parts that say something (29.11.)
  A.take = takeFlow(A);
  A.intake = intakeOf(A); A.intake.listen(); // wavelets dropped onto the app or shared to it become Takes (27.11.)
  A.heard = heardOf(A); // words from the sound by Whisper (26.11.): the audio arc dragged onto the context arc
  if (A.heard.on()) A.heard.ensure(); // switched on before: the model comes from the browser's cache
  A.computed = computedOf(A); // landmarks and mask of one's own takes, after the take, on this device (27.11.)
  A.likeness = likenessOf(A); // the faces of one's own takes, and finding a person by them (02.12.)
  A.motion = motionOf(A); // the Weite of the picture: a movement vector per take with landmarks (28.11.)
  A.seen = seenOf(A); // what a take shows, EmbeddingGemma 2 in the APK's plugin (01.12.); nothing in a browser
  A.cutsMusic = cutsMusicOf(A); // how a take is cut and what music it carries (04.12.)
  A.alike = alikeOf(A); // the plane of Similar laid by likeness, UMAP of Embedding Atlas in a worker (02.12.)
  let swell = null; // in a direct connection my signing is read all the time and its words go to everyone in it (swell-words.js, 01.12.)
  setInterval(() => { const open = (A.direct?.open().length ?? 0) > 0; if (open && !swell) swell = swellWords(A); else if (!open && swell) { swell.stop(); swell = null; } }, 1500);
  A.pass = passFlow(A); // passing on others' takes: free, or a request to the author (21.11.)
  A.calm = calmOf(A); // the button's times: start when calm, end by itself (20.11.)
  A.colours = coloursOf(A); // the ground held: my colours, a tone per thing (22.12.)
  A.closing = closingOf(A); // held on: the app closes (22.12.)
  A.level = levelMeter(A); // the sound level on the audio arc while audio is on (21.11.)
  A.player = playerOf(A, $('#replay'));
  /** The window shows what the button holds: live, or the earlier take's picture (17.11.). */
  // 26.11. (user): another take of the line chosen = the window shows that take, also while one's own take waits paused
  // (before, the live picture stayed); back on the take that runs or waits = the camera again, opened anew if it went still (take-flow.js liveAgain).
  // 27.11. (user: "Takes der Line sollen beim Durchgehen abspielen"): an earlier take plays once as soon as it is in the
  // button – stepped to, pulled to, tapped on the line; muted while a take records (its sound would go into it); a tap
  // pauses. play = false: its first picture only (the timeline just closed). A take still being written has no wavelet yet.
  A.showAt = (play = true) => { const s = A.st; if (isLive(s)) { A.player.stop(); return A.take.liveAgain?.(); } const take = s.lines.at(-1).takes[Math.min(s.at, takesOn(s) - 1)]; return take ? A.player.show(take, 0, play && !take.saving ? { play: true, muted: s.rec === 'recording', onEnd: () => { A.paint(); const next = A.data.afterTake; A.data.afterTake = null; if (next && next.at === A.st.at) next(); } } : {}) : A.player.stop(); }; // afterTake: a chosen line plays on (gestures-take.js playLine, 28.11.)
  A.similar = similarFlow(A);
  A.cove = coveOf(A); // cove (05.12.): similar over sharing points and streams
  A.notePage = notePageOf(A); // a note shown whole in the single view, as Logseq shows it and as written (05.12.)

  // ---------- onboarding: the app teaches itself (onboarding-steps.js) ----------
  A.onboardTook = async (paths) => {
    const o = A.st.onboard;
    if (!o.on) { if (o.waits) A.dispatch({ type: 'onboard', patch: { waits: false } }); return; } // on with takes of my own: nothing points at the hello any more
    const visual = paths.find((p) => /\.v\.(mp4|webm|png)$/.test(p)) ?? paths.find((p) => p.endsWith('.x.sign')) ?? paths[0];
    if (!o.nameSign) { keep('sign.nameSign', visual); A.dispatch({ type: 'onboard', patch: { nameSign: true } }); }
    else {
      const list = [...read('sign.passwords', []), visual].slice(-PASSWORD_PARTS.length);
      keep('sign.passwords', list);
      if (list.length >= PASSWORD_PARTS.length) keep('sign.words', [...o.words, ...(o.own ? [o.own] : [])]);
      A.dispatch({ type: 'onboard', patch: { gestures: list.length } });
      if (list.length >= PASSWORD_PARTS.length) A.engine?.joinProject().catch(() => {});
    }
    syncOnboardSeries();
  };
  const OUT = ['hello', 'ready', 'join', 'join-own', 'within']; // my hello to the sharing point the app came with is out, or I am in
  function syncOnboardSeries() {
    const o = A.st.onboard;
    if (!o.on) return;
    if (o.nameSign && o.gestures >= PASSWORD_PARTS.length) { // everything is taken (22.12.): the row is mine again, with a moon or without one; waits = the hello did not go yet
      A.dispatch({ type: 'onboard', patch: { on: false, waits: true } }); keep('sign.series', ''); A.dispatch({ type: 'context', text: '' });
      return;
    }
    if (!o.asked && OUT.includes(A.data.tide)) { // begun by itself at the start, and my hello is out or I am in already: nothing of it is needed. One begun by a tap stays: a further sharing point needs it, wherever else I am in (22.12.)
      A.dispatch({ type: 'onboard', patch: { on: false } }); keep('sign.series', ''); A.dispatch({ type: 'context', text: '' });
      return;
    }
    A.dispatch({ type: 'context', text: onboardingSeries({ ...o, own: o.own ?? '' }) });
    const h = hintOf({ ...o, takeNow: A.st.rec !== 'idle', shareOpen: A.st.share });
    if (h.similar && A.st.similar === 'closed') { A.dispatch({ type: 'similar', level: 'many' }); if (!A.data.entries?.length) A.dispatch({ type: 'similar', level: 'closed' }); } // to learn the sign, if Similar knows it
  }
  A.syncOnboard = syncOnboardSeries;
  /**
   * My registration begins (18.12., user: „wie kann ich mich später nochmal eintragen, in Sharingpoint auf hello tippen dann
   * beginnt … wenn dort moon ist … startet meine Anmeldung dorthin“): a tide's hello tapped while the name sign or a password
   * gesture is still to take – the sharing menu shuts, the series stands in the context (the name, then the name with the
   * gestures; what is taken already is not asked again), the next thing pulses. After the last take the hello goes there by
   * itself (onboardTook → joinProject). → true when it began
   * anew (22.12.): a moon asked for new takes (join ↓, or ↑ beside an account that exists) – name sign and gestures are taken
   * again; the takes before stay in my library. words (25.12., user: „Entwickler so wie es sein soll“): the two that moon drew
   * (its again-note, waveletmarked) stand in the row instead of two drawn here – takes made before its question cannot show
   * them. A question begun already goes on where it stands.
   */
  A.startRegistration = ({ anew = false, words: asked = null } = {}) => {
    const two = PASSWORD_PARTS.length - 1, before = read('sign.words', []);
    if (anew && !(asked?.length === two && asked.every((w, i) => w === before[i]))) {
      pocket.remove('sign.nameSign'); keep('sign.passwords', []);
      keep('sign.words', asked?.length === two ? [...asked] : drawWords(two, WORDS.filter((w) => !before.includes(w))));
      A.dispatch({ type: 'onboard', patch: { words: read('sign.words', []), own: '', ownTyped: false } });
    }
    const nameSign = Boolean(pocket.get('sign.nameSign')), gestures = Math.min(read('sign.passwords', []).length, PASSWORD_PARTS.length);
    if (nameSign && gestures >= PASSWORD_PARTS.length) return false; // everything is taken: the hello itself goes (sharing-engine.js)
    const name = A.person.label || A.st.onboard.name || '';
    A.dispatch({ type: 'onboard', patch: { on: true, waits: false, asked: true, name, nameSign, gestures, dropped: Boolean(name) || A.st.onboard.dropped } });
    if (A.st.share) A.engine?.show(false);
    syncOnboardSeries();
    A.paint();
    return true;
  };

  // ---------- the sharing menu ----------
  const panel = $('#sharing');
  const preset = await fetch(new URL('../project.json', import.meta.url)).then((r) => r.json()).catch(() => null);
  const home = read('sign.home', null), project = home ? { limits: preset?.limits, ice: preset?.ice, web: preset?.web, ...home } : preset; // an account that plays a role at a further sharing point is at home there (22.12., 8-join/tides.js)
  // limits (27.11., 1-model/limits.js): the project's preselection, then what this device was given for itself
  for (const r of [...adjustAll(project?.limits, 'project').refused, ...adjustAll(keptLimits(), 'device').refused]) console.warn(`limits: ${r.refused}`);
  A.limits = { now: limitsNow, keep: keepLimit };
  A.engine = await mountSharing({
    panel, project, own: store, keychain, person, device, t, onOwnFolder: () => A.chooseOwn(),
    onReadFolder: async () => { if (!canReadOnce()) return false; const wavelets = await folders.readOnce(); if (wavelets.length) await A.intake.take(wavelets); return true; }, // Safari: a folder read once (06.12.)
    onDraw: (snap) => { A.data.snap = snap; paintSharing(); },
    chosen: () => A.st.filters.value.sharing ?? [], onChoose: (name) => A.chooseWho?.(name), // who in Similar is this same view (28.11.): a tap there chooses
    onInside: (name) => A.lookInside?.(name), // a card spread open: Similar with that sharing point as who
    onCove: (src) => A.cove?.open(src), // a card zoomed together: cove where similar lies (05.12., cove-app.js)
    lastChain: async () => A.take.lastChain(),
    selection: () => Object.keys(A.st.strands).filter((k) => A.st.strands[k]),
    onSources: async (list, { kept = [] } = {}) => {
      const key = (x) => x.id ?? x.name, gone = A.sources.filter((o) => !list.some((x) => key(x) === key(o)));
      A.sources = list;
      for (const g of gone) if (!kept.includes(key(g))) A.merged?.forget(cachePrefix(key(g))).catch(() => {}); // access ended: its parts leave the device – not when it only does not answer, or a stick is out (22.12.)
      // 22.12.: this device's own takes are in the index already and follow every write; the others answer from their tables. So a
      // change of the list, or a sharing point that opened, builds nothing anew – only one that has to be read whole, or one that left, does
      const { near } = await A.lantern.split(list);
      if (gone.length || near.some((x) => x.name !== 'own')) return A.reindex({ all: true });
      asked.clear(); looked.clear();
      A.similar?.refresh(); A.paint?.();
      return null;
    },
    words: () => (A.st.onboard.on ? [] : nowWords(A.st.context, A.st.sticky).map((w) => w.text)), // the onboarding's own words ("Name", the drawn ones) find nobody
    onTide: (state) => { A.data.tide = state; if (OUT.includes(state) && !A.st.onboard.asked) A.syncOnboard(); A.paint(); },
    onRole: () => { if (A.st.onboard.on) { A.dispatch({ type: 'onboard', patch: { on: false } }); A.dispatch({ type: 'context', text: '' }); keep('sign.series', ''); } }, // Moon, Atlas, Groups: their login is their account, no steps
    index: () => A.index,
    direct: () => A.direct, // a direct connection from a bubble (30.11., direct.js)
    near: () => A.near, // who is found nearby (30.11., near.js): the card of who is here, and in a group the way without a net
    context: () => A.st.context, // the row as written: someones and groups made from it in my contacts (30.11.)
    nameSign: async () => { const p = pocket.get('sign.nameSign'); return p ? store.read(p).catch(() => null) : null; },
    helloTakes: async ({ tide = false } = {}) => helloTakesOf({ nameSign: pocket.get('sign.nameSign'), passwords: read('sign.passwords', []), words: read('sign.words', []) }, { to: tide ? 'moon' : 'group', name: person.label }).map((x) => ({ from: store, ...x })), // what a hello carries, as far as it is taken: the same to every moon (22.12.)
    onHello: () => A.syncOnboard(),
    onRegister: (_label, how) => A.startRegistration(how), // a tide's hello tapped before everything for it is taken (18.12.): the series begins; how.anew: its moon asked for new recordings (22.12.)
    onLook: () => {}, onLookAll: (items) => { A.engine.show(false); return A.similar.lookAt(items); },
    wakeOf: (path) => A.similar?.wakeOf?.(path) ?? null, // a pile's card flies with her wake (tide-motion.js, 10.12.)
  }).catch((err) => { console.warn('sharing', err); return null; });
  // a direct connection, device to device (30.11., direct.js): calls lie at the tides of my groups, or come as a link
  A.direct = directPart(A, { tides: () => A.engine?.directTides?.() ?? [], keys: deviceKeys, ice: Array.isArray(project?.ice) ? project.ice : DEFAULT_ICE, base: project?.web ?? '', onChange: () => { A.engine?.nearChanged?.(); if (A.st.filters.full === 'dune') A.paint(); } }); // a dune in the moment moved (08.12.): her card on the large map follows
  const tideLink = () => { if (/[#&]tide=/.test(location.hash)) { const h = location.hash; location.hash = ''; A.engine?.bringLink(h); } }; // a sharing point's link opened in the browser (22.12.): its hello comes into the menu
  tideLink(); addEventListener('hashchange', tideLink);
  if (/[#&]direct=/.test(location.hash)) { const h = location.hash; location.hash = ''; A.direct.fromLink(h).catch(() => {}); }
  addEventListener('hashchange', () => { if (/[#&]direct=/.test(location.hash)) { const h = location.hash; location.hash = ''; A.direct.fromLink(h).catch(() => {}); } });
  // nearby without a net (30.11., near.js): in the app only, while it is in front; a touched card (#near=) also in the browser
  A.near = nearPart(A, { keys: deviceKeys, base: project?.web ?? '' });
  const nearLink = () => { if (/[#&]near=/.test(location.hash)) { const h = location.hash; location.hash = ''; A.near.fromLink(h).catch(() => {}); } };
  nearLink(); addEventListener('hashchange', nearLink);
  // started only after the camera (01.12., user: „die Kamera hat beim Starten nicht geklappt, die Abfrage kam nicht“): Android shows one
  // permission question at a time – Nearby's (Bluetooth, nearby devices) at boot swallowed the camera's. Below, after openCamera.
  let nearOn = false;
  A.startNear = () => A.near.start().then((on) => { nearOn = on; }, () => {});
  globalThis.Capacitor?.Plugins?.App?.addListener?.('pause', () => { A.near.pause(); }); // finding stops; someone connected stays
  globalThis.Capacitor?.Plugins?.App?.addListener?.('resume', () => { if (nearOn) A.near.start().catch(() => {}); }); // asked before and allowed: again; never a question on every return
  new MutationObserver(() => { if (A.st.share === panel.hidden) A.dispatch({ type: 'share', open: !panel.hidden }); A.syncOnboard(); }).observe(panel, { attributes: true, attributeFilter: ['hidden'] });

  // ---------- painting ----------
  // The keyboard (17.11.): a browser shrinks only the visual viewport, Android's web view shrinks the whole window. Both
  // count: the tallest window seen at this width is the screen, what is missing below is the keyboard.
  const full = { w: 0, h: 0 };
  let edges = insets(); // the edges a phone keeps for itself: home bar, notch (safe.js)
  A.edges = () => edges;
  noPageZoom(); // Safari's own two-finger zoom of the page: every zoom here is a gesture of the app
  const measure = () => {
    if (full.w !== innerWidth) { full.w = innerWidth; full.h = 0; } // turned: measured anew
    const vv = globalThis.visualViewport, seen = Math.min(innerHeight, vv ? vv.height + vv.offsetTop : innerHeight);
    const typing = document.activeElement === $('#say');
    // 13.12. (user: tablet upright, Similar open: „das takefenster so weit nach unten wie möglich · Nur wenn Tastatur offen die
    // darunter“): nothing written = no keyboard – a browser bar that came or went no longer lifts the take as if one were up
    if (!typing) { full.h = innerHeight; return 0; }
    if (seen > full.h) full.h = Math.max(full.h, innerHeight);
    return Math.max(0, Math.round(full.h - seen), A.data.nativeKeyboard ?? 0);
  };
  // The APK (20.11.): with the margins for edge to edge the web view never shrinks for the keyboard; Capacitor's Keyboard
  // plugin says how tall it is (CSS px, with the navigation bar below it: the row sits a little higher, never covered).
  const nativeKeyboard = (px) => { A.data.nativeKeyboard = px; keyboardNow(); };
  // closed by the system (back, swipe): done writing – only a keyboard that was really there (13.12.: an iPad with a keyboard
  // of its own shows and hides only its short bar, and a hide followed at once by a show is the keyboard changing)
  const SOFT_KEYBOARD_PX = 150; // below this it is the bar above a keyboard of its own, above it a keyboard on the screen
  let hideSoon = 0;
  globalThis.Capacitor?.Plugins?.Keyboard?.addListener?.('keyboardWillShow', (e) => { clearTimeout(hideSoon); const px = e?.keyboardHeight ?? 0; if (px > SOFT_KEYBOARD_PX) A.data.softShown = true; nativeKeyboard(px); });
  globalThis.Capacitor?.Plugins?.Keyboard?.addListener?.('keyboardWillHide', () => { nativeKeyboard(0); clearTimeout(hideSoon); if (A.data.softShown) hideSoon = setTimeout(() => { A.data.softShown = false; if (A.st.typing && !(A.data.nativeKeyboard > 0)) A.endTyping(); }, 300); });
  const size = () => { if (A.st.keyboard) A.data.keyboardSeen = A.st.keyboard; return within({ w: innerWidth, h: full.h || innerHeight, keyboard: A.st.keyboard, keyboardSeen: A.data.keyboardSeen ?? 0 }, edges); }; // above the home bar, clear of the notch (safe.js, 28.11.); the keyboard as last seen: where the rails end (layout.js takeLayout, 02.12.)
  /** A take's own context in the row: every word in the colour of the take now (it is one take, 21.11.). */
  const asNow = (n) => (n.take ? { ...n, tone: 'now', words: n.words.map((w) => ({ ...w, tone: 'now' })) } : { ...n, head: (n.head ?? []).map((w) => ({ ...w, tone: 'now' })), children: n.children.map(asNow) });
  /**
   * The take moves as one (26.11., user: the picture ran a little behind the arcs when the keyboard came or Similar
   * opened). Before, the picture slid by CSS (left, top, width, height, clip-path) and the drawing by a transform
   * started beside it: two clocks, and a change in mid-flight began from the wrong dune. Now everything of the take
   * stands where it belongs at once, and one way – counted here, once per frame – carries all of it from where it was
   * seen: #window, #focus, #take and #now by the same translate + scale about the take's middle, #row by its own way
   * up or down. A change that comes while it still moves (the keyboard grows in steps) goes on from where it is.
   * Not when two fingers form the window (it follows them at once), not while Similar full glides (its own frames),
   * not when the screen turned.
   */
  const FLY_MS = 350, calmMotion = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)');
  let fly = null, flew = null; // fly: { dx, dy, sc, row, t0 } what is left to go · flew: the box the take was laid out for last
  const flyAt = (now) => {
    if (!fly) return { dx: 0, dy: 0, sc: 1, row: 0, done: true };
    const f = Math.min(1, Math.max(0, (now - fly.t0) / FLY_MS)), r = (1 - f) ** 3; // slowing down, as the CSS ease did
    return { dx: fly.dx * r, dy: fly.dy * r, sc: 1 + (fly.sc - 1) * r, row: fly.row * r, done: f >= 1 };
  };
  function carry(L, now = performance.now()) {
    const c = flyAt(now), move = c.done ? '' : `translate(${c.dx.toFixed(2)}px, ${c.dy.toFixed(2)}px) scale(${c.sc.toFixed(4)})`;
    for (const el of [$('#take'), $('#now')]) { el.style.transformOrigin = `${L.cx.toFixed(1)}px ${L.cy.toFixed(1)}px`; el.style.transform = move; }
    for (const el of [$('#window'), $('#focus')]) { el.style.transformOrigin = `${(L.cx - parseFloat(el.style.left)).toFixed(1)}px ${(L.cy - parseFloat(el.style.top)).toFixed(1)}px`; el.style.transform = move; }
    $('#row').style.transform = c.done || !c.row ? '' : `translateY(calc(-50% + ${c.row.toFixed(2)}px))`;
    if (c.done) fly = null;
  }
  function slide(L) {
    const box = { x: L.cx, y: L.cy, s: L.rx, row: L.queueY, w: innerWidth }, was = flew, now = performance.now();
    flew = box;
    const direct = !was || was.w !== box.w || A.data.gliding || L.full || document.body.classList.contains('shaping') || calmMotion?.matches || (stackT > 0 && stackT < 1) || (markT > 0 && markT < 1); // the lines stacked or the button marked are on their way frame by frame already (13.12., user: „Das öffnen der Line ist iwie langsam mit Bug“): a second glide on top let the window lag behind and come later
    if (direct) { fly = null; return carry(L, now); }
    const moved = Math.abs(was.x - box.x) >= 1 || Math.abs(was.y - box.y) >= 1 || Math.abs(was.s / box.s - 1) >= 0.005 || Math.abs(was.row - box.row) >= 1;
    if (!moved) return carry(L, now); // it stands where it stood: what still flies, flies on
    const c = flyAt(now), seen = { x: was.x + c.dx, y: was.y + c.dy, s: was.s * c.sc, row: was.row + c.row }; // where it is seen right now
    const first = !fly;
    fly = { dx: seen.x - box.x, dy: seen.y - box.y, sc: seen.s / box.s, row: seen.row - box.row, t0: now }; // from there to where it belongs now
    carry(L, now);
    if (first) requestAnimationFrame(function step(t) { if (!fly) return; carry(A.L, t); if (fly) requestAnimationFrame(step); });
  }
  // the button moving to the right and back when a line is chosen (26.11.): 300 ms, eased, one frame after another
  let markT = 0, markAt = 0, markFrame = 0;
  const ease = (t) => t * t * (3 - 2 * t);
  // the same for the stacked lines (27.11.): how far they are open, and how many rows they ask for while folding
  let stackT = 0, stackAt = 0, stackFrame = 0, stackWant = 0;
  function stackStep(want) {
    const now = performance.now(), dt = stackAt ? Math.min(100, now - stackAt) : 0;
    stackAt = now;
    if (matchMedia?.('(prefers-reduced-motion: reduce)').matches) stackT = want;
    else stackT = want > stackT ? Math.min(want, stackT + dt / 300) : Math.max(want, stackT - dt / 300);
    if (stackT !== want && !stackFrame) stackFrame = requestAnimationFrame(() => { stackFrame = 0; paint(); });
    if (stackT === want) stackAt = 0;
    return stackT;
  }
  // the clip's lines growing over the whole screen (15.12., lines-full.js): 0.3 s; while two fingers pull it open, as far as they say
  let linesT = 0, linesAt = 0, linesFrame = 0;
  function linesStep(want, least = 0) {
    const now = performance.now(), dt = linesAt ? Math.min(100, now - linesAt) : 0;
    linesAt = now;
    if (matchMedia?.('(prefers-reduced-motion: reduce)').matches) linesT = want;
    else linesT = want > linesT ? Math.min(want, linesT + dt / 300) : Math.max(want, linesT - dt / 300);
    if (linesT !== want && !linesFrame) linesFrame = requestAnimationFrame(() => { linesFrame = 0; paint(); });
    if (linesT === want) linesAt = 0;
    return Math.max(linesT, least);
  }
  function markStep(want) {
    const now = performance.now(), dt = markAt ? Math.min(100, now - markAt) : 0;
    markAt = now;
    if (matchMedia?.('(prefers-reduced-motion: reduce)').matches) markT = want;
    else markT = want > markT ? Math.min(want, markT + dt / 300) : Math.max(want, markT - dt / 300);
    if (markT !== want && !markFrame) markFrame = requestAnimationFrame(() => { markFrame = 0; paint(); });
    if (markT === want) markAt = 0;
    return markT;
  }
  const graphLinks = graphLinksOf(A), vectorsAt = vectorCount(A); // for the graph (10.12., review: inside, where A is known)
  /** Where the caret stands in what is typed: the letters before it – the field's mark (ZW) and leading spaces not counted (18.12.). */
  function caretInSay() {
    const f = $('#say'), raw = f.value.replace(ZW, ''), lead = raw.length - raw.trimStart().length;
    const sel = document.activeElement === f && f.selectionStart != null ? f.selectionStart : Number(f.dataset.sel ?? f.value.length);
    return Math.max(0, sel - (f.value.startsWith(ZW) ? 1 : 0) - lead);
  }
  function paint() {
    const st0 = A.st;
    const fromWork = (c) => c && { ...c, from: c.from.map((t) => (t.kind === 'sharing' ? { ...t, work: `sp:${(A.sources ?? []).find((x) => x.name === t.label)?.id ?? t.label}`, found: (A.data.entries ?? []).filter((e) => (e.sharing ?? []).includes(t.label)).length } : t)) }; // a sharing point's segment fills while the index reads it, lit while cards come from it (18.12.)
    // what Similar searches with (18.12.): what is chosen at who, or the moon's search, with where the opened take comes from marked;
    // its rail lies over the button (paint-similar.js whoRailHtml) – told once, so every layoutOf agrees
    const composition = fromWork(compositionOf(st0, A.data.compose ?? null, A.similar?.woher?.() ?? null, { device: A.t?.('open.deviceChip') ?? 'device', someones: (A.data.similarLists?.names ?? []).map((x) => x.label), swarms: (A.data.snap?.cards ?? []).filter((c) => c.group).map((c) => c.label) }));
    A.data.composition = composition; whoRailOut(Boolean(composition) && (st0.similar === 'many' || st0.similar === 'single'));
    const st = A.st, open = Boolean(A.data.fan) && (st.similar === 'closed' || st.similar === 'many') && st.lines.length > 1; // under the open lagoon too: its rails choose them (27.11.)
    const stackT = stackStep(open ? 1 : 0); // the lines stacked between button and window open and fold in 0.3 s (27.11.)
    const stackEntry = (t) => ({ t: t.t ?? 0, words: chipTexts(t.context ?? '').flat(), person: A.person?.id ?? A.person?.label ?? '', sharing: ['own'], dune: t.dune ?? t.o ?? null });
    if (open) stackWant = Math.max(1, stackOrder(st.lines, st.filters, stackEntry).length); // as many rows as lines are stacked: today's (13.12.)
    if (A.data.fullT == null) A.data.fullT = st.similar === 'full' ? 1 : 0; // known from the first paint on: going full starts from 0, no frame at the end first (27.11.)
    const S0 = { ...size(), rail: Boolean(composition), stack: stackT > 0 ? { rows: stackWant, t: ease(stackT) } : null };
    let L0 = takeLayout(S0, st.similar, st.form, A.data.picture ?? 1, A.data.fullT);
    if (st.similar === 'many' && !L0.wide && L0.similarBox) { // the letters' and the date's rails reach down beside the take: it fits between them (01.12.)
      const r = layoutOf(L0.similarBox, st.filters, L0.k, null, L0.bottom).parts.rails ?? {};
      if (r.initial || r.date) {
        const between = { left: r.initial ? r.initial.x + r.initial.w + 6 * L0.k : 0, right: r.date ? r.date.x - 6 * L0.k : innerWidth };
        L0 = takeLayout({ ...S0, between }, st.similar, st.form, A.data.picture ?? 1, A.data.fullT);
      }
    }
    const mark = markStep(st.chosenLine != null && st.similar !== 'full' && st.wide < 0.02 && st.at >= (st.lines.at(-1)?.takes.length ?? 0) ? 1 : 0); // a take of the line in the button or playing (13.12.): the button stays at it, big there – it moves right only while it is free
    const Lm = mark > 0 ? markedButton(L0, innerWidth, ease(mark)) : L0; // a line chosen: the button to the right (26.11.)
    // the open clip (15.12.): what it holds – the take in the button, or the whole chosen line as one take (line-clip.js) – and,
    // spread upright, its lines over the whole screen (lines-full.js): a row per strand, the window small under them
    const clip = st.wide > 0.02 ? (st.wideLine ? lineTake(st.lines.at(-1)) : st.lines.at(-1)?.takes[st.at] ?? null) : null;
    const grown = clip ? linesStep(st.full ? 1 : 0, A.data.growing ?? 0) : linesStep(0) * 0;
    const L = grown > 0 ? linesLayout(Lm, size(), clip, ease(Math.min(1, grown))) : Lm; // size(): above the home bar, clear of the notch (safe.js)
    A.L = L;
    A.colours?.follow(); // my colours: the screen turned, they turn with it (22.12.)
    if (composition && st.similar === 'many') whoRailOut(true, railFoot(L)); // its lower edge touches the button (22.12.)
    railFloorOut(st.similar === 'many' || st.similar === 'full' ? railFloor(L) : null); // the rails reach down beside the take as far as it leaves room (18.12.) – told once, so every layoutOf agrees
    A.direct?.layout(); // her big picture lies over the take window: it moves with it (30.11.)
    const win = $('#window'), m = L.media, focus = $('#focus'); // the picture covers the window (form.js cover); only what lies inside the window is seen (20.11., user)
    Object.assign(win.style, { left: `${m.x}px`, top: `${m.y}px`, width: `${m.w}px`, height: `${m.h}px`, clipPath: `path('${outline(L, 0, m.x, m.y)}')` });
    Object.assign(focus.style, { left: `${L.cx - L.rx}px`, top: `${L.cy - L.ry}px`, width: `${2 * L.rx}px`, height: `${2 * L.ry}px`, clipPath: `path('${outline(L, 0, L.cx - L.rx, L.cy - L.ry)}')` });
    focus.classList.toggle('gone', st.similar === 'full');
    win.classList.toggle('off', !st.strands.v);
    win.classList.toggle('gone', st.similar === 'full');
    A.data.fanRows = L.stackRows ?? 0; // how many older lines stand between button and window at once (27.11.)
    A.data.stackOrder = L.stackRows ? stackOrder(st.lines, st.filters, stackEntry) : null; // chosen and ordered by the same rails as the lagoon // Similar full glides by itself (glideFull)
    // where a take lands, at the take like its strands (18.12., user: „ggf. separat eine visuelle Anzeige wie bei den Strands
    // direkt am Take … für swarm und sharingpoint der liegt“): its sharing points left of the button, its swarm right
    const landsSides = (w) => {
      if (!w) return null;
      const swarms = new Set((A.data.snap?.cards ?? []).filter((c) => c.group).map((c) => c.label)), where = [...(w.tide ? [`tide:${w.tide}`] : []), ...(w.sharing ?? [])];
      const left = [...where.filter((n) => !swarms.has(n)).map((n) => (n.startsWith('tide:') ? { key: n, label: n.slice(5), kind: 'tide' } : { key: `sp:${n}`, label: n === 'own' ? 'LocalStorage' : n, kind: 'sharing' })), ...(w.device && w.device !== 'her' ? [{ key: `device:${w.device}`, label: A.t?.('open.deviceChip') ?? 'device', kind: 'device' }] : [])]; // sharing points: folders, areas, a thing (18.12.)
      const right = [...where.filter((n) => swarms.has(n)).map((n) => ({ key: `sp:${n}`, label: n, kind: 'swarm' })), ...(w.person ? [{ key: `sp:${w.person}`, label: w.person, kind: 'who' }] : [])]; // the swarm: a group, someone
      return left.length || right.length ? { left, right } : null;
    };
    function landsOfTake(s0) {
      const take = s0.rec === 'idle' && s0.chosenLine == null ? (s0.lines.at(-1)?.takes ?? [])[s0.at] ?? null : null;
      if (!take) return null;
      if (A.data.guestAt?.[take.id]) return landsSides(A.similar?.woher?.() ?? null); // the person carried into the line: where her takes land
      const c = A.chainAt?.(take.id);
      if (!c) return landsSides({ sharing: ['own'] }); // just taken: it lands here
      const at = [...(A.index?.tables?.sharingPoints?.get(c.head?.id?.u) ?? [])].map((x) => String(x).split(':')[0]); // every copy, by its u_ (3-index/index.js addPath)
      const by = c.head?.['@'], on = c.head?.id?.q;
      return landsSides({ sharing: [...new Set([c.from?.store, ...at].filter(Boolean))], person: by && by !== A.person?.label ? by : null, device: on && on !== A.device?.id ? on : null }); // mine, from here: told by LocalStorage alone
    }
    const takeData = { holding: A.data.holding, lands: landsOfTake(st), landsHeld: A.data.landsHeld ?? null, work: work.of, windowPath: A.data.windowPath ?? null, singlePath: A.data.singlePath ?? null, /* what a touch set going, where it goes on (bloom-work.js, 17.12.) */ composition, /* something chosen at who: the button's ring in sand (18.12.) */ clip, w: innerWidth, fan: A.data.fan, fanOff: A.data.fanOff, fanShift: A.data.fanShift, stackDrag: A.data.stackDrag, stackOrder: A.data.stackOrder, /* the stacked lines follow the finger and the rails (27.11.) */ playing: Boolean(A.player?.playing), thumbs: A.data.thumbs, thumbOf: A.thumbOf, buttonPic: A.data.buttonPic, cut: A.data.cut, cutRow: A.data.cutRow, rests: A.data.rests, lineShift: A.data.lineShift, split: A.data.split, calm: A.data.calm, timers: A.data.timers, flow: A.heard?.state, auto: A.settings.restartMs != null, autoWaits: A.settings.restartMs != null && Boolean(A.calm?.waiting), meter: A.settings.restartMs != null || A.settings.stillEndMs > 0, range: st.filters.range ?? {}, ranging: A.data.ranging, series: isLive(st) && !st.typing ? A.data.kindCounts?.series ?? 0 : 0, linesN: isLive(st) && !st.typing && st.rec === 'idle' ? st.lines.filter((l) => l.takes?.length).length : 0 };
    const svg = (L.lines?.t >= 1 ? '' : takeSvg(st, L, takeData)) // grown whole, the frame covers the take: only the lines are drawn
      + (L.lines ? linesSvg(st, L, clip, { pill: wideButton(Lm, st.wide, clip, st.wideMs, st.wideZoom ?? 1), pic: A.thumbOf?.(clip) ?? null, thumbOf: A.thumbOf, rests: A.data.rests, cut: A.data.cut, cutRow: A.data.cutRow,
        takes: st.wideLine ? st.lines.at(-1).takes : null, duneName, dayLabel, playing: Boolean(A.player?.playing), filming: Boolean(A.data.filming), picAt: A.thumbOf?.(st.wideLine ? st.lines.at(-1).takes[takeAt(st.lines.at(-1), st.wideMs).i] ?? clip : clip) ?? null }) : '');
    if ($('#take').dataset.svg !== svg) { $('#take').innerHTML = svg; $('#take').dataset.svg = svg; const ring = $('#take .motion'); if (ring) ring.style.opacity = (A.data.motionSeen ?? 0).toFixed(2); } // the motion ring as bright as it was (28.11.: it flickered)
    slide(L); // the picture, the drawing, the words and the row: one way, one clock (26.11.)
    const ob = st.onboard.on ? onboardingView(st.onboard, st.typing ? A.data.typing ?? '' : '', st.typing ? A.data.slot ?? null : null) : null; // onboarding: typed into its green chip (21.11.) – the field the tap opened (18.12.: its name, or its own word d)
    const earlier = !isLive(st) ? st.lines.at(-1)?.takes[st.at] : null; // an earlier take in the button: its own context, in the window and to change (21.11.)
    const edit = earlier && A.data.edit?.id === earlier.id ? A.data.edit : null;
    const ctx = earlier ? (edit?.text ?? earlier.context ?? '') : ob?.series ?? st.context;
    const live = st.typing ? (A.data.typing ?? '').trim() : '', slotCaret = ob?.slot && st.typing ? caretInSay() : null; // onboarding's green field: where its caret stands among the letters (18.12.)
    const row = earlier ? (st.typing ? seriesRow(ctx, '').map(asNow) : []) : ob ? onboardingRow(st.onboard, live, ob.slot, slotCaret) : seriesRow(ctx, st.sticky); // onboarding (30.11.): the name with the password gestures nested behind it
    const rp = $('#replay'), atMs = earlier && rp && !rp.paused ? rp.currentTime * 1000 : null;
    const heardWords = earlier ? takeWords(earlier.heard ?? '') : st.rec !== 'idle' ? (A.data.heardNow ?? []) : []; // from the sound: kept with the take, or read live while it runs (heard.js, 26.11.)
    // onboarding (18.12., user: „Der erste Take hat Name · Dann Name b … Bei Name d ist d frei … parallel darüber ergänzt“): the
    // window shows the take now as the series reads it – the name, then the name with the gesture's word, at one's own the
    // name and its field (onboardingNow). The name stands there once (before: put in front a second time, „Lena Lena Hunger“)
    const shownWords = [...(earlier ? takeWords(ctx).map((w) => ({ ...w, tone: 'now' })) : ob ? onboardingNow(st.onboard, live, ob.slot, slotCaret, st.sticky) : nowWords(ctx, st.sticky)), ...heardWords.map((w) => ({ ...w, tone: 'now', heard: true, ...(earlier ? {} : { from: null, to: null }) }))];
    const typingNow = st.typing && !ob?.slot && !earlier && String(A.data.typing ?? '').trim() ? typingTone(row, { caret: st.caret, join: Boolean(A.data.join) }) === 'now' : false; // the word being typed into the take now shows in the window at once, letter by letter (10.12.)
    if (typingNow) shownWords.push({ text: String(A.data.typing).trim(), tone: 'now', typing: true });
    A.data.timedWords = shownWords.some((w) => w.from != null);
    const nowText = st.strands.x ? nowHtml(shownWords, L, ob?.green ?? [], { len: earlier?.ms ?? 0, atMs, owned: ob?.owned ?? [] }) : '';
    if ($('#now').dataset.html !== nowText) { $('#now').innerHTML = nowText; $('#now').dataset.html = nowText; } // written only when it changed: the button's arc repaints often (calm.js)
    const rowEl = $('#row');
    rowEl.style.top = `${L.queueY}px`;
    Object.assign(rowEl.style, L.row ? { left: `${L.row.x}px`, right: 'auto', width: `${L.row.w}px`, padding: `0 ${Math.round(L.row.w * 0.4)}px` } : { left: '', right: '', width: '', padding: '' }); // Similar full across, and beside the take across (13.12.): the row under the take's column
    rowEl.classList.toggle('typing', st.typing);
    rowEl.classList.toggle('gone', !st.strands.x || Boolean(L.lines)); // the lines fill the screen (15.12.): the context lies there as a row
    $('#now').classList.toggle('gone', Boolean(L.lines));
    const rowText = rowHtml(row, { waiting: false, // one's own word: its empty chip stands in the nest from the start (onboardingRow, 02.12.; before: only while the keyboard was open, outside the nest)
      all: st.typing, on: st.typing && !ob?.slot, caret: st.caret, typing: st.typing && !ob?.slot ? A.data.typing : '', offers: ob?.green ?? [], owned: ob?.owned ?? [], open: A.data.open ?? undefined, join: Boolean(A.data.join), known: A.index ? (w) => A.index.tables.context.has(w.normalize('NFC').toLowerCase()) : null });
    const nTemplates = A.data.kindCounts?.template ?? 0; // the templates' bubble at the end of the row (21.11.): spread or tap = their lagoon
    const hasContexts = st.lines.some((l) => l.takes?.some((t) => t.context)); // my earlier contexts' bubble (10.12., user: „irgendwo bei Kontext sollte auch noch diese gelbe Bubble sein“): tap or spread = them in Similar, by date
    const rowAll = rowText + (!earlier && !ob && !st.typing && hasContexts ? '<span class="kind-bubble" data-role="kinds:context"><em>▭</em></span>' : '') + (!earlier && !ob && !st.typing && nTemplates ? `<span class="kind-bubble" data-role="kinds:template"><em>_</em><b>${nTemplates}</b></span>` : '');
    if (rowEl.dataset.html !== rowAll) { rowEl.innerHTML = rowAll; rowEl.dataset.html = rowAll; }
    A.data.graphLinks ??= graphLinks; // the graph's links, also for a tap on a node (gestures-take.js arrangedNow)
    A.handFollow?.();
    const sim = similarHtml(st, A.data.entries ?? [], L, { ...(A.data.similarLists ?? {}), composition, apart: A.similar?.apart ?? 0, work: work.of, landsHeld: A.data.landsHeld ?? null, singleLands: st.similar === 'single' ? landsSides(A.similar?.woher?.() ?? null) : null, looks: A.data.looks ?? {}, marked: [...(A.data.marked ?? [])], linksOf: graphLinks, vecOf: A.alike?.vecOf ?? null, soundOf: A.alike?.soundOf ?? null, vectorsAt: vectorsAt(), picked: A.data.picked ?? null, reads: A.notePage?.shown() ?? false, search: A.data.search ?? null, lang, kindLagoon: A.data.kindLagoon ?? null, searches: A.data.kindCounts?.search ?? 0, asks: (A.data.asks ?? []).length, templates: A.data.kindCounts?.template ?? 0, duneMap: A.data.duneMap ?? null, duneBase: A.data.duneBase ?? null, near: A.take?.here?.() ?? null, here: hereNow(), me: A.person?.label ?? '', lagoon: A.data.lagoon ?? null, pan: A.data.pan ?? null, scene: A.similar?.plane?.() ?? null });
    const lagoon = $('#similar'), lagoonOpen = st.similar !== 'closed';
    if (lagoonOpen !== Boolean(A.data.lagoonOpen)) { // Similar appears and goes moving (26.11., user): it comes in while the take glides down, fades while it glides back
      A.data.lagoonOpen = lagoonOpen;
      lagoon.classList.toggle('arriving', lagoonOpen); lagoon.classList.toggle('leaving', !lagoonOpen);
      clearTimeout(A.data.lagoonTimer);
      A.data.lagoonTimer = setTimeout(() => { lagoon.classList.remove('arriving', 'leaving'); A.paint(); }, lagoonOpen ? 420 : 240);
    }
    const opening = st.similar === 'single' && A.data.lastLevel !== 'single' ? lagoon.querySelector(`[data-key="card:${CSS.escape(String(st.pick ?? ''))}"]`)?.getBoundingClientRect() ?? null : null; // where the result stood in the lagoon
    // arranged by another sense than before (28.11., user): the lagoon turns round its middle (turn.js) – what stood there turns away as copies
    const arranged = (st.similar === 'many' || st.similar === 'full') && L.similarBox ? arrangementOf(st.filters) : null;
    const how = lagoon.dataset.text !== sim && !lagoon.classList.contains('leaving') && !matchMedia?.('(prefers-reduced-motion: reduce)').matches ? turnOf(A.data.arranged ?? null, arranged) : null;
    const ghosts = how ? leaving(lagoon) : null;
    // a step of the nesting within the same senses (18.12., user: „Date in Tag Monat Jahr smooth gleichmäßig“): the bubbles glide and grow out of each other (nest.js)
    const nestKey = arranged ? JSON.stringify([st.filters.group, st.filters.cross ?? null, st.filters.more ?? [], st.filters.value?.bundle ?? null]) : null;
    const nesting = !how && nestKey && A.data.nestKey && nestKey !== A.data.nestKey && lagoon.dataset.text !== sim && !lagoon.classList.contains('leaving') && !matchMedia?.('(prefers-reduced-motion: reduce)').matches ? nestBefore(lagoon) : null;
    A.data.nestKey = nestKey;
    if (!lagoon.classList.contains('leaving') && lagoon.dataset.text !== sim) { morph(lagoon, sim); lagoon.dataset.text = sim; A.data.arranged = arranged; }
    if (nesting) nestAfter(lagoon, nesting);
    const scene = A.similar?.plane?.(), dots = lagoon.querySelector('canvas.lagoon-dots'); // the lagoon of likeness: its points drawn after every paint (similar-lagoon.js, 04.12.)
    if (dots && scene?.lagoon) drawLagoon(dots, scene, { entries: A.data.entries ?? [], marked: A.data.marked ?? null, lasso: A.data.lasso ?? null, pan: panWithin(A.data.pan, scene.range), k: L.k });
    if (how) turn(lagoon, ghosts, how, layoutOf(L.similarBox, st.filters, L.k, A.data.duneMap ?? null, L.bottom).parts.inner); // only what differs is changed (morph.js, 26.11.): a card that stays keeps its element, nothing trembles
    if (opening && !matchMedia?.('(prefers-reduced-motion: reduce)').matches) { // the result opens out of its card into the single view (27.11., user): 0.32 s, eased
      const one = lagoon.querySelector('.single'), r = one?.getBoundingClientRect();
      one?.style.setProperty('transform-origin', '0 0');
      if (one && r?.width) one.animate([{ transform: `translate(${opening.x - r.x}px, ${opening.y - r.y}px) scale(${opening.width / r.width}, ${opening.height / r.height})`, opacity: 0.6 }, { transform: 'none', opacity: 1 }], { duration: 320, easing: 'cubic-bezier(.2,.8,.2,1)', fill: 'backwards' });
    }
    A.data.lastLevel = st.similar;
    A.cove?.paint(L); // cove where similar lies, the rails above it (05.12.)
    let over = overHtml(st, { w: innerWidth, h: innerHeight }, { ...(A.data.similarLists ?? {}), duneMap: A.data.duneMap ?? null, duneBase: A.data.duneBase ?? null, me: A.person?.label ?? '', lang, k: L.k, here: hereNow(), looks: A.data.looks ?? {}, space: A.st.space ?? null, marks: [...(A.data.similarLists?.marks ?? []), ...personMarks(A.direct?.dunes?.() ?? [], Date.now())], rail: (z, r) => railHtml(z, r, st.filters, A.data.similarLists?.all ?? [], { k: L.k, lang, reach: A.data.similarLists?.reach ?? [] }) }); // a sense over everything (26.11.); the letters and the date beside the large map (06.12.)
    // the sharing menu open (13.12., user: „Metadatenauswahl bei geöffnetem sharingpoint Anfangsbuchstaben Leiste und Dateleiste
    // sollen links und rechts bleiben · Map kann sich darüber einblenden so wie Sharingpoint auch darüber kann“): the open rails
    // of letters and date stay where they stand in Similar, over the menu; the map over everything as before
    const shareRails = st.share && !over && L.similarBox ? railsOpen(st.filters).filter((z) => z === 'initial' || z === 'date') : [];
    if (shareRails.length) { const rs = layoutOf(L.similarBox, st.filters, L.k, A.data.duneMap ?? null, L.bottom).parts.rails; over = shareRails.filter((z) => rs[z]).map((z) => railHtml(z, rs[z], st.filters, A.data.similarLists?.all ?? [], { k: L.k, lang, reach: A.data.similarLists?.reach ?? [] })).join(''); }
    if ($('#over').dataset.text !== over) { morph($('#over'), over); $('#over').dataset.text = over; }
    if (!st.filters.full) A.data.overShare = false;
    $('#over').classList.toggle('on-share', Boolean((A.data.overShare || shareRails.length) && st.share)); // opened from the row in the sharing menu (08.12.): the map over the swarm, closed = the swarm again
    const cg = $('#carry'), c = A.data.carry; // what is carried follows the finger
    cg.hidden = !c;
    if (c) Object.assign(cg.style, { left: `${c.x - 34}px`, top: `${c.y - 34}px`, backgroundImage: c.pic ? `url("${c.pic}")` : 'none' });
    cg.dataset.n = c?.n > 1 ? String(c.n) : ''; // several carried: their number on it (30.11.)
    // the take window as where it goes (30.11., user: „wenn Takefenster ausgewählt grauer Hintergrund wie bei Wolke“): grey behind it while what is carried lies over it
    if (st.similar === 'closed' && A.data.marked?.size) A.data.marked = new Set(); // Similar closed: nothing marked any more
    const dropping = Boolean(c && Math.hypot(c.x - L.cx, c.y - L.cy) < Math.max(L.rx ?? 0, L.ry ?? 0) + 30 * L.k);
    $('#focus').classList.toggle('drop', dropping); $('#window').classList.toggle('drop', dropping);
    const pv = $('#pickvideo'), db = st.similar === 'single' ? L.singleBox : null; // the picked result plays in its own element (17.11.): a repaint no longer stops it
    pv.hidden = !db;
    pv.style.visibility = st.dstrands?.v === false ? 'hidden' : ''; // the picture strand of the single view off: only context and sound (20.11.)
    if (db) { Object.assign(pv.style, { left: `${db.x}px`, top: `${db.y}px`, width: `${db.w}px`, height: `${db.h}px`, clipPath: `path('${outline(L.single, 0, db.x, db.y)}')` }); const e = (A.data.picked?.key === st.pick ? A.data.picked : null) ?? (A.data.entries ?? []).find((x) => x.key === st.pick); if (e?.thumb && pv.poster !== e.thumb) pv.poster = e.thumb; }
    else if (pv.src) { pv.pause(); pv.removeAttribute('src'); pv.poster = 'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7'; pv.load(); } // transparent: never the WebView's grey placeholder
    A.notePage?.paint(L); // the note of the result shown single lies where its window is (note-view.js, 05.12.)
    $('#note').textContent = A.data.note ?? '';
    const o = st.onboard;
    let h = o.on || (o.waits && A.data.tide === 'tide') ? hintOf({ ...o, takeNow: st.rec !== 'idle', shareOpen: st.share }) : null; // waits: all is taken, the hello is still to go
    if ((A.data.tide === 'ready' || (A.data.tide === 'again' && !o.on)) && !st.share) h = { step: 'join', role: 'button', gesture: 'swipe-up' }; // the moon answered (17.11.), or asks for new recordings (22.12.): the button shows the way there
    if (st.share && h && h.role !== 'hello') h = null; // the menu is open: nothing of the take pulses through it
    if (st.typing && h?.role === 'context') h = null; // writing already (30.11.): the green chip with its caret says where, the point no longer covers it
    if (!o.on) { // after the onboarding (30.11.): each further way once, until it was done
      const seen = new Set(read('sign.seen', [])), done = [st.typing && 'write', st.similar !== 'closed' && 'similar', st.share && 'who'].filter((w) => w && !seen.has(w));
      if (done.length) { done.forEach((w) => seen.add(w)); keep('sign.seen', [...seen]); }
      h = h ?? firstHint(st, seen, st.lines.reduce((n, l) => n + l.takes.length, 0));
    }
    const hint = L.lines ? '' : hintSvg(h, { L, sharing: A.data.sharing?.layout ?? null, w: innerWidth, h: innerHeight }); // the lines fill the screen (15.12.): nothing of the take pulses through them
    if ($('#hint').dataset.svg !== hint) { $('#hint').innerHTML = hint; $('#hint').dataset.svg = hint; }
    if (!st.typing && A.data.wasTyping) toStart(rowEl); // done writing: a long row glides back to its start, the next words in sight (20.11.)
    A.data.wasTyping = st.typing;
    if (st.typing) { // the caret stays in sight in a long row (17.11.)
      const c = rowEl.querySelector('.gap.caret') ?? rowEl.querySelector('.chip.typing') ?? rowEl.querySelector('.in-caret'); // the caret, behind the word being typed (22.11.) – or in the green field itself (18.12.)
      if (c) { const a = c.getBoundingClientRect(), box = rowEl.getBoundingClientRect(), mid = a.left + a.width / 2; if (mid < box.left + 40 || mid > box.right - 40) rowEl.scrollLeft += mid - (box.left + box.width / 2); } // within the row's own width (13.12.: beside Similar it lies under the take only)
    }
  }
  /** The row glides back to its beginning (≈ 450 ms, slowing down); a finger on it stops the glide. */
  function toStart(el) {
    const from = el.scrollLeft, t0 = performance.now();
    if (from < 1) return;
    const step = (now) => { const f = Math.max(0, Math.min(1, (now - t0) / 450)); if (el.dataset.gliding !== String(t0)) return; el.scrollLeft = from * (1 - f) ** 3; if (f < 1) requestAnimationFrame(step); else delete el.dataset.gliding; };
    el.dataset.gliding = String(t0);
    el.addEventListener('touchstart', () => delete el.dataset.gliding, { once: true });
    requestAnimationFrame(step);
  }
  function paintSharing() {
    if (!A.data.snap) return;
    const lay = A.L?.similarBox ? layoutOf(A.L.similarBox, A.st.filters, A.L.k, A.data.duneMap ?? null, A.L.bottom).parts : null, qb = lay?.quick ?? null; // the row of the senses: in the menu where it stands in Similar (08.12.)
    const open = lay ? railsOpen(A.st.filters) : [], sides = { left: open.includes('initial') && lay.rails.initial ? lay.rails.initial.x + lay.rails.initial.w : 0, right: open.includes('date') && lay.rails.date ? innerWidth - lay.rails.date.x : 0 }; // the open rails stand over the menu (app.js shareRails): it lies between them (18.12.)
    const v = sharingView(A.data.snap, { w: innerWidth, h: innerHeight }, { work: work.of, saveLabel: t('menu.download'), sides, drag: A.data.drag, rise: A.data.rise, quick: qb ? { box: qb, html: quickHtml(A.st.filters, qb, { here: hereNow(), opened: railsOpen(A.st.filters) }) } : null }); // an open rail holds its own sign at its top (18.12., user: the signs stood twice in the middle)
    A.data.sharing = v;
    $('#sharing').classList.toggle('choose', A.data.snap.meaning === 'choose');
    if ($('#sharing-svg').dataset.text !== v.svg) { $('#sharing-svg').innerHTML = v.svg; $('#sharing-svg').dataset.text = v.svg; }
    if ($('#sharing-html').dataset.text !== v.html) { // only when something changed: the share row stays where the finger left it, what breathes keeps its beat
      const at = $('#sharing-html .row')?.scrollLeft ?? 0;
      $('#sharing-html').innerHTML = v.html; $('#sharing-html').dataset.text = v.html;
      const row = $('#sharing-html .row'); if (row && at) row.scrollLeft = at;
    }
    const tk = A.data.snap.tideKeys; // the moon's tide (10.12.): who moved since the last look glides from pile to pile
    if (tk) { const moves = tideMoves(A.data.tideBefore, tk); A.data.tideBefore = tk; if (moves.length && !$('#sharing').hidden) flyTide(moves, { rectOf: (p) => $(`#sharing-html [data-pile="${p}"]`)?.getBoundingClientRect() ?? null, reduced: Boolean(matchMedia?.('(prefers-reduced-motion: reduce)').matches) }); }
    for (const el of $('#sharing-html').querySelectorAll('.card')) el.classList.toggle('suggest', Boolean(A.data.suggest) && el.textContent.trim().startsWith(A.data.suggest)); // the person of the single view first in sight (21.11.)

    A.paint();
  }
  A.paintSharing = paintSharing;
  // a stroke fills where something goes on (bloom-work.js): painted anew at most every 120 ms – a take computes ≈ 30 pictures a
  // second, 8 paints a second are enough to see it fill, and a screen that waits stays still
  let workPaint = null;
  work.on(() => { workPaint ??= setTimeout(() => { workPaint = null; A.paint?.(); if (!$('#sharing')?.hidden) paintSharing(); }, 120); });

  // ---------- touches and keys ----------
  const g = gesturesOf(A);
  // what every touch leaves where it lands (17.12., bloom.js): one layer over all, and every vibration also as rings there
  // what a swipe from the button would mean right now (bloom.js, before the finger lets go): the button's own table – nothing where an earlier
  // branch of gestures-take.js button() takes the finger: the open clip, a guest deciding ↑ ↓, the line that follows it
  const bloomMeaning = ({ role, dir, far }) => {
    const st = A.st;
    const pile = role === 'button' && (A.similar?.carried || (A.similar?.looking && st.pick)) ? A.similar?.deciding?.() : null; // the moon deciding about someone (17.12.): ↑ on, ↓ back
    if (pile === 'aside' && (dir === 'up' || dir === 'down')) return dir === 'up' ? { do: 'tide-back', pile } : null; // set aside (22.12.): ↑ = she waits again, there is no further down
    if (pile && (dir === 'up' || dir === 'down')) return { do: dir === 'up' ? 'tide-up' : 'tide-down', pile };
    if (A.colours?.open) return null; // the finger glides over the tones: it is no swipe
    if (role !== 'button' || !dir || st.wide > 0.02 || A.similar?.carried || (A.similar?.looking && st.pick) || (A.data.kindLagoon === 'ask' && st.similar === 'single')) return null;
    if ((dir === 'left' || dir === 'right') && st.rec === 'idle' && takesOn(st) && st.chosenLine == null && !(isLive(st) && dir === 'left')) return null; // the line follows the finger: what it shows is what comes
    if (st.onboard?.on && !st.onboard.name && !st.onboard.nameSign) return null; // first the name: the row shakes instead
    return buttonMeaning(st, { type: 'swipe', dir, far });
  };
  // what bloom can light for the button: the window, where a kept take lands, the words, the takes of the line, the button, Similar
  const bloomGeometry = () => {
    const L = A.L;
    if (!L) return null;
    const st = A.st, n = st.lines.at(-1)?.takes.length ?? 0;
    const thumb = (s) => outline({ cx: s.x, cy: s.y, rx: s.r * Math.min(1, L.aspect), ry: s.r * Math.min(1, 1 / L.aspect), n: L.n }, 4); // a take on the line has the window's form (paint.js)
    const landing = lineSlots(L, n + 1, n + 1).find((s) => s.i === n); // left of the button: where a take kept now lands
    const chips = [...document.querySelectorAll('#row .chip')].map((c) => c.getBoundingClientRect()).filter((r) => r.width), x0 = Math.min(...chips.map((r) => r.left)), y0 = Math.min(...chips.map((r) => r.top)); // the words as they stand, not the row's whole width
    const row = chips.length ? { x: x0, y: y0, w: Math.max(...chips.map((r) => r.right)) - x0, h: Math.max(...chips.map((r) => r.bottom)) - y0 } : null;
    return { window: { d: outline(L, 6) }, next: landing ? { d: thumb(landing) } : null, row,
      line: lineSlots(L, n, st.at, A.data.lineShift ?? 0).map((s) => ({ d: thumb(s) })), button: L.button, single: L.similarBox ?? null };
  };
  const bloom = bloomOf(document.body, { home: () => (A.L?.button ? { x: A.L.button.x, y: A.L.button.y } : null), meaning: bloomMeaning, geometry: bloomGeometry });
  twinVibrate(navigator, bloom);
  A.handFollow = g.handFollow; // the hand turns the graph while the visual strand is on (10.12.)
  A.gesture = (ev) => { // a gesture from another channel than the finger: voice, a hand in the picture (channels.js, 28.11.) – it means what it means on the button
    A.calm.poke();
    bloom.at(ev, A.L?.button ?? null); // shown at the button, as a finger there would show it
    if (A.st.share) return ev.type === 'swipe' && ev.dir === 'down' ? A.engine?.show(false) : null; // the sharing menu open: only ↓ (closed); its cards need a finger
    return g.onEvent(ev, null);
  };
  A.touch = (ev) => { A.calm.poke(); bloom.at(ev, ev.x != null ? { x: ev.x, y: ev.y } : null); return g.onEvent(ev, null); }; // a finger in the air (a hand, channels.js): the finger's own handler, wherever it points
  A.channels = channelsOf(A).start();
  // what the window shows decides how the picture covers it (20.11.): the camera (asked 1:1, the device decides), a take, a wavelet
  const picture = () => { const r = $('#replay'), v = r && !r.hidden && r.videoWidth ? r : $('#live'); const a = v.videoWidth && v.videoHeight ? v.videoWidth / v.videoHeight : 1; if (Math.abs(a - (A.data.picture ?? 1)) > 0.01) { A.data.picture = a; A.paint(); } };
  for (const v of [$('#live'), $('#replay')]) for (const e of ['loadedmetadata', 'resize', 'play']) v.addEventListener(e, picture);
  for (const e of ['play', 'pause', 'ended']) $('#replay').addEventListener(e, () => A.paint()); // the button shows ▶ or ❚❚ for an earlier take (21.11.)
  $('#replay').addEventListener('timeupdate', () => { if (A.data.timedWords) A.paint(); }); // a word with its own time lights up while it is said (21.11.)
  new MutationObserver(picture).observe($('#replay'), { attributes: true, attributeFilter: ['hidden'] });
  A.pictureAspect = () => A.data.picture ?? 1;
  listen($('#screen'), (ev, e) => { try { bloom.event(ev); } catch { /* a ring never costs a gesture */ } A.calm.poke(); return g.onEvent(ev, e); }, (p) => { if (p.phase === 'down' && A.colours?.open) return; try { bloom.point(p); } catch { /* as above */ } }); // on the ring the dots answer themselves // a touch is input: no start by itself under a finger · bloom shows it first
  const say = $('#say');
  say.addEventListener('input', () => {
    A.calm.poke();
    if (!say.value.includes(ZW)) { say.value = ZW + say.value; say.setSelectionRange?.(say.value.length, say.value.length); if (say.value === ZW) g.backspace(); } // the mark went: Backspace with nothing typed (21.11.)
    let now = say.value.replace(ZW, '');
    if (!A.st.onboard.on && /[\s()]/.test(now)) { now = g.typed(now); say.value = ZW + now; say.setSelectionRange?.(say.value.length, say.value.length); } // a word ends at a space or bracket: a chip at once (22.11.)
    A.data.typing = now;
    if (!A.st.onboard.on) A.similar.refresh(); // 18.12. (user: „hängt die Tastatur eine ganze Zeit“): the onboarding's name and own word search nothing – no lagoon counted anew at every letter
    A.paint();
  });
  // the caret moved without a letter (a keyboard's arrows, iOS' space bar held): the green field shows it where it is (18.12.)
  let caretWas = null;
  document.addEventListener('selectionchange', () => { if (document.activeElement !== say || !A.st.typing || !A.st.onboard.on) return; const c = caretInSay(); if (c !== caretWas) { caretWas = c; A.paint(); } });
  say.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === 'Escape') { e.preventDefault(); A.endTyping(); } }); // Enter (and Escape on a keyboard of its own) = done: the keyboard goes, blur commits
  // a keyboard of its own (iPad, a laptop; 13.12.): a letter typed while nothing has the focus is written into the context
  // where the caret last stood (gestures-take.js keyed); a field of its own (thoughts, the map's line) keeps its keys
  document.addEventListener('keydown', (e) => { const el = document.activeElement; if (el && el !== document.body && el !== say && /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName)) return; if (el?.isContentEditable) return; if (el !== say && g.keyed(e)) A.calm.poke(); });
  // iOS Safari (30.11., user: "die Tastatur erscheint im Browser nicht direkt"): the keyboard only comes from a focus inside the
  // touch's own end or its click; openTyping waits for it during a touch on iOS (13.12.) and marks the wish, this keeps it.
  A.ios = /iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1); // iPadOS says Mac
  let untouch = 0;
  document.addEventListener('touchstart', () => { clearTimeout(untouch); A.data.touching = true; }, true); // early: before the touch's own handlers
  const wanted = (e) => {
    if (e?.type === 'touchend') { clearTimeout(untouch); untouch = setTimeout(() => { A.data.touching = false; }, 60); } // pointerup may come right after touchend: it still waits
    if (say.dataset.want && A.st.typing && document.activeElement !== say) { say.focus({ preventScroll: true }); const at = Number(say.dataset.sel ?? say.value.length); say.setSelectionRange?.(at, at); }
    if (document.activeElement === say || !A.st.typing) delete say.dataset.want;
  };
  for (const t of ['touchend', 'click']) document.addEventListener(t, wanted, true);
  // a blur within FRESH_MS of opening is the browser's (13.12.: iOS gave the focus away again with the touch's own click,
  // the green chip came and went): writing stays open, the next touch's end focuses again. Mine go through A.endTyping.
  const FRESH_MS = 800;
  let ending = false, wordsBefore = null; // wordsBefore: what the take now held when writing began: what is new goes to everyone connected directly (30.11.)
  /** Writing done: what is written is kept (as the blur always did), the keyboard goes. Also when the field lost its focus already. */
  const doneTyping = () => {
    g.commit(); A.data.slot = null; A.data.lastCaret = { at: A.st.caret, text: A.st.context, edit: Boolean(A.data.edit) }; // where a keyboard of its own writes on (keyed) · the onboarding's field is shut (18.12.)
    A.dispatch({ type: 'typing', on: false }); g.finish();
    if (A.direct?.open().length && wordsBefore && !A.st.onboard.on) A.direct.words(nowWords(A.st.context, A.st.sticky).map((w) => w.text).filter((w) => !wordsBefore.has(w)));
    wordsBefore = null; delete say.dataset.want;
  };
  A.endTyping = () => { if (!A.st.typing && document.activeElement !== say) return; ending = true; if (document.activeElement === say) say.blur(); ending = false; if (A.st.typing) doneTyping(); };
  // no zoom of the whole view in the browser (30.11., user: on iOS everything moved): Safari ignores user-scalable=no for pinches
  for (const t of ['gesturestart', 'gesturechange', 'gestureend']) document.addEventListener(t, (e) => e.preventDefault(), { passive: false });
  document.addEventListener('touchmove', (e) => { if (e.touches.length > 1 || (e.scale ?? 1) !== 1) e.preventDefault(); }, { passive: false });
  say.addEventListener('focus', () => { wordsBefore ??= new Set(nowWords(A.st.context, A.st.sticky).map((w) => w.text)); });
  say.addEventListener('blur', () => {
    if (!ending && A.st.typing && performance.now() - (A.data.openedAt ?? 0) < FRESH_MS && document.visibilityState === 'visible') { say.dataset.want = '1'; return; }
    if (A.st.typing) doneTyping(); else wordsBefore = null;
  });
  const keyboardNow = () => { const px = measure(); if (px !== A.st.keyboard) A.dispatch({ type: 'keyboard', px }); else A.paint(); liftField(); };
  globalThis.visualViewport?.addEventListener('resize', keyboardNow);
  globalThis.visualViewport?.addEventListener('scroll', keyboardNow);
  // the field to write a town in under the map (18.12., user: „nur soweit hochrutschen, dass Tastatur darunter sichtbar … in hoch und
  // querformat das Feld direkt über Tastatur sichtbar“): while it is written it lies right above the keyboard, the chips' gap between
  // (CHIP_GAP) – only the field moves, the page stays; a field in sight anyway stays where it is. Before the keyboard is measured
  // (its first 0.7 s) as high as it was last seen, else KEYBOARD_GUESS of the screen; a keyboard of its own (none on the screen): no lift.
  function liftField() {
    const el = document.activeElement, root = document.documentElement;
    if (!el?.classList?.contains('map-write')) { if (root.style.getPropertyValue('--map-lift')) root.style.removeProperty('--map-lift'); return; }
    if (scrollY) scrollTo(0, 0); // the browser scrolled the page to the field: back, the field comes up by itself
    const vv = globalThis.visualViewport, seen = Math.max(0, Math.round(innerHeight - (vv ? vv.offsetTop + vv.height : innerHeight)));
    const kb = seen || A.data.nativeKeyboard || (performance.now() - (A.data.mapFocusAt ?? 0) < 700 ? A.data.keyboardSeen || Math.round(KEYBOARD_GUESS * innerHeight) : 0); // the APK: its keyboard plugin says how tall
    const was = parseFloat(root.style.getPropertyValue('--map-lift')) || 0, r = el.getBoundingClientRect(), top = r.top - was;
    const want = Math.min(0, innerHeight - kb - CHIP_GAP - r.height - top);
    if (Math.abs(want - was) > 0.5) root.style.setProperty('--map-lift', `${want.toFixed(1)}px`);
  }
  document.addEventListener('focusin', (e) => { if (!e.target?.classList?.contains('map-write')) return; A.data.mapFocusAt = performance.now(); liftField(); for (const ms of [300, 750]) setTimeout(liftField, ms); });
  document.addEventListener('focusout', (e) => { if (e.target?.classList?.contains('map-write')) setTimeout(liftField, 0); });
  say.addEventListener('focus', () => setTimeout(keyboardNow, 300));
  addEventListener('resize', () => { edges = insets(); keyboardNow(); paintSharing(); });
  // Android's back button (native app; also lost in the rewrite): one step back — typing, the sharing menu's lists, the menu, Similar — then the app goes to the background
  globalThis.Capacitor?.Plugins?.App?.addListener?.('backButton', () => {
    if (A.colours?.open) return A.colours.shut();
    if (A.st.typing) return A.endTyping();
    if (A.st.share) return A.engine?.back?.() ? null : A.engine?.show(false);
    if (A.st.filters.full) return A.dispatch({ type: 'filters', filters: { ...A.st.filters, full: null } }); // a sense over everything: back to its rail (26.11.)
    if (A.st.similar !== 'closed' && A.st.similar !== 'single' && A.st.filters.open) return A.dispatch({ type: 'filters', filters: { ...A.st.filters, open: null, group: null, value: { ...A.st.filters.value, bundle: undefined } } }); // an open rail first (26.11.)
    if (A.st.similar !== 'closed') return A.dispatch({ type: 'similar', level: A.st.similar === 'single' ? 'many' : 'closed' });
    if (A.st.wide > 0.02) return A.dispatch({ type: 'wide', spread: 0 });
    return globalThis.Capacitor.Plugins.App.minimizeApp?.();
  });
  addEventListener('hashchange', () => { if (location.hash) return; if (A.st.share) A.engine?.show(false); else if (A.st.similar !== 'closed') A.dispatch({ type: 'similar', level: 'closed' }); });

  // the start check (09.12., open-ask.js): what is turned on is asked at every start and every time Sign goes away
  // (closed, another app, the screen locked: the page is hidden) – a warm veil over the window until it is passed
  A.open = openAsk({ keychain, device, say: (k) => t(k), note: (x) => A.say(x),
    askText: (o) => askThoughts({ say: o, twice: o.twice }),
    faceNow: async () => { const v = document.querySelector('#live'); if (!v?.videoWidth) return null; const f = await (await (await import('../6-compute/face.js')).loadFace()).detect(v); return f.length === 1 ? f[0].v : null; },
    passkey: passkeyOf(location.hostname) });
  await A.open.lock().catch(() => false);
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden' && !A.open.asking) A.open.lock().catch(() => {}); });

  // the small pictures of the kept lines are asked for as they are painted (A.thumbOf, 26.11.); the camera after the first paint (15.11.)
  measure();
  up = true;
  paint();
  requestAnimationFrame(() => document.body.classList.add('ready'));
  setTimeout(() => Promise.resolve(A.take.openCamera()).catch(() => {}).finally(() => setTimeout(() => A.startNear?.(), 1500)), 350);
  (globalThis.requestIdleCallback ?? ((f) => setTimeout(f, 1)))(() => setTimeout(() => A.similar?.warmMap?.(), 4000)); // the map's library and cards ahead (02.12.) // Nearby after the camera's question was answered (01.12.)
  A.engine?.runRules?.().catch(() => {});
  globalThis.SIGN = A; // for the debugging console only
}
/**
 * The graph's lines joined on purpose (28.11.): what the index's weave holds for a take – chains that build on it, series it
 * is in. 10.12. (review): made for one app (A) – at the module's top A is not known, every call threw (the graph with its
 * links could not be drawn since 28.11.).
 */
const graphLinksOf = (A) => (e) => {
  const w = A.index?.tables?.weave;
  if (!w) return [];
  return [...new Set([e.chain?.key, e.key, e.id].filter(Boolean).flatMap((k) => [...(w.get(k) ?? [])]))];
};
/** How many vectors this device knows (10.12., review): the graph lays its space anew when more came – one number, read once per paint. */
const vectorCount = (A) => () => (A.motion?.state?.vectors ?? 0) + (A.seen?.state?.vectors ?? 0) + (A.cutsMusic?.state?.music ?? 0);

