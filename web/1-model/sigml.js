// sigml.js — SiGML: signs written in HamNoSys, as XML for signing avatars; its shell written and read.
//
// Purpose:   the user (13.12.): „Spezielles Modul Hamnosys“ · (15.12.): „XML ggf. Sigml“. SiGML (Signing Gesture Markup
//            Language, University of East Anglia; read by JASigning and CWASA) writes a sign as a row of HamNoSys
//            symbols, each an empty element named after its symbol (<hamflathand/>), beside it what is not of the hands
//            (<hnm_mouthpicture picture="…"/>). This wavelet writes and reads that shell: a sign = its gloss, the names
//            of its manual symbols in order, its non-manual elements.
// In / out:  toSigml([{ gloss, manual: ['hamflathand', …], nonmanual: [{ name, attrs }] }]) → the .sigml text
//            fromSigml(text) → { signs: [{ gloss, manual, nonmanual }], other: n } (other: elements that are no hns_sign)
// Depends:   xml.js
// Test:      tests/eaf.test.mjs
// Limits:    HamNoSys signs (hns_sign) only – gestural SiGML (hamgestural_sign) is counted, not read · a symbol's name
//            is kept as it is written: the table from names to the HamNoSys characters (about 200 symbols) and whether a row
//            of symbols is a well-formed sign are not here · 1,000 signs ≈ 0.4 MB.

import { readXml, childrenOf, el, XmlError } from './xml.js';

export class SigmlError extends Error {}
const NAME = /^[A-Za-z_][\w.-]*$/;

export function toSigml(signs = []) {
  const one = (s) => {
    for (const n of [...(s.manual ?? []), ...(s.nonmanual ?? []).map((x) => x.name)]) if (!NAME.test(n ?? '')) throw new SigmlError(`"${n}" is no element name`);
    return el('hns_sign', { gloss: s.gloss ?? '' }, [
      s.nonmanual?.length ? el('hamnosys_nonmanual', {}, s.nonmanual.map((x) => el(x.name, x.attrs ?? {}))) : el('hamnosys_nonmanual'),
      el('hamnosys_manual', {}, (s.manual ?? []).map((n) => el(n))),
    ]);
  };
  return `<?xml version="1.0" encoding="UTF-8"?>\n` + el('sigml', {}, signs.map((s) => `\n${one(s)}`).join('') + '\n') + '\n';
}

export function fromSigml(text) {
  let doc;
  try { doc = readXml(text); } catch (err) { if (err instanceof XmlError) throw new SigmlError(err.message); throw err; }
  if (doc.name !== 'sigml') throw new SigmlError(`<${doc.name}> is no sigml`);
  const all = childrenOf(doc), signs = all.filter((s) => s.name === 'hns_sign').map((s) => ({
    gloss: s.attrs.gloss ?? '',
    manual: childrenOf(childrenOf(s, 'hamnosys_manual')[0]).map((x) => x.name),
    nonmanual: childrenOf(childrenOf(s, 'hamnosys_nonmanual')[0]).map((x) => ({ name: x.name, attrs: x.attrs })),
  }));
  return { signs, other: all.length - signs.length };
}
