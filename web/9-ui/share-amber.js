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
//            Never off: an ambered storage stays ambered (taking the key away would close its wavelets for good). A
//            readable copy = the card drawn onto another one, as before.
//            The signers a device accepts key notes from are those of the description it saw first, kept on the
//            device ('sign.signers'): a description changed later brings no key.
// Depends:   2-storage (amber-store, amber-beside, amber-keys, sharing-point, upkeep PAPER_ID), 1-model/amber.js,
//            8-join/join.js (answerFor), share-swarm.js (hellosIn)
// Test:      tests/gateway.test.mjs ("end to end at the surface …")
// Limits:    on = 1 key note (324 B per device, ≤ 200 devices looked up from the hellos) + 1 listing of amber/knot/ ·
//            look = 1 listing of amber/knot/ per storage, ≤ 40 storages, when the list loads and on → · with no paper
//            printed and no other device within, ONLY this device opens the storage: lost = unreadable for good
//            (on() returns holders and paper so the surface can say it) · renew = 1 note + 1 tideline with every path
//            (≈ 0.15 KB per wavelet) · a member's other device comes in with its own hello.

import { AmberedStore, keyId } from '../2-storage/amber-store.js';
import { keysOfText, textOfKeys } from '../2-storage/amber-beside.js';
import { KEYS, giveKeys, openKeys, renewKey } from '../2-storage/amber-keys.js';
import { signerKeys, readDescription } from '../2-storage/sharing-point.js';
import { newVersion } from '../2-storage/signer.js';
import { timeLabel, msOf } from '../1-model/time.js';
import { PAPER_ID } from '../2-storage/upkeep.js';
import { newKey, keyText, keyBytes, keyName } from '../1-model/amber.js';
import { giveToMoons, takeBackAll, MOONS } from '../8-join/key-for.js';
import { answerFor, sayHello, helloBack } from '../8-join/join.js';
import { hellosIn } from './share-swarm.js';
import { markKnot, PAPER_LABEL } from '../8-join/signers.js';

export const TIDELINES = 64; // more tidelines than this at a look: the signer's device makes one of them
const PINNED = 'sign.signers', GIVEN = 'sign.given'; // GIVEN: { storage id: { moon's view knot (26): name of the key given } } what this device gave to moons

/**
 * ctx: { s (entries, open), keychain, device, person } · keys(): deviceKeys · kept/keep: device-local records ·
 * reopen(n): open that sharing point again · twins(n): [n] other entries that are the same folder (a group's links) ·
 * describe(n): make its sharing-point.sign with this device as signer, → description or null.
 */
export function amberPart(ctx, { keys, kept, keep, reopen, twins = () => [], describe = async () => null, now = () => Date.now() }) {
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
   * The paper's mark knot as a signer of a sharing point I sign (08.12., 09.12.): paper password and my knowledge together
   * waveletmark a new version of sharing-point.sign – one more line `:sharing-point.n^(Papier)!(q_… z_…)`; a mark knot of an
   * earlier paper (or earlier knowledge) goes out. Without knowledge nothing is written: the paper alone only opens.
   * → true when a version was written
   */
  async function paperSign(sp, word, knowledge) {
    const d = sp?.description;
    if (!word || !knowledge || !d?.signers || sp.store.readOnly || sp.store.dropOnly || !(await signs(sp))) return false;
    const p = await markKnot(word, knowledge);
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
    await giveKeys({ store: sp.store, signer: me, keys: [{ key, at }], devices, paper: word, now: now() });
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
    const got = await openKeys({ store, signers, device: ctx.device, viewKnotPrivate: viewKnot.privateKey, paper: word ?? await paper() }).catch(() => null);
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

  /** Every open storage looked at once (when the list has loaded). → [n] that changed */
  async function lookAll() {
    const changed = [];
    for (const [n, sp] of [...s.open].slice(0, 40)) {
      if (!sp?.store || twinOf(n)) continue;
      const r = await look(n).catch(() => 'open');
      if (r === 'in' || r === 'more' || r === 'view') changed.push(n);
    }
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
    const made = await renewKey({ store, signer: me, signers, devices, paper: await paper(), now: now() });
    const all = [...(await kc(id)).map((k) => ({ key: k.key, at: k.at })), { key: keyText(made.key), at: made.at }];
    for (const x of [n, ...twins(n)]) { const i = idOf(x); if (i) { await keychain.set(keyId(i), textOfKeys(all)); await reopen(x); } }
    await s.open.get(n)?.store?.compact?.().catch(() => {}); // one tideline under the new key closes the keys before it
    return { state: 'renewed', holders: devices.length };
  }

  /** A new paper sheet (01.12.: the backup is an ambered sharing point, its key note holds the paper like every other):
   *  every storage I amber and sign gets one key note more – its keys for the paper `word`. The paper before keeps opening
   *  what it opened until renew(n). → number of storages */
  async function paperAll(word, knowledge = null) {
    let given = 0;
    for (const [n, sp] of s.open) {
      if (!amberedAt(sp) || sp.store.view || twinOf(n) || !(await signs(sp))) continue;
      const list = await kc(idOf(n));
      if (!list.length) continue;
      await giveKeys({ store: backing(sp), signer: await signer(), keys: list.map((k) => ({ key: k.key, at: k.at })), paper: word, now: now() }).then(() => given++, () => {});
    }
    if (knowledge) for (const [n, sp] of s.open) if (!twinOf(n) && !sp?.store?.view) await paperSign(sp, word, knowledge).catch(() => false); // every sharing point I sign: the new mark knot signs, the earlier one goes (08.12., 09.12.)
    return given;
  }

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
  async function withPaper(word, knowledge = null) {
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
      const got = await openKeys({ store, signers, paper: paperWord }).catch(() => null);
      if (!got?.keys.length) continue;
      const have = await kc(id), known = new Set(have.map((k) => k.key));
      await take(n, [...have.map((k) => ({ key: keyBytes(k.key), at: k.at })), ...got.keys.filter((k) => !known.has(keyText(k.key)))], signers);
      opened.push(n);
    }
    const kept = opened.length > 0 && !(await paper());
    if (kept) await keychain.set(PAPER_ID, paperWord); // from now on a renewed key gets a paper line again, and the sheet printed here keeps this password
    const added = [];
    if (knowledge) for (const [n, sp] of [...s.open]) if (!twinOf(n) && await byPaper(sp, paperWord, knowledge).catch(() => false)) added.push(n); // the view knot opened; with my knowledge the mark knot writes this phone in (09.12.)
    return { opened, kept, tried, added };
  }
  /**
   * The paper writes this device in (08.12., user: „das Papierpasswort … öffnet und … bestimmt, dass das das Gerät ist“):
   * where the paper is a signer and this device is none, a new version of sharing-point.sign waveletmarked by the paper names this
   * device with its view knot. It signs after ASK_MS (signs); my devices that signed before may say no meanwhile.
   * → true when a version was written
   */
  async function byPaper(sp, word, knowledge) {
    const d = sp?.description;
    if (!d?.signers || d.trusted !== true || sp.store.readOnly || sp.store.dropOnly) return false;
    const p = await markKnot(word, knowledge);
    if (!d.signers.some((x) => x.id === p.id && x.key === p.key) || d.signers.some((x) => x.id === ctx.device)) return false;
    const { markKnot: device, viewKnot } = await keys();
    const signers = [...d.signers, { label: ctx.person.label, id: ctx.device, key: device.public, viewKnot: viewKnot.public }];
    const { text } = await newVersion({ store: backing(sp), signer: { device: p.id, markKnot: { privateKey: p.privateKey, public: p.key }, label: PAPER_LABEL }, change: { signers }, now: now(), time: timeLabel(now()) });
    sp.description = Object.assign(readDescription(text), { trusted: true }); stored.delete(sp);
    return true;
  }

  /**
   * Is this my knowledge? (09.12., two things of mine for every widening: this phone + my knowledge.) The phone keeps the paper
   * password; with the knowledge typed now it makes the mark knot and finds it among the signers of a sharing point I sign.
   * → true · false (wrong) · null (nothing to check against yet: no paper here, or no mark knot written – the first sheet sets it)
   */
  const markLines = () => [...s.open].filter(([n]) => !twinOf(n)).flatMap(([, sp]) => (sp?.description?.signers ?? []).filter((x) => x.label === PAPER_LABEL));
  /** Is there a mark knot to check my knowledge against (a paper kept here, its mark knot a signer somewhere)? */
  const markThere = async () => Boolean((await paper()) && markLines().length);
  async function knows(knowledge) {
    const word = await paper();
    if (!word || !knowledge) return null;
    const lines = markLines();
    if (!lines.length) return null;
    const p = await markKnot(word, knowledge);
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
      for (const x of d.signers.filter((y) => !before[y.id] && y.label !== PAPER_LABEL)) {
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

  return { on, look, lookAll, step, renew, paperAll, keyOf, marks, forMoons, given, withPaper, knows, markThere, askKeys, asked, giveDevice, quietDevice, objectPaper, agreePaper, codeOf, signs: (n) => signs(s.open.get(n)) };
}
