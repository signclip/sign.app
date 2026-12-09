// music.js — the music of a take as a vector: its sound colour, its key, its tempo and how much it pulses (04.12.,
//            user: „speziell für Musik Musik-Ähnlichkeiten finden … Videos, gerade Social-Media-Inhalte, finden, die
//            von Musik … similar“).
//
// Purpose:   two videos with the same song, or songs alike in sound and beat, lie near. From the sound (16 kHz mono,
//            the middle 60 s at most), in frames of 64 ms every 32 ms:
//              colour   24 bands from 60 Hz to 7.6 kHz, their mean and how much they vary (48) – which instruments,
//                       how bright, how full; the overall loudness is taken out, so the same song louder stays near
//              key      the 12 pitch classes (C, C♯ … B), how much of the sound each holds (12) – the same song
//                       transposed lies farther, the same song as is lies near
//              tempo    how strongly the beat repeats at 60 … 180 beats a minute (10 bins) – found from how often
//                       the sound gets louder all at once (onsets)
//              pulse    onsets a second, how sharp they are, loudness and its swing, brightness and its swing (6)
//            No model: explainable, the same on every device, ≈ 0.2–0.5 s for 60 s of sound (estimate).
// In / out:  musicVector(samples, rate) → Float32Array(76) | null (< 2 s or silent) · tempoOf(samples, rate) → bpm ·
//            soundOf(blob) → { samples, rate } (browser: decodeAudioData) · METHOD = 'music 1'
// Depends:   5-take/resample.js
// Test:      tests/compute.test.mjs ("music")
// Limits:    ≥ 2 s of sound, else null · the middle 60 s are read (a long video: its middle) · speech alone gives a
//            vector too – it lies near other speech, not near music · tempo 60–180 bpm (a slower beat counts as its
//            double) · measured on made-up sounds only (tests): the same tune louder 0.99, at another tempo lower,
//            noise far.

import { resample } from '../5-take/resample.js';

export const METHOD = 'music 1', RATE = 16000, N = 1024, HOP = 512, BANDS = 24, SIZE = 2 * BANDS + 12 + 10 + 6, MOST_S = 60;

/** Radix-2 FFT of re/im, overwriting them (length a power of two). */
function fft(re, im) {
  const n = re.length;
  for (let i = 1, j = 0; i < n; i++) { let bit = n >> 1; for (; j & bit; bit >>= 1) j ^= bit; j ^= bit; if (i < j) { [re[i], re[j]] = [re[j], re[i]]; [im[i], im[j]] = [im[j], im[i]]; } }
  for (let len = 2; len <= n; len <<= 1) {
    const ang = (-2 * Math.PI) / len, wr = Math.cos(ang), wi = Math.sin(ang);
    for (let i = 0; i < n; i += len) {
      let cr = 1, ci = 0;
      for (let k = 0; k < len / 2; k++) {
        const a = i + k, b = a + len / 2, tr = re[b] * cr - im[b] * ci, ti = re[b] * ci + im[b] * cr;
        re[b] = re[a] - tr; im[b] = im[a] - ti; re[a] += tr; im[a] += ti;
        const nr = cr * wr - ci * wi; ci = cr * wi + ci * wr; cr = nr;
      }
    }
  }
}

/** Magnitude spectra of the sound (16 kHz): one per HOP. */
function spectra(x) {
  const win = Float32Array.from({ length: N }, (_, i) => 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / N)), out = [];
  const re = new Float32Array(N), im = new Float32Array(N);
  for (let s = 0; s + N <= x.length; s += HOP) {
    for (let i = 0; i < N; i++) { re[i] = x[s + i] * win[i]; im[i] = 0; }
    fft(re, im);
    const m = new Float32Array(N / 2);
    for (let i = 0; i < N / 2; i++) m[i] = Math.hypot(re[i], im[i]);
    out.push(m);
  }
  return out;
}

const hz = (bin) => (bin * RATE) / N;
const BAND_EDGES = Array.from({ length: BANDS + 1 }, (_, i) => 60 * (7600 / 60) ** (i / BANDS));

/** How strongly the onsets repeat at each tempo (60…180 bpm) → { bins: Float32Array(10), bpm } */
function tempoBins(flux) {
  const fps = RATE / HOP, mean = flux.reduce((s, x) => s + x, 0) / (flux.length || 1), f = flux.map((x) => x - mean);
  const ac = (lag) => { let s = 0; for (let i = lag; i < f.length; i++) s += f[i] * f[i - lag]; return s; };
  const zero = ac(0) || 1, bins = new Float32Array(10);
  let best = 0, bpm = 0;
  const all = [];
  for (let b = 60; b <= 180; b += 2) {
    const lag = Math.round((fps * 60) / b), strength = Math.max(0, ac(lag) / zero);
    const k = Math.min(9, Math.floor((Math.log(b / 60) / Math.log(3)) * 10));
    bins[k] = Math.max(bins[k], strength);
    all.push([b, strength]); best = Math.max(best, strength);
  }
  // the beat repeats at twice its length too: of the tempos nearly as strong as the strongest, the fastest
  for (const [b, st] of all) if (st >= 0.85 * best && b > bpm) bpm = b;
  return { bins, bpm: best > 0 ? bpm : 0 };
}

/** The middle MOST_S seconds at 16 kHz. */
function prepared(samples, rate) {
  let x = rate === RATE ? samples : resample(samples, rate, RATE);
  if (x.length > MOST_S * RATE) { const from = Math.floor((x.length - MOST_S * RATE) / 2); x = x.subarray(from, from + MOST_S * RATE); }
  return x;
}

export function musicVector(samples, rate = RATE) {
  if (!samples || samples.length < 2 * rate) return null;
  const S = spectra(prepared(samples, rate));
  if (S.length < 8) return null;
  const T = S.length, bandOf = new Int16Array(N / 2).fill(-1), pcOf = new Int8Array(N / 2).fill(-1);
  for (let i = 1; i < N / 2; i++) {
    const f = hz(i), b = BAND_EDGES.findIndex((e, k) => k < BANDS && f >= e && f < BAND_EDGES[k + 1]);
    bandOf[i] = b;
    if (f >= 80 && f <= 5000) pcOf[i] = ((Math.round(12 * Math.log2(f / 440)) % 12) + 12 + 9) % 12; // 0 = C
  }
  const bands = Array.from({ length: BANDS }, () => new Float32Array(T)), chroma = new Float64Array(12), loud = new Float32Array(T), bright = new Float32Array(T), flux = new Float32Array(T);
  let prev = null, energyAll = 0;
  for (let t = 0; t < T; t++) {
    const m = S[t], e = new Float64Array(BANDS);
    let tot = 0, cen = 0, fl = 0;
    for (let i = 1; i < N / 2; i++) {
      const p = m[i] * m[i];
      if (bandOf[i] >= 0) e[bandOf[i]] += p;
      if (pcOf[i] >= 0) chroma[pcOf[i]] += m[i];
      tot += p; cen += p * hz(i);
      if (prev) fl += Math.max(0, m[i] - prev[i]);
    }
    for (let b = 0; b < BANDS; b++) bands[b][t] = Math.log10(e[b] + 1e-10);
    loud[t] = Math.log10(tot + 1e-10); bright[t] = tot > 0 ? cen / tot / 4000 : 0; flux[t] = fl; prev = m; energyAll += tot;
  }
  if (energyAll / T < 1e-8) return null; // silence
  const meanOf = (a) => a.reduce((s, x) => s + x, 0) / a.length, sdOf = (a) => { const m = meanOf(a); return Math.sqrt(a.reduce((s, x) => s + (x - m) ** 2, 0) / a.length); };
  const v = new Float32Array(SIZE), bm = bands.map(meanOf), level = meanOf(bm);
  for (let b = 0; b < BANDS; b++) { v[b] = (bm[b] - level) / 2; v[BANDS + b] = sdOf(bands[b]); } // colour without loudness
  const cs = chroma.reduce((s, x) => s + x, 0) || 1;
  for (let k = 0; k < 12; k++) v[2 * BANDS + k] = (chroma[k] / cs) * 3;
  const { bins } = tempoBins(flux);
  for (let k = 0; k < 10; k++) v[2 * BANDS + 12 + k] = bins[k] * 2;
  const fm = meanOf(flux) || 1, onsets = flux.filter((x, i) => i > 0 && i < T - 1 && x > 1.5 * fm && x >= flux[i - 1] && x >= flux[i + 1]).length;
  const o = 2 * BANDS + 22;
  v[o] = Math.tanh(onsets / (T * HOP / RATE) / 4); v[o + 1] = Math.tanh(sdOf(flux) / fm / 2); v[o + 2] = Math.tanh((meanOf(loud) + 2) / 4); v[o + 3] = Math.tanh(sdOf(loud)); v[o + 4] = Math.tanh(meanOf(bright)); v[o + 5] = Math.tanh(sdOf(bright) * 4);
  // each part weighs the same, whatever its count of numbers: colour 1, key 1, tempo 1, pulse ½ (then one length)
  for (const [from, to, w] of [[0, 2 * BANDS, 1], [2 * BANDS, 2 * BANDS + 12, 1], [2 * BANDS + 12, 2 * BANDS + 22, 1], [2 * BANDS + 22, SIZE, 0.5]]) {
    let g = 0;
    for (let i = from; i < to; i++) g += v[i] * v[i];
    g = Math.sqrt(g) || 1;
    for (let i = from; i < to; i++) v[i] *= w / g;
  }
  let len = 0;
  for (const x of v) len += x * x;
  len = Math.sqrt(len) || 1;
  for (let i = 0; i < v.length; i++) v[i] /= len;
  return v;
}

/** The strongest beat of the sound in bpm (60…180), 0 when none. */
export function tempoOf(samples, rate = RATE) {
  const S = spectra(prepared(samples, rate));
  const flux = S.map((m, t) => { if (!t) return 0; let f = 0; for (let i = 1; i < m.length; i++) f += Math.max(0, m[i] - S[t - 1][i]); return f; });
  return tempoBins(flux).bpm;
}

/** The sound of a wavelet (browser): mono, at its own rate. */
export async function soundOf(blob) {
  const ctx = new (globalThis.OfflineAudioContext ?? globalThis.AudioContext)(1, 1, RATE);
  const buf = await ctx.decodeAudioData(await blob.arrayBuffer());
  const out = new Float32Array(buf.length);
  for (let c = 0; c < buf.numberOfChannels; c++) { const d = buf.getChannelData(c); for (let i = 0; i < out.length; i++) out[i] += d[i] / buf.numberOfChannels; }
  return { samples: out, rate: buf.sampleRate };
}
