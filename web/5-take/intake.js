// intake.js — a wavelet from outside becomes a Take (27.11., user): dropped onto the window, shared from another app.
//
// Purpose:   three ways bring content in, and each does one thing:
//              Plus (sharing menu)      a whole folder, disk or account as a sharing point: stays where it lies
//              drop onto the Take       single files: each becomes a Take here, ← was already done, ↑ shares it on
//              shared from another app  the same as a drop (installed web app: manifest share_target; native: later)
//            What a wavelet becomes:
//              .mp4 (video)             a Take with :v, its context = the words of the wavelet name
//              .md .markdown .txt       a Take of words: title, [[pages]] and #tags (1-model/markdown.js)
//              .html .htm, a shared post a Take of words too (28.11., user: "Seiten und Social Media hinzufügen"): title,
//                                       description, headings, #tags and the most frequent words of the text (readPage);
//                                       a post shared from another app (text, link) arrives as such a page (sw.js)
//              anything else            refused with its reason — no strand holds it yet (pictures, PDF, DCP, sound
//                                       in other forms): which strand does is a decision of the schema, not of this wavelet
//            Its own name stands at its strand as Bezeichnung: :v.1(Urlaub_Ostsee.mp4). Where it came from – source,
//            earlier folder, path – is written as sharing writes where something went (G4a, from → to), lowest in the
//            chain because it is the first step: {:v.1} {:sharing-point.1} {:sharing-point.2}, to = this device.
//            The browser never says from which folder a dropped or shared wavelet came (name, size, type, date only):
//            then there is no such line. The wavelet stays an original (no ~).
//            sortWavelet decides, takeFromFile saves; both know no screen.
//            05.12. (user: „Import von Logseq … mit eigenständigen Videodateien eingebettet … vollständig anzeigen“):
//              a note keeps its own wavelet beside its context (:x.2(Name.md), save-take.js note) – so it is shown whole;
//              its time is the day it is from, where the note says it (a journal's name, date::), else now;
//              a wavelet a note embeds (![…](../assets/clip.mp4)) stays a Take of its own – its context: the words of
//              its name, the note's title and the words of the block that embeds it (besideOf);
//              the note and the wavelets it embeds are joined by a line on top of the note (linePages, add-line.js):
//                :chain.1!(the note)  :chain.2!(clip one)  :chain.3!(clip two)
//                {:chain.2} {:chain.3}'t(…)      in the order the note embeds them
//                {:chain.1}
//              a wavelet that came in earlier is found by its name at its strand and joined the same way.
// Depends:   4-save/save-take.js, 4-save/add-line.js, 1-model/markdown.js
// Test:      tests/intake.test.mjs, tests/outline.test.mjs
// Limits:    a note up to OUTLINE_MOST = 4 MiB is read for what it embeds and for its day, a longer one by its words ·
//            a wavelet is read whole into memory: ≈ 2 × its size for a moment, so a phone takes ≈ 200–500 MB at once;
//            larger wavelets need reading in pieces (the ambered pieces of 8 MiB are there, the stores still take a wavelet
//            whole) · the length of a video is given by the caller (the browser reads it from the wavelet) ·
//            at most 12 words of a wavelet name go into the context.

import { saveTake } from '../4-save/save-take.js';
import { addLine } from '../4-save/add-line.js';
import { readMarkdown, noteContext, readOutline, whenOf, besideWords, signedPage } from '../1-model/markdown.js';
import { limit, LIMITS } from '../1-model/limits.js';

const WORD = /[\p{L}\p{N}][\p{L}\p{N}\-]*/gu;
const dec = new TextDecoder();
export const MOST_AT_ONCE = LIMITS.intake.value; // the preselection, 500 MiB; what counts: limit('intake')
export const OUTLINE_MOST = 4 * 2 ** 20; // a note up to 4 MiB is read block by block when it comes in (≈ 0.3 s, a phone ≈ 1 s); a longer one comes in by its words alone

/** The words of a wavelet name, without its ending: 'Urlaub_Ostsee 2024.mp4' → '(Urlaub Ostsee 2024)'. */
export function nameContext(name) {
  const words = [...new Set(String(name).replace(/\.[A-Za-z0-9]{1,8}$/, '').replace(/_/g, ' ').normalize('NFC').match(WORD) ?? [])].slice(0, 12);
  return words.length ? `(${words.join(' ')})` : '';
}

/** A name as it may stand in ( ): no brackets, one line, ≤ 120 characters. */
export const nameLabel = (name) => String(name || 'file').replace(/[()[\]{}\r\n\t]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 120) || 'file';

const STOP = new Set(['und', 'oder', 'aber', 'der', 'die', 'das', 'den', 'dem', 'des', 'ein', 'eine', 'einer', 'eines', 'ist', 'sind', 'war', 'mit', 'von', 'für', 'auf', 'aus', 'bei', 'nach', 'über', 'auch', 'nicht', 'noch', 'wie', 'wir', 'ihr', 'sie', 'ich', 'du', 'es', 'dass', 'this', 'that', 'with', 'from', 'have', 'your', 'the', 'and', 'for', 'are', 'you']);
const ENTITY = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' };
const unescape = (t) => t.replace(/&(#x?[0-9a-f]+|\w+);/gi, (m, e) => (e[0] === '#' ? String.fromCodePoint(e[1] === 'x' || e[1] === 'X' ? parseInt(e.slice(2), 16) : Number(e.slice(1))) : ENTITY[e.toLowerCase()] ?? m));
/**
 * A web page or a post as a note (28.11.): title (or og:title, or the first heading, or the name), its description
 * and headings as pages, #tags and the 12 most frequent words of 4 letters or more as tags. Scripts, styles and
 * markup never count. → { title, links, tags, lines } (as readMarkdown)
 */
export function readPage(html, name = '') {
  const s = String(html).replace(/<(script|style|noscript|svg)[\s\S]*?<\/\1>/gi, ' ').replace(/<!--[\s\S]*?-->/g, ' ');
  const meta = (k) => unescape(new RegExp(`<meta[^>]+(?:property|name)=["']${k}["'][^>]*content=["']([^"']*)["']`, 'i').exec(s)?.[1] ?? new RegExp(`<meta[^>]+content=["']([^"']*)["'][^>]*(?:property|name)=["']${k}["']`, 'i').exec(s)?.[1] ?? '').trim();
  const text = (t) => unescape(t.replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ').trim();
  const heads = [...s.matchAll(/<h[1-3][^>]*>([\s\S]*?)<\/h[1-3]>/gi)].map((m) => text(m[1])).filter(Boolean);
  const title = meta('og:title') || text(/<title[^>]*>([\s\S]*?)<\/title>/i.exec(s)?.[1] ?? '') || heads[0] || name.replace(/\.html?$/i, '').replace(/_/g, ' ');
  const body = text(/<body[^>]*>([\s\S]*)<\/body>/i.exec(s)?.[1] ?? s);
  const count = new Map();
  for (const w of body.toLocaleLowerCase('de').match(WORD) ?? []) if (w.length >= 4 && !STOP.has(w)) count.set(w, (count.get(w) ?? 0) + 1);
  const often = [...count].sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1)).slice(0, 12).map(([w]) => w);
  const hashtags = [...new Set([...body.matchAll(/(?:^|\s)#([\p{L}\p{N}][\p{L}\p{N}_]*)/gu)].map((m) => m[1]))];
  const description = meta('og:description') || meta('description');
  return { title: title.trim(), links: [...new Set([description, ...heads.slice(0, 4)].filter(Boolean).map((x) => x.slice(0, 80)))], tags: [...new Set([...hashtags, ...often])], lines: body.length };
}

/** What a wavelet becomes. file: { name, type, size } → { as: 'v' | 'note' } or { refused: reason } */
export function sortWavelet({ name = '', type = '', size = 0 }) {
  const ext = /\.([A-Za-z0-9]{1,8})$/.exec(name)?.[1]?.toLowerCase() ?? '';
  if (size > limit('intake')) return { refused: 'too large to read at once' };
  if (ext === 'mp4' || type === 'video/mp4') return { as: 'v' };
  if (['md', 'markdown', 'txt'].includes(ext) || type === 'text/markdown' || type === 'text/plain') return { as: 'note' };
  if (['html', 'htm'].includes(ext) || type === 'text/html') return { as: 'page' };
  return { refused: `no strand for .${ext || type || '?'} yet` };
}

/** A wavelet's name as notes and strands are compared by it: its last part, as it stands at a strand, small letters. */
export const nameKey = (name) => nameLabel(String(name).split(/[\\/]/).pop()).toLowerCase();
const noteEnding = (name) => { const end = /\.([A-Za-z0-9]{1,8})$/.exec(name)?.[1]?.toLowerCase(); return ['md', 'markdown', 'txt'].includes(end) ? end : 'md'; };

/**
 * What the notes of one intake say about the wavelets beside them (05.12.). notes: [{ name, text }] →
 * { outlines: [outline] (one per note, in their order) · words: Map(nameKey → words) · made: Map(nameKey → ms) · wanted: Set(nameKey) }
 * – per embedded wavelet the words of the first note that embeds it and that note's day; wanted = every wavelet a note embeds.
 */
export function besideOf(notes) {
  const outlines = [], words = new Map(), made = new Map(), wanted = new Set(), at = new Map();
  for (const n of notes) outlines.push(n.text.length <= OUTLINE_MOST ? readOutline(n.text, n.name) : { title: '', properties: [], blocks: [], embeds: [], lines: 0 });
  const dunes = dunesOf(outlines);
  for (const [i, n] of notes.entries()) {
    const outline = outlines[i], when = whenOf(outline, n.name), where = duneOfNote(outline, dunes);
    for (const e of outline.embeds) {
      const key = nameKey(e.file);
      wanted.add(key);
      if (!words.has(key)) words.set(key, besideWords(outline, e.file));
      if (when != null && !made.has(key)) made.set(key, when);
      if (where && !at.has(key)) at.set(key, where);
    }
  }
  return { outlines, words, made, wanted, at };
}

/** A number of a position: '50,94' or 50.94 → 50.94, else null. */
const degree = (v) => { const x = Number(String(v ?? '').replace(',', '.').trim()); return Number.isFinite(x) ? x : null; };
/**
 * The dunes the notes describe (06.12., my exports: a page '📍 • Köln' with lat:: and lng:: in one of its blocks) →
 * Map(name in small letters → { lat, lon }).
 */
export function dunesOf(outlines) {
  const out = new Map();
  for (const o of outlines) {
    const s = signedPage(o.title);
    if (s?.sign !== '📍') continue;
    const props = [...o.properties, ...o.blocks.flatMap((b) => b.props)], get = (...keys) => degree(props.find((p) => keys.includes(p.key.toLowerCase()))?.value);
    const lat = get('lat', 'latitude', 'breite'), lon = get('lng', 'lon', 'long', 'longitude', 'länge');
    if (lat != null && lon != null && Math.abs(lat) <= 90 && Math.abs(lon) <= 180) out.set(s.name.toLowerCase(), { lat, lon, name: s.name });
  }
  return out;
}
/** Where a note was made: the first dune it names – as a page ([[📍 • Köln]]) or as a tag (#Köln) – that dunesOf knows. */
export function duneOfNote(outline, dunes) {
  if (!dunes.size) return null;
  for (const b of outline.blocks) for (const p of [...b.parts, ...b.props.flatMap((x) => x.parts)]) {
    const name = p.t === 'page' ? signedPage(p.page)?.name ?? p.page : p.t === 'tag' ? signedPage(p.tag)?.name ?? p.tag : null;
    const d = name && dunes.get(String(name).toLowerCase());
    if (d) return d;
  }
  return null;
}

/**
 * Save one wavelet as a Take. file: { name, type, size, bytes } · lengthMs: of a video · from: where it came from
 * ({ label, path, id }: a folder brought in by Plus, later a sending app or a link) – missing = not known (the browser
 * names no folder for a dropped or shared wavelet) · made: when it was made, if known (ms) · beside: words a note says
 * about this wavelet (besideOf) – they join the words of its name · outline: the note read already (else it is read here) ·
 * the rest as saveTake.
 * → { saved (what saveTake gives), as, embeds: [nameKey] (a note: the wavelets it embeds) } or { refused }
 */
export async function takeFromFile(file, { store, device, person, markKnot = null, now = Date.now(), lengthMs = 0, cell = null, from = null, made = null, beside = [], outline = null }) {
  const sorted = sortWavelet(file);
  if (sorted.refused) return sorted;
  const text = sorted.as === 'v' ? null : dec.decode(file.bytes);
  const seen = new Set(), own = [...nameContext(file.name).slice(1, -1).split(' '), ...beside].filter((w) => w && !seen.has(w.toLowerCase()) && seen.add(w.toLowerCase())); // a video: the words of its name, then what a note says about it – each once, however it is written
  const context = sorted.as === 'note' ? noteContext(readMarkdown(text, file.name)) : sorted.as === 'page' ? noteContext(readPage(text, file.name)) : own.length ? `(${own.join(' ')})` : '';
  if (sorted.as !== 'v' && context === '()') return { refused: 'no words in this note' };
  // its name stands at its strand (:v.1(name)); where it came from is the from → to line of sharing (G4a), only when known
  const kind = sorted.as === 'v' ? 'v' : 'x'; // a page, a post: words, like a note
  const read = sorted.as !== 'note' ? null : outline ?? (file.bytes.length <= OUTLINE_MOST ? readOutline(text, file.name) : null);
  const note = sorted.as === 'note' ? { bytes: file.bytes, name: nameLabel(file.name), ext: noteEnding(file.name) } : null; // the note's own wavelet, kept as it came (05.12.): :x.2(name)
  const origin = from ? { label: from.label ?? null, path: from.path ?? null, id: from.id ?? null, what: [note ? 'x.2' : `${kind}.1`] } : null; // what came from there: the wavelet itself
  const saved = await saveTake({ store, device, person, markKnot, now, made: made ?? (note ? whenOf(read, file.name) : null), cell, lengthMs, context, video: kind === 'v' ? file.bytes : null, from: origin, names: note ? {} : { [kind]: nameLabel(file.name) }, note });
  return { saved, as: sorted.as, embeds: (read?.embeds ?? []).map((e) => nameKey(e.file)) };
}

/**
 * Notes and the wavelets they embed, joined (05.12.): for every note a line on top of it, its embedded Takes in the
 * note's order (add-line.js). pages: [{ chain: path in own, embeds: [nameKey] }] · takes: Map(nameKey → { store, path })
 * – the chains of the wavelets that are Takes (this intake's, and earlier ones found by their name) · own: where the
 * notes lie and the lines go. A note none of whose wavelets is a Take gets no line.
 * → [{ page, chain (the line's path), joined: how many }]
 */
export async function linePages({ own, pages, takes, device, person, markKnot = null, now = Date.now() }) {
  const out = [];
  for (const page of pages) {
    const found = [...new Set(page.embeds)].map((key) => takes.get(key)).filter(Boolean);
    if (!found.length) continue;
    const elements = [];
    for (const t of found) elements.push({ bytes: await (t.store ?? own).read(t.path) });
    const { chain } = await addLine({ own, chainPath: page.chain, elements, together: false, device, person, markKnot, now });
    out.push({ page: page.chain, chain, joined: elements.length });
  }
  return out;
}
