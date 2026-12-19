// likeness.js — the faces a take shows, each as 128 numbers: its likeness :~k (02.12., user: „Wenn gemeinsam Takes,
//              Bilder aufgenommen werden, erkennen und filtern, wer“ · „einen Namen eintippen, ein Profil oder ein Bild
//              von der Person und dann automatisch alle … finden“ · „auf jedem sharing point für seine“).
//
// Purpose:   a face in a picture becomes 128 numbers (face-api, MIT; its recognition net was trained by Davis King,
//            99.38 % on LFW). Two faces of the same person lie near: their distance (Euclid) is below SAME,
//            two different people mostly above 0.6 – but two faces in one photo of face-api's own samples lay 0.52 apart
//            (measured 02.12.), so SAME = 0.45: rather a person not found than a wrong name. A video gives one picture a second (≤ 8, frames.js); faces
//            that come again in the next pictures are one face (mergeStills), its numbers the middle of all.
//              likenessText / readLikeness   the file: echo/….k.sign, JSON { method, of, faces: [{ t, box, v }] } –
//                                            v = the 128 numbers as Int8 (× 254, ±0.5 is enough), base64: 172 chars
//              clusterFaces                  faces of many takes → groups of the same face (greedy: nearest middle)
//              votesOf / namesOf             a name only from what lies with the picture: a take or a post with
//                                            exactly one face and exactly one name in its words (@profile, [[Logseq]],
//                                            a someone's name) is a vote; a group takes the name most voted for (≥ 1,
//                                            and more than any other). Nothing is looked up outside the data.
//              likenessOf                    one visual → faces (engine + stills given in, as compute.js does)
//              pendingLikeness / computeLikeness   as landmarks: what is due, one take written as an echo into `own`
//            Where it is computed: by whoever computes for that sharing point – this device for its own takes
//            (9-ui/likeness-flow.js), the server for an export folder (gateway [Code SharingPoints]/likeness.mjs). The wavelet lies with
//            the take, so its groups and names stay with the sharing point the pictures are in.
// In / out:  see each function · faces: [{ t (ms), box: [x, y, w, h] (0…1 of the picture), v: Float32Array(128) }]
// Depends:   4-save/add-echo.js, compute.js (pendingLandmarks) · given in: engine { label, detect(image) → [{ box, v }] }
// Test:      tests/likeness.test.mjs
// Limits:    ≈ 0.7 s a picture of 1920 px on one core of a server (measured 02.12., Node 22, WebAssembly, 3 faces);
//            a phone ≈ 1–3 s (estimate) → a take of 4 s ≈ 4 pictures ≈ 4–12 s · faces smaller than ≈ 40 px are not
//            found · a wavelet ≈ 0.3 KB a face · clusterFaces is greedy: 10⁴ faces ≈ 10⁴ × groups comparisons (≈ 50 ms
//            for 10⁴ faces in 500 groups, estimate) · twins, masks, side views and very young children fail more often.

import { addEcho } from '../4-save/add-echo.js';
import { pendingLandmarks } from './compute.js';
import { writeId } from '../1-model/ids.js';

export const LIKENESS = Object.freeze({ method: 'likeness face-api 1.7.15', same: 0.45, size: 128, scale: 254, least: 0.5 });

/** Euclid between two faces' numbers. */
export function dist(a, b) {
  let s = 0;
  for (let i = 0; i < a.length; i++) { const d = a[i] - b[i]; s += d * d; }
  return Math.sqrt(s);
}

const b64 = (bytes) => (typeof Buffer !== 'undefined' ? Buffer.from(bytes).toString('base64') : btoa(String.fromCharCode(...bytes)));
const unb64 = (s) => (typeof Buffer !== 'undefined' ? new Uint8Array(Buffer.from(s, 'base64')) : Uint8Array.from(atob(s), (c) => c.charCodeAt(0)));
/** 128 numbers → base64 of Int8 (× 254). */
export function packFace(v) { const q = new Int8Array(v.length); for (let i = 0; i < v.length; i++) q[i] = Math.max(-127, Math.min(127, Math.round(v[i] * LIKENESS.scale))); return b64(new Uint8Array(q.buffer)); }
export function unpackFace(s) { const q = new Int8Array(unb64(s).buffer); return Float32Array.from(q, (x) => x / LIKENESS.scale); }

const r4 = (x) => Math.round(x * 1e4) / 1e4;
/** The wavelet of a likeness. of: the strand it came from (":v.1") · faces as above. */
export function likenessText({ method = LIKENESS.method, of = '', faces = [] }) {
  return JSON.stringify({ method, of, faces: faces.map((f) => ({ t: Math.round(f.t ?? 0), box: (f.box ?? []).map(r4), n: f.n ?? 1, v: packFace(f.v) })) });
}
export function readLikeness(text) {
  const o = JSON.parse(typeof text === 'string' ? text : new TextDecoder().decode(text));
  return { method: o.method, of: o.of, faces: (o.faces ?? []).map((f) => ({ t: f.t, box: f.box, n: f.n ?? 1, v: unpackFace(f.v) })) };
}

/** Faces of several pictures of one visual → one face per person seen: [{ t (first seen), box, v (middle), n (pictures) }]. */
export function mergeStills(stills, same = LIKENESS.same) {
  const tracks = [];
  for (const { t, faces } of stills) {
    const used = new Set();
    for (const f of faces) {
      let best = null, bd = Infinity;
      tracks.forEach((tr, i) => { if (used.has(i)) return; const d = dist(tr.v, f.v); if (d < bd) { bd = d; best = i; } });
      if (best != null && bd < same) {
        const tr = tracks[best], n = tr.n + 1; used.add(best);
        tr.v = Float32Array.from(tr.v, (x, i) => (x * tr.n + f.v[i]) / n); tr.n = n;
      } else { tracks.push({ t, box: f.box, v: Float32Array.from(f.v), n: 1 }); used.add(tracks.length - 1); }
    }
  }
  return tracks;
}

/** faces: [{ key, i, v }] (key: the take, i: its face) → groups: [{ id, v (middle), faces: [{ key, i }] }]; each face in one, never two of one take in a group. */
export function clusterFaces(faces, same = LIKENESS.same) {
  const groups = [];
  for (const f of faces) {
    let best = null, bd = Infinity;
    for (const g of groups) { if (g.faces.some((x) => x.key === f.key)) continue; const d = dist(g.v, f.v); if (d < bd) { bd = d; best = g; } } // two faces of one take are two people
    if (best && bd < same) { const n = best.faces.length + 1; best.v = Float32Array.from(best.v, (x, i) => (x * (n - 1) + f.v[i]) / n); best.faces.push({ key: f.key, i: f.i }); }
    else groups.push({ id: groups.length + 1, v: Float32Array.from(f.v), faces: [{ key: f.key, i: f.i }] });
  }
  return groups;
}

/** The names that lie with a picture: @profile, [[Logseq]], and words that are a someone's name (known: a Set of lower case names). */
export function namesIn(words = [], known = new Set()) {
  const out = new Set();
  for (const w0 of words) {
    const w = String(w0).trim();
    const at = /^@([\w.]{2,30})$/.exec(w), page = /^\[\[([^\]]{2,60})\]\]$/.exec(w);
    if (at) out.add('@' + at[1].toLowerCase());
    else if (page) out.add(page[1]);
    else if (known.has(w.toLowerCase())) out.add(w);
  }
  return [...out];
}

/** items: [{ key, faces: n, names: [...] }] → votes [{ key, i: 0, name }] – only one face and one name together count. */
export function votesOf(items) {
  return items.filter((x) => x.faces === 1 && (x.names ?? []).length === 1).map((x) => ({ key: x.key, i: 0, name: x.names[0] }));
}

/** groups (clusterFaces) + votes → Map group id → name (the most voted; a tie names nothing). off: names never given (a person who said no). */
export function namesOf(groups, votes, off = new Set()) {
  const where = new Map();
  for (const g of groups) for (const f of g.faces) where.set(`${f.key}|${f.i}`, g.id);
  const tally = new Map();
  for (const v of votes) {
    if (off.has(String(v.name).toLowerCase())) continue;
    const g = where.get(`${v.key}|${v.i}`);
    if (g == null) continue;
    const t = tally.get(g) ?? new Map(); t.set(v.name, (t.get(v.name) ?? 0) + 1); tally.set(g, t);
  }
  const out = new Map();
  for (const [g, t] of tally) {
    const sorted = [...t].sort((a, b) => b[1] - a[1]);
    if (sorted.length === 1 || sorted[0][1] > sorted[1][1]) out.set(g, sorted[0][0]);
  }
  return out;
}

/** One visual → its faces. stills(blob) → [{ t, image }] · engine.detect(image) → [{ box, v }] (score ≥ LIKENESS.least kept by the engine). */
export async function likenessOf({ blob, engine, stills, signal = null }) {
  const seen = [];
  for (const s of await stills(blob)) {
    if (signal?.aborted) throw new Error('likeness: stopped');
    seen.push({ t: s.t ?? 0, faces: await engine.detect(s.image) });
  }
  return mergeStills(seen);
}

/** What is due: every visual one may read that has no :~k by this method yet (the same walk as for landmarks). */
export const pendingLikeness = (index, { method = LIKENESS.method, may } = {}) => pendingLandmarks(index, { method, may, kind: 'k' });

/** One take: its faces into echo/….k.sign, one chain on top, into `own` (as computeLandmarks). → { echo, chain, faces } */
export async function computeLikeness({ item, stores, own, engine, stills, device, person, markKnot = null, now = Date.now(), signal = null }) {
  const from = stores.get(item.visual.store), chains = stores.get(item.chain.store);
  if (!from || !chains) throw new Error(`likeness: store not open: ${item.visual.store}`);
  const type = /\.(jpe?g)$/i.test(item.visual.path) ? 'image/jpeg' : /\.png$/i.test(item.visual.path) ? 'image/png' : 'video/mp4';
  const blob = new Blob([await from.read(item.visual.path)], { type });
  const faces = await likenessOf({ blob, engine, stills, signal });
  const bytes = new TextEncoder().encode(likenessText({ method: engine.label ?? LIKENESS.method, of: `:${item.name}`, faces }));
  const out = await addEcho({ own, source: chains, chainPath: item.chain.path, from: item.name, kind: 'k', bytes, echo: engine.label ?? LIKENESS.method, device, person, markKnot, now });
  return { ...out, faces, of: writeId(item.id) };
}
