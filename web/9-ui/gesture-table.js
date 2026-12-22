// gesture-table.js — the gestures of the button as data: what a gesture means in which situation, and how each channel
//                    (finger, voice, hand in the picture, glasses) names a gesture (Beyond · Design, 28.11.).
//
// Purpose:   Beyond: "weitere Kanäle (Stimme, Videogeste, Brille) als Zuordnung" (WAVES „Struktur von Beyond“). Until
//            28.11. the meaning of a gesture on the button was code (take-state.js buttonMeaning, an if-chain); since
//            16.11. the table lived only in done [............]/4-first-ui/gestures.js. Now three layers, each data:
//              situation   what the screen is doing, in seven facts read from the state (situationOf)
//              BUTTON      rows { g, if, do, far, step, what }: the first row whose gesture and facts fit gives the
//                          meaning; `far` is the meaning when the gesture went far (missing = the same as near);
//                          do: null = nothing · step: true = 'whole' when far, else 'inner' · what: true = what is chosen
//              CHANNELS    how a channel names the six gestures (tap, held, ↑ ↓ ← →) and "far": a finger by direction and
//                          distance, a voice by a word, a hand in the picture by a movement, glasses by a touch on the
//                          temple. A new channel is a new entry here; the meanings stay where they are.
//            And the way back (gestureFor): which gesture means an intent right now – so a voice can say what it
//            wants ("speichern") and gets the gesture that does it in this situation, or nothing when none does.
// Depends:   nothing (pure)
// Test:      tests/ui.test.mjs ("gesture table"): every one of 15,552 situations × gestures gives what the if-chain
//            until 28.11. gave; the channels and the way back
//            22.12. (user: „halten ist doch solange aufnehmen die Strands wie gehalten · Welche Geste sonst“): held is the sixth
//            gesture – on the button the strands run as long as the finger stays; on the ground (GROUND, the free surface round
//            the take) my colours open, its far = held on, past CLOSES: the app closes (closing.js).
// Limits:    first fit wins, so the order of the rows is part of the meaning (as the order of the ifs was) · 24 rows ·
//            a lookup walks ≤ 24 rows (< 1 µs) · voice words are matched whole, lower case, without accents.

/**
 * The seven facts a meaning depends on. s: the state of take-state.js · live: is the button on the take being made
 * (take-state.js live(s); given in, so this wavelet needs nothing of take-state).
 */
export function situationOf(s, live) {
  const rec = s.rec;
  const running = live && rec !== 'idle';
  const ready = live && rec === 'idle' && s.chosenLine == null;
  const chosen = s.sel === 'element' && s.similar === 'single' ? 'element' : s.sel === 'lagoon' && s.similar !== 'closed' ? 'lagoon' : s.chosenLine != null ? 'line' : null;
  return { still: !live, lineChosen: s.chosenLine != null, rec, running, ready, chosen, picture: Boolean(s.strands?.v) && !s.onboard?.on, written: Boolean(s.context) };
}

/** The button (16.11.–28.11., md [Overview]/DESIGN.md „button“). The order is part of the meaning: the first row that fits. */
export const BUTTON = Object.freeze([
  // tap: ▶ another take · ▶ a chosen line through · ● start · ❚❚ pause · ● on
  { g: 'tap', if: { still: true }, do: 'play' },
  { g: 'tap', if: { lineChosen: true, rec: 'idle' }, do: 'play-line' },
  { g: 'tap', if: { rec: 'idle' }, do: 'start' },
  { g: 'tap', if: { rec: 'recording' }, do: 'pause' },
  { g: 'tap', do: 'resume' },
  // held (22.12., user, as on 08.11.): every strand that is on, for as long as the finger stays – on an earlier take or a chosen
  //   line too, live at once · paused: it goes on as long as held
  { g: 'hold', if: { rec: 'idle' }, do: 'take-held' },
  { g: 'hold', if: { rec: 'paused' }, do: 'resume-held' },
  // ↑ shares what is chosen – the element, the lagoon, the line – else one picture straight to sharing, else the menu
  { g: 'up', if: { chosen: 'element' }, do: 'share-element' },
  { g: 'up', if: { chosen: 'lagoon' }, do: 'share-lagoon' },
  { g: 'up', if: { chosen: 'line' }, do: 'share-line' },
  { g: 'up', if: { ready: true, picture: true }, do: 'photo-share' },
  { g: 'up', do: 'share' },
  // something chosen, not recording: ← far = the words onto all of it, ↓ far = out of all of it; a little = nothing
  { g: 'left', if: { chosen: 'line', running: false }, do: null, far: 'line-with' },
  { g: 'down', if: { chosen: 'line', running: false }, do: null, far: 'line-without' },
  { g: 'left', if: { chosen: ['element', 'lagoon'], running: false }, do: null, far: 'with', what: true },
  { g: 'down', if: { chosen: ['element', 'lagoon'], running: false }, do: null, far: 'without', what: true },
  // ↓ recording: the video anew (far: the context too) · not recording (09.12., user: „Button nach unten ziehen Context
  //   und weiter visuell neu“): fresh – the context goes, the button comes back to the live picture, with a short drop
  { g: 'down', if: { running: true }, do: 'anew', far: 'anew-all' },
  { g: 'down', do: 'fresh' },
  // ← recording: kept (a little: the innermost goes next, far: the whole gesture) · ready: words out without saving,
  //   or with nothing written one picture · otherwise the next take on the line (far: the next nesting)
  { g: 'left', if: { running: true }, do: 'keep', step: true },
  { g: 'left', if: { ready: true, written: true }, do: 'words-out', step: true },
  { g: 'left', if: { ready: true }, do: 'photo', step: true },
  { g: 'left', do: 'next', far: 'next-nest' },
  // → recording: kept and played at once · otherwise the take before (far: the nesting before)
  { g: 'right', if: { running: true }, do: 'keep-play' },
  { g: 'right', do: 'before', far: 'before-nest' },
]);
/** The ground held (22.12., user: „Welche Geste sonst“ · „Halten auf freie fläche“): my colours · held on: the app closes – while a take runs only that, and it is kept first. */
export const GROUND = Object.freeze([
  { g: 'hold', if: { running: false }, do: 'colours', far: 'close' },
  { g: 'hold', do: null, far: 'close' },
]);

const fits = (want, have) => (Array.isArray(want) ? want.includes(have) : want === have);

/** The gesture as the table names it: 'tap' | 'hold' | 'up' | 'down' | 'left' | 'right' (null for anything else). */
export const gestureName = (g) => (g?.type === 'tap' || g?.type === 'hold' ? g.type : g?.type === 'swipe' ? g.dir : null);

/**
 * What a gesture means: table + situation (situationOf) + gesture { type: 'tap' | 'hold' | 'swipe', dir, far } →
 * { do, step?, what? } or null. The same answers as the if-chain until 28.11. (the test walks every case).
 */
export function meaningIn(table, f, g) {
  const name = gestureName(g);
  if (!name) return null;
  for (const row of table) {
    if (row.g !== name) continue;
    if (row.if && !Object.entries(row.if).every(([k, v]) => fits(v, f[k]))) continue;
    const act = g.far && 'far' in row ? row.far : row.do;
    if (act == null) return null;
    const out = { do: act };
    if (row.step) out.step = g.far ? 'whole' : 'inner';
    if (row.what) out.what = f.chosen;
    return out;
  }
  return null;
}

/**
 * The way back: which gesture means `intent` right now (a voice says "speichern", glasses have a "keep" key)? →
 * { type, dir?, far } or null when nothing means it in this situation. The near gesture first, then the far one.
 */
export function gestureFor(table, f, intent) {
  for (const far of [false, true]) {
    for (const name of ['tap', 'left', 'right', 'up', 'down', 'hold']) {
      const g = name === 'tap' || name === 'hold' ? { type: name, far } : { type: 'swipe', dir: name, far };
      if (meaningIn(table, f, g)?.do === intent) return g;
    }
  }
  return null;
}

/**
 * How each channel names the six gestures and "far". A finger is what touch.js and swipe.js already read; the others
 * are entries for the channels Beyond adds – a voice (live words of Whisper, heard.js), a hand in the picture
 * (landmarks :~l, 6-compute), glasses (a touch on the temple). Only the finger is wired today.
 */
export const CHANNELS = Object.freeze({
  finger: { tap: 'tap', hold: 'held 0.45 s; far: held on, 3 s', up: 'swipe up', down: 'swipe down', left: 'swipe left', right: 'swipe right', far: 'past 45 % of the way to the edge (swipe.js)' },
  voice: {
    de: { tap: ['tippen', 'jetzt'], hold: [], up: ['hoch', 'nach oben'], down: ['runter', 'nach unten'], left: ['links', 'nach links'], right: ['rechts', 'nach rechts'], far: ['weit', 'ganz'] },
    en: { tap: ['tap', 'now'], hold: [], // a voice holds nothing: it says what starts and what ends
      up: ['up'], down: ['down'], left: ['left'], right: ['right'], far: ['far', 'all'] },
    // an intent said by its word: looked up with gestureFor in the situation of the moment
    intents: {
      de: { start: ['aufnehmen', 'los'], pause: ['pause', 'warte'], resume: ['weiter'], keep: ['speichern', 'behalten'], 'keep-play': ['abspielen'], anew: ['nochmal', 'neu'], play: ['spielen', 'zeigen'], share: ['teilen'], 'photo-share': ['bild teilen'], photo: ['bild', 'foto'], next: ['nächster', 'nächstes'], before: ['davor', 'zurück'], colours: ['farben', 'farbe'], close: ['beenden'] },
      en: { start: ['record', 'go'], pause: ['pause', 'wait'], resume: ['continue'], keep: ['save', 'keep'], 'keep-play': ['play back'], anew: ['again', 'redo'], play: ['play', 'show'], share: ['share'], 'photo-share': ['share picture'], photo: ['picture', 'photo'], next: ['next'], before: ['back', 'before'], colours: ['colours', 'colors'], close: ['quit'] },
    },
  },
  hand: { tap: 'pinch (thumb and index meet)', hold: 'pinched and still', up: 'open hand moves up', down: 'open hand moves down', left: 'open hand moves left', right: 'open hand moves right', far: 'the movement crosses half the picture' },
  glasses: { tap: 'tap on the temple', hold: 'a finger rests on the temple', up: 'swipe up on the temple', down: 'swipe down on the temple', left: 'swipe back on the temple', right: 'swipe forward on the temple', far: 'two fingers' },
});

const plain = (w) => String(w ?? '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/\s+/g, ' ').trim();

/**
 * Words heard → a gesture in this situation (situationOf), or null. First a direction word (with "weit"/"ganz" = far), then an intent
 * word looked up with gestureFor. lang: 'de' | 'en'. words: a phrase ("ganz links", "speichern").
 */
export function gestureFromWords(words, f, { lang = 'de', table = BUTTON } = {}) {
  const v = CHANNELS.voice, said = plain(words), has = (list) => (list ?? []).some((w) => ` ${said} `.includes(` ${plain(w)} `));
  const names = v[lang] ?? v.en, far = has(names.far);
  for (const name of ['tap', 'hold', 'up', 'down', 'left', 'right']) {
    if (has(names[name])) return name === 'tap' || name === 'hold' ? { type: name, far } : { type: 'swipe', dir: name, far };
  }
  const intents = v.intents[lang] ?? v.intents.en;
  const asked = Object.entries(intents).filter(([, list]) => has(list)).sort((a, b) => Math.max(...b[1].map((w) => plain(w).length)) - Math.max(...a[1].map((w) => plain(w).length))); // the longest word first: "bild teilen" before "teilen"
  for (const [intent] of asked) { const g = gestureFor(table, f, intent); if (g) return g; }
  return null;
}
