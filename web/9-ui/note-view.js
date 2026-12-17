// note-view.js — a note shown whole in the single view: as Logseq shows it, and as it is written (05.12., user: „Import
//            von Logseq … mit eigenständigen Videodateien eingebettet … vollständig anzeigen können, md und wie in Logseq“).
//
// Purpose:   a note brought in is a Take of words; its own wavelet lies beside its context (4-save/save-take.js note).
//            Tapped in Similar it fills the single view's window – the window's form, as the picture of a take does:
//              outline   its title, the page's properties, then block by block with a bullet, nested by its depth;
//                        [[pages]] and #tags, links, TODO · DONE, headings, quotes, code; a wavelet it embeds that is a
//                        Take plays where it is embedded, one that is no Take yet stands there by its name (dashed)
//              written   the wavelet's own text, sign by sign (Markdown)
//            Touch (DESIGN grammar of touch: Position · touch = what happens):
//              the note · drag up or down = it scrolls (the browser's own scrolling)
//              the note · double tap = outline ↔ as written
//              a [[page]] or #tag · tap = its words come into the take window as the take now, Similar shows what
//                                         names it (as a result's words tapped do, gestures-take.js wordsOver)
//              a link · tap = its address opens in the browser
//              an embedded Take · tap = it plays there, with its sound · again = it rests
//              the note · swipe across = the next result or the one before (as every result shown single)
//              the note · tap = it is what ↑ on the button shares (as every result shown single)
//            Which Takes a note embeds: the lines laid on it (5-take/intake.js linePages) name them; a wavelet that
//            came in apart from its note is found by the name at its strand.
//              noteHtml(page, { takes, blocks })  → { html, links: [{ kind: 'words' | 'url', value }], embeds: [{ key, wavelet, as }] }
//              blocksOf(outline)          → [[id, text]] the blocks of a note that carry an id:: (17.12.)
//            A block reference ((id)) shows its block (17.12.): the first note shown with a reference reads my notes once
//            for blocks with an id:: (≤ BLOCKS_MOST = 3,000 notes, those that hold "id::" are read whole); tap = its words, as a page.
//              notePageOf(A)              → { open(entry), close(), shown(), turn(), tap(role), paint(L) }
// Depends:   browser; 1-model/markdown.js, 5-take/intake.js (nameKey), media.js, form.js, share-add.js (openPage)
// Test:      tests/outline.test.mjs (noteHtml, takesBeside); scrolling and playing need a browser.
// Limits:    the first 1 MiB of a note is read (media.js NOTE_READ) · ≤ BLOCKS_SHOWN = 2,000 blocks drawn, the rest
//            is said as a number (as written shows all that was read) · one embedded Take plays at a time ·
//            pictures and sound a note embeds stand there by name until a strand holds them (5-take/intake.js
//            sortWavelet) · a picture on the web is never loaded: its address stands there as a link · looking for a
//            wavelet by its name walks every chain once per note opened (10⁵ chains ≈ 20–50 ms on a phone) · a note has
//            no picture strand, so – as every take of words – it is not carried into the take window (similar-flow.js
//            toLine); its embedded takes are, each as the take it is.

import { readOutline } from '../1-model/markdown.js';
import { idKey } from '../1-model/ids.js';
import { nameKey } from '../5-take/intake.js';
import { outline as formPath } from './form.js';
import { openPage } from './share-add.js';

export const BLOCKS_SHOWN = 2000;
const WORDS_ROW = 44; // px at k = 1: the result's words lie along the window's lower edge (paint-similar.js), the note ends above them
const HIDDEN = /^(id|collapsed|heading|title|created-at|updated-at|background-color|logseq\..+|card-.+)$/i; // Logseq's own notes on a block: never shown
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const plainOf = (parts) => parts.map((p) => (p.t === 'text' || p.t === 'code' ? p.text : p.t === 'page' ? p.text || p.page : p.t === 'tag' ? p.tag : '')).join('').trim();

/**
 * The blocks of a note that carry an id:: (Logseq writes it when a block is referenced) → [[id, text]] – the text as it
 * reads, its marks aside, ≤ 280 characters (17.12., TODO journal: „a block reference shows its block“).
 */
export function blocksOf(outline) {
  const out = [];
  for (const b of outline?.blocks ?? []) {
    const id = b.props?.find((p) => p.key.toLowerCase() === 'id')?.value;
    if (!id) continue;
    const text = plainOf(b.parts).replace(/\s+/g, ' ').trim().slice(0, 280);
    if (text) out.push([String(id).toLowerCase(), text]);
  }
  return out;
}

/**
 * The note as HTML. page: { outline, text, raw } · takes: Map(nameKey → chain) – the wavelets it embeds that are Takes.
 * → { html, links, embeds } – links[i] and embeds[i] are what data-role="nlink:i" and "nembed:i" stand for.
 */
export function noteHtml(page, { takes = null, blocks: found = null } = {}) {
  const links = [], embeds = [], o = page.outline;
  if (page.raw || !o || (!o.blocks.length && !o.properties.length)) return { html: `<pre class="np-raw">${esc(page.text ?? '')}</pre>`, links, embeds };
  const link = (kind, value) => links.push({ kind, value }) - 1;
  const part = (p) => {
    if (p.t === 'text') { let h = esc(p.text).replace(/\n/g, '<br>'); if (p.b) h = `<b>${h}</b>`; if (p.i) h = `<i>${h}</i>`; if (p.s) h = `<s>${h}</s>`; if (p.h) h = `<mark>${h}</mark>`; return h; }
    if (p.t === 'code') return `<code>${esc(p.text)}</code>`;
    if (p.t === 'pre') return `<pre>${esc(p.text)}</pre>`;
    if (p.t === 'page') return `<span class="np-page" data-role="nlink:${link('words', p.page)}">${esc(p.text || p.page)}</span>`;
    if (p.t === 'tag') return `<span class="chip tag" data-role="nlink:${link('words', p.tag)}">${esc(p.tag)}</span>`;
    if (p.t === 'link') return `<span class="np-link" data-role="nlink:${link('url', p.url)}">${esc(p.text)}</span>`;
    if (p.t === 'embed') {
      const key = nameKey(p.file);
      if (!takes?.has(key)) return `<span class="np-file">${esc(p.file)}</span>`; // no Take of its own (yet): its name, dashed
      const i = embeds.push({ key, file: p.file, as: p.as }) - 1;
      return `<span class="np-embed" data-role="nembed:${i}" data-embed="${i}" data-name="${esc(p.file)}"><video playsinline preload="none" disablepictureinpicture disableremoteplayback></video></span>`;
    }
    if (p.t === 'ref') { const b = found?.get(String(p.id).toLowerCase()); return b ? `<span class="np-ref found" data-role="nlink:${link('words', b.text)}">${esc(b.text)}</span>` : `<span class="np-ref">((${esc(p.id.slice(0, 8))}))</span>`; } // a block reference shows its block once it is found (17.12.)
    if (p.t === 'macro') return `<span class="np-ref">{{${esc(p.name)}${p.text ? ` ${esc(p.text)}` : ''}}}</span>`;
    return '';
  };
  const propsHtml = (props) => { const shown = props.filter((x) => !HIDDEN.test(x.key)); return shown.length ? `<div class="np-props">${shown.map((x) => `<div><em>${esc(x.key)}</em><span>${x.parts.map(part).join('')}</span></div>`).join('')}</div>` : ''; };
  const block = (b) => {
    if (b.kind === 'rule') return `<div class="np-b np-rule" style="--d:${b.depth}"><hr></div>`;
    const cls = ['np-b', b.kind === 'heading' ? `np-h np-h${Math.min(b.level ?? 1, 4)}` : '', b.kind === 'quote' ? 'np-q' : '', b.task ? `np-${b.task}` : '', b.bare ? 'np-p' : ''].filter(Boolean).join(' ');
    const sign = b.bare ? '' : b.ordered != null ? `<i class="np-n">${b.ordered}.</i>` : '<i class="np-dot"></i>';
    return `<div class="${cls}" style="--d:${b.depth}">${sign}<div class="np-c">${b.task ? '<i class="np-box"></i>' : ''}${b.parts.map(part).join('')}${propsHtml(b.props)}</div></div>`;
  };
  const first = o.blocks[0], blocks = first?.kind === 'heading' && plainOf(first.parts) === o.title ? o.blocks.slice(1) : o.blocks; // a first heading that is the title: once
  const more = Math.max(0, blocks.length - BLOCKS_SHOWN);
  const html = `<div class="np-title">${esc(o.title)}</div>${propsHtml(o.properties)}${blocks.slice(0, BLOCKS_SHOWN).map(block).join('')}${more ? `<div class="np-more">+ ${more}</div>` : ''}`;
  return { html, links, embeds };
}

/**
 * The Takes a note embeds (05.12.): Map(nameKey → chain). chain: the note's chain · tables: the index's · wanted: the
 * nameKeys the note embeds. First what the lines laid on the note name (or on a chain it builds on: a changed
 * context keeps the note below), then – for what is still missing – any Take whose strand carries that name.
 */
export function takesBeside(chain, tables, wanted = []) {
  const out = new Map(), want = new Set(wanted);
  const named = (c) => [...(c?.defs?.values() ?? [])].filter((d) => (d.kind === 'v' || d.kind === 'a') && !d.echo && d.label).map((d) => nameKey(d.label));
  for (let c = chain, n = 0; c && n < 32; c = c.below ? tables.chains.get(c.below) : null, n++) {
    for (const k of tables.weave.get(c.key) ?? []) {
      const up = tables.chains.get(k);
      if (!up || up.below !== c.key || ![...up.defs.values()].every((d) => d.kind === 'chain')) continue; // a line on top of it: only references
      for (const d of up.defs.values()) {
        const take = d.name !== 'chain.1' && d.id ? tables.chains.get(idKey(d.id)) : null;
        for (const key of named(take)) if (!out.has(key)) out.set(key, take);
      }
    }
  }
  const missing = new Set([...want].filter((k) => !out.has(k)));
  if (missing.size) for (const c of tables.chains.values()) {
    for (const d of c.defs.values()) {
      if (!d.label || d.echo || (d.kind !== 'v' && d.kind !== 'a')) continue;
      const l = d.label.toLowerCase(), key = missing.has(l) ? l : l.includes('/') ? nameKey(l) : null; // cheap first: most names stand there as they are asked for
      if (key && missing.has(key)) { out.set(key, c); missing.delete(key); }
    }
    if (!missing.size) break;
  }
  return out;
}

/** The note of the result shown single: read when it is picked, drawn into its own element (#notepage), which stays while the surface repaints. */
export function notePageOf(A) {
  let page = null; // { key, name, text, outline, raw, takes, links, embeds }
  const el = () => document.querySelector('#notepage');
  const shown = () => Boolean(page?.outline && A.st.similar === 'single' && page.key === A.st.pick && A.st.dstrands?.x !== false);
  const videos = () => [...(el()?.querySelectorAll('video') ?? [])];
  const rest = () => { for (const v of videos()) v.pause(); };

  // the blocks my notes hold with an id:: (17.12.): looked for once, when a note first shows a reference
  const BLOCKS_MOST = 3000;
  let blocks = null, looking = null;
  const lookForBlocks = () => (looking ??= (async () => {
    const found = new Map();
    let n = 0;
    for (const chain of A.index?.tables.chains.values() ?? []) {
      if (n >= BLOCKS_MOST) break;
      const where = A.media.noteOf?.(chain);
      if (!where) continue;
      n += 1;
      const text = await A.media.noteText(where).catch(() => null);
      if (!text || !text.includes('id::')) continue;
      for (const [id, t] of blocksOf(readOutline(text, where.name))) if (!found.has(id)) found.set(id, { text: t });
    }
    blocks = found;
    if (page) { const root = el(); if (root) delete root.dataset.of; A.paint(); }
  })().catch(() => { blocks = new Map(); }));
  /** A result is picked: its note, if it has one, is read and shown. e: Similar's entry (or null). */
  async function open(e) {
    rest();
    const where = e?.chain ? A.media.noteOf?.(e.chain) : null;
    if (!where) { page = null; return A.paint(); }
    const mine = page = { key: e.key, name: where.name, text: null, outline: null, raw: false, takes: new Map(), links: [], embeds: [] };
    let text = null;
    try { text = await A.media.noteText(where); } catch (err) { console.warn('note', err); }
    if (page !== mine || text == null) return; // another result meanwhile, or the note lies where it cannot be read now: the window stays as it was
    mine.text = text;
    mine.outline = readOutline(text, where.name);
    if (!blocks && /\(\([0-9a-f]{8}-/i.test(text)) lookForBlocks(); // a block reference: my notes' blocks are looked for once
    mine.takes = takesBeside(e.chain, A.index.tables, mine.outline.embeds.map((x) => nameKey(x.file)));
    A.paint();
  }
  function close() { rest(); page = null; }
  /** Outline ↔ as written. */
  function turn() { if (!shown()) return null; rest(); page.raw = !page.raw; navigator.vibrate?.(8); return A.paint(); }

  /** A tap inside the note. role: 'nlink:i' | 'nembed:i' */
  function tap(role) {
    if (!shown()) return null;
    const [what, n] = role.split(':'), i = Number(n);
    if (what === 'nlink') {
      const l = page.links[i];
      if (!l) return null;
      navigator.vibrate?.(8);
      if (l.kind === 'url') return /^https?:\/\//i.test(l.value) ? openPage(l.value) : /^mailto:/i.test(l.value) ? (globalThis.location.href = l.value) : null;
      const words = String(l.value).replace(/[()[\]{}\r\n\t]/g, ' ').replace(/\s+/g, ' ').trim(); // a page's name as it may stand in ( )
      if (!words) return null;
      A.dispatch({ type: 'context', text: [`(${words})`, A.st.context].filter(Boolean).join(' ') }); // into the take window as the take now: Similar shows what names it
      globalThis.location.hash = 'many';
      return A.dispatch({ type: 'similar', level: 'many' });
    }
    if (what === 'nembed') return play(i);
    return null;
  }
  /** The embedded Take i: it plays where it stands, with its sound; tapped again it rests. */
  async function play(i) {
    const box = el()?.querySelector(`[data-embed="${i}"]`), v = box?.querySelector('video'), take = page?.takes.get(page.embeds[i]?.key), mine = page;
    if (!v || !take) return A.shake?.('context');
    navigator.vibrate?.(8);
    if (v.src) { if (v.paused) { for (const x of videos()) if (x !== v) x.pause(); v.play().catch(() => {}); } else v.pause(); return null; }
    const at = A.media.visualOf(take);
    const f = at ? await A.media.playable(at).catch(() => null) : null;
    if (page !== mine || !v.isConnected) return null;
    if (!f?.url) return A.shake?.('context');
    if (f.picture) { box.style.backgroundImage = `url("${f.url}")`; box.classList.add('pic'); return null; }
    for (const x of videos()) if (x !== v) x.pause();
    v.src = f.url; v.muted = false;
    v.onloadedmetadata = () => { if (v.videoWidth && v.videoHeight) box.style.setProperty('--ar', (v.videoWidth / v.videoHeight).toFixed(3)); };
    v.onplay = () => box.classList.add('on'); v.onpause = v.onended = () => box.classList.remove('on');
    return v.play().catch(() => { v.muted = true; return v.play().catch(() => {}); }); // a browser that lets nothing sound here: it plays silent
  }
  /** Each embedded Take gets its small picture (the wake) once the note is drawn; a Take that is a picture shows it. */
  function dress(root) {
    const mine = page;
    for (const [i, e] of mine.embeds.entries()) {
      const take = mine.takes.get(e.key), at = take ? A.media.visualOf(take) : null, box = root.querySelector(`[data-embed="${i}"]`);
      if (!box) continue;
      if (!at) { box.classList.add('still'); continue; } // a Take with no picture strand: its name stands there
      A.media.picOf(at).then((url) => { if (url && page === mine && box.isConnected) { const v = box.querySelector('video'); if (at.path.endsWith('.png')) { box.style.backgroundImage = `url("${url}")`; box.classList.add('pic'); } else if (v && !v.src) v.poster = url; } }, () => {});
    }
  }

  /** After every paint of the surface: the note's element lies where the single window is, in its form; its content changes only when the note does. */
  function paint(L) {
    const root = el();
    if (!root) return;
    const on = shown() && L?.singleBox && L.single;
    if (!on) { if (!root.hidden) { rest(); root.hidden = true; } if (!page && root.dataset.of) { root.innerHTML = ''; delete root.dataset.of; } return; }
    const d = L.singleBox, k = L.k ?? 1, F = L.single, inset = 1 - 2 ** (-1 / (F.n || 12)); // the form's corners: text keeps inside the square that fits into it
    root.hidden = false;
    Object.assign(root.style, { left: `${d.x}px`, top: `${d.y}px`, width: `${d.w}px`, height: `${d.h}px`, clipPath: `path('${formPath(F, 0, d.x, d.y)}')` });
    root.style.setProperty('--k', k.toFixed(3));
    root.style.setProperty('--px', `${(F.rx * inset + 10 * k).toFixed(1)}px`);
    root.style.setProperty('--py', `${(F.ry * inset + 10 * k).toFixed(1)}px`);
    root.style.setProperty('--low', `${(WORDS_ROW * k).toFixed(1)}px`);
    root.style.setProperty('--h', `${d.h.toFixed(1)}px`); // an embedded take is at most 78 % of the window high
    const of = `${page.key} ${page.raw ? 'raw' : 'outline'} ${page.takes.size} ${blocks?.size ?? '-'}`;
    if (root.dataset.of === of) return;
    const made = noteHtml(page, { takes: page.takes, blocks });
    page.links = made.links; page.embeds = made.embeds;
    root.innerHTML = `<div class="np-in${page.raw ? ' raw' : ''}">${made.html}</div>`;
    root.dataset.of = of;
    dress(root);
  }

  return { open, close, shown, turn, tap, paint };
}
