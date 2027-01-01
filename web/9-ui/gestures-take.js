// gestures-take.js — what a gesture means where it starts (16.11.): button, arcs, line, context row, Similar, picture,
// and in the sharing menu the engine's roles (two fingers together below 75 % = cove, 01.01.). One finger = start dune + direction; two fingers = spread or squeeze.
//
//   button   tap: start · pause · go on (on an earlier take: play / pause) · ready (nothing runs): ← = one picture, kept ·
//            ↑ = one picture, straight to sharing (21.11., instead of the photo dot) · ← keep / the next · → the one
//            before · ↑ sharing menu (a line chosen: onto that line) · ↓ a little: context away · ↓ far: take anew
//            (a line chosen: off that line; ▶ = its takes one by one through the button) · spread on a take: the button
//            across as its clip, its round ends show the takes before and after, slide = the moment, slid past a round
//            end = that take, still across (28.11.), past
//            its widest = the mark bends into two round ends, cut there · squeezed below 70 % = the bubble again (21.11.) ·
//            held = every strand that is on runs as long as the finger stays, let go = kept; paused before = paused again
//            (22.12.; the open clip held stays its own: drawn = shorter) ·
//            spread on the empty button: left = a new take by itself (a little: at once,
//            past the catch: after a countdown), right past the catch = stillness until the take ends (calm.js)
//   ground   the free surface round the take held = my colours, a tone per thing (colour-ring.js) · held on = the app
//            closes (closing.js) (22.12.); on the lagoon's own ground holding marks
//   arcs     tap = that strand on/off · the audio arc dragged onto the context arc = words from the sound (Whisper)
//            on/off, a wave across their seam shows it (26.11., heard.js); a tap on the wave = off
//   line     tap the line or an older line's small arc = chosen (outlined) · tap a take = look at it ·
//            squeeze two takes together = joined
//   row      tap = write (where: between two elements, into a bubble, at the end) · the preset "Name" pulled down = away
//   above    spread above the take, or a tap there (26.11.) = Similar comes (spread again: full), squeeze = it goes;
//            a card tapped = single view
//   Similar  the four senses in one row at the top (27.11.): tap = its rail opens at its edge, again = closed, held =
//            over everything; spread two fingers at an edge = its rail opens too (26.11.) ·
//            a value tapped = chosen (calendar: a second one = from … to) · the arrow at its head = the order turns ·
//            spread / squeeze = finer / coarser bundles · the rail pushed out over its edge = closed · spread on the rail
//            itself = it lies over everything (26.11., paint-over.js), squeeze or its sign = back
//   picture  ← / → = the other camera (at 1×) · tap = focus there · two fingers = the window's form: side by side =
//            width, one above the other = height, slanted = corners (rectangle ↔ circle); at most 1:1, snaps to the
//            picture's format
// Depends:   browser; take-state.js, line.js, similar-view.js, chips.js, 1-model/context.js, 4-save/add-line.js
// Test:      the meanings in tests/ui.test.mjs (buttonMeaning, zoomed, filters); the wiring on a phone.
//            15.12. (user: „Strands beliebig wie in Premiere Pro“; strands.js): the strands of the take in the button, each
//            on its own. what = the strand: its arc held = grabbed (green), held again = let go; or one finger holds the
//            arc while the other moves on the clip. do = what the open clip knew already, now for that strand alone:
//            a finger along the clip = it moves against the others (begun at an edge of its part: that edge) · spread
//            past the widest = it is cut at the mark · ↓ = its part at the mark goes, far = what follows moves up · tap =
//            the take plays as it is, with its sound. An arc tapped while the clip is open = that strand taken from
//            the mark on, beside what is there; an arc behind the first tapped = that picture shows from the mark on.
//            15.12. (user: „wenn ich Line markiert habe und Button breit die gesamte Line darin … und dann vertikal
//            aufziehen“): a line chosen, the button spread across = the whole line as one clip (line-clip.js) – what the
//            clip does to a take it then does across the line, written back into its takes. The open clip spread upright
//            = its lines over the whole screen (lines-full.js, lines() below): a finger on a row moves what lies under it,
//            held = grabbed, pushed down = out, spread over the mark = parted; the ruler and the ground move the moment.
// Limits:    the moment slides ± 3 s across the spread button; a cut needs ≥ 200 ms on both sides (line.js).

import { buttonMeaning, situation, live, count, lineChosen } from './take-state.js';
import { GROUND, meaningIn } from './gesture-table.js';
import { withContext, nestStep, MIN_PART_MS } from './line.js';
import { strandsOf, lengthOf, partAt, partUnder, endOf as partEnd, laterBy, cutStrand, moveStrand, edgeTo, dropPart, frontFrom, cutTakeAt, joinTakesAt, withTake, marksOf, snapTo, catchMove, restsOfSound, restsIn, softEdge, turnPart, doublePart, stretchPart, loudPart, fitPart, nowOf, trimTake } from './strands.js';
import { lineTake, takesBack, takeAt } from './line-clip.js';
import { measure, senseOf, stepsOf, atEnd, spanBox } from './lines-full.js';
import { addX, spanAdd, spanText, spanDrop, spanEdge } from './x-strands.js';
import { readWav } from '../1-model/wav.js';
import { nowWords, stepAfter, nowAt } from './chips.js';
import { flyPlan, flyWords } from './fly.js';
import { peek, peekEnd, openFrom, OPEN_AT } from './who-peek.js';
import { lineSlots, slotPx, onTake, similarSide, onArc, timeline, wideButton, STACK, stackReach } from './layout.js';
import { zoomed, tapFilter, turnOrder, setFilter, panWithin } from './similar-view.js';
import { underStroke, twisted, ZOOM_MAX, TWIST, BRUSH } from './similar-lagoon.js';
import { towards } from './connections.js';
import { SPACE, shownView, mapHexes, mapGlobe } from './paint-over.js';
import { globeTurn } from './dune-map.js';
import { showWave, stopWave } from './map-wave.js';
import { MAP_RES, resSeen } from './dune-map.js';
import { has } from '../1-model/has.js';
import { RAILED, zoneOf, zoomZone, openBundle, passSingle, bundlesOf, periodRange, spanBetween, movedSpan, spreadAcross, edgeOf, railsOpen, openRail, closeZone, openCell, LADDERS, LIGHT, STRONG, CLOSE, zoomFar, movedLetters } from './similar-zoom.js';
import { arrange, layoutOf, arrangementOf, TURN, strandLines, withLantern } from './similar-arrange.js';
import { dragTurn, snap as snapFace, twistOf } from './graph-space.js';
import { watchHand, commandOf } from './graph-hand.js';
import { loadHolistic } from '../6-compute/holistic.js';
import { roleAt } from './touch.js';
import { shiftedNow } from '../5-take/where.js';
import { SECTORS, READY, wideOpen, stepRange } from './similar-range.js';
import { insertGesture, fromField, contextTree, leadOf } from '../1-model/context.js';
import { removeBefore, nestBetween, closeAt, unwrapAt, appendWord, toFront, takeOut, openAt, pickUp } from '../1-model/context-edit.js';
import { typingSlot } from './onboarding-steps.js';
import { clipboard } from './share-add.js';
import { flipPicture, focusAt, mainLens } from './camera.js';
import { BOW } from './paint.js';
import { inside, formBy, snap } from './form.js';
import { pocket } from '../2-storage/pocket.js';

const CUT = 1.15, RUN_RATE = 0.5; // past the widest by 15 % = cut · the timeline runs through at half speed
const CATCH_PX = 7; // how near the mark, or a moved part, catches at an edge, a word or a rest (15.12.; at the clip's own scale 7 px ≈ 100 ms of a 3 s take, finer when zoomed)
const REST_MOST = 24 * 2 ** 20; // a sound wavelet read for its rests: up to 24 MiB ≈ 2 min of one channel at 48,000 samples a second
const onLine = (r) => r === 'line' || r.startsWith('take:') || r.startsWith('old:');
const fake = (role) => ({ target: { closest: () => ({ dataset: { role } }) } });

export const ZW = '\u200b'; // a mark at the start of the typing field: deleting it = Backspace with nothing typed (21.11.)
const inRow = (r) => r === 'context' || r === 'under' || r.startsWith('gap:') || r.startsWith('chip:') || r.startsWith('bubble:') || r.startsWith('xt:');
const pathOf = (r) => r.slice(r.indexOf(':') + 1).split('.').filter(Boolean).map(Number); // xt:0.1 → [0, 1]


/** The plane gliding on after a move (29.11.): speed from the last `window` ms, `keep` per ms, ends below `stop`, starts above `least` (px/ms). */
export const GLIDE = Object.freeze({ window: 100, keep: 0.996, stop: 0.02, least: 0.15 });
export function gesturesOf(A) {
  const say = document.querySelector('#say');
  let wide = null, facing = A.settings.facing, shaping = null; // shaping: two fingers on the picture, the form at their start (20.11.)
  let zooming = null; // the zoom in time at the start of a pinch on one side of the mark (20.11.)

  let rowAt = null; // where the finger is that came from the context row
  // a dune written under the map (30.11., user: „Möglichkeit zu schreiben unten: Städte oder ///“): Enter = chosen
  document.addEventListener?.('keydown', (e) => {
    const el = e.target;
    if (e.key !== 'Enter' || !el?.classList?.contains('map-write')) return;
    e.preventDefault();
    const text = el.value.trim();
    if (!text) return el.blur();
    Promise.resolve(A.similar.chooseWritten?.(text)).then((ok) => { if (ok) { el.value = ''; el.blur(); navigator.vibrate?.(8); } else A.shake?.('context'); });
  });
  // the capsule of the button spread upright (who-peek.js) while it grows; any other touch, or the pinch going elsewhere,
  // takes it away – before 13.12. it stayed, dashed, when its end came to another branch or the touch was cancelled
  let peeking = false;
  const unpeek = () => { peeking = false; peekEnd(document.querySelector('#fly'), false); };
  let shutByPinch = false;
  const SHUT = 0.75; // a squeeze below this in one go: the sharing points give way to cove (sharing below) · a list of choices closes
  const MAP_SHUT = 0.4; // the map: only a squeeze this far in one go closes it, less zooms (02.12., user: „die Spanne größer … erst wenn ich ganz weit zusammenzoome“)
  function onEvent(ev, e) {
    if (holding) return heldOn(ev); // the button is held, its strands run (22.12.)
    if (ev.type !== 'hold') A.closing?.stop(); // the ground is held no longer: the circle runs back out (22.12.)
    if (A.colours?.open) return A.colours.gesture(ev); // my colours are open: every touch is theirs
    if (ev.type === 'cancel') return letGo(); // the touch was lost (touch.js): nothing that began goes on with the next one
    if (peeking && ev.type !== 'pinch') unpeek();
    const r = route(ev, e);
    if (peeking && ev.type === 'pinch' && ev.phase === 'end') unpeek(); // its end went to another branch
    return r;
  }
  function route(ev, e) {
    if (A.data.landsHeld && ev.type !== 'hold') { A.data.landsHeld = null; A.paint(); if (ev.type === 'release') return null; } // a piece's name goes with the finger (18.12.)
    if (ev.type === 'hold' && (ev.role ?? '').startsWith('lands:')) { const x = ev.role.slice(6); A.data.landsHeld = x.slice(x.indexOf(':') + 1); navigator.vibrate?.(6); return A.paint(); } // held: its name over it, outside the window
    if (/^(direct|dword|dsign):/.test(ev.role ?? '')) return A.direct?.gesture(ev) ?? null; // a bubble of a direct connection at the top, or one of her words (30.11.)
    if (shutByPinch) { if (ev.type === 'pinch') { if (ev.phase === 'end') shutByPinch = false; return null; } shutByPinch = false; } // the rest of the squeeze that closed the menu zooms nothing behind it
    if (A.st.full && A.L?.lines && !A.st.share) return lines(ev); // the clip's lines over the whole screen (15.12.): every touch is theirs – until who opens out of their button, then the menu's
    if (A.st.share && !(A.data.overShare && A.st.filters.full) && !onShareRail(ev)) return sharing(ev, e); // the map opened from the row in the menu (08.12.): its own gestures · the letters' and the date's rail beside the menu (13.12.): theirs, as in Similar
    if (A.cove?.owns(ev) && !(ev.type === 'pinch' && edgeOf(ev.at, innerWidth, A.L?.k ?? 1))) return A.cove.gesture(ev); // cove (05.12.): scroll, zoom across, the overview, a card = its takes; two fingers upright at the screen's edge = the letters' or the date's rail (06.12.)
    if (ev.type === 'drag' && inRow(ev.role ?? '')) rowAt = { x: ev.x, y: ev.y }; else if (ev.type === 'tap' || ev.type === 'drag-end') rowAt = null;
    if (inGraph(ev)) { const done = graphTurn(ev); if (done !== undefined) return done; } // the graph in space turned (28.11.)
    if (/^(swarm|someone|way):/.test(ev.role ?? '')) return onMapWho(ev); // a group's bubble on the map, its someones, the ring of a someone's connections (29.11.)
    if (ev.type === 'pinch') { const side = fullEdge(ev); if (side !== undefined) return side; } // the large map: spread at its left or right edge = the letters' or the date's rail (06.12.)
    if (ev.type === 'pinch') { const done = mapPinch(ev); if (done !== undefined) return done; } // two fingers on a map: it moves and grows (30.11.)
    // held on ◎ = the map large, as on A and ◷ (01.12., user: „konsistente UI“); the own position shows by itself, no switch on the map (02.12.)
    if (ev.role === 'map:write') { // the line under the map: the phone's keyboard (30.11.) – it lies right above it while written (app.js liftField, 18.12.)
      const el = document.elementFromPoint(ev.x, ev.y)?.closest?.('.map-write');
      if (ev.type === 'tap') el?.focus({ preventScroll: true });
      if (ev.type === 'hold' && el) { // held (18.12., user: „Geste lange halten fügt aus Zwischenablage ein“ – as + held in the sharing menu): what is on the clipboard goes into it, the keyboard comes to finish it
        navigator.vibrate?.(8);
        clipboard().then((text) => { const v = String(text ?? '').trim(); if (v) { el.value = v; el.setSelectionRange?.(v.length, v.length); } el.focus({ preventScroll: true }); }, () => el.focus({ preventScroll: true }));
      }
      return null;
    }
    if (ev.type === 'hold' && onMapRole(ev.role) && (A.st.filters.full === 'dune' || ev.role !== 'over')) { areaStroke = strokeOn(ev); if (areaStroke) { navigator.vibrate?.(8); areaStroke.wave = waveHere(ev, areaStroke.el, 'out'); return null; } } // held on the map: a finger drawn from here marks areas (02.12.); held on a chosen area: the rings of nearness run out (06.12.)
    if (areaStroke && ev.type === 'drag') { if (!areaStroke.moved) { areaStroke.moved = true; if (areaStroke.wave) stopWave(); markArea(areaStroke.at); } return markArea(ev); }
    if (areaStroke && (ev.type === 'release' || ev.type === 'drag-end' || ev.type === 'swipe')) { // let go: held still = the map fitted again (30.11.), after the rings: they run back in (06.12.) · held and drawn = what was marked counts (it ends as a move since 17.12., swipe.js)
      const s = areaStroke, id = s.el.dataset.map, was = A.data.looks?.[id];
      strokeOff();
      if (s.wave && !s.moved) { waveHere(s.at, s.el, 'in'); return null; }
      if (s.moved || !was || (was.zoom === 1 && !was.dx && !was.dy)) return null;
      A.data.looks = { ...A.data.looks, [id]: { zoom: 1, dx: 0, dy: 0 } }; navigator.vibrate?.(8); return A.paint();
    }
    if (/^(over$|rail:dune$)/.test(ev.role ?? '') && ['drag', 'drag-end', 'swipe'].includes(ev.type)) { const turned = turnGlobe(ev); if (turned !== undefined) return turned; } // one finger on the empty globe turns it (06.12.)
    if (A.st.space?.on && A.st.filters.full === 'dune' && /^(over$|rail:dune$)/.test(ev.role ?? '') && ['drag', 'drag-end', 'swipe'].includes(ev.type)) return spaceTurn(ev); // in space: one finger on the empty map turns and tilts it
    if (A.st.filters.full && railsOpen(A.st.filters).includes(A.st.filters.full) && (A.st.similar === 'many' || A.st.similar === 'full')) return over(ev); // a sense over everything (26.11.)
    if (A.data.ranging) return ranging(ev);
    if (/^(value:dune:|rail:dune$|over$)/.test(ev.role ?? '') && (ev.type === 'drag' || ev.type === 'drag-end' || ev.type === 'swipe')) { const drawn = drawDunes(ev); if (drawn !== undefined) return drawn; } // a finger drawn over the map's hexagons marks them (29.11.); none met = the swipe means what it meant
    if ((ev.role ?? '').startsWith('initial:') && railsOpen(A.st.filters).includes('initial') && (ev.type === 'drag' || ev.type === 'drag-end' || (ev.type === 'swipe' && ev.dir !== 'left'))) return drawLetters(ev); // drawn along the letters' rail (28.11.); to the left = pushed out
    if ((ev.role ?? '').startsWith('period:') && railsOpen(A.st.filters).includes('date') && (ev.type === 'drag' || ev.type === 'drag-end' || (ev.type === 'swipe' && ev.dir !== 'right'))) return drawSpan(ev); // a finger drawn along the date's rail (27.11.); to the right = pushed out, closed as before
    if (ev.type === 'hold' && ev.role === 'window' && (A.st.similar === 'many' || A.st.similar === 'single')) { A.data.ranging = true; navigator.vibrate?.(10); return A.paint(); } // how far Similar looks: the rings with sectors (21.11.)
    const inStack = (e) => A.L.stackRows > 0 && e.y > A.L.button.y && e.y < A.L.cy - A.L.ry; // the band between the button and the window
    if (A.data.fan && ev.type !== 'pinch' && (A.st.similar === 'closed' || (ev.role ?? '').startsWith('fan:') || inStack(ev))) return fan(ev); // the stacked lines: a take = that line, elsewhere = closed; with the lagoon open its rails and cards stay its own (27.11.)
    if (lasso && ['drag', 'drag-end', 'swipe', 'tap'].includes(ev.type)) return drawLasso(ev); // drawn round in the lagoon (04.12.)
    if (ev.type === 'hold' && lagoonHere(ev) && ['screen', 'plane', ''].includes(ev.role ?? '')) { stopGlide(); lasso = [{ x: ev.x, y: ev.y }]; lassoTo = null; A.data.lasso = lasso; brushOver(lasso[0], lasso[0]); navigator.vibrate?.(8); return A.paint(); } // held on the lagoon's ground: what the finger then swipes over is marked (04.12., user: „Bei Lasso halten und drüber wischen ist markieren“ – as on the map)
    if (planeGlide && ['tap', 'hold', 'drag', 'pinch'].includes(ev.type)) { const wasTap = ev.type === 'tap'; stopGlide(); if (wasTap) return null; } // a touch stops the gliding plane; a tap only stops it
    if (ev.type === 'hold' && ['screen', ''].includes(ev.role ?? '')) return groundHeld(ev); // my colours · held on: the app closes (22.12.)
    if (ev.type === 'pinch' && panning(ev)) return panBy(ev, 'pinch');
    if (ev.type === 'pinch') return pinch(ev);
    const r = /^(n(link|embed):|person-chip$)/.test(ev.role ?? '') && ev.type !== 'tap' && ev.type !== 'double' ? 'single' : ev.role ?? ''; // inside a note (05.12.): only a tap means the link or the embedded take – a swipe begun on it means the note, as anywhere on it
    if (panning(ev)) return panBy(ev, 'drag');
    if (onLine(r) && (ev.type === 'drag' || ev.type === 'swipe' || ev.type === 'drag-end')) return pull(ev); // the line follows the finger (17.11.)
    const endsTyping = A.st.typing && ev.type === 'tap' && !inRow(r);
    if (endsTyping) A.endTyping(); // a tap anywhere else takes over what is written (blur commits), then does what it does
    if (r === 'strand:a' && (ev.type === 'drag' || ev.type === 'swipe' || ev.type === 'drag-end')) return flowDrag(ev); // the audio arc dragged onto the context arc = Whisper on/off (26.11.)
    if (r === 'button') return button(ev);
    if (ev.type === 'hold' && (r === 'strand:v' || r === 'strand:a' || r.startsWith('behind:')) && takeIn()) return grab(r); // a strand's arc held: grabbed (15.12.)
    if (ev.type === 'double' && r === 'single' && A.notePage?.shown()) return A.notePage.turn(); // a note shown single, tapped twice: its outline ↔ as written (05.12.)
    if (ev.type === 'tap') {
      if (r === 'person-chip') return A.similar.openChip(); // the moon at someone: within = her login, hello = whose device it is (01.01.)
      if (r.startsWith('nlink:') || r.startsWith('nembed:')) return A.notePage?.tap(r); // inside a note (note-view.js, 05.12.): a page or tag = its words into the take · a link opens · an embedded take plays
      if (r === 'flow:a>x') return A.heard?.toggle(); // its wave tapped: off (26.11.)
      if (r.startsWith('from:')) return fromRail(r.slice(5)); // a name on who's rail over the button (18.12.)
      if (r.startsWith('lands:')) return landsTap(r.slice(5)); // where a take lands, at the take (18.12.): that sharing point, swarm, someone or device into the choice for similar
      // a take in the button (10.12., user: „renew Kontext der Takes und renew visuell“ · „simpel, eindeutig“): its arcs act on
      // that take – the picture's or the sound's arc = that strand taken, anew if it has one; the context's arc = its context
      // written. With the button free, an arc switches its strand for the takes to come, as before.
      if (r === 'strand:x' && !live(A.st) && A.st.rec === 'idle' && A.st.at < (A.st.lines.at(-1)?.takes.length ?? 0)) return openTyping('context');
      if (r.startsWith('behind:') && takeIn()) return frontStrand(Number(r.slice(7))); // a second picture behind the first: it shows from the mark on (15.12.)
      if (r.startsWith('strand:') && (!live(A.st) || A.st.wideLine) && A.st.rec === 'idle' && A.take.addStrand(r.slice(7), A.st.wide > 0.5 || takeNow()?.strands ? { at: A.st.wide > 0.5 ? A.st.wideMs : 0 } : null)) return null; // only this strand is taken, onto it (21.11.), or taken anew (10.12.); the clip open: from the mark on, beside what is there (15.12.)
      if (r.startsWith('strand:')) return A.dispatch({ type: 'strand', kind: r.slice(7) });
      if (r.startsWith('dstrand:') && isOwn(picked()) && !hasStrand(picked(), r.slice(8))) return changeOwn(picked(), r.slice(8)); // one's own result without that strand: only it is taken, onto it (27.11.)
      if (r.startsWith('dstrand:')) { navigator.vibrate?.(8); return A.dispatch({ type: 'dstrand', kind: r.slice(8) }); } // the single view: what one sees and hears (20.11.)
      if (r === 'line') return A.dispatch({ type: 'select-line', n: A.st.lines.length - 1 });
      if (r.startsWith('old:')) return chooseLine(Number(r.slice(4))); // an older line: it comes to the button, then it is chosen (28.11.)
      if (r.startsWith('take:')) return A.dispatch({ type: 'at', at: Number(r.slice(5)) });
      if (r.startsWith('card:')) { // what lies on top of a chain decides where it opens (21.11., user): ?( ) Similar · a line or _() the take window
        const e = A.data.entries[Number(r.slice(5))];
        if (e?.kind === 'search') return A.similar.openSearch(e); // a similar is a view: it opens
        if (e?.kind === 'line') { navigator.vibrate?.(8); A.similar.closeKind(); A.dispatch({ type: 'similar', level: 'closed' }); A.take.showLine(e.n); return A.paint(); } // one of my lines (10.12.): it comes to the button
        return A.similar.pick(e?.key); // a take, a series, a template: seen in the single view first; dragged into the take = taken over (similar-flow toLine)
      }
      if (r === 'single' && A.st.similar === 'single') return A.dispatch({ type: 'choose', what: 'element' }); // the element tapped again: it is what goes over (21.11.)
      if (r === 'screen' && (A.st.similar === 'many' || A.st.similar === 'full') && A.L?.similarBox) { // the lagoon tapped where it is empty = chosen (21.11.): ↑ shares its question
        const b = A.L.similarBox;
        if (ev.x > b.x && ev.x < b.x + b.w && ev.y > b.y && ev.y < b.y + b.h) { navigator.vibrate?.(8); return A.dispatch({ type: 'choose', what: A.st.sel === 'lagoon' ? null : 'lagoon' }); }
      }
      if (r === 'kinds:context') return earlierOf('x'); // the context's bubble (10.12.): my earlier contexts, by date or letters, narrowed by what I write
      if (r.startsWith('kinds:')) return A.similar.openKind(r.slice(6)); // the bubble of templates, series, lines or saved similar: their own lagoon (21.11.)
      if (r.startsWith('kind:')) { const k = r.slice(5), f = A.st.filters; return A.dispatch({ type: 'filters', filters: { ...f, on: { ...f.on, [k]: f.on[k] === false } } }); } // which chains the lagoon shows
      if (r.startsWith('filter:')) return A.dispatch({ type: 'filters', filters: tapFilter(A.st.filters, r.slice(7)) });
      if (r.startsWith('bundle:')) return openBundleAt(Number(r.slice(7))); // a bundle: only it, one step finer (21.11.)
      if (/^(cell|axis|area|part|node):/.test(r)) return openPart(r); // a cell, a row, a column, an area of the arranged lagoon: only what is in it, one by one (28.11.)
      if (r.startsWith('grip:')) return grip(r.slice(5));
      if (r.startsWith('period:')) return period(r.slice(7)); // a year, month or day on the calendar's rail = only that; again = all (26.11.)
      if (r.startsWith('order:')) { navigator.vibrate?.(6); return A.dispatch({ type: 'filters', filters: turnOrder(A.st.filters, r.slice(6)) }); } // the arrow: the other way round, the lagoon sorts so
      if (r.startsWith('initial:')) return toggleValue('initial', r.slice(8));
      if (r.startsWith('value:')) { const [, name, id] = r.split(':'); return toggleValue(name, id); }
      if (r === 'screen' && A.st.similar === 'closed' && !endsTyping && !A.st.onboard.on && similarSide(A.L, ev)) { // a tap where Similar opens = it comes (26.11., user), as two fingers spread there
        navigator.vibrate?.(8); location.hash = 'many'; // Android back = closes (hashchange in app.js)
        return A.dispatch({ type: 'similar', level: 'many' });
      }
      if (r === 'window') return focusHere(ev);
      if (r === 'screen' && A.L && A.st.strands.x && ev.y > A.L.cy + A.L.R + 10 * A.L.k && Math.abs(ev.x - A.L.cx) < A.L.rx + 60 * A.L.k) return openTyping('context', ev); // anywhere under the bottom arc = write (17.11.)
      if (r.startsWith('xt:') && !A.st.typing && live(A.st) && !A.st.onboard.on && pathOf(r).some((x) => x > 0)) return frontTake(pathOf(r)); // a take further on: it comes first (26.11.)
      if (r.startsWith('sword:') && A.st.similar === 'single') return isOwn(picked()) ? changeOwn(picked()) : wordsOver(); // the words shown single: one's own = written straight (27.11.), someone else's = into the take window (26.11.)
      if (r.startsWith('tword:')) return wordsOver(A.data.entries?.[Number(r.slice(6))]); // a card's words in the lagoon: the same (26.11.)
      if (inRow(r)) return openTyping(r, ev);
    }
    if (r.startsWith('card:') || r === 'single' || (r.startsWith('tword:') && ev.type !== 'tap')) { // a result carried into the take window = it lies there as a line (17.11.; also by its words, 26.11.)
      const key = r === 'single' ? A.st.pick : A.data.entries[Number(r.slice(r.indexOf(':') + 1))]?.key;
      const someone = Boolean((A.data.entries ?? []).find((x) => x.key === key)?.pieces?.[0]?.pile); // out of the moon's tide: a person, to be decided – carried aslant onto the line too, and across where Similar stands beside the take (22.12.)
      // 30.11. (user: „wenn in double view ich wische um nächsten oder vorderen Take, erscheint manchmal das als ausgewählt,
      // als wollte ich auf line ziehen“): what the finger means is decided once, at 14 px – mostly down = carried towards
      // the take window, mostly across = in the single view the next or the one before, in the lagoon a finger drawn over
      // the results marks them (grey; „mehrere in Similar durch drüber wischen auswählen … und dann in line ziehen“)
      if (ev.type === 'drag' && !A.data.carry && !cardStroke && Math.hypot(ev.dx, ev.dy) > 14) cardStroke = (ev.dy > 0 && ev.dy > 1.4 * Math.abs(ev.dx)) || (someone && (ev.dy > 0.6 * Math.abs(ev.dx) || (A.L.wide && ev.dx > Math.abs(ev.dy)))) ? 'carry' : Math.abs(ev.dx) > Math.abs(ev.dy) && r.startsWith('card:') ? 'mark' : 'none';
      if (cardStroke === 'mark' && (ev.type === 'drag' || ev.type === 'drag-end' || ev.type === 'swipe')) { markCards(ev); if (ev.type !== 'drag') cardStroke = null; return null; }
      if (ev.type === 'drag' && cardStroke === 'carry') { const many = A.data.marked?.has(key) && A.data.marked.size > 1; A.data.carry = { x: ev.x, y: ev.y, n: many ? A.data.marked.size : 1, pic: (A.data.entries ?? []).find((x) => x.key === key)?.thumb ?? null }; return A.paint(); }
      if (ev.type !== 'drag') cardStroke = null;
      if ((ev.type === 'swipe' || ev.type === 'drag-end') && A.data.carry) {
        const c = A.data.carry, L = A.L; A.data.carry = null; A.paint();
        // dropped on my line (16.12., „aus similar einbinden“): laid into it, each a take of mine by reference – into the window it is only looked at
        const onLine = !inside(L, c.x, c.y) && document.elementsFromPoint(c.x, c.y).some((el) => el.closest?.('[data-role="line"], [data-role^="take:"]'));
        // 22.12. (user: „kann dann einen auf Line ziehen … jetzt die Join vorausgewählt“): someone out of the tide is carried in as the one
        // decided about, on the line as in the window – before, on the line she became a take of mine and ↑ no longer knew join
        const inWindow = (!onLine || someone) && (onLine || inside(L, c.x, c.y, L.ring * 2) || Math.hypot(c.x - L.button.x, c.y - L.button.y) < L.ring * 2);
        if (onLine && key && !someone) { const keys = c.n > 1 ? (A.data.entries ?? []).map((x) => x.key).filter((k) => A.data.marked.has(k)) : [key]; A.data.marked = new Set(); return A.take.intoLine((A.data.entries ?? []).filter((x) => keys.includes(x.key))); }
        if (inWindow && key && c.n > 1) { const keys = (A.data.entries ?? []).map((x) => x.key).filter((k) => A.data.marked.has(k)); A.data.marked = new Set(); return A.similar.toLineMany(keys); }
        if (inWindow && key) return A.similar.toLine(key);
        if (r === 'single' && (ev.dir === 'left' || ev.dir === 'right')) return A.similar.step(ev.dir) || nextResult(ev.dir);
        return null;
      }
      if (r === 'single' && ev.type === 'swipe' && (ev.dir === 'left' || ev.dir === 'right')) return A.similar.step(ev.dir) || nextResult(ev.dir); // across in the single view: the next or the one before, nothing carried (30.11.)
    }
    if (r.startsWith('dstrand:') && A.st.similar === 'single') { // an arc of the result shown single dragged into the take window = that strand taken over (21.11.)
      if (ev.type === 'drag') { A.data.strandCarry = { kind: r.slice(8), x: ev.x, y: ev.y }; return null; }
      if ((ev.type === 'swipe' || ev.type === 'drag-end') && A.data.strandCarry) {
        const c = A.data.strandCarry; A.data.strandCarry = null;
        if (A.L && inside(A.L, c.x, c.y)) return A.take.takeStrand(A.data.picked ?? (A.data.entries ?? []).find((x) => x.key === A.st.pick), c.kind);
        return null;
      }
    }
    if (ev.type === 'hold' && r.startsWith('filter:')) return A.dispatch({ type: 'filters', filters: turnOrder(A.st.filters, r.slice(7)) });
    if (ev.type === 'hold' && r.startsWith('grip:')) return null; // A, ◎, ▮ open only by zooming (02.12., user: „die Symbole sollen sich nur durch Zoomen öffnen lassen … kein Antippen“): spread at their edge = the rail, again = large; squeezed = back
    const mine = railOf(r); // a rail pushed out over its own edge = closed (26.11.), as everything goes that is pushed over an edge
    if (ev.type === 'swipe' && mine && railsOpen(A.st.filters).includes(mine) && ev.dir === OUT[mine]) return closeRail(mine);
    if (ev.type === 'swipe') {
      if (r === 'single' && (ev.dir === 'left' || ev.dir === 'right')) return A.similar.step(ev.dir) || nextResult(ev.dir); // ← → above: the next account that may be hers, else the next result
      if (r.startsWith('chip:') && ev.dir === 'down' && r.slice(5) === 'Name' && A.st.onboard.on) { A.dispatch({ type: 'onboard', patch: { dropped: true } }); return A.syncOnboard(); }
      if (ev.dir === 'down' && r === 'search-off') return A.similar.closeSearch(); // pulled down = away (21.11., user: no ✕)
      if (ev.dir === 'down' && r === 'kinds-off') return A.similar.closeKind();
      if (r.startsWith('xt:') && ev.dir === 'down' && !A.st.onboard.on) return dropTake(pathOf(r)); // a take pushed down: it goes (26.11.)
      if (inRow(r) && ev.dir === 'up' && !A.st.onboard.on && rowAt) { const onto = takeUnder(rowAt); rowAt = null; if (onto) return wordsOnto(onto); } // let go on a card of the lagoon or on the element shown single: the written words onto that take (29.11., user)
      if (inRow(r) && ev.dir === 'up' && !ev.far && !A.st.onboard.on) return similarByDate(); // ↑ a little: Similar, the chains with these words by date (26.11.)
      if (inRow(r) && ev.dir === 'up' && live(A.st) && !A.st.onboard.on && A.st.context) { // the written series pushed up over the edge (far) = shared as a template (21.11.)
        navigator.vibrate?.(12);
        return A.take.saveTemplate(A.st.context).then((p) => { if (!p) return A.shake('context'); A.engine?.show(true); return A.dispatch({ type: 'share', open: true }); });
      }
      if (r === 'window' && (ev.dir === 'left' || ev.dir === 'right') && A.st.rec === 'idle' && A.take.camera) return flip();
    }
    return null;
  }

  /**
   * A touch lost (17.12., review; touch.js 'cancel': the system took it, the page went away, an up never came): every
   * gesture in flight lets go as if it never began. A take changed under the finger goes back to how it was (nothing
   * written); what was carried or drawn goes; the window's form, the clip and a map stand where they stood before the
   * fingers came. What a stroke marked stays marked, as when a finger lifts. Before 17.12. none of this happened: the
   * next touch went on from what the lost one left (a map half pinched, a line pulled aside, a part half moved).
   * One list of every state below that lives only while fingers are down.
   */
  function letGo() {
    const back = [trimming?.base, moving?.take, heldMove?.take, two?.base, lineDrag?.base, xDrag?.base].find(Boolean); // the take before the finger changed it
    if (back && takeNow() !== back) setTake(back, { ms: A.st.wideMs });
    trimming = null; moving = null; moveWay = null; heldMove = null; two = null; lineDrag = null; lineScrub = null; xDrag = null; scrubFrom = null; caught = null;
    if (shaping) { A.dispatch({ type: 'form', round: shaping.round, aspect: shaping.aspect }); shaping = null; document.body.classList.remove('shaping'); }
    if (wide) { A.dispatch({ type: 'wide', spread: wide.fresh ? 0 : 1 }); wide = null; } // opening: shut again · squeezed or parted: open as it was
    if (zooming != null) { A.dispatch({ type: 'wide', spread: A.st.wide, zoom: zooming }); zooming = null; }
    growing = null;
    if (turning?.base) A.st.turn3 = turning.base;
    turning = null;
    if (mapGrab) { mapGrab.el.style.transform = ''; mapGrab = null; }
    if (globeGrab?.frame) cancelAnimationFrame(globeGrab.frame);
    globeGrab = null;
    if (lagoonFrom) { A.data.lagoonView = { ...(A.data.lagoonView ?? {}), zoom: lagoonFrom.zoom }; A.data.pan = lagoonFrom.pan; lagoonFrom = null; }
    if (areaStroke) { if (areaStroke.wave) stopWave(); areaStroke.trail.remove(); areaStroke = null; }
    if (peeking) unpeek();
    pulled = null; lifting = false; A.data.lineShift = 0;
    fanFrom = null; fanUp = false;
    if (A.data.stackDrag) glide(); // the stacked lines glide back onto their row
    panFrom = null; panTrack = []; spaceFrom = null; edgePinch = null; shutByPinch = false;
    lasso = null; lassoTo = null; cardStroke = null; markTo = null; duneStroke = null; lettersGrab = null; pushed = null; spanMoved = false;
    rowAt = null; flowAt = null; heldSelf = false; gather();
    Object.assign(A.data, { carry: null, strandCarry: null, drag: null, lasso: null, growing: 0, cut: 0, cutRow: 0, trimSide: null, spanDraft: null, goneRow: null });
    A.cove?.cancel?.();
    A.engine?.handlers?.cancel?.();
    if (A.st.share) A.paintSharing?.();
    return A.paint();
  }

  /** The audio arc pulled by a finger: let go on the context arc = the flow sound → context switches (heard.js). */
  let flowAt = null;
  function flowDrag(ev) {
    if (ev.type === 'drag') { flowAt = { x: ev.x, y: ev.y }; return null; }
    const at = flowAt; flowAt = null;
    if (at && onArc(A.L, at, 'x')) return A.heard?.toggle();
    return null;
  }

  /** ← → on a result in the single view: the next / the one before (done [............]/flows-until-2026-12-04.md „Similar“). */
  function nextResult(dir) {
    const list = A.data.entries ?? [], i = list.findIndex((e) => e.key === A.st.pick);
    if (i < 0 || list.length < 2) return null;
    return A.similar.pick(list[(i + (dir === 'left' ? 1 : -1) + list.length) % list.length].key);
  }

  // ---------- the button ----------
  /** The words of the take (#now) and the row move a step the finger's way, ≈ 0.26 s (look.css .flick-*). dir 'left' | 'down' · far: further */
  function flick(dir, far = false) {
    for (const id of ['now', 'row']) {
      const el = document.getElementById(id);
      if (!el) continue;
      el.classList.remove('flick-left', 'flick-down', 'far'); void el.offsetWidth;
      el.classList.add(`flick-${dir}`); if (far) el.classList.add('far');
      setTimeout(() => el.classList.remove('flick-left', 'flick-down', 'far'), 300);
    }
  }
  /**
   * The button held (22.12., user: „halten ist doch solange aufnehmen die Strands wie gehalten“, as on 08.11.): every strand that
   * is on, for as long as the finger stays. Let go = as before it: the take kept (as ← a little), the button ready for the
   * next; a paused take paused again. Moved before it lifts = what that way means while a take runs (← → ↑ ↓). A second
   * finger that comes and lifts ends it too; a touch that is lost pauses it, so nothing is gone. Let go within SHORT of being
   * held it was a tap that took its time: the take runs on; a way begun as soon is the way alone, the take dropped. Let go
   * while the camera still opens, nothing ran under the finger: nothing is kept.
   */
  const SHORT = 400; // ms after it counts as held (swipe.js HOLD_MS): 0.85 s since the finger came down
  let holding = null; // while a finger holds it: { paused: what the button was before, t0: since when it counts as held, way: when the finger set out }
  function heldButton(ev, begin = () => { A.similar.dropGuest(); return A.take.start(); }) {
    const m = buttonMeaning(A.st, ev);
    if (!m || ev.via) return null; // a voice holds nothing · a hand in the air rests while a take runs
    if (A.st.typing) A.endTyping(); // what is written is taken over first, as a tap does it
    const o = A.st.onboard;
    if (o.on && !o.name && !o.nameSign) { A.shake('context'); return openTyping('context'); } // first the name, then its sign
    holding = { paused: m.do === 'resume-held', t0: performance.now(), way: null };
    A.data.holding = true;
    if (holding.paused) A.take.resume(); else begin();
    return A.paint();
  }
  /** What comes while it is held: on its way the finger only shows what it would mean (bloom.js), lifted it counts. */
  function heldOn(ev) {
    const lost = ev.type === 'cancel', { paused } = holding, mine = holding;
    if (ev.type === 'drag') mine.way ??= performance.now();
    if (!lost && (ev.type === 'pinch' ? ev.phase !== 'end' : !['release', 'drag-end', 'swipe'].includes(ev.type))) return null;
    holding = null; A.data.holding = false; A.paint();
    const until = (ev.type === 'swipe' && mine.way) || performance.now(), ran = !A.take.busy, then = () => { // ran: its strands ran under the finger
      const short = until - mine.t0 < SHORT, drop = (short || !ran) && !paused;
      if (ev.type === 'swipe') return drop ? A.take.anew().then(() => button(ev)) : button(ev);
      if (lost) return drop ? A.take.anew() : A.take.pause();
      return short ? null : paused ? A.take.pause() : ran ? A.take.keep('inner') : A.take.anew();
    };
    return A.take.busy ? A.take.settled().then(then) : then(); // let go while the camera still opens: once the take runs
  }
  /**
   * The ground held – the free surface round the take, where no thing lies (22.12., user: „Halten auf freie fläche“): my colours open
   * where the finger is, and it counts on – held still to CLOSES the app closes. On Similar's own ground holding marks (the
   * lagoon), there it stays so. A voice has no finger to hold: it says which one.
   */
  function groundHeld(ev) {
    const b = A.L?.similarBox, m = meaningIn(GROUND, situation(A.st), ev);
    if (A.st.onboard.on || (!ev.via && A.st.similar !== 'closed' && b && ev.x > b.x && ev.x < b.x + b.w && ev.y > b.y && ev.y < b.y + b.h)) return null;
    if (m?.do === 'close') return A.closing?.close();
    if (m?.do === 'colours') A.colours?.show(ev.via ? null : { x: ev.x, y: ev.y });
    return ev.via ? null : A.closing?.begin();
  }
  function button(ev) {
    const st = A.st;
    if (st.wide > 0.02 && st.grab != null) { // a strand is grabbed (15.12.): what the clip knows is done to it alone
      if (ev.type === 'drag') return moveGrabbed(ev);
      if (ev.type === 'tap') return A.player.playing ? A.player.pause() : runTrue(); // as it is, with its sound
      if (ev.type === 'swipe' || ev.type === 'drag-end') {
        if (moving) return moved();
        moveWay = null;
        return ev.type === 'swipe' && ev.dir === 'down' && Math.abs(ev.dy) > Math.abs(ev.dx) * 2 ? dropGrabbed(Boolean(ev.far)) : null;
      }
      return null;
    }
    if (st.wide > 0.02) {
      // held, then drawn (16.12., user: „Bei breitem Button halten und ziehen kann ich den gesamten Take mit allen Strands von
      // beiden Seiten kürzen“): left of the mark = the whole take shortened in front, right of it = at its end, every strand alike
      if (ev.type === 'hold' && takeIn() && !A.player.playing) { const take = takeNow(); if (take) { navigator.vibrate?.(12); trimming = { side: ev.x < A.L.button.x ? 'from' : 'to', base: take, mark: st.wideMs, px: timeline(A.L, take, 0, st.wideZoom ?? 1).px, x0: ev.x }; A.data.trimSide = trimming.side; A.paint(); } return null; }
      if (trimming && ev.type === 'drag') return trimBy(ev);
      if (trimming && (ev.type === 'swipe' || ev.type === 'drag-end' || ev.type === 'release')) return trimmed(); // a held finger lifts as release
      if (ev.type === 'drag') return scrub(ev);
      if (ev.type === 'tap') return A.player.playing ? A.player.pause() : run(); // tap = it stops / runs on
      if (ev.type === 'swipe' && ev.dir === 'down' && Math.abs(ev.dy) > Math.abs(ev.dx) * 2) return closeWide(); // pushed down = closed
      if (ev.type === 'swipe' || ev.type === 'drag-end') { scrubFrom = null; return null; }
      return null;
    }
    if (ev.type === 'hold') return heldButton(ev);
    if (ev.type === 'swipe' && (ev.dir === 'up' || ev.dir === 'down') && A.data.kindLagoon === 'ask' && st.similar === 'single') return A.pass.decide(ev.dir === 'up'); // a request to pass on my take: ↑ allowed, ↓ not (21.11.)
    if (ev.type === 'swipe' && (ev.dir === 'up' || ev.dir === 'down') && (A.similar.carried || (A.similar.looking && st.pick))) return A.similar.decide(ev.dir);
    if (ev.type === 'tap' && A.similar.carried && !live(st)) return play(); // the guest in the window: tap = it stops / plays on
    const across = Math.abs(ev.dx ?? 0) > Math.abs(ev.dy ?? 0);
    if (ev.type === 'swipe' && ev.far && across && st.rec === 'idle' && st.chosenLine == null && count(st) && !(live(st) && ev.dir === 'left')) { // far across (26.11.): a whole nesting, the line does not follow the finger
      pulled = null; A.data.lineShift = 0; navigator.vibrate?.(8);
      return A.dispatch({ type: 'step', to: nestStep(A.st.lines.at(-1).takes, st.at, ev.dir === 'left' ? 'next' : 'before', leadOf) });
    }
    const towardsNothing = live(st) && !pulled && (ev.dx ?? 0) < 0; // on the ready button there is nothing newer: ← is the picture (21.11.)
    if (st.rec === 'idle' && count(st) && st.chosenLine == null && !towardsNothing && ((ev.type === 'drag' && (across || pulled)) || ((ev.type === 'swipe' || ev.type === 'drag-end') && pulled))) return pull(ev);
    const m = buttonMeaning(st, ev);
    if (st.onboard.on && !st.onboard.name && !st.onboard.nameSign && ['start', 'photo', 'photo-share'].includes(m?.do)) { A.shake('context'); return openTyping('context'); } // first the name, then its sign (17.11.: a hello without a name went out)
    // the start by itself (29.11., user): a tap on the button while it counts down = stopped, it waits; stopped, a tap or ← on the button = it counts again
    if (m?.do === 'start' && ev.type === 'tap' && A.calm) { if (A.calm.stopped) { A.calm.go(); return null; } if (A.calm.counting && A.calm.stop()) return null; }
    if (A.calm?.stopped && st.rec === 'idle' && (ev.type === 'swipe' || ev.type === 'drag-end') && (ev.dir === 'left' || (ev.dx ?? 0) < -10)) A.calm.go();
    // 13.12. (user: „Dezente Animation für nächste take Schachtelung kurz und weit nach links · Und kurz und weit nach unten
    // entfernen“): the words in the window and the row move a little the way the finger went – ← a little: the next take
    // of the nesting comes in from the right; far: the whole nesting, further · ↓ a little / far: the take, or all of it,
    // drops away and what stays settles from above
    const flickOf = { keep: 'left', photo: 'left', 'next': 'left', anew: 'down', 'anew-all': 'down', 'clear-context': 'down' }[m?.do];
    if (flickOf && (ev.type === 'swipe' || ev.type === 'drag-end')) flick(flickOf, m.step === 'whole' || m.do === 'anew-all' || Boolean(ev.far));
    switch (m?.do) {
      case 'start': A.similar.dropGuest(); return A.take.start();
      case 'pause': return A.take.pause();
      case 'resume': return A.take.resume();
      case 'photo': A.similar.dropGuest(); return A.take.photo(m.step);
      case 'photo-share': A.similar.dropGuest(); return A.take.photo().then(() => { A.engine?.show(true); A.dispatch({ type: 'share', open: true }); }); // the picture just taken is what is shared
      case 'keep': return A.take.keep(m.step); // ← a little: the innermost of the series goes next · far: the whole gesture (26.11.)
      case 'keep-play': return A.take.keepAndPlay(); // → : kept and played at once (26.11.)
      case 'anew': return A.take.anew(); // ↓ a little: the video anew, the context stays (26.11.)
      case 'anew-all': return A.take.anew(true); // ↓ far: the context goes too
      case 'clear-context': navigator.vibrate?.(10); return A.dispatch({ type: 'clear-context' });
      case 'fresh': { // ↓ not recording (09.12.): a short drop of the window and the row, then everything new
        navigator.vibrate?.(10);
        for (const id of ['take', 'row']) { const el = document.getElementById(id); el?.classList.remove('fresh'); void el?.offsetWidth; el?.classList.add('fresh'); setTimeout(() => el?.classList.remove('fresh'), 340); }
        return A.dispatch({ type: 'fresh' });
      }
      case 'next': return A.dispatch({ type: 'step', dir: 'left' });
      case 'before': return A.dispatch({ type: 'step', dir: 'right' });
      case 'next-nest': case 'before-nest': navigator.vibrate?.(8); return A.dispatch({ type: 'step', to: nestStep(A.st.lines.at(-1).takes, A.st.at, m.do === 'next-nest' ? 'next' : 'before', leadOf) }); // far: a whole nesting (26.11.)
      case 'words-out': { navigator.vibrate?.(m.step === 'whole' ? [10, 40, 10] : 8); return A.dispatch({ type: 'context', text: stepAfter(A.st.context, m.step) }); } // ← without a take: out, nothing saved (26.11.)
      case 'play': return play();
      case 'play-line': return playLine(); // a line chosen: its takes one after another (26.11.)
      case 'share': case 'share-line': case 'share-lagoon': case 'share-element': return up(m);
      case 'line-with': return lineContext(false);
      case 'line-without': return lineContext(true);
      case 'with': return chosenContext(m.what, false); // ← far: the words written now onto the lagoon / the element (26.11.)
      case 'without': return chosenContext(m.what, true); // ↓ far: out of it
      default: return null;
    }
  }
  /** The take in the button – or, while the clip holds the whole chosen line (15.12., line-clip.js), that line as one take. */
  const takeNow = () => (A.st.wideLine ? lineTake(A.st.lines.at(-1)) : A.st.lines.at(-1).takes[Math.min(A.st.at, count(A.st) - 1)]);
  /**
   * A line chosen (20.11.): the words written now (the take that comes next, without the sticky words) onto every take
   * of it (←) or out of every take that has them (↓). Saved as a new line on top of its chain (add-line.js context /
   * without); the field is free again after.
   */
  function lineContext(without) {
    const n = A.st.chosenLine, words = nowWords(A.st.context, '').map((w) => w.text);
    if (n == null || !words.length) return A.shake('button'); // nothing written: nothing to add or take out
    const lines = withContext(A.st.lines, n, words, { without });
    if (lines === A.st.lines) return A.shake('button'); // every take has it already / none has it
    navigator.vibrate?.(without ? [12, 50, 12] : 20);
    const changed = new Set(lines[n].takes.flatMap((t, j) => (t !== A.st.lines[n].takes[j] ? [j] : [])));
    A.dispatch({ type: 'lines', lines });
    if (n === A.st.lines.length - 1) requestAnimationFrame(() => { // the line at the button (an older one chosen moves there first): its takes are on screen
      const L = A.L, slots = lineSlots(L, lines[n].takes.length, A.st.at);
      flyWords(document.querySelector('#fly'), flyPlan({ slots, changed, from: { x: L.cx, y: L.queueY }, without }), words.join(' '));
    });
    A.dispatch({ type: 'context', text: '' });
    A.keepLines();
    A.take.lineWith(n, words, without);
    return null;
  }
  /**
   * The lagoon or the element shown single chosen (26.11., user: as for a line): the words written now onto it (←
   * far) or out of it (↓ far). The element: a new chain of mine on top of it (take-flow wordsOnElement). The lagoon:
   * every element would need its own chain – not yet (a shake; md [Overview]/TODO.md).
   */
  function chosenContext(what, without) {
    const words = nowWords(A.st.context, '').map((w) => w.text);
    if (!words.length || what !== 'element') return A.shake('button');
    const e = A.data.picked ?? (A.data.entries ?? []).find((x) => x.key === A.st.pick);
    return A.take.wordsOnElement(e, words, without).then((path) => {
      if (!path) return A.shake('button');
      navigator.vibrate?.(without ? [12, 50, 12] : 20);
      A.dispatch({ type: 'context', text: '' });
      return changedTo(path);
    });
  }
  /** A take changed (its new chain's path): Similar looks again; shown single, the element is the take as it is now. */
  function changedTo(path) {
    A.similar.refresh?.();
    const e = (A.data.entries ?? []).find((x) => x.chain?.from?.path === path);
    if (e && A.st.pick != null) { A.dispatch({ type: 'pick', key: e.key }); A.data.picked = e; }
    return A.paint();
  }
  /**
   * The written words pulled up out of the row and let go on a take (29.11., user: „eigene Takes: darauf ziehen, oder
   * wenn in double view geöffnet, kann ich hochziehen“): a card of the lagoon, or the element shown single. They are
   * added to that take's context – no further take: a new chain on top of it with the same picture and sound by
   * reference (take-flow wordsOnElement; someone else's take: my own chain with a reference, hers stays as it is).
   */
  function takeUnder(pt) {
    const role = roleAt(document.elementFromPoint(pt.x, pt.y)) ?? '';
    if (role.startsWith('card:') || role.startsWith('tword:')) { const e = (A.data.entries ?? [])[Number(role.split(':')[1])]; return e && !e.kind ? e : null; }
    if (role === 'single' || role.startsWith('sword:')) return A.data.picked ?? (A.data.entries ?? []).find((x) => x.key === A.st.pick) ?? null;
    return null;
  }
  function wordsOnto(e) {
    const words = nowWords(A.st.context, '').map((w) => w.text);
    if (!words.length) return A.shake('context');
    return A.take.wordsOnElement(e, words, false).then((path) => {
      if (!path) return A.shake('context');
      navigator.vibrate?.(20);
      A.dispatch({ type: 'context', text: '' });
      return changedTo(path);
    });
  }
  /** Tap on an earlier take: it plays in the window (what it really is: its parts, one after another), tap again = pause. */
  function play() {
    const take = takeNow();
    if (!take) return A.shake('button');
    if (A.player.playing) return A.player.pause();
    return A.player.show(take, 0, { play: true, onEnd: () => A.paint() }).then((ok) => (ok ? null : A.shake('button')));
  }

  /**
   * A line chosen (26.11., user: selected = ▶ at once): its takes play one after another; tap again = pause, ▶ again =
   * on from the take where it paused. 28.11. (user: "warum sind die Takes dann nicht im Button"): the button walks
   * along – st.at is the take that plays, so the button holds its picture and the line marks it (app.js showAt plays
   * it, its end calls A.data.afterTake); at the end the button is free again, right, with ▶. The chosen line is
   * always the one at the button (an older one comes there first, tap on its arc), so what lies left of the button
   * is what plays.
   */
  function playLine() {
    if (A.st.chosenLine != null && A.st.chosenLine !== A.st.lines.length - 1) chooseLine(A.st.chosenLine); // chosen while a take ran: to the button now
    const n = A.st.lines.length - 1;
    if (A.st.chosenLine !== n || !count(A.st)) return A.shake('button');
    if (A.player.playing) { A.player.pause(); return A.paint(); }
    const go = (i) => {
      if (A.st.chosenLine !== n || A.st.lines.length - 1 !== n || i >= count(A.st)) { A.data.afterTake = null; return A.dispatch({ type: 'at', at: count(A.st) }); } // through, or the line no longer chosen: the button free again
      if (A.st.lines[n].takes[i]?.saving) return go(i + 1); // still being written: it has no wavelet to play yet
      A.data.afterTake = Object.assign(() => go(i + 1), { at: i });
      return A.st.at === i ? A.showAt() : A.dispatch({ type: 'at', at: i }); // a new st.at plays by itself (app.js)
    };
    return go(live(A.st) ? 0 : A.st.at);
  }

  /**
   * An older line chosen (28.11., user: what ▶ plays lies left of the button): it comes to the button first (as a tap
   * in the fan, take-flow showLine), then it is chosen. While a take runs it is only chosen – the take being made goes
   * onto the line at the button, so the lines do not move then; ▶ brings it later.
   */
  function chooseLine(n) {
    if (A.st.rec !== 'idle' || !(n < A.st.lines.length - 1)) return A.dispatch({ type: 'select-line', n });
    A.take.showLine(n); // it comes to the button, nothing chosen …
    return A.dispatch({ type: 'select-line', n: A.st.lines.length - 1 }); // … and now it is the chosen one
  }

  // ---------- the line under the finger (17.11.): it slides, lets go, rests on the nearest take ----------
  let pulled = null; // { v (px/ms), x, t }
  function pull(ev) {
    const px = slotPx(A.L), n = count(A.st);
    // pulled up (26.11., user): the stacked lines open upwards (the fan, as with two fingers) – a finger that starts upright
    const upright = (ev.dy ?? 0) < -8 && Math.abs(ev.dy) > 1.6 * Math.abs(ev.dx ?? 0);
    if (!pulled && (lifting || (ev.type === 'drag' && upright) || (ev.type === 'swipe' && ev.dir === 'up'))) {
      if (ev.type === 'drag') { lifting = true; return null; }
      lifting = false;
      if ((ev.dy ?? 0) > -28 || A.st.lines.length < 2 || A.st.rec !== 'idle') return A.paint();
      if (!A.data.fan) { A.data.fan = true; A.data.fanOff = 0; A.data.fanShift = null; navigator.vibrate?.(8); }
      return A.paint();
    }
    if (ev.type === 'drag') {
      const v = pulled ? (ev.dx - pulled.x) / Math.max(1, ev.t - pulled.t) : 0;
      pulled = { x: ev.dx, t: ev.t, v: pulled ? pulled.v * 0.6 + v * 0.4 : 0 }; A.data.sliding = null; // a take gliding in (app.js slideIn): the finger has the line now
      A.data.lineShift = Math.max(A.st.at - n - 0.35, Math.min(A.st.at + 0.35, ev.dx / px)); // a little past the ends, then it holds
      return A.paint();
    }
    const shift = A.data.lineShift ?? 0, fling = pulled ? Math.max(-2, Math.min(2, (pulled.v * 90) / px)) : 0; // let go in motion: it runs on, at most 2 takes
    pulled = null;
    const to = Math.max(0, Math.min(n, Math.round(A.st.at - shift - fling)));
    const rest = shift + (to - A.st.at); // the same picture with the button on the new take; this much is left to slide
    if (to !== A.st.at) { navigator.vibrate?.(6); A.dispatch({ type: 'at', at: to }); }
    const start = performance.now();
    const settle = (now) => {
      const f = Math.min(1, (now - start) / 180);
      A.data.lineShift = rest * (1 - f) ** 3;
      if (f >= 1) A.data.lineShift = 0;
      A.paint();
      if (f < 1 && !pulled) requestAnimationFrame(settle);
    };
    requestAnimationFrame(settle);
    return null;
  }

  // ---------- spread, squeeze ----------
  /**
   * The lines stacked between the button and the window (27.11., user; opened by two fingers on the line pulled apart up
   * and down, or the line pulled up): the older lines as the line looks, an arc with its takes (layout.js stackRows).
   * A take tapped = that line at the button, on that take; its arc tapped = that line, ready; a finger upright = the
   * rows follow it (up = older), resting on a row when it lets go; sideways on a row = its takes slide; pushed together
   * or a tap beside = closed.
   */
  function fan(ev) {
    const r = ev.role ?? '', [, n, j] = r.startsWith('fan:') ? r.split(':').map(Number) : [];
    const row = STACK.row * A.L.k, older = A.data.stackOrder?.length ?? A.st.lines.length - 1, most = Math.max(0, older - (A.L.stackRows ?? 1)); // as many as the rails let through
    if (ev.type === 'tap') {
      if (n == null) { A.data.fan = false; return A.paint(); }
      A.data.fan = false; // chosen: the stack folds, the line stands at the button
      A.take.showLine(n); // the line comes to the button …
      if (j != null) A.dispatch({ type: 'at', at: j }); // … standing on the take that was tapped (26.11.)
      return A.paint();
    }
    if (ev.type === 'drag' && !fanFrom && (fanUp || Math.abs(ev.dy) > Math.abs(ev.dx))) { // upright: the rows follow the finger
      if (!fanUp) { cancelAnimationFrame(glideFrame); dragBase = A.data.stackDrag ?? 0; } // caught while gliding: on from where they are
      fanUp = true;
      const off = A.data.fanOff ?? 0;
      A.data.stackDrag = Math.max(-(most - off) * row - row / 3, Math.min(off * row + row / 3, dragBase + ev.dy)); // a third of a row past the ends, no further
      return A.paint();
    }
    // a finger sideways on a row = its takes slide under it (26.11., user: scroll a line to see all of it)
    if (n != null && ev.type === 'drag' && !fanUp) {
      fanFrom ??= { n, at: A.data.fanShift?.[n] ?? 0 };
      if (fanFrom.n !== n) return null;
      const reach = stackReach(A.L, A.st.lines[n]?.takes.length ?? 0);
      A.data.fanShift = { ...(A.data.fanShift ?? {}), [n]: Math.max(-reach, Math.min(reach, fanFrom.at - ev.dx)) };
      return A.paint();
    }
    if (ev.type === 'swipe' || ev.type === 'drag-end') {
      const sideways = fanFrom != null, upright = fanUp;
      fanFrom = null; fanUp = false;
      if (sideways) return null;
      const moved = A.data.stackDrag ?? 0, off = A.data.fanOff ?? 0;
      const rowsBy = upright ? Math.round(-moved / row) + (ev.type === 'swipe' && ev.dir === 'up' ? 1 : ev.type === 'swipe' && ev.dir === 'down' ? -1 : 0) : ev.type === 'swipe' && (ev.dir === 'up' || ev.dir === 'down') ? (ev.dir === 'up' ? 1 : -1) : 0;
      const to = Math.max(0, Math.min(most, off + rowsBy)); // a flick goes one row further
      A.data.fanOff = to; A.data.stackDrag = moved + (to - off) * row; // the same picture, counted from the new row …
      return glide(); // … and it glides there (27.11., user: smooth)
    }
    return null;
  }
  let fanFrom = null; // the row a finger pushes sideways, and where it stood
  let fanUp = false, dragBase = 0, glideFrame = 0; // a finger moving the stacked lines upright (27.11.), where it caught them, the glide after
  /** The stacked lines glide to rest on a row (27.11., user: smooth): ease-out, 140–320 ms by the way left; none with reduced motion. */
  function glide() {
    cancelAnimationFrame(glideFrame);
    const from = A.data.stackDrag ?? 0, t0 = performance.now(), ms = Math.min(320, 140 + Math.abs(from) * 1.2);
    if (!from || matchMedia?.('(prefers-reduced-motion: reduce)').matches) { A.data.stackDrag = 0; return A.paint(); }
    const step = (now) => {
      const p = Math.min(1, (now - t0) / ms);
      A.data.stackDrag = from * (1 - p) ** 3;
      if (p < 1 && A.data.fan) glideFrame = requestAnimationFrame(step); else A.data.stackDrag = 0;
      A.paint();
    };
    glideFrame = requestAnimationFrame(step);
    return null;
  }
  let lifting = false; // a finger on the line going up: the fan opens when it lets go (26.11.)
  // ---------- the graph in space (28.11., user: "drehbar durch Gesten, Wischgesten, Ziehen mit mehreren Fingern"; graph-space.js) ----------
  // one finger dragged = it turns freely (half a degree per pixel) · a far swipe = the next face to the front (x·y → z·y → x·z)
  // · two fingers turned (> 15°) = round the line of sight · a line switch tapped = that kind of line on/off · a node tapped
  // = only its takes (openPart, as before) · two fingers spread or squeezed without turning = finer, coarser (as before)
  let turning = null; // { base, twist }
  const graphNow = () => (A.st.similar === 'many' || A.st.similar === 'full') && A.L?.similarBox && arrangementOf(A.st.filters).kind === 'graph';
  /** The hand turns the graph the whole time the visual strand is on (10.12., user: „die Handsteuerung dauerhaft, solange der
   *  visuelle strand an ist“ – before: switched with ✋): started when the graph shows, it ends by itself when either goes. */
  function handFollow() {
    if (!has('models') || A.data.handLoop || !graphNow() || !A.st.strands.v) return;
    if (A.data.handFailedAt && Date.now() - A.data.handFailedAt < 60_000) return; // the engine would not load: tried again after 1 min, not at every paint (10.12., review)
    A.data.handLoop = watchHand({ video: document.querySelector('#live'), load: () => loadHolistic(), onTurn: (t) => { A.st.turn3 = t; A.paint(); }, now: () => A.st.turn3 ?? TURN,
      view: () => A.st.view3 ?? { zoom: 1, x: 0, y: 0 }, onView: (v) => { A.st.view3 = v; }, size: () => A.L?.similarBox ?? { w: innerWidth, h: innerHeight }, // both hands: zoom, turn, move (10.12.)
      on: () => Boolean(graphNow() && A.st.strands.v), onEnd: (err) => { A.data.handLoop = null; A.data.handFailedAt = err ? Date.now() : null; } });
  }
  function inGraph(ev) {
    if (!graphNow()) return false;
    if (turning) return true;
    if (ev.type === 'hold' && (ev.role ?? 'screen') === 'screen') { const b = layoutOf(A.L.similarBox, A.st.filters, A.L.k, A.data.duneMap ?? null, A.L.bottom).parts.inner; return ev.x >= b.x && ev.x <= b.x + b.w && ev.y >= b.y && ev.y <= b.y + b.h; }
    const p = ev.type === 'pinch' ? ev.centre : ev.x != null ? { x: ev.x - (ev.dx ?? 0), y: ev.y - (ev.dy ?? 0) } : null;
    const box = layoutOf(A.L.similarBox, A.st.filters, A.L.k, A.data.duneMap ?? null, A.L.bottom).parts.inner;
    return Boolean(p && p.x >= box.x && p.x <= box.x + box.w && p.y >= box.y && p.y <= box.y + box.h && ['drag', 'pinch'].includes(ev.type));
  }
  /** → undefined = not for the graph (the usual handling goes on) · null / paint = done */
  function graphTurn(ev) {
    const r = ev.role ?? '', turn = A.st.turn3 ?? TURN;
    if (ev.type === 'hold') { // held on the empty graph: a word turns it (Whisper on)
      if (!A.heard?.state?.on || A.heard.state.status !== 'ready') return A.say?.('Whisper an: Ton-Bogen auf den context-Bogen ziehen');
      navigator.vibrate?.(10);
      A.heard.listenFor(document.querySelector('#live')?.srcObject).then((words) => {
        const arr = arrangedNow(), c = words ? commandOf(words, arr?.axes ?? [], A.st.turn3 ?? TURN) : null;
        if (c?.turn) { A.st.turn3 = c.turn; navigator.vibrate?.(6); }
        A.paint();
      }, () => {});
      return null;
    }
    if (ev.type === 'drag') { turning ??= { base: turn, one: true }; A.st.turn3 = dragTurn(turning.base, ev.dx ?? 0, ev.dy ?? 0); return A.paint(); }
    if (turning?.one && (ev.type === 'drag-end' || ev.type === 'swipe')) {
      const base = turning.base; turning = null;
      A.st.turn3 = ev.type === 'swipe' && ev.far ? snapFace(base, ev.dir === 'left' || ev.dir === 'up' ? 1 : -1) : dragTurn(base, ev.dx ?? 0, ev.dy ?? 0);
      return A.paint();
    }
    if (ev.type === 'pinch') {
      const twist = twistOf(ev.at, ev.now);
      if (!turning && Math.abs(twist) > 15) turning = { base: turn, twist: true };
      if (!turning?.twist) return undefined; // spread or squeezed: finer, coarser as before
      A.st.turn3 = { ...turning.base, roll: (turning.base.roll ?? 0) + twist };
      if (ev.phase === 'end') turning = null;
      return A.paint();
    }
    if (turning && ev.type !== 'drag') turning = null;
    return undefined;
  }

  function pinch(ev) {
    const L = A.L, [a, b] = ev.roles ?? [];
    const heldArc = [a, b].find((x) => x === 'strand:v' || x === 'strand:a' || x?.startsWith('behind:'));
    if (heldArc && [a, b].includes('button') && A.st.wide > 0.5 && takeIn()) return moveHeld(ev, heldArc); // one finger holds a strand's arc, the other moves on the open clip (15.12.)
    const upright = ev.at?.length === 2 && Math.abs(ev.at[0].y - ev.at[1].y) > Math.abs(ev.at[0].x - ev.at[1].x);
    // the open clip spread upright (15.12., user: „den Button breit ziehen und dann vertikal aufziehen“): its lines over the
    // whole screen – the same move that opens who out of the round button. While the fingers part it grows a third of the
    // way; before everything else that two fingers upright mean near the line (the fan, the rails).
    if (growing != null || (A.st.wide > 0.5 && upright && !wide && !zooming && A.st.rec === 'idle' && !A.st.share && (a === 'button' || b === 'button' || onClip(ev.centre)))) {
      if (ev.phase !== 'end') { growing = Math.max(0, Math.min(1, (ev.scale - 1) / (OPEN_AT - 1))); A.data.growing = 0.35 * growing; return A.paint(); }
      const opens = ev.scale > OPEN_AT;
      growing = null; A.data.growing = 0;
      if (!opens) return A.paint();
      navigator.vibrate?.(10); A.player.pause();
      learnSenses();
      return A.dispatch({ type: 'full', on: true });
    }
    const byLine = L && Math.abs(ev.centre.y - L.button.y) < 50 * L.k && !inside(L, ev.centre.x, ev.centre.y);
    const atButton = L && (a === 'button' || b === 'button' || Math.hypot(ev.centre.x - L.button.x, ev.centre.y - L.button.y) < 90 * L.k); // round the button: free for wer (02.12., user: „um den Button soll der Bereich frei bleiben“)
    if (A.st.lines.length > 1 && A.st.rec === 'idle' && upright && !(atButton && !A.data.fan) && (A.data.fan || byLine || [a, b].some((x) => x && onLine(x)))) { // the lines fanned out, or folded again (22.11.)
      if (ev.phase !== 'end') return null;
      if (ev.scale > 1.15 && !A.data.fan) { A.data.fan = true; A.data.fanOff = 0; A.data.fanShift = null; navigator.vibrate?.(8); return A.paint(); }
      if (ev.scale < 0.87 && A.data.fan) { A.data.fan = false; return A.paint(); }
      return null;
    }
    if ([a, b].every((x) => x && inRow(x))) return ev.phase === 'end' && ev.scale > 1.15 ? similarByDate() : null; // the row spread – upright (26.11., 27.11.) or across (02.12., user: „den Kontext durch horizontal aufziehen frühere Kontexte durchsuchen“) – = its earlier contexts
    // the outermost 32 px left and right with Similar open (02.12., user: „am äußeren Rand vertikal aufziehen = die Leiste,
    // auch weiter unten“): the letters' and the date's rail, before the arcs, whose wide hit reaches there
    const outer = (A.st.similar === 'many' || A.st.similar === 'full') && L && upright ? (ev.centre.x < 32 * L.k ? 'initial' : ev.centre.x > innerWidth - 32 * L.k ? 'date' : null) : null;
    if (outer) {
      if (railsOpen(A.st.filters).includes(outer) && !spreadAcross(ev.at, ev.now)) return railLive(ev, outer); // open: it steps while the fingers move (18.12.)
      if (ev.phase !== 'end') return null;
      const f = A.st.filters;
      const isOpen = railsOpen(f).includes(outer); // 10.12. (user: „spezifischer öffnen und schließen“): shut = a strong spread opens it · open = a light zoom steps it
      if (isOpen && ev.scale < CLOSE) return closeRail(outer); // 13.12. (user: „durch starkes zusammenzommen der Leisten … die leisten schließen“): squeezed below half in one go = shut, from any step
      if (isOpen ? Math.abs(ev.scale - 1) > LIGHT : ev.scale > 1 + STRONG) { navigator.vibrate?.(6); return A.dispatch({ type: 'filters', filters: zoomFar(f, outer, ev.scale, A.data.entries ?? []) }); }
      return null;
    }
    const arcRole = [a, b].find((x) => x?.startsWith('strand:'));
    if (arcRole && ['v', 'x', 'a'].includes(arcRole.slice(7)) && !A.st.onboard.on) return ev.phase === 'end' && ev.scale > 1.15 ? earlierOf(arcRole.slice(7)) : null; // an arc spread = the earlier ones of that strand (27.11.)
    const kindRole = [a, b].find((x) => x?.startsWith('kinds:'));
    if (kindRole) return ev.phase === 'end' && ev.scale > 1.12 ? (kindRole === 'kinds:context' ? earlierOf('x') : A.similar.openKind(kindRole.slice(6))) : null; // spread on a bubble = its lagoon
    const nearButton = L && Math.hypot(ev.centre.x - L.button.x, ev.centre.y - L.button.y) < 90 * L.k; // 70 until 02.12.
    // both fingers began off the take (20.11.): above, below, beside it on a tablet, on Similar — that zooms Similar open and shut
    // Similar full (10.12., user: „auch im Similar-Vollbildmodus möchte ich den Button aufziehen können, um in sharing points zu kommen“): spread upright on the button = who, as below
    const whoInFull = A.st.similar === 'full' && upright && A.st.rec === 'idle' && !A.st.share && (a === 'button' || b === 'button' || nearButton);
    const free = !shaping && !wide && !whoInFull && Boolean(ev.at) && ev.at.every((pt, i) => !onTake(L, pt, ev.roles?.[i]));
    if (free) {
      const zoomedLagoon = lagoonZoom(ev, a, b); // in the lagoon of likeness: the lagoon itself zooms (04.12., user: „In der Wolke zoomen“)
      if (zoomedLagoon !== undefined) return zoomedLagoon;
      const railTouched = (A.st.similar === 'many' || A.st.similar === 'full') ? [a, b].map((x) => railOf(x ?? '')).find((z) => z && railsOpen(A.st.filters).includes(z)) : null;
      if (railTouched && !spreadAcross(ev.at, ev.now)) return railLive(ev, railTouched); // on an open rail: it steps while the fingers move (18.12.)
      if (ev.phase !== 'end') return null;
      if (A.st.similar === 'many' || A.st.similar === 'full') { // where it was zoomed: which metadata, how far: how fine (21.11., similar-zoom.js)
        const bundle = [a, b].find((x) => x?.startsWith('bundle:'));
        const card = [a, b].find((x) => x?.startsWith('card:')), te = card ? A.data.entries?.[Number(card.slice(5))] : null;
        if (te?.kind === 'template' && ev.scale > 1.12) return A.similar.bundleBy(te); // a template spread open: the lagoon bundled by it
        if (bundle && ev.scale > 1.12) return openBundleAt(Number(bundle.slice(7)));
        const held = [a, b].find((x) => /^(cell|area|part):/.test(x ?? ''));
        if (held && ev.scale > 1.12) return openPart(held); // spread on a cell or an area = only what is in it (28.11.)
        const f = A.st.filters, rails = railsOpen(f), active = f.open && f.open !== 'template' ? f.open : null;
        const onRail = [a, b].map((x) => railOf(x ?? '')).find((z) => z && rails.includes(z));
        if (onRail && ev.scale < CLOSE) return closeRail(onRail); // squeezed strongly on an open rail (13.12.): it shuts, whatever step it showed
        if (onRail && !spreadAcross(ev.at, ev.now) && (ev.scale > 1 + LIGHT || ev.scale < 1 - LIGHT)) { navigator.vibrate?.(6); return A.dispatch({ type: 'filters', filters: zoomFar(f, onRail, ev.scale, A.data.entries ?? []) }); } // on an open rail (06.12., user: „auf der datumsliste leicht zusammenzoome … zusammenclustert … auseinander wieder auseinander“): squeezed = coarser, spread = finer; over everything: spread across, or held
        const sb = L.similarBox, sideW = Math.max(44 * L.k, sb.w * 0.15), lowSide = ev.centre.y > sb.y + sb.h && ev.centre.y < (L.bottom ?? innerHeight) ? (ev.centre.x < sb.x + sideW ? 'initial' : ev.centre.x > sb.x + sb.w - sideW ? 'date' : null) : null;
        const edge = zoneOf(sb, ev.centre, L.k) ?? lowSide; // at the outer edge further down too, beside the take (02.12., user: „auch wenn ich weiter unten aufzoome“)
        if (ev.scale > 1.12 && spreadAcross(ev.at, ev.now)) { // spread with a part across = the sense over everything; upright = its rail, as before (27.11.)
          const z = edge ?? active;
          if (z) return gripFull(z);
        }
        // which sense a zoom means (28.11., several rails at once): at the edge of a rail that is open = that one; squeezed at
        // the lower edge = who (it has no rail); else the rail touched last – a view open: zooming anywhere = its steps (22.11.);
        // no rail open = the zone under the fingers
        const back = ev.scale < 1 - LIGHT ? (f.value.cell ? f.group?.by ?? null : f.value.bundle?.by ?? null) : null;
        // 10.12. (user: „spezifischer öffnen und schließen … Tippen + kräftiger Zoom am Rand“ · „nur zoomen auf Leisten oder
        // Map, in der Mitte schließt, wechselt“): a shut rail opens by a strong spread (≥ 30 %) at its edge, or a tap on its
        // sign; a rail is stepped only by zooming on it (date: day ↔ month ↔ year, the lagoon bundled by it); a zoom in the
        // middle is the lagoon's own: it zooms the lagoon, opens Similar full or closes it – never a rail
        const strong = ev.scale > 1 + STRONG;
        const opens = edge && !rails.includes(edge) && edge !== 'who' && strong ? edge : null;
        const zone = opens ?? (edge && rails.includes(edge) ? edge : null) ?? (edge === 'who' && ev.scale < 1 ? edge : null) ?? back;
        if (zone === 'who' && ev.scale > 1) return null; // who only at the button (28.11., user); squeezed at the lower edge = the lagoon bundled by who, as before
        if (zone) { navigator.vibrate?.(6); return A.dispatch({ type: 'filters', filters: passSingle(zoomZone(f, zone, ev.scale), f, A.data.entries ?? []) }); } // a step with everything in one bundle is passed over (29.11.)
      }
      // 13.12. (user: „In similar zoomen die Lagoon zoomen mit schachtelung“ · „Woher weiß ich ob in Lagoon suchen detaillierter
      // oder alles anzeigen oder ob von similar Vollbild in similar mit Takefenster · Stattdessen Takefenster klein Zoomen um in
      // similar Vollbild zu kommen · So wie ich auch similar kleinzoome um in Takefenster Vollbild zu kommen“): in the lagoon a
      // zoom is its nesting only – the rail touched last, else the sense it is bundled by, as far as the fingers went;
      // squeezed below half = Similar shuts, the take alone. Similar full comes by squeezing the take window (shape), and
      // goes back to the take window by spreading the take's band at the bottom.
      const fs = A.st.filters, sb = L?.similarBox;
      if (A.st.similar === 'full' && sb && ev.scale > 1 + STRONG / 2 && ev.centre.y > sb.y + sb.h) { navigator.vibrate?.(8); location.hash = 'many'; return A.dispatch({ type: 'similar', level: 'many' }); }
      if (A.st.similar === 'many' || A.st.similar === 'full') {
        if (ev.scale < CLOSE) { navigator.vibrate?.(8); return A.dispatch({ type: 'similar', level: 'closed' }); }
        const sense = railsOpen(fs).includes(fs.open) ? fs.open : fs.group?.by ?? null;
        if (!sense || !LADDERS[sense] || sense === 'template' || Math.abs(ev.scale - 1) <= LIGHT) return null;
        const g2 = zoomFar(fs, sense, ev.scale, A.data.entries ?? []), arr = (x) => JSON.stringify([x.group, x.cross ?? null, x.more ?? [], x.value?.bundle ?? null, x.value?.cell ?? null]);
        if (arr(g2) === arr(fs)) return null;
        navigator.vibrate?.(6);
        return A.dispatch({ type: 'filters', filters: g2 });
      }
      const level = zoomed(A.st.similar, ev.scale);
      if (level !== A.st.similar) { navigator.vibrate?.(8); if (level !== 'closed') location.hash = level; } // Android back = closes (hashchange in app.js)
      return A.dispatch({ type: 'similar', level });
    }
    if (a?.startsWith('take:') && b?.startsWith('take:')) return ev.phase === 'end' && ev.scale < 0.75 ? join(Number(a.slice(5)), Number(b.slice(5))) : null; // two takes squeezed: before the button (20.11.: near it, the button took it)
    const onButton = !shaping && (a === 'button' || b === 'button' || nearButton) && A.st.similar !== 'full' && A.st.rec === 'idle';
    const emptyButton = !shaping && (a === 'button' || b === 'button' || nearButton) && A.st.similar !== 'full' && live(A.st); // also while it records: a series is switched off there
    // the button spread upright (28.11., user: opened by spreading, like the signs): who. A take in it = sharing (what ↑ does); empty = choosing.
    // Across stays what it was: a take opens as its clip, the empty button shows its two times.
    if ((onButton || emptyButton || whoInFull) && A.st.rec === 'idle' && upright && !wide && !zooming && !A.calm?.setting && A.st.wide < 0.02 && !A.st.share) {
      const fly = document.querySelector('#fly');
      if (ev.phase !== 'end') { peeking = true; peek(fly, L, ev.scale); return null; } // the button stretches along the fingers, what opens shows (30.11.)
      peeking = false;
      const opens = ev.scale > OPEN_AT;
      if (opens) openFrom(document.querySelector('#sharing'), L); // before it shows: one movement out of the button, not its rise and then this (01.12.); from the capsule's size, so it is read before the capsule goes (02.12.)
      peekEnd(fly, opens);
      if (!opens) return null;
      return openWho(whoMeaning());
    }
    if (peeking) unpeek(); // the pinch turned into something else on the way (13.12., user: „auf dem Button noch eine vertikale Öffnung gestrichelt … Weg“): the capsule goes
    const lineOn = lineChosen(A.st) || A.st.wideLine; // a line chosen (15.12.): the button spread across holds the whole line; its two times rest meanwhile (calm.js)
    if (A.calm && (A.calm.setting || (emptyButton && !lineOn && !wide && !zooming && A.st.wide < 0.02)) && A.calm.pinch(ev)) return null; // the empty button: its two times (calm.js)
    if (onButton && count(A.st) && (!live(A.st) || lineOn)) { // the button holds a take: it opens as its clip · a line chosen: the line does
      // open, both fingers on one side of the mark (20.11.): finer or coarser in time; on both sides: cut or close
      const at = ev.at ?? [], oneSide = A.st.wide > 0.5 && !wide?.parting && !wide?.fresh && (ev.pad || (at.length === 2 && (at[0].x - L.button.x) * (at[1].x - L.button.x) > 0)); // a trackpad's pinch (touch.js, 17.12.) zooms, it never cuts // while it opens it only opens (15.12.: a chosen line's button glides to the middle meanwhile, both fingers end on one side)
      if (oneSide || zooming) {
        if (ev.phase === 'move') { zooming ??= A.st.wideZoom ?? 1; return A.dispatch({ type: 'wide', spread: A.st.wide, zoom: Math.max(0.25, Math.min(40, zooming * ev.scale)) }); }
        zooming = null;
        return (A.st.wideZoom ?? 1) < 0.7 ? closeWide() : null; // squeezed to less than 70 % of the clip's own length (21.11.): the bubble again
      }
      if (!wide && ev.phase === 'move') { wide = { base: A.st.wide, fresh: A.st.wide < 0.1 }; if (wide.fresh) A.player.pause(); }
      const base = wide?.base ?? A.st.wide;
      const squeeze = wide && !wide.fresh && !wide.parting && ev.scale < 1; // the open clip squeezed across (21.11.): it narrows back into the bubble
      const spread = squeeze ? base * ev.scale ** 1.6 : Math.max(0, Math.min(1.4, (ev.scale - 1) / 1.2 + base));
      if (ev.phase === 'move') {
        if (wide.fresh && A.st.wide < 0.02) A.dispatch({ type: 'wide', spread, ms: 0, line: lineOn }); // it opens at the take's beginning: the whole take lies to the right
        const far = spread > 1 ? Math.min(1, (spread - 1) / (CUT - 1)) : 0;
        A.data.cut = A.st.grab != null ? 0 : far; A.data.cutRow = A.st.grab != null ? far : 0; // a strand grabbed (15.12.): only its row bends
        if (spread > 1 && !wide.fresh) wide.parting = true; // it is a cut now, whatever the fingers do next
        return A.dispatch({ type: 'wide', spread });
      }
      const was = wide; wide = null; A.data.cut = 0; A.data.cutRow = 0;
      if (spread > CUT && was && !was.fresh) return A.st.grab != null ? cutGrabbed() : cut(); // spread further on the open timeline: the take parts at the mark – or only the strand that is grabbed
      if (spread < (was && !was.fresh ? 0.7 : 0.1)) return closeWide(); // squeezed to less than 70 %: the bubble again
      A.dispatch({ type: 'wide', spread: 1 });
      if (was?.fresh) run(); // just opened: it runs through slowly, the picture in the window runs along
      return null;
    }
    if (shaping || (A.st.similar !== 'full' && L && !nearButton && inside(L, ev.centre.x, ev.centre.y) && ![a, b].some((x) => x?.startsWith('take:')))) return shape(ev); // two fingers on the picture = its form (20.11.), also where they touch an arc; while the take is seen, also beside Similar (21.11.)
    if (ev.phase !== 'end') return null;
    return null; // a finger on the take: its own gestures above (Similar only from free space)
  }
  /**
   * Two fingers on the picture = the window's form, by how they lie (form.js formBy): side by side = width, one above
   * the other = height, slanted = corners, smoothly between rectangle and circle. Always from the form at the start;
   * the aspect snaps to the picture's own format and to 1:1. The camera stays at 1× (20.11.). While the fingers are
   * down the window follows at once (body.shaping: no easing), so box and clip never part and no corner peeks out.
   */
  function shape(ev) {
    document.body.classList.toggle('shaping', ev.phase !== 'end');
    if (ev.phase === 'end') {
      const was = shaping; shaping = null;
      // squeezed far (below half, 13.12., user: „Takefenster klein Zoomen um in similar Vollbild zu kommen“): the form as it was, Similar full
      if (was && ev.scale < CLOSE && A.st.similar !== 'full') { A.dispatch({ type: 'form', round: was.round, aspect: was.aspect }); navigator.vibrate?.(8); location.hash = 'full'; return A.dispatch({ type: 'similar', level: 'full' }); }
      return null;
    }
    shaping ??= { ...A.st.form };
    const f = formBy(shaping, ev.scale, ev), aspect = snap(f.aspect, A.pictureAspect());
    if (Math.abs(aspect - A.st.form.aspect) < 0.004 && Math.abs(f.round - A.st.form.round) < 0.01) return null;
    return A.dispatch({ type: 'form', round: f.round, aspect });
  }
  let growing = null; // the open clip pulled open upright: how far (0…1), until the fingers lift
  /** Is a point on the open clip (20 px round it)? */
  function onClip(pt) {
    const take = takeNow();
    if (!take || !pt) return false;
    const w = wideButton(A.L, 1, take, A.st.wideMs, A.st.wideZoom ?? 1);
    return pt.x > w.x - 20 && pt.x < w.x + w.w + 20 && pt.y > w.y - 70 * A.L.k && pt.y < w.y + w.h + 70 * A.L.k;
  }
  /** The timeline runs: the take plays in the window at half speed, the moment at the mark follows it. */
  function run() {
    const take = takeNow();
    if (!take) return null;
    const from = A.st.wideMs >= (take.ms ?? 0) - 60 ? 0 : A.st.wideMs; // at its end: from the beginning again
    return A.player.show(take, from, { play: true, rate: RUN_RATE, muted: true, onTime: (ms) => { if (A.st.wide > 0.02) A.dispatch({ type: 'wide', spread: A.st.wide, ms }); }, onEnd: () => A.paint() });
  }
  function closeWide() {
    wide = null; A.data.cut = 0; A.data.cutRow = 0; scrubFrom = null; moving = null; moveWay = null;
    A.dispatch({ type: 'wide', spread: 0 });
    return A.showAt(false); // closed: it stands where it is, no new run
  }
  /** The whole take shortened while the held finger is drawn: its moment on the clip is where the take now begins or ends. */
  let trimming = null;
  function trimBy(ev) {
    const t = trimming, at = (t.side === 'from' ? 0 : lengthOf(t.base)) + (ev.x - t.x0) / t.px, next = trimTake(t.base, t.side, at); // the side's edge goes as far as the finger went
    if (next === (t.last ?? t.base)) return null;
    t.last = next;
    const ms = t.side === 'from' ? Math.max(0, t.mark - (lengthOf(t.base) - lengthOf(next))) : Math.min(t.mark, lengthOf(next));
    setTake(next, { ms });
    return A.player.show(takeNow(), A.st.wideMs);
  }
  function trimmed() {
    const t = trimming; trimming = null; A.data.trimSide = null; scrubFrom = null;
    if (t?.last && t.last !== t.base) { navigator.vibrate?.(10); A.keepLines(); A.take.saveLine(); }
    return A.paint();
  }
  /** A finger on the open timeline: it stops and follows the finger; the window shows that moment. */
  let scrubFrom = null;
  function scrub(ev) {
    const take = takeNow();
    if (!take) return null;
    if (scrubFrom == null || ev.fresh) { scrubFrom = A.st.wideMs; A.player.pause(); }
    const { px } = timeline(A.L, take, 0, A.st.wideZoom ?? 1); // the pill moves under the finger: a finger to the left = later
    const raw = scrubFrom - ev.dx / px, len = take.ms ?? 0, round = A.L.button.r / px; // a round end of the pill, in ms
    // pulled past a round end (28.11., user: "warum komme ich dann nicht zum nächsten take"): the neighbour that lies in
    // it opens, still across, at its beginning (from the left) or its end (from the right); the finger goes on from there
    const i = Math.min(A.st.at, count(A.st) - 1), to = A.st.wideLine ? null : raw > len + round && i + 1 < count(A.st) ? i + 1 : raw < -round && i > 0 ? i - 1 : null; // the whole line in the clip: it ends where the line ends
    if (to != null) {
      const next = A.st.lines.at(-1).takes[to], at = to > i ? 0 : next.ms ?? 0, npx = timeline(A.L, next, 0, A.st.wideZoom ?? 1).px;
      scrubFrom = at + ev.dx / npx; // so that raw is at now, and the finger goes on in the neighbour's own time scale
      navigator.vibrate?.(8);
      A.dispatch({ type: 'wide-at', at: to, ms: at });
      return A.player.show(next, at);
    }
    const free = Math.max(0, Math.min(len, raw)), ms = snapTo(free, marksOf(take, { rests: restsFor(take) }), CATCH_PX / px); // the mark catches at an edge of a part, at a word and at a rest of the sound (15.12.)
    if (ms !== free && ms !== caught) navigator.vibrate?.(4);
    caught = ms !== free ? ms : null;
    A.player.show(take, ms);
    return A.dispatch({ type: 'wide', spread: A.st.wide, ms });
  }
  let caught = null;

  // ---------- the strands of the take in the button, each on its own (15.12., strands.js) ----------
  const takeIn = () => A.st.rec === 'idle' && count(A.st) > 0 && A.st.similar !== 'full' && !A.st.onboard.on && (A.st.wideLine || (!live(A.st) && A.st.chosenLine == null));
  /** Which strand of the take in the button an arc stands for: 'strand:v' = its first of that kind · 'behind:2' = strand 2. → index or -1 */
  function strandFor(role) {
    const list = strandsOf(takeNow());
    if (role.startsWith('behind:')) { const i = Number(role.slice(7)); return list[i] ? i : -1; }
    return list.findIndex((x) => x.kind === role.slice(7));
  }
  /** An arc held: its strand is grabbed (green) and the clip opens for it; held again: let go. */
  function grab(role) {
    const i = strandFor(role);
    if (i < 0) return A.shake('button'); // the take has no such strand
    navigator.vibrate?.(12);
    if (A.st.wide < 0.5) { A.player.pause(); A.dispatch({ type: 'wide', spread: 1, ms: A.st.wide > 0.02 ? A.st.wideMs : 0 }); }
    return A.dispatch({ type: 'grab', i });
  }
  /**
   * The rests of a take's sound (strands.js restsOfSound), where its sound parts lie. Each sound wavelet of this device
   * is read once for it (≤ REST_MOST); until then, and for a sound that lies elsewhere: none.
   */
  function restsFor(take) {
    A.data.rests ??= {};
    for (const x of strandsOf(take)) {
      if (x.kind !== 'a') continue;
      for (const p of x.parts) {
        if (p.id in A.data.rests) continue;
        A.data.rests[p.id] = [];
        (async () => {
          const chain = A.chainAt?.(p.id), at = chain && A.media.soundOf?.(chain);
          const blob = at && typeof at.store.blob === 'function' ? await at.store.blob(at.path).catch(() => null) : null; // only where the wavelet lies on this device
          if (!blob || blob.size > REST_MOST) return;
          const wav = readWav(new Uint8Array(await blob.arrayBuffer()), { samples: true });
          if (!wav.data?.[0]?.length) return;
          A.data.rests[p.id] = restsOfSound(wav.data[0], wav.sampleRate);
          if (A.data.rests[p.id].length) A.paint();
        })().catch(() => {});
      }
    }
    return restsIn(take, A.data.rests);
  }
  /** The take in the button as it is now: onto the line; ms = where the mark stands in it; zoom = the clip's scale; save = kept and written (the finger lifted). */
  function setTake(take, { ms = null, zoom = null, save = false } = {}) {
    const n = A.st.lines.length - 1, i = Math.min(A.st.at, count(A.st) - 1), had = strandsOf(takeNow()).length;
    if (A.st.wideLine) { const back = takesBack(A.st.lines[n], take); A.dispatch({ type: 'lines', lines: A.st.lines.map((l, j) => (j === n ? { ...l, takes: back } : l)) }); } // the whole line in the clip: each of its takes holds what lies in its span
    else A.dispatch({ type: 'lines', lines: withTake(A.st.lines, n, i, take) });
    if (ms != null) A.dispatch({ type: 'wide', spread: A.st.wide, ms: Math.max(0, Math.min(lengthOf(take), ms)), ...(zoom ? { zoom } : {}) });
    if (A.st.grab != null && strandsOf(take).length < had) A.dispatch({ type: 'grab', i: null }); // a strand went: nothing is grabbed
    if (save) { A.keepLines(); A.take.saveLine(); }
  }
  /**
   * A strand moves with a finger: `move` is kept from the first step (the take as it was, where the mark stood), dx = how
   * far the finger went. What lies under the finger moves (strands.js partUnder): an edge of a part (± 2 × CATCH_PX = 14 px)
   * = that edge · a part of a strand that holds several = that part · beside every part, or a strand of one part = the
   * whole strand. downX unknown (the arc held, the other finger anywhere on the clip): the part under the mark. It
   * catches at the edges of the other strands and where it lay. An edge that cannot go the finger's way (the wavelet
   * ends there) gives way after 14 px: its part, or the strand, moves.
   */
  function startMove(i, downX) {
    const take = takeNow(), s = strandsOf(take)[i];
    if (!take || !s) return null;
    const zoom = A.st.wideZoom ?? 1, sense = senseOf(A.st, take), { px } = timeline(A.L, take, 0, zoom);
    const M = measure(A.L, take, A.st.wideMs, zoom, sense), x0 = downX ?? A.L.button.x; // laid by a sense (17.12.): where the finger is, read through its steps
    const hit = downX == null ? { j: partAt(s, A.st.wideMs), edge: null } : partUnder(s, M.ms(x0), Math.abs(M.ms(x0 + 2 * CATCH_PX) - M.ms(x0)));
    const p = hit.j >= 0 ? s.parts[hit.j] : null;
    A.player.pause();
    return { take, i, j: hit.j, px, M, x0, sense, ms: A.st.wideMs, edge: hit.edge, edgeAt: hit.edge === 'from' ? p.at : hit.edge === 'to' ? partEnd(p) : 0, part: p && s.parts.length > 1 ? (p.at + partEnd(p)) / 2 : null };
  }
  function moveBy(m, dx) {
    const steps = m.sense !== 'time', by = steps ? m.M.ms(m.x0 + dx) - m.M.ms(m.x0) : dx / m.px, within = steps ? Math.abs(m.M.ms(m.x0 + dx + CATCH_PX) - m.M.ms(m.x0 + dx)) : CATCH_PX / m.px;
    let next = m.edge ? edgeTo(m.take, m.i, m.j, m.edge, snapTo(m.edgeAt + by, marksOf(m.take, { rests: restsFor(m.take) }), within)) : moveStrand(m.take, m.i, catchMove(m.take, m.i, by, m.part, within), m.part);
    if (m.edge && next === m.take && Math.abs(dx) > 2 * CATCH_PX) { // the edge cannot go that way (its wavelet ends there): what it belongs to moves instead, for the rest of this drag
      const moved2 = moveStrand(m.take, m.i, catchMove(m.take, m.i, by, m.part, within), m.part);
      if (moved2 !== m.take) { m.edge = null; next = moved2; }
    }
    if (next === takeNow()) return null;
    // the clip keeps its scale while the strand moves (a take that grows longer would shrink under the finger): what the finger moves lies under the finger
    setTake(next, steps ? { ms: m.ms + laterBy(next) } : { ms: m.ms + laterBy(next), zoom: Math.max(0.25, Math.min(40, m.px / timeline(A.L, next, 0, 1).px)) });
    A.player.show(next, A.st.wideMs);
    return null;
  }
  let moving = null, moveWay = null; // moveWay: what the finger means, decided once at 14 px – across = the strand moves, down = its part goes
  function moveGrabbed(ev) {
    if (!moving && !moveWay && Math.hypot(ev.dx, ev.dy) > 14) moveWay = Math.abs(ev.dy) > 1.5 * Math.abs(ev.dx) ? 'down' : 'across';
    if (moveWay !== 'across') return null;
    moving ??= startMove(A.st.grab, ev.x - ev.dx);
    return moving ? moveBy(moving, ev.dx) : null;
  }
  /** The finger lifted: the take as it lies now is kept and written. */
  function moved() {
    const was = moving; moving = null; moveWay = null;
    if (!was || takeNow() === was.take) return null;
    navigator.vibrate?.(10);
    A.keepLines(); A.take.saveLine();
    return null;
  }
  /** One finger holds a strand's arc, the other moves on the open clip: that strand moves, as long as both are down. */
  let heldMove = null;
  function moveHeld(ev, role) {
    const k = ev.roles[0] === 'button' ? 0 : 1, dx = (ev.now?.[k]?.x ?? ev.at[k].x) - ev.at[k].x;
    if (ev.phase === 'end') { const was = heldMove; heldMove = null; if (was && takeNow() !== was.take) { navigator.vibrate?.(10); A.keepLines(); A.take.saveLine(); } return null; }
    const i = strandFor(role);
    if (i < 0) return null;
    heldMove ??= startMove(i, null);
    return heldMove ? moveBy(heldMove, dx) : null;
  }
  /** Spread past the widest with a strand grabbed: only it is cut at the mark. */
  function cutGrabbed() {
    const take = takeNow(), at = Math.round(A.st.wideMs), next = cutStrand(take, A.st.grab, at); // a whole ms: the mark then stands on the first moment of the part after the cut
    A.dispatch({ type: 'wide', spread: 1 });
    if (next === take) return A.shake('button'); // nothing of it lies there, or too near an edge (< 200 ms)
    navigator.vibrate?.([10, 30, 10]);
    setTake(next, { ms: at, save: true });
    return null;
  }
  /** ↓ on the clip with a strand grabbed: its part at the mark goes; far = what follows in the strand moves up. */
  function dropGrabbed(far) {
    const take = takeNow(), next = dropPart(take, A.st.grab, A.st.wideMs, { close: far });
    if (next === take) return A.shake('button');
    navigator.vibrate?.(far ? [12, 50, 12] : 12);
    setTake(next, { ms: A.st.wideMs + laterBy(next), save: true });
    if (!strandsOf(next).length) return closeWide(); // nothing in time is left of it
    return A.player.show(next, A.st.wideMs);
  }
  /** How many ms 2 × CATCH_PX (14 px) are on the timeline now: an edge that near is the moment meant (17.12.). */
  const nearMs = (take) => (2 * CATCH_PX) / timeline(A.L, take, 0, A.st.wideZoom ?? 1).px;
  /**
   * The takes of my lines learn their dune and their someone from the index (17.12.), where they carry neither yet: the head
   * of their chain says where it was taken (o_) and who took it (@). A take of someone else carries its own (intoLine).
   */
  function learnSenses() {
    let changed = false;
    const lines = A.st.lines.map((l) => {
      let any = false;
      const takes = l.takes.map((t) => {
        if ('dune' in t || 'who' in t) return t;
        const h = A.chainAt?.(t.id)?.head;
        if (!h) return t;
        any = true;
        return { ...t, dune: h.id?.o ?? null, who: h['@'] ?? null };
      });
      if (!any) return l;
      changed = true;
      return { ...l, takes };
    });
    if (!changed) return;
    A.dispatch({ type: 'lines', lines });
    A.keepLines?.();
  }
  /** An arc behind the first tapped: that picture shows from the mark on (the clip closed: from the beginning). Sounds sound together. */
  function frontStrand(i) {
    const take = takeNow(), s = strandsOf(take)[i], at = A.st.wide > 0.5 ? A.st.wideMs : 0;
    if (!s) return null;
    const next = s.kind === 'v' ? frontFrom(take, i, at, nearMs(take)) : take;
    if (next === take) return A.shake('button');
    navigator.vibrate?.(10);
    setTake(next, { save: true });
    return A.player.show(next, at);
  }
  /** The take plays as it is from the mark, at its own speed, with its sound; the mark runs along. */
  function runTrue() {
    const take = takeNow();
    if (!take) return null;
    const from = A.st.wideMs >= lengthOf(take) - 60 ? 0 : A.st.wideMs;
    return A.player.show(take, from, { play: true, onTime: (ms) => { if (A.st.wide > 0.02) A.dispatch({ type: 'wide', spread: A.st.wide, ms }); },
      onEnd: () => { // it ran to its end: the mark stands there (a wavelet may end some ms before the length it names) – in the lines the button is free then, the window shows the camera
        const now = takeNow() ?? take, end = lengthOf(now);
        if (A.st.wide > 0.02) A.dispatch({ type: 'wide', spread: A.st.wide, ms: end });
        if (A.st.full) showLines(now, end);
        A.paint();
      } });
  }
  // ---------- the clip's lines over the whole screen (15.12., lines-full.js) ----------
  /**
   * Every touch while the lines fill the screen. One finger: on a strand's row, begun on a part = that part moves (its
   * edge = the edge; laid by time) · begun beside its parts, on the ruler, the context or the ground = the moment moves ·
   * pushed down on a row = the part under the finger goes, far = what follows closes up · pushed up on a part = its
   * nearer edge soft, as long as the finger goes up beyond 24 px is across (a short push = hard again) · tap on the rows = that moment
   * comes under the mark · tap on the window = it runs as it is, with its sound · a finger drawn across the window = the
   * moment moves · held on a row = that strand grabbed.
   * The arcs round the window do what they do at the clip: tapped = that strand taken from the mark on, beside; held =
   * grabbed; a later picture's piece tapped = it shows from the mark on. A sense tapped = the lines are laid by it.
   * Two fingers: upright, squeezed = the clip again · across on one side of the mark = finer, coarser · across over the
   * mark, spread = parted there: the grabbed strand, else the row under a finger, else every row.
   * Every change of a part by a gesture (16.12., user: „Statt der zusätzlichen Kreise soll alles direkt durch Gesten
   * erstellbar sein“): a part tapped twice = it lies there once more · two fingers on one part (one side of the mark),
   * apart or together = slower, faster – what follows keeps together · two fingers on one part, turned = a picture turns
   * a quarter, a sound grows louder (to the right) or quieter (to the left), like a knob · two fingers on the window = the
   * picture in front smaller, larger, moved with them; turned = it turns a quarter · the window tapped twice = the picture
   * behind beside the one in front, the left one tapped = it is in front from the mark on; tapped twice again = one.
   * The button stays (user 15.12.: „Und Button bleibt damit sharingpoint swarm sich öffnen lässt daraus“), on the mark
   * between the rows and the window; it does what it does on the take's screen: tap = it runs, stops · at the end of all it
   * is free: tap = the next take (taken in the large window; kept, the lines return with the whole line in them) · drawn
   * across = the moment moves, the takes glide through it · ↑ = what it holds is shared (the take, the chosen line) · two
   * fingers spread upright on it = who: sharing points, groups, the swarm · ↓ = the clip again.
   */
  let lineDrag = null, lineScrub = null; // what a finger on the rows does, decided once where and how it began · the measure a moving moment is read by
  /** The window at the moment `ms` of the lines: the take as it is there – at the end of all the button is free and the window shows the camera, as after the last take on the line. */
  const showLines = (take, ms) => (atEnd({ wideMs: ms }, take) ? (A.player.stop(), A.take.liveAgain?.()) : A.player.show(take, ms));
  function lines(ev) {
    const L = A.L, take = takeNow(), r = ev.role ?? '';
    if (!take) return null;
    if (ev.type === 'pinch') return linesPinch(ev, take);
    if (r.startsWith('sense:')) return ev.type === 'tap' ? laidBy(r.slice(6), take) : null;
    if (r === 'window' && ev.type === 'double') { navigator.vibrate?.(8); A.dispatch({ type: 'both' }); return showLines(take, A.st.wideMs); } // tapped twice: both pictures of the moment side by side, and back
    if (r === 'window' && A.st.both && ev.type === 'tap') { // both side by side: the one behind (left) tapped = it is in front from the mark on
      const at = nowOf(take, A.st.wideMs), behindIt = at.vs[1];
      if (!behindIt || ev.x >= L.cx) return A.player.playing ? A.player.pause() : runTrue();
      navigator.vibrate?.(10);
      setTake(frontFrom(take, behindIt.i, A.st.wideMs, nearMs(take)), { save: true });
      return A.player.show(takeNow(), A.st.wideMs);
    }
    if (r === 'strand:v' || r === 'strand:a' || r.startsWith('behind:')) {
      if (ev.type === 'hold') return grab(r);
      if (ev.type !== 'tap') return null;
      if (r.startsWith('behind:')) return frontStrand(Number(r.slice(7)));
      return A.take.addStrand(r.slice(7), { at: A.st.wideMs }) ? null : A.shake('button');
    }
    if (r === 'strand:x') { // the context's arc tapped (16.12., „Neue strands dazu mehrere … :x“): one more :x strand, a row under the context
      if (ev.type !== 'tap') return null;
      const next = addX(take);
      if (next === take) return A.shake('button');
      navigator.vibrate?.(10);
      return setTake(next, { save: true });
    }
    if (r.startsWith('row:xs') || r.startsWith('span:')) return xRow(ev, take, r);
    if (r === 'button') {
      if (ev.type === 'hold') return !filming && atEnd(A.st, take) ? heldButton(ev, takeAfter) : null; // the button free at the end: the next take of the line, as long as held
      if (ev.type === 'tap') return filming ? filmOut(take) : atEnd(A.st, take) ? takeAfter() : A.player.playing ? A.player.pause() : runTrue();
      if (ev.type === 'swipe' && (ev.dir === 'up' || ev.dir === 'down')) {
        lineDrag = null; lineScrub = null;
        A.player.pause();
        if (ev.dir === 'down') { navigator.vibrate?.(8); return A.dispatch({ type: 'full', on: false }); }
        if (ev.far) return filmOut(take); // ↑ far (16.12., „Das ausschreiben in datei … als mp4“): written out as one film, handed to the device
        return up(buttonMeaning(A.st, { type: 'swipe', dir: 'up', far: false })); // what ↑ shares on the take's screen
      }
    }
    if (r === 'window' && ev.type === 'tap') return A.player.playing ? A.player.pause() : runTrue(); // a finger drawn across the window moves the moment, as on the ground
    const row = /^row:\d+$/.test(r) ? Number(r.slice(4)) : null, by = senseOf(A.st, take), zoom = A.st.wideZoom ?? 1;
    if (ev.type === 'hold' && row != null) { navigator.vibrate?.(12); return A.dispatch({ type: 'grab', i: row }); }
    if (ev.type === 'double' && row != null) { // a part tapped twice: it lies there once more, right after itself
      const next = doublePart(take, row, measure(L, take, A.st.wideMs, zoom, by).ms(ev.x));
      if (next === take) return A.shake('button');
      navigator.vibrate?.([10, 40, 10]);
      setTake(next, { save: true });
      return A.player.playing ? null : A.player.show(takeNow(), A.st.wideMs);
    }
    if (ev.type === 'tap') { // the tapped moment comes under the mark
      if (!(row != null || r === 'row:x' || r === 'ruler' || r === 'row:dune' || r === 'row:who' || r === 'row:date')) return null;
      const M = measure(L, take, A.st.wideMs, zoom, by), ms = caughtAt(M, take, M.ms(ev.x));
      A.player.pause(); showLines(take, ms);
      return A.dispatch({ type: 'wide', spread: A.st.wide, ms });
    }
    if (ev.type === 'drag') {
      if (!lineDrag) {
        if (Math.hypot(ev.dx, ev.dy) < 14) return null; // which way it goes is said once
        const down = Math.abs(ev.dy) > 1.5 * Math.abs(ev.dx), x0 = ev.x - ev.dx;
        const M = measure(L, take, A.st.wideMs, zoom, by), hit = row != null ? partUnder(strandsOf(take)[row], M.ms(x0), Math.abs(M.ms(x0 + 2 * CATCH_PX) - M.ms(x0))) : null;
        // pushed up on a part (15.12., „Übergänge“): its nearer edge grows soft, as long in time as the finger goes up beyond SOFT_FREE px
        const up = down && ev.dy < 0, part = row != null ? strandsOf(take)[row].parts[partAt(strandsOf(take)[row], M.ms(x0))] ?? null : null, on = up && Boolean(part);
        // on a sound part (16.12., user: „Auf Ton leiser lauter indem ich in der Spur vertikal hoch runter ziehe“): up and down =
        // louder, quieter – pulled on past silent = it goes · its soft edges by pushing up near an edge (the outer 24 px or 15 %)
        const sound = part && strandsOf(take)[row].kind === 'a' && down, near = part ? Math.min(Math.abs(M.x(part.at) - x0), Math.abs(M.x(part.at + (part.to - part.from) / (part.rate ?? 1)) - x0)) : Infinity;
        const edge = near <= Math.max(24 * (L.k ?? 1), 0.15 * Math.abs(M.x(part?.to ?? 0) - M.x(part?.from ?? 0)));
        lineDrag = sound && !(up && edge) ? { how: 'loud', row, ms: M.ms(x0), base: take, gain: part.gain ?? 1 }
          : on ? { how: 'soft', row, ms: M.ms(x0), x0, M, base: take } : up ? { how: 'none' }
          : down ? { how: 'down', row, ms: M.ms(x0) } : hit && (hit.j >= 0 || hit.edge) ? { how: 'move', row, x0 } : { how: 'scrub' }; // laid by a sense too (17.12.): the move is read through its steps
      }
      if (lineDrag.how === 'soft') {
        const d = lineDrag, len = Math.abs(d.M.ms(d.x0 + Math.max(0, -ev.dy - SOFT_FREE)) - d.M.ms(d.x0)), next = softEdge(d.base, d.row, d.ms, len);
        if (next !== (d.last ?? d.base)) { d.last = next; setTake(next); }
        return null;
      }
      if (lineDrag.how === 'loud') {
        // up: louder without end, every 90 px twice as loud · down: quieter to silent over 90 px, 36 px further = it goes
        const d = lineDrag, up = -ev.dy / (LOUD_PX * (L.k ?? 1)), want = up >= 0 ? d.gain * 2 ** up : d.gain * (1 + up), next = loudPart(d.base, d.row, d.ms, Math.max(0, want));
        d.gone = d.gain * (1 + up) < -GONE_PAST * Math.max(1, d.gain); // pulled this far past silent: it goes when the finger lifts
        A.data.goneRow = d.gone ? d.row : null;
        if (next !== (d.last ?? d.base)) { d.last = next; setTake(next); }
        return d.gone ? A.paint() : null;
      }
      if (lineDrag.how === 'move') { moving ??= startMove(lineDrag.row, lineDrag.x0); return moving ? moveBy(moving, ev.dx) : null; }
      if (lineDrag.how === 'scrub') {
        if (!lineScrub) { lineScrub = measure(L, take, A.st.wideMs, zoom, by); A.player.pause(); }
        const ms = caughtAt(lineScrub, take, lineScrub.ms(L.button.x - ev.dx)); // the rows move under the finger: a finger to the left = later
        showLines(take, ms);
        return A.dispatch({ type: 'wide', spread: A.st.wide, ms });
      }
      return null;
    }
    if (ev.type === 'swipe' || ev.type === 'drag-end') {
      const d = lineDrag; lineDrag = null; lineScrub = null;
      if (d?.how === 'move') return moved();
      if (d?.how === 'loud') {
        A.data.goneRow = null;
        if (d.gone) { const next = dropPart(d.base, d.row, d.ms); if (next !== d.base) { navigator.vibrate?.(12); setTake(next, { ms: A.st.wideMs + laterBy(next), save: true }); return strandsOf(next).length ? A.player.show(takeNow(), A.st.wideMs) : closeWide(); } }
        if (d.last && d.last !== d.base) { navigator.vibrate?.(10); A.keepLines(); A.take.saveLine(); A.player.show(takeNow(), A.st.wideMs); }
        return null;
      }
      if (d?.how === 'soft') { if (d.last && d.last !== d.base) { navigator.vibrate?.(10); A.keepLines(); A.take.saveLine(); A.player.show(takeNow(), Math.min(A.st.wideMs, lengthOf(takeNow()))); } return null; }
      if (d?.how === 'none') return null;
      const down = d?.how === 'down' || (!d && ev.type === 'swipe' && ev.dir === 'down' && Math.abs(ev.dy) > 2 * Math.abs(ev.dx));
      if (!down || moving) { moving = null; moveWay = null; return null; }
      const i = d?.row ?? row;
      if (i == null) return null;
      const at = d?.ms ?? measure(L, take, A.st.wideMs, zoom, by).ms(ev.x - (ev.dx ?? 0)), next = dropPart(take, i, at, { close: Boolean(ev.far) });
      if (next === take) return A.shake('button'); // none of it lies under the finger
      navigator.vibrate?.(ev.far ? [12, 50, 12] : 12);
      setTake(next, { ms: A.st.wideMs + laterBy(next), save: true });
      if (!strandsOf(next).length) return closeWide();
      return A.player.show(takeNow(), A.st.wideMs);
    }
    return null;
  }
  /**
   * A further :x strand's row (16.12., user: „Wie Bereiche … markieren in Video wie in Elan die dann füllen“): drawn across
   * where nothing lies = a span from there to there, then a field to fill it · a span tapped = its field · drawn across on its
   * edge = the edge · pushed down = it goes · tapped where nothing lies = that moment under the mark.
   */
  let xDrag = null;
  function xRow(ev, take, r) {
    const L = A.L, M = measure(L, take, A.st.wideMs, A.st.wideZoom ?? 1, senseOf(A.st, take));
    const [k, j] = r.startsWith('span:') ? r.slice(5).split(':').map(Number) : [Number(r.slice(6)), -1];
    if (ev.type === 'tap') {
      if (j >= 0) return fillSpan(k, j);
      const ms = caughtAt(M, take, M.ms(ev.x)); A.player.pause(); showLines(take, ms);
      return A.dispatch({ type: 'wide', spread: A.st.wide, ms });
    }
    if (ev.type === 'drag') {
      if (!xDrag) {
        if (Math.hypot(ev.dx, ev.dy) < 10) return null;
        const x0 = ev.x - ev.dx, s0 = j >= 0 ? take.xs[k][j] : null, near = s0 ? (Math.abs(M.x(s0.from) - x0) <= 2 * CATCH_PX ? 'from' : Math.abs(M.x(s0.to) - x0) <= 2 * CATCH_PX ? 'to' : null) : null;
        xDrag = Math.abs(ev.dy) > 1.5 * Math.abs(ev.dx) ? { how: 'down', k, j } : near ? { how: 'edge', k, j, side: near, base: take, M } : j < 0 ? { how: 'mark', k, from: M.ms(x0), M } : { how: 'none' };
      }
      const d = xDrag;
      if (d.how === 'mark') { d.to = d.M.ms(ev.x); A.data.spanDraft = { k: d.k, from: d.from, to: d.to }; return A.paint(); }
      if (d.how === 'edge') { const next = spanEdge(d.base, d.k, d.j, d.side, d.M.ms(ev.x)); if (next !== (d.last ?? d.base)) { d.last = next; setTake(next); } }
      return null;
    }
    if (ev.type === 'swipe' || ev.type === 'drag-end') {
      const d = xDrag; xDrag = null; A.data.spanDraft = null;
      if (!d) return null;
      if (d.how === 'down' && d.j >= 0) { navigator.vibrate?.(12); return setTake(spanDrop(take, d.k, d.j), { save: true }); }
      if (d.how === 'edge') { if (d.last) { A.keepLines(); A.take.saveLine(); } return null; }
      if (d.how === 'mark') {
        const made = spanAdd(take, d.k, d.from, ev.x != null ? d.M.ms(ev.x) : d.to ?? d.from); // a swipe tells no x: where the finger last was
        if (made.j < 0) { A.paint(); return A.shake('button'); }
        navigator.vibrate?.(10);
        setTake(made.take, { save: true });
        return fillSpan(d.k, made.j, true);
      }
      return A.paint();
    }
    return null;
  }
  /** A field over span j of strand k: what is written there is the span's (Enter or leaving it); a new span left empty goes again. */
  function fillSpan(k, j, fresh = false) {
    document.querySelector('.span-edit')?.remove();
    const take = takeNow(), box = spanBox(A.L, take, A.st, k, j), s = take?.xs?.[k]?.[j];
    if (!box || !s) return null;
    const el = Object.assign(document.createElement('input'), { className: 'span-edit', value: s.text ?? '', enterKeyHint: 'done' });
    Object.assign(el.style, { left: `${box.x}px`, top: `${box.y + 3}px`, width: `${Math.min(box.w, innerWidth - box.x - 10)}px`, height: `${box.h - 6}px` });
    let done = false;
    const keep = () => {
      if (done) return; done = true;
      const now = takeNow(), text = el.value.trim(); el.remove();
      if (!text && fresh) return setTake(spanDrop(now, k, j), { save: true });
      const next = spanText(now, k, j, text);
      if (next !== now) setTake(next, { save: true });
      return A.paint();
    };
    el.addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Enter') { e.preventDefault(); keep(); } if (e.key === 'Escape') { el.value = s.text ?? ''; keep(); } });
    el.addEventListener('blur', keep);
    for (const t of ['pointerdown', 'touchstart', 'touchmove', 'touchend']) el.addEventListener(t, (e) => e.stopPropagation());
    document.body.append(el);
    el.focus();
    return null;
  }
  /** The moment `ms` of the take, or – no farther than CATCH_PX on the screen – where the mark catches (strands.js marksOf). */
  function caughtAt(M, take, ms) {
    const free = Math.max(0, Math.min(lengthOf(take), ms));
    let best = free, far = CATCH_PX;
    for (const m of marksOf(take, { rests: restsFor(take) })) { const d = Math.abs(M.x(m) - M.x(free)); if (d <= far) { far = d; best = m; } }
    if (best !== free && best !== caught) navigator.vibrate?.(4);
    caught = best !== free ? best : null;
    return best;
  }
  /** A sense tapped: the lines are laid by it – time, or the context when a word of it has a time; dune and who are ahead. */
  function laidBy(sense, take) {
    if (sense === 'time' || stepsOf(take, sense)) { /* by context, by dune, by who (17.12.): as soon as there is something to step by */ navigator.vibrate?.(8); return A.dispatch({ type: 'full', on: true, by: sense === A.st.fullBy && sense !== 'time' ? 'time' : sense }); }
    return A.shake('button');
  }
  /**
   * The clip written out as one film (film.js) while the mark runs through it; then the device's share sheet, or a download.
   * Touched again while it writes = it stops.
   */
  let filming = null;
  async function filmOut(take) {
    if (filming) { filming.abort(); return null; }
    navigator.vibrate?.([10, 40, 10]);
    A.player.pause();
    filming = new AbortController();
    A.data.filming = true; A.paint();
    try {
      const { writeFilm } = await import('./film.js'), { send } = await import('./system-share.js');
      const out = await writeFilm(take, { sourceOf: A.player.sourceOf, soundOf: A.player.soundOf, signal: filming.signal, onTime: (ms) => A.dispatch({ type: 'wide', spread: A.st.wide, ms }) });
      const d = new Date(), two = (n) => String(n).padStart(2, '0');
      const name = `Sign ${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())} ${two(d.getHours())}${two(d.getMinutes())}.${out.ext}`;
      A.data.film = { name, size: out.blob.size, mime: out.mime, ms: out.ms }; // what came out, for a look afterwards
      navigator.vibrate?.(12);
      await send({ title: name, files: [new File([out.blob], name, { type: out.blob.type })] }).catch(() => {});
      const words = take.context || [...new Set((take.words ?? []).map((w) => w.text))].map((w) => `(${w})`).join(' '); // what it shows: the take's context, a line's words
      const kept = await A.take.filmIntoLine?.({ blob: out.blob, ms: out.ms, name, context: words }); // kept as a take of its own too, at the end of the line (17.12.)
      if (kept) A.data.film = { ...A.data.film, take: kept.id };
    } catch (err) {
      if (err?.name !== 'AbortError') { A.data.film = { error: String(err?.message ?? err).slice(0, 200) }; A.shake('button'); }
    } finally { filming = null; A.data.filming = false; A.paint(); }
    return null;
  }
  /** The button free at the end of the clip's lines, tapped: the next take of the line (take-flow.js startAfter). */
  function takeAfter() {
    A.player.pause(); A.similar.dropGuest();
    return A.take.startAfter({ by: A.st.fullBy ?? 'time', zoom: A.st.wideZoom ?? 1, line: Boolean(A.st.wideLine), at: A.st.at, ms: A.st.wideMs });
  }
  /**
   * Two fingers on one part or on the window (16.12.): what they do is said once, at their first clear move – turned
   * (TURN_AT) or apart and together (SCALE_AT). base = the take as it was, every move counts from there.
   */
  const TURN_AT = 20, SCALE_AT = 0.1, KNOB_DEG = 180;
  const LOUD_PX = 90, GONE_PAST = 0.4; // a sound part drawn 90 px down = from as taken to silent · 36 px further = it goes // degrees · ratio · a knob turned this far = from silent to as taken
  let two = null; // { where: 'part' | 'window', base, i, ms, how, part, fit }
  const angleOf = (p) => (Math.atan2(p[1].y - p[0].y, p[1].x - p[0].x) * 180) / Math.PI;
  function twoFingers(ev) {
    const t = two, d = ((angleOf(ev.now) - angleOf(ev.at) + 540) % 360) - 180;
    if (!t.how) {
      if (Math.abs(d) >= TURN_AT) t.how = 'turn';
      else if (Math.abs(ev.scale - 1) >= SCALE_AT) t.how = 'scale';
      else return ev.phase === 'end' ? (two = null) : null;
      navigator.vibrate?.(6); A.player.pause();
    }
    let next = t.last ?? t.base;
    if (t.how === 'turn' && (t.where === 'window' || t.kind === 'v')) next = turnPart(t.base, t.i, t.ms, Math.round(d / 90)); // a quarter for every 90°, snapped at 45°
    else if (t.how === 'turn') next = loudPart(t.base, t.i, t.ms, (t.part.gain ?? 1) * 2 ** (d / KNOB_DEG)); // a sound: a knob, to the right louder – every 180° twice or half as loud, without end
    else if (t.where === 'part') next = stretchPart(t.base, t.i, t.ms, Math.max(MIN_PART_MS, t.len * ev.scale)); // apart = longer, slower
    else { const c0 = { x: (ev.at[0].x + ev.at[1].x) / 2, y: (ev.at[0].y + ev.at[1].y) / 2 }; next = fitPart(t.base, t.i, t.ms, { s: t.fit.s * ev.scale, x: t.fit.x + (ev.centre.x - c0.x) / (2 * A.L.rx), y: t.fit.y + (ev.centre.y - c0.y) / (2 * A.L.ry) }); }
    if (next !== (t.last ?? t.base)) { t.last = next; setTake(next); A.player.show(takeNow(), Math.min(A.st.wideMs, lengthOf(takeNow()))); }
    if (ev.phase === 'end') { two = null; if (t.last && t.last !== t.base) { navigator.vibrate?.(10); A.keepLines(); A.take.saveLine(); } }
    return null;
  }
  const PART_AT = 1.5; // two fingers over the mark spread this far: parted there
  const SOFT_FREE = 24; // a part pushed up this far and less: its edge hard (again); beyond, soft as long in time as the further way is across
  function linesPinch(ev, take) {
    const L = A.L, at = ev.at ?? [], upright = at.length === 2 && Math.abs(at[0].y - at[1].y) > Math.abs(at[0].x - at[1].x);
    if (two) return twoFingers(ev);
    if (at.length === 2 && ev.now && !peeking && zooming == null) {
      const c = { x: (at[0].x + at[1].x) / 2, y: (at[0].y + at[1].y) / 2 }, b = L.button;
      const onButton = (ev.roles ?? []).includes('button') || Math.hypot(c.x - b.x, c.y - b.y) <= 2.2 * b.r;
      if (!onButton && Math.hypot(c.x - L.cx, c.y - L.cy) <= Math.max(L.rx, L.ry) + 24) { // two fingers on the window: the picture in front
        const hit = nowOf(take, A.st.wideMs).v;
        if (hit) { two = { where: 'window', base: take, i: hit.i, ms: A.st.wideMs, kind: 'v', fit: hit.fit ?? { s: 1, x: 0, y: 0 } }; return twoFingers(ev); }
      }
      const rows = (ev.roles ?? []).filter((x) => /^row:\d+$/.test(x ?? ''));
      if (rows.length === 2 && rows[0] === rows[1] && (at[0].x - b.x) * (at[1].x - b.x) > 0) { // both on one part, on one side of the mark
        const i = Number(rows[0].slice(4)), s = strandsOf(take)[i], M = measure(L, take, A.st.wideMs, A.st.wideZoom ?? 1, senseOf(A.st, take));
        const j = partAt(s, M.ms(at[0].x));
        if (j >= 0 && j === partAt(s, M.ms(at[1].x))) { const p = s.parts[j]; two = { where: 'part', base: take, i, ms: p.at + 1, kind: s.kind, part: p, len: (p.to - p.from) / (p.rate ?? 1) }; return twoFingers(ev); }
      }
    }
    if (upright) {
      // spread upright on the button: who – sharing points, groups, the swarm – out of the button, as on the take's screen
      const b = L.button, onIt = (ev.roles ?? []).includes('button') || Math.hypot((at[0].x + at[1].x) / 2 - b.x, (at[0].y + at[1].y) / 2 - b.y) <= 2.2 * b.r;
      if (onIt && ev.scale >= 1) {
        const fly = document.querySelector('#fly');
        if (ev.phase !== 'end') { peeking = true; peek(fly, L, ev.scale); return null; }
        peeking = false;
        const opens = ev.scale > OPEN_AT;
        if (opens) openFrom(document.querySelector('#sharing'), L);
        peekEnd(fly, opens);
        if (!opens) return null;
        A.player.pause();
        return openWho(whoMeaning());
      }
      if (peeking) unpeek();
      // squeezed upright: the clip again
      if (ev.phase !== 'end' || ev.scale > 0.8) return null;
      navigator.vibrate?.(8);
      return A.dispatch({ type: 'full', on: false });
    }
    const oneSide = ev.pad || (at.length === 2 && (at[0].x - L.button.x) * (at[1].x - L.button.x) > 0); // a trackpad's pinch zooms (17.12.)
    if (oneSide || zooming != null) { // finer or coarser: what lies at the mark stays there
      if (ev.phase === 'move') { zooming ??= A.st.wideZoom ?? 1; return A.dispatch({ type: 'wide', spread: A.st.wide, zoom: Math.max(0.25, Math.min(40, zooming * ev.scale)) }); }
      zooming = null;
      return null;
    }
    const rowRole = (ev.roles ?? []).find((x) => /^row:\d+$/.test(x ?? '')), i = A.st.grab ?? (rowRole ? Number(rowRole.slice(4)) : null);
    const far = Math.max(0, Math.min(1, (ev.scale - 1.1) / (PART_AT - 1.1)));
    if (ev.phase === 'move') {
      if (i != null && A.st.grab == null && far > 0) A.dispatch({ type: 'grab', i }); // the row under a finger: grabbed while it parts
      A.data.cut = i == null ? far : 0; A.data.cutRow = i != null ? far : 0;
      return A.paint();
    }
    A.data.cut = 0; A.data.cutRow = 0;
    if (ev.scale < 0.7) { navigator.vibrate?.(6); return A.dispatch({ type: 'wide', spread: A.st.wide, zoom: 1 }); } // squeezed over the mark: the whole clip in sight again
    if (ev.scale < PART_AT) return A.paint();
    const ms = Math.round(A.st.wideMs);
    let next = take;
    for (const k of i != null ? [i] : strandsOf(take).map((_, n) => n)) next = cutStrand(next, k, ms); // every row parts where it lies there; the take stays one
    if (next === take) return A.shake('button'); // nothing lies there, or an edge is nearer than 200 ms
    navigator.vibrate?.([10, 30, 10]);
    setTake(next, { ms, save: true });
    return A.player.show(takeNow(), A.st.wideMs);
  }

  function cut() {
    const n = A.st.lines.length - 1, i = Math.min(A.st.at, count(A.st) - 1);
    if (A.st.wideLine) { // the whole line in the clip (15.12.): the take under the mark parts into two, the clip stays open
      const at = takeAt(A.st.lines[n], Math.round(A.st.wideMs)), cut2 = at.i < 0 ? A.st.lines : cutTakeAt(A.st.lines, n, at.i, at.ms);
      A.dispatch({ type: 'wide', spread: 1 });
      if (cut2 === A.st.lines) return A.shake('button');
      navigator.vibrate?.([10, 30, 10]);
      A.dispatch({ type: 'lines', lines: cut2 });
      A.keepLines(); A.take.saveLine();
      return A.player.show(takeNow(), A.st.wideMs);
    }
    const lines = cutTakeAt(A.st.lines, n, i, A.st.wideMs); // every strand at that moment, free or not (15.12., strands.js)
    if (lines === A.st.lines) { A.shake('button'); return A.dispatch({ type: 'wide', spread: 1 }); } // too near an end (< 200 ms): it stays open
    navigator.vibrate?.([10, 30, 10]);
    const w = wideButton(A.L, 1, takeNow(), A.st.wideMs, A.st.wideZoom ?? 1), mark = A.L.button.x; // the pill parts here into two bubbles (paint.js splitSvg)
    A.data.split = { t0: performance.now(), at: mark, y: w.y, h: w.h, gap0: 2 * BOW * (w.h / 2), left: Math.max(w.h / 2, mark - w.x), right: Math.max(w.h / 2, w.x + w.w - mark) }; // goes on from where the bow stood
    const step = () => { if (!A.data.split) return; if (performance.now() - A.data.split.t0 > 400) { A.data.split = null; A.paint(); return; } A.paint(); requestAnimationFrame(step); };
    requestAnimationFrame(step);
    A.player.stop();
    A.dispatch({ type: 'lines', lines });
    A.dispatch({ type: 'wide', spread: 0 });
    A.keepLines(); A.take.saveLine();
    return A.showAt();
  }
  function join(i, j) {
    const lo = Math.min(i, j);
    if (Math.abs(i - j) !== 1) return A.shake(`take:${i}`);
    navigator.vibrate?.(20);
    A.dispatch({ type: 'lines', lines: joinTakesAt(A.st.lines, A.st.lines.length - 1, lo) });
    A.keepLines(); A.take.saveLine();
    return A.showAt();
  }

  // ---------- the context row ----------
  /** A take further on in the row tapped (26.11., user): it becomes the take now, with its prefixes (context-edit.js toFront). */
  function frontTake(at) {
    const text = toFront(A.st.context, at);
    if (!text || text === A.st.context) return A.shake('context');
    navigator.vibrate?.(6);
    return A.dispatch({ type: 'context', text });
  }
  /** A take of the row pushed down (26.11., user): it goes – of the series, or of the earlier take's own context. */
  function dropTake(at) {
    const text = takeOut(textNow(), at);
    if (text == null) return A.shake('context');
    navigator.vibrate?.([8, 40, 8]);
    setText(text);
    return editing() ? finish() : null;
  }
  /** A word in the take window pulled down (29.11., user): out of the take now – or, an earlier take in the button, out of its own context (a new chain on top, as when it is rewritten). */
  // one's own result shown single, changed with one tap (27.11., user: as few gestures as possible, it is my own take)
  const picked = () => A.data.picked ?? (A.data.entries ?? []).find((x) => x.key === A.st.pick) ?? null;
  const isOwn = (e) => Boolean(e) && (e.sharing ?? []).includes('own');
  const hasStrand = (e, k) => (k === 'v' ? Boolean(e?.at || e?.thumb || e?.pieces) : k === 'x' ? Boolean(e?.words?.length || e?.heard?.length) : k === 'a' ? Boolean(e?.sound) : true);
  /**
   * One's own result shown single (27.11., user): its words tapped = its context written straight away; a missing arc
   * tapped = only that strand recorded, onto it. It comes to the line (as when carried into the take window) and is
   * changed there: the new context or strand = a new line on top of its chain, its wavelets stay (take-flow.js retext,
   * addStrand). kind: 'x' (or none) = its context, 'v' | 'a' = that strand.
   */
  async function changeOwn(e, kind = 'x') {
    if (!e || !(await A.similar.toLine(e.key))) return A.shake('context');
    if (kind === 'v' || kind === 'a') return A.take.addStrand(kind) ? null : A.shake('button');
    return openTyping('context'); // the take in the button is the result now: its own context is written (21.11.)
  }
  /** The words of the result shown single, or of a card, tapped (26.11., user): its context, as written, comes into the take window as the take now. */
  async function wordsOver(card = null) {
    const e = card ?? A.data.picked ?? (A.data.entries ?? []).find((x) => x.key === A.st.pick);
    const text = (await Promise.resolve(A.media.contextTextOf?.(e?.chain)).catch(() => null)) ?? (e?.words ?? []).map((w) => `(${w})`).join(' ');
    if (!text) return A.shake('context');
    navigator.vibrate?.(8);
    return A.dispatch({ type: 'context', text: [text, A.st.context].filter(Boolean).join(' ') });
  }
  /**
   * Zoomed open or pulled up on something = what came before it (27.11., user: the same for the line, the context, the
   * picture, the sound): the row or the context arc = the earlier contexts, the picture arc = the earlier takes with a
   * picture, the sound arc = with sound – one's own takes with that strand, newest first, in Similar's lagoon: the date
   * rail open, the other rails at its edges, bundled by zooming (similar-flow.js earlier). What is typed narrows it;
   * a card's words tapped = into the take; squeezed shut = the earlier ones end. kind: 'x' | 'v' | 'a'
   * Which rail opens (02.12., user: „je nach Metadaten-Auswahl nach Datum oder Anfangsbuchstaben“): the letters when they
   * were chosen last (their rail open, or a letter chosen and no date), else the date, newest first.
   */
  function earlierOf(kind = 'x') {
    const f = A.st.filters, by = f.open === 'initial' || (f.on?.initial && !f.on?.date) ? 'initial' : 'date';
    navigator.vibrate?.(8);
    if (A.st.similar === 'closed' || A.st.similar === 'single') { location.hash = 'many'; A.dispatch({ type: 'similar', level: 'many' }); }
    return A.dispatch({ type: 'filters', filters: { ...f, earlier: kind, value: { ...f.value, bundle: null, cell: null }, group: null, cross: null, open: by, opened: [by], full: null, order: { ...f.order, ...(by === 'date' ? { date: 'new' } : {}) } } });
  }
  const similarByDate = () => earlierOf('x'); // the row pushed up a little, or spread upright (26.11.): its earlier contexts
  /** Where a tap in the row writes: a gap, a take (behind it), a bubble (into it, as its last), the row itself (the end). */
  function caretOf(role) {
    if (role.startsWith('xt:')) return { how: 'after', at: pathOf(role) }; // a take tapped while writing: the caret behind it
    if (role.startsWith('chip:')) { const at = nowAt(textNow()); return at ? { how: 'after', at } : null; } // a word in the window (30.11., user): written into there, the caret behind the take now
    if (role.startsWith('gap:')) { const [, how, path] = role.split(':'); return how === 'end' ? null : { how, at: path ? path.split('.').map(Number) : [] }; }
    if (role.startsWith('bubble:')) { const p = role.slice(7); return p ? { how: 'in', at: p.split('.').map(Number) } : null; }
    return null;
  }
  /** What the row writes into now: the series (the next takes), or – an earlier take in the button – that take's context (21.11.). */
  const editing = () => A.data.edit ?? null;
  const textNow = () => editing()?.text ?? A.st.context;
  function setText(text) { if (editing()) { A.data.edit.text = text; A.paint(); } else A.dispatch({ type: 'context', text }); }
  /**
   * Where in a word the finger came down (06.12., user: „direkt dort landen wo ich tippe … auch in dem Wort variieren“):
   * the letter under it, from the text the browser has there; off the word = its end.
   */
  function tapOffset(ev, word) {
    if (!ev || !word || !globalThis.document) return word?.length ?? 0;
    const pos = document.caretPositionFromPoint?.(ev.x, ev.y), range = pos ? null : document.caretRangeFromPoint?.(ev.x, ev.y);
    const node = pos?.offsetNode ?? range?.startContainer, at = pos?.offset ?? range?.startOffset;
    const chip = node?.nodeType === 3 ? node.parentElement?.closest?.('.chip') : null; // the letters of a chip with the caret among them lie in two pieces (18.12.): counted from the chip's start
    if (chip && Number.isFinite(at)) {
      let before = 0;
      for (const n of chip.childNodes) { if (n === node) break; before += n.textContent?.length ?? 0; }
      const all = chip.textContent ?? '', j = all.indexOf(word);
      if (j >= 0 && before + at >= j && before + at <= j + word.length) return before + at - j;
    }
    const text = node?.nodeType === 3 ? node.textContent ?? '' : '';
    const i = text.indexOf(word);
    return i >= 0 && Number.isFinite(at) && at >= i && at <= i + word.length ? at - i : word.length;
  }
  /** The field holds `word` with the caret at `at` letters: typed on, it is placed back where it came from. */
  function intoField(word, at) {
    say.value = ZW + word; A.data.typing = word;
    say.dataset.sel = String(1 + Math.max(0, Math.min(word.length, at)));
    say.setSelectionRange?.(Number(say.dataset.sel), Number(say.dataset.sel));
  }
  /** The onboarding's field under the finger (18.12.): 'name' | 'own' – the chip says it (paint.js data-slot) –, or null. */
  const slotUnder = (ev) => (ev?.x != null && globalThis.document?.elementFromPoint ? document.elementFromPoint(ev.x, ev.y)?.closest?.('[data-slot]')?.dataset.slot ?? null : null);
  function openTyping(role, ev = null, at = undefined) {
    let o = A.st.onboard;
    A.data.openedAt = performance.now(); // a blur within FRESH_MS of this is the browser's, not mine (app.js)
    // 18.12. (user: „Ich kann auch vorher schon d ändern, wenn ich das leere Feld sehe und drauf tippe“): the field under the
    // finger is the one written – the name, or one's own word d from the moment its field stands in the row
    const slot = o.on ? typingSlot(o, slotUnder(ev)) : null;
    if (o.on && A.st.typing && A.data.slot) {
      if (slot && slot !== A.data.slot) commit(); // the other field tapped: what is written stays in its field, the other one opens
      else { // 18.12. (user: „Möchte auch nachdem ich etwas geschrieben habe erneut in das Feld tippen können“): a tap while the green field is written – the caret goes where the finger came down; nothing is taken over, the word stays in the field
        const word = A.data.typing ?? say.value.replace(ZW, '');
        if (document.activeElement !== say) { if (A.data.touching && A.ios) say.dataset.want = '1'; else say.focus({ preventScroll: true }); }
        intoField(word, tapOffset(ev, word));
        return A.paint();
      }
      o = A.st.onboard;
    }
    A.data.slot = slot;
    if (o.on && !o.dropped && !o.name) A.dispatch({ type: 'onboard', patch: { dropped: true } });
    if (A.st.typing && say.value.replace(ZW, '').trim()) commit(); // a second tap while writing: what is written stays where it was, the caret moves on
    const take = !live(A.st) && !o.on ? A.st.lines.at(-1)?.takes[A.st.at] : null; // an earlier take in the button: its own context is written (21.11.)
    if (take && editing()?.id !== take.id) A.data.edit = { n: A.st.lines.length - 1, i: A.st.at, id: take.id, text: take.context ?? '', was: take.context ?? '' };
    if (!take) A.data.edit = null;
    A.data.join = null; // a tap: the next word is a take of its own
    const open = !take && !A.data.edit && openAt(A.st.context); // a bracket left open in front (26.11.): writing goes on inside it
    A.dispatch({ type: 'caret', at: at !== undefined ? at : caretOf(role) ?? (open ? { how: 'in', at: open } : null) });
    A.dispatch({ type: 'typing', on: true });
    say.value = ZW; A.data.typing = ''; delete say.dataset.sel; // the mark lets an empty field still feel Backspace (Android keyboards send no key there)
    // iOS (13.12., user: „Die Tastatur öffnet sich nicht … erscheint kurz das grüne Chip und wieder weg“): focused at pointerup
    // the keyboard stayed away and the touch's own click took the focus again – during a touch the focus waits for its end
    // (app.js wanted: touchend, click); a key of a keyboard of its own focuses at once
    const wait = A.data.touching && A.ios;
    if (!wait && document.activeElement !== say) say.focus({ preventScroll: true });
    if (document.activeElement !== say) say.dataset.want = '1';
    say.setSelectionRange?.(1, 1);
    // a word tapped (06.12.): it goes into the field, the caret at the letter under the finger – changed there, it comes back
    const mine = slot === 'name' ? o.name : slot === 'own' ? o.own : '';
    if (mine) intoField(mine, mine.length); // onboarding: the name or one's own word is in the field, the caret behind its last letter (18.12., user: „Marker mittig in leerem Feld oder, wenn was darin geschrieben, an letzten Buchstaben“); a tap while it is written moves it (above)
    else if (!o.on && role.startsWith('xt:')) {
      const r = pickUp(textNow(), pathOf(role));
      if (r) { setText(r.text); A.dispatch({ type: 'caret', at: r.caret }); A.data.join = r.join ? r.caret : null; intoField(r.word, tapOffset(ev, r.word)); }
    }
    const keys = A.data.keyBuffer; // letters typed on a keyboard of its own before the field was open (keyed below)
    if (keys) { A.data.keyBuffer = ''; const sel = Number(say.dataset.sel ?? say.value.length); say.value = say.value.slice(0, sel) + keys + say.value.slice(sel); say.dataset.sel = String(sel + keys.length); say.setSelectionRange?.(sel + keys.length, sel + keys.length); say.dispatchEvent(new Event('input')); }
    if (o.on) A.syncOnboard();
  }
  /**
   * A key on a keyboard of its own (13.12., user: „Bei iPadOS oder generell wenn Tastatur soll sobald geschrieben wird in den
   * Context Strand geschrieben werden wo gerade aktiv … wo der Cursor in der Schachtelung im Takefenster oder in similar
   * (Double view)“): a letter typed while nothing is written opens the writing where it last stood – the same bracket,
   * the same point in it, when the context is still as it was then (A.data.lastCaret, app.js); else where a tap on the
   * row writes. The single view shows one of my own takes: its context is written (as a tap on its words). The letter is
   * the first one in the field. → true when the key was taken.
   */
  function keyed(e) {
    if (e.metaKey || e.ctrlKey || e.altKey || e.isComposing || [...(e.key ?? '')].length !== 1) return false; // only a letter, a digit, a sign, a space
    if (A.st.typing || A.st.share || A.st.rec === 'recording' || A.open?.asking) return false;
    e.preventDefault();
    A.data.keyBuffer = (A.data.keyBuffer ?? '') + e.key;
    if (A.st.similar === 'single' && isOwn(picked())) { say.focus({ preventScroll: true }); changeOwn(picked()).then(() => { if (!A.st.typing) { A.data.keyBuffer = ''; say.blur(); } }); return true; } // focused in the key's own moment: after the await the browser may refuse it
    const c = A.data.lastCaret, still = c && !c.edit && c.text === A.st.context && live(A.st) && !A.st.onboard.on;
    openTyping('context', null, still ? c.at : undefined);
    return true;
  }
  /** Backspace with nothing typed (21.11.): the last word before the caret goes. */
  function backspace() {
    if (A.st.onboard.on) return null;
    A.data.join = null;
    if (A.data.open && same(A.data.open, A.st.caret)) { A.data.open = undefined; navigator.vibrate?.(5); return A.paint(); } // the "(" just typed goes again (22.11.)
    const u = unwrapAt(textNow(), A.st.caret); // right after a bracket's "(": the nesting goes, the words stay (22.11., user)
    if (u) { navigator.vibrate?.(8); setText(u.text); return A.dispatch({ type: 'caret', at: u.caret }); }
    const r = removeBefore(textNow(), A.st.caret);
    if (!r) return A.shake('context');
    navigator.vibrate?.(5);
    setText(r.text);
    return A.dispatch({ type: 'caret', at: r.caret });
  }
  /** Typing done: an earlier take's changed context is kept (own take: a new chain on top of it; take-flow.js retext). */
  function finish() {
    if (A.data.open) { const r = nestBetween(textNow(), A.data.open, endOf(A.data.open)); if (r) setText(r.text); } // a "(" without ")": the bracket reaches to the end of where it was opened (22.11.)
    const e = editing();
    A.data.edit = null; A.data.open = undefined; A.data.join = null;
    if (e && e.text !== e.was) return A.take.retext(e);
    return A.paint();
  }
  function commit() {
    const text = say.value.replace(ZW, '').trim();
    say.value = ZW; A.data.typing = '';
    const o = A.st.onboard, slot = o.on ? A.data.slot ?? typingSlot(o) : null; // onboarding: the field that was opened (openTyping)
    if (slot) { // 18.12.: what is written goes into its field – the name, or one's own word d, at any step until its take is kept
      const word = text.replace(/[()]/g, ' ').replace(/\s+/g, ' ').trim(); // brackets are the loom's own signs
      if (slot === 'own') { if (word !== (o.own ?? '')) A.dispatch({ type: 'onboard', patch: { own: word, ownTyped: Boolean(word) } }); return A.syncOnboard(); } // written away to nothing: the free field again
      if (!word) return A.paint(); // a name written away to nothing: it stays as it was
      pocket.set('sign.name', word);
      A.person.label = word;
      A.dispatch({ type: 'onboard', patch: { name: word, dropped: true } });
      return A.syncOnboard();
    }
    if (!text) return A.paint();
    typed(`${text} `); // what is left in the field: a word (or brackets) as if a space ended it
    return A.paint();
  }

  // ---------- writing while typing (22.11., user) ----------
  // A word becomes a chip as soon as a space, "(" or ")" ends it; the caret stands behind it. "(" opens a bracket at once:
  // a pastel bubble from there to the end of where the caret is (paint.js rowHtml, A.data.open), what is typed goes into
  // it; ")" closes it at the caret – also behind a word tapped further on. No "(" waiting: ")" ends the bracket the caret
  // is in there (what follows moves out), in the row the bracket before the caret reaches to here. Words without a
  // bracket typed one after another are one take together (context.js typingForm), in a bracket each word one take.
  const same = (a, b) => (a == null && b == null) || (a != null && b != null && a.how === b.how && (a.at ?? []).join('.') === (b.at ?? []).join('.'));
  /** The field's text → words and brackets placed; → what is still being typed. */
  function typed(value) {
    let v = value;
    for (let m = /[\s()]/.exec(v); m; m = /[\s()]/.exec(v)) {
      const word = v.slice(0, m.index), ch = m[0];
      v = v.slice(m.index + 1);
      if (word) placeWord(word);
      if (ch === '(') openBracket();
      else if (ch === ')') closeBracket();
    }
    return v;
  }
  /** The path of the last element at a level ([] = the row) of the text, or null when it is empty. */
  function lastAt(path) {
    let nodes = [];
    try { nodes = contextTree(textNow()); } catch { return null; }
    for (const i of path) nodes = nodes[i]?.items ?? [];
    return nodes.length ? [...path, nodes.length - 1] : null;
  }
  /** A caret as a dune behind something (or first in its level): what is typed later then stays behind it. */
  function duneOf(c) {
    if (c && c.how !== 'in') return c;
    const path = c?.at ?? [], last = lastAt(path);
    return last ? { how: 'after', at: last } : { how: 'first', at: path };
  }
  /** The end of the level a "(" was opened in (as a caret). */
  function endOf(open) {
    const level = open.how === 'after' ? open.at.slice(0, -1) : open.at;
    return level.length ? { how: 'in', at: level } : null;
  }
  function placeWord(text) {
    const c = A.st.caret, open = A.data.open;
    if (!open && A.data.join && same(A.data.join, c)) { const joined = appendWord(textNow(), c, text); if (joined) { setText(joined); return; } }
    const inBracket = Boolean(open) || (c?.at?.length ?? 0) >= 2 || ((c?.how === 'in' || c?.how === 'first') && (c?.at?.length ?? 0) >= 1); // written into a bubble: each word one take (20.11.)
    const r = insertGesture(textNow(), c?.at ?? null, c?.how ?? 'after', fromField(text, { list: inBracket }));
    setText(r.text);
    const next = { how: 'after', at: r.at };
    A.dispatch({ type: 'caret', at: next }); // the next word goes behind this one
    A.data.join = !inBracket && r.at.length === 1 ? next : null;
  }
  function openBracket() {
    A.data.join = null;
    if (A.data.open) { // a bracket inside the one still open: that one becomes real up to here, the new one opens in it
      const r = nestBetween(textNow(), A.data.open, A.st.caret);
      let tree = [];
      try { tree = contextTree(r?.text ?? ''); } catch { tree = []; }
      let n = { items: tree };
      for (const i of r?.at ?? []) n = n?.items?.[i];
      if (!r || !n?.head) return A.shake('context'); // nothing before it: one take, nothing to open inside
      setText(r.text);
      A.dispatch({ type: 'caret', at: { how: 'in', at: r.at } });
    }
    A.data.open = duneOf(A.st.caret);
    navigator.vibrate?.(6);
    A.dispatch({ type: 'caret', at: A.data.open });
  }
  function closeBracket() {
    A.data.join = null;
    const open = A.data.open;
    if (open) {
      const r = nestBetween(textNow(), open, A.st.caret);
      A.data.open = undefined;
      if (!r) return A.paint(); // nothing between: the "(" goes again
      navigator.vibrate?.(8);
      setText(r.text);
      return A.dispatch({ type: 'caret', at: { how: 'after', at: r.at } });
    }
    const r = closeAt(textNow(), A.st.caret);
    if (!r) return A.shake('context');
    navigator.vibrate?.(8);
    setText(r.text);
    return A.dispatch({ type: 'caret', at: r.caret });
  }

  // ---------- Similar's selection views ----------
  /**
   * The rings with sectors are open (21.11.): a ring tapped = that step of its sense; spread or squeeze over a sector
   * = one step wider or narrower (as everywhere); a tap anywhere else = closed.
   */
  function ranging(ev) {
    const r = ev.role ?? '', f = A.st.filters, range = { ...wideOpen(), ...f.range };
    if (ev.type === 'tap') {
      if (!r.startsWith('range:')) { A.data.ranging = false; return A.paint(); }
      const [, k, i] = r.split(':');
      if (!READY[k]) return A.shake('window'); // picture and sound: when their models are there
      navigator.vibrate?.(6);
      return A.dispatch({ type: 'filters', filters: { ...f, range: { ...range, [k]: Number(i) } } });
    }
    if (ev.type === 'hold' && r.startsWith('range:')) { // held: its own choice instead of a range – which sharing points and persons, a period, dunes, letters
      const zone = { w: 'who', t: 'date', o: 'dune', x: 'initial' }[r.split(':')[1]];
      if (!zone) return null;
      A.data.ranging = false;
      if (zone === 'who') return null; // who only at the button (28.11.)
      return A.dispatch({ type: 'filters', filters: zoomZone(f, zone, 1.2) });
    }
    if (ev.type === 'pinch' && ev.phase === 'end' && Math.abs(Math.log(ev.scale)) > 0.1) {
      const L = A.L, deg = ((Math.atan2(ev.centre.x - L.cx, L.cy - ev.centre.y) * 180) / Math.PI + 360) % 360;
      const k = Object.keys(SECTORS).find((x) => { const [a, b] = SECTORS[x]; return ((deg - a + 360) % 360) < b - a; });
      if (!k || !READY[k]) return null;
      navigator.vibrate?.(6);
      return A.dispatch({ type: 'filters', filters: { ...f, range: stepRange(range, k, ev.scale > 1 ? 1 : -1) } });
    }
    return null;
  }
  /** ↑ on the button, or the button spread upright: the view of who opens to share what the button means. */
  function up(m) {
    const open = () => { A.engine?.show(true); return A.dispatch({ type: 'share', open: true }); };
    switch (m?.do) {
      case 'share': return Promise.resolve(!live(A.st) && A.st.rec === 'idle' ? A.take.shareTake() : null).then(open); // the take in the button: that one (21.11.)
      case 'share-line': return open(); // what is shared: the chosen line (take-flow lastChain)
      case 'share-lagoon': return A.similar.shareLagoon().then(open); // the lagoon chosen: its question, opening as it is seen (21.11., G4c)
      case 'share-element': return A.similar.shareElement().then((r) => (r === 'asked' ? null : open())); // the element shown single; not hers to pass on = a request to the author (pass-flow.js)
      default: return null;
    }
  }
  /** A bundle of the lagoon opened: only what is in it, one step finer. */
  function openBundleAt(i) {
    const c = lagoonNow(), groups = withLantern(bundlesOf(A.data.entries ?? [], c.eff, { near: A.take?.here?.() }) ?? [], c.eff, c.extra), g = groups?.[i];
    if (!g) return null;
    navigator.vibrate?.(6);
    const next = openBundle(c.eff, g.key, g.entries.length === (g.n ?? g.entries.length) ? A.data.entries ?? [] : null); // far takes not here yet: one step, they are counted first
    // a far sharing point's takes of that time (29.11., lantern.js): a month opened into days = its days counted; opened one by one = its first page
    if (c.extra && next.group?.by === 'date') { if (next.group.level >= LADDERS.date.length) A.lantern?.open(g.key); else if (g.key.length === 7) A.lantern?.open(g.key, { count: true }); }
    return A.dispatch({ type: 'filters', filters: next });
  }
  /**
   * The plane of all takes moves (29.11., user: „statt +n weiter scrollen oder mich bewegen wie in einer größeren Ebene“):
   * one finger on the lagoon's ground or across a card (a card drawn up or down still goes into the take), two fingers
   * moved together without spreading (spreading still zooms), while a plane is there (similar-flow.js plane).
   */
  let panFrom = null, panTrack = [], planeGlide = 0;
  function panning(ev) {
    if (!(A.st.similar === 'many' || A.st.similar === 'full') || A.st.share) return false;
    if (panFrom && ['drag', 'drag-end', 'swipe', 'pinch'].includes(ev.type)) return true; // a move that began goes on to its end
    const b = A.L?.similarBox, at = ev.type === 'pinch' ? ev.centre : ev;
    if (!b || !at || at.x < b.x || at.x > b.x + b.w || at.y < b.y || at.y > b.y + b.h || !A.similar.plane?.()) return false;
    if (ev.type === 'pinch') { const c0 = { x: (ev.at[0].x + ev.at[1].x) / 2, y: (ev.at[0].y + ev.at[1].y) / 2 }; return ev.phase === 'move' && Math.abs(Math.log(ev.scale)) < 0.06 && Math.hypot(ev.centre.x - c0.x, ev.centre.y - c0.y) > 12; } // moved together before they spread: a move, not a zoom
    if (ev.type !== 'drag') return false;
    const r = ev.role ?? '';
    return r === 'screen' || r === '' || r === 'plane' || (r.startsWith('card:') && Math.abs(ev.dx) > 1.5 * Math.abs(ev.dy) && Math.abs(ev.dx) > 10);
  }
  function panBy(ev, how) {
    stopGlide();
    const from = ev.type === 'pinch' ? { x: (ev.at[0].x + ev.at[1].x) / 2, y: (ev.at[0].y + ev.at[1].y) / 2 } : null;
    const dx = how === 'pinch' ? ev.centre.x - from.x : ev.dx ?? 0, dy = how === 'pinch' ? ev.centre.y - from.y : ev.dy ?? 0;
    const P = A.similar.plane?.(), now = performance.now();
    if (!panFrom) panFrom = { ...(A.data.pan ?? { x: 0, y: 0 }) };
    const to = { x: panFrom.x + dx, y: panFrom.y + dy };
    panTrack = [...panTrack.filter((p) => now - p.t < GLIDE.window), { ...to, t: now }];
    if (P) A.data.pan = panWithin(to, P.range);
    const ends = ev.type === 'drag-end' || ev.type === 'swipe' || (ev.type === 'pinch' && ev.phase === 'end');
    if (ends) { const a = panTrack[0], z = panTrack.at(-1), dt = z.t - a.t; panFrom = null; panTrack = []; glideOn(dt > 8 ? { x: (z.x - a.x) / dt, y: (z.y - a.y) / dt } : { x: 0, y: 0 }); }
    return A.paint();
  }
  /**
   * Let go while it moves: the plane glides on and slows (29.11., user: „gerne so“ – like a map): the speed of the last
   * 100 ms, × 0.996 per ms (a flick of 1 px/ms glides ≈ 250 px, ≈ 1 s), until it is slower than 0.02 px/ms or its edge
   * stops it; any touch stops it. Then the pictures of what came into sight (seen).
   */
  function glideOn(v) {
    const P = A.similar.plane?.(), raf = globalThis.requestAnimationFrame;
    if (!P || !raf || Math.hypot(v.x, v.y) < GLIDE.least) return A.similar.seen?.();
    let last = performance.now();
    const step = (t) => {
      const dt = Math.min(32, Math.max(0, t - last)); last = t;
      const was = A.data.pan ?? { x: 0, y: 0 }, next = panWithin({ x: was.x + v.x * dt, y: was.y + v.y * dt }, P.range);
      const k = GLIDE.keep ** dt;
      v = { x: next.x === was.x ? 0 : v.x * k, y: next.y === was.y ? 0 : v.y * k }; // at an edge that direction stops
      A.data.pan = next;
      A.paint();
      if (Math.hypot(v.x, v.y) < GLIDE.stop) { planeGlide = 0; return A.similar.seen?.(); }
      planeGlide = raf(step);
    };
    planeGlide = raf(step);
    return null;
  }
  function stopGlide() { if (planeGlide) { globalThis.cancelAnimationFrame?.(planeGlide); planeGlide = 0; A.similar.seen?.(); } }
  /** The lagoon as painted: all takes bundled by date when more than fit (similar-flow.js refresh, similar-zoom.js autoGroup). */
  function lagoonNow() { const c = A.data.lagoon; return c?.of === A.st.filters ? c : { eff: A.st.filters, extra: null }; }
  /**
   * A sense in the row at the top tapped (27.11.): its rail opens (the lagoon one by one, sorted by it); tapped again
   * = closed, as by pushing the rail out or squeezing it. What was chosen stays chosen and stays written in the row.
   */
  function grip(z) { // tapped (10.12., user: „Tippen + kräftiger Zoom am Rand“ – before, 02.12.: only by zooming): A and ▮ open and shut their rail; ◎ shut = the map opens, open = the own position on/off (searched, shown on the map; tapped again = off)
    const f = A.st.filters, open = railsOpen(f).includes(z);
    if (z === 'dune' && open) return toggleHere();
    if (!RAILED.includes(z)) return null;
    navigator.vibrate?.(6);
    return A.dispatch({ type: 'filters', filters: open ? closeZone(f, z) : openRail(f, z) });
  }

  /** The arranged lagoon as it is drawn (similar-arrange.js), to know what a cell, a row or an area holds. */
  function arrangedNow() {
    const L = A.L, c = lagoonNow(), f = c.eff, shapes = A.data.duneMap ?? null;
    return arrange(A.data.entries ?? [], { ...f, lines: strandLines(A.st.strands, A.st.chosenLine != null) }, layoutOf(L.similarBox, f, L.k, shapes, L.bottom).parts.inner, { k: L.k, shapes, near: A.take?.here?.(), turn: A.st.turn3 ?? null, view: A.st.view3 ?? null, linksOf: A.data.graphLinks ?? null, vecOf: A.alike?.vecOf ?? null, soundOf: A.alike?.soundOf ?? null, vectorsAt: (A.motion?.state?.vectors ?? 0) + (A.seen?.state?.vectors ?? 0) + (A.cutsMusic?.state?.music ?? 0), extra: c.extra }); // the same lines as drawn: they pull the nodes (10.12.)
  }
  /** A cell (cell:r:c), a row or column (axis:row:i), an area of the map (area:i) or a small bubble round it (part:i:j) tapped: only what is in it, one by one. */
  function openPart(role) { // not openAt (29.11.): that name is context-edit.js' – since 28.11. this one hid it, and a tap to write threw before the keyboard came
    const arr = arrangedNow(), [kind, a, b] = role.split(':');
    let parts = null;
    if (kind === 'cell' && arr.kind === 'grid') parts = [arr.grid.rows[Number(a)]?.part, arr.grid.cols[Number(b)]?.part];
    if (kind === 'axis' && arr.kind === 'grid') parts = [(a === 'row' ? arr.grid.rows : arr.grid.cols)[Number(b)]?.part];
    if (kind === 'area' && arr.kind === 'map') parts = [[...arr.map.areas, ...(arr.map.none ? [arr.map.none] : [])][Number(a)]?.part];
    if (kind === 'part' && arr.kind === 'map') { const area = arr.map.areas[Number(a)]; parts = [area?.part, area?.parts[Number(b)]?.part]; }
    if (kind === 'node' && arr.kind === 'graph') parts = [arr.graph.nodes[Number(a)]?.part]; // a node of the graph: alike in every sense
    if (!parts?.length || parts.some((p) => !p)) return null;
    navigator.vibrate?.(6);
    return A.dispatch({ type: 'filters', filters: openCell(A.st.filters, parts) });
  }
  /** Held (27.11.): the sense over everything at once, without its rail first (paint-over.js). */
  function gripFull(z) {
    if (z === 'who' || (z === 'dune' && !has('map'))) return null; // only the button (28.11.); no map in this app (1-model/has.js)
    const f = A.st.filters, g = railsOpen(f).includes(z) ? f : openRail(f, z);
    navigator.vibrate?.(10);
    return A.dispatch({ type: 'filters', filters: { ...g, open: z, opened: [...railsOpen(g).filter((x) => x !== z), z], full: z } });
  }
  /**
   * who = the view of the button (28.11., user: one metadata selection, not doubled; sharing point, group, swarm and
   * person are one). meaning 'choose': opened from ◯ in Similar or from the empty button – a tap chooses who Similar
   * looks at (filled). meaning 'share': a take lies in the button – what ↑ does.
   */
  const whoMeaning = () => { // something to share – a take in the button, or a line, a lagoon, an element chosen (what ↑ shares) – else choosing
    const m = buttonMeaning(A.st, { type: 'swipe', dir: 'up', far: false })?.do;
    return m === 'photo-share' || (m === 'share' && (live(A.st) || !count(A.st))) ? 'choose' : 'share';
  };
  function openWho(meaning) {
    navigator.vibrate?.(8);
    if (meaning === 'share') return up(buttonMeaning(A.st, { type: 'swipe', dir: 'up', far: false }));
    A.engine?.show(true, { meaning: 'choose' });
    return A.dispatch({ type: 'share', open: true });
  }
  /**
   * Who on the map (29.11., user: „someones sichtbar, auswählbare swarms anklickbar, verknüpfte Similar-Takes von da, der
   * Zeit, und direkt connection möglich“ · „Round Connection: die Symbole, die um einen someone entstehen“):
   *   a group's bubble   tap = it is chosen at wer (its takes; a group that holds sharing points: theirs too) and its
   *                      someones show round it · tap again = not chosen, closed · held = its swarm in the view of wer
   *   a someone          tap = the ring of her connections round her, again = away · a swipe from her towards a sign =
   *                      that app opens at her (connections.js towards: within 30° of its direction, from 24 px on)
   *   a sign of the ring tap = that app opens at her
   * Nothing here draws over the hexagons: a finger that came down on one of these does not mark areas.
   */
  function onMapWho(ev) {
    const [what, a, b] = (ev.role ?? '').split(':'), marks = A.data.similarLists?.marks ?? [], open = A.data.mapWho ?? null;
    const again = () => { A.similar.refresh?.(); return A.paint(); };
    if (what === 'swarm') {
      const m = marks[Number(a)];
      if (!m) return null;
      if (ev.type === 'hold') return m.api && !Object.keys(m.ways ?? {}).some((h) => h !== 'api') ? A.shake('button') : openSwarm(m.label);
      if (ev.type !== 'tap') return null;
      const isOpen = open && open.label === m.label && open.cell === m.cell, chosen = (A.st.filters.value.sharing ?? []).includes(m.label);
      A.data.mapWho = isOpen ? null : { label: m.label, cell: m.cell, someone: null };
      const own = !m.api || Object.keys(m.ways ?? {}).some((h) => h !== 'api'); // from another system only (via-api.js): no sharing point here to choose – it opens, its counts show
      if (own && (isOpen ? chosen : !m.on)) toggleValue('sharing', m.label); // opened = chosen with it (unless it is chosen already, itself or through a group that holds it); closed = given back
      navigator.vibrate?.(5);
      return again();
    }
    const m = open ? marks.find((x) => x.label === open.label && x.cell === open.cell) : null;
    if (!m) return null;
    if (what === 'someone') {
      const p = m.who[Number(b)], key = p ? p.id ?? p.label : null;
      if (!p) return null;
      if (ev.type === 'tap') { A.data.mapWho = { ...open, someone: open.someone === key ? null : key }; navigator.vibrate?.(5); return again(); }
      if (ev.type === 'swipe') {
        const kinds = (A.engine?.waysFor?.(p) ?? []).map((x) => x.kind), kind = towards(ev.dx ?? 0, ev.dy ?? 0, kinds);
        if (!kind || !A.engine?.reachFor?.(p, kind)) return A.shake('button');
        A.data.mapWho = { ...open, someone: key };
        return again();
      }
      return null;
    }
    if (what === 'way' && ev.type === 'tap') {
      const p = m.who.find((x) => (x.id ?? x.label) === open.someone);
      return p && A.engine?.reachFor?.(p, a) ? null : A.shake('button');
    }
    return null;
  }
  /** A group's swarm from the map (held on its bubble): the view of wer opens at that group – who is in, who waits, and round every someone the ring of her connections. */
  function openSwarm(label) {
    if (!A.engine?.openSwarm?.(label)) return A.shake('button');
    navigator.vibrate?.(10);
    const f = A.st.filters;
    if (f.full) A.dispatch({ type: 'filters', filters: { ...f, full: null } });
    return A.dispatch({ type: 'share', open: true });
  }
  A.chooseWho = (name) => toggleValue('sharing', name); // the engine's tap in that view (sharing-engine.js onChoose)
  A.chooseSwarm = (name, id) => toggleValue(name, id); // a swarm property into the choice or out (18.12.): 'device' – a device's q_, from where an opened take comes
  /**
   * A piece of where a take lands, tapped (18.12., paint.js landsSvg): into the choice for similar like a dune on the map, or
   * out if it was chosen · Similar shut: it opens on that alone (lookInside) · a folder of the tide in the moon's search:
   * out of it or back in. x = "<kind>:<key>", key sp:<name> · tide:<folder> · device:<q_>
   */
  /**
   * A name on who's rail tapped (18.12., paint-similar.js whoRailHtml): the moon's search – a folder, her ID, her device out
   * or back in (similar-flow.js fromTap) · a chosen device out · a sharing point, swarm or someone out of the choice, as a
   * chosen value tapped on the other rails · + (or a fifth that counts the rest) = who opens, to choose more.
   */
  function fromRail(key) {
    const moon = A.similar?.fromTap?.(key);
    if (moon !== undefined) return moon;
    if (key === 'add' || key === 'more') return openWho('choose');
    if (key.startsWith('sp:') || key.startsWith('name:')) return toggleValue('sharing', key.slice(key.indexOf(':') + 1));
    return openWho('choose');
  }
  function landsTap(x) {
    const key = x.slice(x.indexOf(':') + 1), open = A.st.similar !== 'closed';
    if (key.startsWith('tide:')) return A.similar?.fromTap?.(key) ?? null;
    if (key.startsWith('device:')) { toggleValue('device', key.slice(7)); if (!open) { location.hash = 'many'; A.dispatch({ type: 'similar', level: 'many' }); } return null; }
    const name = key.startsWith('sp:') ? key.slice(3) : key;
    return open ? toggleValue('sharing', name) : A.lookInside(name);
  }
  /** A card of that view spread open = what is inside (28.11.): Similar with this sharing point as who, and only it. */
  A.lookInside = (name) => {
    const f = A.st.filters, of = (A.data.similarLists?.reach ?? []).find((x) => x.name === name)?.persons ?? [];
    A.dispatch({ type: 'filters', filters: { ...f, value: { ...f.value, sharing: [name], members: { [name]: of } }, on: { ...f.on, sharing: true }, open: null, full: null } });
    if (A.st.similar === 'closed' || A.st.similar === 'single') { location.hash = 'many'; return A.dispatch({ type: 'similar', level: 'many' }); }
    return null;
  };
  /** Which sense a role on a rail belongs to (the rail itself, its arrow, one of its values). */
  const OUT = { initial: 'left', date: 'right', dune: 'up', who: 'down' };
  function railOf(r) {
    if (r.startsWith('rail:') || r.startsWith('order:')) return r.slice(r.indexOf(':') + 1);
    if (r.startsWith('initial:')) return 'initial';
    if (r.startsWith('period:')) return 'date';
    if (r.startsWith('value:dune:')) return 'dune';
    return null;
  }
  /** The rail goes; what was chosen on it stays chosen (its grip stays filled), the lagoon is no longer bundled by it. */
  function closeRail(z) {
    navigator.vibrate?.(6);
    return A.dispatch({ type: 'filters', filters: closeZone(A.st.filters, z) }); // the others stay open; a second sense becomes the first (28.11.)
  }
  /**
   * A sense over everything (26.11., paint-over.js): taps choose as on its rail; squeeze = back to the rail (the map:
   * one step coarser first, below its coarsest back to the rail); spread on the map = finer; its sign at the edge = back.
   */
  function over(ev) {
    const r = ev.role ?? '', f = A.st.filters, z = f.full, back = () => { navigator.vibrate?.(6); return A.dispatch({ type: 'filters', filters: { ...f, full: null } }); };
    if (ev.type === 'pinch') {
      if (ev.phase !== 'end' || Math.abs(Math.log(ev.scale)) < 0.12) return null;
      if (z === 'dune') { const g = f.group?.by === 'dune' ? f.group.level : 2; if (ev.scale < 1 && g <= 0) return back(); navigator.vibrate?.(6); return A.dispatch({ type: 'filters', filters: { ...zoomZone(f, 'dune', ev.scale), full: 'dune' } }); }
      return ev.scale < 1 ? back() : null;
    }
    if (r.startsWith('initial:') && (ev.type === 'drag' || ev.type === 'drag-end' || ev.type === 'swipe')) return drawLetters(ev); // the rails beside the large map (06.12.): drawn along, as on their rail
    if (r.startsWith('period:') && (ev.type === 'drag' || ev.type === 'drag-end' || ev.type === 'swipe')) return drawSpan(ev);
    if (z === 'dune' && (ev.type === 'drag' || ev.type === 'drag-end' || ev.type === 'swipe')) { drawDunes(ev); return null; } // a finger drawn over the hexagons marks them (29.11.), as on the rail
    if (ev.type !== 'tap') return null;
    if (r === 'full-off') return back();
    if (r.startsWith('grip:')) return r === 'grip:dune' && z === 'dune' ? toggleHere() : null; // the row at the top: tapped opens nothing (02.12.); ◎ on the large map = the own position on/off
    if (r.startsWith('period:')) return period(r.slice(7));
    if (r.startsWith('initial:')) return toggleValue('initial', r.slice(8));
    if (r.startsWith('value:')) { const [, name, id] = r.split(':'); return toggleValue(name, id); }
    return null;
  }
  function toggleValue(name, id) {
    if (name === 'name') name = 'sharing'; // who and sharing point are one (27.11.)
    const f = A.st.filters, now = f.value[name] ?? [], next = now.includes(id) ? now.filter((x) => x !== id) : [...now, id];
    navigator.vibrate?.(5);
    let g = setFilter(f, name, next);
    const lists = A.data.similarLists ?? {}, one = (pick) => Object.fromEntries(next.map((x) => [x, pick(x) ?? []]).filter(([, v]) => v.length));
    if (name === 'sharing') { // a sharing point chosen: its persons with it, so "all of it" holds what they made elsewhere too (abstract, 26.11.)
      const of = Object.fromEntries((lists.reach ?? []).filter((x) => next.includes(x.name)).map((x) => [x.name, x.persons ?? []]));
      const nest = lists.nest ?? {}, inside = Object.fromEntries(next.filter((x) => nest[x]?.length).map((x) => [x, nest[x]])); // a group that holds sharing points (29.11.): what lies at them counts as its own
      const devicesOf = one((x) => lists.devicesOf?.[x] ?? lists.spDevices?.[x]); // someone = all her devices · a sharing point or swarm = the devices that brought takes there (18.12.)
      g = { ...g, value: { ...g.value, members: of, inside, devicesOf } };
    }
    if (name === 'device') g = { ...g, value: { ...g.value, personsOf: one((id) => lists.personsOf?.[id]) } }; // a device = everyone who has access to it, read from whose takes it made (18.12.)
    return A.dispatch({ type: 'filters', filters: { ...g, on: { ...f.on, [name]: next.length > 0 } } }); // chosen = on (21.11.: no sign row to switch it)
  }
  /** The calendar's span: [from, to] in ms, or null = every time. */
  /**
   * A finger drawn along the date's rail (27.11., user: "von oben bis unten kann ich ziehen"): from where it came down
   * to where it is = the span; it shows while it is drawn. The finger came down on what is chosen (29.11., user: „durch
   * Datum scrollen auf der Metadatenauswahl-Leiste, die wir bereits haben“): the chosen period is pushed along with it,
   * as long as it was – the map and the lagoon follow while it moves (similar-zoom.js movedSpan).
   */
  let pushed = null, spanMoved = false; // null = no finger on the rail · false = a span is drawn · [from, to] = the period that was grabbed
  function drawSpan(ev) {
    if (ev.type !== 'drag') { // lifted: what was marked stays – drawn over itself again (pushed and back where it came down) = let go (06.12., user: „wenn ich es wieder markiere die Auswahl wieder entfernt wird“)
      const grabbed = pushed, now = A.st.filters.on.date ? A.st.filters.value.date : null, again = Array.isArray(grabbed) && spanMoved && now && now[0] === grabbed[0] && now[1] === grabbed[1];
      pushed = null; spanMoved = false;
      return again ? setSpan(null) : null;
    }
    const to = roleAt(document.elementFromPoint(ev.x, ev.y)) ?? '';
    if (!to.startsWith('period:')) return null; // off the rail: the last one on it counts
    const from = ev.role.slice(7), now = A.st.filters.on.date ? A.st.filters.value.date : null;
    if (to.slice(7) !== from) spanMoved = true;
    if (pushed === null) { const r = periodRange(from); pushed = now && r && r[0] >= now[0] && r[1] <= now[1] ? now : false; }
    const span = pushed ? movedSpan(pushed, from, to.slice(7)) : spanBetween(from, to.slice(7));
    if (!span || (now && now[0] === span[0] && now[1] === span[1])) return null;
    navigator.vibrate?.(3);
    return setSpan(span);
  }
  /**
   * A finger drawn over the map (29.11., user: „wählen durch drüber wischen statt tippen – wo ich entlang wische,
   * werden automatisch die Sechsecke markiert oder wieder demarkiert“): the first hexagon it meets decides – it was not
   * chosen: every one on the way is chosen; it was: every one on the way is let go. Each hexagon once per stroke. A
   * tap still turns one. → undefined when the stroke met none (then it is an ordinary swipe: the rail pushed out)
   */
  let duneStroke = null; // { to, done: Set }
  /**
   * Two fingers on a map (30.11., user: „Karte soll sich ziehen lassen (zwei Finger), wie auswählen durch drüber
   * streichen“): moved = the map goes with them, spread or squeezed = it grows or shrinks round the middle between them
   * (free: no smallest, no largest, nowhere it stops – 30.11., user: „viel Bewegung frei, keine Limitierungen“); one finger
   * still marks hexagons. While the fingers move only a CSS transform changes; let go = the map is drawn anew at that size
   * and its land is loaded where it lies now. Held on the empty map = fitted again. In space,
   * turned two fingers (> 12°) turn the map round its middle instead.
   * → undefined = not on a map
   */
  /**
   * Held, then drawn over the map (02.12., user: „Halten und drüber wischen auf Bereich soll dieser markiert werden“):
   * every area the finger passes is marked – with takes in it or none – at the map's step (MAP_RES: 3 · 4 · 5); begun on
   * a marked one, they are unmarked. Where a hexagon lies under the finger, that one (it may lie shifted off its true dune);
   * elsewhere the dune under the finger in the view drawn when the finger was held (shownView, kept for the stroke, so
   * the map holds still) → its cell (where.js cellAt, h3 loaded ahead). A pale line follows the finger; let go = all at once.
   * 05.12. (user: „die Sechsecke lagen … entfernt voneinander und ließen sich nicht smooth drüber wischen und auswählen“):
   * the step follows what the eye sees – the finest whose cell is at least 17 px large in this view (dune-map.js resSeen),
   * never finer than the map's own – so the areas marked lie edge on edge; and each shows under the finger at once (its
   * outline in the trail), before the finger lets go.
   */
  let areaStroke = null; // { el, view, rect, ids, to, busy, at, moved, trail, line }
  const onMapRole = (r) => /^(over$|rail:dune$|value:dune:)/.test(r ?? '');
  /**
   * One finger on the empty globe (06.12., user: „Ja die Welt wird zur Kugel“): the earth turns under it – drawn right =
   * what lay left comes to the middle; up and down tilts it (80° at most). Drawn anew once per frame; let go = it stays.
   * → undefined = the map under the finger is flat
   */
  let globeGrab = null; // { id, from: { lon, lat }, R }
  function turnGlobe(ev) {
    if (!globeGrab) {
      const el = mapUnder({ x: ev.x - (ev.dx ?? 0), y: ev.y - (ev.dy ?? 0) }), g = el?.dataset.map ? mapGlobe(el.dataset.map) : null;
      if (!g || ev.type !== 'drag') return undefined;
      globeGrab = { id: el.dataset.map, from: { lon: g.lon, lat: g.lat }, R: g.R, frame: 0 };
    }
    const g = globeGrab, look = A.data.looks?.[g.id] ?? { zoom: 1, dx: 0, dy: 0 };
    A.data.looks = { ...A.data.looks, [g.id]: { ...look, globe: globeTurn(g.from, ev.dx ?? 0, ev.dy ?? 0, g.R) } };
    if (ev.type !== 'drag') { globeGrab = null; return A.paint(); }
    if (!g.frame) g.frame = requestAnimationFrame(() => { g.frame = 0; A.paint(); });
    return null;
  }
  /** Held on a chosen area of a map (06.12.): the rings of nearness from every chosen area (map-wave.js). → the overlay or null */
  function waveHere(ev, el, dir) {
    const r = ev.role ?? '', id = r.startsWith('value:dune:') ? r.slice(11) : null, chosen = A.st.filters.value.dune ?? [];
    if (!id || !chosen.includes(id) || !el?.dataset.map) return null;
    return showWave(el, mapHexes(el.dataset.map), chosen, dir);
  }
  const mapUnder = (p) => document.elementFromPoint(p.x, p.y)?.closest?.('svg.dune-map') ?? null;
  function strokeOn(ev) {
    const el = mapUnder(ev);
    if (!el || el.dataset.map === 'lagoon-map') return null;
    const trail = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    trail.setAttribute('class', 'area-trail'); trail.innerHTML = '<polyline points=""/>';
    document.body.append(trail);
    return { el, view: shownView(el.dataset.map), rect: el.getBoundingClientRect(), ids: [], to: null, busy: Promise.resolve(), at: ev, moved: false, trail, line: trail.firstChild };
  }
  function markArea(ev) {
    const s = areaStroke, v = s?.view, hex = roleAt(document.elementFromPoint(ev.x, ev.y)) ?? '';
    if (!s) return null;
    const line = s.line; line.setAttribute('points', `${line.getAttribute('points')} ${ev.x.toFixed(0)},${ev.y.toFixed(0)}`);
    const fx = (ev.x - s.rect.left) / s.rect.width, fy = (ev.y - s.rect.top) / s.rect.height;
    if (fx < 0 || fx > 1 || fy < 0 || fy > 1 || (!v && !hex.startsWith('value:dune:'))) return null;
    const f0 = A.st.filters, level = f0.group?.by === 'dune' ? f0.group.level : 2;
    const res = v ? resSeen(s.rect.height / Math.max(v.lat1 - v.lat0, 1e-9), 17 * (A.L?.k ?? 1), MAP_RES[Math.max(0, Math.min(2, level))]) : MAP_RES[Math.max(0, Math.min(2, level))];
    const where = import('../5-take/where.js');
    const cell = hex.startsWith('value:dune:') ? Promise.resolve(hex.slice(11)) : where.then((w) => w.cellAt(v.lat1 - fy * (v.lat1 - v.lat0), v.lon0 + fx * (v.lon1 - v.lon0), res));
    s.busy = s.busy.then(() => cell).then(async (id) => {
      if (!id || s.ids.includes(id)) return;
      s.to ??= !(A.st.filters.value.dune ?? []).includes(id);
      s.ids.push(id); navigator.vibrate?.(4);
      if (!v) return;
      const poly = await where.then((w) => w.outlineOf(id)).catch(() => null); // its outline under the finger at once, in the view the stroke holds still
      if (!poly || areaStroke !== s) return;
      const area = document.createElementNS('http://www.w3.org/2000/svg', 'polygon');
      area.setAttribute('class', s.to ? 'on' : 'off');
      area.setAttribute('points', poly.map(([lat, lon]) => `${(s.rect.left + ((lon - v.lon0) / (v.lon1 - v.lon0)) * s.rect.width).toFixed(1)},${(s.rect.top + ((v.lat1 - lat) / (v.lat1 - v.lat0)) * s.rect.height).toFixed(1)}`).join(' '));
      s.trail.insertBefore(area, s.line); // under the finger's way, which stays the one line
    }, () => {});
    return null;
  }
  function strokeOff() {
    const s = areaStroke;
    areaStroke = null;
    s.trail.remove();
    return s.busy.then(() => {
      if (!s.ids.length) return;
      const f = A.st.filters, now = f.value.dune ?? [], next = s.to ? [...new Set([...now, ...s.ids])] : now.filter((x) => !s.ids.includes(x));
      A.dispatch({ type: 'filters', filters: { ...setFilter(f, 'dune', next), on: { ...f.on, dune: next.length > 0 } } });
    });
  }
  /** The own position on the map on/off (29.11.; 02.12.: by tapping ◎ while its map is shown), kept in the settings. */
  function toggleHere() {
    A.settings.showHere = A.settings.showHere === false; A.keepSettings(); navigator.vibrate?.(6);
    if (A.settings.showHere) Promise.resolve(A.take?.hereAgain?.()).then(() => { A.similar?.refresh(); A.paint(); requestAnimationFrame(() => requestAnimationFrame(centreOnHere)); }, () => {});
    return A.paint();
  }
  /** The own position in the middle of every map shown (02.12., user: „Location automatisch gesucht und gefunden und auf der Karte angezeigt“): only moved, its size kept. */
  function centreOnHere() {
    const p = A.take?.herePoint?.();
    if (!p) return;
    for (const el of document.querySelectorAll('svg.dune-map')) {
      const id = el.dataset.map, v = shownView(id);
      if (!v || id === 'lagoon-map') continue;
      const W = el.viewBox.baseVal.width, H = el.viewBox.baseVal.height, look = A.data.looks?.[id] ?? { zoom: 1, dx: 0, dy: 0 };
      const x = ((p.lon - v.lon0) / (v.lon1 - v.lon0)) * W, y = ((v.lat1 - p.lat) / (v.lat1 - v.lat0)) * H;
      A.data.looks = { ...A.data.looks, [id]: { zoom: look.zoom, dx: Math.round(look.dx + W / 2 - x), dy: Math.round(look.dy + H / 2 - y) } };
      A.similar.landFor?.(id);
    }
    A.paint();
  }
  let mapGrab = null; // { id, el, rect, base, c0, twist }
  /**
   * The large map, two fingers upright at its left or right edge (06.12., user: „In der Vollbild soll es möglich sein
   * … dass ich links und rechts durch aufspreizen noch die Leisten für Datum und Anfangsbuchstaben öffnen und schließen
   * kann“): left = the letters, right = the date – as at the outer edge of Similar (02.12.): spread = open, finer;
   * squeezed = coarser, far (below 50 % in one go) = shut. The edge = the outer 48 px of the screen, decided where the
   * fingers came down. → undefined = not such a pinch
   */
  let edgePinch = null; // null = not decided · false = not at an edge · 'initial' | 'date'
  function fullEdge(ev) {
    if (A.st.filters.full !== 'dune' || !railsOpen(A.st.filters).includes('dune')) { edgePinch = null; return undefined; }
    if (edgePinch === null && !mapGrab) edgePinch = edgeOf(ev.at, innerWidth, A.L?.k ?? 1) ?? false;
    const side = edgePinch;
    if (ev.phase === 'end') edgePinch = null;
    if (!side) return undefined;
    if (ev.phase !== 'end') return null;
    const f = A.st.filters;
    if (ev.scale > 1 + LIGHT || (ev.scale < 1 - LIGHT && railsOpen(f).includes(side))) { navigator.vibrate?.(6); return A.dispatch({ type: 'filters', filters: { ...passSingle(zoomZone(f, side, ev.scale), f, A.data.entries ?? []), full: 'dune' } }); }
    return null;
  }
  function mapPinch(ev) {
    if (!mapGrab) {
      const c = { x: (ev.at[0].x + ev.at[1].x) / 2, y: (ev.at[0].y + ev.at[1].y) / 2 }, el = document.elementFromPoint(c.x, c.y)?.closest?.('svg.dune-map');
      if (!el?.dataset.map || el.dataset.map === 'lagoon-map') return undefined;
      const rect = el.getBoundingClientRect(), base = A.data.looks?.[el.dataset.map] ?? { zoom: 1, dx: 0, dy: 0 };
      mapGrab = { id: el.dataset.map, el, rect, base, c0: { x: (c.x - rect.left) * (el.viewBox.baseVal.width / rect.width || 1), y: (c.y - rect.top) * (el.viewBox.baseVal.height / rect.height || 1) }, space: A.st.space?.on && el.dataset.map === 'over-map' ? { turn: A.st.space.turn ?? 0 } : null };
    }
    const g = mapGrab, twist = twistOf(ev.at, ev.now);
    if (g.space && (g.turning || Math.abs(twist) > 12)) { // in space: turned round its middle
      g.turning = true;
      A.st.space = { ...A.st.space, turn: g.space.turn + twist };
      const plane = document.querySelector('.map-plane');
      if (plane) plane.style.transform = `rotateX(${A.st.space.tilt ?? SPACE.tilt}deg) rotateZ(${A.st.space.turn}deg)`;
      if (ev.phase === 'end') { const id = mapGrab.id; mapGrab = null; A.paint(); requestAnimationFrame(() => requestAnimationFrame(() => A.similar.landFor?.(id))); }
      return null;
    }
    if (ev.phase !== 'end' && (ev.scale < MAP_SHUT || (g.id === 'rail-map' && ev.scale > 1 / SHUT))) { // one squeeze below 75 % = closed, one spread past 133 % on the rail = large (02.12., user: „mehrfach bis 75 % verkleinern, einmal mehr – dann schließt“); less = the map zooms, as often as wanted
      g.el.style.transform = ''; mapGrab = null; shutByPinch = true; navigator.vibrate?.(8);
      const f = A.st.filters;
      if (ev.scale > 1) return gripFull('dune');
      return g.id === 'rail-map' ? closeRail('dune') : A.dispatch({ type: 'filters', filters: { ...f, full: null } });
    }
    const sx = g.el.viewBox.baseVal.width / g.rect.width || 1, cNow = { x: (ev.centre.x - g.rect.left) * sx, y: (ev.centre.y - g.rect.top) * sx };
    const zoom = g.base.zoom * ev.scale, s = zoom / g.base.zoom; // free (30.11., user: „viel Bewegung frei, keine Limitierungen“): as large or as small as the fingers make it
    if (ev.phase !== 'end') {
      g.el.style.transformOrigin = '0 0';
      g.el.style.transform = `translate(${((cNow.x - s * g.c0.x) / sx).toFixed(1)}px, ${((cNow.y - s * g.c0.y) / sx).toFixed(1)}px) scale(${s.toFixed(3)})`;
      // the land loads while the map moves (10.12., user): every 250 ms the view the fingers show now, half as much again round it
      if (!g.landAt || performance.now() - g.landAt > 250) {
        g.landAt = performance.now();
        const W = g.el.viewBox.baseVal.width, H = g.el.viewBox.baseVal.height, tx = cNow.x - s * g.c0.x, ty = cNow.y - s * g.c0.y;
        A.similar.landFor?.(g.id, (v) => {
          const x0 = -tx / s / W, x1 = (W - tx) / s / W, y0 = -ty / s / H, y1 = (H - ty) / s / H, dl = v.lon1 - v.lon0, dt = v.lat1 - v.lat0, mx = (x1 - x0) / 2, my = (y1 - y0) / 2;
          return { lon0: v.lon0 + (x0 - mx) * dl, lon1: v.lon0 + (x1 + mx) * dl, lat1: v.lat1 - (y0 - my) * dt, lat0: v.lat1 - (y1 + my) * dt };
        });
      }
      return null;
    }
    const C = { x: g.el.viewBox.baseVal.width / 2, y: g.el.viewBox.baseVal.height / 2 };
    const look = { zoom, dx: Math.round(cNow.x - C.x + s * (C.x + g.base.dx - g.c0.x)), dy: Math.round(cNow.y - C.y + s * (C.y + g.base.dy - g.c0.y)) };
    A.data.looks = { ...(A.data.looks ?? {}), [g.id]: look };
    requestAnimationFrame(() => requestAnimationFrame(() => A.similar.landFor?.(g.id))); // the land where the map lies now – after it is drawn there (02.12.: read before, it loaded the old view: cards missing round it)
    g.el.style.transform = '';
    mapGrab = null;
    navigator.vibrate?.(4);
    A.paint();
    return null; // handled: not also a step of the map's level (until 02.12. A.paint()'s undefined let the pinch fall through to over(), each zoom changed the level too)
  }

  /** In space, one finger on the empty map: across = turned (½° per px), up and down = tilted (0.4° per px, no end). Only a CSS transform while it moves. */
  let spaceFrom = null;
  function spaceTurn(ev) {
    spaceFrom ??= { tilt: A.st.space.tilt ?? SPACE.tilt, turn: A.st.space.turn ?? 0 };
    A.st.space = { ...A.st.space, turn: spaceFrom.turn + (ev.dx ?? 0) * 0.5, tilt: spaceFrom.tilt - (ev.dy ?? 0) * 0.4 }; // free: turned and tilted as far as the finger goes (30.11.)
    const plane = document.querySelector('.map-plane');
    if (plane) plane.style.transform = `rotateX(${A.st.space.tilt}deg) rotateZ(${A.st.space.turn}deg)`;
    if (ev.type !== 'drag') { spaceFrom = null; return A.paint(); }
    return null;
  }
  /**
   * The lagoon of likeness (04.12., similar-lagoon.js; user: „Wolkenansicht entwickeln vollständig“ – chosen: zoom in the
   * lagoon · hold, then draw round · three dimensions):
   *   spread / squeeze in the lagoon = it zooms round the fingers' middle, 1 … ZOOM_MAX; squeezed further at 1 = Similar
   *     closes as before · at the edges, on a rail, a bundle or a cell = as before (the rails and their steps)
   *   two fingers moved together = it turns: across = round the upright axis, up and down = round the lying one
   *   held on its ground, then swiped over = the takes under the finger are marked; the first one met decides: unmarked =
   *     marking, marked = unmarking (as on the map: hold, then swipe)
   */
  let lagoonFrom = null, lasso = null, lassoTo = null;
  const lagoonHere = (ev) => { const C = (A.st.similar === 'many' || A.st.similar === 'full') ? A.similar.plane?.() : null, b = C?.lagoon ? C.box : null, at = ev.type === 'pinch' ? ev.centre : ev; return Boolean(b && at && at.x >= b.x && at.x <= b.x + b.w && at.y >= b.y && at.y <= b.y + b.h); };
  function lagoonZoom(ev, a, b) {
    if (!lagoonFrom && !lagoonHere(ev)) return undefined;
    const L = A.L, C = A.similar.plane?.();
    if (!C?.lagoon) { lagoonFrom = null; return undefined; }
    if (!lagoonFrom && ([a, b].some((x) => /^(bundle:|card:|cell:|area:|part:|rail:|value:|period:|initial:)/.test(x ?? '')) || zoneOf(L.similarBox, ev.centre, L.k))) return undefined; // the rails and what is held keep their zoom
    const view = A.data.lagoonView ?? { zoom: 1, yaw: 0, pitch: 0 };
    lagoonFrom ??= { zoom: view.zoom ?? 1, pan: { ...(A.data.pan ?? { x: 0, y: 0 }) } };
    const z0 = lagoonFrom.zoom, z = Math.max(1, Math.min(ZOOM_MAX, z0 * ev.scale)), twist = twistOf(ev.at, ev.now);
    if (!lagoonFrom.yaw0 && Math.abs(twist) >= TWIST) lagoonFrom.yaw0 = { yaw: view.yaw ?? 0 }; // turned round each other: from now on the lagoon turns with them (04.12.)
    if (ev.phase === 'end') {
      const closing = z0 <= 1.001 && ev.scale < 0.88; // squeezed further when it is whole: Similar closes, as before
      lagoonFrom = null;
      if (closing) return undefined;
      A.similar.seen?.(); navigator.vibrate?.(4);
      return A.paint();
    }
    const c = ev.centre, mid = { x: C.box.x + C.box.w / 2, y: C.box.y + C.box.h / 2 }, f = z / z0; // the point under the fingers stays under them
    A.data.lagoonView = lagoonFrom.yaw0 ? { ...twisted(view, lagoonFrom.yaw0.yaw, twist), zoom: z } : { ...view, zoom: z };
    const next = A.similar.plane?.();
    A.data.pan = panWithin({ x: (c.x - mid.x) * (1 - f) + lagoonFrom.pan.x * f, y: (c.y - mid.y) * (1 - f) + lagoonFrom.pan.y * f }, next?.range ?? C.range);
    return A.paint();
  }
  /** The takes under the finger between two points marked (or unmarked, as the first one met decided). */
  function brushOver(from, to) {
    const C = A.similar.plane?.();
    if (!C?.lagoon) return;
    A.data.marked ??= new Set();
    for (const i of underStroke(C, panWithin(A.data.pan, C.range), from, to, BRUSH * (A.L?.k ?? 1))) {
      const key = A.data.entries?.[i]?.key;
      if (!key) continue;
      lassoTo ??= !A.data.marked.has(key);
      if (A.data.marked.has(key) !== lassoTo) { if (lassoTo) A.data.marked.add(key); else A.data.marked.delete(key); navigator.vibrate?.(3); }
    }
  }
  function drawLasso(ev) {
    if (ev.type === 'tap') { lasso = null; lassoTo = null; A.data.lasso = null; return A.paint(); }
    if (Number.isFinite(ev.x) && Number.isFinite(ev.y)) { const last = lasso.at(-1), now = { x: ev.x, y: ev.y }; brushOver(last, now); lasso.push(now); }
    if (ev.type === 'drag') { A.data.lasso = lasso; return A.paint(); }
    lasso = null; lassoTo = null; A.data.lasso = null; // lifted: what was marked stays
    return A.paint();
  }

  /**
   * Results marked by a finger drawn over them in the lagoon (30.11.): the first one met decides – unmarked = marking,
   * marked = unmarking – as on the map; grey behind them; carried, they go together. Similar closed = none marked.
   */
  let cardStroke = null, markTo = null;
  function markCards(ev) {
    const role = Number.isFinite(ev.x) && Number.isFinite(ev.y) ? roleAt(document.elementFromPoint(ev.x, ev.y)) ?? '' : '', e = role.startsWith('card:') ? A.data.entries?.[Number(role.slice(5))] : null; // a lifted finger has no point
    const first = ev.role?.startsWith('card:') ? A.data.entries?.[Number(ev.role.slice(5))] : null;
    A.data.marked ??= new Set();
    if (markTo == null && first) { markTo = !A.data.marked.has(first.key); if (markTo) A.data.marked.add(first.key); else A.data.marked.delete(first.key); }
    if (e && markTo != null && A.data.marked.has(e.key) !== markTo) { if (markTo) A.data.marked.add(e.key); else A.data.marked.delete(e.key); navigator.vibrate?.(4); }
    if (ev.type !== 'drag') markTo = null;
    return A.paint();
  }
  /** The hexagon whose middle lies nearest to the finger, at most 1.3 × its own reach away (≥ 22 px) → its role or ''. */
  function hexNear(ev) {
    let best = '', far = Infinity;
    for (const g of mapUnder(ev)?.querySelectorAll('[data-role^="value:dune:"]') ?? []) {
      const r = g.getBoundingClientRect(), d = Math.hypot(ev.x - (r.left + r.width / 2), ev.y - (r.top + r.height / 2));
      if (d < far && d <= Math.max(22, 0.65 * Math.max(r.width, r.height))) { far = d; best = g.dataset.role; }
    }
    return best;
  }
  function drawDunes(ev) {
    if (ev.type !== 'drag') { // lifted: what was marked stays – pushed and back on the hexagon it came down on = let go (06.12.)
      const had = duneStroke; duneStroke = null;
      if (had?.push && had.moved && had.last === had.from) { navigator.vibrate?.(6); const f = A.st.filters; return A.dispatch({ type: 'filters', filters: { ...setFilter(f, 'dune', []), on: { ...f.on, dune: false } } }); }
      return had?.done.size || had?.push ? null : undefined;
    }
    const under = roleAt(document.elementFromPoint(ev.x, ev.y)) ?? '', at = under.startsWith('value:dune:') ? under : hexNear(ev); // beside a hexagon or between two (05.12.): the one whose middle the finger is nearest to, within a hexagon's reach – a stroke begins and goes on smoothly
    const met = [...(!duneStroke && (ev.role ?? '').startsWith('value:dune:') ? [ev.role] : []), ...(at.startsWith('value:dune:') ? [at] : [])].map((r) => r.slice(11)); // the hexagon the finger came down on counts, even when it has left it already
    if (!met.length) return duneStroke ? null : undefined;
    const f = A.st.filters, now = f.value.dune ?? [];
    // came down on what is chosen (06.12., user: „einen Bereich markieren und dann diesen über … Karte bewegen und in Echtzeit sehen“):
    // the whole choice goes with the finger, hexagon by hexagon (where.js shiftedNow); h3 not loaded yet = as before
    if (!duneStroke && now.includes(met[0]) && now.length) duneStroke = { push: { base: [...now] }, from: met[0], last: met[0], moved: false, to: false, done: new Set() };
    if (duneStroke?.push) {
      const here = met.at(-1);
      if (here === duneStroke.last) return null;
      duneStroke.last = here; duneStroke.moved = true;
      const next = shiftedNow(duneStroke.push.base, duneStroke.from, here);
      if (!next) { duneStroke.push = null; } else { navigator.vibrate?.(3); return A.dispatch({ type: 'filters', filters: { ...setFilter(f, 'dune', next), on: { ...f.on, dune: next.length > 0 } } }); }
    }
    duneStroke ??= { to: !now.includes(met[0]), done: new Set() };
    let next = now;
    for (const id of met) { if (duneStroke.done.has(id)) continue; duneStroke.done.add(id); if (next.includes(id) !== duneStroke.to) next = duneStroke.to ? [...next, id] : next.filter((x) => x !== id); }
    if (next === now) return null;
    navigator.vibrate?.(4);
    return A.dispatch({ type: 'filters', filters: { ...setFilter(f, 'dune', next), on: { ...f.on, dune: next.length > 0 } } });
  }
  /**
   * A finger drawn along the letters' rail (28.11., as on the date's): from where it came down to where it is = those
   * letters. Came down on what is chosen (06.12., user: „einen Bereich markieren und dann diesen über Leiste … bewegen …
   * in Echtzeit“) = the run is pushed along, as long as it was; pushed and back where it came down = let go.
   */
  let lettersGrab = null; // null = no finger · { base, moved } while it is down
  function drawLetters(ev) {
    if (ev.type !== 'drag') {
      const g = lettersGrab, f = A.st.filters, now = f.value.initial ?? [];
      lettersGrab = null;
      if (g?.base && g.moved && now.length === g.base.length && now.every((x) => g.base.includes(x))) { navigator.vibrate?.(6); return A.dispatch({ type: 'filters', filters: { ...setFilter(f, 'initial', []), on: { ...f.on, initial: false } } }); }
      return null;
    }
    const to = roleAt(document.elementFromPoint(ev.x, ev.y)) ?? '';
    if (!to.startsWith('initial:')) return null; // a pale letter or off the rail: the last one counts
    const keys = [...document.querySelectorAll('.rail [data-role^="initial:"]')].map((el) => el.dataset.role.slice(8));
    const a = keys.indexOf(ev.role.slice(8)), b = keys.indexOf(to.slice(8)), f = A.st.filters, now = f.value.initial ?? [];
    if (a < 0 || b < 0) return null;
    lettersGrab ??= { base: now.includes(ev.role.slice(8)) ? [...now] : null, moved: false };
    if (b !== a) lettersGrab.moved = true;
    const pick = (lettersGrab.base && movedLetters(keys, lettersGrab.base, ev.role.slice(8), to.slice(8))) || keys.slice(Math.min(a, b), Math.max(a, b) + 1);
    if (pick.length === now.length && pick.every((x) => now.includes(x))) return null;
    navigator.vibrate?.(3);
    return A.dispatch({ type: 'filters', filters: { ...setFilter(f, 'initial', pick), on: { ...f.on, initial: true } } });
  }
  function setSpan(span) {
    const f = A.st.filters;
    return A.dispatch({ type: 'filters', filters: { ...setFilter(f, 'date', span), on: { ...f.on, date: Boolean(span) } } });
  }
  /**
   * A value of the calendar tapped (26.11.): nothing chosen = only that · the one that is chosen = all again · one
   * outside what is chosen = from … to (the span grows to it) · one inside a span = only that. No dragging: a finger
   * along the rail scrolls it, a long calendar needs that.
   */
  function period(key) {
    const r = periodRange(key), now = A.st.filters.on.date ? A.st.filters.value.date : null;
    if (!r) return null;
    navigator.vibrate?.(5);
    if (!now) return setSpan(r);
    if (now[0] === r[0] && now[1] === r[1]) return setSpan(null);
    if (r[0] >= now[0] && r[1] <= now[1]) return setSpan(r);
    return setSpan([Math.min(now[0], r[0]), Math.max(now[1], r[1])]);
  }

  // ---------- the picture ----------
  async function flip() {
    facing = facing === 'user' ? 'environment' : 'user';
    const fresh = await flipPicture(A.take.camera, facing).then((x) => mainLens(x, facing)).catch(() => null);
    if (fresh) { document.querySelector('#live').srcObject = fresh; A.take.setCamera?.(fresh, facing); } // the side is remembered: opened anew after being away, it is this one
  }
  function focusHere(ev) {
    const box = document.querySelector('#window').getBoundingClientRect();
    if (A.take.camera) focusAt(A.take.camera, (ev.x - box.left) / box.width, (ev.y - box.top) / box.height).catch(() => {});
  }

  // ---------- the sharing menu: the engine's roles ----------
  let heldSelf = false; // my circle held before it is carried: all stored too
  /** ↑ from my circle that does not head for the hello bubble (05.12., user): ≥ 24 px up, more up than sideways, and
   *  either no hello bubble shown or the way points ≥ 25° beside it. → true = the paper rises instead of a line */
  function rises(x0, y0, dx, dy) {
    if (dy > -24 || Math.abs(dy) < Math.abs(dx)) return false;
    const h = document.querySelector('#sharing-html .way-bubble.hello')?.getBoundingClientRect();
    if (!h) return true;
    const a = Math.atan2(dy, dx), b = Math.atan2(h.top + h.height / 2 - y0, h.left + h.width / 2 - x0);
    return Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b))) > (25 * Math.PI) / 180;
  }
  /** The circle lifts (look.css .rise, 0.32 s), then the emergency sheet opens from it (sharing-engine.js ↑ on my own = emergency). */
  function paperRises() {
    A.data.rise = true; A.paintSharing(); navigator.vibrate?.(12);
    setTimeout(() => { A.data.rise = false; A.engine?.handlers?.down(fake('sp:0')); A.engine?.handlers?.swipe('up'); A.paintSharing(); }, 320);
    return null;
  }
  /** My own circle and the start check (09.12., user: „keine Einstellungen … smooth über Gesten“, open-ask.js): ↓ = Sign
   *  closes now, the veil falls over the window – when nothing is asked yet, the chips come instead; ← or → = the chips
   *  above my circle: device · gestures · thoughts, lit when on, a tap turns one · „zu“ · the password of my account, once
   *  one came with a join (01.01., share-login.js). */
  async function openOwn(dir) {
    if (!A.open) return null;
    if (dir === 'down' && (await A.open.lock())) { navigator.vibrate?.(10); return A.engine?.show(false); } // a tap on the veil asks (WebAuthn wants a touch first)
    const c = document.querySelector('[data-role="sp:0"]')?.getBoundingClientRect();
    const { openChips } = await import('./open-ask.js'), login = await A.engine?.login?.().catch(() => null);
    return openChips(A.open, { at: c ? { x: c.left + c.width / 2, y: c.top } : { x: innerWidth / 2, y: innerHeight / 2 }, say: A.t, more: login ? [{ label: A.t('login.password'), go: login }] : [] });
  }
  /** A touch on the letters' or the date's rail while the sharing menu lies open (13.12.): the rails stay beside it, left and right (app.js shareRails). */
  function onShareRail(ev) {
    const rails = railsOpen(A.st.filters), roles = [ev.role, ...(ev.roles ?? [])].filter(Boolean);
    return Boolean(A.L?.similarBox) && roles.some((x) => (/^(initial:|order:initial$|grip:initial$)/.test(x) && rails.includes('initial')) || (/^(period:|order:date$|grip:date$)/.test(x) && rails.includes('date'))) && !roles.some((x) => /^(sp:|card|hello|join|swarm:|way|dev:|add:)/.test(x));
  }
  /**
   * ↓ on a card of the sharing menu (13.12., user: „löschen aus sharingpoint? animation“): a copy of the card drops away
   * and fades (≈ 0.28 s; far: further) over the menu while the menu redraws without it – what goes is seen going.
   */
  function dropAway(role, far = false) {
    const el = document.querySelector(`#sharing-html [data-role="${CSS.escape(role)}"]`), fly = document.querySelector('#fly');
    if (!el || !fly || matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
    const r = el.getBoundingClientRect(), ghost = el.cloneNode(true);
    ghost.removeAttribute('data-role'); ghost.querySelectorAll('[data-role]').forEach((x) => x.removeAttribute('data-role'));
    Object.assign(ghost.style, { position: 'fixed', left: `${r.left}px`, top: `${r.top}px`, width: `${r.width}px`, height: `${r.height}px`, margin: '0', pointerEvents: 'none', zIndex: '9' });
    fly.append(ghost);
    const a = ghost.animate?.([{ transform: 'none', opacity: 1 }, { transform: `translateY(${far ? 64 : 28}px) scale(.9)`, opacity: 0 }], { duration: 280, easing: 'ease-in', fill: 'forwards' });
    if (a) a.onfinish = () => ghost.remove(); else ghost.remove();
  }
  /**
   * A pinch on an open rail (18.12., user: „Das aufzoomen der Leisten in ipad funktioniert nicht smooth“): before, it
   * stepped once when the fingers lifted; now it steps while they move – counted each time from where the pinch began
   * (zoomFar: one step per 25 %, steps that tell nothing new passed over), so going back undoes it. Below half the
   * nesting stands as it began (a shade on the rail says it will shut), lifted there = shut.
   */
  function railLive(ev, zone) {
    if (A.data.railZoom?.zone !== zone) A.data.railZoom = { zone, f0: A.st.filters };
    const { f0 } = A.data.railZoom, shuts = ev.scale < CLOSE;
    document.body.classList.toggle('rail-shuts', shuts && ev.phase !== 'end');
    if (ev.phase === 'end') { A.data.railZoom = null; if (shuts) return closeRail(zone); }
    const next = shuts || Math.abs(ev.scale - 1) <= LIGHT ? f0 : zoomFar(f0, zone, ev.scale, A.data.entries ?? []);
    const arr = (x) => JSON.stringify([x.group, x.cross ?? null, x.more ?? [], x.value?.bundle ?? null]);
    if (arr(next) !== arr(A.st.filters)) { navigator.vibrate?.(4); A.dispatch({ type: 'filters', filters: next }); }
    return null;
  }
  function sharing(ev, e) {
    const H = A.engine?.handlers, r = ev.role ?? ev.roles?.[0] ?? null;
    if (!H) return null;
    const on = (role) => H.down(fake(role));
    const deviceRole = (x) => (x?.startsWith('dev:') ? 'sp:0' : x);
    if (ev.type === 'tap' && r?.startsWith('duneto:')) return null; // the small ◎: it is drawn, not tapped (08.12.)
    if (ev.type === 'tap' && /^grip:(initial|date)$/.test(r ?? '')) return A.L?.similarBox ? grip(r.slice(5)) : (A.data.overShare = true, gripFull(r.slice(5))); // 13.12. (user: „Metadatenauswahl bei geöffnetem sharingpoint Anfangsbuchstaben Leiste und Dateleiste sollen links und rechts bleiben“): A and ▮ open and shut their rail beside the menu, as in Similar; Similar shut = over everything, as before
    if (ev.type === 'tap' && r?.startsWith('grip:')) { A.data.overShare = true; return gripFull(r.slice(5)); } // the row of the senses in the menu (08.12.): as in Similar – ◎ = the map, over the swarm („Map kann sich darüber einblenden so wie Sharingpoint auch darüber kann“, 13.12.)
    if (ev.type === 'drag' && /^(grip:dune$|duneto:)/.test(r ?? '')) { A.data.drag = { from: r, x0: ev.x - ev.dx, y0: ev.y - ev.dy, x: ev.x, y: ev.y }; return A.paintSharing(); } // ◎ carried in an open swarm (08.12.)
    if ((ev.type === 'swipe' || ev.type === 'drag-end') && /^(grip:dune$|duneto:)/.test(A.data.drag?.from ?? r ?? '')) {
      const from = A.data.drag?.from ?? r; A.data.drag = null; A.paintSharing();
      const el = e && document.elementFromPoint(e.clientX, e.clientY), onto = el?.closest?.('[data-role]')?.dataset.role ?? '';
      const her = onto.startsWith('swarm:') ? onto.slice(6) : onto.startsWith('duneto:') ? onto.slice(7) : null;
      if (from === 'grip:dune') return her && A.data.snap?.swarm ? A.engine.duneOnto(her) : null; // onto her bubble = my dune to her in the moment · onto mine = to everyone within
      return her === from.slice(7) ? null : A.engine.duneOff(from.slice(7)); // the small ◎ drawn off her bubble = it stops
    }
    if (ev.type === 'tap') {
      if (r === 'confirm:box') return null; // the first circle itself: only its bars and its middle do something
      if (A.data.snap?.confirm && (r === 'sheet' || r === 'sharing' || !r)) { on('sheet'); return H.swipe('down'); } // a tap beside the first circle: nothing goes
      if (!r || r === 'sharing') return A.data.snap?.swarm ? A.engine.back() : A.engine.show(false); // beside an open swarm: the cards again (26.11.)
      if (r === 'web:save') return saveLast();
      if (r.startsWith('dev:')) return A.data.snap?.meaning === 'choose' ? A.engine.tapped('sp:0') : null; // choosing who: this device's bubbles = my own takes
      return A.engine.tapped(r);
    }
    if (ev.type === 'double' && r) { on(deviceRole(r)); return H.doubleTap(); }
    if (ev.type === 'drag' && (r?.startsWith('dev:') || r?.startsWith('sp:') || (r === 'add:new' && A.data.snap?.swarm))) { // + carried in an open group: onto a bubble = her connection from the clipboard (29.11.)
      const x0 = ev.x - ev.dx, y0 = ev.y - ev.dy;
      A.data.drag = { from: r, x0, y0, x: ev.x, y: ev.y, all: r === 'sp:0' && heldSelf, rise: r === 'sp:0' && !ev.held && rises(x0, y0, ev.dx, ev.dy) }; // held first = carried: it never rises
      return A.paintSharing();
    }
    if (ev.type === 'drag' && r?.startsWith('swarm:') && r !== 'swarm:me') { // her bubble carried out of an open group (28.11.): past 36 px the cards come back, a group card takes her
      const d = A.data.drag ?? { from: r, x0: ev.x - ev.dx, y0: ev.y - ev.dy };
      if (!d.carried && Math.hypot(ev.dx, ev.dy) > 36 && !A.engine.connectionAt(r.slice(6), ev.dx, ev.dy)) d.carried = A.engine.carry(r.slice(6)); // towards one of her connections: a swipe that opens it, not a carry (29.11.)
      A.data.drag = { ...d, x: ev.x, y: ev.y };
      return A.paintSharing();
    }
    if (ev.type === 'swipe' || ev.type === 'drag-end') {
      const drag = A.data.drag;
      A.data.drag = null;
      const el = e && document.elementFromPoint(e.clientX, e.clientY), onto = el?.closest?.('[data-role]')?.dataset.role;
      heldSelf = false;
      if (drag?.rise && !onto?.startsWith('sp:')) return paperRises(); // ↑ from my circle, away from hello (05.12.): no line – the circle lifts, the paper opens
      if (drag?.from === 'add:new') { A.paintSharing(); return onto?.startsWith('swarm:') ? A.engine.addConnection(onto.slice(6)) : null; } // onto my bubble in my contacts: new someones from the row (30.11.)
      const bubble = drag?.from?.startsWith('swarm:') ? drag.from : r?.startsWith('swarm:') ? r : null; // a swipe from a bubble towards one of its connections: that app opens (from mine: everyone in the group)
      if (bubble && !drag?.carried) { const way = A.engine.connectionAt(bubble.slice(6), ev.dx ?? 0, ev.dy ?? 0); if (way) { A.paintSharing(); return A.engine.connect(bubble.slice(6), way); } }
      if (drag && onto && onto !== drag.from && (onto.startsWith('sp:') || onto === 'add:new')) { on(deviceRole(drag.from)); H.dragEnd(el, true, null, { long: Boolean(drag.all) }); return A.paintSharing(); }
      if (drag?.carried) { on(drag.from); H.dragEnd(el, true, null); return A.paintSharing(); } // carried, dropped beside a card: nothing, the cards stay
      A.paintSharing();
      if (ev.held && drag) return null; // held, then carried (17.12.: such a move ends as a move now, swipe.js) and let go beside every card: nothing, as a carry goes – never the swipe its way would be
      if (ev.type === 'swipe' && r === 'sp:0' && ev.dir === 'up' && rises(ev.x - (ev.dx ?? 0), ev.y - (ev.dy ?? -40), ev.dx ?? 0, ev.dy ?? -40)) return paperRises(); // a quick ↑ too (05.12.)
      if (ev.type === 'swipe' && r === 'sp:0' && ['down', 'left', 'right'].includes(ev.dir)) return openOwn(ev.dir); // ↓ = Sign closes · ← → = what it asks to open (09.12.)
      if (ev.type === 'swipe' && r) { if (ev.dir === 'down' && r !== 'sp:0') dropAway(r, ev.far); on(deviceRole(r)); return H.swipe(ev.dir === 'down' && ev.far ? 'down-out' : ev.dir); }
      return null;
    }
    if (ev.type === 'release' && r) { heldSelf = false; on(deviceRole(r)); return H.dragEnd(e && document.elementFromPoint(e.clientX, e.clientY), false); }
    if (ev.type === 'hold' && r === 'sp:0') heldSelf = true; // my circle held: what is carried from it now takes all stored too (05.12., one circle instead of two bubbles)
    if (ev.type === 'hold' && r) { on(deviceRole(r)); return H.holdLong?.(); }
    // zoomed together (05.12.; 01.01., user: „[cove] soll erscheinen wenn ich in sharing point die sharing points zusammenzoome“): two fingers together
    // below 75 %, wherever they lie = cove, how much lies where; the cards glide together under them, let go before = back. Until then that closed the
    // menu (01.12., user: „auch durch Zusammenzoomen wieder schließen“), as it still does over a question or a list of choices; a tap beside closes it
    // always. Not in an open swarm (there it gives the cards back), not on an account card (it shrinks)
    if (ev.type === 'pinch' && !A.data.snap?.swarm && !/^(browse|person):/.test(r ?? '')) {
      const points = !A.data.snap?.confirm && !A.data.snap?.browse;
      if (ev.scale < SHUT) {
        shutByPinch = ev.phase !== 'end'; gather(); H.cancel?.(); // a card the spread began on counts no more
        if (points) return A.engine.cove(between(ev));
        navigator.vibrate?.(6); return A.engine.show(false);
      }
      if (points) gather(ev.phase === 'end' ? 1 : ev.scale, ev.centre);
    }
    if (ev.type === 'pinch' && r) { on(r); return ev.phase === 'end' ? H.pinchEnd?.() : H.pinch?.(ev.scale); }
    return null;
  }
  /** The sharing points under two fingers that come together: they glide together about the point between them (look.css .gathers) · no scale = as they stand. */
  function gather(scale = 1, at = null) {
    const el = document.querySelector('#sharing'); if (!el) return;
    if (at) { el.style.setProperty('--gx', `${at.x}px`); el.style.setProperty('--gy', `${at.y}px`); }
    el.style.setProperty('--gather', String(Math.min(1, scale)));
    el.classList.toggle('gathers', scale < 1);
  }
  /** What lies between two fingers where they came down: the card they both touch, else the one in their middle – a card is hardly wider than two fingertips (84 px). → its role, or null */
  function between({ roles, at, centre }) {
    if (roles?.[0]?.startsWith('sp:') && roles[0] === roles[1]) return roles[0];
    const p = at?.[1] ? { x: (at[0].x + at[1].x) / 2, y: (at[0].y + at[1].y) / 2 } : centre;
    return (p && document.elementFromPoint(p.x, p.y)?.closest?.('[data-role]')?.dataset.role) || null;
  }
  async function saveLast() {
    if (A.data.snap?.swarm?.contacts) return A.engine.tapped('out:system'); // my contacts open (29.11.): the open group as .vcf
    const take = takeNow();
    const chain = take && [...(A.index?.tables.chains.values() ?? [])].find((c) => c.from?.path === take.id);
    const at = chain && A.media.visualOf(chain);
    if (!at) return A.engine.tapped('out:system');
    const { url } = await A.media.playable(at, { whole: true }); // the wavelet itself, not one that is still coming (27.11.)
    const a = Object.assign(document.createElement('a'), { href: url, download: at.path.split('/').pop() });
    document.body.append(a); a.click(); a.remove();
    return null;
  }

  return { onEvent, commit, backspace, finish, typed, handFollow, keyed };
}
