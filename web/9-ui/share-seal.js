// share-seal.js — end to end at the surface (28.11., user: "Binde Ende zu Ende von auswählbaren Speichern vollständig
//            in UI ein"): every storage one can choose in the sharing menu is switched on, opened and kept sealed
//            with the gestures the tile already has.
//
// Purpose:   the mechanics lie in 2-storage (sealed-store, sealed-beside, sealed-keys); this file says who does what
//            and when:
//              on(n)     double tap on a storage I sign and may write: MY key is made on this device and laid into
//                        the storage as a key note for · this device · the paper, once the sheet is printed · my
//                        other devices that are within there (their hello was answered, the same person). Nobody
//                        else (28.11., user: groups are individual – I see who is in a group and give my files to a
//                        choice of them, as everyone does): what another person may see, I give her singly
//                        (share-views.js). From then on this device writes sealed there; what lay there readable
//                        is sealed in steps (step).
//              look(n)   any device, when the list loads and on → : key notes in a storage I hold no key for are
//                        opened (this device's pickup key, or the paper) – it is sealed from then on, by itself.
//                        A view someone gave this device there (share-views.js): opened as her view – this device
//                        reads exactly what that person shows it ('view').
//                        Notes there but none for me = 'locked' (the tile says so; hello again brings my line).
//                        Sealed already: runs under a key I do not hold = a renewal arrived, taken the same way.
//              step(n)   the device that signs: ≤ 20 readable files more sealed; more than RUNS runs = one run
//              renew(n)  the signer renews a group (↑ on the own folder): a new key for everyone within NOW, then
//                        one run under it – whoever left keeps what she opened and reads nothing new
//              keyOf(n)  the newest key: it travels in the hello back of whoever comes in (8-join/group.js)
//              withPaper(word)  the paper password pasted on a device that has none (01.12., user: „Baue das Einfügen
//                        Papier-Passwort“): every sharing point whose key note has a paper line opens with it (≈ 0.2 s
//                        per line, on purpose) – a new phone after the old one is gone, or a second one without it.
//                        Opens nothing = nothing kept (a typo, an old paper). Opens = this device keeps it as its paper
//                        password, unless it has one of its own (a newer sheet printed here): then only the keys come.
//              forMoons(n, moons, on)  sealed AND consented (30.11., user: „das Gerät gibt den Schlüssel an den moon,
//                        atlas öffnet ihn“): my newest key for a storage I sign, sealed for every moon the tide's
//                        description names, as one more line of my key note (8-join/key-for.js, 01.12.); on = false: consent taken back, what this device gave
//                        there is removed. Asked after every load, so a moon named later gets it then, and a key
//                        renewed since replaces the one given.
//              paperAll  a new paper sheet: one key note more in every storage I seal and sign (the backups too:
//                        a backup is a sealed sharing point, 01.12.)
//            Never off: a sealed storage stays sealed (taking the key away would close its files for good). A
//            readable copy = the tile drawn onto another one, as before.
//            The signers a device accepts key notes from are those of the description it saw first, kept on the
//            device ('sign.signers'): a description changed later brings no key.
// Depends:   2-storage (sealed-store, sealed-beside, sealed-keys, sharing-point, upkeep PAPER_ID), 1-model/sealed.js,
//            8-join/join.js (answerFor), share-swarm.js (hellosIn)
// Test:      tests/gateway.test.mjs ("end to end at the surface …")
// Limits:    on = 1 key note (324 B per device, ≤ 200 devices looked up from the hellos) + 1 listing of e2e/key/ ·
//            look = 1 listing of e2e/key/ per storage, ≤ 40 storages, when the list loads and on → · with no paper
//            printed and no other device within, ONLY this device opens the storage: lost = unreadable for good
//            (on() returns holders and paper so the surface can say it) · renew = 1 note + 1 run with every path
//            (≈ 0.15 KB per file) · a member's other device comes in with its own hello.

import { SealedStore, keyId } from '../2-storage/sealed-store.js';
import { keysOfText, textOfKeys } from '../2-storage/sealed-beside.js';
import { KEYS, giveKeys, openKeys, renewKey } from '../2-storage/sealed-keys.js';
import { signerKeys } from '../2-storage/sharing-point.js';
import { PAPER_ID } from '../2-storage/upkeep.js';
import { newKey, keyText, keyBytes, keyName } from '../1-model/sealed.js';
import { giveToMoons, takeBackAll, MOONS } from '../8-join/key-for.js';
import { answerFor, sayHello, helloBack } from '../8-join/join.js';
import { hellosIn } from './share-swarm.js';

export const RUNS = 64; // more runs than this at a look: the signer's device makes one of them
const PINNED = 'sign.signers', GIVEN = 'sign.given'; // GIVEN: { storage id: { moon's pickup key (26): name of the key given } } what this device gave to moons

/**
 * ctx: { s (entries, open), keychain, device, person } · keys(): deviceKeys · kept/keep: device-local records ·
 * reopen(n): open that sharing point again · twins(n): [n] other entries that are the same folder (a group's links) ·
 * describe(n): make its sharing-point.sign with this device as signer, → description or null.
 */
export function sealPart(ctx, { keys, kept, keep, reopen, twins = () => [], describe = async () => null, now = () => Date.now() }) {
  const { s, keychain } = ctx;
  const locked = new Set(), readable = new Map(); // ids: key notes there, none for me · id → readable files left
  const sealedAt = (sp) => sp?.store instanceof SealedStore;
  const backing = (sp) => (sealedAt(sp) ? sp.store.store : sp.store);
  const idOf = (n) => s.entries[n - 1]?.id ?? null;
  const pinned = (id) => kept(PINNED)?.[id] ?? null;
  const pin = (id, signers) => { if (!pinned(id)) keep(PINNED, { ...kept(PINNED), [id]: signers }); };
  const kc = async (id) => keysOfText(await Promise.resolve(keychain.get(keyId(id))).catch(() => null)) ?? [];
  const signer = async () => ({ device: ctx.device, person: ctx.person, deviceKey: (await keys()).device });
  const paper = async () => { const word = await Promise.resolve(keychain.get(PAPER_ID)).catch(() => null); return typeof word === 'string' && word ? word : null; };

  /** Is this device a signer of that sharing point, by its description (sealed by a signer)? */
  async function signs(sp) {
    const d = sp?.description, mine = (await keys()).device.public;
    return Boolean(d?.trusted === true && d.signers.some((x) => x.id === ctx.device && x.key === mine));
  }
  /** The devices within: their hello has an answer. person: only this person's. → [{ id, pickup }] without this device, each once */
  async function within(store, person = null) {
    const paths = (await store.list('join/').catch(() => [])).map((f) => f.path);
    const seen = new Set([ctx.device]), out = [];
    for (const h of await hellosIn(store)) {
      if (!h.pickup || seen.has(h.id) || !answerFor(paths, h.path) || (person && h.person?.id !== person)) continue;
      seen.add(h.id); out.push({ id: h.id, pickup: h.pickup });
    }
    return out.slice(0, 200);
  }
  /** Keep keys for n and its twins, pin the signers, open them again. keys: [{ key (bytes), at }] */
  async function take(n, list, signers) {
    const text = textOfKeys(list.map((k) => ({ key: keyText(k.key), at: k.at })));
    for (const x of [n, ...twins(n)]) { const id = idOf(x); if (!id) continue; await keychain.set(keyId(id), text); if (signers) pin(id, signers); locked.delete(id); await reopen(x); }
  }

  /** Double tap → { state: 'on', holders, paper, left } | { state: 'in' | 'sealed' | 'locked' | 'no' } */
  async function on(n) {
    let sp = s.open.get(n);
    if (!sp?.store) return { state: 'no' };
    if (sealedAt(sp)) return { state: 'sealed' };
    if (sp.store.dropOnly) return { state: 'no' };
    if ((await sp.store.list(KEYS).catch(() => [])).length) return { state: await look(n) }; // sealed by someone already: take my line, never a second first key
    if (sp.store.readOnly) return { state: 'no' };
    if (!sp.description) { const made = await describe(n).catch(() => null); if (made) { sp.description = made; sp = s.open.get(n); } }
    if (!(await signs(sp))) return { state: 'no' };
    const me = await signer(), { pickup } = await keys(), word = await paper();
    const devices = [{ id: ctx.device, pickup: pickup.public }, ...await within(sp.store, ctx.person.id)]; // mine only: others are given singly
    const key = newKey(), at = Math.floor(now() / 1000) * 1000;
    await giveKeys({ store: sp.store, signer: me, keys: [{ key, at }], devices, paper: word, now: now() });
    await take(n, [{ key, at }], signerKeys(sp.description));
    const first = await step(n).catch(() => null);
    return { state: 'on', holders: devices.length, paper: Boolean(word), left: first?.left ?? 0 };
  }

  /** Key notes for me in n? word: a paper password at hand (from the clipboard: a backup of a lost device) besides the kept one.
   *  → 'in' (sealed from now on) | 'more' (a renewal taken) | 'view' (someone shows me her files there) | 'sealed' | 'locked' | 'open' */
  async function look(n, { word = null } = {}) {
    const sp = s.open.get(n), id = idOf(n);
    if (!sp?.store || !id || sp.store.dropOnly) return 'open';
    const was = sealedAt(sp), store = backing(sp);
    if (was) { await sp.store.load().catch(() => {}); if (!sp.store.closed) return 'sealed'; }
    else if (!(await store.list(KEYS).catch(() => [])).length) return 'open';
    const signers = pinned(id) ?? (sp.description?.trusted === true ? signerKeys(sp.description) : null);
    if (!signers) { locked.add(id); return 'locked'; } // notes, but nobody this device can check them against
    const { pickup } = await keys();
    const got = await openKeys({ store, signers, device: ctx.device, pickupKey: pickup.privateKey, paper: word ?? await paper() }).catch(() => null);
    const have = new Set((await kc(id)).map((k) => k.key)), fresh = (got?.keys ?? []).filter((k) => !have.has(keyText(k.key)));
    const views = (got?.views ?? []).filter((v) => v.by !== ctx.device && !have.has(keyText(v.key))); // shown to me by someone else
    if (!got?.keys.length && views.length && (!was || sp.store.view)) { // her view: I read what she shows me, nothing else
      const all = [...(await kc(id)), ...views.map((v) => ({ key: keyText(v.key), at: v.at }))];
      for (const x of [n, ...twins(n)]) { const i = idOf(x); if (!i) continue; await keychain.set(keyId(i), textOfKeys(all, { view: true })); pin(i, signers); locked.delete(i); await reopen(x); }
      return 'view';
    }
    if (!got?.keys.length || (was && !fresh.length)) { if (!was) locked.add(id); return was ? 'sealed' : 'locked'; }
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

  /** The signer's device keeps it small: readable files sealed, many runs made one. → { sealed, left } | null */
  async function step(n) {
    const sp = s.open.get(n), id = idOf(n);
    if (!sealedAt(sp) || sp.store.view || sp.store.readOnly || sp.store.dropOnly || !sp.store.sealEarlier) return null;
    if (!(await signs(sp))) { readable.set(id, (await sp.store.earlier().catch(() => [])).length); return null; }
    const r = await sp.store.sealEarlier();
    readable.set(id, r.left);
    if (sp.store.runs.size > RUNS) await sp.store.compact().catch(() => {});
    return r;
  }

  /** Signer: a new key for my devices within now (a device of mine was lost; the views I gave stay as they are). → { state: 'renewed', holders } | { state: 'no' } */
  async function renew(n) {
    const sp = s.open.get(n), id = idOf(n);
    if (!sealedAt(sp) || sp.store.view || !(await signs(sp))) return { state: 'no' };
    const store = backing(sp), me = await signer(), { pickup } = await keys();
    const signers = pinned(id) ?? signerKeys(sp.description);
    const devices = [{ id: ctx.device, pickup: pickup.public }, ...await within(store, ctx.person.id)];
    const made = await renewKey({ store, signer: me, signers, devices, paper: await paper(), now: now() });
    const all = [...(await kc(id)).map((k) => ({ key: k.key, at: k.at })), { key: keyText(made.key), at: made.at }];
    for (const x of [n, ...twins(n)]) { const i = idOf(x); if (i) { await keychain.set(keyId(i), textOfKeys(all)); await reopen(x); } }
    await s.open.get(n)?.store?.compact?.().catch(() => {}); // one run under the new key closes the keys before it
    return { state: 'renewed', holders: devices.length };
  }

  /** A new paper sheet (01.12.: the backup is a sealed sharing point, its key note holds the paper like every other):
   *  every storage I seal and sign gets one key note more – its keys for the paper `word`. The paper before keeps opening
   *  what it opened until renew(n). → number of storages */
  async function paperAll(word) {
    let given = 0;
    for (const [n, sp] of s.open) {
      if (!sealedAt(sp) || sp.store.view || twinOf(n) || !(await signs(sp))) continue;
      const list = await kc(idOf(n));
      if (!list.length) continue;
      await giveKeys({ store: backing(sp), signer: await signer(), keys: list.map((k) => ({ key: k.key, at: k.at })), paper: word, now: now() }).then(() => given++, () => {});
    }
    return given;
  }

  /** The newest key of n (32 bytes) or null: for the hello back of whoever comes in. */
  async function keyOf(n) {
    const list = await kc(idOf(n));
    return list.length ? keyBytes(list.reduce((a, b) => (b.at > a.at ? b : a)).key) : null;
  }

  /** → { wrote, moons, more } | null (not sealed here, a view, not mine to give, or no key of mine) */
  async function forMoons(n, moons = [], on = true) {
    const sp = s.open.get(n), id = idOf(n);
    if (!id || !sealedAt(sp) || sp.store.view || !(await signs(sp))) return null; // only my own key for what I sign: a member gives views, never a group's view all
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
  async function withPaper(word) {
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
    return { opened, kept, tried };
  }

  // ---------- device to device (05.12., user: „sollte direkt von Gerät zu Gerät sein“) ----------
  // A new device of mine finds key notes and none for it ('locked'): it says hello into that sharing point (no takes,
  // target "keys"). A device of mine that signs there sees that hello as a card that waits, with a short check code
  // that the new device shows too; ↑ = my keys go to it as one more line of my key note, and the hello is answered,
  // so every later renewal gives to it by itself (within). ↓ = not now (this device remembers it).
  const ASKS = 'sign.asks.quiet';
  /** The check code of a device's pickup key: 4 characters, the same on both devices (Crockford Base32 of SHA-256, 20 bits). */
  async function codeOf(pickup) {
    const h = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(String(pickup))));
    const A = '0123456789ABCDEFGHJKMNPQRSTVWXYZ', bits = (h[0] << 12) | (h[1] << 4) | (h[2] >> 4);
    return [15, 10, 5, 0].map((sh) => A[(bits >> sh) & 31]).join('');
  }
  /** New device: a hello into every sharing point that keeps notes but none for me. → [{ n, code }] */
  async function askKeys() {
    const out = [], { device, pickup } = await keys(), code = await codeOf(pickup.public);
    for (const [n, sp] of [...s.open]) {
      const id = idOf(n);
      if (!locked.has(id) || !sp?.store || sp.store.dropOnly || sp.store.readOnly || twinOf(n)) continue;
      const store = backing(sp);
      if ((await hellosIn(store)).some((h) => h.id === ctx.device)) { out.push({ n, code }); continue; } // asked already
      await sayHello({ store, device: { id: ctx.device, label: ctx.person.label, key: device.public }, deviceKey: device, person: ctx.person, target: 'keys', pickup: pickup.public, now: now() }).catch(() => null);
      out.push({ n, code });
    }
    return out;
  }
  /** A device of mine that signs: my other devices asking for my keys. → [{ id, label, pickup, code, at: [{ n, path }] }] */
  async function asked() {
    const quietList = () => { const q = kept(ASKS); return Array.isArray(q) ? q : []; };
    const quiet = new Set(quietList()), by = new Map();
    for (const [n, sp] of [...s.open]) {
      if (!sealedAt(sp) || sp.store.view || twinOf(n) || !(await signs(sp))) continue;
      const store = backing(sp), paths = (await store.list('join/').catch(() => [])).map((f) => f.path);
      for (const h of await hellosIn(store)) {
        if (h.id === ctx.device || h.person?.id !== ctx.person.id || !h.pickup || answerFor(paths, h.path) || quiet.has(h.path)) continue;
        const x = by.get(h.id) ?? { id: h.id, label: h.label, pickup: h.pickup, code: await codeOf(h.pickup), at: [] };
        x.at.push({ n, path: h.path }); by.set(h.id, x);
      }
    }
    return [...by.values()];
  }
  /** ↑ on the card: my keys of each of those sharing points as a line for that device, and its hello answered. → sharing points given */
  async function giveDevice(x) {
    const me = await signer();
    let given = 0;
    for (const { n, path } of x.at) {
      const sp = s.open.get(n), id = idOf(n), list = await kc(id);
      if (!sp?.store || !list.length) continue;
      const store = backing(sp);
      await giveKeys({ store, signer: me, keys: list.map((k) => ({ key: keyBytes(k.key), at: k.at })), devices: [{ id: x.id, pickup: x.pickup }], now: now() });
      await helloBack({ store, helloPath: path, secret: 'keys', signer: me, now: now() }).catch(() => null); // answered: within from now on, so a renewal gives to it as well
      given += 1;
    }
    return given;
  }
  /** ↓ on the card: not now – this device does not show those hellos again. */
  function quietDevice(x) { const q = kept(ASKS); keep(ASKS, [...new Set([...(Array.isArray(q) ? q : []), ...x.at.map((a) => a.path)])].slice(-500)); }

  /** Did this device give its key for n to any moon? */
  const given = (n) => Object.keys((kept(GIVEN) ?? {})[idOf(n)] ?? {}).length;

  /** What the tile shows. → { sealed, closed (runs under a key I lack), locked, readable (files, once counted) } */
  const marks = (n) => {
    const sp = s.open.get(n), id = idOf(n);
    return { sealed: sealedAt(sp), view: Boolean(sealedAt(sp) && sp.store.view), closed: sealedAt(sp) ? sp.store.closed : 0, locked: locked.has(id), readable: readable.get(id) ?? null };
  };

  return { on, look, lookAll, step, renew, paperAll, keyOf, marks, forMoons, given, withPaper, askKeys, asked, giveDevice, quietDevice, codeOf, signs: (n) => signs(s.open.get(n)) };
}
