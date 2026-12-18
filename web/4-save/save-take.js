// save-take.js — one Take: bytes in, wavelets out, in the order that never leaves a broken link.
//
// Purpose:   video (no sound) .v.mp4 · audio .a.wav (32 bit float, head inside) · context
//            .x.sign · one chain wavelet with one line "recorded here": _({:v.1 :a.1 :x.1}), with a video
//            {:~w.1 _({:v.1 :a.1 :x.1})} (its wake in front).
//            Originals are written first, the chain last: if anything fails, nothing points into
//            nothing (LOOM.md B5, decisions 06.–07.11.).
// Depends:   1-model (ids, hash, wavelet, json, wav, wavelet-name), 2-storage/layout
// Test:      tests/storage.test.mjs
// Limits:    a 4.2 s Take = 4 wavelets (+ its wake ≈ 3 KB): ≈ 8 MB video + 0.8 MB audio + 1 small text wavelet + 1 chain wavelet ·
//            (.json is made on demand by 1-model/json.js, never stored: 15.11.) ·
//            every strand may be missing (only audio, only text …).
//            onto + keep: adding to an existing combination (SCHEMA G4b): the kept strands come from the
//            chain below by reference, the new ones are recorded: {:x.1 _({:v.1})} and {:chain.1} at the bottom.
// Heads (14.11.): every strand carries its own head with ID and y_ (media-head.js: wav chunk, png tEXt, mp4 uuid box).
// Wake (16.11., renamed and own kind 26.11., user): a video take brings its small picture along as echo, in the same
//            chain: .w.jpg 96 × 96 in echo/w/ and :~w.1~(wake :v.1)!(…) (no head inside: the hash in the chain covers it;
//            recomputable any time). It stands first in the line, beside what was recorded: {:~w.1 _({:v.1 :a.1 :x.1})}
//            (G10: ~ = exists only computed; G6: not recorded, so outside _( ), its definition says where it came from).
// From outside (27.11., user: "the from → to pattern, as with sharing points"): a wavelet dropped in or shared to the app
//            is an original, not computed. Its own name is the Bezeichnung of its strand: :v.1(Urlaub_Ostsee.mp4)!(…)
//            (names = { v: … }). Where it came from – the source, the earlier folder or path – is the first step, so the
//            lowest line, written as G4a writes sharing: {:v.1} {:sharing-point.1} {:sharing-point.2}'t(…) with
//            :sharing-point.1^(source)=(path)!(q_…) and :sharing-point.2!(q_ this device). No known source, no line.
// A note's own wavelet (05.12., user: „vollständig anzeigen können, md und wie in Logseq“): a note brought in keeps the wavelet
//            it came as beside its context, as LOOM.md B5 says of every import – the bytes as they came, the ending
//            as it came, no head inside (the hash in the chain covers it), its name as Bezeichnung:
//              :x.1!(…)             its context, made here from the note (title, [[pages]], #tags)   take/x/… .x.sign
//              :x.2(Reise.md)!(…)   the note itself                                                  take/x/… .x.md
//              _({:x.1 :x.2})'t(…)
//            The index opens .sign wavelets only, so the note is found by its name and read when it is shown.
//            made: when what came in was made, if that is known (a journal's day, a post's date) – it is the time
//            in 't( ) and in the names; the IDs keep the moment it came in (as 4-save/import-take.js does).
// EXTEND(S5, landmarks): :~l .l.parquet and :~m .m.mp4 come as echo in a new chain on top of this one (add-echo.js).

import { writeSharingLine } from '../2-storage/sharing-line.js';
import { newId, writeId, uOf } from '../1-model/ids.js';
import { hashBytes, storedText } from '../1-model/hash.js';
import { headLine, defLine, waveletText, readWavelet } from '../1-model/wavelet.js';
import { encodeWav, wavSamples } from '../1-model/wav.js';
import { headed, waveletmarkHead } from '../1-model/media-head.js';
import { withDuration } from '../1-model/mp4-duration.js';
import { flatWords, timeLabel } from '../1-model/wavelet-name.js';
import { pathOf } from '../2-storage/layout.js';
import { artOf, strandName, inOrder, withFollowers } from '../1-model/symbols.js';
import { signed } from '../1-model/crypto.js';

const enc = new TextEncoder();

/**
 * device: q_ id · person: { id: n_…, label } · cell: H3 cell or null · where: label of the room or town, or null
 * now: start in ms · lengthMs · context: text of the gestures · video: Uint8Array or null · picture: PNG bytes (lossless) or null
 * audio: { channels: [Float32Array], sampleRate } or null · store: storage adapter
 * markKnot: from crypto.newMarkKnot(); if given, every text wavelet gets its witness y_
 * wake: JPEG bytes of the first picture (96 × 96) or null · onto: path of the chain it adds to · keep: kinds taken over from there by reference (state.toKeep)
 * ontoStore: where that chain lies, if not in store (21.11.: a take of someone else – the new chain is one's own, with a reference)
 * waiting: a template (21.11.) – the context with an empty take _() beside it, waiting for takes
 * note: { bytes, name, ext } – a note's own wavelet, kept as it came beside its context (05.12.) · made: ms, when it was made if known
 * Returns { chain: { path, id }, paths }.
 */
export async function saveTake({ device, person, cell = null, where = null, now = Date.now(), lengthMs = 0, context = '', video = null, picture = null, audio = null, store, markKnot = null, onto = null, ontoStore = null, keep = [], wake = null, waiting = false, from = null, names = {}, note = null, made = null, onStep = null }) { // onStep(bytes written, bytes in all): the take's card fills as it is written (17.12., bloom-work.js)
  if (from && onto) throw new Error('an import is an original: from and onto never together');
  const time = timeLabel(made ?? now, lengthMs);
  const words = context ? flatWords(context) : [];
  const base = { words, person: person.label, time };
  const make = () => newId({ q: device, n: person.id, o: cell, now });
  const head = (kind, id) => headLine(kind, { '!': writeId(id), '@': person.label, "'t": time });
  const wavelets = [];
  const defs = [];
  const used = [];
  const echoes = []; // the wake: in the line, in front, but not recorded (outside _( ))

  const add = async (kind, id, bytes, { ext, echo, label } = {}) => {
    const path = pathOf({ ...base, kind, u: uOf(id), ...(ext ? { ext } : {}), ...(echo ? { echo: echo.split(' ')[0] } : {}) });
    wavelets.push({ path, bytes });
    const n = defs.filter((d) => d.startsWith(`:${artOf(kind, Boolean(echo))}.`)).length + 1;
    defs.push(defLine(strandName(kind, n, Boolean(echo)), { label: echo ? undefined : label ?? names[kind], id: writeId(id, await hashBytes(bytes)), ...(echo ? { echo } : {}) })); // names: the wavelet's own name, as Bezeichnung
    (echo ? echoes : used).push(strandName(kind, n, Boolean(echo)));
  };

  // every strand carries its own head with ID and amber (media-head.js); the chain then holds the hash of the whole wavelet
  if (video) { // 'ftyp' = MP4; its real length goes into the moov before head and amber (21.11.: players that read only the moov)
    const id = make(), ext = video[4] === 0x66 && video[5] === 0x74 ? 'mp4' : 'webm';
    await add('v', id, await headed(ext, ext === 'mp4' ? withDuration(video) : video, head('v', id), markKnot));
  }
  else if (picture) { const id = make(); await add('v', id, await headed('png', picture, head('v', id), markKnot), { ext: 'png' }); } // one picture (14.11.): the visual strand as .v.png, lossless
  if (audio) {
    const id = make(), samples = wavSamples(audio.channels);
    await add('a', id, encodeWav(audio.channels, audio.sampleRate, await waveletmarkHead(markKnot, head('a', id), samples), samples));
  }
  if (context) {
    const id = make();
    const text = await signed(markKnot, waveletText(head('x', id), [], [storedText(context).replace(/\s*\n\s*/g, ' ').trim()]));
    await add('x', id, enc.encode(text));
  }
  if (note?.bytes) await add('x', make(), note.bytes, { ext: note.ext ?? 'md', label: note.name ?? undefined }); // the note's own wavelet, as it came (05.12.)
  if (!used.length && !(onto && keep.length)) throw new Error('a Take needs at least one strand'); // on top of a take: keeping it without its context is a change too (21.11.)
  if (wake && video) await add('w', make(), wake, { echo: 'wake :v.1' }); // the small picture, as echo of the video

  const chainId = make();
  const chainHead = headLine('chain', { '!': writeId(chainId), '@': person.label, '°': where, "'t": time });
  const refs = (names) => inOrder(names).map((u) => `:${u}`);
  const took = used.length ? `_({${refs(used).join(' ')}})` : '';
  let line = waiting ? `{${refs(used).join(' ')} _()}'t(${time})` : echoes.length ? `{${[...refs(echoes), took].join(' ')}}'t(${time})` : `${took}'t(${time})`, below = [];
  if (onto) { // adding: kept definitions as they stand below, the old combination as :chain.1
    const baseText = new TextDecoder().decode(await (ontoStore ?? store).read(onto));
    const kept = baseText.split('\n').filter((l) => withFollowers(keep).some((k) => l.startsWith(`:${artOf(k)}.`))); // the wake goes with its :v
    defs.unshift(...kept, defLine('chain.1', { id: writeId(readWavelet(baseText).head.id, await hashBytes(enc.encode(baseText))) }));
    const nameOf = (l) => /^:(~?[a-z]+\.\d+)/.exec(l)[1];
    const wakes = [...kept.filter((l) => l.startsWith(`:${artOf('w')}.`)).map(nameOf), ...echoes]; // in front, like a new take's
    const elements = kept.filter((l) => !l.includes('~(')).map(nameOf); // computed echoes (~( ): landmarks, mask, Whisper text) are defined, not elements; the wake stands in front
    line = `{${[...refs(wakes), ...refs(elements), took].filter(Boolean).join(' ')}}'t(${time})`;
    below = ['{:chain.1}'];
  }
  if (from?.path || from?.id) { // came from a known source (27.11., user: the from → to pattern of sharing, G4a): the first step, lowest line
    defs.push(defLine('sharing-point.1', { hint: from.label ?? undefined, path: from.path ?? undefined, id: from.id ?? undefined }), defLine('sharing-point.2', { id: device }));
    below = [writeSharingLine({ what: from.what, from: 1, to: 2, time })];
  }
  const chainText = await signed(markKnot, waveletText(chainHead, defs, [line, ...below]));
  const chainPath = pathOf({ ...base, where, kind: 'chain', u: uOf(chainId) });
  wavelets.push({ path: chainPath, bytes: enc.encode(chainText) });

  const all = wavelets.reduce((n, f) => n + (f.bytes?.length ?? 0), 0);
  let wrote = 0;
  onStep?.(0, all);
  for (const f of wavelets) { await store.write(f.path, f.bytes); wrote += f.bytes?.length ?? 0; onStep?.(wrote, all); } // originals first, chain last
  return { chain: { path: chainPath, id: chainId }, paths: wavelets.map((f) => f.path) };
}
