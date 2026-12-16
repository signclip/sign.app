// xml.js — read and write the small part of XML that EAF (ELAN) and SiGML use.
//
// Purpose:   two formats from outside are XML: ELAN's annotation files and SiGML (15.12., user: „Modul das Elan
//            kompatibel und XML ggf. Sigml“). Tests run where no DOMParser is, so this reads the text itself: elements,
//            attributes, text; and writes it back with the five characters XML keeps for itself replaced.
// In / out:  readXml(text) → { name, attrs: { … }, children: [node | string] } (the root) · esc(text) · attr(text)
//            el(name, attrs, children) → text · childrenOf(node, name) · textOf(node)
// Depends:   nothing
// Test:      tests/eaf.test.mjs
// Limits:    no namespaces resolved (a prefix stays part of the name), no DTD, no entities beyond the five named ones
//            and numbered ones; comments, processing instructions and the document type are skipped; CDATA is read as
//            text. A document of 1 MB (≈ 5,000 annotations) reads in well under a second.

const NAMED = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };
const plain = (s) => s.replace(/&(#x[0-9a-fA-F]+|#\d+|\w+);/g, (m, e) => {
  if (e[0] === '#') { const n = e[1] === 'x' ? parseInt(e.slice(2), 16) : Number(e.slice(1)); return n > 0 && n <= 0x10ffff ? String.fromCodePoint(n) : m; }
  return NAMED[e] ?? m;
});

/** Text between tags, safe. */
export const esc = (s) => String(s ?? '').replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[c]);
/** Text inside an attribute's quotes, safe. */
export const attr = (s) => esc(s).replace(/"/g, '&quot;').replace(/\n/g, '&#10;');

/** One element as text. attrs with null or undefined are left out; children: text already written (elements) or none = self-closing. */
export function el(name, attrs = {}, children = null) {
  const a = Object.entries(attrs).filter(([, v]) => v != null).map(([k, v]) => ` ${k}="${attr(v)}"`).join('');
  return children == null ? `<${name}${a}/>` : `<${name}${a}>${Array.isArray(children) ? children.join('') : children}</${name}>`;
}

export class XmlError extends Error {}

/** The root element of an XML text. Throws XmlError where the text is no XML (a tag left open, closed by another name, none at all). */
export function readXml(text) {
  const s = String(text ?? ''), root = { name: null, attrs: {}, children: [] }, open = [root];
  const tag = /<!--[\s\S]*?-->|<\?[\s\S]*?\?>|<!\[CDATA\[([\s\S]*?)\]\]>|<![^>]*>|<\/([^\s>]+)\s*>|<([^\s/>]+)((?:\s+[^\s=/>]+\s*=\s*(?:"[^"]*"|'[^']*'))*)\s*(\/?)>/g;
  let at = 0, m;
  const say = (t) => { if (t && (open.length > 1) && (t.trim() || open.at(-1).children.some((c) => typeof c === 'string'))) open.at(-1).children.push(plain(t)); };
  while ((m = tag.exec(s))) {
    say(s.slice(at, m.index)); at = tag.lastIndex;
    if (m[1] != null) { if (open.length > 1) open.at(-1).children.push(m[1]); continue; } // CDATA: as it stands
    if (m[2]) { // closes
      if (open.length < 2 || open.at(-1).name !== m[2]) throw new XmlError(`</${m[2]}> closes <${open.at(-1).name ?? ''}>`);
      open.pop(); continue;
    }
    if (!m[3]) continue; // a comment, an instruction, the document type
    const node = { name: m[3], attrs: {}, children: [] };
    for (const a of m[4].matchAll(/([^\s=/>]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g)) node.attrs[a[1]] = plain(a[2] ?? a[3] ?? '');
    open.at(-1).children.push(node);
    if (!m[5]) open.push(node);
  }
  if (open.length > 1) throw new XmlError(`<${open.at(-1).name}> is left open`);
  const top = root.children.filter((c) => typeof c !== 'string');
  if (top.length !== 1) throw new XmlError(top.length ? 'more than one root element' : 'no element');
  return top[0];
}

/** The child elements of a node with that name (all of them without a name). */
export const childrenOf = (node, name = null) => (node?.children ?? []).filter((c) => typeof c !== 'string' && (name == null || c.name === name));
/** All the text inside a node, in order. */
export const textOf = (node) => (node?.children ?? []).map((c) => (typeof c === 'string' ? c : textOf(c))).join('');
