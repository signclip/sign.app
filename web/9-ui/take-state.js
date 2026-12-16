// take-state.js — what the screen is doing, as a plain reducer: state + event → next state. No DOM, no devices.
//
// Purpose:   the one module that knows the take window, the button, the line, the context row, Similar and the
//            sharing menu at the same time, so a gesture can be checked against all of it (tests). The devices (camera,
//            wavelets) are app.js; it reads the state and does what changed. Events:
//              strand {kind}        an arc tapped: that strand on/off (visual off = the picture fades out)
//              form {round, aspect} the window's form (double tap on the picture, two fingers with one still)
//              rec {to}             'recording' | 'paused' | 'idle' (what the recorder did)
//              kept {take, step}    ← on the button (27.11.): the take onto the line at once, left of the button, marked
//                                   saving; the series moves on – step 'inner' (← a little: the innermost, prefixes stay) ·
//                                   'whole' (← far: the gesture) · unkept {id} its wavelets failed: off the line again
//              took {take, replace} its wavelets are written: the real take where the one kept lies (replace = its id);
//                                   without replace: onto the line and the series moves on, as kept
//              discard              ↓ on the button while recording: the take is dropped, the button starts fresh
//              clear-context        ↓ far while recording: the context of the take goes too
//              fresh                ↓ on the button, not recording (09.12.): context away, the live picture, nothing chosen
//              step {dir}           ← / → on the button: the next / the one before on the line · at {at} a take tapped
//              select-line {n}      tap the line or an older line's arc: chosen (outlined) / not chosen
//              lines {lines}        joined, cut, put on, taken off (line.js)
//              wide {spread, ms}    the button spread across: a window into the take, ms = the moment in its middle
//              grab {i}             a strand's arc held (15.12.): strand i of the take in the button is grabbed – what
//                                   is done on the open clip is done to it alone; held again, or the clip closed = let go
//              wide {…, line}       line true (15.12.): the clip holds the whole chosen line (line-clip.js), until it closes
//                                   or the line is chosen no longer
//              full {on, by}        the open clip spread upright (15.12.): its lines over the whole screen (lines-full.js),
//                                   by = the sense that lays them ('time' | 'context'); squeezed upright, or the clip closed = off
//              context {text}  sticky {text}  typing {on}  caret {at}  keyboard {px}
//              similar {level}  pick {key}  filters {filters}       share {open}       onboard {patch}
//              show-line {n}        an older line to the button (the fan, 22.11.)
//              choose {what}        what goes over with ↑ on Similar's side (21.11., user): 'lagoon' · 'element' · null =
//                                   the take's side (the take in the button, a chosen line, else ready). The last touched counts.
// Depends:   line.js, similar-view.js, chips.js, gesture-table.js (what a gesture on the button means)
// Test:      tests/ui.test.mjs
// Limits:    synchronous, < 1 µs per event; unknown events return the same state.

import { noLines, addTake } from './line.js';
import { noFilters } from './similar-view.js';
import { stepAfter } from './chips.js';
import { BUTTON, meaningIn, situationOf } from './gesture-table.js';

export const initial = () => Object.freeze({
  rec: 'idle', form: { round: 0, aspect: 1 }, // the window's form (form.js), standard the 1:1 rectangle (20.11., user); a take is always recorded 1:1
  strands: { v: true, a: true, x: true },
  dstrands: { v: true, x: true, a: false }, // what the single view shows and plays (20.11.): picture, context; sound only when chosen (two pictures at once)
  lines: noLines(), at: 0, chosenLine: null,
  wide: 0, wideMs: 0, grab: null, // grab: the strand of the take in the button that is held (strands.js strandsOf index)
  wideLine: false, full: false, fullBy: 'time', // the clip holds the whole chosen line · its lines fill the screen · the sense that lays them (15.12.)
  tool: null, // what a touch on a part does in the full screen (16.12.): null = it moves · 'tempo' · 'loud' · 'double' · 'turn' · 'fit' · 'both' (lines-full.js TOOLS)
  context: '', sticky: '', typing: false, caret: null, keyboard: 0,
  similar: 'closed', pick: null, filters: noFilters(), sel: null, // sel: Similar's side chosen (choose)
  share: false,
  onboard: { on: false, dropped: false, name: '', nameSign: false, gestures: 0, ownTyped: false },
});

const openLine = (s) => s.lines.at(-1);
/** The number of takes on the open line. */
export const count = (s) => openLine(s).takes.length;
/** Is the button on the live take (not looking at an earlier one)? */
export const live = (s) => s.at >= count(s);

/** Is the line at the button chosen while nothing records – what the wide button then holds whole (15.12.)? */
export const lineChosen = (s) => s.rec === 'idle' && s.chosenLine != null && s.chosenLine === s.lines.length - 1 && count(s) > 0;

/**
 * state + event → next state. What belongs to the open clip lasts only while it is open (15.12.): a grabbed strand, the
 * whole line in it (and only while that line stays chosen), its lines over the whole screen.
 */
export function next(s, e) {
  let o = step(s, e);
  if (o.wideLine && !lineChosen(o)) o = { ...o, wideLine: false, wide: 0 }; // the line is chosen no longer: its clip closes
  if (!(o.wide > 0) && (o.grab != null || o.wideLine || o.full)) o = { ...o, grab: null, wideLine: false, full: false };
  if (!o.full && o.tool) o = { ...o, tool: null }; // a tool is of the full screen: closed, a touch moves again
  return o;
}

function step(s, e) {
  switch (e.type) {
    case 'strand': return { ...s, strands: { ...s.strands, [e.kind]: !s.strands[e.kind] } };
    case 'dstrand': return { ...s, dstrands: { ...s.dstrands, [e.kind]: !s.dstrands[e.kind] } };
    case 'form': return { ...s, form: { round: e.round ?? s.form.round, aspect: e.aspect ?? s.form.aspect } };
    case 'rec': return { ...s, rec: e.to, ...(e.to === 'recording' ? { at: count(s), wide: 0, sel: null, grab: null } : {}) };
    case 'kept': { // ← on the button (27.11.): the take lies on the line at once and the series moves on; its wavelets are written behind
      const open = s.lines.at(-1), kept = { ...e.take, saving: true }; // onto (15.12.): taken out of the clip's lines – it lies on that line, however long the line lay still
      const lines = e.onto && open?.takes.length ? [...s.lines.slice(0, -1), { ...open, takes: [...open.takes, kept] }] : addTake(s.lines, kept, s.sticky);
      return { ...s, lines, at: s.rec === 'idle' ? lines.at(-1).takes.length : s.at, context: stepAfter(s.context, e.step ?? 'inner'), wide: 0, caret: null };
    }
    case 'unkept': { // its wavelets could not be written: it leaves the line again
      const lines = s.lines.map((l) => (l.takes.some((t) => t.id === e.id) ? { ...l, takes: l.takes.filter((t) => t.id !== e.id) } : l));
      return { ...s, lines, at: Math.min(s.at, lines.at(-1).takes.length) };
    }
    case 'took': {
      if (e.replace != null) { // written: the real take where the one kept lies – nothing else changes (gone meanwhile: stays gone, its wavelets are kept)
        const lines = s.lines.map((l) => (l.takes.some((t) => t.id === e.replace) ? { ...l, takes: l.takes.map((t) => (t.id === e.replace ? e.take : t)) } : l));
        return { ...s, lines };
      }
      const lines = addTake(s.lines, e.take, s.sticky);
      const n = lines.at(-1).takes.length;
      return { ...s, lines, at: s.rec === 'idle' || s.at >= n - 1 ? n : s.at, context: stepAfter(s.context, e.step ?? 'inner'), wide: 0, caret: null }; // step: ← a little = 'inner', far = 'whole' (26.11.) · rec stays: the next take may run already (17.11.)
    }
    case 'discard': return { ...s, rec: 'idle', wide: 0 };
    case 'clear-context': return { ...s, context: '', caret: null };
    case 'fresh': return { ...s, context: '', caret: null, chosenLine: null, sel: null, at: count(s), wide: 0, grab: null }; // ↓ on the button, not recording (09.12.)
    case 'step': {
      const n = count(s), at = e.to != null ? Math.max(0, Math.min(n, e.to)) : e.dir === 'left' ? Math.min(n, s.at + 1) : e.dir === 'right' ? Math.max(0, s.at - 1) : s.at; // to: a nesting's start (26.11.)
      return { ...s, at, wide: 0, sel: null, grab: null };
    }
    case 'at': return { ...s, at: Math.max(0, Math.min(count(s), e.at)), wide: 0, sel: null, grab: null };
    case 'wide-at': return { ...s, at: Math.max(0, Math.min(count(s) - 1, e.at)), wideMs: e.ms ?? 0, sel: null, grab: null }; // the open clip pulled past its end (28.11.): the neighbour, still open
    case 'select-line': return { ...s, chosenLine: s.chosenLine === e.n ? null : e.n, sel: null };
    case 'show-line': { // an older line chosen in the fan (22.11., user): it comes to the button – nothing written until it changes
      if (!(e.n >= 0 && e.n < s.lines.length - 1)) return s;
      const lines = [...s.lines], [l] = lines.splice(e.n, 1);
      lines.push(l);
      return { ...s, lines, at: l.takes.length, chosenLine: null, sel: null, wide: 0, grab: null };
    }
    case 'choose': return { ...s, sel: e.what ?? null, ...(e.what ? { chosenLine: null } : {}) }; // one thing chosen at a time: Similar's side or the take's
    case 'lines': return { ...s, lines: e.lines, at: s.wideLine ? e.lines.at(-1).takes.length : Math.min(s.at, e.lines.at(-1).takes.length) }; // the whole line in the clip (15.12.): the button stays free, also when a take of it parts
    case 'wide': return { ...s, wide: Math.max(0, e.spread), wideMs: e.ms ?? s.wideMs, wideZoom: e.spread > 0 ? e.zoom ?? s.wideZoom ?? 1 : 1, ...(e.spread > 0 ? {} : { grab: null }), ...(e.line != null ? { wideLine: Boolean(e.line) && lineChosen(s) } : {}) }; // zoom: finer in time (20.11.), back to 1 when closed; closed = the grabbed strand let go (15.12.)
    case 'grab': return { ...s, grab: e.i == null || s.grab === e.i ? null : e.i }; // a strand's arc held: grabbed; held again: let go (15.12.)
    case 'tool': return s.full ? { ...s, tool: s.tool === e.tool ? null : e.tool ?? null } : s; // tapped again: off (16.12.)
    case 'full': return s.wide > 0 ? { ...s, full: Boolean(e.on), fullBy: e.by ?? (e.on ? s.fullBy ?? 'time' : 'time') } : s; // only the open clip grows (15.12.)
    case 'context': return { ...s, context: e.text ?? '' };
    case 'sticky': return { ...s, sticky: e.text ?? '' };
    case 'typing': return { ...s, typing: Boolean(e.on), ...(e.on ? {} : { caret: null }) };
    case 'caret': return { ...s, caret: e.at ?? null };
    case 'keyboard': return { ...s, keyboard: Math.max(0, e.px | 0) };
    case 'similar': return { ...s, similar: e.level, ...(e.level !== 'single' ? { pick: e.level === 'many' ? s.pick : null } : {}), ...(e.level === 'closed' || (e.level !== 'single' && s.sel === 'element') ? { sel: null } : {}), ...(e.level === 'closed' && s.filters?.earlier ? { filters: { ...s.filters, earlier: null } } : {}) }; // closed: the earlier ones end (27.11.)
    case 'pick': return { ...s, pick: e.key, similar: e.key == null ? 'many' : 'single', ...(e.key == null ? (s.sel === 'element' ? { sel: null } : {}) : { sel: 'element', chosenLine: null }) }; // tapped big = chosen
    case 'filters': return { ...s, filters: e.filters };
    case 'share': return { ...s, share: Boolean(e.open) };
    case 'onboard': return { ...s, onboard: { ...s.onboard, ...e.patch } };
    default: return s;
  }
}

/**
 * What a gesture on the button means now (the user's table, 16.11.; directions 26.11.). g: swipe.js event on role 'button'
 * (far = beyond FAR of the way to the screen's edge). → { do, step? } with do one of: 'photo' 'photo-share' 'share-element'
 * 'share-lagoon' 'start' 'pause' 'resume' 'play' 'keep' 'keep-play' 'next' 'before' 'share' 'share-line' 'line-with'
 * 'line-without' 'with' 'without' 'clear-context' 'fresh' 'anew' 'anew-all' 'play-line' 'peel' 'next-nest' 'before-nest' or null.
 *   recording or paused: ← a little = kept, the innermost of the series goes (step 'inner') · ← far = kept, the whole
 *     gesture goes ('whole') · → = kept and played at once · ↓ a little = the video anew (context stays) · ↓ far = anew,
 *     the context goes too
 *   a line chosen, or Similar's lagoon / the element shown single chosen (sel): ↑ = share it · ← far = the words written
 *     now onto every take of it · ↓ far = out of every take that has them; a little = nothing (a shake)
 *   ready: ← a little = the innermost out, far = the whole nesting out – nothing saved; nothing written: ← = one picture ·
 *     ↑ = one picture to share · ↓ far = the context goes · → = the take before, far = the nesting before
 *   an earlier take in the button: ← / → = the next / the one before, far = the next nesting / the one before · tap = it plays · a line chosen: tap = it plays through
 * Since 28.11. the rows are data (gesture-table.js BUTTON): Beyond adds voice, a hand in the picture and glasses as
 * channels to the same rows.
 */
export const buttonMeaning = (s, g) => meaningIn(BUTTON, situationOf(s, live(s)), g);
/** The seven facts the button's meanings depend on (gesture-table.js). */
export const situation = (s) => situationOf(s, live(s));
