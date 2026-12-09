// markdown.js — a note written in Markdown (Logseq, Obsidian, any editor) read for Sign: its words, what it links to,
//            and its outline as it is written.
//
// Purpose:   .sign has its own notation; Markdown is not part of it. A note comes in as a Take of words: its title,
//            the pages it links to ([[Page]]) and its tags (#tag) become its context. Two notes that name the same
//            page then hold the same words — that is the link, found by Similar like everything else, with no table
//            of its own.
//              readMarkdown(text, name) → { title, links, tags, lines }
//              noteContext(note)        → '(Title words Linked page words tag)'   one row, all on one level
//            05.12. (user: „Import von Logseq … mit eigenständigen Videodateien eingebettet … vollständig anzeigen
//            können, md und wie in Logseq“): the note's own wavelet is kept beside its context (4-save/save-take.js
//            note: :x.2(Name.md), bytes as they came), and it is read block by block to be shown as Logseq shows it:
//              readOutline(text, name)  → { title, properties: [{ key, value, parts }], blocks, embeds, lines }
//                block  { depth, kind: 'block' | 'heading' | 'quote' | 'rule', level, task, ordered, bare, parts, props }
//                part   { t: 'text', text, b, i, s, h } · { t: 'code', text } · { t: 'pre', text, lang } ·
//                       { t: 'page', page, text } · { t: 'tag', tag } · { t: 'link', text, url } ·
//                       { t: 'embed', wavelet, text, as: 'video' | 'picture' | 'sound' | 'wavelet' } ·
//                       { t: 'ref', id } · { t: 'macro', name, text }
//                embeds [{ wavelet, as }] every wavelet the note embeds from beside it, each once, in its order
//              whenOf(outline, name)    → ms: the day a journal page is named after, or its date property · null
//              besideWords(outline, wavelet) → the title and the words of the block that embeds this wavelet (≤ 24)
//            What Logseq writes and is read here: a block per "- " line, nested by its indent (a tab or spaces);
//            more lines of a block under it; key:: value (the page's own at the top, a block's under it); TODO DONE …;
//            # headings; > quotes; ``` code; [[Page]] · [text]([[Page]]) · #tag · #[[two words]] · ((block)) ·
//            {{embed [[Page]]}} {{video url}} · ![alt](../assets/file.mp4){:height 1} · **b** *i* ~~s~~ ^^h^^ `code`.
//            Plain Markdown without bullets (Obsidian, any editor) is read too: paragraphs, headings, lists, a
//            front matter between --- lines.
// Depends:   —
// Test:      tests/e2e-on.test.mjs (words), tests/outline.test.mjs (outline)
// Limits:    a note of 100 KB ≈ 1 ms for its words, ≈ 15 ms for its outline · at most 60 words go into the context (a
//            name of a wavelet holds ≤ 255 bytes; the row in the .x.sign keeps all 60) · code is never searched for links ·
//            a link is read, never followed · marks inside marks (**a *b* c**) are read one level deep · tables,
//            footnotes and org-mode wavelets stay text · a block reference ((…)) is shown as it is, its block is not
//            looked up · HTML in a note stays text, except video, audio and img with a wavelet from beside it.

const WORD = /[\p{L}\p{N}][\p{L}\p{N}\-_.]*/gu;
const wordsIn = (s) => String(s).normalize('NFC').match(WORD) ?? [];
export const MOST_WORDS = 60;
export const BESIDE_WORDS = 24;

/** A page's name from its wavelet's name: 'pages/Projekt___Sign.md' → 'Projekt/Sign' (Logseq writes "/" as "___" or %2F). */
export function pageName(name) {
  let n = String(name).split('/').pop().replace(/\.(md|markdown|org|txt)$/i, '').replace(/___/g, '/');
  try { n = decodeURIComponent(n); } catch { /* as it is */ }
  return n.replace(/%2F/gi, '/').trim();
}

const withoutCode = (text) => String(text).replace(/```[\s\S]*?```/g, '').replace(/`[^`\n]*`/g, '');
/** The title: the first # heading at the margin, else title::, else the wavelet's name (journals: 2026_05_14 → 2026 05 14). */
const titleOf = (body, name) => (/^#\s+(.+)$/m.exec(body)?.[1] ?? /^title::\s*(.+)$/m.exec(body)?.[1] ?? pageName(name).replace(/_/g, ' ')).trim();

/** text: the wavelet · name: its wavelet name ('Projekt Sign.md', journals '2026_05_14.md'). */
export function readMarkdown(text, name = '') {
  const body = withoutCode(text);
  const links = [...new Set([...body.matchAll(/\[\[([^\[\]]+)\]\]/g)].map((m) => m[1].split('|')[0].trim()))];
  const tags = [...new Set([...body.matchAll(/(?:^|\s)#([\p{L}\p{N}][\p{L}\p{N}\-_/]*)/gu)].map((m) => m[1]))];
  return { title: titleOf(body, name), links, tags, lines: body.split('\n').filter((l) => l.trim()).length };
}

/** The context of a note: every word once, title first. */
export function noteContext(note) {
  const words = [...new Set([note.title, ...note.links, ...note.tags].flatMap(wordsIn))].slice(0, MOST_WORDS);
  return `(${words.join(' ')})`;
}

/** Which notes link to which: [{ from, to }] by title, only to notes that are there (for a picture of the net). */
export function linksAmong(notes) {
  const titles = new Map(notes.map((n) => [n.title.toLowerCase(), n.title]));
  return notes.flatMap((n) => n.links.filter((l) => titles.has(l.toLowerCase())).map((l) => ({ from: n.title, to: titles.get(l.toLowerCase()) })));
}

// ---------- the outline (05.12.): the note as it is written, block by block ----------

const VIDEO = ['mp4', 'm4v', 'mov', 'webm'], PICTURE = ['jpg', 'jpeg', 'png', 'gif', 'webp', 'avif', 'heic', 'svg'], SOUND = ['mp3', 'm4a', 'wav', 'ogg', 'opus', 'flac', 'aac'];
/** What a wavelet is, by its ending: 'video' | 'picture' | 'sound' | 'wavelet'. */
export function embedKind(name) {
  const end = /\.([A-Za-z0-9]{1,8})$/.exec(String(name))?.[1]?.toLowerCase();
  return VIDEO.includes(end) ? 'video' : PICTURE.includes(end) ? 'picture' : SOUND.includes(end) ? 'sound' : 'file';
}
/** Does a link's target lie beside the note (a path, file:, Logseq's assets:) and not on the web? */
const beside = (target) => !/^[a-z][a-z0-9+.-]*:/i.test(target) || /^(file|assets):/i.test(target);
/** A wavelet's own name out of a link's target: '../assets/zweites%20video.mp4' → 'zweites video.mp4'. */
export function fileName(target) {
  let t = String(target).trim().replace(/^<|>$/g, '');
  if (!beside(t)) t = t.replace(/[?#].*$/, '');
  t = t.slice(Math.max(t.lastIndexOf('/'), t.lastIndexOf('\\')) + 1);
  try { t = decodeURIComponent(t); } catch { /* as it is written */ }
  return t.normalize('NFC');
}

// one pattern per thing a line may hold, each tried where its first sign stands (sticky: no looking behind)
const TARGET = '\\s*(<[^>\\n]+>|[^()\\s"][^()\\n"]*?\\.[A-Za-z0-9]{1,8}(?=\\s*(?:"[^"\\n]*")?\\s*\\))|[^()\\s]+(?:\\([^()\\s]*\\)[^()\\s]*)*)(?:\\s+"[^"\\n]*")?\\s*'; // a wavelet's name with spaces in it, as my exports write them (06.12.: ../assets/bella ciao.m4a)
const P = {
  code: /(`+)([^`]|[^`][\s\S]*?[^`])\1(?!`)/y,
  embed: new RegExp(`!\\[([^\\]\\n]*)\\]\\(${TARGET}\\)(?:\\{[^}\\n]*\\})?`, 'y'),
  alias: /\[([^\[\]\n]+)\]\(\[\[([^\[\]\n]+)\]\]\)/y,
  link: new RegExp(`\\[([^\\[\\]\\n]*)\\]\\(${TARGET}\\)`, 'y'),
  longTag: /#\[\[([^\[\]\n]+)\]\]/y,
  page: /\[\[([^\[\]\n]+)\]\]/y,
  ref: /\(\(([0-9a-fA-F][0-9a-fA-F-]{7,})\)\)/y,
  macro: /\{\{([A-Za-z][\w-]*)[ \t]*([^{}\n]*)\}\}/y,
  tag: /#([\p{L}\p{N}][\p{L}\p{N}\-_/]*)/yu,
  url: /https?:\/\/[^\s<>()\[\]]+/y,
  strong: /(\*\*|__|~~|\^\^|==)(\S|\S[\s\S]*?\S)\1(?!\*)/y,
  em: /([*_])(\S|\S[^\n]*?\S)\1(?![\p{L}\p{N}])/yu,
  escaped: /\\([\\`*_{}\[\]()#+\-.!~^=|<>])/y,
  html: /<(video|audio|img|source)\b[^>]*?\bsrc\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))[^>]*>(?:\s*<\/\1>)?/iy,
};
const SIGN = /[`!\[#({*_~^=\\<]|https?:\/\//g; // where one of them may begin
const MARK = { '**': 'b', __: 'b', '~~': 's', '^^': 'h', '==': 'h', '*': 'i', _: 'i' };
const WORDLIKE = /[\p{L}\p{N}]/u;
const tryAt = (re, s, i) => { re.lastIndex = i; return re.exec(s); };

/** A link's target as a part: a wavelet from beside the note = embedded, an address on the web = a link, anything else = its text. */
function targetPart(target, text) {
  const t = target.replace(/^<|>$/g, '');
  if (/^https?:\/\//i.test(t) || /^mailto:/i.test(t)) return { t: 'link', text: text || t.replace(/^mailto:/i, ''), url: t };
  if (beside(t) && /\.[A-Za-z0-9]{1,8}$/.test(fileName(t))) return { t: 'embed', file: fileName(t), text: text || '', as: embedKind(fileName(t)) };
  return { t: 'text', text: text || t };
}

/** One run of text → its parts. marks: what the text around it is already (b, i, s, h). */
export function inlineParts(text, marks = {}, deep = 0) {
  const out = [], s = String(text);
  let from = 0;
  const plain = (to) => { if (to > from) { const last = out.at(-1), t = s.slice(from, to); if (last?.t === 'text' && last.joins) last.text += t; else out.push({ t: 'text', text: t, ...marks, joins: true }); } };
  const put = (part, m) => { out.push(part); from = m.index + m[0].length; SIGN.lastIndex = from; };
  SIGN.lastIndex = 0;
  for (let hit = SIGN.exec(s); hit; hit = SIGN.exec(s)) {
    const i = hit.index, c = s[i], before = i > 0 ? s[i - 1] : '';
    if (i < from) continue;
    let m = null;
    if (c === '`' && (m = tryAt(P.code, s, i))) { plain(i); put({ t: 'code', text: m[2].length > 2 && m[2].startsWith(' ') && m[2].endsWith(' ') && m[2].trim() ? m[2].slice(1, -1) : m[2] }, m); continue; }
    if (c === '\\' && (m = tryAt(P.escaped, s, i))) { plain(i); from = i + 1; SIGN.lastIndex = i + 2; continue; } // \* = the sign itself: the text goes on behind the stroke
    if (c === '!' && (m = tryAt(P.embed, s, i))) { plain(i); const p = targetPart(m[2], m[1]); put(p.t === 'link' ? { ...p, shows: embedKind(fileName(m[2])) } : p, m); continue; }
    if (c === '[') {
      if ((m = tryAt(P.alias, s, i))) { plain(i); put({ t: 'page', page: m[2].trim(), text: m[1] }, m); continue; }
      if ((m = tryAt(P.page, s, i))) { plain(i); const [page, shown] = m[1].split('|'); put({ t: 'page', page: page.trim(), text: (shown ?? page).trim() }, m); continue; }
      if ((m = tryAt(P.link, s, i))) { plain(i); put(targetPart(m[2], m[1]), m); continue; }
      continue;
    }
    if (c === '#' && !WORDLIKE.test(before) && before !== '&' && before !== '/') {
      if ((m = tryAt(P.longTag, s, i))) { plain(i); put({ t: 'tag', tag: m[1].trim() }, m); continue; }
      if ((m = tryAt(P.tag, s, i))) { plain(i); put({ t: 'tag', tag: m[1] }, m); continue; }
      continue;
    }
    if (c === '(' && (m = tryAt(P.ref, s, i))) { plain(i); put({ t: 'ref', id: m[1] }, m); continue; }
    if (c === '{' && (m = tryAt(P.macro, s, i))) {
      plain(i);
      const name = m[1].toLowerCase(), arg = m[2].trim(), inner = /^\[\[([^\[\]]+)\]\]$/.exec(arg), block = /^\(\(([0-9a-fA-F-]{8,})\)\)$/.exec(arg);
      if (name === 'embed' && inner) put({ t: 'page', page: inner[1].trim(), text: inner[1].trim() }, m);
      else if (name === 'embed' && block) put({ t: 'ref', id: block[1] }, m);
      else if (name === 'cloze') { out.push(...inlineParts(arg, marks, deep + 1)); from = m.index + m[0].length; SIGN.lastIndex = from; }
      else if (/^(video|youtube|vimeo|bilibili|tweet|twitter|audio)$/.test(name) && arg) { const p = targetPart(arg.split(/\s+/)[0], ''); put(p.t === 'link' ? { ...p, text: `${name} · ${p.url.replace(/^https?:\/\/(www\.)?/i, '').split(/[/?#]/)[0]}` } : p.t === 'embed' ? p : { t: 'macro', name, text: arg }, m); }
      else put({ t: 'macro', name, text: arg }, m);
      continue;
    }
    if (c === 'h' && !WORDLIKE.test(before) && (m = tryAt(P.url, s, i))) {
      const url = m[0].replace(/[.,;:!?'"]+$/, '');
      plain(i); out.push({ t: 'link', text: url.replace(/^https?:\/\/(www\.)?/i, ''), url }); from = i + url.length; SIGN.lastIndex = from;
      continue;
    }
    if (c === '<' && (m = tryAt(P.html, s, i))) { plain(i); put(targetPart(m[2] ?? m[3] ?? m[4] ?? '', ''), m); continue; }
    if ('*_~^='.includes(c) && deep < 2) {
      const two = s.slice(i, i + 2);
      if (MARK[two] && !(two === '__' && WORDLIKE.test(before)) && (m = tryAt(P.strong, s, i))) { plain(i); out.push(...inlineParts(m[2], { ...marks, [MARK[m[1]]]: true }, deep + 1)); from = i + m[0].length; SIGN.lastIndex = from; continue; }
      if ((c === '*' || c === '_') && before !== c && !(c === '_' && WORDLIKE.test(before)) && s[i + 1] !== c && (m = tryAt(P.em, s, i))) { plain(i); out.push(...inlineParts(m[2], { ...marks, i: true }, deep + 1)); from = i + m[0].length; SIGN.lastIndex = from; continue; }
    }
  }
  plain(s.length);
  for (const p of out) delete p.joins;
  return out;
}

const PROP = /^([\p{L}_][\p{L}\p{N}_.\-]*)::(?:[ \t]+(.*)|[ \t]*)$/u;
const BULLET = /^([ \t]*)(?:[-*+]|(\d{1,9})[.)])(?:[ \t]+(.*)|[ \t]*)$/;
const FENCE = /^(`{3,}|~{3,})[ \t]*([\w+#.-]*)[ \t]*$/;
const RULE = /^(?:-{3,}|\*{3,}|_{3,})$/;
const TASK = /^(TODO|DOING|NOW|LATER|DONE|WAITING|WAIT|CANCELED|CANCELLED|IN-PROGRESS)(?:[ \t]+([\s\S]*)|)$/;
const BOX = /^\[([ xX])\][ \t]+([\s\S]*)$/;
const DONE = ['DONE', 'CANCELED', 'CANCELLED'];
const colsOf = (ws) => { let n = 0; for (const c of ws) n += c === '\t' ? 4 : 1; return n; };
/** A line with up to n columns of its indent taken off: code keeps the rest of it. */
const less = (line, n) => { let i = 0, c = 0; while (i < line.length && c < n && (line[i] === ' ' || line[i] === '\t')) { c += line[i] === '\t' ? 4 : 1; i++; } return line.slice(i); };

/** A property's value as parts: links and tags as in a block; a bare path to a wavelet beside the note = embedded. */
function propOf(key, value) {
  const v = String(value ?? '').trim(), bare = /^(?:\.{1,2}\/|assets\/)\S+\.[A-Za-z0-9]{1,8}$/.test(v);
  return { key, value: v, parts: bare ? [{ t: 'embed', file: fileName(v), text: '', as: embedKind(fileName(v)) }] : inlineParts(v) };
}

/** The lines of one block → the block as it is shown. */
function blockOf(b) {
  const raw = [...b.raw];
  while (raw.length && !raw.at(-1).trim()) raw.pop();
  const out = { depth: b.depth, kind: 'block', parts: [], props: b.props.map(([k, v]) => propOf(k, v)) };
  if (b.ordered != null) out.ordered = b.ordered;
  if (b.cols < 0) out.bare = true; // text at the margin (plain Markdown): shown as a paragraph, no bullet
  if (raw.length === 1 && RULE.test(raw[0].trim())) return { ...out, kind: 'rule' };
  const head = /^(#{1,6})[ \t]+([\s\S]*)$/.exec(raw[0] ?? '');
  if (head) { out.kind = 'heading'; out.level = head[1].length; raw[0] = head[2]; }
  const level = Number(b.props.find(([k]) => k.toLowerCase() === 'heading')?.[1]);
  if (!head && level >= 1 && level <= 6) { out.kind = 'heading'; out.level = level; }
  const task = TASK.exec(raw[0] ?? ''), box = task ? null : BOX.exec(raw[0] ?? '');
  if (task) { out.task = DONE.includes(task[1]) ? 'done' : 'todo'; out.mark = task[1]; raw[0] = task[2] ?? ''; }
  if (box) { out.task = box[1] === ' ' ? 'todo' : 'done'; raw[0] = box[2]; }
  if (out.kind === 'block' && raw.length && raw.every((l) => l.startsWith('>') || !l.trim())) { out.kind = 'quote'; for (let i = 0; i < raw.length; i++) raw[i] = raw[i].replace(/^>[ \t]?/, ''); }
  let run = [], fence = null, code = [], lang = '';
  const flush = () => { if (run.length) out.parts.push(...inlineParts(run.join('\n'))); run = []; };
  for (const line of raw) {
    const f = FENCE.exec(line.trim());
    if (fence) { if (f && !f[2] && line.trim().startsWith(fence)) { out.parts.push({ t: 'pre', text: code.join('\n'), lang }); fence = null; code = []; } else code.push(line); continue; }
    if (f) { flush(); fence = f[1]; lang = f[2] ?? ''; continue; }
    run.push(line);
  }
  if (fence) out.parts.push({ t: 'pre', text: code.join('\n'), lang }); // a fence left open: code to the end
  flush();
  return out;
}

/** text: the wavelet · name: its wavelet name → the note as its outline (see the head of this wavelet). */
export function readOutline(text, name = '') {
  const src = String(text).replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n').replace(/<!--[\s\S]*?-->/g, ''), lines = src.split('\n'); // an HTML comment is for the program that wrote the note (06.12.: `<!-- LUXI:AUTO-GENERATED -->`), never shown
  const props = [];
  let i = 0;
  if (lines[0]?.trim() === '---') { // a front matter (Obsidian, Jekyll): key: value between two --- lines
    const end = lines.findIndex((l, n) => n > 0 && l.trim() === '---');
    if (end > 0 && end <= 200) {
      for (const l of lines.slice(1, end)) { const m = /^([\p{L}_][\p{L}\p{N}_.\-]*):[ \t]*(.*)$/u.exec(l); if (m) props.push([m[1], m[2].trim().replace(/^(["'])(.*)\1$/, '$2')]); }
      i = end + 1;
    }
  }
  for (; i < lines.length; i++) { // the page's own properties: key:: value lines at its top
    if (!lines[i].trim()) { if (props.length) { i++; break; } continue; }
    const m = PROP.exec(lines[i]);
    if (!m) break;
    props.push([m[1], (m[2] ?? '').trim()]);
  }
  const open = [];
  let cur = null, stack = [], fence = null, drawer = false;
  const begin = (b) => { cur = b; open.push(b); drawer = false; };
  for (; i < lines.length; i++) {
    const line = lines[i];
    if (fence) { // code keeps every line as written, less the block's own indent
      const body = less(line, cur.inner);
      cur.raw.push(body);
      if (body.trim().startsWith(fence) && /^(`{3,}|~{3,})$/.test(body.trim())) fence = null;
      continue;
    }
    const b = BULLET.exec(line);
    if (b && !RULE.test(line.trim())) {
      const c = colsOf(b[1]), first = b[3] ?? '', p = PROP.exec(first);
      while (stack.length && stack.at(-1) >= c) stack.pop();
      begin({ depth: stack.length, cols: c, inner: c + 2, raw: p ? [] : [first], props: p ? [[p[1], (p[2] ?? '').trim()]] : [], ...(b[2] ? { ordered: Number(b[2]) } : {}) });
      stack.push(c);
      if (FENCE.test(first.trim())) fence = FENCE.exec(first.trim())[1];
      continue;
    }
    const ws = /^[ \t]*/.exec(line)[0], rest = line.slice(ws.length);
    if (!rest) { if (cur && cur.cols >= 0) cur.raw.push(''); else cur = null; continue; } // an empty line ends a paragraph; inside a block it stays
    if (cur && cur.cols >= 0 && colsOf(ws) > cur.cols) { // more of the block above
      if (drawer) { if (/^:END:$/i.test(rest)) drawer = false; continue; }
      if (/^:[A-Z_]+:$/.test(rest)) { drawer = true; continue; } // :LOGBOOK: … :END: – Logseq's own clock, never shown
      const p = PROP.exec(rest);
      if (p) { cur.props.push([p[1], (p[2] ?? '').trim()]); continue; }
      cur.raw.push(rest);
      if (FENCE.test(rest.trim())) fence = FENCE.exec(rest.trim())[1];
      continue;
    }
    stack = []; // text at the margin: a heading, a rule, a quote or a paragraph of plain Markdown
    const alone = /^#{1,6}[ \t]/.test(rest) || RULE.test(rest.trim()), quote = rest.startsWith('>');
    if (cur && cur.cols < 0 && !alone && !cur.alone && cur.quote === quote) cur.raw.push(rest);
    else begin({ depth: 0, cols: -1, inner: 0, raw: [rest], props: [], alone, quote });
    if (FENCE.test(rest.trim())) fence = FENCE.exec(rest.trim())[1];
  }
  if (!props.length && open[0]?.cols >= 0 && open[0].props.length && !open[0].raw.some((l) => l.trim())) props.push(...open.shift().props); // Logseq: a first block of properties only is the page's own
  const properties = props.map(([k, v]) => propOf(k, v)), blocks = open.map(blockOf).filter((b) => b.kind === 'rule' || b.parts.length || b.props.length || b.task);
  const seen = new Set(), embeds = [];
  for (const p of [...properties.flatMap((x) => x.parts), ...blocks.flatMap((b) => [...b.parts, ...b.props.flatMap((x) => x.parts)])]) {
    if (p.t !== 'embed' || seen.has(p.file.toLowerCase())) continue;
    seen.add(p.file.toLowerCase()); embeds.push({ file: p.file, as: p.as });
  }
  const said = props.find(([k]) => k.toLowerCase() === 'title')?.[1];
  return { title: (said || titleOf(withoutCode(src), name)).replace(/^\[\[|\]\]$/g, '').trim(), properties, blocks, embeds, lines: lines.length };
}

const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
const WHEN_KEYS = ['date', 'datum', 'created', 'created-at', 'published', 'posted', 'timestamp', 'time', 'taken', 'taken-at'];
/** A date as it is written in a property or a journal's name → ms, or null. A day without a time = its noon (UTC). */
export function readWhen(value) {
  const v = String(value ?? '').replace(/\[\[|\]\]|["']/g, '').trim();
  const ok = (ms) => (Number.isFinite(ms) && ms >= Date.UTC(1970, 0, 2) && ms < Date.UTC(2100, 0, 1) ? ms : null);
  if (/^\d{13}$/.test(v)) return ok(Number(v));
  if (/^\d{10}$/.test(v)) return ok(Number(v) * 1000);
  const day = (y, m, d) => (m >= 1 && m <= 12 && d >= 1 && d <= 31 ? ok(Date.UTC(y, m - 1, d, 12)) : null);
  let m = /^(\d{4})[-_/.](\d{2})[-_/.](\d{2})$/.exec(v) ?? /^(\d{4})(\d{2})(\d{2})$/.exec(v);
  if (m) return day(Number(m[1]), Number(m[2]), Number(m[3]));
  if ((m = /^(\d{1,2})\.(\d{1,2})\.(\d{4})$/.exec(v))) return day(Number(m[3]), Number(m[2]), Number(m[1]));
  if ((m = /^([A-Za-z]{3})[a-z]*\.? (\d{1,2})(?:st|nd|rd|th)?,? (\d{4})$/.exec(v))) { const n = MONTHS.indexOf(m[1].toLowerCase()); return n < 0 ? null : day(Number(m[3]), n + 1, Number(m[2])); }
  if (/^\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}(:\d{2}(\.\d+)?)?(Z|[+-]\d{2}:?\d{2})?$/.test(v)) return ok(Date.parse(v.replace(' ', 'T').replace(/([+-]\d{2})(\d{2})$/, '$1:$2') + (/(Z|[+-]\d{2}:?\d{2})$/.test(v) ? '' : 'Z')));
  return null;
}
/** When a note is from: its date property, else the day its wavelet is named after (a journal: 2026_05_14.md) → ms or null. */
export function whenOf(outline, name = '') {
  for (const key of WHEN_KEYS) {
    const p = outline?.properties?.find((x) => x.key.toLowerCase() === key), ms = p ? readWhen(p.value) : null;
    if (ms != null) return ms;
  }
  return readWhen(pageName(name)) ?? daysIn(outline, name)[0] ?? null;
}

/**
 * The days a note names in its head (06.12., user: „Der Tag … als Metadaten auswählbar“): `[[2026-07-19]]` in its wavelet's
 * name and in its first block with what hangs under it – how my exports of Instagram, YouTube and YouTube Music say when
 * (the day found, the day made). → ms, earliest first: the earliest is the day it was made.
 */
export function daysIn(outline, name = '') {
  const out = [], put = (v) => { const ms = readWhen(v); if (ms != null && !out.includes(ms)) out.push(ms); };
  for (const m of String(name).matchAll(/\[\[([^\]]{6,20})\]\]/g)) put(m[1]);
  const blocks = outline?.blocks ?? [], first = blocks.findIndex((b) => b.kind === 'block' || b.kind === 'heading');
  for (let i = first; i >= 0 && i < blocks.length && (i === first || blocks[i].depth > blocks[first].depth); i++) {
    for (const p of [...blocks[i].parts, ...blocks[i].props.flatMap((x) => x.parts)]) if (p.t === 'page') put(p.page);
  }
  return out.sort((x, y) => x - y);
}

/**
 * A page my exports name with its kind in front (06.12.): '👤 • lena' · '🐚 • Bella Ciao • abc123' · '📍 • Köln' →
 * { sign: '👤', name: 'lena', id: 'abc123' | null }, else null. The sign says what it is: 👤 someone, 🐚 music, 📍 a dune,
 * ♊ a post or video, ♓ a playlist.
 */
export function signedPage(page) {
  const m = /^(\p{Extended_Pictographic}[\p{Extended_Pictographic}\uFE0F\u200D]*)\s*•\s*(.+)$/u.exec(String(page ?? '').trim());
  if (!m) return null;
  const parts = m[2].split(/\s+•\s+/).map((x) => x.trim()).filter(Boolean);
  return { sign: m[1].replace(/\uFE0F/g, ''), name: parts[0] ?? '', id: parts.length > 1 ? parts.at(-1) : null };
}

const partWords = (parts) => parts.flatMap((p) => (p.t === 'text' ? wordsIn(p.text) : p.t === 'page' ? wordsIn(signedPage(p.page)?.name ?? p.page) : p.t === 'tag' ? wordsIn(p.tag) : p.t === 'link' && p.text !== p.url?.replace(/^https?:\/\/(www\.)?/i, '') ? wordsIn(p.text) : []));
/**
 * The words a note says about a wavelet it embeds: its title, then the block that embeds the wavelet, what hangs under
 * that block and the blocks it hangs under — each word once, at most BESIDE_WORDS. They become the context of that wavelet's own Take.
 */
export function besideWords(outline, file) {
  const want = String(file).toLowerCase(), holds = (parts) => parts.some((p) => p.t === 'embed' && p.file.toLowerCase() === want);
  const words = wordsIn(outline?.title ?? ''), blocks = outline?.blocks ?? [];
  const at = blocks.findIndex((b) => holds(b.parts) || b.props.some((x) => holds(x.parts)));
  if (at >= 0) {
    words.push(...partWords(blocks[at].parts), ...blocks[at].props.flatMap((x) => partWords(x.parts)));
    for (let i = at + 1; i < blocks.length && blocks[i].depth > blocks[at].depth; i++) words.push(...partWords(blocks[i].parts));
    for (let i = at - 1, d = blocks[at].depth; i >= 0 && d > 0; i--) if (blocks[i].depth < d) { d = blocks[i].depth; words.push(...partWords(blocks[i].parts), ...blocks[i].props.flatMap((x) => partWords(x.parts))); } // the blocks it hangs under (06.12.): who, where, which music a head names
  }
  return [...new Set(words)].slice(0, BESIDE_WORDS);
}
