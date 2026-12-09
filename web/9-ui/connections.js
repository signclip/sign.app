// connections.js — the connections of a someone: the ways to reach her outside Sign, and what a contacts app knows of
//            her (29.11., user: "die weiteren connection-Möglichkeiten sollen als ein Ring um die Blase des someones
//            zeigen, und dann kann ich in die Richtung wischen und es öffnet sich automatisch die App – oder ich kann
//            einer group, allen darin, über diese connection erreichen · Icons Material, keine Buchstaben oder Symbole
//            einer Plattform, sondern je Struktur, was dahinter liegt · aus meiner Kontakt-App alles importieren ·
//            Bilder behalten, Gruppen und Geburtstage direkt genommen, Geburtstag kann eingetragen werden · mehrere
//            können einen Namen haben · nehme die Exportbeschränkungen weg · wie kann ich exportieren").
//
// Purpose:   a connection = one way to reach a person. Its kind says what lies behind it, never which company:
//                              call  ↑        a number that rings
//               address  ↖          ↗  text   a number that takes a written message
//               chat  ←        ●        →  mail
//               page  ↙          ↘  profile   an account one looks at (any network)
//                              media ↓        a channel of sound or pictures
//            chat = an account a conversation opens at (any messenger) · page = any other link · address = where she
//            is found (opens the map). Each kind has its fixed direction, the same for everyone, and one icon of the
//            Material set (Apache 2.0), drawn as a path – no letters, no brand.
//            They are MY description of her: kept in this device's LocalStorage, never written into a sharing
//            point, never shown as text – only as the ring round her bubble.
//            A swipe from her bubble towards an icon opens the app at her (linkOf: the newest of that kind). A swipe
//            from MY bubble in an open group reaches everyone in it who has that kind – mail and text as one link with
//            all of them; the other kinds reach one person at a time.
//            From a contacts app: fromCard() takes a whole vCard (1-model/vcard.js). The card itself is kept, property
//            by property (props) – so its schema is Sign's, and toCard() gives it back unchanged plus what was added
//            here. Read out of it: numbers, addresses, accounts, links as connections · nickname, organisation, title,
//            birthday, note as her description · the contacts app's groups as groups: CATEGORIES (Android, Google –
//            "myContacts" is everyone, no group) or a group card naming its members (Apple, iCloud, Nextcloud); a card
//            in no group belongs to the group called like its wavelet (a WhatsApp group's members exported as "Chor.vcf"
//            = the group Chor) · its pictures as bytes (the caller keeps them as wavelets).
//            Several people may have one name: a contact is never found by its name alone. A card is a contact kept
//            when the contacts app's own id (UID) is the same, else when the name is the same and one number, address
//            or account is shared; anything else is a new contact. A someone in a group gets a contact's ring when
//            exactly one contact has her name – with several of that name only the one that shares a number, an
//            address or an account with what was put to her by hand (+ carried onto her bubble).
//            A birthday: read from the card or from a written date (17.5.1990 · 17.5. · 1990-05-17), kept as
//            1990-05-17 or --05-17 (no year).
//            What Sign does not do: send in those apps itself. It opens them.
// In / out:  read(text) → [{ kind, value, via }] · linkOf(c) → url · groupLink(kind, list) → url or null ·
//            towards(dx, dy, kinds) → kind or null · ring(kinds, r) → [{ kind, path, x, y }] · put / drop / of ·
//            bornOf(text, now) → '1990-05-17' | '--05-17' | null · bornText · daysToBirthday ·
//            fromCard(card) → { uid, label, names, groups, about, list, pictures, props } ·
//            putContacts(all, cards, now, { group, key }) → { all, came, fresh, without, pictures } ·
//            forPerson(all, { id, label }) → [connection] · contactsOf · groupsOf(all) → [{ label, n }] ·
//            inGroup(all, label) → [contact] · toCard(contact, pictures) → card for writeCards
// Depends:   1-model/vcard.js
// Test:      tests/ui.test.mjs ("connections …", "contacts …")
// Limits:    8 kinds · no count is cut (29.11.): every contact, every connection, every property and every picture is
//            kept – what bounds it is the device (a contact ≈ 0.5–1 KB without pictures; 10,000 ≈ 10 MB read at the
//            start, measured: found by name in < 1 ms through an index built once per change) · a swipe counts within
//            30° of an icon's direction and from 24 px on · a group link names everyone who has that kind; how long a
//            link a mail or message app takes is the app's (≈ 2,000 characters ≈ 70 addresses is safe everywhere) ·
//            a contact whose every number changed and that carries no UID comes in as a second one of that name ·
//            a written date with a two-digit year is the year that is not in the future · a link longer than 2,000
//            characters is no connection (it stays a property) · on no phone checked which apps open.

import { nameOf, first } from '../1-model/vcard.js';

// Material icons (filled, 24 × 24), by what lies behind: call · sms · mail · person · play_arrow · link · forum · location_on
export const KINDS = {
  call: { deg: -90, path: 'M6.62 10.79c1.44 2.83 3.76 5.14 6.59 6.59l2.2-2.2c.27-.27.67-.36 1.02-.24 1.12.37 2.33.57 3.57.57.55 0 1 .45 1 1V20c0 .55-.45 1-1 1-9.39 0-17-7.61-17-17 0-.55.45-1 1-1h3.5c.55 0 1 .45 1 1 0 1.25.2 2.45.57 3.57.11.35.03.74-.25 1.02l-2.2 2.2z' },
  text: { deg: -45, path: 'M20 2H4c-1.1 0-1.99.9-1.99 2L2 22l4-4h14c1.1 0 2-.9 2-2V4c0-1.1-.9-2-2-2zM9 11H7V9h2v2zm4 0h-2V9h2v2zm4 0h-2V9h2v2z' },
  mail: { deg: 0, path: 'M20 4H4c-1.1 0-1.99.9-1.99 2L2 18c0 1.1.9 2 2 2h16c1.1 0 2-.9 2-2V6c0-1.1-.9-2-2-2zm0 4l-8 5-8-5V6l8 5 8-5v2z' },
  profile: { deg: 45, path: 'M12 12c2.21 0 4-1.79 4-4s-1.79-4-4-4-4 1.79-4 4 1.79 4 4 4zm0 2c-2.67 0-8 1.34-8 4v2h16v-2c0-2.66-5.33-4-8-4z' },
  media: { deg: 90, path: 'M8 5v14l11-7z' },
  page: { deg: 135, path: 'M3.9 12c0-1.71 1.39-3.1 3.1-3.1h4V7H7c-2.76 0-5 2.24-5 5s2.24 5 5 5h4v-1.9H7c-1.71 0-3.1-1.39-3.1-3.1zM8 13h8v-2H8v2zm9-6h-4v1.9h4c1.71 0 3.1 1.39 3.1 3.1s-1.39 3.1-3.1 3.1h-4V17h4c2.76 0 5-2.24 5-5s-2.24-5-5-5z' },
  chat: { deg: 180, path: 'M21 6h-2v9H6v2c0 .55.45 1 1 1h11l4 4V7c0-.55-.45-1-1-1zm-4 6V3c0-.55-.45-1-1-1H3c-.55 0-1 .45-1 1v14l4-4h10c.55 0 1-.45 1-1z' },
  address: { deg: -135, path: 'M12 2C8.13 2 5 5.13 5 9c0 5.25 7 13 7 13s7-7.75 7-13c0-3.87-3.13-7-7-7zm0 9.5c-1.38 0-2.5-1.12-2.5-2.5s1.12-2.5 2.5-2.5 2.5 1.12 2.5 2.5-1.12 2.5-2.5 2.5z' },
};
export const NEAR = 30, FROM_PX = 24, LONGEST = 2000;
export const KEPT = 'sign.connections'; // where they lay until 29.11. (the browser's own storage, 5 MB): read once, then moved
const number = (t) => { const d = String(t).replace(/[\s()/.-]/g, ''); return /^\+?\d{6,15}$/.test(d) ? (d.startsWith('00') ? `+${d.slice(2)}` : d) : null; };
const handle = (path) => /^\/@?([A-Za-z0-9._-]{1,64})\/?$/.exec(path)?.[1] ?? null;
// hosts whose link opens a conversation (chat) · whose page is an account to look at (profile) · whose page plays (media)
const CHAT = { 'wa.me': (u) => number(u.pathname.slice(1))?.replace(/^\+/, ''), 't.me': (u) => handle(u.pathname), 'ig.me': (u) => handle(u.pathname.replace(/^\/m\//, '/')), 'm.me': (u) => handle(u.pathname), 'signal.me': (u) => u.hash.replace(/^#p\//, '') || null, 'threema.id': (u) => handle(u.pathname) };
const PROFILE = ['instagram.com', 'facebook.com', 'linkedin.com', 'x.com', 'twitter.com', 'tiktok.com', 'threads.net', 'mastodon.social', 'bsky.app', 'github.com', 'xing.com'];
const MEDIA = ['youtube.com', 'music.youtube.com', 'youtu.be', 'vimeo.com', 'soundcloud.com', 'open.spotify.com', 'bandcamp.com', 'twitch.tv'];

/** What a copied text is. → [{ kind, value, via }] ([] = nothing of it is a connection) · via: the host, kept, never shown */
export function read(text) {
  const t = String(text ?? '').trim();
  if (!t || t.length > LONGEST) return [];
  if (/^mailto:/i.test(t) || /^[^\s@/]+@[^\s@/]+\.[^\s@/]+$/.test(t)) return [{ kind: 'mail', value: t.replace(/^mailto:/i, '').split('?')[0], via: 'mail' }];
  const n = number(t.replace(/^(tel|sms):/i, ''));
  if (n) return [{ kind: 'call', value: n, via: 'tel' }, { kind: 'text', value: n, via: 'sms' }];
  if (/\s/.test(t)) return [];
  let u; try { u = new URL(/^[a-z][a-z0-9+.-]*:/i.test(t) ? t : `https://${t}`); } catch { return []; }
  if (!/^https?:$/.test(u.protocol) || !/\./.test(u.hostname)) return [];
  const host = u.hostname.replace(/^(www|m|mobile)\./, '').toLowerCase();
  if (CHAT[host]) { const v = CHAT[host](u); return v ? [{ kind: 'chat', value: u.href, via: host }] : []; }
  if (host === 'instagram.com') { const h = handle(u.pathname); return h ? [{ kind: 'profile', value: `https://instagram.com/${h}`, via: host }, { kind: 'chat', value: `https://ig.me/m/${h}`, via: 'ig.me' }] : []; } // an account one looks at and writes to
  if (PROFILE.some((p) => host === p || host.endsWith(`.${p}`))) return u.pathname.length > 1 ? [{ kind: 'profile', value: u.href, via: host }] : [];
  if (MEDIA.some((p) => host === p || host.endsWith(`.${p}`))) return [{ kind: 'media', value: u.href, via: host }];
  return /^https?:\/\//i.test(t) ? [{ kind: 'page', value: u.href, via: host }] : [];
}

/** The link that opens the app at her. */
export function linkOf({ kind, value }) {
  if (kind === 'call') return `tel:${value}`;
  if (kind === 'text') return `sms:${value}`;
  if (kind === 'mail') return `mailto:${value}`;
  if (kind === 'address') return `geo:0,0?q=${encodeURIComponent(value)}`;
  return value; // chat, profile, media, page: the link itself
}

/** One link for several people: mail and text only. list: [connection] → url or null (this kind reaches one at a time) */
export function groupLink(kind, list) {
  const values = [...new Set(list.filter((c) => c.kind === kind).map((c) => c.value))];
  if (!values.length) return null;
  if (kind === 'mail') return `mailto:${values.join(',')}`;
  if (kind === 'text') return `sms:${values.join(',')}`;
  return values.length === 1 ? linkOf({ kind, value: values[0] }) : null;
}

/** A swipe by dx, dy from a bubble: which of these kinds lies that way? → kind or null */
export function towards(dx, dy, kinds) {
  if (Math.hypot(dx, dy) < FROM_PX) return null;
  const at = (Math.atan2(dy, dx) * 180) / Math.PI, off = (k) => Math.abs(((at - KINDS[k].deg + 540) % 360) - 180);
  const best = [...new Set(kinds)].filter((k) => KINDS[k]).sort((a, b) => off(a) - off(b))[0];
  return best && off(best) <= NEAR ? best : null;
}

/** The ring round a bubble of radius r: where each icon lies, from the bubble's middle. */
export const ring = (kinds, r, gap = 11) => [...new Set(kinds)].filter((k) => KINDS[k]).map((kind) => {
  const a = (KINDS[kind].deg * Math.PI) / 180;
  return { kind, path: KINDS[kind].path, x: (r + gap) * Math.cos(a), y: (r + gap) * Math.sin(a) };
});

const same = (a, b) => a.kind === b.kind && a.value === b.value;
const merged = (had, found) => { const out = []; for (const c of [...found, ...had]) if (!out.some((x) => same(x, c))) out.push(c); return out; }; // the newest first, none twice
/** What was found, put to a person (key: her person id, or a contact's key). → all */
export function put(all, key, found, now = Date.now(), more = {}) {
  const had = all?.[key] ?? {};
  return { ...(all ?? {}), [key]: { ...had, ...more, at: now, list: merged(had.list ?? [], found) } };
}
/** Taken away again: one kind of a person. */
export function drop(all, key, kind) {
  const had = all?.[key];
  return had ? { ...all, [key]: { ...had, list: had.list.filter((c) => c.kind !== kind) } } : all ?? {};
}
export const of = (all, key) => all?.[key]?.list ?? [];

// ---------- a birthday ----------
const two = (n) => String(n).padStart(2, '0');
/** A birthday as a card or a person writes it → '1990-05-17' · '--05-17' (no year) · null (no date). */
export function bornOf(text, now = Date.now()) {
  const t = String(text ?? '').trim();
  const made = (y, m, d) => (+m >= 1 && +m <= 12 && +d >= 1 && +d <= 31 ? `${y != null && +y !== 1604 ? String(+y).padStart(4, '0') : '-'}-${two(+m)}-${two(+d)}` : null); // 1604: how Apple writes "no year"
  let m = /^(\d{4})-?(\d{2})-?(\d{2})(?:[T ].*)?$/.exec(t);
  if (m) return made(m[1], m[2], m[3]);
  m = /^--(\d{2})-?(\d{2})$/.exec(t);
  if (m) return made(null, m[1], m[2]);
  m = /^(\d{1,2})\.\s?(\d{1,2})\.\s?(\d{4}|\d{2})?$/.exec(t); // 17.5.1990 · 17.5.90 · 17.5.
  if (!m) return null;
  if (!m[3]) return made(null, m[2], m[1]);
  const this2 = new Date(now).getFullYear(), y = m[3].length === 4 ? +m[3] : (2000 + +m[3] > this2 ? 1900 : 2000) + +m[3];
  return made(y, m[2], m[1]);
}
/** A birthday as it is said: 17.5.1990 · 17.5. */
export const bornText = (born) => { const m = /^(\d{4}|-)-(\d{2})-(\d{2})$/.exec(born ?? ''); return m ? `${+m[3]}.${+m[2]}.${m[1] === '-' ? '' : m[1]}` : ''; };
/** Days until her next birthday (0 = today), in this device's time; null without a birthday. */
export function daysToBirthday(born, now = Date.now()) {
  const m = /-(\d{2})-(\d{2})$/.exec(born ?? '');
  if (!m) return null;
  const d = new Date(now), y = d.getFullYear(), today = Date.UTC(y, d.getMonth(), d.getDate());
  let next = Date.UTC(y, +m[1] - 1, +m[2]);
  if (next < today) next = Date.UTC(y + 1, +m[1] - 1, +m[2]);
  return Math.round((next - today) / 86_400_000);
}

// ---------- from a contacts app, and back ----------
const plain = (name) => String(name ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
const isContact = (key) => String(key).startsWith('c:');
const valueKey = (c) => `${c.kind === 'text' ? 'call' : c.kind}:${c.value}`; // one number is one number, whether it rings or takes a message
/** A new contact's key: 16 hex characters by chance – never her name (several may have one). */
export const newKey = () => `c:${[...globalThis.crypto.getRandomValues(new Uint8Array(8))].map((b) => b.toString(16).padStart(2, '0')).join('')}`;
const ABOUT_FILE = new Set(['VERSION', 'PRODID', 'REV']); // said about the wavelet, not about her
const EVERYONE = /^(mycontacts|my contacts|meine kontakte)$/i; // Google writes it on every card: no group, it is all of them
const bare = (uid) => String(uid ?? '').trim().replace(/^urn:uuid:/i, '').toLowerCase();
const packed = (p) => [p.name, p.parts?.length ? p.parts : [p.value ?? ''], p.types ?? [], p.params ?? {}];
const unpacked = ([name, parts, types = [], params = {}]) => ({ name, parts: Array.isArray(parts) ? parts : [parts], types, params, value: Array.isArray(parts) ? parts.join(';') : String(parts ?? '') });

/** The connections a card's properties are. */
function connectionsOf(props) {
  const list = [];
  for (const p of props) {
    const v = p.value;
    if (!v) continue;
    if (p.name === 'TEL') {
      const n = number(v.replace(/^tel:/i, ''));
      if (!n) continue;
      if (!p.types.includes('fax')) list.push({ kind: 'call', value: n, via: 'tel' });
      if (p.types.some((t) => ['cell', 'mobile', 'iphone', 'text'].includes(t)) || !p.types.some((t) => ['home', 'work', 'fax', 'pager', 'main'].includes(t))) list.push({ kind: 'text', value: n, via: 'sms' });
    } else if (p.name === 'EMAIL') list.push(...read(v));
    else if (p.name === 'URL' || p.name === 'X-SOCIALPROFILE') list.push(...read(v));
    else if (p.name === 'IMPP' || /^X-(WHATSAPP|TELEGRAM|SIGNAL|SKYPE|JABBER|ICQ|MSN|AIM|QQ|GTALK|GOOGLE-TALK)/.test(p.name)) {
      const got = /^https?:/i.test(v) ? read(v) : [], w = /^whatsapp:(.+)$/i.exec(v), wn = w ? number(w[1]) : null;
      if (got.length) list.push(...got); else if (wn) list.push({ kind: 'chat', value: `https://wa.me/${wn.replace(/^\+/, '')}`, via: 'wa.me' });
    } else if (p.name === 'ADR') { const where = p.parts.filter(Boolean).join(', '); if (where) list.push({ kind: 'address', value: where, via: 'adr' }); }
  }
  return merged([], list);
}

/**
 * A whole card → what Sign keeps of it. Nothing is dropped: props is the card itself (every property but the pictures
 * written into it, which come back as bytes, and VERSION, PRODID, REV, which speak of the wavelet).
 * → { uid, label, names (other names she goes by), groups (the contacts app's groups), about: { org, title, born,
 *     note }, list: [connection], pictures: [{ bytes, mime }], props: [[name, parts, types, params]] }
 */
export function fromCard(card, now = Date.now()) {
  const names = [], groups = [], about = {}, pictures = [], props = [];
  let uid = null;
  for (const p of card.props) {
    if (p.bytes?.length) { pictures.push({ bytes: p.bytes, mime: p.mime }); continue; }
    if (ABOUT_FILE.has(p.name)) continue;
    props.push(packed(p));
    const v = p.value;
    if (!v) continue;
    if (p.name === 'UID') uid = v;
    else if (p.name === 'NICKNAME') names.push(...v.split(',').map((x) => x.trim()).filter(Boolean));
    else if (p.name === 'CATEGORIES') groups.push(...v.split(',').map((x) => x.trim()).filter((x) => x && !EVERYONE.test(x)));
    else if (p.name === 'ORG') about.org = p.parts.filter(Boolean).join(' · ');
    else if (p.name === 'TITLE' || p.name === 'ROLE') about.title = [about.title, v].filter(Boolean).join(' · ');
    else if (p.name === 'BDAY') { const born = bornOf(v, now); if (born) about.born = born; }
    else if (p.name === 'NOTE') about.note = v;
  }
  const list = connectionsOf(card.props);
  return { uid, label: nameOf(card) || list[0]?.value || '', names, groups: [...new Set(groups)], about, list, pictures, props };
}

const INDEX = new WeakMap(); // all → { names: plain name → [contact], groups: label → [contact] } – built once per change
function indexOf(all) {
  if (!all || typeof all !== 'object') return { names: new Map(), groups: new Map(), contacts: [] };
  let ix = INDEX.get(all);
  if (ix) return ix;
  ix = { names: new Map(), groups: new Map(), contacts: [] };
  const into = (map, k, c) => { if (k) map.set(k, [...(map.get(k) ?? []), c]); };
  for (const [key, x] of Object.entries(all)) {
    if (!isContact(key)) continue;
    const c = { key, ...x };
    ix.contacts.push(c);
    for (const n of new Set([plain(x.label), ...(x.names ?? []).map(plain)])) into(ix.names, n, c);
    for (const g of x.groups ?? []) into(ix.groups, g, c);
  }
  INDEX.set(all, ix);
  return ix;
}

// the same card again (the same UID): it says how she is now · another card of her (found by name and a number): what it does not say stays
const sameCard = (had, c) => Boolean(had && c.uid && had.uid && bare(had.uid) === bare(c.uid));
const ONCE = new Set(['FN', 'N', 'UID', 'BDAY', 'NOTE', 'ORG', 'TITLE', 'ROLE', 'KIND', 'GENDER', 'NICKNAME', 'CATEGORIES']); // a person has one of these: the newer card's counts
const propKey = (p) => `${p[0]}:${(Array.isArray(p[1]) ? p[1].join(';') : String(p[1])).replace(/[\s()/.-]/g, '').toLowerCase()}`;
const joined = (old, now) => [...now, ...old.filter((p) => (ONCE.has(p[0]) ? !now.some((q) => q[0] === p[0]) : !now.some((q) => propKey(q) === propKey(p))))];
/** The contact kept that this card is, or null (then it is a new one). look: { uids: uid → key, names: plain name → [key] }, next: the contacts. */
function keptAs(look, next, c) {
  if (c.uid && look.uids.has(bare(c.uid))) return look.uids.get(bare(c.uid));
  const named = (look.names.get(plain(c.label)) ?? []).map((key) => ({ key, ...next[key] })).filter((x) => !(c.uid && x.uid && bare(x.uid) !== bare(c.uid)));
  const mine = new Set(c.list.map(valueKey));
  return (named.find((x) => (x.list ?? []).some((y) => mine.has(valueKey(y)))) ?? named.find((x) => !(x.list ?? []).length && !c.list.length))?.key ?? null; // one name and nothing to tell them apart: one contact
}

/**
 * Many cards kept. group: what a card belongs to that names no group itself (the name of its wavelet). A wavelet or group
 * called like the messenger whose numbers it lists gives every number written with its country (+49 …) a chat as well.
 * → { all, came, fresh (new contacts), without (cards with nothing to call them by), pictures: [{ key, bytes, mime }] }
 */
export function putContacts(all, cards, now = Date.now(), { group = null, key = newKey } = {}) {
  const next = { ...(all ?? {}) }, look = { uids: new Map(), names: new Map() };
  const named = (k, label) => { const n = plain(label); look.names.set(n, [...new Set([...(look.names.get(n) ?? []), k])]); };
  for (const [k, x] of Object.entries(next)) if (isContact(k)) { if (x.uid) look.uids.set(bare(x.uid), k); named(k, x.label); }
  let came = 0, fresh = 0, without = 0;
  const pictures = [], chats = /whats\s?app/i.test(group ?? '');
  const members = new Map(); // Apple, iCloud, Nextcloud: a group is a card of its own that names its members by their UID
  for (const card of cards) if (/^group$/i.test(first(card, 'X-ADDRESSBOOKSERVER-KIND') || first(card, 'KIND'))) for (const p of card.props) if (/^(X-ADDRESSBOOKSERVER-)?MEMBER$/.test(p.name)) members.set(bare(p.value), [...(members.get(bare(p.value)) ?? []), nameOf(card)]);
  for (const card of cards) {
    if (/^group$/i.test(first(card, 'X-ADDRESSBOOKSERVER-KIND') || first(card, 'KIND'))) continue;
    const c = fromCard(card, now);
    if (!c.label) { without++; continue; }
    if (c.uid && members.has(bare(c.uid))) c.groups = [...new Set([...c.groups, ...members.get(bare(c.uid))])];
    if (chats) for (const x of [...c.list]) if ((x.kind === 'call' || x.kind === 'text') && x.value.startsWith('+') && !c.list.some((y) => y.kind === 'chat' && y.value.endsWith(x.value.slice(1)))) c.list.push({ kind: 'chat', value: `https://wa.me/${x.value.slice(1)}`, via: 'wa.me' });
    const at = keptAs(look, next, c) ?? key(), had = next[at];
    if (!had) fresh++;
    const groups = c.groups.length ? c.groups : [...new Set([...(had?.groups ?? []), ...(group ? [group] : [])])]; // the contacts app says how it is now; a card without groups stays where it was and joins its wavelet's
    next[at] = { ...had, uid: c.uid ?? had?.uid ?? null, label: c.label, names: c.names, groups, about: { ...(had?.about ?? {}), ...c.about }, list: merged(had?.list ?? [], c.list), props: sameCard(had, c) ? c.props : joined(had?.props ?? [], c.props), pictures: had?.pictures ?? [], at: now };
    if (next[at].uid) look.uids.set(bare(next[at].uid), at);
    named(at, c.label);
    for (const p of c.pictures) pictures.push({ key: at, ...p });
    came++;
  }
  return { all: next, came, fresh, without, pictures };
}

/** The contacts that are this someone: the one of her name – with several of that name only who shares a number, an address or an account with what was put to her by hand. */
export function contactsOf(all, { id = null, label = '' } = {}) {
  const named = indexOf(all).names.get(plain(label)) ?? [];
  if (named.length <= 1) return named;
  const hers = new Set(of(all, id).map(valueKey));
  return named.filter((c) => (c.list ?? []).some((x) => hers.has(valueKey(x))));
}
/** Everything known of one someone: what was put to her id, and her contact. */
export function forPerson(all, { id = null, label = '' } = {}) {
  const out = [...of(all, id)];
  for (const c of contactsOf(all, { id, label })) for (const x of c.list ?? []) if (!out.some((y) => same(x, y))) out.push(x);
  return out;
}
/** The contacts kept (those from a contacts app), by name. → [{ key, label, groups, kinds, born, pictures }] */
export const contacts = (all) => shown(indexOf(all).contacts);
const shown = (list) => list.map((c) => ({ key: c.key, label: c.label ?? '', groups: c.groups ?? [], kinds: [...new Set((c.list ?? []).map((x) => x.kind))], born: c.about?.born ?? null, pictures: c.pictures ?? [] }))
  .sort((a, b) => a.label.localeCompare(b.label) || (a.key < b.key ? -1 : 1));
/** The contacts app's groups, as groups. → [{ label, n }] by name */
export const groupsOf = (all) => [...indexOf(all).groups].map(([label, list]) => ({ label, n: list.length })).sort((a, b) => a.label.localeCompare(b.label));
/** Who is in one of them, by name. */
export const inGroup = (all, label) => shown(indexOf(all).groups.get(label) ?? []);

/**
 * A contact as a card again (for 1-model/vcard.js writeCards): the card as it came, with what changed here – the name
 * as it is now, her groups, a birthday entered here, connections put to her by hand – and her pictures.
 * c: a contact as kept, or { label, list } (a someone with connections and no card) · pictures: [{ bytes, mime }]
 */
export function toCard(c, pictures = []) {
  const props = (c.props ?? []).map(unpacked).filter((p) => !['FN', 'CATEGORIES', 'BDAY'].includes(p.name) || (p.name === 'BDAY' && !c.about?.born));
  const had = connectionsOf(props), out = [{ name: 'FN', value: c.label ?? '' }, ...props];
  if (c.uid && !props.some((p) => p.name === 'UID')) out.push({ name: 'UID', value: c.uid });
  if (c.about?.born) out.push({ name: 'BDAY', value: c.about.born });
  if ((c.groups ?? []).length) out.push({ name: 'CATEGORIES', list: c.groups });
  const numbers = new Set();
  for (const x of c.list ?? []) {
    if (had.some((y) => same(x, y))) continue;
    if (x.kind === 'call' || x.kind === 'text') { if (!numbers.has(x.value) && !had.some((y) => valueKey(y) === valueKey(x))) out.push({ name: 'TEL', types: (c.list ?? []).some((y) => y.kind === 'text' && y.value === x.value) ? ['cell'] : ['voice'], value: x.value }); numbers.add(x.value); }
    else if (x.kind === 'mail') out.push({ name: 'EMAIL', value: x.value });
    else if (x.kind === 'address') out.push({ name: 'ADR', parts: ['', '', x.value, '', '', '', ''] });
    else out.push({ name: 'URL', value: x.value });
  }
  for (const p of pictures) out.push({ name: 'PHOTO', bytes: p.bytes, mime: p.mime });
  return { props: out };
}
