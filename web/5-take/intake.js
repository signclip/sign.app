// intake.js — a file from outside becomes a Take (27.11., user): dropped onto the window, shared from another app.
//
// Purpose:   three ways bring content in, and each does one thing:
//              Plus (sharing menu)      a whole folder, disk or account as a sharing point: stays where it lies
//              drop onto the Take       single files: each becomes a Take here, ← was already done, ↑ shares it on
//              shared from another app  the same as a drop (installed web app: manifest share_target; native: later)
//            What a file becomes:
//              .mp4 (video)             a Take with :v, its context = the words of the file name
//              .md .markdown .txt       a Take of words: title, [[pages]] and #tags (1-model/markdown.js)
//              .html .htm, a shared post a Take of words too (28.11., user: "Seiten und Social Media hinzufügen"): title,
//                                       description, headings, #tags and the most frequent words of the text (readPage);
//                                       a post shared from another app (text, link) arrives as such a page (sw.js)
//              anything else            refused with its reason — no strand holds it yet (pictures, PDF, DCP, sound
//                                       in other forms): which strand does is a decision of the schema, not of this file
//            Its own name stands at its strand as Bezeichnung: :v.1(Urlaub_Ostsee.mp4). Where it came from – source,
//            earlier folder, path – is written as sharing writes where something went (G4a, from → to), lowest in the
//            chain because it is the first step: {:v.1} {:sharing-point.1} {:sharing-point.2}, to = this device.
//            The browser never says from which folder a dropped or shared file came (name, size, type, date only):
//            then there is no such line. The file stays an original (no ~).
//            sortFile decides, takeFromFile saves; both know no screen.
// Depends:   4-save/save-take.js, 1-model/markdown.js
// Test:      tests/intake.test.mjs
// Limits:    a file is read whole into memory: ≈ 2 × its size for a moment, so a phone takes ≈ 200–500 MB at once;
//            larger files need reading in pieces (the sealed pieces of 8 MiB are there, the stores still take a file
//            whole) · the length of a video is given by the caller (the browser reads it from the file) ·
//            at most 12 words of a file name go into the context.

import { saveTake } from '../4-save/save-take.js';
import { readMarkdown, noteContext } from '../1-model/markdown.js';
import { limit, LIMITS } from '../1-model/limits.js';

const WORD = /[\p{L}\p{N}][\p{L}\p{N}\-]*/gu;
const dec = new TextDecoder();
export const MOST_AT_ONCE = LIMITS.intake.value; // the preselection, 500 MiB; what counts: limit('intake')

/** The words of a file name, without its ending: 'Urlaub_Ostsee 2024.mp4' → '(Urlaub Ostsee 2024)'. */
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

/** What a file becomes. file: { name, type, size } → { as: 'v' | 'note' } or { refused: reason } */
export function sortFile({ name = '', type = '', size = 0 }) {
  const ext = /\.([A-Za-z0-9]{1,8})$/.exec(name)?.[1]?.toLowerCase() ?? '';
  if (size > limit('intake')) return { refused: 'too large to read at once' };
  if (ext === 'mp4' || type === 'video/mp4') return { as: 'v' };
  if (['md', 'markdown', 'txt'].includes(ext) || type === 'text/markdown' || type === 'text/plain') return { as: 'note' };
  if (['html', 'htm'].includes(ext) || type === 'text/html') return { as: 'page' };
  return { refused: `no strand for .${ext || type || '?'} yet` };
}

/**
 * Save one file as a Take. file: { name, type, size, bytes } · lengthMs: of a video · from: where it came from
 * ({ label, path, id }: a folder brought in by Plus, later a sending app or a link) – missing = not known (the browser
 * names no folder for a dropped or shared file) · the rest as saveTake.
 * → { saved (what saveTake gives), as } or { refused }
 */
export async function takeFromFile(file, { store, device, person, deviceKey = null, now = Date.now(), lengthMs = 0, cell = null, from = null }) {
  const sorted = sortFile(file);
  if (sorted.refused) return sorted;
  const context = sorted.as === 'note' ? noteContext(readMarkdown(dec.decode(file.bytes), file.name)) : sorted.as === 'page' ? noteContext(readPage(dec.decode(file.bytes), file.name)) : nameContext(file.name);
  if (sorted.as !== 'v' && context === '()') return { refused: 'no words in this note' };
  // its name stands at its strand (:v.1(name)); where it came from is the from → to line of sharing (G4a), only when known
  const kind = sorted.as === 'v' ? 'v' : 'x'; // a page, a post: words, like a note
  const origin = from ? { label: from.label ?? null, path: from.path ?? null, id: from.id ?? null, what: [`${kind}.1`] } : null;
  const saved = await saveTake({ store, device, person, deviceKey, now, cell, lengthMs, context, video: kind === 'v' ? file.bytes : null, from: origin, names: { [kind]: nameLabel(file.name) } });
  return { saved, as: sorted.as };
}
