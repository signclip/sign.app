// share-contacts.js — my contacts in the sharing menu: kept in this device's LocalStorage, their groups to click
//            through, a birthday entered, all of them out again as .vcf (29.11., user: "Bilder behalten, Gruppen und
//            Geburtstage können direkt durchklickt, mit den groups angelegt genommen werden · Geburtstag kann
//            eingetragen werden · mehrere können einen Namen haben · nehme die Exportbeschränkungen weg · wie kann ich
//            aus der App exportieren"). What a contact is: connections.js.
//
// Purpose:   where they lie (LocalStorage of this device, one folder per person, never in a sharing point – only my
//            own ambered backup takes it along, as it takes everything of the device):
//              connections/<person>/connections.<ms>.json everything: contacts, groups, birthdays, connections put to
//                                                           someone by hand – the newest wavelet counts (a wavelet is never
//                                                           written over: the new one first, then the old one goes)
//              connections/<person>/pictures/<hash>.jpg   each picture once, named by its content
//            Until 29.11. they lay in the browser's own storage ('sign.connections', 5 MB): read once, moved, removed.
//            On the surface, where the cards are (the same drawing as a group's swarm, swarm-view.js):
//              card with the people icon        my contacts – a tap opens their groups · faint while there are none:
//                                               a tap opens the empty view: my bubble alone, a note; my bubble
//                                               tapped opens the phone's wavelet chooser for a .vcf (01.12.: not at once)
//              the groups                       one bubble per group of the contacts app, with how many are in it;
//                                               the cake bubble = everyone with a birthday, the next one first
//              a group tapped                   its people round me: her picture, else her name, the ring of her
//                                               connections · the bubble with the number = the next ones (on round)
//              her bubble tapped                her name and birthday in the line below
//              swiped towards an icon           that app opens at her · from my bubble: everyone in the group
//              + carried onto her bubble        a date written as context or copied (17.5.1990 · 17.5.) = her
//                                               birthday · a number, a mail address, a link = her connection
//              ↑ on the row below, save, an app  the open group (in the groups: all of them) out as one .vcf wavelet –
//                                               3.0, with pictures, groups and birthdays, for any contacts app
//              my bubble in the groups tapped   another .vcf from the wavelet chooser
//              tap beside, back                 one step up: people → groups → cards
// Depends:   browser; connections.js, 1-model/vcard.js, swarm-view.js (swarmLayout, for how many fit), pocket.js (what lay there until 29.11.)
// Test:      the contacts in tests/ui.test.mjs ("contacts …"); this wavelet needs a browser.
// Limits:    no count is cut · everything is read at the start and written anew on every change (10,000 contacts
//            without pictures ≈ 3.3 MB JSON, measured: put in 0.17 s, found by name in < 1 ms) · a picture is read when
//            its bubble is first drawn and kept as a link of this page while it is open · a page shows as many as fit
//            (phone upright ≈ 40, tablet 48) · export: a group of 10,000 with pictures is one wavelet of tens of MB,
//            built in memory – not tried on a phone.

import { readCards, writeCards } from '../1-model/vcard.js';
import { peopleFromRow } from '../1-model/people-import.js';
import { putContacts, groupsOf, inGroup, contacts, toCard, put, read as readConnection, bornOf, bornText, daysToBirthday, KEPT } from './connections.js';
import { swarmLayout } from './swarm-view.js';
import { pocket } from '../2-storage/pocket.js';

const enc = new TextEncoder(), dec = new TextDecoder();
export const BORN = '\u0001born'; // the birthdays: a group of its own, first among the groups
export const FEW = 12; // up to this many in a group, everyone shows the ring of her connections
const EXT = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/gif': 'gif', 'image/webp': 'webp' };
const hex = async (bytes) => [...new Uint8Array(await globalThis.crypto.subtle.digest('SHA-256', bytes))].slice(0, 12).map((b) => b.toString(16).padStart(2, '0')).join('');
const fileName = (label) => `${String(label || 'contacts').replace(/[\\/:*?"<>|\u0000-\u001f]+/g, ' ').trim().slice(0, 80) || 'contacts'}.vcf`;

export function contactsPart(ctx, { own, person, words = () => [], row = () => '', clipboard = async () => '', say = () => {}, t = (k, v) => `${v?.n ?? ''} ${k}`, size = () => ({ w: globalThis.innerWidth ?? 390, h: globalThis.innerHeight ?? 844 }) }) {
  const folder = `connections/${person.id}/`;
  let all = {}, writing = Promise.resolve(), ready = null;
  const urls = new Map(); // picture path → object URL (this page only)
  const st = { open: false, group: null, from: 0, focus: null };

  /** The newest wavelet of this person, else what lay in pocket until 29.11. */
  async function load() {
    const wavelets = (await own.list(folder).catch(() => [])).map((f) => f.path).filter((p) => /\/connections\.\d+\.json$/.test(p)).sort((a, b) => Number(b.match(/(\d+)\.json$/)[1]) - Number(a.match(/(\d+)\.json$/)[1]));
    for (const path of wavelets) { try { all = JSON.parse(dec.decode(await own.read(path))); return all; } catch { /* half written: the one before */ } }
    const old = pocket.json(KEPT, null); // until 29.11. in pocket
    if (old && typeof old === 'object' && Object.keys(old).length) { all = old; await save(old); pocket.remove(KEPT); }
    return all;
  }
  const loaded = () => (ready ??= load().then(() => { ctx.draw?.(); }, () => {}));

  /** Kept: at once in memory, then on the disk – a new wavelet, then the older ones go. */
  function save(next) {
    all = next;
    const bytes = enc.encode(JSON.stringify(next)), path = `${folder}connections.${Date.now()}.json`;
    writing = writing.then(async () => {
      await own.write(path, bytes);
      for (const f of await own.list(folder).catch(() => [])) if (/\/connections\.\d+\.json$/.test(f.path) && f.path !== path) await own.remove(f.path).catch(() => {});
    }).catch(() => {});
    return writing;
  }

  /** A contacts app's export came in. name: the wavelet's name (a card in no group belongs to the group called like it). → how many */
  async function take(text, { name = '' } = {}) {
    await loaded();
    const group = String(name).replace(/\.(vcf|vcard)$/i, '').trim() || null;
    const r = putContacts(all, readCards(text), Date.now(), { group });
    const next = r.all;
    for (const p of r.pictures) { // each picture once, by its content; the newest first
      const path = `${folder}pictures/${await hex(p.bytes)}.${EXT[p.mime] ?? 'bin'}`;
      await own.write(path, p.bytes).catch(() => {}); // there already: the same bytes
      const c = next[p.key];
      if (c && !(c.pictures ?? []).includes(path)) next[p.key] = { ...c, pictures: [path, ...(c.pictures ?? [])] };
    }
    await save(next);
    ctx.draw?.();
    return r.came;
  }

  // ---------- the view ----------
  const people = () => (st.group === BORN ? contacts(all).filter((c) => c.born).sort((a, b) => daysToBirthday(a.born) - daysToBirthday(b.born) || a.label.localeCompare(b.label)) : inGroup(all, st.group));
  const groups = () => { const g = groupsOf(all), born = contacts(all).filter((c) => c.born).length; return [...(born ? [{ label: BORN, n: born }] : []), ...g]; };
  /** How many contacts there are (the card shows it; 0 = a faint card, a tap chooses a .vcf). */
  const count = () => contacts(all).length;
  /** The phone's wavelet chooser (also in the APK, which takes no share yet): one or more .vcf in. → how many contacts */
  function pick() {
    const doc = globalThis.document;
    if (!doc) return Promise.resolve(0);
    const input = Object.assign(doc.createElement('input'), { type: 'file', accept: '.vcf,.vcard,text/vcard,text/x-vcard,text/directory', multiple: true });
    return new Promise((done) => {
      input.onchange = async () => {
        let n = 0;
        for (const f of input.files ?? []) n += await take(await f.text(), { name: f.name }).catch(() => 0);
        say(t('connections.contacts', { n }));
        done(n);
      };
      input.click();
    });
  }
  const picture = (path) => {
    if (!path) return null;
    if (urls.has(path)) return urls.get(path);
    urls.set(path, null);
    (own.blob ? own.blob(path) : own.read(path).then((b) => new Blob([b]))).then((blob) => { urls.set(path, URL.createObjectURL(blob)); ctx.draw?.(); }, () => {});
    return null;
  };
  /** The model swarm-view.js draws: me in the middle, round me the groups or the people of one (from st.from on, on round). */
  function view() {
    if (!st.open) return null;
    const within = new Map([['me', { id: 'me', label: person.label ?? '', depth: 0, by: [], at: 0 }]]);
    const ways = new Map(), pics = new Map(), sees = new Map();
    if (st.group == null) {
      for (const [i, g] of groups().entries()) { within.set(`g:${g.label}`, { id: `g:${g.label}`, label: g.label === BORN ? '' : g.label, depth: 1, by: ['me'], at: i + 1 }); sees.set(`g:${g.label}`, g.n); if (g.label === BORN) pics.set(`g:${g.label}`, { icon: CAKE }); }
    } else {
      const list = people(), from = list.length ? st.from % list.length : 0, few = list.length <= FEW;
      const ringOf = []; // rings round me, each 6 more than the one inside: 6, 12, 18 … – who lies further out hangs on someone of the ring before, so the rings stay round
      for (const [i, c] of [...list.slice(from), ...list.slice(0, from)].entries()) {
        let ring = 0, start = 0;
        while (i >= start + 6 * (ring + 1)) { start += 6 * (ring + 1); ring++; }
        const inner = ring ? ringOf[ring - 1] : null;
        (ringOf[ring] ??= []).push(c.key);
        within.set(c.key, { id: c.key, label: c.label, depth: ring + 1, by: [inner ? inner[Math.floor(((i - start) * inner.length) / (6 * (ring + 1)))] : 'me'], at: i + 1 });
        if (c.kinds.length && (few || st.focus === c.key)) ways.set(c.key, c.kinds); // the ring of her connections: on everyone while few are shown, else on the one tapped (the directions are the same for everyone)
        const url = picture(c.pictures[0]);
        if (url) pics.set(c.key, { url });
        if (st.group === BORN) sees.set(c.key, daysToBirthday(c.born));
      }
      const mine = [...new Set(list.flatMap((c) => c.kinds))].filter((k) => k === 'mail' || k === 'text');
      if (mine.length) ways.set('me', mine);
    }
    return { label: st.group == null ? '' : st.group === BORN ? '' : st.group, title: st.group === BORN ? CAKE : null, swarm: { within, waiting: [] }, me: 'me', can: false, left: null, ways, pictures: pics, sees, lines: false, contacts: true };
  }
  const open = () => { st.open = true; st.group = null; st.from = 0; loaded(); if (!count()) say(t('connections.empty')); ctx.draw?.(); return true; }; // none yet (01.12.): the view with my bubble, not the phone's folders at once – my bubble tapped = a .vcf
  /** One step up: people → groups → closed. → true if it stepped */
  function back() {
    if (!st.open) return false;
    if (st.group != null) { st.group = null; st.from = 0; } else st.open = false;
    ctx.draw?.();
    return true;
  }
  const close = () => { if (!st.open) return false; st.open = false; st.group = null; ctx.draw?.(); return true; };

  /** A tap: a group = its people · the bubble with the number = the next ones · her = her name and birthday · the name = up. */
  function tap(role) {
    const id = role.startsWith('swarm:') ? role.slice(6) : null;
    if (role === 'swarm') return back();
    if (id === 'more') { const v = view(), shown = swarmLayout(v.swarm, size(), { me: 'me' }).nodes.length - 1, n = people().length; st.from = n ? (st.from + Math.max(1, shown)) % n : 0; ctx.draw?.(); return null; }
    if (id === 'me') return st.group == null ? pick() : null; // in the groups: my bubble = more from a contacts app
    if (!id) return null;
    if (id.startsWith('g:')) { st.group = id.slice(2); st.from = 0; st.focus = null; globalThis.navigator?.vibrate?.(5); ctx.draw?.(); return null; }
    const c = all[id];
    if (!c) return null;
    st.focus = id; ctx.draw?.();
    return say([c.label, c.about?.born ? bornText(c.about.born) : ''].filter(Boolean).join(' · '));
  }

  // ---------- connections of a contact ----------
  const waysOf = (id) => all[id]?.list ?? [];
  const waysOfAll = () => people().flatMap((c) => all[c.key]?.list ?? []);
  const marks = (id) => (id === 'me' ? view()?.ways?.get('me') ?? [] : [...new Set(waysOf(id).map((x) => x.kind))]);

  /**
   * + carried onto a bubble: a date (written as context, else copied) = her birthday · else what is copied = her
   * connection. key: a contact's key, or a someone's person id (then it is kept under her id). → what it became
   */
  async function addTo(key, { label = '' } = {}) {
    await loaded();
    const clip = await clipboard().catch(() => '');
    const born = (words() ?? []).map((w) => bornOf(w)).find(Boolean) ?? bornOf(clip);
    if (born) {
      const had = all[key] ?? { label, list: [] };
      await save({ ...all, [key]: { ...had, about: { ...(had.about ?? {}), born }, at: Date.now() } });
      return { born, label: had.label ?? label };
    }
    const found = readConnection(clip);
    if (!found.length) return null;
    await save(put(all, key, found, Date.now(), all[key] ? {} : { label }));
    return { found, label: all[key]?.label ?? label };
  }

  /**
   * + carried onto my bubble (30.11.): what is written in the row becomes someones – `Lena Krause` one, into the open group;
   * `Chor (Lena Mika)` the group Chor with both (1-model/people-import.js peopleFromRow); what is copied goes to her when
   * it is one. → how many
   */
  async function create() {
    await loaded();
    const r = peopleFromRow(row(), { group: st.group && st.group !== BORN ? st.group : null, found: readConnection(await clipboard().catch(() => '')) });
    if (!r.people) return 0;
    const came = await take(r.text);
    if (r.groups.length === 1 && st.group == null) { st.group = r.groups[0]; st.from = 0; ctx.draw?.(); } // the new group opens
    return came;
  }

  /** The open group (in the groups: everyone) as one .vcf file. → { file: Wavelet, n: how many } */
  async function wavelet() {
    await loaded();
    const list = st.group == null ? contacts(all) : people();
    const cards = [];
    for (const c of list) {
      const pics = [];
      for (const path of all[c.key]?.pictures ?? []) { try { const bytes = await own.read(path); pics.push({ bytes, mime: Object.entries(EXT).find(([, e]) => path.endsWith(`.${e}`))?.[0] ?? 'image/jpeg' }); } catch { /* gone */ } }
      cards.push(toCard(all[c.key], pics.slice(0, 1))); // one picture per card: what every contacts app takes
    }
    const label = st.group == null ? 'contacts' : st.group === BORN ? 'birthdays' : st.group;
    return { file: new File([writeCards(cards)], fileName(label), { type: 'text/vcard' }), n: cards.length };
  }

  return { loaded, all: () => all, save, take, create, pick, view, open, back, close, opened: () => st.open, tap, count, waysOf, waysOfAll, marks, addTo, file: wavelet };
}

// Material icon "cake" (Apache 2.0): the birthdays
export const CAKE = 'M12 6c1.11 0 2-.9 2-2 0-.38-.1-.73-.29-1.03L12 0l-1.71 2.97c-.19.3-.29.65-.29 1.03 0 1.1.9 2 2 2zm4.6 9.99l-1.07-1.07-1.08 1.07c-1.3 1.3-3.58 1.31-4.89 0l-1.07-1.07-1.09 1.07C6.75 16.64 5.88 17 4.96 17c-.73 0-1.4-.23-1.96-.61V21c0 .55.45 1 1 1h16c.55 0 1-.45 1-1v-4.61c-.56.38-1.23.61-1.96.61-.92 0-1.79-.36-2.44-1.01zM18 9h-5V7h-2v2H6c-1.66 0-3 1.34-3 3v1.54c0 1.08.88 1.96 1.96 1.96.52 0 1.02-.2 1.38-.57l2.14-2.13 2.13 2.13c.74.74 2.03.74 2.77 0l2.14-2.13 2.13 2.13c.37.37.86.57 1.38.57 1.08 0 1.96-.88 1.96-1.96V12C21 10.34 19.66 9 18 9z';
// Material icon "group": the card of my contacts
export const PEOPLE = 'M16 11c1.66 0 2.99-1.34 2.99-3S17.66 5 16 5c-1.66 0-3 1.34-3 3s1.34 3 3 3zm-8 0c1.66 0 2.99-1.34 2.99-3S9.66 5 8 5C6.34 5 5 6.34 5 8s1.34 3 3 3zm0 2c-2.33 0-7 1.17-7 3.5V19h14v-2.5c0-2.33-4.67-3.5-7-3.5zm8 0c-.29 0-.62.02-.97.05 1.16.84 1.97 1.97 1.97 3.45V19h6v-2.5c0-2.33-4.67-3.5-7-3.5z';
