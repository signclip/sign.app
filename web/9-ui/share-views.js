// share-views.js — what each person may see of my wavelets (28.11., user: "Gruppen sind individuell – ich sehe, wer in
//            der Gruppe ist, und gebe einer Auswahl daraus meine Dateien frei; jemand anders gibt eine Auswahl an
//            Dateien einer Auswahl von Leuten frei, auch Leuten aus anderen Gruppen").
//
// Purpose:   my storage is ambered with MY key (share-amber.js: my devices and the paper hold it, nobody else). For every
//            person I give to, one view of her own (2-storage/amber-keys.js giveView, amber-store.js view):
//              amber/knot/…            a key note: her view, ambered for each of her devices (and this one, to count)
//              amber/tideline/…     tidelines that name my wavelets once more – the same ambered bytes, the same wavelet keys;
//                                   nothing ambered again but the tideline (≈ 0.3 KB per wavelet named)
//            She reads exactly what her view names, from my storage (her device needs to reach it: the grant
//            of "always", share-give.js). Another person sees nothing of it, nor that it exists.
//              give(person, { paths, always })  name these wavelets for her; always = from now on every new wavelet too
//                                               (the ambered store's `also`)
//              hide(person)                     her view taken back: its tidelines go, she finds nothing listed any more;
//                                               what she opened she keeps
//              seen()                           per person: how many wavelets, always or not – what the surface shows
//            A group is only where I see people (and they see me); whom I give to is mine to choose, person by
//            person, from any group. A person = her person id; her devices = every hello card with that id.
// Depends:   2-storage (amber-store, amber-keys), 1-model/amber.js
// Test:      tests/e2e-on.test.mjs ("what each may see …")
// Limits:    one view per person and storage · a note = 324 B per device of hers (+ 1 for this device) · naming a wavelet
//            for a person = 1 tideline ≈ 0.3 KB (always: every new wavelet one tideline more per person: 20 persons ≈ 6 KB per
//            take) · ≤ 200 persons per storage (kept on this device, 'sign.views') · a device of hers that comes
//            later gets no line: give her view again (hide + give) · removing a wavelet from my storage removes it from
//            the views of always-persons; from the others only the tideline's name stays (its bytes are gone).

import { AmberedStore, keyId } from '../2-storage/amber-store.js';
import { giveView } from '../2-storage/amber-keys.js';
import { newKey, keyText } from '../1-model/amber.js';

export const MOST = 200;
const KEPT = 'sign.views';

/**
 * ctx: { s (entries, open), keychain, device, person } · keys(): deviceKeys · kept/keep: device-local records ·
 * own(): n of my own ambered storage, or null (may be async).
 */
export function viewsPart(ctx, { keys, kept, keep, own, now = () => Date.now() }) {
  const { s, keychain } = ctx;
  const open = new Map(); // key id → its view store, loaded
  const idOf = (n) => s.entries[n - 1]?.id ?? null;
  const all = () => { const v = kept(KEPT); return v && typeof v === 'object' && !Array.isArray(v) ? v : {}; };
  const recordsOf = (id) => all()[id] ?? {};
  const save = (id, records) => keep(KEPT, { ...all(), [id]: Object.fromEntries(Object.entries(records).sort((a, b) => a[1].at - b[1].at).slice(-MOST)) });
  const kid = (id, person) => `${keyId(id)}.view.${person}`;
  const mine = async () => { const n = await own(); const sp = n ? s.open.get(n) : null; return sp?.store instanceof AmberedStore && !sp.store.view ? { n, sp, id: idOf(n) } : null; };

  async function viewOf(id, sp, person) {
    const k = kid(id, person);
    if (open.has(k)) return open.get(k);
    const text = await Promise.resolve(keychain.get(k)).catch(() => null);
    if (typeof text !== 'string' || !/^[0-9A-Z]{52}$/.test(text)) return null;
    const v = await new AmberedStore({ store: sp.store.store, keys: [{ key: text, at: recordsOf(id)[person]?.at ?? 0 }], view: true, name: `${sp.entry.label} · ${person}` }).load();
    open.set(k, v);
    return v;
  }
  /** The views of everyone who gets every new file: on my store, so whatever it writes is named for them too. */
  async function applyAlso() {
    const m = await mine();
    if (!m) return;
    const views = [];
    for (const [person, r] of Object.entries(recordsOf(m.id))) if (r.always) { const v = await viewOf(m.id, m.sp, person); if (v) views.push(v); }
    m.sp.store.also = views;
  }

  /**
   * person: { id (her person id), label, devices: [{ id (q_), viewKnot }] } · paths: wavelets of my storage · always: true |
   * false | null (unchanged). → { state: 'given', wavelets, always } | { state: 'no-amber' | 'no-devices' }
   */
  async function give(person, { paths = [], always = null } = {}) {
    const m = await mine();
    if (!m) return { state: 'no-amber' };
    let v = await viewOf(m.id, m.sp, person.id);
    const records = recordsOf(m.id);
    if (!v) {
      const devices = (person.devices ?? []).filter((d) => d?.id && d.viewKnot);
      if (!devices.length) return { state: 'no-devices' };
      const k = await keys(), key = newKey();
      const made = await giveView({ store: m.sp.store.store, signer: { device: ctx.device, person: ctx.person, markKnot: k.markKnot }, view: key,
        holders: [...devices, { id: ctx.device, viewKnot: k.viewKnot.public }], now: now() });
      await keychain.set(kid(m.id, person.id), keyText(key));
      records[person.id] = { label: person.label, devices: devices.map((d) => d.id), always: false, at: made.at };
      save(m.id, records);
      v = await viewOf(m.id, m.sp, person.id);
    }
    await m.sp.store.ready();
    const add = paths.filter((p) => m.sp.store.files.has(p) && !v.files.has(p)).map((p) => { const f = m.sp.store.files.get(p); return [p, f.blob, keyText(f.key), f.size]; });
    if (add.length) await v.tideline({ add });
    if (always != null) { records[person.id] = { ...records[person.id], always: Boolean(always) }; save(m.id, records); await applyAlso(); }
    return { state: 'given', files: v.files.size, always: Boolean(recordsOf(m.id)[person.id]?.always) };
  }

  /** Her view taken back. → 'hidden' | 'none' */
  async function hide(personId) {
    const m = await mine();
    if (!m) return 'none';
    const v = await viewOf(m.id, m.sp, personId);
    if (v) await v.forget().catch(() => {});
    open.delete(kid(m.id, personId));
    await keychain.set(kid(m.id, personId), '');
    const { [personId]: _gone, ...rest } = recordsOf(m.id);
    save(m.id, rest);
    await applyAlso();
    return v ? 'hidden' : 'none';
  }

  /** Who sees what of my storage. → Map(person id → { label, wavelets, always }) */
  async function seen() {
    const m = await mine(), out = new Map();
    if (!m) return out;
    for (const [person, r] of Object.entries(recordsOf(m.id))) {
      const v = await viewOf(m.id, m.sp, person).catch(() => null);
      if (v) { await v.load().catch(() => {}); out.set(person, { label: r.label, files: v.files.size, always: Boolean(r.always) }); }
    }
    return out;
  }

  return { give, hide, seen, applyAlso, ambered: async () => Boolean(await mine()) };
}

/** Her devices among the cards I know (every hello read in an open group): one person, several devices. */
export const personOf = (cards, card) => {
  const id = card?.person?.id ?? card?.id;
  const devices = cards.filter((c) => (c.person?.id ?? c.id) === id).map((c) => ({ id: c.id, viewKnot: c.viewKnot }));
  return { id, label: card?.person?.label ?? card?.label ?? '', devices: devices.length ? devices : [{ id: card.id, viewKnot: card.viewKnot }] };
};

