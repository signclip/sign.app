// known.js — what the tide already knows of a person (15.11.): her account folder in within/, and there her first
//            name sign and password gestures, so the moon sees a new device's takes beside the originals (Doppel).
//
//            A recording handed on (22.12.): every moon of mine holds the same recordings (flow.js HELLO_TAKES), so one of
//            them that comes back as it is under a stranger's device is known by it (handedOn). It is a hint for the moon's
//            eye: a copy changed by one byte passes. What lets a device into an account that exists is the takes the moon
//            asked for (25.12., tide.js answersAgain).
//
//            What the eye decides on is what was named (25.12.): a hello names its takes by their bytes (join.js brought),
//            and whoever knows the names of her takes can lay a wavelet of such a name into hello/. So where ↑ is decided –
//            the single view, the welcome – a picture shown under one of its u_ that is not the bytes named, or a take
//            that is missing, says so ('beside'), and the account above plays the takes its own hellos name (checked).
//
// Depends:   1-model (wavelet-name, wavelet, media-head, hash), 2-storage/once, join.js, state.js
// Test:      tests/join.test.mjs, tests/aside.test.mjs, tests/flow.test.mjs, tests/again.test.mjs, tests/drop-link.test.mjs
// Limits:    an ID matches only by the ID; the name only offers candidates for the Doppel (16.11.: the moon decides by
//            eye: ↑ = same person as the one above, Doppel squeezed away + ↑ = a new account); one list of within/ per look.

import { readName, ownName } from '../1-model/wavelet-name.js';
import { readWavelet } from '../1-model/wavelet.js';
import { recorded } from '../1-model/media-head.js';
import { hashBytes } from '../1-model/hash.js';
import { once } from '../2-storage/once.js';
import { withHello, brought, whole, readHello, answered, takesOnlyOf } from './join.js';
import { isAside } from './state.js';

const dec = new TextDecoder();

const nameOf = (p) => p.slice(p.lastIndexOf('/') + 1);
const visual = (p) => /\.(mp4|png)$/.test(p) && Boolean(readName(nameOf(p))); // a copy a Nextcloud's drop made ("… (2).mp4", wavelet-name.js ownName) shows nothing new
const own = (p) => ownName(nameOf(p)).name; // its name without what a drop put behind it
const picture = (p) => /\.v\.(mp4|png)$/.test(own(p)); // a picture by its own name: a take named by its bytes may be the copy
const timeOf = (p) => readName(own(p))?.time ?? '';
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

/**
 * Her account wherever the tide keeps it, by her ID alone (25.12.): in within/, else in quiet/ – an account at rest, or one whose
 * devices all went quiet. A hello under her n_ stands beside it there too (tide.js wayIn): before, a device set quiet said hello
 * again, no account showed beside it, and ↑ handed it her account back. → '@(Lena)!(n_…)' | null
 */
export async function accountOf(store, id) {
  if (!id) return null;
  for (const base of ['within', 'quiet']) {
    const found = [...new Set((await under(store, base)).map((x) => x.split('/')[1]).filter(Boolean))].find((f) => hasId(f, id));
    if (found) return found;
  }
  return null;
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
  const n = readName(own(path));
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
 * checked (25.12.): where ↑ is decided – the pictures that a note of this account names by their bytes (join.js brought): its
 * hellos that are no earlier try, a rename. A wavelet that only lies in her folder under such a name is none of them. Each
 * take of the account is read whole once while the page lives; for the cards of a pile the listing alone is enough.
 */
export async function knownTakes(store, folder, base = 'within', { checked = false } = {}) {
  const paths = await under(store, base), hellos = paths.filter((p) => p.startsWith(`${base}/${folder}/`) && isHelloChain(p)), tried = hellos.filter(isAside);
  if (checked) {
    const named = new Set(), notes = paths.filter((p) => p.startsWith(`${base}/${folder}/`) && p.endsWith('.chain.sign') && !isAside(p) && !readName(nameOf(p))?.part); // a take's own chain carries its part
    for (const note of notes) for (const p of (await brought(store, note, { bytesOf: (f) => seenOf(store, f).then((x) => x.bytes) })).takes) if (picture(p)) named.add(p);
    return [...named].sort((a, b) => timeOf(a).localeCompare(timeOf(b)) || a.localeCompare(b));
  }
  const out = tried.length ? new Set(await takesOnlyOf(store, tried, hellos.filter((p) => !readName(nameOf(p)).part))) : null; // a take's own chain carries its part
  return takesIn(paths, folder, base).filter((p) => !out?.has(p));
}

/** The first of each piece in an account folder → Map(piece → path); base: within or quiet (22.12.: the quiet pile was looked for in within/ and never opened); how: knownTakes. */
export async function firstPieces(store, folder, base = 'within', how = {}) {
  const out = new Map();
  for (const p of await knownTakes(store, folder, base, how)) { const k = pieceOf(p); if (k != null && !out.has(k)) out.set(k, p); }
  return out;
}

/**
 * A hello's takes for the moon's eye: name sign first, then its password gestures; if an account of that ID or name is
 * known, each one carries the original of the same piece (pair) → { takes: [{ path, pair }], folder, candidates, viewKnot }.
 */
export async function helloTakes(store, hello) {
  const ask = await store.read(hello.helloPath).then((b) => readHello(dec.decode(b))).catch(() => null);
  const all = await candidates(store, hello.name, ask?.person.id ?? null), folder = all[0] ?? null; // the Doppel starts with the first; ← → the others
  const first = folder ? await firstPieces(store, folder) : new Map();
  const takes = (await withHello(store, hello.helloPath)).filter(visual).map((path) => ({ path, pair: first.get(pieceOf(path)) ?? null }));
  return { takes, folder, candidates: all, viewKnot: ask?.viewKnot ?? null };
}

/**
 * A wavelet looked at once while the page lives (once.js), one read for both: bytes = the wavelet as it lies there · recorded =
 * a take's picture data alone, the same for one recording in any head or wrapping – 52 characters each.
 */
const seenOf = (store, f) => once(store, { path: `${f.path}#seen`, size: f.size }, async () => {
  const bytes = await store.read(f.path);
  return { bytes: await hashBytes(bytes), recorded: await hashBytes(recorded(readName(own(f.path))?.ext ?? '', bytes)) };
});
const pictureOf = (store, f) => seenOf(store, f).then((x) => x.recorded);
/**
 * Is what the moon is shown of this hello what it names? (25.12.) Every picture under a u_ it names is the bytes named, and
 * each take's chain and picture is here → null · else 'beside': a wavelet lies there under such a name with other bytes, or a
 * take is missing. Read errors throw. Limits: every wavelet of its takes read whole once while the page lives.
 */
export async function besideOf(store, helloPath) {
  const b = await brought(store, helloPath, { bytesOf: (f) => seenOf(store, f).then((x) => x.bytes) });
  return !whole(b) || (await withHello(store, helloPath)).filter(visual).some((p) => !b.takes.includes(p)) ? 'beside' : null;
}
/**
 * Were the takes of this hello handed on? (22.12.) Every moon of a person holds the same four recordings, so one of them that
 * comes back under another device gives itself away; a new device of hers brings takes of its own – alike, never the same.
 *   'beside'  what is shown of it is not what it names by its bytes, or a take of it is missing (25.12., besideOf)
 *   'device'  a take's chain names another device than the one that says hello, or names none: it was recorded elsewhere
 *   'there'   the recording itself lies in her account already (folder: '@(Lena)!(n_…)', in within/ or quiet/), in any head,
 *             any wrapping, however large (25.12.: a wrapping 32 KiB larger went by unread)
 * null = recorded on the device that says hello, as far as can be told; also for a device whose answered hello lies in her
 * account and that says it once more – an earlier try of it (aside) says nothing, anyone may have left one (25.12.).
 * A wavelet that cannot be read throws: whoever asks keeps the account shut then (share-group.js welcome).
 * Limits: her takes' chains ≈ 1.5 KB each · with a folder one listing of within/, quiet/ and hello/, her hellos ≈ 2 KB each ·
 * every take of the hello and of her account read whole once while the page lives (4 per device of hers and per earlier
 * try, ≈ 1–3 MB each), one after the other · a recording changed on the way – one byte is enough – is another one: there the
 * eye decides, both play one below the other, and the words the moon asked for carry the proof (tide.js answersAgain).
 */
export async function handedOn(store, helloPath, folder = null) {
  const { device } = readHello(dec.decode(await store.read(helloPath))), came = await withHello(store, helloPath);
  if (await besideOf(store, helloPath)) return 'beside';
  const hers = !folder ? [] : (await Promise.all(['within', 'quiet'].map((b) => store.list(`${b}/`).catch(() => [])))).flat().filter((f) => f.path.split('/')[1] === folder);
  for (const f of hers.filter((x) => isHelloChain(x.path) && !isAside(x.path))) {
    try { const d = readHello(dec.decode(await store.read(f.path))).device; if (d.id === device.id && d.key === device.key) return null; } catch { /* a take's chain: no hello */ }
  }
  for (const p of came.filter((x) => x.endsWith('.chain.sign'))) {
    const text = dec.decode(await store.read(p));
    let q = null;
    try { q = readWavelet(text).head.id?.q ?? null; } catch { /* named like a chain and no chain: it names no device */ }
    if (q !== device.id) return 'device';
  }
  const there = hers.filter((f) => visual(f.path));
  if (!there.length) return null;
  const size = new Map((await store.list(helloPath.slice(0, helloPath.lastIndexOf('/') + 1))).map((f) => [f.path, f.size])), mine = new Set();
  for (const p of came.filter(visual)) mine.add(await pictureOf(store, { path: p, size: size.get(p) }));
  for (const f of mine.size ? there : []) if (mine.has(await pictureOf(store, f))) return 'there';
  return null;
}

/** What the check of a hello found (handedOn, besideOf; 'unread' = a wavelet could not be fetched), as the line the moon reads: its key in 0-i18n. */
export const handedKey = (why) => (why === 'unread' ? 'hello.unread' : why === 'beside' ? 'hello.beside' : 'hello.handed');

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
