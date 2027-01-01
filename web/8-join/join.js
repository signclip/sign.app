// join.js — hello, hello back, join, consent, within, quiet (decisions 08.11., 16.08).
//
// Purpose:   what the person sees in the share menu, and the folders of a signer behind it.
//            Each wavelet lies in exactly one folder; the first word of its name says the state.
//              1 hello        name sign recorded → (hello …) in hello/ (drop only); the name sign and the password
//                             gestures go along as takes of their own (15.11.): every wavelet of each take, named
//                             (hello)@(Lena)…(name sign) and (word)@(Lena)…(password gesture 1 · 2 · own), and the hello
//                             points to their chains by !( ) (never by name)
//              2 hello back   a signer with a z_ of this sharing point ambers the access + her sharing
//                             points → (join …) in join/ (read-only link); the device checks the waveletmark
//              3 join         swipe left: the device takes the access locally, drops ((join));
//                             advance() moves the hello, its takes, the answer and the marker to within/ → nothing of hers
//                             is left in hello/
//              4 consent      {:x :l} {:sharing-point.1} (consent) dropped; advance() moves all, the temporary
//                             answer too (kept in case the device app password fails), to within/@(name)!(n_…)/
//              5 quiet        the whole account folder moves to quiet/, nothing is deleted
//            New device: steps 1–3 only (no consent; it joins an account that exists).
//            What lies in hello/ is laid there by whoever holds the drop link (25.12., user: „Entwickler so wie es sein soll“).
//            So nothing there is believed by its name or by what it says of itself:
//              a marker counts by the mark knot of a hello the moon let in (joinMarkers) – before, a ((join)) as it lay
//              moved its hello into her account folder, and from there that device counted as hers (devicesOf);
//              a take is a hello's by its bytes: the hello names each chain with its hash, the chain each strand (brought).
// Depends:   1-model (wavelet, ids, hash, crypto, wavelet-name), 2-storage (once, layout, sharing-line)
// Test:      tests/join.test.mjs, tests/aside.test.mjs, tests/drop-link.test.mjs
// Limits:    request ≈ 0.5 KB, answer ≈ 0.5 KB + 100 B per sharing point; one advance = one move per wavelet of hers (a hello
//            with 4 takes ≈ 15) · whoever may write join/ or within/ – the moon's account, the administrators of its
//            storage – is believed: an answer there is the moon's ↑.

import { readWavelet, headLine, defLine, waveletText } from '../1-model/wavelet.js';
import { newId, writeId, uOf } from '../1-model/ids.js';
import { hashBytes } from '../1-model/hash.js';
import { signed, amber, unamber, checkWitness } from '../1-model/crypto.js';
import { timeLabel, buildName, readName, ownName } from '../1-model/wavelet-name.js';
import { withState, accountFolder, nameOf, isAside, markAside } from './state.js';
import { once } from '../2-storage/once.js';
import { writeSharingLine } from '../2-storage/sharing-line.js';
import { monthOf } from '../2-storage/layout.js';
import { ExistsError } from '../2-storage/memory.js';
import { KINDS } from '../1-model/symbols.js';

export { STATES, withState, accountFolder, stateOf, isAside } from './state.js';

const enc = new TextEncoder(), dec = new TextDecoder();

/** A chain file: head, definitions, one line, optionally on top of another file. */
export async function chainWavelet({ by, device, markKnot, now, defs = [], line, raw = null, below = null, words }) {
  const id = newId({ q: device, n: by.id, now });
  const at = timeLabel(now);
  const top = below ? [defLine('chain.1', { id: writeId(below.id, below.hash) })] : [];
  const text = await signed(markKnot ?? null, waveletText(headLine('chain', { '!': writeId(id), '@': by.label, "'t": at }),
    [...top, ...defs], [raw ? `${raw}'t(${at})` : `(${line.map((c) => (c.startsWith('{') ? c : `(${c})`)).join(' ')})'t(${at})`, ...(below ? ['{:chain.1}'] : [])]));
  return { text, name: buildName({ words, person: by.label, time: at, u: uOf(id), kind: 'chain', ext: 'sign' }) };
}
/** The name sign beside a rename note: same name, picture strand (rename.js). */
export const nameSignOf = (helloName) => buildName({ ...readName(helloName), kind: 'v', ext: 'mp4' });

const STRAND = (d) => d.id?.u && !['chain', 'sharing-point', '?', '_'].includes(d.kind);
const rank = (p) => { const part = readName(nameOf(p))?.part ?? ''; return part === 'name sign' ? 0 : part.endsWith(' own') ? 3 : Number(/(\d+)$/.exec(part)?.[1] ?? 9); }; // name sign · 1 · 2 · own
const kindRank = (p) => (/\.chain\.sign$/.test(p) ? 9 : /\.v\.(mp4|png|webm)$/.test(p) ? 0 : 1);

/**
 * The wavelets of one take on the device, from its visual strand: the chain that defines it and every strand that chain
 * defines (15.11.). Limits: one listing of chain/<month>/ and one per strand folder. → [paths], the chain last
 */
export async function takeWavelets(store, visualPath) {
  const n = readName(nameOf(visualPath)), month = monthOf(n.time);
  for (const c of (await store.list(`chain/${month}/`)).map((f) => f.path).filter((p) => p.endsWith('.chain.sign') && readName(nameOf(p))?.time === n.time)) {
    const strands = [...readWavelet(dec.decode(await store.read(c))).defs.values()].filter(STRAND);
    if (!strands.some((d) => d.id.u === n.u)) continue;
    const wavelets = [];
    for (const d of strands) {
      const folder = `${d.echo ? 'echo' : KINDS[d.kind]?.folder ?? 'take'}/${d.kind}/${month}/`;
      wavelets.push(...(await store.list(folder)).map((f) => f.path).filter((p) => readName(nameOf(p))?.u === d.id.u));
    }
    return [...wavelets, c];
  }
  return [visualPath];
}

/**
 * Everything that came with one hello, in the folder it lies in now (hello/, within/…, quiet/…): the takes its hello
 * points to (name sign, password gestures), every wavelet of each (15.11.). → paths, name sign first, each take's chain last,
 * behind them the copies a Nextcloud's drop made of them (22.12., wavelet-name.js ownName)
 */
export async function withHello(store, helloPath) {
  const folder = helloPath.slice(0, helloPath.lastIndexOf('/') + 1);
  const chains = new Set([...readWavelet(dec.decode(await store.read(helloPath))).defs.values()].filter((d) => d.kind === 'chain' && d.id?.u).map((d) => d.id.u));
  if (!chains.size) return [];
  const here = (await store.list(folder)).map((f) => f.path).filter((p) => p.slice(folder.length).indexOf('/') < 0);
  const us = new Set(chains);
  for (const p of here.filter((x) => x.endsWith('.chain.sign') && chains.has(readName(nameOf(x))?.u))) {
    for (const d of readWavelet(dec.decode(await store.read(p))).defs.values()) if (STRAND(d)) us.add(d.id.u);
  }
  return here.filter((p) => p !== helloPath && us.has(readName(ownName(nameOf(p)).name)?.u)).sort((a, b) => rank(a) - rank(b) || kindRank(a) - kindRank(b) || a.localeCompare(b));
}
/**
 * What a hello brings, by its bytes (25.12.): the hello names each take's chain with its hash, each chain names its strands
 * with theirs – a wavelet counts when its bytes are the ones named, under its own name or as a copy the drop made of it.
 * withHello() goes by the u_ in the names alone: right for moving and removing everything that came along, too little for the
 * moon's eye – whoever knows the names of her takes (every moon of hers holds the same four) can lay a wavelet of that name
 * into hello/, before her or after.
 * → { takes: [path …] name sign first, each take's chain last · copies: [path …] the same bytes once more ·
 *     missing: [{ u, kind }] named, and no wavelet with these bytes is here (kind: 'chain', or the strand's: 'v' · 'x' · 'w' …) ·
 *     beside: [path …] under one of these u_, other bytes }
 * Limits: each wavelet of its takes is read once while the page lives (once.js): 4 takes ≈ 16 wavelets, the pictures among them.
 */
export async function brought(store, helloPath, { bytesOf: given = null } = {}) { // bytesOf(file) → the hash of its bytes, if the caller reads them anyway
  const folder = helloPath.slice(0, helloPath.lastIndexOf('/') + 1), out = { takes: [], copies: [], missing: [], beside: [] };
  const named = [...readWavelet(dec.decode(await store.read(helloPath))).defs.values()].filter((d) => d.kind === 'chain' && d.id?.u);
  if (!named.length) return out;
  const own = (p) => ownName(nameOf(p)), byU = new Map(), asked = new Set();
  for (const f of (await store.list(folder)).filter((x) => x.path !== helloPath && x.path.slice(folder.length).indexOf('/') < 0)) {
    const u = readName(own(f.path).name)?.u;
    if (u) byU.set(u, [...(byU.get(u) ?? []), f]);
  }
  const bytesOf = given ?? ((f) => once(store, { path: `${f.path}#bytes`, size: f.size }, async () => hashBytes(await store.read(f.path))));
  /** The wavelet of this u_ with the bytes named, its own name before a copy → its path or null; the others: a copy, or beside. */
  const pick = async (id, kind) => {
    if (asked.has(id.u)) return null; // named twice (two chains, one strand): looked at once
    asked.add(id.u);
    let found = null;
    for (const f of (byU.get(id.u) ?? []).sort((x, y) => (own(x.path).copy ? 1 : 0) - (own(y.path).copy ? 1 : 0) || x.path.localeCompare(y.path))) {
      const same = Boolean(id.hash) && (await bytesOf(f)) === id.hash;
      if (same && !found) found = f.path; else (same ? out.copies : out.beside).push(f.path);
    }
    if (found) out.takes.push(found); else out.missing.push({ u: id.u, kind });
    return found;
  };
  for (const d of named) {
    const chain = await pick(d.id, 'chain');
    if (chain) for (const strand of readWavelet(dec.decode(await store.read(chain))).defs.values()) if (STRAND(strand)) await pick(strand.id, strand.kind);
  }
  const part = (p) => rank(own(p).name), kind = (p) => kindRank(own(p).name); // a copy stands where its own name stands
  out.takes.sort((x, y) => part(x) - part(y) || kind(x) - kind(y) || x.localeCompare(y));
  return out;
}
/** Is everything the moon's eye needs of this hello here, as named: each take's chain and its picture? (brought) */
export const whole = (b) => !b.missing.some((m) => m.kind === 'chain' || m.kind === 'v');
const belowOf = async (bytes) => ({ id: readWavelet(dec.decode(bytes)).head.id, hash: await hashBytes(bytes) });

/**
 * Takes that go along with a note into hello/ (hello, rename): each whole, bytes unchanged, renamed to
 * (words)@(person)…(part). → { defs: [':chain.2!(…)' …], refs: [':chain.2' …] } for the note that points to them.
 */
export async function takesAlong({ store, takes = [], person, folder = 'hello/', onFile = () => {} }) {
  const defs = [], refs = [];
  let sent = 0;
  for (const t of takes) {
    for (const p of await takeWavelets(t.from, t.visual)) {
      const n = readName(nameOf(p)), bytes = await t.from.read(p);
      await store.write(`${folder}${buildName({ ...n, to: [], words: t.words ?? n.words, person: person.label, part: t.part })}`, bytes)
        .catch((err) => { if (!(err instanceof ExistsError)) throw err; }); // sent once already (same take, same bytes)
      onFile(++sent); // the surface: one dot more on the line
      if (!p.endsWith('.chain.sign')) continue;
      const name = `chain.${refs.length + 2}`;
      defs.push(defLine(name, { id: writeId(readWavelet(dec.decode(bytes)).head.id, await hashBytes(bytes)) }));
      refs.push(`:${name}`);
    }
  }
  return { defs, refs };
}

/**
 * 1 · Device: say hello. device: { id, label, key } · viewKnot: ECDH public key · target: label ·
 * takes: [{ from (store of the device), visual (path of the take's visual strand), part ('name sign' · 'password gesture 1' · '… 2' · '… own'),
 * words (front of the name: ['hello'] for the name sign; none = the take's own context words) }] (15.11.).
 * Each take goes whole (every strand and its chain, bytes unchanged, only renamed); the hello comes last and points to them.
 */
export async function sayHello({ store, device, markKnot = null, person, target, viewKnot, lineKnot = null, own = [], takes = [], now = Date.now(), onFile = () => {} }) { // lineKnot: public half of the line knot (grant.js) · own: the password this device made for its account, ambered for each moon (own-password.js, 28.12.)
  const { defs, refs } = await takesAlong({ store, takes, person, onFile });
  defs.unshift(defLine('sharing-point.1', { hint: device.label, id: `${device.id} z_${device.key}` }));
  const f = await chainWavelet({ by: person, device: device.id, markKnot, now, words: ['hello', target], defs,
    line: ['hello', target, `view ${viewKnot}`, ...(lineKnot ? [`line ${lineKnot}`] : []), ...own.map((text) => `ambered ${text}`), '{:sharing-point.1}', ...(refs.length ? [`{${refs.join(' ')}}`] : [])] });
  const path = `hello/${f.name}`;
  await store.write(path, enc.encode(f.text)); // the hello last: whoever finds it finds its takes
  return path;
}

/** Signer: what a hello asks. → { person, device: { label, id, key }, target, viewKnot, lineKnot (null = none), own (what it brings ambered for the moons) } */
export function readHello(text) {
  const f = readWavelet(text);
  const d = f.defs.get('sharing-point.1');
  const m = /\(\(hello\) \(([^()]*)\) \(view ([0-9A-Z]+)\)/.exec(f.rows[0]?.text ?? '');
  if (!d?.id?.z || !m) throw new Error('not a hello');
  const lineKnot = /\(line ([0-9A-Z]+)\)/.exec(f.rows[0]?.text ?? '')?.[1] ?? null;
  const own = [...(f.rows[0]?.text ?? '').matchAll(/\(ambered ([0-9A-Z]+ [0-9A-Z]+ [0-9A-Z]+)\)/g)].map((x) => x[1]);
  return { person: { id: f.head.id.n, label: f.head['@'] }, device: { label: d.hint, id: d.id.q, key: d.id.z.slice(2) }, target: m[1], viewKnot: m[2], lineKnot, own };
}

/**
 * 2 · Signer: hello back. secret (e.g. Nextcloud user + app password) and the sharing points the person
 * will see are ambered together for the asking device. join/ is readable by link, so its wavelet name holds
 * only the u_ of the hello (the device finds its answer by it), no name, no target.
 */
export async function helloBack({ store, helloPath, secret, sharingPoints = [], signer, now = Date.now() }) {
  const bytes = await store.read(helloPath);
  const ask = readHello(dec.decode(bytes));
  const payload = [secret, ...sharingPoints.map((sp, i) => defLine(`sharing-point.${i + 1}`, { hint: sp.label, path: sp.path, id: sp.id }))].join('\n');
  const f = await chainWavelet({ by: signer.person, device: signer.device, markKnot: signer.markKnot, now,
    below: await belowOf(bytes), words: ['join', readName(nameOf(helloPath)).u], line: ['hello', `ambered ${await amber(ask.viewKnot, payload)}`] });
  const path = `join/${f.name}`;
  await store.write(path, enc.encode(f.text));
  return path;
}

/** Device: its answer in join/, found by the u_ of its own hello. */
export const answerFor = (paths, helloPath) => paths.find((p) => p.startsWith('join/') && readName(nameOf(p))?.words.includes(readName(nameOf(helloPath)).u)) ?? null;
/** Signer: does this hello stand in join? Answered – and not set aside: one sent back (join ↓) keeps its note in join/ ("again") and lies in hello/, aside (22.12.). */
export const answered = (paths, helloPath) => !isAside(helloPath) && Boolean(answerFor(paths, helloPath));

/**
 * 3 · Device: join. Checks that hello back is waveletmarked by a signer of the sharing point (signers:
 * { q_…: z_ }), opens it with the private view knot (it never leaves the device), drops ((join))
 * into hello/. → { secret, sharingPoints, marker (bytes, kept on the device for consent) }
 */
export async function join({ store, joinPath, viewKnotPrivate, signers, device, markKnot = null, person, now = Date.now() }) {
  const text = dec.decode(await store.read(joinPath));
  let ok = false;
  for (const key of Object.values(signers ?? {})) ok ||= await checkWitness(key, text);
  if (!ok) throw new Error('hello back is not waveletmarked by a signer of this sharing point');
  const m = /\(\(hello\) \(ambered ([0-9A-Z]+ [0-9A-Z]+ [0-9A-Z]+)\)\)/.exec(readWavelet(text).rows[0]?.text ?? '');
  if (!m) throw new Error('no ambered access in this file');
  const [secret, ...defs] = (await unamber(viewKnotPrivate, m[1])).split('\n');
  const sharingPoints = [...readWavelet([':chain', ...defs].join('\n')).defs.values()].map((d) => ({ label: d.hint, path: d.path, id: d.id?.q ?? null }));
  const f = await chainWavelet({ by: person, device: device.id, markKnot, now, below: await belowOf(enc.encode(text)),
    words: ['join', ...readName(nameOf(joinPath)).words.slice(1)], line: ['join'] });
  await store.write(`hello/${f.name}`, enc.encode(f.text));
  return { secret, sharingPoints, marker: enc.encode(f.text) };
}

/**
 * 4 · Device: consent, in the settings of its new sharing point; on top of its join marker.
 * kinds: what may be processed · at: { path, id } the sharing point it is about (the own one).
 */
export async function consent({ store, marker, kinds, at, device, markKnot = null, person, now = Date.now() }) {
  const f = await chainWavelet({ by: person, device: device.id, markKnot, now, below: await belowOf(marker), words: ['join', 'consent'],
    defs: [defLine('sharing-point.1', { hint: at.label, path: at.path, id: at.id })], raw: writeSharingLine({ what: kinds, to: 1, marks: ['consent'] }) });
  await store.write(`hello/${f.name}`, enc.encode(f.text));
  return `hello/${f.name}`;
}

const TAKE_OF_HELLO = /^(name sign|password gesture )/; // the parts takesAlong gives the takes of a hello
/**
 * What the chains among files ({ path, size }) say, and who; each read once (once.js). → { path, q, n, says, key, u, refs, strands }
 *   says     'hello' · 'back' = the moon's answer ((hello) (ambered …)) · 'join' = a ((join)) or a consent · null
 *   key      the mark knot a hello shows · u: the u_ its name speaks of · refs: the u_ of the chains it lies on
 *   strands  the u_ of the strands it defines (a take's chain)
 */
const chainsOf = (store, files) => Promise.all(files.filter((f) => f.path.endsWith('.chain.sign')).map((f) => once(store, { path: `${f.path}#said`, size: f.size }, async () => {
  const text = dec.decode(await store.read(f.path));
  let id = null, key = null, refs = [], strands = [];
  try {
    const w = readWavelet(text), defs = [...w.defs.values()];
    id = w.head.id; refs = defs.filter((d) => d.kind === 'chain' && d.id?.u).map((d) => d.id.u); strands = defs.filter(STRAND).map((d) => d.id.u);
  } catch { /* no chain: nobody's */ }
  const says = /\n\(\(hello\) \(ambered /.test(text) ? 'back' : /\n\(\(hello\) /.test(text) ? 'hello' : /\n\(\(join\)\)'t/.test(text) || / \(consent\)'t/.test(text) ? 'join' : null;
  if (says === 'hello') try { key = readHello(text).device.key; } catch { /* a hello that shows no mark knot */ }
  return { path: f.path, q: id?.q ?? null, n: id?.n ?? null, says, key, u: (readName(nameOf(f.path))?.words ?? []).filter((w) => w.startsWith('u_')), refs, strands };
})));
/** Is this wavelet waveletmarked by that mark knot? Looked at once per knot while the page lives. */
const markedBy = (store, f, key) => once(store, { path: `${f.path}#by ${key}`, size: f.size }, async () => checkWitness(key, dec.decode(await store.read(f.path))).catch(() => false));

/**
 * Signer: the markers in hello/ that count (25.12.). A ((join)) or a consent says something when the mark knot of a hello the
 * moon let in waveletmarked it – a hello of the same device (q_) and person (n_) that lies in within/ and is no earlier try
 * (join ↑ brought it there), or lies in hello/ with the moon's answer in join/. Anything else named "join" in hello/ moves
 * nothing: whoever holds the drop link can lay it there. Before, a marker was believed as it lay – it moved its hello into her
 * account folder, where that device counted as one of hers (devicesOf: the notes of a move with the access to her new
 * location, an old location going quiet).
 * person: only hers (the label in the names, her n_ inside) · within: a listing of within/ if the caller has one
 * → [{ path, q, n, label, key, hello (the hello it stands for), u (of that hello), folder (where that hello lies in within/, else null) }]
 * Limits: one list each of hello/, join/ and within/; each chain read once, a marker checked once per mark knot it could be by.
 */
export async function joinMarkers(store, { person = null, within = null } = {}) {
  const parts = (p) => readName(ownName(nameOf(p)).name), top = (f) => f.path.indexOf('/', 6) < 0;
  const hello = (await store.list('hello/')).filter(top);
  const said = (await chainsOf(store, hello.filter((f) => parts(f.path)?.words?.[0] === 'join' && (!person || parts(f.path)?.person === person.label))))
    .filter((c) => c.says === 'join' && c.q && c.n && (!person || c.n === person.id));
  if (!said.length) return [];
  const labels = new Set(said.map((c) => parts(c.path)?.person)), ns = [...new Set(said.map((c) => String(c.n).toLowerCase()))], named = new Set(said.flatMap((c) => [...c.u, ...c.refs]));
  const inside = within ?? await store.list('within/').catch(() => []), answers = await store.list('join/').catch(() => []);
  // where a hello of theirs can lie in within/: in a folder of that n_, or beside a wavelet the marker names – only where to look; what counts is the mark knot
  const beside = new Set(inside.filter((f) => named.has(parts(f.path)?.u)).map((f) => f.path.split('/')[1]));
  const near = (f) => { const dir = f.path.split('/')[1] ?? ''; return f.path.split('/').length === 3 && (beside.has(dir) || ns.some((n) => dir.toLowerCase().endsWith(`!(${n})`))); };
  const helloLike = (f) => { const n = parts(f.path); return Boolean(n) && !n.part && !isAside(f.path) && !String(n.words?.[1] ?? '').startsWith('u_'); }; // no take's chain, no earlier try, no answer or marker
  const waits = (await chainsOf(store, hello.filter((f) => parts(f.path)?.words?.[0] === 'hello' && labels.has(parts(f.path)?.person) && helloLike(f)))).filter((c) => c.says === 'hello' && c.key);
  const within_ = (await chainsOf(store, inside.filter((f) => near(f) && helloLike(f)))).filter((c) => c.says === 'hello' && c.key);
  const back = new Set((await chainsOf(store, answers.filter((f) => { const n = parts(f.path); return n?.words?.length === 2 && n.words[0] === 'join'; }))).filter((c) => c.says === 'back').flatMap((c) => c.u));
  const letIn = [...within_.map((c) => ({ ...c, folder: c.path.split('/')[1] })), ...waits.filter((c) => back.has(parts(c.path)?.u)).map((c) => ({ ...c, folder: null }))];
  const out = [];
  for (const m of said) {
    const file = hello.find((f) => f.path === m.path);
    for (const h of letIn.filter((x) => x.q === m.q && x.n === m.n)) {
      if (!(await markedBy(store, file, h.key))) continue;
      out.push({ path: m.path, q: m.q, n: m.n, label: parts(m.path)?.person ?? '', key: h.key, hello: h.path, u: parts(h.path).u, folder: h.folder });
      break;
    }
  }
  return out;
}
const takesOf = async (store, hellos) => [...new Set((await Promise.all(hellos.map((p) => withHello(store, p)))).flat())];
/** The takes these hellos point to and none of the others does (a hello said anew points to the same takes). → [path] */
export async function takesOnlyOf(store, hellos, others = []) {
  const keep = new Set(await takesOf(store, others));
  return (await takesOf(store, hellos)).filter((p) => !keep.has(p));
}

/**
 * Signer: the hellos of one person in hello/, by her n_, the newest first (22.12.). Of what one device said for her the newest
 * counts: → [{ path, q, live }], live = it does and is not set aside – it waits, or stands in join; the others are earlier tries.
 * Limits: one listing; each hello read once while the page lives.
 */
export async function hellosOf(store, id) {
  const files = (await store.list('hello/')).filter((f) => f.path.indexOf('/', 6) < 0 && /^\(hello /.test(nameOf(f.path)));
  const list = (await chainsOf(store, files)).filter((c) => c.says === 'hello' && String(c.n).toLowerCase() === id.toLowerCase()).sort((a, b) => timeOf(b.path).localeCompare(timeOf(a.path)));
  return list.map((c, i) => ({ path: c.path, q: c.q, live: !isAside(c.path) && list.findIndex((x) => x.q === c.q) === i }));
}
const timeOf = (p) => readName(nameOf(p))?.time ?? '';
/** What the same device said for the same person before this hello (ask: readHello of it): its earlier tries, they go where it goes. → [path] */
export async function triesOf(store, helloPath, { person, device }) {
  return (await hellosOf(store, person.id)).filter((x) => x.q === device.id && timeOf(x.path) < timeOf(helloPath)).map((x) => x.path);
}
/** The name in within/ of a hello that goes along: of several tries only the one that was answered counts, the others carry (aside) there too. */
export const inside = (path, tried) => withState(tried ? markAside(nameOf(path)) : nameOf(path), 'within');

/**
 * Signer: advance what the person dropped into hello/ (never readable by others). A ((join)) → her
 * hello, the marker and the answer leave hello/ and join/ for within/, the signer's overview of what
 * is done. A consent → also into within/. Returns the new paths.
 * Whose it is, her n_ says, never her name alone (22.12.: a hello set aside stays in hello/ for long – another Lena's hello
 * and takes went into the account of the first Lena who joined) – and of the markers under her n_ only those count that a
 * device the moon let in waveletmarked (25.12., joinMarkers). What goes: these markers, every hello that device said for her
 * (the one answered and her earlier tries – the same q_, the same mark knot), the takes they point to, their answers, copies
 * of these the Nextcloud made (ownName) – and takes of her name no hello points to (an upload that broke off) when that same
 * mark knot waveletmarked their chain (25.12.: before, any take laid under her name went into her account with her next
 * join, and by the time its name claimed it could stand there as her first). The markers go last: broken off midway, the
 * next look goes on where this one stopped.
 * folder: where a hello that is not in within/ yet goes (a known account, a new device of hers 15.11.; else her own new one);
 * one that lies in within/ already says the folder itself. within: a listing of within/ if the caller has one.
 */
export async function advance({ store, person, folder = accountFolder(person), within = null }) {
  const own = (p) => ownName(nameOf(p)).name, partsOf = (p) => readName(own(p));
  const files = (await store.list('hello/')).filter((f) => f.path.indexOf('/', 6) < 0 && partsOf(f.path)?.person === person.label), named = files.map((f) => f.path);
  const markers = await joinMarkers(store, { person, within }), yes = markers.map((m) => m.path);
  if (!yes.length) return [];
  const into = markers.map((m) => m.folder).find(Boolean) ?? folder;
  const chains = await chainsOf(store, files), hers = (c) => c.n === person.id, hellos = chains.filter((c) => c.says === 'hello');
  const theirs = (c) => markers.some((m) => m.q === c.q && m.key === c.key); // said by a device that joined: the same q_, the same mark knot
  const mine = hellos.filter((c) => hers(c) && theirs(c)).map((c) => c.path), said = markers.map((m) => m.u); // said: the u_ of the hello each marker stands for
  const takes = await takesOf(store, mine), goes = new Set([...takes, ...mine, ...yes]);
  const kept = new Set(await takesOf(store, hellos.map((c) => c.path).filter((p) => !mine.includes(p)))); // kept: what a hello that stays (another device of hers, another person) points to
  // takes nobody points to: theirs when the mark knot of a device that joined waveletmarked their chain – the chain, and the strands it defines
  const loose = files.filter((f) => !goes.has(f.path) && !kept.has(f.path) && !kept.has(`hello/${own(f.path)}`) && TAKE_OF_HELLO.test(partsOf(f.path)?.part ?? '') && partsOf(f.path)?.words?.[0] !== 'rename');
  const written = new Set();
  for (const c of await chainsOf(store, loose)) {
    const file = loose.find((f) => f.path === c.path);
    for (const key of new Set(markers.map((m) => m.key))) if (await markedBy(store, file, key)) { for (const u of [partsOf(c.path)?.u, ...c.strands]) written.add(u); break; }
  }
  const left = named.filter((p) => !goes.has(p) && (goes.has(`hello/${own(p)}`) || (loose.some((f) => f.path === p) && written.has(partsOf(p)?.u)))); // copies of what goes, and what that device wrote before
  const us = [...said, ...mine.map((p) => readName(nameOf(p)).u)]; // the hello may be in within/ already (join ↑)
  const answers = us.length ? (await store.list('join/')).map((f) => f.path).filter((p) => us.some((u) => readName(nameOf(p))?.words.includes(u))) : [];
  const moved = [];
  for (const p of [...takes, ...left, ...mine, ...answers, ...yes]) {
    const to = `within/${into}/${inside(p, mine.includes(p) && !said.includes(readName(nameOf(p)).u))}`;
    await store.move(p, to);
    moved.push(to);
  }
  return moved;
}

/**
 * Signer, an account looked at (14.11.): its devices, from the hellos in within/ → [{ device: { label, id, key }, viewKnot, helloPath }].
 * user: the account (n_…, any case). Limits: one listing of within/ + one read per hello.
 */
export async function devicesOf(store, user) {
  const mark = `!(${user.toLowerCase()})/`;
  const paths = (await store.list('within/')).map((f) => f.path).filter((p) => p.toLowerCase().includes(mark) && p.endsWith('.chain.sign') && !isAside(p)); // an earlier try of the same device names no second one (22.12.)
  const out = [];
  for (const helloPath of paths) {
    try { const h = readHello(dec.decode(await store.read(helloPath))); out.push({ device: h.device, viewKnot: h.viewKnot, helloPath }); } catch { /* the join marker, a consent, a note of her number: no device */ }
  }
  return out;
}

/** Signer: one device goes quiet (↓, "Gerät sperren"): its hello, name sign and answer move to quiet/; its ambers count until now.
 *  signer: { device, person, markKnot } ambers the note (27.11., audit M2); without one the note is not ambered, and a
 *  device that knows the tide's signers does not follow it. */
export async function quietDevice(store, helloPath, { signer = null, now = Date.now() } = {}) {
  const folder = helloPath.split('/')[1], u = readName(nameOf(helloPath))?.u;
  const takes = new Set(await withHello(store, helloPath)); // its name sign and password gestures (15.11.)
  const mine = (await store.list(`within/${folder}/`)).map((f) => f.path).filter((p) => { const n = readName(nameOf(p)); return takes.has(p) || n?.u === u || n?.words?.includes(u); });
  const moved = [];
  for (const p of mine) { const to = `quiet/${folder}/${withState(nameOf(p), 'quiet')}`; await store.move(p, to); moved.push(to); }
  const at = timeLabel(now); // a note in join/ (read by the device through the tide, 15.11.): it logs itself out, its app password deletes itself
  if (u) await store.write(`join/${buildName({ words: ['join', u, 'quiet'], time: at, u, kind: 'chain', ext: 'sign' })}`, enc.encode(await quietNote({ u, signer, at, now })));
  return moved;
}

/** The quiet note for the device whose hello is u: `((quiet) (u_…))`, waveletmarked by the signer. The u stands inside what is
 *  ambered, so a note for one device, laid under another's name, says nothing to that one. */
async function quietNote({ u, signer, at, now }) {
  if (!signer) return `:chain't(${at})\n((quiet) (${u}))\n`;
  const id = newId({ q: signer.device, n: signer.person.id, now });
  return signed(signer.markKnot, waveletText(headLine('chain', { '!': writeId(id), '@': signer.person.label, "'t": at }), [], [`((quiet) (${u}))'t(${at})`]));
}

/**
 * Device: was I quieted? Looks at join/ through the tide for a note named for my hello (u). signers: { q_: z_ } the
 * tide's trusted signers (signers.js) – then only a note waveletmarked by one of them, naming u inside, counts; null (a tide
 * that names no signer): the name is enough, as before. The 20 newest notes named so are read; more junk than that
 * hides a real one (the device then stays logged in, its wavelets are in quiet/ all the same). → true | false
 */
export async function quieted(store, u, signers = null) {
  if (!u) return false;
  const named = (await store.list('join/')).map((f) => f.path).filter((p) => { const n = readName(nameOf(p)); return n?.words?.includes(u) && n.words.includes('quiet'); });
  if (!signers) return named.length > 0;
  for (const p of named.slice(-20)) {
    try {
      const text = dec.decode(await store.read(p)), f = readWavelet(text), by = f.head.id.q;
      if (f.rows.some((r) => r.text.startsWith(`((quiet) (${u}))`)) && signers[by] && await checkWitness(signers[by], text)) return true;
    } catch { /* not readable, not ambered: says nothing */ }
  }
  return false;
}

/** 5 · Signer: quiet. Every wavelet of the account moves to quiet/ with the state word changed. */
export async function goQuiet({ store, person }) {
  const folder = accountFolder(person);
  const wavelets = await store.list(`within/${folder}/`);
  if (!wavelets.length) throw new Error(`no account: ${folder}`);
  const moved = [];
  for (const { path } of wavelets) {
    const to = `quiet/${folder}/${withState(nameOf(path), 'quiet')}`;
    await store.move(path, to);
    moved.push(to);
  }
  return moved;
}
