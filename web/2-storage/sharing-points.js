// sharing-points.js — makes the list work: open every sharing point, and do what its rules say.
//
// Purpose:   the list says what goes where (list.js rulesOf); this wavelet does it:
//              (always) no from    after a take: write the new wavelets there        afterTake
//              (ask)               offered as a card, sent only on a tap            offers
//              (show) [(write)]    brought into Similar, read only [writing too]    sources
//                                  (a public link writes only when it allows editing)
//              (always) [from →] to  what is NEW since the rule's time, again and again (catches up
//                                  what a take could not write, e.g. disk unplugged); a copy took the rest
//                                  once when it was made (share-mount)              runRules
//              (backup) from → to  everything, every 7 days, onto an ambered target (01.12.: a copy like any other,
//                                  routes.js; the target is waveletmarked by its card, share-amber.js)  runRules
//              (show) from → to    give: a share of the folder, no copy (routes.give, Nextcloud) runRules
//              (consent)           nothing to do here: atlas reads it
//            Where a sharing point lies is its =(full path); the kind follows from it (spec.js).
//            Passwords live in the keychain by q_ (keychain.js), never in the list.
// Depends:   connect.js, spec.js, list.js, routes.js, amber-store.js, sharing-point.js, layout.js, memory.js
// Test:      tests/list.test.mjs
//            A picked folder or disk that is not there = waiting; there again → reconnect, runRules.
// Limits:    opening = one read of sharing-point.sign per sharing point (~0.2 s each over WebDAV), all at once
//            (26.11.: before, one after another – five sharing points and one that does not answer held all the
//            others and the start of the app), each at most OPEN_MS = 15 s: then it counts as not reached and is
//            tried again like any that failed (upkeep.js reopen, every 30 s while online); the app waits `patience`
//            for all of them, then goes on with those that answered (22.12.);
//            a run lists source and target once; a failed sharing point is reported, the rest go on.

import { keyId, AmberedStore } from './amber-store.js';
import { AmberedBeside, keysOfText, isView, shutHere } from './amber-beside.js';
import { connect, ReadOnlyStore } from './connect.js';
import { wants } from './list.js';
import { copyRoute } from './routes.js';
import { readDescription, describe, trusted, signerKeys } from './sharing-point.js';
import { signed } from '../1-model/crypto.js';
import { specOf, gatewayParts } from './spec.js';
import { tieredStore, wakeFor, under, LOCAL } from './tiered.js';
import { SELF } from './layout.js';
import { ExistsError } from './memory.js';
import { KINDS, withFollowers } from '../1-model/symbols.js';

const ALL = Object.keys(KINDS).filter((k) => k !== 'sharing-point' && k !== 'chain');
const dec = new TextDecoder();

export const OPEN_MS = 15_000;
/** work, or an error once ms have passed (the work itself is not stopped: its answer just no longer counts). */
export const within = (ms, work) => new Promise((done, fail) => {
  const timer = setTimeout(() => fail(new Error(`not reached in ${Math.round(ms / 1000)} s`)), ms);
  work.then((v) => { clearTimeout(timer); done(v); }, (err) => { clearTimeout(timer); fail(err); });
});

/**
 * The fast store of a sharing point's wakes, at = LocalStorage or its where (project.json "wake"). Behind a gateway it is the same
 * folder as the slow one's, opened with the same grant – both gateways name the same signer (22.12.: a gateway as the fast store threw,
 * and the sharing point stayed shut). → a store, or null (none named, or nothing here opens it)
 */
function fastStore(entry, at, { secret, own, fetch, lineKnot }) {
  if (!at) return null;
  if (at === LOCAL) return own ? under(own, `wake/${entry.id ?? entry.label}/`) : null;
  const to = specOf({ path: at });
  if (to?.kind !== 'gateway') return to ? connect(to, { fetch, local: own }).store : null;
  const there = gatewayParts(entry.path);
  return there ? connect({ ...to, path: `${gatewayParts(at).base}/s3/${there.prefix}` }, { secret, fetch, lineKnot }).store : null;
}

/**
 * A store that answered, as this device knows it: with its description, and ambered where this device holds its view alls. A folder
 * or a stick like any other (22.12.: they were opened without both – after a new start a backup onto a stick found no ambered
 * sharing point there and never ran). → { entry, spec, store, description }
 */
async function asKnown({ entry, spec, store }, keychain) {
  // end to end (27.11.): view alls in the keychain = this sharing point is ambered. Its description stays in the open
  // (28.11.): a device needs the signers before it holds any key; the join's folders too (amber-beside.js).
  let description = null, refused = false, gone = false;
  try {
    const text = dec.decode(await store.read(SELF));
    description = readDescription(text);
    // verified = waveletmarked (y_) by one of its signers; null = no signer named (a plain folder someone described)
    description.trusted = description.signers.length ? await trusted(text, signerKeys(description)) : null;
  } catch (err) { refused = isRefused(err) && await store.list('').then(() => false, isRefused); gone = refused && /: 410$/.test(String(err?.message)); } // not described yet – or it lets me in no more
  const kept = await Promise.resolve(keychain?.get?.(keyId(entry.id))).catch(() => null) ?? null, keys = keysOfText(kept); // anything else under that id is no key
  const known = keys ? await new AmberedBeside({ store, keys, name: store.name, view: isView(kept) }).load() : store; // view: what its owner shows this device (28.11.)
  const shut = !keys && await shutHere(store, kept); // 28.12.: ambered, and this app came without amber: read as far as it lies readable, written never – takes wait on this device
  return { entry, spec, store: shut ? new ReadOnlyStore(store) : known, description, ...(refused ? { refused } : {}), ...(gone ? { gone } : {}), ...(shut ? { shut } : {}) };
}
/**
 * Is this the sharing point's no to me – my account rests (quiet), my password or grant was taken back –, and not a wavelet it will not
 * take or a line that is down? (22.12.: with several sharing points I see at the card which one it is; before, it said ok and every
 * take went nowhere.) What refuses is asked again like what does not answer (upkeep.js reopen); how often a question leaves this device
 * is refused.js's to say (01.01.). 410 = a link that is gone · 429 = the server turns my address away for now.
 */
export const isRefused = (err) => /gateway: not allowed|: (40[13]|410|429)$/.test(String(err?.message ?? err));

/** Open one sharing point of the list. → { entry, spec, store, description } · { entry, spec, waiting } · throws */
async function openOne(entry, spec, { keychain, own, folders, fetch, lineKnot, wake }) {
  if (spec.kind === 'folder') {
    const store = await folders?.open(entry.id);
    return store ? asKnown({ entry, spec, store }, keychain) : { entry, spec, waiting: true }; // not plugged in = waiting
  }
  const secret = spec.kind === 'local' ? null : spec.kind === 'gateway' ? await Promise.resolve(keychain?.get?.(entry.id)).catch(() => null) ?? null // the signer's grant (no secret; the line knot signs)
    : await keychain.get(entry.id);
  let { store } = connect(spec, { secret, local: own, fetch, lineKnot });
  if (spec.kind === 'link') { // a public link: read only, read and write, or drop only ("Wavelet drop")
    const { read, write } = await store.inner.rights().catch(() => ({ read: true, write: false }));
    if (write) ({ store } = connect({ ...spec, write: true, drop: !read }, { secret, fetch }));
  }
  // two stores (29.11., project.json "wake"): the wake of every take (its first picture, the first seconds of each wavelet, its context) also on a fast store – LocalStorage, an SSD
  // bucket, a server beside a NAS (tiered.js); outside the amber, so the fast store holds ambered bytes only
  const fast = fastStore(entry, wakeFor(entry, wake), { secret, own, fetch, lineKnot });
  if (fast) store = tieredStore({ slow: store, fast });
  return asKnown({ entry, spec, store }, keychain);
}

/** How long a sharing point opened once stays as it is before it is opened anew (its description, a link's rights): 5 min. */
export const KEEP_MS = 5 * 60_000;
const openedAs = new WeakMap(); // opened → what it was opened with: { secret, keys, fast, at }
const kept = (keychain, id) => Promise.resolve(id ? keychain?.get?.(id) : null).catch(() => null).then((v) => v ?? null);
const waysIn = async (entry, { keychain, wake }) => { const [secret, keys] = await Promise.all([kept(keychain, entry.id), kept(keychain, keyId(entry.id))]); return { secret, keys, fast: wakeFor(entry, wake) }; };
/** This entry as it is open already: the same path, the same keys. → { sp, old } or null */
async function openAlready(had, entry, opts) {
  const sp = [...(had?.values() ?? [])].find((x) => x.store && !x.refused && !['folder', 'local'].includes(x.spec?.kind) && x.entry?.id === entry.id && x.entry?.path === entry.path), was = sp ? openedAs.get(sp) : null;
  if (!was) return null;
  const now = await waysIn(entry, opts);
  return now.secret === was.secret && now.keys === was.keys && now.fast === was.fast ? { sp, old: Date.now() - was.at > KEEP_MS } : null;
}

/**
 * Open every sharing point of the list, all at once, each within limitMs. → Map(n → { entry, spec, store,
 * description }) or { entry, error } · own: store of this device · keychain: { get(q_) } · devices are skipped.
 * The numbers n and their order are those of the list, whichever answered first.
 * had (22.12.): what was open before – the same entry with the same keys stays open, so a change of the list asks nobody
 * anew · patience: after so many ms the map is given as it is; whoever has not answered stands there as
 * { entry, spec, opening: true, ready } (or as it was open before) and comes in by onLate(n, opened) – one silent sharing point holds
 * nobody. onStart(open): the map as it begins, everyone opening – what of them is on this device already can be shown.
 */
export async function openAll(entries, { keychain, own, folders = null, fetch = globalThis.fetch, lineKnot = null, wake = [], limitMs = OPEN_MS, had = null, patience = null, onLate = () => {}, onStart = null }) {
  const open = new Map();
  let given = false;
  const coming = entries.map((entry, i) => {
    const spec = specOf(entry), n = i + 1;
    if (!spec || spec.kind === 'cloud') return null; // devices and expected accounts have no store here
    let there = () => {};
    open.set(n, { entry, spec, opening: true, ready: new Promise((ok) => { there = ok; }) });
    return (async () => {
      const before = await openAlready(had, entry, { keychain, wake });
      if (before) { before.sp.entry = entry; open.set(n, before.sp); there(before.sp); if (!before.old) return; }
      const as = await waysIn(entry, { keychain, wake });
      const sp = await within(limitMs, openOne(entry, spec, { keychain, own, folders, fetch, lineKnot, wake })).catch((err) => ({ entry, error: String(err.message ?? err) }));
      if (sp.store) openedAs.set(sp, { ...as, at: Date.now() });
      if (before && sp.error) return; // it does not answer now: open as it was
      open.set(n, sp); there(sp);
      if (given) onLate(n, sp);
    })();
  });
  onStart?.(open);
  const all = Promise.all(coming);
  await (patience == null ? all : Promise.race([all, new Promise((go) => setTimeout(go, patience))]));
  given = true;
  return open;
}

/**
 * Make a sharing point of a folder that is not one yet: write its sharing-point.sign, this device as its signer,
 * waveletmarked (y_). Never overwrites: a described folder stays as it is. signer: { device (q_), label, markKnot }.
 * → the description, or null when it was described already or cannot be written.
 */
export async function describeNew(store, { id, label, path = null, signer, time, kinds = ALL }) {
  if (store.readOnly || store.dropOnly) return null;
  const text = await signed(signer.markKnot, describe({ id, by: signer.label, time, label, path, kinds,
    signers: [{ label: signer.label, id: signer.device, key: signer.markKnot.public }] }));
  try { await store.write(SELF, new TextEncoder().encode(text)); } catch (err) { if (err instanceof ExistsError) return null; throw err; }
  const description = readDescription(text);
  description.trusted = true;
  return description;
}

/** Kinds a rule may move to a sharing point: the rule's, inside what its sharing-point.sign allows. */
const kindsFor = (rule, target) => {
  const want = rule.kinds?.length ? rule.kinds : ALL;
  return target?.description ? want.filter((k) => target.description.kinds.includes(k)) : want;
};

/**
 * Does this (always) rule send this wavelet to its sharing point? The rule's kinds inside what the sharing point's
 * description allows, and what follows a kind goes with it (26.11.: the wake with its :v – before, a rule that named
 * its kinds sent the picture without its wake). A description that allows none of the rule's kinds: nothing goes.
 * target: the opened sharing point, or none yet (then the rule alone decides; asked again when it is open).
 */
export function afterTakeWants(rule, target, path) {
  const kinds = withFollowers(kindsFor(rule, target));
  return kinds.length ? wants(kinds, path) : false;
}

/** After a take: which of its wavelets go to which (always) sharing point – the decision only, nothing is written. → [{ n, path }] */
export function afterTakeTargets(rules, open, paths) {
  const out = [];
  for (const rule of rules.filter((r) => r.mark === 'always' && r.from == null)) for (const path of paths) if (afterTakeWants(rule, open.get(rule.to), path)) out.push({ n: rule.to, path });
  return out;
}

/**
 * After a take: wavelets [{ path, bytes }] to every (always) target, written at once. → { saved, failed }
 * The app itself sends through sending.js since 26.11. (in the background, kept until it is there); this is the same
 * decision without a list, for tools and tests.
 */
export async function afterTake(rules, open, wavelets) {
  const result = { saved: [], failed: [] };
  for (const rule of rules.filter((r) => r.mark === 'always' && r.from == null)) {
    const target = open.get(rule.to);
    for (const { path, bytes } of wavelets.filter((f) => afterTakeWants(rule, target, f.path))) {
      try {
        if (!target?.store) throw new Error(target?.error ?? 'not open');
        await target.store.write(path, bytes);
        result.saved.push([rule.to, path]);
      }
      catch (err) { (err instanceof ExistsError ? result.saved : result.failed).push([rule.to, path]); }
    }
  }
  return result;
}

/** Cards offered on a tap: (ask) targets → [{ n, kinds }]. */
export const offers = (rules) => rules
  .filter((r) => r.mark === 'ask' && r.from == null)
  .map((r) => ({ n: r.to, kinds: r.kinds }));

/** A store that only shows some kinds (a show rule with kinds). */
class KindsStore extends ReadOnlyStore {
  constructor(store, kinds) { super(store); this.kinds = kinds; }
  async list(prefix) { return (await this.inner.list(prefix)).filter((f) => wants(this.kinds, f.path)); }
}

/**
 * A sharing point that is not open yet, or did not answer (22.12.): every call waits until it is, or fails. So what this device
 * knows of it already – its takes in the tables, the small pictures it saw – shows at once and without a network.
 */
function comingStore(sp) {
  const there = async () => { const got = sp.ready ? await sp.ready : sp; if (!got?.store) throw new Error(got?.error ?? 'not reached'); return got.store; };
  return { name: sp.entry.label, coming: true, readOnly: true,
    list: async (prefix) => (await there()).list(prefix), read: async (path) => (await there()).read(path),
    async readPiece(path, from, to) { const s = await there(); return s.readPiece ? s.readPiece(path, from, to) : (await s.read(path)).subarray(from, to); } };
}

/** What Similar reads: the own store and every (show) without from. → [{ name, store }] for buildIndex. */
export function sources(rules, open, own) {
  const out = [{ name: 'own', store: own, write: true }]; // write: may refresh its index/ parts (3-index/parts.js)
  for (const r of rules.filter((x) => x.mark === 'show' && x.from == null)) {
    const sp = open.get(r.to);
    if (!sp?.store && (sp?.opening || sp?.error) && !/#add$/.test(sp.entry?.path ?? '')) { out.push({ name: sp.entry.label, store: comingStore(sp), write: false, id: sourceId(sp.entry, r.kinds, r.write) }); continue; }
    if (!sp?.store || sp.store.dropOnly) continue; // a drop link shows nothing
    let store, write = false;
    if (r.write && !sp.store.readOnly) { store = sp.store; write = true; } // brought in for writing too
    else if (r.kinds.length) store = new KindsStore(sp.store, r.kinds); // only some kinds, read only
    else store = new ReadOnlyStore(sp.store);
    out.push({ name: sp.entry.label, store, write, id: sourceId(sp.entry, r.kinds, write) });
  }
  return out;
}
/** The name of a source's parts in the device cache. */
const sourceId = (entry, kinds, write) => `${entry.id ?? entry.label}${kinds.length && !write ? `.${kinds.join('')}` : ''}`;
/** The sharing points Similar looks at by the list, open or not (22.12.): only one that left the list, or is no longer looked at, takes its parts off this device. → [id] */
export const sourceIds = (rules, entries) => rules.filter((x) => x.mark === 'show' && x.from == null && entries[x.to - 1]).flatMap((r) => { const e = entries[r.to - 1]; return [sourceId(e, r.kinds, true), sourceId(e, r.kinds, false)]; });

/**
 * Copy and backup rules, one after another. A backup is a copy of everything (or of the kinds it names) onto an ambered
 * target: a target that is not ambered is an error here – the surface ambers it first (share-amber.js on) ·
 * skip(path): removed ones (remove.quietIds) · give(rule, from, to): a share instead of a copy.
 * → [{ rule, result } | { rule, error }]
 */
export async function runRules(rules, open, { own, skip = () => false, give = null }) {
  const report = [];
  const storeOf = (n) => (n == null ? own : open.get(n)?.store);
  for (const rule of rules) {
    const from = storeOf(rule.from), to = storeOf(rule.to), kinds = kindsFor(rule, open.get(rule.to));
    try {
      if (to?.dropOnly) continue; // a drop link cannot say what is missing: only new takes go there (afterTake)
      const waiting = [rule.from, rule.to].some((n) => open.get(n)?.shut) || ((!from || !to) && [rule.from, rule.to].some((n) => open.get(n)?.waiting || open.get(n)?.opening));
      if (waiting) report.push({ rule, waiting: true }); // disk not plugged in, or not answered yet: no error, it runs when it is there
      else if (rule.mark === 'always') report.push({ rule, result: await copyRoute(from, to, { kinds, skip, since: rule.all ? null : rule.time }) }); // all: everything (a full copy keeps itself whole) · else new since the connection
      else if (rule.mark === 'backup') {
        if (!(to instanceof AmberedStore)) throw new Error('a backup goes onto an ambered sharing point');
        report.push({ rule, result: await copyRoute(from, to, { kinds: rule.kinds?.length ? kinds : null, skip }) });
      } else if (rule.mark === 'show' && rule.from != null && give) {
        report.push({ rule, result: await give(rule, open.get(rule.from), open.get(rule.to)) });
      }
    } catch (err) { report.push({ rule, error: String(err.message ?? err) }); }
  }
  return report;
}

/** Folders that are there again (a disk plugged in): reopen them, ambered as they are (keychain). → numbers n now open. */
export async function reconnect(open, folders, { ask = false, only = null, keychain = null } = {}) {
  const back = [];
  for (const [n, sp] of open) {
    if (!sp.waiting || (only && only !== n)) continue;
    const store = await folders.open(sp.entry.id, { ask });
    if (store) { open.set(n, await asKnown({ entry: sp.entry, spec: sp.spec, store }, keychain)); back.push(n); }
  }
  return back;
}
