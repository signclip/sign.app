// known.js — what the tide already knows of a person (15.11.): her account folder in within/, and there her first
//            name sign and password gestures, so the moon sees a new device's takes beside the originals (Doppel).
//
// Depends:   1-model/wavelet-name, join.js, state.js
// Test:      tests/join.test.mjs, tests/aside.test.mjs
// Limits:    an ID matches only by the ID; the name only offers candidates for the Doppel (16.11.: the moon decides by
//            eye: ↑ = same person as the one above, Doppel squeezed away + ↑ = a new account); one list of within/ per look.

import { readName } from '../1-model/wavelet-name.js';
import { withHello, readHello, answered, takesOnlyOf } from './join.js';
import { isAside } from './state.js';

const dec = new TextDecoder();

const nameOf = (p) => p.slice(p.lastIndexOf('/') + 1);
const visual = (p) => /\.(mp4|png)$/.test(p) && Boolean(readName(nameOf(p))); // a copy a Nextcloud's drop made ("… (2).mp4", wavelet-name.js ownName) shows nothing new
const timeOf = (p) => readName(nameOf(p))?.time ?? '';
const under = async (store, base) => (await store.list(`${base}/`).catch(() => [])).map((f) => f.path);
const within = (store) => under(store, 'within');

const folders = async (store) => [...new Set((await within(store)).map((x) => x.split('/')[1]).filter(Boolean))];
const hasId = (folder, id) => folder.toLowerCase().endsWith(`!(${id.toLowerCase()})`);

/**
 * The account folder in within/ ('@(Lena)!(n_…)') or null. With an ID only by the ID (back from her paper, 15.11.;
 * 16.11.: two persons with one name stay two accounts). Without an ID by name (older hellos).
 */
export async function knownFolder(store, label, id = null) {
  const all = await folders(store);
  return (id ? all.find((f) => hasId(f, id)) : all.find((f) => f.startsWith(`@(${label})!(`))) ?? null;
}

/** Every account a hello may belong to, for the Doppel (16.11.): her ID first, then each folder of the same name. */
export async function candidates(store, label, id = null) {
  const all = await folders(store);
  const byId = id ? all.filter((f) => hasId(f, id)) : [];
  return [...byId, ...all.filter((f) => f.startsWith(`@(${label})!(`) && !byId.includes(f))];
}
/** The account (Nextcloud user) behind a folder: its n_, small. */
export const userOf = (folder) => /!\(([^()]*)\)$/.exec(folder)?.[1]?.toLowerCase() ?? null;

/** Which piece a wavelet shows: '' = name sign · 'password gesture 1' · '… 2' · '… own' (also the older '(hello password 1)'). */
export function pieceOf(path) {
  const n = readName(nameOf(path));
  if (!n) return null;
  if (n.part) return n.part === 'name sign' ? '' : n.part;
  return n.words[1] === 'password' ? `password gesture ${n.words[2]}` : '';
}

const takesIn = (paths, folder, base) => paths.filter((p) => p.startsWith(`${base}/${folder}/`) && visual(p)).sort((a, b) => timeOf(a).localeCompare(timeOf(b)) || a.localeCompare(b));
/** All takes of an account folder (name signs, password gestures), oldest first; base: within or quiet. */
export async function accountTakes(store, folder, base = 'within') { return takesIn(await under(store, base), folder, base); }

/**
 * The takes an account is known by, oldest first: all but those only an earlier try points to (22.12.: a hello set aside, then
 * said anew and welcomed – its takes came along, the ones to compare with are the ones that were answered). base: within or quiet.
 */
export async function knownTakes(store, folder, base = 'within') {
  const paths = await under(store, base), hellos = paths.filter((p) => p.startsWith(`${base}/${folder}/`) && isHelloChain(p)), tried = hellos.filter(isAside);
  const out = tried.length ? new Set(await takesOnlyOf(store, tried, hellos.filter((p) => !readName(nameOf(p)).part))) : null; // a take's own chain carries its part
  return takesIn(paths, folder, base).filter((p) => !out?.has(p));
}

/** The first of each piece in an account folder → Map(piece → path); base: within or quiet (22.12.: the quiet pile was looked for in within/ and never opened). */
export async function firstPieces(store, folder, base = 'within') {
  const out = new Map();
  for (const p of await knownTakes(store, folder, base)) { const k = pieceOf(p); if (k != null && !out.has(k)) out.set(k, p); }
  return out;
}

/**
 * A hello's takes for the moon's eye: name sign first, then its password gestures; if an account of that ID or name is
 * known, each one carries the original of the same piece (pair) → { takes: [{ path, pair }], folder, candidates }.
 */
export async function helloTakes(store, hello) {
  const id = await store.read(hello.helloPath).then((b) => readHello(dec.decode(b)).person.id).catch(() => null);
  const all = await candidates(store, hello.name, id), folder = all[0] ?? null; // the Doppel starts with the first; ← → the others
  const first = folder ? await firstPieces(store, folder) : new Map();
  const takes = (await withHello(store, hello.helloPath)).filter(visual).map((path) => ({ path, pair: first.get(pieceOf(path)) ?? null }));
  return { takes, folder, candidates: all };
}

/** At most this many hellos read per folder in one search (a hello ≈ 2 KB: 40 ≈ 80 KB, one request each). */
export const MOST_HELLOS = 40;
const isHelloChain = (p) => p.endsWith('.chain.sign') && /^\((hello|within|quiet) /.test(nameOf(p)); // a hello, also after it moved (its first word is its state)

/**
 * Where else the tide knows this person (18.12., user: „direkt aus spezifischen sharingpoints similar gesucht nach aussehen,
 * gerät … (Metadateneigenschaft)“): each folder searched by who – her ID n_, else her name – and by device – the q_ her
 * hello names, found again in a hello that lies there. look (the likeness of her face) waits for faces computed in the tide.
 * ask: { id, label, device } · folders: in the order searched (tide.js OTHERS) · skip: the hello she is now ·
 * onFolder(folder): each folder read → [{ base, folder, helloPath, label, by: ['who'|'name'|'device'], takes: [path], aside? }],
 * the strongest first – her ID, then her device, then her name –, within one strength in the order of the folders.
 * Limits: one listing of the tide · ≤ MOST_HELLOS hellos read per folder.
 */
export async function searchKnown(store, ask, folders, { skip = null, onFolder = null, most = MOST_HELLOS } = {}) {
  const paths = (await store.list().catch(() => [])).map((f) => f.path), out = [];
  const read = async (p) => { try { return readHello(dec.decode(await store.read(p))); } catch { return null; } };
  for (const base of folders) {
    if (base === 'within' || base === 'quiet') { // account folders: @(Name)!(n_…)
      for (const folder of [...new Set(paths.filter((p) => p.startsWith(`${base}/`) && p.split('/').length > 2).map((p) => p.split('/')[1]))]) {
        const inside = paths.filter((p) => p.startsWith(`${base}/${folder}/`)), by = [];
        if (ask.id && hasId(folder, ask.id)) by.push('who'); else if (ask.label && folder.startsWith(`@(${ask.label})!(`)) by.push('name');
        if (ask.device) for (const h of inside.filter(isHelloChain).slice(0, most)) if ((await read(h))?.device?.id === ask.device) { by.push('device'); break; }
        if (by.length) out.push({ base, folder, helloPath: null, label: /^@\(([^)]*)\)/.exec(folder)?.[1] ?? folder, by, takes: inside.filter(visual).sort((a, b) => timeOf(a).localeCompare(timeOf(b)) || a.localeCompare(b)) });
      }
    } else { // hello, join: hellos in hello/ – join = answered, hello = waiting
      const hellos = paths.filter((p) => p.startsWith('hello/') && p.indexOf('/', 6) < 0 && isHelloChain(p) && p !== skip && answered(paths, p) === (base === 'join'));
      for (const h of hellos.slice(0, most)) {
        const hello = await read(h), by = [];
        if (!hello) continue;
        if (ask.id && hello.person?.id === ask.id) by.push('who'); else if (ask.label && hello.person?.label === ask.label) by.push('name');
        if (ask.device && hello.device?.id === ask.device) by.push('device');
        if (by.length) out.push({ base, folder: null, helloPath: h, label: hello.person?.label ?? '?', by, takes: (await withHello(store, h).catch(() => [])).filter(visual), ...(isAside(h) ? { aside: true } : {}) });
      }
    }
    onFolder?.(base);
  }
  const strength = (c) => (c.by.includes('who') ? 4 : 0) + (c.by.includes('device') ? 2 : 0) + (c.by.includes('name') ? 1 : 0);
  return out.map((c, i) => [c, i]).sort(([a, i], [b, j]) => strength(b) - strength(a) || i - j).map(([c]) => c);
}
