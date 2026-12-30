// likeness-flow.js — the faces of one's own takes on this device, and finding a person by them (02.12., user: „wer
//               im Bild ist, erkennen und filtern“ · „einen Namen eintippen, ein Profil oder ein Bild … dann
//               automatisch alle finden“ · „auf jedem sharing point für seine“).
//
// Purpose:   as computed.js does for landmarks: after a take is kept, and for earlier ones of this person on this
//            device (≤ CATCH_UP a session), its visual gives a likeness :~k (6-compute/likeness.js) beside the take in
//            echo/, one chain on top; it goes on with the take's other wavelets by the rules. Then, in this session:
//              faces    every face of the takes read here (computed now, or a :~k already there, ≤ READ wavelets read)
//              groups   the same face across takes (clusterFaces) – a group has no name until the data gives one:
//                       a take with exactly one face and exactly one name in its words (@profile, [[Logseq]], a
//                       someone's name) votes; the group takes the name most voted for (namesOf)
//              words    each named group's name is a word of its takes in the index (context table): typing the name
//                       finds every take the person is seen in, as typing any word does – also takes whose words
//                       never named her (apply)
//              picture  alikeOf(key): the takes in which a face of this take is seen again – the take in the button
//                       finds the others with the same person, named or not (similar-flow.js)
//              off      settings.flowsOff holds 'v>k'; a name in settings.likenessOff is never given to a face
// In / out:  likenessOf(A, { load, frames }) → { after(out), apply(index), alikeOf(key), names(), state, idle() }
// Depends:   6-compute/likeness.js, 6-compute/face.js, 6-compute/frames.js, 1-model/ids
// Test:      tests/likeness.test.mjs (an engine and stores of the test's own)
// Limits:    one take at a time, ≤ 8 pictures of it · faces live in this session (≈ 0.6 KB each in memory: 10⁴ faces ≈
//            6 MB); at the start ≤ READ = 400 earlier :~k wavelets are read (≈ 0.3 KB each) · alikeOf compares with every
//            face: 10⁴ faces ≈ 2 ms · names only from this device's data – nothing asked outside.

import { idKey, idTime } from '../1-model/ids.js';
import { has } from '../1-model/has.js';
import { LIKENESS, clusterFaces, namesOf, namesIn, votesOf, readLikeness, dist } from '../6-compute/likeness.js';

export const FLOW = 'v>k', CATCH_UP = 20, READ = 400;
const like = () => import('../6-compute/likeness.js');
const loadFace = async () => (await import('../6-compute/face.js')).loadFace();
const stillsOf = async (blob) => { const out = []; for await (const f of (await import('../6-compute/frames.js')).framesOf(blob, { fps: 1, most: 8 })) out.push({ t: f.t, image: f.image }); return out; };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export function likenessOf(A, { load = loadFace, stills = stillsOf, pause = 300 } = {}) {
  const s = { status: 'off', engine: null, done: 0, failed: new Set(), budget: CATCH_UP, running: null, faces: [], read: false, groups: [], names: new Map(), words: new Map() };
  const on = () => has('models') && !(A.settings?.flowsOff ?? []).includes(FLOW);
  const calm = () => A.st.rec === 'idle' && (globalThis.document?.visibilityState ?? 'visible') === 'visible';
  const rest = async () => { while (!calm()) await sleep(pause); };

  /** The take chain that names a visual key, and its words. */
  const chainOfVisual = (key) => { for (const c of A.index?.tables.chains.values() ?? []) for (const d of c.defs.values()) if (d.kind === 'v' && d.id && idKey(d.id) === key) return c; return null; };
  const wordsOf = (c) => { const out = []; for (const d of c?.defs?.values() ?? []) if (d.kind === 'x' && d.id) out.push(...(A.index.tables.strands.get(idKey(d.id))?.words ?? [])); return out; };
  const known = () => new Set((A.someoneNames?.() ?? []).map((n) => String(n).toLowerCase()));

  function remember(key, faces, words) {
    s.faces = s.faces.filter((f) => f.key !== key);
    faces.forEach((f, i) => s.faces.push({ key, i, v: f.v, t: f.t }));
    s.words.set(key, { faces: faces.length, names: namesIn(words, known()) });
    regroup();
  }
  function regroup() {
    s.groups = clusterFaces(s.faces);
    const off = new Set((A.settings?.likenessOff ?? []).map((n) => String(n).toLowerCase()));
    s.names = namesOf(s.groups, votesOf([...s.words].map(([key, w]) => ({ key, ...w }))), off);
  }

  /** The :~k wavelets already beside one's own takes (once a session, ≤ READ). */
  async function readEarlier() {
    if (s.read || !A.index || !A.store) return;
    s.read = true;
    let n = 0;
    for (const c of A.index.tables.chains.values()) {
      if (n >= READ) break;
      if (c.from?.store && c.from.store !== 'own') continue;
      for (const d of c.defs.values()) {
        if (d.kind !== 'k' || !d.id) continue;
        const at = [...(A.index.tables.sharingPoints?.get(d.id.u) ?? [])].find((p) => p.startsWith('own:'));
        const src = [...c.defs.values()].find((x) => x.kind === 'v' && x.id && !x.echo);
        if (!at || !src) continue;
        try { const k = readLikeness(await A.store.read(at.slice(4))); remember(idKey(src.id), k.faces, wordsOf(c)); n += 1; } catch { /* a file not readable: left out */ }
      }
    }
  }

  async function ensure() {
    if (s.engine || s.status === 'none') return s.engine;
    s.status = 'loading';
    try { s.engine = await load(); s.status = 'ready'; } catch (err) { console.warn('likeness: not computed on this device –', err?.message ?? err); s.status = 'none'; }
    return s.engine;
  }

  async function loop() {
    await readEarlier().catch(() => {});
    const engine = await ensure();
    if (!engine) return;
    const { pendingLikeness, computeLikeness } = await like();
    const mine = ({ person, store, visual }) => store === 'own' && visual.store === 'own' && person === A.person?.id;
    while (on() && s.budget > 0) {
      await rest();
      await A.reindex?.();
      const due = pendingLikeness(A.index, { method: engine.label, may: mine }).filter((d) => !s.failed.has(d.key));
      if (!due.length) break;
      const item = due.sort((a, b) => idTime(b.id) - idTime(a.id))[0];
      s.budget -= 1; s.status = 'computing';
      try {
        const r = await computeLikeness({ item, stores: new Map([['own', A.store]]), own: A.store, engine, stills, device: A.device, person: A.person, markKnot: await A.amberKey?.() });
        s.done += 1;
        remember(item.key, r.faces, wordsOf(chainOfVisual(item.key)));
        A.engine?.afterTake?.([r.echo, r.chain].filter(Boolean)).catch(() => {});
        A.similar?.refresh?.();
      } catch (err) { s.failed.add(item.key); console.warn('likeness', err?.message ?? err); }
      s.status = 'ready';
    }
  }
  const wake = () => { s.running ??= loop().catch((err) => console.warn('likeness', err?.message ?? err)).finally(() => { s.running = null; }); return s.running; };

  return {
    on,
    /** A take was kept or brought in: it is due. */
    after(out) { if (!on() || !out?.saved) return null; s.budget += 1; return wake(); },
    wake,
    /** Each named group's name as a word of its takes, in this index (after every build: the index forgets it). */
    apply(index) {
      const T = index?.tables;
      if (!T?.context) return 0;
      let n = 0;
      for (const g of s.groups) {
        const name = s.names.get(g.id);
        if (!name) continue;
        const w = name.normalize('NFC').toLowerCase(), set = T.context.get(w) ?? new Set();
        for (const f of g.faces) if (!set.has(f.key)) { set.add(f.key); n += 1; }
        T.context.set(w, set);
        if (w.startsWith('@')) { const bare = w.slice(1), b = T.context.get(bare) ?? new Set(); for (const f of g.faces) b.add(f.key); T.context.set(bare, b); }
      }
      return n;
    },
    /** The takes in which a face of this take is seen again (key: its visual), nearest first → [{ key, d }]. */
    alikeOf(key) {
      const mine = s.faces.filter((f) => f.key === key), best = new Map();
      if (!mine.length) return [];
      for (const f of s.faces) {
        if (f.key === key) continue;
        for (const m of mine) { const d = dist(m.v, f.v); if (d < LIKENESS.same && d < (best.get(f.key) ?? Infinity)) best.set(f.key, d); }
      }
      return [...best].map(([k, d]) => ({ key: k, d })).sort((a, b) => a.d - b.d);
    },
    /** The groups with a name: [{ name, takes }]. */
    names: () => s.groups.filter((g) => s.names.has(g.id)).map((g) => ({ name: s.names.get(g.id), takes: new Set(g.faces.map((f) => f.key)).size })),
    remember,
    idle: () => s.running ?? Promise.resolve(),
    get state() { return { on: on(), status: s.status, done: s.done, failed: s.failed.size, faces: s.faces.length, groups: s.groups.length, named: s.names.size }; },
  };
}
