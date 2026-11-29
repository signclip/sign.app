// voice.js — a command said aloud, told apart from the words that belong to a take (28.11., user: „Stimme und
//            Bewegungen im Bild können Gesten auslösen, klar differenziert – wir nehmen ja Begriffe und
//            Gebärdensprache auf“).
//
// Purpose:   Sign records words: typed, and heard by Whisper as an echo :~x. A spoken command must therefore never be
//            taken for a word of the take, and a word of the take never for a command. Three marks, all needed:
//              alone      a short utterance between two quiets: voiced 0.25–2.5 s, quiet ≥ 0.6 s before and after
//                         (Utterances, from the sound level alone – the model reads only such a stretch, fast)
//              call word  it begins with the call word (CALL: „Sign“, chosen by the user 28.11.)
//              known      what follows names a gesture or an intent of the gesture table (9-ui/gesture-table.js
//                         gestureFromWords): "Sign links", "Sign speichern", "Sign ganz runter"
//            A command found is taken out of the take's words (apart), so it never stands in the echo or in Similar.
// Depends:   1-model/limits.js (voice.quiet, voice.most)
// Test:      tests/take.test.mjs ("voice")
// Limits:    an utterance is noticed ≥ 0.6 s after it ended, then read by Whisper (≈ 0.3–1 s for ≤ 2.5 s on a phone):
//            a command acts ≈ 1–2 s after it was said · a level frame = one AudioWorklet block (128 samples ≈ 2.7 ms at
//            48 kHz), counted in steps of 20 ms · the call word is matched whole, lower case, without accents; one or
//            two words (CALL entries may have a space) · at most 4 words after it.

import { limit } from '../1-model/limits.js';

/** The call word (user 28.11.: „Sign“; a device may set its own in settings.callWords). Lower case, without accents. */
export const CALL = Object.freeze(['sign']);
export const VOICED_DB = -42; // the same floor as whisper.js voiced: below it nothing is read

const plain = (w) => String(w ?? '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^\p{L}\p{N} ]/gu, '').trim();

/**
 * Short utterances that stand alone, from the sound level only. push(db, atMs) per level frame → null, or once an
 * utterance has its quiet behind it: { from, to } (ms, as given). Longer speech, and speech without quiet before it,
 * gives nothing: that is talk, the take's words.
 */
export class Utterances {
  constructor({ quietMs = limit('voice.quiet'), leastMs = 250, mostMs = limit('voice.most'), voicedDb = VOICED_DB, stepMs = 20 } = {}) {
    Object.assign(this, { quietMs, leastMs, mostMs, voicedDb, stepMs });
    this.quietSince = null; this.from = null; this.lastVoiced = null; this.spoiled = false; this.edge = null;
  }

  push(db, atMs) {
    if (this.edge != null && atMs - this.edge < this.stepMs) return null; // counted in steps of 20 ms
    this.edge = atMs;
    const loud = db >= this.voicedDb;
    if (loud) {
      if (this.from == null) {
        const before = this.quietSince == null ? Infinity : atMs - this.quietSince; // nothing heard yet = quiet enough
        this.from = atMs; this.spoiled = before < this.quietMs; // not alone: speech went on right before
      }
      this.lastVoiced = atMs;
      if (atMs - this.from > this.mostMs) this.spoiled = true; // too long for a command: talk
      return null;
    }
    if (this.from == null) { this.quietSince ??= atMs; return null; }
    if (atMs - this.lastVoiced < this.quietMs) return null; // a short pause inside the utterance
    const out = { from: this.from, to: this.lastVoiced };
    const ok = !this.spoiled && out.to - out.from >= this.leastMs;
    this.from = null; this.quietSince = this.lastVoiced; this.spoiled = false;
    return ok ? out : null;
  }
}

/** The level of a block of samples in dB (RMS); −Infinity for silence. */
export function levelOf(samples) {
  let sum = 0;
  for (let i = 0; i < samples.length; i++) sum += samples[i] * samples[i];
  return samples.length ? 10 * Math.log10(sum / samples.length || 1e-12) : -Infinity;
}

/**
 * Words read from one utterance → the command in them, or null. words: [{ text, from, to }] (whisper.js placeWords) ·
 * call: the call word(s). → { phrase (the words after the call word), from, to } (ms of the whole command)
 */
export function commandOf(words, { call = CALL } = {}) {
  const list = words.map((w) => ({ ...w, p: plain(w.text) })).filter((w) => w.p);
  if (!list.length) return null;
  for (const c of call) {
    const parts = plain(c).split(' ').filter(Boolean);
    if (parts.length && parts.every((p, i) => list[i]?.p === p)) {
      const rest = list.slice(parts.length);
      if (!rest.length || rest.length > 4) return null;
      return { phrase: rest.map((w) => w.p).join(' '), from: list[0].from, to: list.at(-1).to };
    }
  }
  return null;
}

/** The take's words without what was said as a command (each command { from, to } in ms, a word inside = out). */
export function apart(words, commands = []) {
  if (!commands.length) return words;
  return words.filter((w) => !commands.some((c) => w.from >= c.from - 150 && w.to <= c.to + 150));
}
