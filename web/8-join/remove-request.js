// remove-request.js — ask a foreign sharing point (a group, a course, a moon's tide) to remove strands.
//
// Purpose:   the person cannot delete in a sharing point she does not hold; she drops a request into
//            its hello/ (the same drop as for joining):
//              :v.1!(q_ n_ t_ u_ HASH) …        what she asks to remove
//              {:v.1} (quiet)'t(…)
//            The signer's app honours it by itself where the request asks for what its own device may take back (25.12.,
//            user: „Entwickler so wie es sein soll“) – the mark knot that waveletmarked the request decides, never a name:
//              her own drop    in hello/, and in an account folder of within/ where a hello showing this mark knot lies:
//                              that hello, a chain this mark knot waveletmarked (a take as her device wrote it), the
//                              strands that chain defines, copies of these – a hello taken back
//              from a group    wavelets outside hello/ join/ within/ quiet/ whose strand carries her n_, when this mark
//                              knot is the one of a device the moon let in under that n_ (its hello in within/, no earlier try)
//            Anything else waits for the signer – the moon's notes in join/, what rests in quiet/, another's account.
//            The request moves to quiet/ as the record once nothing of it waits.
//            Before: any hello under the same name gave its mark knot the say over every wavelet whose u_ a request named
//            – the moon's answers in join/ (their u_ stand in the listing its read link shows) and what lies in within/ too.
// Depends:   1-model (wavelet, ids, crypto, wavelet-name), 2-storage/once, join.js (readHello), state.js
// Test:      tests/remove.test.mjs, tests/drop-link.test.mjs
// Limits:    one request ≈ 0.3 KB + 80 B per strand; honouring = the listing given (or one of the whole store) + one read per
//            hello and chain of hers (each once while the page lives) + one delete per wavelet · a strand is hers by the
//            chain that defines it, its own bytes are not opened: in hello/, whoever knows the u_ of another's waiting take
//            can name it in a chain of his own · from a group the n_ in the request says whose a strand is: a device
//            within can ask for another's there (TODO.md, group).

import { readWavelet, headLine, defLine, waveletText } from '../1-model/wavelet.js';
import { newId, writeId, uOf } from '../1-model/ids.js';
import { signed, checkWitness } from '../1-model/crypto.js';
import { timeLabel, buildName, readName, ownName } from '../1-model/wavelet-name.js';
import { once } from '../2-storage/once.js';
import { readHello } from './join.js';
import { isAside, ASIDE, STATES } from './state.js';

const enc = new TextEncoder(), dec = new TextDecoder();
const NO_STRAND = ['chain', 'sharing-point', '?', '_']; // what a take's chain defines beside its strands (join.js STRAND)

/** Person: ask to remove. strands: [{ name, id }] as defined in her own chain. → path in hello/ */
export async function askRemove({ store, strands, device, person, markKnot = null, now = Date.now() }) {
  const id = newId({ q: device, n: person.id, now });
  const at = timeLabel(now);
  const text = await signed(markKnot, waveletText(headLine('chain', { '!': writeId(id), '@': person.label, "'t": at }),
    strands.map((s) => defLine(s.name, { id: writeId(s.id, s.id.hash) })),
    [`{${strands.map((s) => `:${s.name}`).join(' ')}} (quiet)'t(${at})`]));
  const path = `hello/${buildName({ words: ['quiet'], person: person.label, time: at, u: uOf(id), kind: 'chain', ext: 'sign' })}`;
  await store.write(path, enc.encode(text));
  return path;
}

/**
 * Signer: honour a request where its own device may take back what it names (see above) → { removed: [paths], waiting: [names] }.
 * all: a listing of the whole store ({ path, size }) if the caller has one – several requests of one look share it.
 */
export async function honorRemove({ store, requestPath, all = null }) {
  const text = dec.decode(await store.read(requestPath)), f = readWavelet(text), me = f.head.id, named = [...f.defs.values()];
  const files = all ?? await store.list(), nameOf = (p) => p.slice(p.lastIndexOf('/') + 1), parts = (p) => readName(ownName(nameOf(p)).name);
  const chain = (x) => x.path.endsWith('.chain.sign'), dirOf = (p) => p.slice(0, p.lastIndexOf('/') + 1);
  const by = (x, key) => once(store, { path: `${x.path}#by ${key}`, size: x.size }, async () => checkWitness(key, dec.decode(await store.read(x.path))).catch(() => false));
  const shows = (x) => once(store, { path: `${x.path}#shows`, size: x.size }, async () => { try { const h = readHello(dec.decode(await store.read(x.path))); return { q: h.device.id, n: h.person.id, key: h.device.key }; } catch { return null; } });
  // the hellos of this device (q_) and person (n_): waiting in hello/ (set aside or not), or in an account folder of within/
  const helloLike = (x) => { const n = parts(x.path); return chain(x) && Boolean(n) && (!n.part || n.part === ASIDE) && (x.path.startsWith('hello/') ? n.words?.[0] === 'hello' : x.path.startsWith('within/') && !String(n.words?.[1] ?? '').startsWith('u_')); };
  const mine = [];
  for (const x of files.filter(helloLike)) { const h = await shows(x); if (h && h.q === me.q && h.n === me.n) mine.push({ ...h, file: x }); }
  let key = null; // the mark knot the request is waveletmarked by, among the ones these hellos show
  for (const k of new Set(mine.map((h) => h.key))) if (await checkWitness(k, text).catch(() => false)) { key = k; break; }
  const result = { removed: [], waiting: [] };
  if (!key) { result.waiting = named.map((d) => d.name); return result; }
  const own = mine.filter((h) => h.key === key), where = new Set(['hello/', ...own.filter((h) => h.file.path.startsWith('within/')).map((h) => dirOf(h.file.path))]); // hello/ and her account folder(s)
  const within = own.some((h) => h.file.path.startsWith('within/') && !isAside(h.file.path)); // a device the moon let in
  // her own drop, among what the request names: her hellos, the chains this mark knot waveletmarked, the strands they define
  const asked = new Set(named.map((d) => d.id?.u).filter(Boolean)), found = files.filter((x) => asked.has(parts(x.path)?.u)), hers = new Set(own.map((h) => parts(h.file.path).u));
  for (const x of found.filter((y) => chain(y) && where.has(dirOf(y.path)) && !hers.has(parts(y.path).u))) {
    if (!(await by(x, key))) continue;
    hers.add(parts(x.path).u);
    try { for (const d of readWavelet(dec.decode(await store.read(x.path))).defs.values()) if (d.id?.u && !NO_STRAND.includes(d.kind)) hers.add(d.id.u); } catch { /* no chain */ }
  }
  const tide = (p) => STATES.some((state) => p.startsWith(`${state}/`));
  const mayGo = (x, d) => (tide(x.path) ? where.has(dirOf(x.path)) && hers.has(d.id.u) : within && d.id?.n === me.n);
  for (const d of named) {
    const here = found.filter((x) => parts(x.path)?.u === d.id?.u);
    if (!d.id?.u || !here.every((x) => mayGo(x, d))) { result.waiting.push(d.name); continue; }
    for (const x of here) { await store.remove(x.path); result.removed.push(x.path); }
  }
  if (!result.waiting.length) await store.move(requestPath, `quiet/${requestPath.slice('hello/'.length)}`);
  return result;
}
