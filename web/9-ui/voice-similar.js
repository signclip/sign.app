// voice-similar.js — Similar steered by voice: open and close it, the rails of the metadata selection, the lagoon
//                    arranged by one to four senses, a letter, a time (28.11., user: „Similar auch steuern über Sprache
//                    und Bewegung … multidimensionale Ansicht … Metadaten-Auswahl, Steuern der Wolke“).
//
// Purpose:   what follows the call word („Sign …“, 5-take/voice.js) is first read here; only what names nothing of
//            Similar goes on to the button (gesture-table.js). Everything is done by the same reducers a finger uses
//            (similar-zoom.js, similar-view.js), so a spoken step and a touched one leave the same state:
//              level     „ähnlich“ / „auf“ = the lagoon · „voll“ = full · „zu“ = closed
//              rail      „Datum“ · „Ort“ / „Karte“ · „Buchstaben“ = its rail opens beside the others; „… zu“ = shut;
//                        „… groß“ = over everything
//              arrange   „nach Datum“, „nach Ort und Buchstaben“, „nach wer“ = the lagoon bundled by that sense, a
//                        second one = the grid, a third and fourth = the graph by nearness (zoomZone, squeezed as a
//                        finger does in the zone) · „feiner
//                        …“ / „gröber …“ = a step finer or coarser in it
//              letter    „Buchstabe B“ (also spoken: „be“, „zett“) = that letter chosen, again = no longer
//              time      „heute“ · „gestern“ · „diese Woche“ · „letzte Woche“ · „dieser Monat“ · „letzter Monat“ · a month
//                        („November“: the last one up to now) · a year („2025“) = only that time
//              all       „alles“ = nothing chosen any more
//              turn      „drehen“ / „zurückdrehen“ = the lagoon turned through its senses (a grid swaps its directions,
//                        a graph brings the next sense to the front; similar-arrange.js turned)
// In / out:  similarAct(phrase, lang) → act or null · applyAct(st, act, { now }) → { level?, filters? } (pure)
// Depends:   similar-zoom.js, similar-view.js
// Test:      tests/ui.test.mjs ("voice in Similar"), tests/lite.test.mjs
// Limits:    German and English words · a letter only with „Buchstabe“ before it (a lone „be“ is too often a word) ·
//            months in local time, as the calendar shows them (similar-zoom.js periodRange) · who has no rail: „wer“
//            arranges by who, choosing who stays with the button.

import { zoomZone, openRail, closeZone, railsOpen, periodRange } from './similar-zoom.js';
import { setFilter } from './similar-view.js';
import { turned } from './similar-arrange.js';
import { has } from '../1-model/has.js'; // no map in this app: „Karte groß“ opens Similar

const plain = (w) => String(w ?? '').toLowerCase().replace(/ß/g, 'ss').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9 ]/g, ' ').replace(/\s+/g, ' ').trim();

const WORDS = {
  de: {
    many: ['ahnlich', 'auf', 'offnen', 'wolke'], full: ['voll', 'vollbild'], closed: ['zu', 'schliessen', 'weg'],
    zones: { initial: ['buchstaben', 'alphabet', 'abc'], date: ['datum', 'kalender', 'zeit'], dune: ['ort', 'orte', 'karte'], who: ['wer', 'personen'] },
    turn: ['drehen', 'dreh', 'drehung', 'weiterdrehen'], back: ['zuruckdrehen', 'zuruck drehen'],
    by: ['nach', 'ordnen'], finer: ['feiner', 'genauer'], coarser: ['grober'], big: ['gross', 'uber allem'], letter: ['buchstabe'], all: ['alles', 'zurucksetzen'],
    today: ['heute'], yesterday: ['gestern'], thisWeek: ['diese woche'], lastWeek: ['letzte woche'], thisMonth: ['dieser monat', 'diesen monat'], lastMonth: ['letzter monat', 'letzten monat'],
    months: ['januar', 'februar', 'marz', 'april', 'mai', 'juni', 'juli', 'august', 'september', 'oktober', 'november', 'dezember'],
    letters: { a: 'A', be: 'B', ce: 'C', ze: 'C', de: 'D', e: 'E', ef: 'F', ge: 'G', ha: 'H', i: 'I', jot: 'J', ka: 'K', el: 'L', em: 'M', en: 'N', o: 'O', pe: 'P', ku: 'Q', er: 'R', es: 'S', te: 'T', u: 'U', vau: 'V', we: 'W', ix: 'X', ypsilon: 'Y', zett: 'Z' },
  },
  en: {
    many: ['similar', 'open', 'lagoon'], full: ['full'], closed: ['close', 'away'],
    zones: { initial: ['letters', 'alphabet', 'abc'], date: ['date', 'calendar', 'time'], dune: ['location', 'map', 'where'], who: ['who', 'people'] },
    turn: ['turn', 'rotate'], back: ['turn back', 'rotate back'],
    by: ['by', 'sort'], finer: ['finer'], coarser: ['coarser'], big: ['big', 'over all'], letter: ['letter'], all: ['all', 'reset'],
    today: ['today'], yesterday: ['yesterday'], thisWeek: ['this week'], lastWeek: ['last week'], thisMonth: ['this month'], lastMonth: ['last month'],
    months: ['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december'],
    letters: { a: 'A', bee: 'B', see: 'C', dee: 'D', e: 'E', ef: 'F', gee: 'G', aitch: 'H', i: 'I', jay: 'J', kay: 'K', el: 'L', em: 'M', en: 'N', o: 'O', pee: 'P', cue: 'Q', ar: 'R', es: 'S', tee: 'T', u: 'U', vee: 'V', w: 'W', ex: 'X', why: 'Y', zed: 'Z', zee: 'Z' },
  },
};

/** The phrase after the call word → what it asks of Similar, or null (then it is for the button). */
export function similarAct(phrase, lang = 'de') {
  const w = WORDS[lang] ?? WORDS.en, said = ` ${plain(phrase)} `, has = (list) => list.some((x) => said.includes(` ${x} `));
  const tokens = said.trim().split(' ');
  const zones = Object.keys(w.zones).filter((z) => has(w.zones[z])).sort((a, b) => said.indexOf(` ${w.zones[a].find((x) => said.includes(` ${x} `))} `) - said.indexOf(` ${w.zones[b].find((x) => said.includes(` ${x} `))} `)); // in the order said
  if (has(w.letter)) {
    const after = tokens[tokens.findIndex((t) => w.letter.includes(t)) + 1] ?? '';
    const key = after.length === 1 && /[a-z]/.test(after) ? after.toUpperCase() : w.letters[after] ?? null;
    return key ? { do: 'letter', key } : null;
  }
  if (has(w.all)) return { do: 'all' };
  if (has(w.back)) return { do: 'turn', by: -1 };
  if (has(w.turn)) return { do: 'turn', by: 1 };
  const time = timeOf(said, w);
  if (time) return { do: 'span', ...time };
  if (zones.length) {
    if (has(w.finer)) return { do: 'step', zone: zones[0], scale: 1.2 };
    if (has(w.coarser)) return { do: 'step', zone: zones[0], scale: 0.8 };
    if (has(w.by)) return { do: 'arrange', zones };
    if (has(w.closed)) return { do: 'close', zone: zones[0] };
    if (has(w.big)) return { do: 'full', zone: zones[0] };
    return zones[0] === 'who' ? { do: 'arrange', zones } : { do: 'rail', zone: zones[0] };
  }
  if (has(w.full)) return { do: 'level', level: 'full' };
  if (has(w.many)) return { do: 'level', level: 'many' };
  if (has(w.closed)) return { do: 'level', level: 'closed' };
  return null;
}

/** A time named in the phrase → { key } (a calendar key) or { range: [from, to] } (ms), or null. Months: the last one up to now. */
function timeOf(said, w) {
  const has = (list) => list.some((x) => said.includes(` ${x} `));
  const year = /\s(19|20)\d\d\s/.exec(said)?.[0].trim();
  const m = w.months.findIndex((x) => said.includes(` ${x} `));
  if (m >= 0) return { month: m, year: year ? Number(year) : null };
  if (year) return { key: year };
  for (const name of ['today', 'yesterday', 'thisWeek', 'lastWeek', 'thisMonth', 'lastMonth']) if (has(w[name])) return { named: name };
  return null;
}

/** A named time → [from, to] in ms (local time, as the calendar). */
export function rangeOf(act, now = Date.now()) {
  const d = new Date(now), y = d.getFullYear(), mo = d.getMonth(), day = d.getDate();
  if (act.key) return periodRange(act.key);
  if (act.month != null) {
    const yy = act.year ?? (act.month > mo ? y - 1 : y); // the last such month up to now
    return periodRange(`${yy}.${String(act.month + 1).padStart(2, '0')}`);
  }
  const dayStart = (k) => new Date(y, mo, day + k).getTime(), monday = (day - ((d.getDay() + 6) % 7));
  switch (act.named) {
    case 'today': return [dayStart(0), dayStart(1) - 1];
    case 'yesterday': return [dayStart(-1), dayStart(0) - 1];
    case 'thisWeek': return [new Date(y, mo, monday).getTime(), new Date(y, mo, monday + 7).getTime() - 1];
    case 'lastWeek': return [new Date(y, mo, monday - 7).getTime(), new Date(y, mo, monday).getTime() - 1];
    case 'thisMonth': return periodRange(`${y}.${String(mo + 1).padStart(2, '0')}`);
    case 'lastMonth': return periodRange(mo === 0 ? `${y - 1}.12` : `${y}.${String(mo).padStart(2, '0')}`);
    default: return null;
  }
}

/** What an act does to the screen's state (take-state.js st): { level?, filters? } – the same reducers as a finger. */
export function applyAct(st, act, { now = Date.now() } = {}) {
  const f = st.filters, open = st.similar === 'closed' ? { level: 'many' } : {}; // Similar opens for anything that is shown in it
  switch (act.do) {
    case 'level': return { level: act.level };
    case 'rail': return railsOpen(f).includes(act.zone) ? open : { ...open, filters: openRail(f, act.zone) };
    case 'close': return { filters: closeZone(f, act.zone) };
    case 'full': { if (act.zone === 'dune' && !has('map')) return open; const g = railsOpen(f).includes(act.zone) ? f : openRail(f, act.zone); return { ...open, filters: { ...g, open: act.zone, opened: [...railsOpen(g).filter((x) => x !== act.zone), act.zone], full: act.zone } }; }
    case 'arrange': return { ...open, filters: act.zones.reduce((g, z) => zoomZone(g, z, 0.8), f) }; // squeezed in its zone, as a finger arranges: bundled at its coarsest step
    case 'step': return { ...open, filters: zoomZone(f, act.zone, act.scale) };
    case 'letter': { const now2 = f.value.initial ?? [], next = now2.includes(act.key) ? now2.filter((x) => x !== act.key) : [...now2, act.key]; const g = setFilter(f, 'initial', next); return { ...open, filters: { ...g, on: { ...f.on, initial: next.length > 0 } } }; }
    case 'span': { const r = rangeOf(act, now); if (!r) return {}; return { ...open, filters: { ...setFilter(f, 'date', r), on: { ...f.on, date: true } } }; }
    case 'all': return { filters: { ...f, value: {}, on: { x: f.on?.x ?? true } } };
    case 'turn': return { ...open, filters: turned(f, act.by) }; // the lagoon turned through its senses (similar-arrange.js)
    default: return {};
  }
}
