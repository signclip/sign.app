// eaf.js — ELAN's annotation format (EAF 3.0): tiers of annotations on a time line, written and read.
//
// Purpose:   the user (13.12.): „Annotation wie bei Elan“ · (15.12.): „Modul das Elan kompatibel und XML“. ELAN (MPI
//            Nijmegen) is what sign language research annotates in: a media file, beside it an .eaf – tiers, on each
//            annotations from a moment to a moment. Sign holds the same shape: a strand, a context word with its time,
//            a take on a line. This wavelet turns tiers into an .eaf ELAN opens, and an .eaf into tiers; what a tier
//            means in Sign (a word with 't( ), a part of a strand) is said by 9-ui/eaf-take.js.
// In / out:  toEaf({ author, date, media: [{ url, mime, relative, offset }], tiers: [{ id, participant, annotator, lang,
//              parent, annotations: [{ from, to, text }] }] }) → the .eaf text (UTF-8)
//            fromEaf(text) → { author, date, media: [{ url, mime, relative, offset }], tiers: [{ id, participant,
//              annotator, lang, parent, type, annotations: [{ from, to, text }] }] } · times in ms
//            EafError: not an .eaf
// Depends:   xml.js
// Test:      tests/eaf.test.mjs
// Limits:    written: time-aligned tiers only (ELAN's type TIME_ALIGNABLE), one linguistic type; annotations of one tier
//            that lie over each other are written onto further tiers `<id>.2`, `<id>.3` (ELAN allows none over another
//            on one tier) · read: aligned annotations, and annotations that refer to another one (REF_ANNOTATION) with
//            that one's time, shared evenly where several refer to the same; a time slot with no value lies evenly
//            between its neighbours · controlled vocabularies, lexicon links, licences and the look of a tier are not
//            kept · 5,000 annotations ≈ 1 MB.

import { readXml, childrenOf, textOf, el, esc, XmlError } from './xml.js';

export class EafError extends Error {}

const TYPE = 'default-lt';
/** The four stereotypes every .eaf of ELAN names (its own words). */
const CONSTRAINTS = [
  ['Time_Subdivision', "Time subdivision of parent annotation's time interval, no time gaps allowed within this interval"],
  ['Symbolic_Subdivision', 'Symbolic subdivision of a parent annotation. Annotations refering to the same parent are ordered'],
  ['Symbolic_Association', '1-1 association with a parent annotation'],
  ['Included_In', "Time alignable annotations within the parent annotation's time interval, gaps are allowed"],
];

/** Annotations in order, those that lie over an earlier one moved to a further layer. → [[annotation]] */
function layersOf(annotations) {
  const layers = [];
  for (const a of [...annotations].filter((x) => x.to > x.from).sort((x, y) => x.from - y.from || x.to - y.to)) {
    const free = layers.find((l) => l.at(-1).to <= a.from);
    if (free) free.push(a); else layers.push([a]);
  }
  return layers;
}

/** Tiers → the text of an .eaf. Times are rounded to whole ms. */
export function toEaf({ author = '', date = new Date().toISOString(), media = [], tiers = [] } = {}) {
  let slot = 0, note = 0;
  const slots = [], out = [];
  const ts = (ms) => { slots.push(el('TIME_SLOT', { TIME_SLOT_ID: `ts${++slot}`, TIME_VALUE: Math.max(0, Math.round(ms)) })); return `ts${slot}`; };
  for (const t of tiers) {
    const layers = layersOf((t.annotations ?? []).map((a) => ({ ...a, from: Math.round(a.from), to: Math.round(a.to) })));
    (layers.length ? layers : [[]]).forEach((layer, n) => out.push(el('TIER', { LINGUISTIC_TYPE_REF: TYPE, TIER_ID: n ? `${t.id}.${n + 1}` : t.id, PARTICIPANT: t.participant || null, ANNOTATOR: t.annotator || null, DEFAULT_LOCALE: t.lang || null, PARENT_REF: null },
      layer.map((a) => el('ANNOTATION', {}, el('ALIGNABLE_ANNOTATION', { ANNOTATION_ID: `a${++note}`, TIME_SLOT_REF1: ts(a.from), TIME_SLOT_REF2: ts(a.to) }, el('ANNOTATION_VALUE', {}, esc(a.text ?? ''))))))));
  }
  const langs = [...new Set(tiers.map((t) => t.lang).filter(Boolean))];
  return `<?xml version="1.0" encoding="UTF-8"?>\n` + el('ANNOTATION_DOCUMENT', { AUTHOR: author, DATE: date, FORMAT: '3.0', VERSION: '3.0', 'xmlns:xsi': 'http://www.w3.org/2001/XMLSchema-instance', 'xsi:noNamespaceSchemaLocation': 'http://www.mpi.nl/tools/elan/EAFv3.0.xsd' }, [
    el('HEADER', { MEDIA_FILE: '', TIME_UNITS: 'milliseconds' }, [
      ...media.map((m) => el('MEDIA_DESCRIPTOR', { MEDIA_URL: m.url, MIME_TYPE: m.mime ?? 'video/mp4', RELATIVE_MEDIA_URL: m.relative ?? null, TIME_ORIGIN: m.offset ? Math.round(m.offset) : null })),
      el('PROPERTY', { NAME: 'lastUsedAnnotationId' }, String(note)),
    ]),
    el('TIME_ORDER', {}, slots),
    ...out,
    el('LINGUISTIC_TYPE', { GRAPHIC_REFERENCES: 'false', LINGUISTIC_TYPE_ID: TYPE, TIME_ALIGNABLE: 'true' }),
    ...langs.map((l) => el('LOCALE', { LANGUAGE_CODE: l })),
    ...CONSTRAINTS.map(([s, d]) => el('CONSTRAINT', { DESCRIPTION: d, STEREOTYPE: s })),
  ].map((x) => `\n${x}`).join('') + '\n') + '\n';
}

/** The text of an .eaf → its media and tiers, every annotation with its time in ms. */
export function fromEaf(text) {
  let doc;
  try { doc = readXml(text); } catch (err) { if (err instanceof XmlError) throw new EafError(err.message); throw err; }
  if (doc.name !== 'ANNOTATION_DOCUMENT') throw new EafError(`<${doc.name}> is no ANNOTATION_DOCUMENT`);
  const head = childrenOf(doc, 'HEADER')[0];
  if (head && (head.attrs.TIME_UNITS ?? 'milliseconds') !== 'milliseconds') throw new EafError(`time in ${head.attrs.TIME_UNITS}`);
  // the time slots in their order; one with no value lies evenly between the nearest two that have one
  const order = childrenOf(childrenOf(doc, 'TIME_ORDER')[0]).map((s) => ({ id: s.attrs.TIME_SLOT_ID, ms: s.attrs.TIME_VALUE != null && s.attrs.TIME_VALUE !== '' ? Number(s.attrs.TIME_VALUE) : null }));
  for (let i = 0; i < order.length; i++) {
    if (order[i].ms != null) continue;
    let j = i; while (j < order.length && order[j].ms == null) j++;
    const a = i ? order[i - 1].ms : 0, b = j < order.length ? order[j].ms : a;
    for (let k = i; k < j; k++) order[k].ms = a + ((b - a) * (k - i + 1)) / (j - i + 1);
    i = j;
  }
  const at = new Map(order.map((s) => [s.id, s.ms]));
  const types = new Map(childrenOf(doc, 'LINGUISTIC_TYPE').map((t) => [t.attrs.LINGUISTIC_TYPE_ID, t.attrs]));
  const span = new Map(), waits = []; // annotation id → { from, to } · those that refer to another
  const tiers = childrenOf(doc, 'TIER').map((t) => {
    const tier = { id: t.attrs.TIER_ID, participant: t.attrs.PARTICIPANT ?? '', annotator: t.attrs.ANNOTATOR ?? '', lang: t.attrs.DEFAULT_LOCALE ?? t.attrs.LANG_REF ?? '', parent: t.attrs.PARENT_REF ?? null,
      type: types.get(t.attrs.LINGUISTIC_TYPE_REF)?.CONSTRAINTS ?? null, annotations: [] };
    for (const n of childrenOf(t, 'ANNOTATION')) {
      const a = childrenOf(n)[0];
      if (!a) continue;
      const one = { text: textOf(childrenOf(a, 'ANNOTATION_VALUE')[0]), from: null, to: null };
      if (a.name === 'ALIGNABLE_ANNOTATION') { one.from = at.get(a.attrs.TIME_SLOT_REF1) ?? null; one.to = at.get(a.attrs.TIME_SLOT_REF2) ?? null; span.set(a.attrs.ANNOTATION_ID, one); }
      else if (a.name === 'REF_ANNOTATION') waits.push({ one, id: a.attrs.ANNOTATION_ID, ref: a.attrs.ANNOTATION_REF, before: a.attrs.PREVIOUS_ANNOTATION ?? null, tier: tier.id });
      else continue;
      tier.annotations.push(one);
    }
    return tier;
  });
  // an annotation that refers to another has that one's time; several on one tier referring to the same share it evenly, in their order
  for (let round = 0, left = waits; left.length && round < 8; round++) {
    const next = [];
    const groups = new Map();
    for (const w of left) { const k = `${w.tier}\n${w.ref}`; groups.set(k, [...(groups.get(k) ?? []), w]); }
    for (const g of groups.values()) {
      const p = span.get(g[0].ref);
      if (!p || p.from == null) { next.push(...g); continue; }
      const sorted = []; let rest = [...g], last = null; // ordered by PREVIOUS_ANNOTATION where it is said
      while (rest.length) { const i = Math.max(0, rest.findIndex((w) => w.before === last)); sorted.push(rest[i]); last = rest[i].id; rest = rest.filter((_, k) => k !== i); }
      sorted.forEach((w, i) => { w.one.from = p.from + ((p.to - p.from) * i) / sorted.length; w.one.to = p.from + ((p.to - p.from) * (i + 1)) / sorted.length; span.set(w.id, w.one); });
    }
    if (next.length === left.length) break;
    left = next;
  }
  for (const t of tiers) t.annotations = t.annotations.filter((a) => a.from != null && a.to != null).sort((a, b) => a.from - b.from || a.to - b.to);
  const media = childrenOf(head, 'MEDIA_DESCRIPTOR').map((m) => ({ url: m.attrs.MEDIA_URL ?? '', mime: m.attrs.MIME_TYPE ?? '', relative: m.attrs.RELATIVE_MEDIA_URL ?? null, offset: Number(m.attrs.TIME_ORIGIN ?? 0) || 0 }));
  return { author: doc.attrs.AUTHOR ?? '', date: doc.attrs.DATE ?? '', media, tiers };
}
