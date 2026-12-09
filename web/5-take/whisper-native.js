// whisper-native.js — Whisper on the phone's own cores in the APK (30.11., user: „Whisper als natives Plugin“).
//
// Purpose:   in the APK's web view Whisper ran as WebAssembly on one thread, mostly without WebGPU: a piece of 8 s
//            took longer than 8 s, no word came live. The APK now has whisper.cpp as its own plugin (sign.app
//            native/android/WhisperPlugin.java, libsignwhisper.so). This wavelet is the same engine as
//            whisper-engine.js – { label, transcribe(samples16k) → [{ text, start, end }], stop } – only native.
//              loadSpeech   chooses: the native plugin when the APK has it and the phone's CPU fits, else the web
//                           view's Whisper (loadWhisper) as before; the web app always takes loadWhisper
//              model        ggml-small-q8_0 (Whisper small, 07.11.), ≈ 260 MB, fetched once by the plugin, SHA-256
//                           checked; label "whisper small q8_0 5359861c" (its commit on Hugging Face) for ~( )
// Depends:   Capacitor (globalThis.Capacitor.Plugins.Whisper) for loadNativeWhisper; pcm16Base64, nativeWords pure.
// Test:      tests/take.test.mjs (pcm16Base64, nativeWords, loadSpeech with a fake plugin).
// Limits:    arm64 phones with armv8.2-a (dot product + fp16, about 2018 and newer) · one piece at a time ·
//            a piece of 8 s ≈ 1–2 s on 4 cores (measured on the phone still open) · word times ±0.1–0.3 s.

import { loadWhisper, wordsOf } from './whisper-engine.js';

/** The plugin, only inside the APK. */
export const nativeWhisper = (env = globalThis) => (env.Capacitor?.isNativePlatform?.() ? env.Capacitor?.Plugins?.Whisper ?? null : null);

/** Mono 16 kHz Float32 → 16-bit little endian → Base64 (half the bytes of Float32 through the bridge). */
export function pcm16Base64(samples) {
  const bytes = new Uint8Array(samples.length * 2), view = new DataView(bytes.buffer);
  for (let i = 0; i < samples.length; i++) view.setInt16(i * 2, Math.round(Math.max(-1, Math.min(1, samples[i])) * 32767), true);
  let bin = '';
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(bin);
}

/** The plugin's words → words as whisper.js expects them (the same cleaning as the web engine). */
export const nativeWords = (words) => wordsOf({ chunks: (words ?? []).map((w) => ({ text: w.text, timestamp: [Number(w.start) || 0, Number(w.end) || Number(w.start) || 0] })) });

/** Start the native Whisper. → Promise<{ label, transcribe, stop }>; rejects with the reason when it cannot. */
export async function loadNativeWhisper({ language = null, onProgress = null, plugin = nativeWhisper() } = {}) {
  if (!plugin) throw new Error('native: no plugin');
  const can = await plugin.available();
  if (!can?.ok) throw new Error(`native: ${can?.why ?? 'not available'}`);
  const listening = await plugin.addListener?.('progress', ({ loaded, total }) => onProgress?.(total ? loaded / total : 0, total));
  try {
    const { label } = await plugin.load({});
    return {
      label,
      native: true,
      async transcribe(samples16k) {
        const out = await plugin.transcribe({ pcm: pcm16Base64(samples16k), language });
        return nativeWords(out?.words);
      },
      stop: () => plugin.release?.(),
    };
  } finally { listening?.remove?.(); }
}

/**
 * The best engine on this device: native in the APK when it can, else the web view's / browser's Whisper.
 * onNative(why): told why the native one was not taken (for the protocol, debug.js).
 */
export async function loadSpeech(opts = {}, { plugin = nativeWhisper(), web = loadWhisper, onNative = null } = {}) {
  if (plugin) {
    try { return await loadNativeWhisper({ ...opts, plugin }); } catch (err) { onNative?.(String(err?.message ?? err)); }
  }
  return web(opts);
}
