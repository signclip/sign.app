// embed-native.js — EmbeddingGemma 2 on the phone's GPU or cores in the APK (01.12., user: „Baue natives Plugin“).
//
// Purpose:   embed.js makes vectors in a browser page on the server (the library's WebAssembly, 116 MB of runtimes
//            beside the app). The APK has LiteRT-LM's Android library as its own plugin (sign.app
//            native/android/EmbedPlugin.java). This wavelet is the same engine as embed.js – { label, text(words,
//            { query }), picture(blob), close } with vectors of SIZE = 256 numbers, length 1 – only native, so a take's
//            pictures and words get the same vectors on the phone as on the server (the same wavelet → the same label).
//              loadNativeEmbed   the plugin: available → load (fetches the model once, ≈ 485 MB, progress) → engine
//              f32Of             the plugin's Base64 (float32 little endian) → Float32Array
//              blobBase64        a picture (JPEG/PNG blob) → Base64 for the bridge
// In / out:  loadNativeEmbed({ gpu, onProgress, plugin }) → { label, backend, hash (the model wavelet's SHA-256), native: true,
//            text, picture, close }
// Depends:   Capacitor (globalThis.Capacitor.Plugins.Embed); embed.js (the task words, the label, the size)
// Test:      tests/compute.test.mjs ("embed native", a fake plugin)
// Limits:    only in the APK, arm64 · the model ≈ 485 MB once, ≥ 700 MB free · one picture or text at a time · Google
//            names 70–175 ms for a picture with text on 2026 phones (not measured on ours) · the model wavelet is not
//            pinned by a hash yet: the label carries the first 8 hex of the wavelet this phone fetched.

import { asDocument, asQuery, SIZE } from './embed.js';

/** The plugin, only inside the APK. */
export const nativeEmbed = (env = globalThis) => (env.Capacitor?.isNativePlatform?.() ? env.Capacitor?.Plugins?.Embed ?? null : null);

/** Base64 of float32 little endian → Float32Array (whatever the platform's byte order). */
export function f32Of(b64) {
  const bin = atob(b64), bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  const view = new DataView(bytes.buffer), out = new Float32Array(bytes.length / 4);
  for (let i = 0; i < out.length; i++) out[i] = view.getFloat32(i * 4, true);
  return out;
}

/** A picture (Blob, ArrayBuffer or bytes) → Base64. */
export async function blobBase64(pic) {
  const bytes = pic instanceof Uint8Array ? pic : new Uint8Array(pic instanceof ArrayBuffer ? pic : await pic.arrayBuffer());
  let bin = '';
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(bin);
}

/** Start the native engine. → Promise<engine>; rejects with the reason when it cannot. */
export async function loadNativeEmbed({ gpu = true, onProgress = null, plugin = nativeEmbed() } = {}) {
  if (!plugin) throw new Error('native: no plugin');
  const can = await plugin.available();
  if (!can?.ok) throw new Error(`native: ${can?.why ?? 'not available'}`);
  const listening = await plugin.addListener?.('progress', ({ loaded, total }) => onProgress?.(total > 0 ? loaded / total : 0, total));
  try {
    const { label, backend, hash = null } = await plugin.load({ gpu });
    const one = async (input) => {
      const v = f32Of((await plugin.embed(input)).vector);
      if (v.length !== SIZE) throw new Error(`vectors: ${v.length} numbers came back, ${SIZE} were asked for`);
      return v;
    };
    return {
      label, backend, hash, native: true,
      text: (words, { query = false } = {}) => one({ text: query ? asQuery(words) : asDocument(words) }),
      picture: async (blob) => one({ image: await blobBase64(blob) }),
      close: () => plugin.release?.(),
    };
  } finally { listening?.remove?.(); }
}
