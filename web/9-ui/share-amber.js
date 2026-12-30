// share-amber.js — end to end at the surface (28.11., user: "Binde Ende zu Ende von auswählbaren Speichern vollständig
//            in UI ein"): every storage one can choose in the sharing menu is switched on, opened and kept ambered
//            with the gestures the card already has.
//
// Purpose:   the mechanics lie in 2-storage (amber-store, amber-beside, amber-keys); this wavelet says who does what
//            and when:
//              on(n)     double tap on a storage I sign and may write: MY key is made on this device and laid into
//                        the storage as a key note for · this device · the paper, once the sheet is printed · my
//                        other devices that are within there (their hello was answered, the same person). Nobody
//                        else (28.11., user: groups are individual – I see who is in a group and give my wavelets to a
//                        choice of them, as everyone does): what another person may see, I give her singly
//                        (share-views.js). From then on this device writes ambered there; what lay there readable
//                        is ambered in steps (step).
//              look(n)   any device, when the list loads and on → : key notes in a storage I hold no key for are
//                        opened (this device's view knot, or the paper) – it is ambered from then on, by itself.
//                        A view someone gave this device there (share-views.js): opened as her view – this device
//                        reads exactly what that person shows it ('view').
//                        Notes there but none for me = 'locked' (the card says so; hello again brings my line).
//                        Ambered already: tidelines under a key I do not hold = a renewal arrived, taken the same way.
//              step(n)   the device that signs: ≤ 20 readable wavelets more ambered; more than TIDELINES tidelines = one tideline
//              renew(n)  the signer renews a group (↑ on the own folder): a new key for everyone within NOW, then
//                        one tideline under it – whoever left keeps what she opened and reads nothing new
//              keyOf(n)  the newest key: it travels in the hello back of whoever comes in (8-join/group.js)
//              withPaper(word)  the paper password pasted on a device that has none (01.12., user: „Baue das Einfügen
//                        Papier-Passwort“): every sharing point whose key note has a paper line opens with it (≈ 0.2 s
//                        per line, on purpose) – a new phone after the old one is gone, or a second one without it.
//                        Opens nothing = nothing kept (a typo, an old paper). Opens = this device keeps it as its paper
//                        password, unless it has one of its own (a newer sheet printed here): then only the keys come.
//              forMoons(n, moons, on)  ambered AND consented (30.11., user: „das Gerät gibt den Schlüssel an den moon,
//                        atlas öffnet ihn“): my newest key for a storage I sign, ambered for every moon the tide's
//                        description names, as one more line of my key note (8-join/key-for.js, 01.12.); on = false: consent taken back, what this device gave
//                        there is removed. Asked after every load, so a moon named later gets it then, and a key
//                        renewed since replaces the one given.
//              paperAll  a new paper sheet: one key note more in every storage I amber and sign (the backups too:
//                        a backup is an ambered sharing point, 01.12.)
//            My dolphin (11.12., user: „Dolphin ist eine Zusammenfassung von schlüsseln für jeden der zu“ · „Dolphin
//            signieren“; 1-model/dolphin.js): 32 bytes in the keychain of each device of mine ('dolphin'), one after
//            the other as view alls are – the newest is the one I amber for, the earlier ones only open.
//              on(n)      makes it if this device keeps none, lays it into the storage for my devices and the paper,
//                         and ambers the view all for its id too – outside one line, inside one per holder
//              look(n)    opens with every dolphin kept: a storage where something was ambered for my dolphin opens on
//                         this device with no line and no hello of its own; every dolphin a note that counts gives
//                         this device is kept and opens. The one this device ambers for is the newest of its OWN:
//                         made here, come by the paper, or handed on with ↑ by a device it trusts by its mark knot
//                         – what the signers of a group give only ever opens
//              giveDevice ↑ gives the new phone each dolphin of my own, one line more each; this device trusts it
//                         from then on
//              paperAll   the paper holds my own dolphins; with my thoughts the newest's mark knot stands among the
//                         signers (`dolphin`), so whoever ambers for the signers of my sharing point ambers for it
//              withPaper  paper → my dolphins: a new phone keeps them
//              renew(n)   a device of mine is gone, and it keeps the dolphin it held: the renewal makes my dolphin
//                         anew – it lies for the devices within now and the paper, the new view all is ambered for
//                         its id, the signer line of the one before goes
//            Never off: an ambered storage stays ambered (taking the key away would close its wavelets for good). A
//            readable copy = the card drawn onto another one, as before.
//            The signers a device accepts key notes from are those of the description it saw first, kept on the
//            device ('sign.signers'): a description changed later brings no key.
// Depends:   2-storage (amber-store, amber-beside, amber-keys, sharing-point, upkeep PAPER_ID), 1-model/amber.js,
//            8-join/join.js (answerFor), 8-join/group.js (hellosIn)
// Test:      tests/gateway.test.mjs ("end to end at the surface …")
// Limits:    on = 1 key note (324 B per device, ≤ 200 devices looked up from the hellos) + 1 listing of amber/knot/ ·
//            my dolphin: on = 1 note more (324 B per device of mine, ≈ 235 B for the paper), its line for a view all
//            324 B; opening with it ≈ 35 ms once per look and storage (server CPU; a phone 100–200 ms, estimate) · a
//            device keeps the newest 8 of its own and the newest 8 that only open (DOLPHINS) · a dolphin dated more
//            than 10 min ahead of this device's clock is left where it lies · a device with no dolphin of its own
//            takes the first one a signer of a sharing point of my own hands it, unasked (the new phone shows no
//            card for it yet: md [Overview]/TODO.md) · a lost phone this device trusts hands on dolphins as my own for as long
//            as its notes count: out of the signers first, then the renewal ·
//            look = 1 listing of amber/knot/ per storage, ≤ 40 storages, when the list loads and on → · with no paper
//            printed and no other device within, ONLY this device opens the storage: lost = unreadable for good
//            (on() returns holders and paper so the surface can say it) · renew = 1 note + 1 tideline with every path
//            (≈ 0.15 KB per wavelet) · a member's other device comes in with its own hello.

import { AmberedStore, keyId } from '../2-storage/amber-store.js';
import { keysOfText, textOfKeys } from '../2-storage/amber-beside.js';
import { KEYS, giveKeys, giveDolphin, openKeys, renewKey } from '../2-storage/amber-keys.js';
import { signerKeys, readDescription } from '../2-storage/sharing-point.js';
import { newVersion } from '../2-storage/signer.js';
import { timeLabel, msOf } from '../1-model/time.js';
import { PAPER_ID } from '../2-storage/upkeep.js';
import { newKey, keyText, keyBytes, keyName } from '../1-model/amber.js';
import { giveToMoons, takeBackAll, MOONS } from '../8-join/key-for.js';
import { answerFor, sayHello, helloBack } from '../8-join/join.js';
import { hellosIn } from '../8-join/group.js';
import { markKnot, PAPER_LABEL } from '../8-join/signers.js';
import { dolphinKnots, dolphinId, holderOf, signerOf } from '../1-model/dolphin.js';

export const TIDELINES = 64; // more tidelines than this at a look: the signer's device makes one of them
export const DOLPHIN_ID = 'dolphin', DOLPHIN_LABEL = 'dolphin'; // my dolphins in the keychain ([{ key, at }], one after the other) · their name among the signers of a description
export const DOLPHINS = 8; // dolphins a device keeps: the newest 8 (one more with each device of mine that is lost)
const SKEW = 10 * 60e3; // a dolphin dated further ahead of this device's clock than 10 min is left where it lies
const TRUST = 'sign.dolphin.trust'; // device-local { keys: [z_] }: the device whose ↑ gave this device its first dolphin, and each device this one gave its dolphins to
const PINNED = 'sign.signers', GIVEN = 'sign.given'; // GIVEN: { storage id: { moon's view knot (26): name of the key given } } what this device gave to moons

/**
 * ctx: { s (entries, open), keychain, device, person } · keys(): deviceKeys · kept/keep: device-local records ·
 * reopen(n): open that sharing point again · twins(n): [n] other entries that are the same folder (a group's links) ·
 * describe(n): make its sharing-point.sign with this device as signer, → description or null ·
 * personal(n): is that sharing point one of my own by my list (no group's, none under a group)? Only there a device
 * that keeps no dolphin takes its first one as its own.
 */
export function amberPart(ctx, { keys, kept, keep, reopen, twins = () => [], describe = async () => null, personal = () => true, now = () => Date.now() }) {
  const { s, keychain } = ctx;
  const ASK_MS = 48 * 3600e3; // a question of a new device, and a device the paper wrote in, wait this long (06.12., 08.12.)
  const locked = new Set(), readable = new Map(); // ids: key notes there, none for me · id → readable wavelets left
  const amberedAt = (sp) => sp?.store instanceof AmberedStore;
  const backing = (sp) => (amberedAt(sp) ? sp.store.store : sp.store);
  const idOf = (n) => s.entries[n - 1]?.id ?? null;
  const pinned = (id) => kept(PINNED)?.[id] ?? null;
  const pin = (id, signers) => { if (!pinned(id)) keep(PINNED, { ...kept(PINNED), [id]: signers }); };
  const kc = async (id) => keysOfText(await Promise.resolve(keychain.get(keyId(id))).catch(() => null)) ?? [];
  const signer = async () => ({ device: ctx.device, person: ctx.person, markKnot: (await keys()).markKnot });
  const paper = async () => { const word = await Promise.resolve(keychain.get(PAPER_ID)).catch(() => null); return typeof word === 'string' && word ? word : null; };
  /**
   * My dolphin (11.12., user: „Dolphin ist eine Zusammenfassung von schlüsseln für jeden der zu“): 32 bytes each device of
   * mine keeps. What anyone ambers for its id opens on every device that keeps it – a phone that comes later too.
   * One after the other, as view alls are: a device of mine that is lost keeps the dolphin it held, so a renewal makes
   * a new one.
   * Two kinds are kept apart. Every dolphin a note that counts gives this device OPENS here – that can only widen what
   * this device reads. The one I AMBER FOR is narrower, because whoever holds it reads what I amber later: only a
   * dolphin that is `own` – made on this device, come by my paper password, or handed on by a device this one trusts
   * by its mark knot (the one whose ↑ gave this device its first dolphin at a sharing point of my own, and each device
   * this one gave its dolphins to with ↑). The signers of some other sharing point – a group's – never decide it.
   * → [{ key (bytes), at (ms: since when it swims, whole seconds), own }] oldest first
   */
  const dolphinsKept = async () => {
    const text = await Promise.resolve(keychain.get(DOLPHIN_ID)).catch(() => null);
    try { return (keysOfText(text) ?? []).map((k) => ({ key: keyBytes(k.key), at: k.at, own: k.own !== false })); } catch { return []; }
  };
  const keepDolphins = async (list) => {
    const sorted = [...list].sort((a, b) => a.at - b.at || (keyText(a.key) < keyText(b.key) ? -1 : 1)); // the same order on every device: by its time, then by its text
    const last = (own) => sorted.filter((k) => k.own === own).slice(-DOLPHINS), keepers = new Set([...last(true), ...last(false)]); // the newest 8 of each kind: dolphins that only open never push my own out
    const out = sorted.filter((k) => keepers.has(k));
    await keychain.set(DOLPHIN_ID, JSON.stringify(out.map((k) => ({ key: keyText(k.key), at: k.at, own: k.own }))));
    return out;
  };
  /**
   * The one I amber for: the newest own one – unless a newer one that only opens has come since. Then mine counts as
   * gone by (a renewal happened somewhere I cannot check), and this device makes a new one when it next needs one.
   * → { key, at, own } or null
   */
  const newest = async () => {
    const list = await dolphinsKept(), own = list.filter((k) => k.own).at(-1) ?? null;
    return own && !list.some((k) => !k.own && k.at > own.at) ? own : null;
  };
  const dolphin = async () => (await newest())?.key ?? null;
  /** A new one from now on (the first amber of a device that has none to amber for; a renewal): later than every one kept, by a second at least. → { key, at, own } */
  const newDolphin = async () => {
    const have = await dolphinsKept(), made = { key: newKey(), at: Math.max(Math.floor(now() / 1000) * 1000, (have.at(-1)?.at ?? -1000) + 1000), own: true };
    await keepDolphins([...have, made]);
    return made;
  };
  /** Mine, made if this device has none to amber for. → { key, at, own } */
  const ownDolphin = async () => (await newest()) ?? newDolphin();
  const trusted = () => new Set(kept(TRUST)?.keys ?? []);
  const trust = (z) => { if (z) keep(TRUST, { keys: [...new Set([...trusted(), z])].slice(-200) }); };
  /**
   * Dolphins the notes of sharing point n gave this device: each is kept and opens from now on. Its own it is only by
   * the paper, or by a line for this device from a device it trusts; a device with no dolphin of its own yet trusts the
   * one whose line brings its first – at a sharing point of my own (personal), never at a group's. A time further
   * ahead than SKEW is never taken.
   */
  const adopt = async (got, n) => {
    const given = (got?.gave ?? []).filter((g) => g.person === ctx.person.id && Number.isFinite(g.at) && g.at <= now() + SKEW);
    if (!given.length) return;
    const have = await dolphinsKept(), known = new Set(have.map((k) => keyText(k.key)));
    if (!have.some((k) => k.own) && !trusted().size && personal(n)) trust(given.filter((g) => g.to === ctx.device && g.z).sort((a, b) => a.at - b.at)[0]?.z);
    const by = trusted(), more = given.filter((g) => !known.has(keyText(g.key)));
    if (more.length) await keepDolphins([...have, ...more.map((g) => ({ key: g.key, at: g.at, own: g.to === 'paper' || (g.to === ctx.device && by.has(g.z)) }))]);
  };
  /** The dolphins to open with: every one this device keeps. */
  const myDolphins = async () => (await dolphinsKept()).map((k) => k.key);
  /** My own dolphins (or `list`) as lines for these holders, each with its own time: whoever gets them may take them as own, so only own ones go. One note per dolphin (324 B per device, ≈ 235 B for the paper). */
  const layDolphins = async (store, me, holders, list = null) => {
    for (const k of list ?? (await dolphinsKept()).filter((x) => x.own)) await giveDolphin({ store, signer: me, dolphin: k.key, at: k.at, holders, now: now() });
  };

  /**
   * Is this device a signer of that sharing point, by its description (waveletmarked by a signer)? A device the paper wrote in
   * (08.12., user: „der moon ist wie eine Person“) signs after ASK_MS from the storage's own time of that version; until
   * then each device of mine that signed before sees a card and can say no (asked, objectPaper).
   */
  async function signs(sp) {
    const d = sp?.description, mine = (await keys()).markKnot.public;
    if (!(d?.trusted === true && d.signers.some((x) => x.id === ctx.device && x.key === mine))) return false;
    if (d.by !== PAPER_LABEL || pinned(sp.entry?.id)?.[ctx.device]) return true; // written by a device, or this device signed before the paper wrote
    return now() - (await storedAt(sp)) >= ASK_MS;
  }
  const stored = new WeakMap(), SEEN = 'sign.paper.seen';
  /**
   * When the storage itself put this version of sharing-point.sign there (Nextcloud upload time, an object storage's time);
   * a store that names no time (a folder, a stick): when this device first saw a version the paper wrote – never the time
   * written inside it, which whoever holds the paper could set. → ms
   */
  async function storedAt(sp) {
    if (stored.has(sp)) return stored.get(sp);
    const f = (await backing(sp).list('').catch(() => [])).find((x) => x.path === 'sharing-point.sign');
    let at = Number.isFinite(f?.stored) ? f.stored : Number.isFinite(f?.at) ? f.at : null;
    if (at == null) {
      const key = `${sp.entry?.id} ${sp.description?.signers?.map((x) => x.id).join(' ')}`, seen = kept(SEEN) ?? {};
      at = seen[key] ?? now();
      if (!seen[key]) keep(SEEN, Object.fromEntries([...Object.entries(seen), [key, at]].slice(-200)));
    }
    stored.set(sp, at);
    return at;
  }
  /**
   * The paper's mark knot as a signer of a sharing point I sign (08.12., 09.12.): paper password and my thoughts together
   * waveletmark a new version of sharing-point.sign – one more line `:sharing-point.n^(Papier)!(q_… z_…)`; a mark knot of an
   * earlier paper (or earlier thoughts) goes out. Without thoughts nothing is written: the paper alone only opens.
   * → true when a version was written
   */
  async function paperSign(sp, word, thoughts) {
    const d = sp?.description;
    if (!word || !thoughts || !d?.signers || sp.store.readOnly || sp.store.dropOnly || !(await signs(sp))) return false;
    const p = await markKnot(word, thoughts);
    if (d.signers.some((x) => x.id === p.id)) return false;
    const signers = [...d.signers.filter((x) => x.label !== PAPER_LABEL), { label: PAPER_LABEL, id: p.id, key: p.key }];
    const { text } = await newVersion({ store: backing(sp), signer: { ...(await signer()), label: ctx.person.label }, change: { signers }, now: now(), time: timeLabel(now()) });
    sp.description = Object.assign(readDescription(text), { trusted: true }); stored.delete(sp);
    return true;
  }
  /** The devices within: their hello has an answer. person: only this person's. → [{ id, viewKnot }] without this device, each once */
  async function within(store, person = null) {
    const paths = (await store.list('join/').catch(() => [])).map((f) => f.path);
    const seen = new Set([ctx.device]), out = [];
    for (const h of await hellosIn(store)) {
      if (!h.viewKnot || seen.has(h.id) || !answerFor(paths, h.path) || (person && h.person?.id !== person)) continue;
      seen.add(h.id); out.push({ id: h.id, viewKnot: h.viewKnot });
    }
    return out.slice(0, 200);
  }
  /** Keep keys for n and its twins, pin the signers, open them again. keys: [{ key (bytes), at }] */
  async function take(n, list, signers) {
    const text = textOfKeys(list.map((k) => ({ key: keyText(k.key), at: k.at })));
    for (const x of [n, ...twins(n)]) { const id = idOf(x); if (!id) continue; await keychain.set(keyId(id), text); if (signers) pin(id, signers); locked.delete(id); await reopen(x); }
  }

  /** Double tap → { state: 'on', holders, paper, left } | { state: 'in' | 'ambered' | 'locked' | 'no' } */
  async function on(n) {
    let sp = s.open.get(n);
    if (!sp?.store) return { state: 'no' };
    if (amberedAt(sp)) return { state: 'ambered' };
    if (sp.store.dropOnly) return { state: 'no' };
    if ((await sp.store.list(KEYS).catch(() => [])).length) return { state: await look(n) }; // waveletmarked by someone already: take my line, never a second first key
    if (sp.store.readOnly) return { state: 'no' };
    if (!sp.description) { const made = await describe(n).catch(() => null); if (made) { sp.description = made; sp = s.open.get(n); } }
    if (!(await signs(sp))) return { state: 'no' };
    const me = await signer(), { viewKnot } = await keys(), word = await paper();
    const devices = [{ id: ctx.device, viewKnot: viewKnot.public }, ...await within(sp.store, ctx.person.id)]; // mine only: others are given singly
    const key = newKey(), at = Math.floor(now() / 1000) * 1000;
    const mine = await ownDolphin(), knots = await dolphinKnots(mine.key); // 11.12.: my dolphin lies here for my devices and the paper; the view all is ambered for its id too
    await layDolphins(sp.store, me, [...devices, ...(word ? [{ paper: word }] : [])], [mine]);
    await giveKeys({ store: sp.store, signer: me, keys: [{ key, at }], devices: [...devices, holderOf(knots)], paper: word, now: now() });
    await take(n, [{ key, at }], signerKeys(sp.description));
    const first = await step(n).catch(() => null);
    return { state: 'on', holders: devices.length, paper: Boolean(word), left: first?.left ?? 0 };
  }

  /** Key notes for me in n? word: a paper password at hand (from the clipboard: a backup of a lost device) besides the kept one.
   *  → 'in' (ambered from now on) | 'more' (a renewal taken) | 'view' (someone shows me her wavelets there) | 'ambered' | 'locked' | 'open' */
  async function look(n, { word = null } = {}) {
    const sp = s.open.get(n), id = idOf(n);
    if (!sp?.store || !id || sp.store.dropOnly) return 'open';
    const was = amberedAt(sp), store = backing(sp);
    if (was) { await sp.store.load().catch(() => {}); if (!sp.store.closed) return 'ambered'; }
    else if (!(await store.list(KEYS).catch(() => [])).length) return 'open';
    const signers = pinned(id) ?? (sp.description?.trusted === true ? signerKeys(sp.description) : null);
    if (!signers) { locked.add(id); return 'locked'; } // notes, but nobody this device can check them against
    const { viewKnot } = await keys();
    const got = await openKeys({ store, signers, device: ctx.device, viewKnotPrivate: viewKnot.privateKey, paper: word ?? await paper(), dolphins: await myDolphins() }).catch(() => null);
    return inTurn(() => keepFound(n, id, was, sp, signers, got));
  }
  /** What a look found is kept one after the other: two at once would each write my dolphins and keys over the other's. → as look() says */
  let turn = Promise.resolve();
  const inTurn = (work) => { const r = turn.then(work); turn = r.catch(() => {}); return r; };
  async function keepFound(n, id, was, sp, signers, got) {
    await adopt(got, n); // my dolphin came with my line: this device keeps it, and opens with it wherever something was ambered for it
    const have = new Set((await kc(id)).map((k) => k.key)), fresh = (got?.keys ?? []).filter((k) => !have.has(keyText(k.key)));
    const views = (got?.views ?? []).filter((v) => v.by !== ctx.device && !have.has(keyText(v.key))); // shown to me by someone else
    if (!got?.keys.length && views.length && (!was || sp.store.view)) { // her view: I read what she shows me, nothing else
      const all = [...(await kc(id)), ...views.map((v) => ({ key: keyText(v.key), at: v.at }))];
      for (const x of [n, ...twins(n)]) { const i = idOf(x); if (!i) continue; await keychain.set(keyId(i), textOfKeys(all, { view: true })); pin(i, signers); locked.delete(i); await reopen(x); }
      return 'view';
    }
    if (!got?.keys.length || (was && !fresh.length)) { if (!was) locked.add(id); return was ? 'ambered' : 'locked'; }
    await take(n, got.keys, signers);
    return was ? 'more' : 'in';
  }

  /**
   * Every open storage looked at once (when the list has loaded), side by side (22.12.: one after another, a silent sharing point held the
   * key notes of all behind it). each(n): this one opens now. A dolphin that came with one may open another: those still
   * locked are looked at once more. → [n] that changed
   */
  async function lookAll({ each = () => {} } = {}) {
    const all = [...s.open].slice(0, 40).filter(([n, sp]) => sp?.store && !twinOf(n)).map(([n]) => n), changed = [];
    const one = async (n) => { if (['in', 'more', 'view'].includes(await look(n).catch(() => 'open'))) { changed.push(n); each(n); } };
    const had = (await dolphinsKept()).length;
    await Promise.all(all.map(one));
    if ((await dolphinsKept()).length > had) await Promise.all(all.filter((n) => locked.has(idOf(n))).map(one));
    return changed;
  }
  const twinOf = (n) => [...s.open.keys()].some((m) => m < n && twins(m).includes(n)); // looked at with its first

  /** The signer's device keeps it small: readable wavelets ambered, many tidelines made one. → { ambered, left } | null */
  async function step(n) {
    const sp = s.open.get(n), id = idOf(n);
    if (!amberedAt(sp) || sp.store.view || sp.store.readOnly || sp.store.dropOnly || !sp.store.amberEarlier) return null;
    if (!(await signs(sp))) { readable.set(id, (await sp.store.earlier().catch(() => [])).length); return null; }
    const r = await sp.store.amberEarlier();
    readable.set(id, r.left);
    if (sp.store.tidelines.size > TIDELINES) await sp.store.compact().catch(() => {});
    return r;
  }

  /** Signer: a new key for my devices within now (a device of mine was lost; the views I gave stay as they are). → { state: 'renewed', holders } | { state: 'no' } */
  async function renew(n) {
    const sp = s.open.get(n), id = idOf(n);
    if (!amberedAt(sp) || sp.store.view || !(await signs(sp))) return { state: 'no' };
    const store = backing(sp), me = await signer(), { viewKnot } = await keys();
    const signers = pinned(id) ?? signerKeys(sp.description);
    const devices = [{ id: ctx.device, viewKnot: viewKnot.public }, ...await within(store, ctx.person.id)];
    // 11.12.: a renewal shuts out a device of mine that is gone – and that device keeps the dolphin it held. So the
    // dolphin is made anew here: it lies for the devices within now and the paper, the new view all is ambered for
    // its id; the earlier one only opens what was ambered for it before, and its line among the signers goes.
    const word = await paper(), earlier = (await dolphinsKept()).filter((k) => k.own), next = await newDolphin();
    await layDolphins(store, me, [...devices, ...(word ? [{ paper: word }] : [])], [next]);
    const made = await renewKey({ store, signer: me, signers, devices: [...devices, holderOf(await dolphinKnots(next.key))], paper: word, now: now() });
    await dolphinLineOut(sp, earlier).catch((err) => console.warn('dolphin', err));
    const all = [...(await kc(id)).map((k) => ({ key: k.key, at: k.at })), { key: keyText(made.key), at: made.at }];
    for (const x of [n, ...twins(n)]) { const i = idOf(x); if (i) { await keychain.set(keyId(i), textOfKeys(all)); await reopen(x); } }
    await s.open.get(n)?.store?.compact?.().catch(() => {}); // one tideline under the new key closes the keys before it
    return { state: 'renewed', holders: devices.length };
  }

  /** A new paper sheet (01.12.: the backup is an ambered sharing point, its key note holds the paper like every other):
   *  every storage I amber and sign gets one key note more – its keys for the paper `word`. The paper before keeps opening
   *  what it opened until renew(n). → number of storages */
  async function paperAll(word, thoughts = null) {
    let given = 0;
    for (const [n, sp] of s.open) {
      if (!amberedAt(sp) || sp.store.view || twinOf(n) || !(await signs(sp))) continue;
      const list = await kc(idOf(n));
      if (!list.length) continue;
      await giveKeys({ store: backing(sp), signer: await signer(), keys: list.map((k) => ({ key: k.key, at: k.at })), paper: word, now: now() }).then(() => given++, () => {});
      await layDolphins(backing(sp), await signer(), [{ paper: word }]).catch(() => null); // the paper holds my dolphins too (11.12.): paper → dolphin → what was ambered for it, anywhere
    }
    if (thoughts) for (const [n, sp] of s.open) if (!twinOf(n) && !sp?.store?.view) { await paperSign(sp, word, thoughts).catch(() => false); await dolphinSign(sp, thoughts).catch(() => false); } // every sharing point I sign: the new mark knot signs, the earlier one goes (08.12., 09.12.); my dolphin's alike (11.12.)
    return given;
  }
  /**
   * My dolphin among the signers of a sharing point I sign (11.12., user: „Dolphin signieren“): its bytes and my thoughts
   * together give its mark knot – one more line `:sharing-point.n^(dolphin)!(q_… z_…)` with its view knot. From then on
   * whoever ambers for the signers of this sharing point ambers for my dolphin (a drop, a moon's line), and a phone of
   * mine that keeps it waveletmarks as the dolphin once I type my thoughts. Other thoughts: the earlier line goes.
   * → true when a version was written
   */
  async function dolphinSign(sp, thoughts) {
    const d = sp?.description, mine = await dolphin();
    if (!mine || !thoughts || !d?.signers || sp.store.readOnly || sp.store.dropOnly || !(await signs(sp))) return false;
    const line = signerOf(await dolphinKnots(mine, { second: thoughts }), DOLPHIN_LABEL);
    if (d.signers.some((x) => x.id === line.id && x.key === line.key)) return false;
    const mineIds = await idsOf((await dolphinsKept()).filter((k) => k.own));
    const signers = [...d.signers.filter((x) => x.label !== DOLPHIN_LABEL && !mineIds.has(x.id)), line];
    const { text } = await newVersion({ store: backing(sp), signer: { ...(await signer()), label: ctx.person.label }, change: { signers }, now: now(), time: timeLabel(now()) });
    sp.description = Object.assign(readDescription(text), { trusted: true }); stored.delete(sp);
    return true;
  }
  /** The ids these dolphins go by (q_ + 16), as a description and a note name them. */
  const idsOf = async (list) => new Set(await Promise.all(list.map(async (k) => dolphinId(await keyName(k.key)))));
  /** After a renewal: the signer line of a dolphin before goes – nobody ambers for it by this description again. → true when a version was written */
  async function dolphinLineOut(sp, earlier) {
    const d = sp?.description, ids = await idsOf(earlier);
    if (!ids.size || !d?.signers?.some((x) => ids.has(x.id)) || sp.store.readOnly || sp.store.dropOnly || !(await signs(sp))) return false;
    const { text } = await newVersion({ store: backing(sp), signer: { ...(await signer()), label: ctx.person.label }, change: { signers: d.signers.filter((x) => !ids.has(x.id)) }, now: now(), time: timeLabel(now()) });
    sp.description = Object.assign(readDescription(text), { trusted: true }); stored.delete(sp);
    return true;
  }
  /** What others see of my dolphin: { id, viewKnot } – for a hello, a card, a sheet. → null when this device keeps none */
  const dolphinHolder = async () => { const mine = await dolphin(); return mine ? holderOf(await dolphinKnots(mine)) : null; };

  /** The newest key of n (32 bytes) or null: for the hello back of whoever comes in. */
  async function keyOf(n) {
    const list = await kc(idOf(n));
    return list.length ? keyBytes(list.reduce((a, b) => (b.at > a.at ? b : a)).key) : null;
  }

  /** → { wrote, moons, more } | null (not ambered here, a view, not mine to give, or no key of mine) */
  async function forMoons(n, moons = [], on = true) {
    const sp = s.open.get(n), id = idOf(n);
    if (!id || !amberedAt(sp) || sp.store.view || !(await signs(sp))) return null; // only my own key for what I sign: a member gives views, never a group's view all
    const all = kept(GIVEN) ?? {}, store = backing(sp);
    if (!on) {
      if (!all[id]) return { wrote: 0, moons: 0, more: 0 };
      await takeBackAll({ store, given: all[id] });
      const { [id]: gone, ...rest } = all;
      keep(GIVEN, rest);
      return { wrote: 0, moons: 0, more: 0, back: Object.keys(gone).length };
    }
    const list = await kc(id);
    if (!list.length) return null;
    const newest = list.reduce((a, b) => (b.at > a.at ? b : a));
    const r = await giveToMoons({ store, key: keyBytes(newest.key), name: await keyName(newest.key), at: newest.at, moons, signer: await signer(), given: all[id] ?? {}, now: now() });
    if (r.wrote) keep(GIVEN, { ...(kept(GIVEN) ?? {}), [id]: r.given });
    return { wrote: r.wrote, moons: Math.min(moons.length, MOONS), more: r.more };
  }
  /**
   * The paper password (26 Base32 characters, groups and dashes as printed do not count) opens the key notes here.
   * → { opened: [n], kept: true when it is this device's paper password now, tried: sharing points with key notes }
   */
  async function withPaper(word, thoughts = null) {
    const paperWord = String(word ?? '').toUpperCase().replace(/[\s-]+/g, '');
    const opened = [];
    let tried = 0;
    for (const [n, sp] of [...s.open]) {
      const id = idOf(n);
      if (!sp?.store || !id || sp.store.dropOnly || twinOf(n)) continue;
      const store = backing(sp);
      if (!(await store.list(KEYS).catch(() => [])).length) continue;
      tried += 1;
      const signers = pinned(id) ?? (sp.description?.trusted === true ? signerKeys(sp.description) : null);
      if (!signers) continue; // notes, but no signer this device can check them against: nothing is believed
      const got = await openKeys({ store, signers, paper: paperWord, dolphins: await myDolphins() }).catch(() => null);
      await adopt(got, n); // the paper holds my dolphins: a new phone keeps them from here on
      if (!got?.keys.length) continue;
      const have = await kc(id), known = new Set(have.map((k) => k.key));
      await take(n, [...have.map((k) => ({ key: keyBytes(k.key), at: k.at })), ...got.keys.filter((k) => !known.has(keyText(k.key)))], signers);
      opened.push(n);
    }
    const kept = opened.length > 0 && !(await paper());
    if (kept) await keychain.set(PAPER_ID, paperWord); // from now on a renewed key gets a paper line again, and the sheet printed here keeps this password
    const added = [];
    if (thoughts) for (const [n, sp] of [...s.open]) if (!twinOf(n) && await byPaper(sp, paperWord, thoughts).catch(() => false)) added.push(n); // the view knot opened; with my thoughts the mark knot writes this phone in (09.12.)
    return { opened, kept, tried, added };
  }
  /**
   * The paper writes this device in (08.12., user: „das Papierpasswort … öffnet und … bestimmt, dass das das Gerät ist“):
   * where the paper is a signer and this device is none, a new version of sharing-point.sign waveletmarked by the paper names this
   * device with its view knot. It signs after ASK_MS (signs); my devices that signed before may say no meanwhile.
   * → true when a version was written
   */
  async function byPaper(sp, word, thoughts) {
    const d = sp?.description;
    if (!d?.signers || d.trusted !== true || sp.store.readOnly || sp.store.dropOnly) return false;
    const p = await markKnot(word, thoughts);
    if (!d.signers.some((x) => x.id === p.id && x.key === p.key) || d.signers.some((x) => x.id === ctx.device)) return false;
    const { markKnot: device, viewKnot } = await keys();
    const signers = [...d.signers, { label: ctx.person.label, id: ctx.device, key: device.public, viewKnot: viewKnot.public }];
    const { text } = await newVersion({ store: backing(sp), signer: { device: p.id, markKnot: { privateKey: p.privateKey, public: p.key }, label: PAPER_LABEL }, change: { signers }, now: now(), time: timeLabel(now()) });
    sp.description = Object.assign(readDescription(text), { trusted: true }); stored.delete(sp);
    return true;
  }

  /**
   * Are these my thoughts? (09.12., two things of mine for every widening: this phone + my thoughts.) The phone keeps the paper
   * password; with the thoughts typed now it makes the mark knot and finds it among the signers of a sharing point I sign.
   * → true · false (wrong) · null (nothing to check against yet: no paper here, or no mark knot written – the first sheet sets it)
   */
  const markLines = () => [...s.open].filter(([n]) => !twinOf(n)).flatMap(([, sp]) => (sp?.description?.signers ?? []).filter((x) => x.label === PAPER_LABEL));
  /** Is there a mark knot to check my thoughts against (a paper kept here, its mark knot a signer somewhere)? */
  const markThere = async () => Boolean((await paper()) && markLines().length);
  async function knows(thoughts) {
    const word = await paper();
    if (!word || !thoughts) return null;
    const lines = markLines();
    if (!lines.length) return null;
    const p = await markKnot(word, thoughts);
    return lines.some((x) => x.id === p.id && x.key === p.key);
  }

  // ---------- device to device (05.12., user: „sollte direkt von Gerät zu Gerät sein“) ----------
  // A new device of mine finds key notes and none for it ('locked'): it says hello into that sharing point (no takes,
  // target "keys"). A device of mine that signs there sees that hello as a card that waits, with a short check code
  // that the new device shows too; ↑ = my keys go to it as one more line of my key note, and the hello is answered,
  // so every later renewal gives to it by itself (within). ↓ = not now (this device remembers it).
  // A time (06.12., user: „genauso mit einer Zeit … auf den lokalen Geräten angezeigt und ich kann sagen JA“): a question
  // waits ASK_MS on every device of mine that signs there; then it goes, and the new device asks again when it comes.
  // ↑ also writes the new device into sharing-point.sign as a signer (user: why do new devices not write there): from
  // then on it gives keys itself, and a drop for me is ambered for it too.
  const ASKS = 'sign.asks.quiet';
  /** When a hello was written, from its name ('t(2026.12.06 11.38.22)) → ms, or null. */
  const helloAt = (path) => { const m = /'t\(([0-9. ]{19})/.exec(path); return m ? msOf(m[1]) : null; };
  const fresh = (path) => { const at = helloAt(path); return at == null || now() - at < ASK_MS; };
  /** The check code of a device's view knot: 4 characters, the same on both devices (Crockford Base32 of SHA-256, 20 bits). */
  async function codeOf(viewKnot) {
    const h = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(String(viewKnot))));
    const A = '0123456789ABCDEFGHJKMNPQRSTVWXYZ', bits = (h[0] << 12) | (h[1] << 4) | (h[2] >> 4);
    return [15, 10, 5, 0].map((sh) => A[(bits >> sh) & 31]).join('');
  }
  /** New device: a hello into every sharing point that keeps notes but none for me. → [{ n, code }] */
  async function askKeys() {
    const out = [], { markKnot: device, viewKnot } = await keys(), code = await codeOf(viewKnot.public);
    for (const [n, sp] of [...s.open]) {
      const id = idOf(n);
      if (!locked.has(id) || !sp?.store || sp.store.dropOnly || sp.store.readOnly || twinOf(n)) continue;
      const store = backing(sp);
      if ((await hellosIn(store)).some((h) => h.id === ctx.device && fresh(h.path))) { out.push({ n, code }); continue; } // asked already, within its time
      await sayHello({ store, device: { id: ctx.device, label: ctx.person.label, key: device.public }, markKnot: device, person: ctx.person, target: 'keys', viewKnot: viewKnot.public, now: now() }).catch(() => null);
      out.push({ n, code });
    }
    return out;
  }
  /** A device of mine that signs: my other devices asking for my keys. → [{ id, label, viewKnot, code, at: [{ n, path }] }] */
  async function asked() {
    const quietList = () => { const q = kept(ASKS); return Array.isArray(q) ? q : []; };
    const quiet = new Set(quietList()), by = new Map();
    for (const [n, sp] of [...s.open]) {
      if (!amberedAt(sp) || sp.store.view || twinOf(n) || !(await signs(sp))) continue;
      const store = backing(sp), paths = (await store.list('join/').catch(() => [])).map((f) => f.path);
      for (const h of await hellosIn(store)) {
        if (h.id === ctx.device || h.person?.id !== ctx.person.id || !h.viewKnot || answerFor(paths, h.path) || quiet.has(h.path) || !fresh(h.path)) continue;
        const until = (helloAt(h.path) ?? now()) + ASK_MS;
        const x = by.get(h.id) ?? { id: h.id, label: h.label, key: h.key, viewKnot: h.viewKnot, code: await codeOf(h.viewKnot), until, at: [] };
        x.until = Math.max(x.until, until);
        x.at.push({ n, path: h.path }); by.set(h.id, x);
      }
    }
    return [...by.values(), ...await paperAdded()];
  }
  /** Devices the paper wrote in, still within their wait, as seen by a device of mine that signed before. → [{ paper: true, id, label, until, at: [{ n }] }] */
  async function paperAdded() {
    const by = new Map();
    for (const [n, sp] of [...s.open]) {
      const d = sp?.description, id = idOf(n), before = pinned(id);
      if (twinOf(n) || d?.by !== PAPER_LABEL || d.trusted !== true || !before?.[ctx.device]) continue;
      const since = await storedAt(sp);
      if (now() - since >= ASK_MS) continue;
      for (const x of d.signers.filter((y) => !before[y.id] && y.label !== PAPER_LABEL && y.label !== DOLPHIN_LABEL)) { // the paper's and the dolphin's own lines are no devices that came in
        const c = by.get(x.id) ?? { paper: true, id: x.id, label: x.label, key: x.key, code: x.viewKnot ? await codeOf(x.viewKnot) : '', until: since + ASK_MS, at: [] };
        c.at.push({ n }); by.set(x.id, c);
      }
    }
    return [...by.values()];
  }
  /** ↓ on such a card: no – a new version, waveletmarked by this device, without that device. → sharing points changed */
  async function objectPaper(x) {
    let n_ = 0;
    for (const { n } of x.at) {
      const sp = s.open.get(n), d = sp?.description;
      if (!d?.signers?.some((y) => y.id === x.id)) continue;
      const { text } = await newVersion({ store: backing(sp), signer: { ...(await signer()), label: ctx.person.label }, change: { signers: d.signers.filter((y) => y.id !== x.id) }, now: now(), time: timeLabel(now()) });
      sp.description = Object.assign(readDescription(text), { trusted: true }); stored.delete(sp); n_ += 1;
    }
    return n_;
  }
  /** ↑ on such a card: yes, it is mine – this device believes it from now on (its keys and notes count here at once). */
  function agreePaper(x) {
    for (const { n } of x.at) { const id = idOf(n), p = pinned(id); if (p) keep(PINNED, { ...kept(PINNED), [id]: { ...p, [x.id]: x.key } }); }
  }
  /** ↑ on the card: my keys of each of those sharing points as a line for that device, and its hello answered. → sharing points given */
  async function giveDevice(x) {
    const me = await signer();
    let given = 0;
    for (const { n, path } of x.at) {
      const sp = s.open.get(n), id = idOf(n), list = await kc(id);
      if (!sp?.store || !list.length) continue;
      const store = backing(sp);
      await giveKeys({ store, signer: me, keys: list.map((k) => ({ key: keyBytes(k.key), at: k.at })), devices: [{ id: x.id, viewKnot: x.viewKnot }], now: now() });
      await layDolphins(store, me, [{ id: x.id, viewKnot: x.viewKnot }]).catch((err) => console.warn('dolphin', err)); // 11.12.: one line more for each dolphin of my own – it joins them and opens what was ambered for them, here and at every other sharing point
      trust(x.key); // I said yes to this device with its code before me: a dolphin it hands on later is one of my own
      await helloBack({ store, helloPath: path, secret: 'keys', signer: me, now: now() }).catch(() => null); // answered: within from now on, so a renewal gives to it as well
      await addSigner(sp, store, me, x).catch((err) => console.warn('signer', err));
      given += 1;
    }
    return given;
  }
  /** The new device into sharing-point.sign as one more signer, the version waveletmarked by this device (signer.js newVersion). */
  async function addSigner(sp, store, me, x) {
    const d = sp.description;
    if (!x.key || !d?.signers || d.signers.some((y) => y.id === x.id)) return false;
    const signers = [...d.signers, { label: x.label, id: x.id, key: x.key, viewKnot: x.viewKnot }];
    const { text } = await newVersion({ store, signer: { ...me, label: ctx.person.label }, change: { signers }, now: now(), time: timeLabel(now()) });
    sp.description = Object.assign(readDescription(text), { trusted: true });
    return true;
  }
  /** ↓ on the card: not now – this device does not show those hellos again. */
  function quietDevice(x) { const q = kept(ASKS); keep(ASKS, [...new Set([...(Array.isArray(q) ? q : []), ...x.at.map((a) => a.path)])].slice(-500)); }

  /** Did this device give its key for n to any moon? */
  const given = (n) => Object.keys((kept(GIVEN) ?? {})[idOf(n)] ?? {}).length;

  /** What the card shows. → { ambered, closed (tidelines under a key I lack), locked, readable (wavelets, once counted) } */
  const marks = (n) => {
    const sp = s.open.get(n), id = idOf(n);
    return { ambered: amberedAt(sp), view: Boolean(amberedAt(sp) && sp.store.view), closed: amberedAt(sp) ? sp.store.closed : 0, locked: locked.has(id), readable: readable.get(id) ?? null };
  };

  return { on, look, lookAll, step, renew, paperAll, keyOf, marks, forMoons, given, withPaper, knows, markThere, askKeys, asked, giveDevice, quietDevice, objectPaper, agreePaper, codeOf, signs: (n) => signs(s.open.get(n)), dolphinHolder };
}
