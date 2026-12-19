// embed.js — vectors by EmbeddingGemma 2: what a take says and shows, as numbers in one space, so that similar is near.
//
// Purpose:   3-index/vectors.js keeps vectors and finds the nearest; this wavelet makes them (27.11., user:
//            "Embeddinggemma2 wie nutzen bauen"). One model for text, pictures and sound, so a typed word finds a
//            visual and a picture finds a text – in over 100 languages, without anyone naming the take first:
//              the text of a take (:x, typed or by Whisper)   text(words)                  one vector
//              its visual (:v)                                picture(still) for ≤ 8 pictures, one a second
//                                                             (frames.js stillsOf) – part 1, 2, 3 … of its strand;
//                                                             part 0, the whole, is their middle
//              what someone looks for                         text(words, { query: true }) – or a picture
//            Text goes in with the model's own first words: "task: search result | text: " for what is kept,
//            "task: search query | text: " for what is asked. Every vector has SIZE = 256 numbers of length 1
//            (the model gives 768; its first 256 are made to stand alone): the size vectors.js is laid out for.
//            The engine's label names model, size and file: only vectors of one label are compared.
//            What this model does not know is what a sign means: it sees a picture as a picture (who, where, what
//            is held up). Likeness of the movement comes from landmarks :~l and a model trained on them – another
//            label in the same table.
// In / out:  loadEmbed({ hash, gpu }) → { label, text(words, { query }), picture(blob), close() } – vectors as Float32Array
//            embedTake({ engine, text, stills }) → { text, visual: [whole, picture 1, …] } · rowsOf(…) → rows for put()
// Depends:   the library in lib/litert-lm/ (@litert-lm/core 0.20.0; its helper @litertjs/wasm-utils through the
//            page's import map, page.html) and the model wavelet beside it – loaded only when loadEmbed is called
// Test:      tests/compute.test.mjs (a library of the test's own, the vectors table of 3-index) · the real library:
//            `node "gateway [Code SharingPoints]/compute.mjs" try` in a browser on the server
// Limits:    on the page itself, not in a worker (the library names its helper by a bare name; only a page's import
//            map resolves that) – right for a server's page, a device needs another way in first · the library's
//            runtime is 23–36 MB (four of them, 116 MB, the browser picks one), the model several hundred MB: beside
//            the app on a server, never inside the APK · memory: Google names ≈ 0.57 GB for the whole model on a
//            Pixel 11 Pro; in a browser not measured · the library takes no video in a browser yet (hence
//            pictures) · sound (:a) is not given in yet · without `hash` the model wavelet is read whole once more
//            for its label · not run with the real model here: its wavelet could not be fetched where this was written.

export const VERSION = '0.20.0', SIZE = 256, STILLS = 8;
export const LIBRARY = new URL('../lib/litert-lm/dist/index.js', import.meta.url).href;
export const WASM = new URL('../lib/litert-lm/wasm/', import.meta.url).href;
export const MODEL = new URL('../lib/litert-lm/embeddinggemma-2.litertlm', import.meta.url).href;

/** A text that is kept (found later) and a text that asks, each with the words the model was trained to expect. */
export const asDocument = (words) => `task: search result | text: ${String(words).trim()}`;
export const asQuery = (words) => `task: search query | text: ${String(words).trim()}`;
/** model, size, the first 8 hex of the model wavelet's SHA-256 – as it stands in a vector's echo. */
export const labelOf = (hash, size = SIZE) => `embeddinggemma 2 ${size} ${String(hash).slice(0, 8).toUpperCase()}`;

const unit = (v) => { let s = 0; for (const x of v) s += x * x; s = Math.sqrt(s) || 1; return Float32Array.from(v, (x) => x / s); };
/** Several vectors → the one in their middle, of length 1 (the whole of a visual from its pictures). */
export function middle(vectors) {
  const out = new Float32Array(vectors[0].length);
  for (const v of vectors) for (let i = 0; i < out.length; i++) out[i] += v[i];
  return unit(out);
}

/**
 * The engine. hash: SHA-256 of the model wavelet as hex, when the caller knows it (a server reads it from its disk) ·
 * gpu: a graphics card computes (WebGPU) · core: the library, given in by a test.
 */
export async function loadEmbed({ library = LIBRARY, wasm = WASM, model = MODEL, hash = null, size = SIZE, gpu = false, core = null } = {}) {
  const lm = core ?? await import(library);
  if (!core) await lm.loadLiteRtLm(wasm);
  if (!hash) {
    const got = await fetch(model);
    if (!got.ok) throw new Error(`vectors: no model beside the app (${got.status})`);
    hash = [...new Uint8Array(await crypto.subtle.digest('SHA-256', await got.arrayBuffer()))].map((b) => b.toString(16).padStart(2, '0')).join('');
  }
  const backend = gpu ? lm.Backend.GPU : lm.Backend.CPU;
  const engine = await lm.EmbeddingEngine.create({ model, backend, visionBackend: backend }); // no audioBackend: sound is not given in yet
  const one = async (input) => {
    const got = await engine.computeEmbedding(input, { normalize: true, outputSize: size });
    if (got.embedding.length !== size) throw new Error(`vectors: ${got.embedding.length} numbers came back, ${size} were asked for`);
    return unit(got.embedding);
  };
  return {
    label: labelOf(hash, size),
    text: (words, { query = false } = {}) => one(query ? asQuery(words) : asDocument(words)),
    /** blob: image/jpeg or image/png */
    picture: (blob) => one(blob),
    close: () => engine.delete(),
  };
}

/**
 * The vectors of one take. text: its words ('' = none) · stills: pictures of its visual, in order (≤ STILLS are read).
 * → { text: Float32Array | null, visual: [whole, picture 1, picture 2, …] | null }
 */
export async function embedTake({ engine, text = '', stills = [] }) {
  const words = String(text ?? '').trim(), pictures = [];
  for (const s of stills.slice(0, STILLS)) pictures.push(await engine.picture(s));
  return { text: words ? await engine.text(words) : null, visual: pictures.length ? [middle(pictures), ...pictures] : null };
}

/**
 * As rows for 3-index/vectors.js put(). label: the engine's · keys: { x, v } the ids of the take's :x and :v strands
 * (without hash, as everywhere in the index) · store: the sharing point they were read from.
 */
export function rowsOf({ label, keys, vectors, store = null }) {
  const rows = [];
  if (vectors.text && keys.x) rows.push({ key: keys.x, part: 0, echo: label, store, vector: vectors.text });
  if (keys.v) (vectors.visual ?? []).forEach((vector, part) => rows.push({ key: keys.v, part, echo: label, store, vector }));
  return rows;
}
