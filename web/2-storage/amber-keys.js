// amber-keys.js — the view alls of an ambered sharing point, one after the other, kept in the sharing point itself
//            (26.11., mechanics; no group uses it yet) – and every way back to them (27.11.): for whom a key lies
//            there, whole or in parts.
//
// Purpose:   a view all reaches a holder as a key note: a small chain in amber/knot/, waveletmarked (y_) by a signer of the
//            sharing point, one line per holder that may open it:
//              :chain!(q_<signer device> n_ t_ u_ y_…)'t(<when the note was written>)
//              ((key <name>) (<holder>) (ambered <a> <b> <c>))'t(<since when this key writes>)
//              ((dolphin <name>) (<holder>) (ambered …))'t(…)                 the dolphin, whole
//              ((amber <name>) (<holder>) (ambered …))'t(…)                  a person's view (see below)
//              ((part <name> <x> <need> <of>) (<holder>) (ambered …))'t(…)  part x of the dolphin <name>: `need` of
//                                                                         `of` give it back (1-model/shares.js)
//            <name> = keyName (1-model/amber.js): the same 26 chars that start every run this key ambers.
//            A holder is one of five, and every line has the same form for each:
//              q_<device>      a device, ambered for its view knot (crypto.js amber) – one's own, a trusted person's,
//                              the moon's. The moon opens with the view knot of his device; the person's consent
//                              is this one line, written by her device – as a signer of her sharing point, or as a
//                              member who passes on a view all she holds (below).
//              paper           the paper password (1-model/amber.js; ≈ 0.2 s per line, on purpose)
//              passkey <26>    32 bytes a passkey gives; it comes along with her account to the next phone
//              thing <26>      the same from a card or stick                                  (9-ui/passkey.js)
//              dolphin <name>  the dolphin: one more key that ambers keys, never files. A view all ambered with it
//                              comes back with it, so a new view all needs neither paper nor passkey at hand.
//                              Only a dolphin lies in parts; a view all in parts = a view all under such a one.
//            A dolphin is a holder like a device too (11.12., user: „Dolphin ist eine Zusammenfassung von schlüsseln
//            für jeden der zu“ · „Dolphin signieren“; 1-model/dolphin.js): its 32 bytes give a view knot and a mark
//            knot, its id is q_ + 16 chars of its name. A line `(q_<its id>)` is ambered for that view knot by anyone
//            who knows its id and view knot – no holder of the dolphin needed – and opens for every holder of it. Outside one
//            line, inside one per holder: a new device of mine gets the dolphin (one line) and opens what was ever
//            ambered for it, in every sharing point (openKeys `dolphins`). A dolphin held by a dolphin = a group, a
//            person, her devices: as deep as it goes. Its mark knot waveletmarks notes and versions like a device's.
//            A part apart (11.12.): giveDolphin with a holder `apart: true` gives that part back as a line that
//            travels alone (as partLine does) – it lies at another sharing point, and the dolphin joins only where
//            both are reached.
//            2 of 3 (user 27.11.): the dolphin in parts with three holders. With no device left, two of them
//            give it to a new device, and with it every view all. Then new keys are made (renewKey, giveDolphin):
//            the lost device keeps what it could open and gets no line for anything new.
//            A view (user 27.11.: in a group each one says singly who else reads her wavelets; the moon is a
//            holder like anyone else): a key of her own under which her device names wavelets once more
//            (amber-store.js, `view`). Whoever holds the view reads exactly these. Its note is waveletmarked by her
//            device: a member (members: { q_: z_ }) may give view lines – and pass on a view all a signer gave
//            (01.12., user: the key for the moon is a key note like every other, no wavelet of its own): a key line of
//            hers counts only for a key whose name a signer's note already gives, and never says since when it
//            writes. So she never brings a view all the others would write under, never a dolphin.
//              passKey    a member gives a view all she holds to more holders (the moon's device, with her consent)
//              giveView   a view for holders (her devices, the moon, anyone) · views: who holds which view
//              giveKeys   the first key, or keys that exist for a holder who comes in (which ones = from when on
//                         she reads)
//              giveDolphin  a dolphin, whole for some holders and/or in parts for others
//              renewKey   someone leaves, a device is lost: a new key for every holder that stays; it writes from
//                         now on (AmberedStore takes the newest), the keys before keep opening what they ambered
//              renewAfterLoss  back in with no device left: the old keys for the new device, a new dolphin in
//                         new parts over old and new, a new view all – three notes
//              openKeys   a holder takes every key ambered for her by a signer she trusts → AmberedStore({ keys });
//                         what she opens may open more (dolphin), parts join as soon as enough are there
//              partLine   one part for another holder, as a line of its own: it travels in the hello back of the
//                         new device or lies at her tide; readPartLine takes it
//              deposits   where each view all can still be opened; dolphins: the same for each dolphin
//            Who is in = who holds the view all, not who has the link. With links that are alike for everyone
//            (Nextcloud, Sciebo) this is what lets one person go: what she copied before stays with her, what comes
//            after is closed to her. A key that no signer waveletmarked counts for nothing: nobody who may only add can
//            make the others write under a key of his, and nobody can add a holder.
// Depends:   1-model (ambered with the paper, shares, crypto, wavelet, ids, wavelet-name, time)
// Test:      tests/amber.test.mjs, tests/deposits.test.mjs
// Limits:    a dolphin's own id opens with a pair made from its bytes: ≈ 35 ms once per dolphin and openKeys (server
//            CPU; a phone 100–200 ms, estimate), only when a line for that id is there · nesting costs one line (324 B)
//            and one such opening per step ·
//            a line = 324 B for a device, ≈ 235 B for the others (measured); ambering one for a device ≈ 0.8 ms, with
//            a secret ≈ 0.25 ms (server CPU): a renewal for 1,000 devices = one note of ≈ 0.3 MB in ≈ 0.8 s, a phone
//            some seconds (estimate); a device finds its line there in ≈ 70 ms · a dolphin 2 of 3 = one note of
//            ≈ 1.3 KB, a part passed on ≈ 0.3 KB · every note read (29.11., no count; newest first by the storage's time,
//            else by name); a note without the waveletmark of a trusted signer counts for nothing · a key's time has whole
//            seconds: two renewals in one second are told apart by name, alike on every device · opening with the
//            paper ≈ 0.2 s per line (on purpose) · parts: need 2 … of ≤ 255, each needs its own holder; with parts of
//            several splits at hand at most 100 choices are tried per key · a part passed on is not signed: a wrong
//            one joins to nothing (the name is compared), it cannot open anything · who holds a key keeps what it
//            opened: taking a line back needs a new key · a key lost everywhere (no device, no other holder) = its
//            wavelets are unreadable for good: deposits() says before.
// EXTEND(W2, upkeep): weekly, open one random wavelet through the deposits only; one note for all (like compact()).
// EXTEND(time): a holder that opens from a date on by itself needs pairings (drand tlock) – not in Web Crypto.

import { newKey, keyText, keyBytes, keyName, amberViewAll, openViewAll, amberWithSecret, openWithSecret, amberForPaper, openWithPaper } from '../1-model/amber.js';
import { splitKey, joinParts } from '../1-model/shares.js';
import { dolphinKnots, dolphinId } from '../1-model/dolphin.js';
import { signed, checkWitness } from '../1-model/crypto.js';
import { readWavelet, headLine, waveletText } from '../1-model/wavelet.js';
import { newId, writeId, uOf } from '../1-model/ids.js';
import { timeLabel, buildName } from '../1-model/wavelet-name.js';
import { msOf } from '../1-model/time.js';

export const KEYS = 'amber/knot/';
const NAME = '[0-9A-Z]{26}', N = '[1-9]\\d{0,2}';
const HOLDER = `q_[0-9A-Z]+|paper|(?:passkey|thing|dolphin) ${NAME}`;
const LINE = new RegExp(`^\\(\\(((key|dolphin|amber) (${NAME})|part (${NAME}) (${N}) (${N}) (${N}))\\) \\((${HOLDER})\\) \\(ambered ([0-9A-Z]+ [0-9A-Z]+ [0-9A-Z]+)\\)\\)`);
const enc = new TextEncoder(), dec = new TextDecoder();
const seconds = (ms) => Math.floor(ms / 1000) * 1000; // 't( ) has whole seconds
const named = (path) => path.endsWith('.chain.sign') && path.slice(path.lastIndexOf('/') + 1).startsWith('(key)');
const raw = (k) => (typeof k === 'string' ? keyBytes(k) : k);

/** One line of a note or a part passed on → { kind, name, x, need, of, to, ambered, label } or null. */
function readLine(text) {
  const m = LINE.exec(text);
  if (!m) return null;
  if (m[2]) return { kind: m[2], name: m[3], to: m[8], ambered: m[9], label: m[1] };
  const [x, need, of] = [m[5], m[6], m[7]].map(Number);
  if (need < 2 || need > of || x > of || of > 255) return null;
  return { kind: 'part', name: m[4], x, need, of, to: m[8], ambered: m[9], label: m[1] };
}

/** How a holder is written in a line. holder: { id, viewKnot } | { paper } | { passkey | thing: <26>, secret } | { dolphin: key } */
async function toOf(h) {
  for (const kind of ['passkey', 'thing']) {
    if (!h?.[kind]) continue;
    if (!new RegExp(`^${NAME}$`).test(h[kind])) throw new Error(`a ${kind} is named by 26 chars`);
    return `${kind} ${h[kind]}`;
  }
  if (h?.paper) return 'paper';
  if (h?.dolphin) return `dolphin ${await keyName(raw(h.dolphin))}`;
  if (h?.id && h?.viewKnot) return h.id;
  throw new Error('a holder is a device, the paper, a passkey, a thing or the dolphin');
}
/** 32 bytes ambered for one holder → the three groups after `ambered`. label = the head of the line. */
function amberFor(h, bytes, label) {
  if (h.passkey || h.thing) return amberWithSecret(bytes, h.secret, label);
  if (h.paper) return amberForPaper(keyText(bytes), h.paper);
  if (h.dolphin) return amberWithSecret(bytes, raw(h.dolphin), label);
  return amberViewAll(h.viewKnot, bytes);
}
/** What these holders can open: Map(to → (ambered, label) → 32 bytes). */
async function openersOf({ device = null, viewKnotPrivate = null, paper = null, secrets = [] }) {
  const out = new Map();
  if (device && viewKnotPrivate) out.set(device, (ambered) => openViewAll(viewKnotPrivate, ambered));
  if (paper) out.set('paper', async (ambered) => keyBytes(await openWithPaper(ambered, paper)));
  for (const s of secrets) out.set(await toOf(s), (ambered, label) => openWithSecret(ambered, s.secret, label));
  return out;
}

/**
 * The lines that give one key (or dolphin) to these holders, whole and/or in parts. A part whose holder says
 * `apart: true` (11.12.) is no line of the note: it goes into `apart` as a line that travels alone (partLine's form),
 * for the caller to lay somewhere else – at another sharing point, on a stick, in a hello back. Each part still
 * needs its own holder, unless it lies apart: two parts for one device are two things only where they lie apart.
 */
async function linesFor(kind, name, key, since, whole, parts, apart = null) {
  const lines = [];
  for (const h of whole) {
    const head = `${kind} ${name}`;
    lines.push(`((${head}) (${await toOf(h)}) (ambered ${await amberFor(h, key, head)}))'t(${since})`);
  }
  if (parts?.holders?.length) {
    const to = await Promise.all(parts.holders.map(toOf)), together = to.filter((_, i) => !parts.holders[i].apart);
    if (new Set(together).size !== together.length) throw new Error('each part needs its own holder');
    const split = splitKey(key, { need: parts.need ?? 2, of: to.length });
    for (const [i, p] of split.entries()) {
      const head = `part ${name} ${p.x} ${p.need} ${p.of}`, line = `((${head}) (${to[i]}) (ambered ${await amberFor(parts.holders[i], p.part, head)}))`;
      if (parts.holders[i].apart && apart) apart.push({ to: to[i], x: p.x, line });
      else lines.push(`${line}'t(${since})`);
    }
  }
  return lines;
}
async function writeNote({ store, signer, lines, now }) {
  const id = newId({ q: signer.device, n: signer.person.id, now }), time = timeLabel(now);
  const text = await signed(signer.markKnot, waveletText(headLine('chain', { '!': writeId(id), "'t": time }), [], lines));
  const path = `${KEYS}${buildName({ words: ['key'], time, u: uOf(id), kind: 'chain', ext: 'sign' })}`; // no name, no word: the storage learns nothing from it
  await store.write(path, enc.encode(text));
  return path;
}

/**
 * Signer: view alls into the sharing point, each ambered for these holders.
 * signer: { person: { id }, device (q_), markKnot } · keys: [{ key, at (ms: since when it writes; none = now) }] ·
 * devices: [{ id (q_), viewKnot (ECDH public, Base32) }] · paper: the paper password or null · holders: more of any kind
 * (see toOf). → { path, keys: [{ name, key, at }] }
 */
export async function giveKeys({ store, signer, keys, devices = [], paper = null, holders = [], now = Date.now() }) {
  const whole = [...devices, ...(paper ? [{ paper }] : []), ...holders];
  if (!whole.length) throw new Error('a key note needs a holder: a device or the paper, a passkey, a thing or the dolphin');
  const out = [], lines = [];
  for (const k of keys) {
    const key = raw(k.key), name = await keyName(key), at = seconds(k.at ?? now);
    lines.push(...await linesFor('key', name, key, timeLabel(at), whole, null));
    out.push({ name, key, at });
  }
  return { path: await writeNote({ store, signer, lines, now }), keys: out };
}

/**
 * Signer: a dolphin – whole for `holders` (her own devices: they amber new view alls with it), in parts for
 * parts.holders (2 of 3: the paper, the moon, a trusted person, a passkey …). View alls come under it with
 * giveKeys / renewKey({ holders: [{ dolphin: key }] }), or are ambered for its view knot by anyone
 * (devices: [holderOf(knots)], 1-model/dolphin.js). A part holder with `apart: true`: its line is given back, not
 * written. at (ms): since when this dolphin swims – the time each of its lines carries, alike in every sharing point
 * and for every holder (as a key line carries since when its key writes); none = now, a dolphin made here.
 * → { path (null when every line lies apart), name, key, apart?: [{ to, x, line }] }
 */
export async function giveDolphin({ store, signer, dolphin = newKey(), holders = [], parts = null, at = null, now = Date.now() }) {
  if (!holders.length && !parts?.holders?.length) throw new Error('a dolphin needs a holder');
  const key = raw(dolphin), name = await keyName(key), apart = [];
  const lines = await linesFor('dolphin', name, key, timeLabel(seconds(at ?? now)), holders, parts, apart);
  const path = lines.length ? await writeNote({ store, signer, lines, now }) : null; // every part apart: no note here
  return apart.length ? { path, name, key, apart } : { path, name, key };
}

/**
 * A member or signer: a view for these holders – her own devices, the moon's device, anyone's, the dolphin.
 * signer: her device { person: { id }, device, markKnot }. What the view shows is named with a AmberedStore
 * ({ keys: [view], view: true }). → { path, name, key, at }
 */
export async function giveView({ store, signer, view = newKey(), holders = [], at = null, now = Date.now() }) {
  if (!holders.length) throw new Error('a view needs a holder');
  const key = raw(view), name = await keyName(key), since = seconds(at ?? now);
  const lines = await linesFor('amber', name, key, timeLabel(since), holders, null);
  return { path: await writeNote({ store, signer, lines, now }), name, key, at: since };
}

/**
 * Member: pass on view alls she holds (openKeys → keys) to more holders – the moon's device with her consent, a
 * device of hers that came later. signer: her device { person: { id }, device, markKnot } · keys: [{ key, at }] as
 * openKeys gave them · devices: [{ id, viewKnot }]. Taking it back: remove the note (path) – a key once opened stays
 * known, to end it the group gets a new key (renewKey). → { path, keys }
 */
export const passKey = ({ store, signer, keys, devices = [], holders = [], now = Date.now() }) => giveKeys({ store, signer, keys, devices, holders, now });

/**
 * Every key note of the sharing point that a trusted signer waveletmarked. signers: { q_…: z_ } (the description's signers,
 * or the chain from signers.js) · members: { q_…: z_ } whose notes count for view lines and for key lines that pass on a key a signer gave.
 * → [{ path, by, written (ms), lines: [{ kind, name, to, ambered, at, label, x?, need?, of? }] }]
 */
export async function keyNotes({ store, signers, members = null }) {
  const listed = (await store.list(KEYS).catch(() => [])).filter((f) => named(f.path));
  const newest = listed.sort((a, b) => (b.at ?? 0) - (a.at ?? 0) || (a.path < b.path ? 1 : -1)); // every note (29.11., no count): a holder finds its line however many there are
  const out = [];
  for (const f of newest) {
    try {
      const text = dec.decode(await store.read(f.path)), wavelet = readWavelet(text), q = wavelet.head.id?.q;
      const z = signers?.[q] ?? members?.[q];
      if (!z || !(await checkWitness(z, text))) continue; // anyone who may add could put a note here
      const all = wavelet.rows.map((r) => ({ l: readLine(r.text), at: msOf(r.time) })).filter((x) => x.l && x.at != null).map(({ l, at }) => ({ ...l, at, by: q, z, person: wavelet.head.id?.n ?? null }));
      const lines = signers?.[q] ? all : all.filter((l) => l.kind === 'amber' || l.kind === 'key').map((l) => (l.kind === 'key' ? { ...l, passed: true } : l));
      out.push({ path: f.path, by: wavelet.head.id.q, written: msOf(wavelet.head["'t"]) ?? 0, lines });
    } catch { /* not a key note */ }
  }
  // WHY: a member passes on (the moon's line), she never brings a key: a key line of hers counts only for a name a signer gave
  const given = new Set(out.flatMap((n) => n.lines.filter((l) => l.kind === 'key' && !l.passed).map((l) => l.name)));
  for (const n of out) n.lines = n.lines.filter((l) => !l.passed || given.has(l.name));
  return out;
}

/** Since when each view all writes: the earliest time a trusted note gives it (alike for every holder, whoever it was ambered for). */
function timesOf(notes) {
  const at = new Map();
  for (const n of notes) for (const l of n.lines) if (l.kind === 'key' && !l.passed) at.set(l.name, Math.min(at.get(l.name) ?? Infinity, l.at)); // the signers say since when
  return at;
}
/** The names that are dolphins: given as one, whole or in parts, or holding a line. */
function dolphinNames(notes) {
  const out = new Set();
  for (const n of notes) for (const l of n.lines) { if (l.kind === 'dolphin' || l.kind === 'part') out.add(l.name); if (l.to.startsWith('dolphin ')) out.add(l.to.slice('dolphin '.length)); } // 11.12.: the name after the word (it cut after 6 chars, the length of the earlier word)
  return out;
}

/** The key `name` from the parts at hand, or null. Parts of several splits may lie among them: each choice of `need` is tried. */
async function joined(name, parts) {
  const seen = new Set(), all = parts.filter((p) => { const id = `${p.x} ${p.need} ${keyText(p.part)}`; return seen.has(id) ? false : seen.add(id); });
  for (const need of new Set(all.map((p) => p.need))) {
    const pool = all.filter((p) => p.need === need);
    const pick = async (from, chosen) => {
      if (chosen.length === need) {
        const key = joinParts(chosen);
        return (await keyName(key)) === name ? key : null;
      }
      for (let i = from; i < pool.length; i++) { // every choice, one after another (29.11.: no count of tries)
        if (chosen.some((c) => c.x === pool[i].x)) continue;
        const key = await pick(i + 1, [...chosen, pool[i]]);
        if (key) return key;
      }
      return null;
    };
    const key = await pick(0, []);
    if (key) return key;
  }
  return null;
}

/**
 * A holder takes every key ambered for her: a device (device: its q_, viewKnotPrivate: its private view knot), the paper
 * password, secrets: [{ passkey | thing: <26>, secret }], and parts: [{ name, x, need, of, part }] others passed on.
 * What opens may open more: the dolphin opens the lines it holds, its parts join when `need` of one split are there.
 * A dolphin opens two kinds of lines (11.12.): `(dolphin <name>)` – keys its holders laid under it – and `(q_…)` with
 * its own id (dolphin.js dolphinId) – keys anyone ambered for its view knot, as for a device. So dolphins nest: a
 * dolphin given to another dolphin's id opens for every holder of that one, however deep (a group → a person → her
 * device). dolphins: [key] = dolphins this holder keeps already (her own, on each of her devices).
 * members: { q_: z_ } whose notes count for views and for keys they pass on (passKey). → { keys: [{ name, key, at }] oldest first (for AmberedStore),
 *     missing: [{ name, at }], dolphins: [{ name, key }], views: [{ name, key, at, by }] (never among keys: no group
 *     store writes under a view),
 *     parts: [{ name, x, need, of, part }] (what these holders opened; alone they are no key),
 *     gave: [{ name, key, by (q_), z (the writer's mark knot, the one its waveletmark was checked with), to (the
 *       holder of the line that opened it: this device's q_, 'paper', …), person (n_, as the writer says – never
 *       proof), at (since when it swims, as its line says) }] the dolphins that came whole by a line – never the
 *       ones the holder kept already (`dolphins: kept`) }
 * missing = view alls the signers gave that this holder cannot open: newer than her newest = she is out, or her
 * line has not come yet (hello again); older = she came in later and reads from then on.
 */
export async function openKeys({ store, signers, members = null, device = null, viewKnotPrivate = null, paper = null, secrets = [], parts = [], dolphins: kept = [] }) {
  const notes = await keyNotes({ store, signers, members }), at = timesOf(notes);
  const openers = await openersOf({ device, viewKnotPrivate, paper, secrets });
  const lines = notes.flatMap((n) => n.lines), tried = new Set();
  const keys = new Map(), dolphins = new Map(), views = new Map(), opened = [], atHand = new Map(), joinedAt = new Map(), gave = [];
  const hold = (p) => atHand.set(p.name, [...(atHand.get(p.name) ?? []), p]);
  parts.forEach(hold);
  const take = async (l, key) => { // opened or joined: only what carries the name it claims counts
    if ((await keyName(key)) !== l.name) return false;
    if (l.kind === 'key') { keys.set(l.name, { name: l.name, key, at: at.get(l.name) }); return true; }
    if (l.kind === 'amber') { views.set(l.name, { name: l.name, key, at: l.at, by: l.by }); return true; }
    if (dolphins.has(l.name)) return false;
    dolphins.set(l.name, { name: l.name, key });
    if (l.by) gave.push({ name: l.name, key, by: l.by, z: l.z ?? null, to: l.to, person: l.person ?? null, at: l.at }); // came whole by a line: whose device wrote it (its mark knot z_, checked), and for which holder – the caller decides what that is worth
    openers.set(`dolphin ${l.name}`, (ambered, label) => openWithSecret(ambered, key, label)); // keys laid under it (its amber knot)
    let knots = null; // keys ambered for it (its view knot, 11.12.): made at the first line for its id, ≈ 35 ms, a phone 100–200 ms
    openers.set(dolphinId(l.name), async (ambered) => openViewAll((knots ??= await dolphinKnots(key)).viewKnot.privateKey, ambered));
    return true;
  };
  for (const k of kept) { const key = raw(k); await take({ kind: 'dolphin', name: await keyName(key) }, key); } // dolphins this holder keeps: their lines open here, with no line of the dolphin itself in this sharing point
  for (let more = true; more;) {
    more = false;
    for (const l of lines) {
      const open = openers.get(l.to);
      if (!open || tried.has(l) || keys.has(l.name) || dolphins.has(l.name) || views.has(l.name)) continue;
      tried.add(l);
      try {
        const bytes = await open(l.ambered, l.label);
        if (l.kind === 'part') { const p = { name: l.name, x: l.x, need: l.need, of: l.of, part: bytes }; opened.push(p); hold(p); more = true; }
        else if (await take(l, bytes)) more = true;
      } catch { /* not ambered for this holder, or changed on the way */ }
    }
    for (const [name, list] of atHand) {
      if (dolphins.has(name) || joinedAt.get(name) === list.length) continue; // nothing new at hand since the last try
      joinedAt.set(name, list.length);
      const key = await joined(name, list);
      if (key && await take({ kind: 'dolphin', name }, key)) more = true;
    }
  }
  const byTime = (a, b) => a.at - b.at || (a.name < b.name ? -1 : 1);
  return {
    keys: [...keys.values()].sort(byTime),
    missing: [...at.entries()].filter(([name]) => !keys.has(name)).map(([name, t]) => ({ name, at: t })).sort(byTime),
    dolphins: [...dolphins.values()].sort((a, b) => (a.name < b.name ? -1 : 1)),
    views: [...views.values()].sort(byTime),
    parts: opened,
    gave,
  };
}

/** One part for another holder, as a line that travels alone (the hello back of a new device, her tide). */
export async function partLine(p, holder) {
  const head = `part ${p.name} ${p.x} ${p.need} ${p.of}`;
  return `((${head}) (${await toOf(holder)}) (ambered ${await amberFor(holder, p.part, head)}))`;
}
/** The holder it was ambered for takes it. → { name, x, need, of, part }; throws if it is not hers. */
export async function readPartLine(text, how = {}) {
  const l = readLine(String(text).trim());
  if (l?.kind !== 'part') throw new Error('not a part');
  const open = (await openersOf(how)).get(l.to);
  if (!open) throw new Error('this part is ambered for another holder');
  return { name: l.name, x: l.x, need: l.need, of: l.of, part: await open(l.ambered, l.label) };
}

/**
 * Signer: a new view all that writes from now on, for every holder that stays. Whoever is not among them keeps the
 * keys she has and gets no line for this one. → { path, name, key, at }
 */
export async function renewKey({ store, signer, signers, devices = [], paper = null, holders = [], now = Date.now() }) {
  const latest = Math.max(0, ...timesOf(await keyNotes({ store, signers })).values());
  const at = Math.max(seconds(now), latest + 1000); // after every key there is, also when this device's clock is behind
  const key = newKey();
  const { path, keys } = await giveKeys({ store, signer, keys: [{ key, at }], devices, paper, holders, now });
  return { path, ...keys[0] };
}

/**
 * Signer on a new device, back in after every device was lost (user 27.11.: "that means new keys are made"):
 * device: { id, viewKnot } the new one · keys: the old view alls it opened (openKeys with 2 of 3) · devices: every
 * device that stays in (her own sharing point: only the new one) · parts: { need, holders } for the new dolphin ·
 * holders: more holders of the new view all. The old keys stay readable to the new device and come under the new
 * dolphin too; whatever is written from now on lies under a key no lost device has a line for.
 * → { key: { name, key, at }, dolphin: { name, key }, paths }
 */
export async function renewAfterLoss({ store, signer, signers, device, keys = [], devices = [device], parts = null, holders = [], now = Date.now() }) {
  const dolphin = await giveDolphin({ store, signer, holders: [device], parts, now });
  const under = { dolphin: dolphin.key }, paths = [dolphin.path];
  if (keys.length) paths.push((await giveKeys({ store, signer, keys, devices: [device], holders: [under], now })).path);
  const next = await renewKey({ store, signer, signers, devices, holders: [under, ...holders], now });
  return { key: { name: next.name, key: next.key, at: next.at }, dolphin: { name: dolphin.name, key: dolphin.key }, paths: [...paths, next.path] };
}

/** Where every key and dolphin lies → Map(name → { name, at, devices, paper, passkeys, things, dolphins, parts }). */
function held(notes, signers) {
  const out = new Map(), ordered = [...notes].sort((a, b) => a.written - b.written || (a.path < b.path ? -1 : 1));
  const byId = new Map([...dolphinNames(notes)].map((name) => [dolphinId(name), name])); // 11.12.: a line for a dolphin's id is held by that dolphin
  for (const n of ordered) {
    const splits = new Map();
    for (const l of n.lines) {
      const d = out.get(l.name) ?? { name: l.name, kind: l.kind === 'part' ? 'dolphin' : l.kind, at: l.at, by: new Set(), devices: new Set(), paper: false, passkeys: new Set(), things: new Set(), dolphins: new Set(), parts: [] };
      d.by.add(n.by);
      d.at = Math.min(d.at, l.at);
      out.set(l.name, d);
      if (l.kind === 'part') {
        const id = `${l.name} ${l.need} ${l.of}`;
        if (!splits.has(id)) { splits.set(id, { need: l.need, of: l.of, held: [] }); d.parts.push(splits.get(id)); }
        splits.get(id).held[l.x - 1] = l.to;
      } else if (l.to === 'paper') d.paper = true;
      else if (l.to.startsWith('q_') && byId.has(l.to) && byId.get(l.to) !== l.name) d.dolphins.add(byId.get(l.to));
      else if (l.to.startsWith('q_')) d.devices.add(l.to);
      else d[`${l.to.slice(0, l.to.indexOf(' '))}s`].add(l.to.slice(l.to.indexOf(' ') + 1));
    }
  }
  for (const d of out.values()) {
    for (const s of d.parts) s.held = s.held.filter(Boolean);
    Object.assign(d, { by: [...d.by], devices: [...d.devices], passkeys: [...d.passkeys], things: [...d.things], dolphins: [...d.dolphins] });
    d.signers = d.devices.filter((q) => signers?.[q]).length;
  }
  return out;
}
const sorted = (list) => list.sort((a, b) => a.at - b.at || (a.name < b.name ? -1 : 1));
const where = (d) => ({ name: d.name, at: d.at, devices: d.devices, signers: d.signers, paper: d.paper, passkeys: d.passkeys, things: d.things });
/** Does it come back with no device of hers at all? The paper, a passkey, a thing, or enough parts of one split. */
const away = (d) => d.paper || d.passkeys.length > 0 || d.things.length > 0 || d.parts.some((s) => s.held.length >= s.need);

/**
 * Where each view all can still be opened → [{ name, at, devices: [q_…], signers: n, paper, passkeys: [<26>],
 * things: [<26>], dolphins: [name], safe }], oldest first.
 * safe = a signer's device holds it – itself or through a dolphin it holds – and it comes back without any device:
 * by the paper, a passkey, a thing, or a dolphin that itself comes back so (dolphins()). A key that is not safe is
 * one lost phone away from wavelets nobody opens again. dolphins: by name, whether the line was laid under the
 * dolphin or ambered for its id.
 */
export async function deposits({ store, signers }) {
  const notes = await keyNotes({ store, signers }), all = held(notes, signers), keys = timesOf(notes);
  const under = (d, is) => d.dolphins.some((s) => all.has(s) && is(all.get(s)));
  return sorted([...all.values()].filter((d) => keys.has(d.name)).map((d) => ({ ...d, at: keys.get(d.name) }))).map((d) =>
    ({ ...where(d), dolphins: d.dolphins, safe: (d.signers > 0 || under(d, (x) => x.signers > 0)) && (away(d) || under(d, away)) })); // 11.12.: held by a signer's device through a dolphin counts too
}

/**
 * Where each dolphin lies → [{ name, at, devices, signers, paper, passkeys, things, parts: [{ need, of, held:
 * [holder …] }] (one entry per split), safe }]. safe = it comes back without any device of hers: the paper, a
 * passkey, a thing, or enough parts of one split. Only then does a view all under it count as safe.
 */
export async function dolphins({ store, signers }) {
  const notes = await keyNotes({ store, signers }), all = held(notes, signers), names = dolphinNames(notes), keys = timesOf(notes);
  return sorted([...all.values()].filter((d) => names.has(d.name) && !keys.has(d.name))).map((d) => ({ ...where(d), parts: d.parts, safe: away(d) }));
}

/**
 * Who holds which view → [{ name, at, by: [q_ of the devices that gave it], devices, signers, paper, passkeys,
 * things, dolphins }], oldest first. Every member reads this: who gave a view to whom is open to the group, what the
 * view shows is not.
 */
export async function views({ store, signers, members = null }) {
  const notes = await keyNotes({ store, signers, members }), all = held(notes, { ...members, ...signers });
  return sorted([...all.values()].filter((d) => d.kind === 'amber')).map((d) => ({ ...where(d), by: d.by, dolphins: d.dolphins }));
}
