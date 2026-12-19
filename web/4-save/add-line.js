// add-line.js — lay elements onto a chain: a new line on top, the old chain below (decision 07.11., G4b/G4c).
//
// Purpose:   a Similar result dropped on the line, all of Similar, or two elements of the line put after or
//            together: each element is another chain (a take, a similar), referenced, never copied.
//              :chain.1!(the chain below, hash)  :chain.2!(element, hash)  :chain.3!(…)
//              {:chain.2} {:chain.3}'t(…)        after: one bracket each, one after another
//              {:chain.2 :chain.3}'t(…)          together: one bracket, at the same time
//              {:chain.1}
//              {:chain.2'(0_1200)} {:chain.2'(1200_2400)}  split (15.11.): one take as two parts, '( ) in ms, no new wavelet
//              (Essen)({:chain.2} {:chain.3})'t(…)  a context for every element of the line (16.11.), multiplied out
//              -(Essen)({:chain.2} {:chain.3})'t(…) that context out of all of them (- = without)
//              {{:v.1't(0_1200)'(0_1200) :v.2't(1200_3000)'(300_2100)} {:a.1't(400_3000)'(0_2600)}}
//                                                        a take whose strands are free in time (15.12., 9-ui/strands.js;
//                                                        proposed, md [Overview]/TODO.md decide): one bracket = the take, inside it
//                                                        a bracket per strand, the picture in front first; each part says
//                                                        when it lies in the take 't(from_to) and which part of its strand
//                                                        it is '(from_to), both in ms. Its strands are defined by where
//                                                        they come from (G6): :v.1~(:chain.2) = the picture of take 2 –
//                                                        no wavelet is rewritten, none is named twice.
//            Without a chain below (nothing recorded yet) the new chain is the first: no :chain.1.
//            The chain below may also come as bytes from elsewhere (below): in Similar · Doppel the result is the
//            line underneath and the new take is laid on it (14.11.).
// Depends:   1-model (wavelet, ids, hash, crypto, json, wavelet-name), 2-storage/layout
// Test:      tests/take.test.mjs
// Limits:    one line ≈ 0.3 KB + 0.15 KB per element; any number of elements (29.11.); a free take ≈ 0.05 KB per part
//            and 0.02 KB per strand it names.

import { readWavelet, headLine, defLine, waveletText } from '../1-model/wavelet.js';
import { newId, writeId, uOf } from '../1-model/ids.js';
import { hashBytes } from '../1-model/hash.js';
import { signed } from '../1-model/crypto.js';
import { timeLabel } from '../1-model/wavelet-name.js';
import { pathOf, partsOf } from '../2-storage/layout.js';

const enc = new TextEncoder();
const dec = new TextDecoder();

/**
 * own: store · chainPath: the chain to lay onto, or null · below: its bytes instead (a chain of another store) · elements: [{ bytes }] the chains' wavelet bytes (their id
 * and hash are read from them), part: [fromMs, toMs] = only that part ('( )) · or { strands: [{ kind, parts: [{ bytes, from, to, at }] }] } = a take
 * whose strands are free in time (bytes: the take chain a part comes from) · together: false = after · context: '(Essen)' for all of
 * them, without: true = that context out of all of them · device, person, markKnot, now.
 * → { chain: path of the new chain on top }
 */
export async function addLine({ own, chainPath = null, below: belowBytes = null, elements, together = false, context = null, without = false, device, person, markKnot = null, now = Date.now() }) {
  if (!elements?.length) throw new Error('a line needs at least one element');
  const at = timeLabel(now);
  const defs = [];
  let below = null;
  if (chainPath || belowBytes) {
    const bytes = belowBytes ?? await own.read(chainPath);
    below = readWavelet(dec.decode(bytes));
    defs.push(defLine('chain.1', { id: writeId(below.head.id, await hashBytes(bytes)) }));
  }
  const names = [];
  const seen = new Map(); // the same take twice (split): one definition
  const chainOf = async (bytes) => {
    const head = readWavelet(dec.decode(bytes)).head, hash = await hashBytes(bytes);
    let name = seen.get(hash);
    if (!name) { name = `chain.${defs.length + 1}`; seen.set(hash, name); defs.push(defLine(name, { id: writeId(head.id, hash) })); }
    return name;
  };
  const strandDefs = [], strandNames = new Map(); // the strands a free take names: :v.1~(:chain.2), once per kind and take
  const strandOf = (kind, chain) => {
    const key = `${kind} ${chain}`;
    if (!strandNames.has(key)) { const name = `${kind}.${[...strandNames.keys()].filter((k) => k.startsWith(`${kind} `)).length + 1}`; strandNames.set(key, name); strandDefs.push(defLine(name, { echo: `:${chain}` })); }
    return strandNames.get(key);
  };
  const ms = (n) => Math.round(n);
  for (const { bytes, part, strands } of elements) {
    if (strands) { // its strands free in time (15.12.): a bracket per strand, pictures first; each part 't(when in the take)'(which part of its strand)
      const rows = [];
      for (const s of [...strands].sort((a, b) => 'vax'.indexOf(a.kind) - 'vax'.indexOf(b.kind))) {
        const parts = [];
        for (const p of s.parts) parts.push(`:${strandOf(s.kind, await chainOf(p.bytes))}'t(${ms(p.at)}_${ms(p.at + p.to - p.from)})'(${ms(p.from)}_${ms(p.to)})`);
        rows.push(`{${parts.join(' ')}}`);
      }
      names.push(rows.join(' '));
      continue;
    }
    const name = await chainOf(bytes);
    names.push(part ? `:${name}'(${Math.round(part[0])}_${Math.round(part[1])})` : `:${name}`);
  }
  defs.push(...strandDefs);
  const inner = together ? `{${names.join(' ')}}` : names.map((n) => `{${n}}`).join(' ');
  const line = context ? `${without ? '-' : ''}${context}(${inner})'t(${at})` : `${inner}'t(${at})`; // a context before the bracket: for all inside
  const id = newId({ q: device, n: person.id, now });
  const text = await signed(markKnot, waveletText(headLine('chain', { '!': writeId(id), '@': person.label, "'t": at }), defs, below ? [line, '{:chain.1}'] : [line]));
  const name = chainPath ? partsOf(chainPath) : { words: [] };
  const path = pathOf({ words: name.words ?? [], person: person.label, where: name.where, time: at, kind: 'chain', u: uOf(id) });
  await own.write(path, enc.encode(text));
  return { chain: path };
}
