// connections.js — the connections of a someone: the ways to reach her outside Sign (29.11., user: "die weiteren
//            connection-Möglichkeiten sollen als ein Ring um die Blase des someones zeigen, und dann kann ich in die
//            Richtung wischen und es öffnet sich automatisch die App – oder ich kann einer group, allen darin, über
//            diese connection erreichen · Icons Material, keine Buchstaben oder Symbole einer Plattform, sondern je
//            Struktur, was dahinter liegt · aus meiner Kontakt-App alles importieren").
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
//            They are MY description of her: kept on this device ('sign.connections'), never written into a sharing
//            point, never shown as text – only as the ring round her bubble.
//            A swipe from her bubble towards an icon opens the app at her (linkOf: the newest of that kind). A swipe
//            from MY bubble in an open group reaches everyone in it who has that kind – mail and text as one link with
//            all of them; the other kinds reach one person at a time.
//            From a contacts app: fromCard() takes a whole vCard (1-model/vcard.js) – numbers, addresses, accounts,
//            links as connections; nickname, organisation, title, birthday, note, groups and every property it does
//            not know as her description – nothing is dropped. A contact is found again by her name (forPerson).
//            What Sign does not do: send in those apps itself. It opens them.
// In / out:  read(text) → [{ kind, value, via }] · linkOf(c) → url · groupLink(kind, list) → url or null ·
//            towards(dx, dy, kinds) → kind or null · ring(kinds, r) → [{ kind, path, x, y }] · put / drop / of ·
//            fromCard(card) → { label, names, groups, about, more, list } · putContacts(all, cards) → { all, came } ·
//            forPerson(all, { id, label }) → [connection]
// Depends:   1-model/vcard.js
// Test:      tests/ui.test.mjs ("connections …", "contacts …")
// Limits:    8 kinds, ≤ 4 of each per person (the newest opens) · ≤ 2,000 persons kept (≈ 0.4 KB each = 0.8 MB of the
//            browser's 5 MB; the one touched longest ago goes) · a swipe counts within 30° of an icon's direction and
//            from 24 px on · a group link takes ≤ 50 · a contact and a someone are the same when their names are (upper
//            and lower case, accents and blanks aside) – two people of one name share a ring · on no phone checked
//            which apps open.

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
export const MOST = 2000, EACH = 4, MOST_GROUP = 50, NEAR = 30, FROM_PX = 24, KEPT = 'sign.connections';
const number = (t) => { const d = String(t).replace(/[\s()/.-]/g, ''); return /^\+?\d{6,15}$/.test(d) ? (d.startsWith('00') ? `+${d.slice(2)}` : d) : null; };
const handle = (path) => /^\/@?([A-Za-z0-9._-]{1,64})\/?$/.exec(path)?.[1] ?? null;
// hosts whose link opens a conversation (chat) · whose page is an account to look at (profile) · whose page plays (media)
const CHAT = { 'wa.me': (u) => number(u.pathname.slice(1))?.replace(/^\+/, ''), 't.me': (u) => handle(u.pathname), 'ig.me': (u) => handle(u.pathname.replace(/^\/m\//, '/')), 'm.me': (u) => handle(u.pathname), 'signal.me': (u) => u.hash.replace(/^#p\//, '') || null, 'threema.id': (u) => handle(u.pathname) };
const PROFILE = ['instagram.com', 'facebook.com', 'linkedin.com', 'x.com', 'twitter.com', 'tiktok.com', 'threads.net', 'mastodon.social', 'bsky.app', 'github.com', 'xing.com'];
const MEDIA = ['youtube.com', 'music.youtube.com', 'youtu.be', 'vimeo.com', 'soundcloud.com', 'open.spotify.com', 'bandcamp.com', 'twitch.tv'];

/** What a copied text is. → [{ kind, value, via }] ([] = nothing of it is a connection) · via: the host, kept, never shown */
export function read(text) {
  const t = String(text ?? '').trim();
  if (!t || t.length > 300) return [];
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
  const values = [...new Set(list.filter((c) => c.kind === kind).map((c) => c.value))].slice(0, MOST_GROUP);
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
const merged = (had, found) => { // the newest first, ≤ EACH of a kind, none twice
  const out = [];
  for (const c of [...found, ...had]) if (!out.some((x) => same(x, c)) && out.filter((x) => x.kind === c.kind).length < EACH) out.push(c);
  return out;
};
const trimmed = (all) => Object.fromEntries(Object.entries(all).sort((a, b) => (b[1].at ?? 0) - (a[1].at ?? 0)).slice(0, MOST));
/** What was found, put to a person (key: her person id, or a contact's key). → all */
export function put(all, key, found, now = Date.now(), more = {}) {
  const had = all?.[key] ?? {};
  return trimmed({ ...(all ?? {}), [key]: { ...had, ...more, at: now, list: merged(had.list ?? [], found) } });
}
/** Taken away again: one kind of a person. */
export function drop(all, key, kind) {
  const had = all?.[key];
  return had ? { ...all, [key]: { ...had, list: had.list.filter((c) => c.kind !== kind) } } : all ?? {};
}
export const of = (all, key) => all?.[key]?.list ?? [];

// ---------- from a contacts app ----------
const plain = (name) => String(name ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
/** The key a contact is kept under: its name, plain. */
export const contactKey = (label) => `c:${plain(label)}`;

/**
 * A whole card → what Sign keeps of it. Nothing is dropped: what is no connection and no known part of a description
 * stays in `more` under its own name.
 * → { label, names (other names she goes by), groups (the contacts app's groups), about: { org, title, born, note },
 *     more: [[property, value]], list: [connection], pictures: bytes not kept }
 */
export function fromCard(card) {
  const list = [], more = [], names = [], groups = [], about = {};
  for (const p of card.props) {
    const v = p.value;
    if (!v) continue;
    if (p.name === 'TEL') {
      const n = number(v.replace(/^tel:/i, ''));
      if (!n) { more.push([p.name, v]); continue; }
      if (!p.types.includes('fax')) list.push({ kind: 'call', value: n, via: 'tel' });
      if (p.types.some((t) => ['cell', 'mobile', 'iphone', 'text'].includes(t)) || !p.types.some((t) => ['home', 'work', 'fax', 'pager', 'main'].includes(t))) list.push({ kind: 'text', value: n, via: 'sms' });
    } else if (p.name === 'EMAIL') list.push(...read(v));
    else if (p.name === 'URL' || p.name === 'X-SOCIALPROFILE') { const got = read(v); if (got.length) list.push(...got); else more.push([p.name, v]); }
    else if (p.name === 'IMPP' || /^X-(WHATSAPP|TELEGRAM|SIGNAL|SKYPE|JABBER|ICQ|MSN|AIM|QQ|GTALK|GOOGLE-TALK)/.test(p.name)) {
      const got = /^https?:/i.test(v) ? read(v) : [];
      if (got.length) list.push(...got); else { const w = /^whatsapp:(.+)$/i.exec(v), wn = w ? number(w[1]) : null; if (wn) list.push({ kind: 'chat', value: `https://wa.me/${wn.replace(/^\+/, '')}`, via: 'wa.me' }); else more.push([p.name, v]); }
    } else if (p.name === 'ADR') { const where = p.parts.filter(Boolean).join(', '); if (where) list.push({ kind: 'address', value: where, via: 'adr' }); }
    else if (p.name === 'NICKNAME') names.push(...v.split(',').map((x) => x.trim()).filter(Boolean));
    else if (p.name === 'CATEGORIES') groups.push(...v.split(',').map((x) => x.trim()).filter(Boolean));
    else if (p.name === 'ORG') about.org = p.parts.filter(Boolean).join(' · ');
    else if (p.name === 'TITLE' || p.name === 'ROLE') about.title = [about.title, v].filter(Boolean).join(' · ');
    else if (p.name === 'BDAY') about.born = v;
    else if (p.name === 'NOTE') about.note = v.slice(0, 500);
    else if (!['FN', 'N', 'VERSION', 'PRODID', 'REV', 'UID', 'X-ABLABEL'].includes(p.name)) more.push([p.name, v.slice(0, 200)]);
  }
  return { label: nameOf(card), names, groups: [...new Set(groups)], about, more: more.slice(0, 30), list: merged([], list), pictures: card.binary };
}

/** Many cards kept: each under its name; a contact that is there already gets what is new. → { all, came, without } */
export function putContacts(all, cards, now = Date.now()) {
  let next = { ...(all ?? {}) }, came = 0, without = 0;
  for (const card of cards) {
    const c = fromCard(card);
    if (!c.label) { without++; continue; }
    next = put(next, contactKey(c.label), c.list, now, { label: c.label, names: c.names, groups: c.groups, about: c.about, more: c.more });
    came++;
  }
  return { all: next, came, without };
}

/** Everything known of one someone: what was put to her id, and the contact of her name (or of a name she goes by). */
export function forPerson(all, { id = null, label = '' } = {}) {
  const want = plain(label), out = [...of(all, id)];
  if (want) for (const [key, c] of Object.entries(all ?? {})) {
    if (!key.startsWith('c:')) continue;
    if (key === `c:${want}` || (c.names ?? []).some((n) => plain(n) === want)) for (const x of c.list ?? []) if (!out.some((y) => same(x, y))) out.push(x);
  }
  return out;
}
/** The contacts kept (those from a contacts app). → [{ key, label, groups, kinds }] */
export const contacts = (all) => Object.entries(all ?? {}).filter(([k]) => k.startsWith('c:')).map(([key, c]) => ({ key, label: c.label ?? '', groups: c.groups ?? [], kinds: [...new Set((c.list ?? []).map((x) => x.kind))] }));
