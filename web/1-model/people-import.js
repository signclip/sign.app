// people-import.js — someones and groups from Logseq and from a social media export, as cards for my contacts (30.11.,
//            user: „Wie groups, someones directly anlegen – Logseq, Social Media dazuholen“).
//
// Purpose:   my contacts (9-ui/connections.js) take vCards: each card a someone, its CATEGORIES her groups, its numbers,
//            addresses and links her connections. So whatever names people becomes such cards – then the groups show at
//            the contacts card, each someone with her ring, everything exported again as .vcf, nothing new to learn:
//              Logseq   a page is a someone when its properties say so – type:: person (also people, Person, Kontakt,
//                       contact, someone; in type, tags or category) – or when it lies in a people namespace
//                       (people/…, personen/…, kontakte/…), or when it carries a way to reach her (email, phone,
//                       instagram … below). A page with type:: group (Gruppe, team) is a group: the persons it links
//                       ([[Name]], or members::) are in it; a person's groups:: names hers. Read as properties:
//                         alias → nickname · email, mail · phone, tel, telefon, mobile, handy · website, url, homepage ·
//                         instagram, ig, youtube, tiktok, twitter, x, threads, mastodon, linkedin, facebook, telegram,
//                         github, soundcloud, spotify (a name becomes that network's address) · address, adresse ·
//                         birthday, geburtstag, born · org, company, firma · followers, following, posts (into her note)
//                       The page name: title::, else the wavelet name (Logseq writes "/" as "___" or %2F).
//              Instagram  the export of one's own account (Settings → Your activity → Download your information, JSON):
//                       followers_N.json, following.json, close_friends.json – every account a someone with its
//                       profile address, in the groups "Instagram followers" / "Instagram following" / "Instagram close
//                       friends"; an account in several is one card with all of them.
//            A card keeps an id of where it came from (UID logseq:<page> / instagram:<name>), so importing again
//            updates it instead of adding a second one (connections.js putContacts).
//            Written in the app (30.11.): what stands in the context row, in Sign's own notation – `Lena Krause` = one
//            someone · `Chor (Lena Mika)` = the group Chor with Lena and Mika (the word before the bracket holds what is in
//            it, as everywhere) – carried with + onto my bubble in my contacts (peopleFromRow). What is copied (a number,
//            an address, a link) goes to her when it is one someone.
// In / out:  peopleFromRow(text, { group, found }) → { text, people, groups } ·
//            logseqPeople(files: [{ name, text }]) → { text (vCard 3.0), people, groups: [labels] } ·
//            instagramPeople(files: [{ name, text }]) → same · isPeopleFile(name) → 'instagram' | 'logseq?' | null
// Depends:   1-model/vcard.js (writeCards), markdown.js (pageName)
// Test:      tests/people.test.mjs
// Limits:    reads only the page properties at the top (the first block); journals stay notes (markdown.js: their
//            [[links]] are words, Similar finds them by her name) · Instagram: what the export lists (no pictures, no
//            numbers – an account is only its name and when) · no network is asked (a name is not checked to exist).

import { writeCards } from './vcard.js';
import { pageName, signedPage } from './markdown.js'; // a page's name from its wavelet's name: one reading for cards and for notes (05.12.)
import { contextTree } from './context.js';

const PERSON = /^(person|people|personen|kontakt|kontakte|contact|contacts|someone|mensch)$/i;
const GROUP = /^(group|gruppe|groups|gruppen|team|crew|band|chor|kurs)$/i;
const NS = /^(people|personen|person|kontakte|contacts|someones?)\//i;
const SOCIAL = {
  instagram: (v) => `https://www.instagram.com/${v.replace(/^@/, '')}`, ig: (v) => SOCIAL.instagram(v),
  youtube: (v) => `https://www.youtube.com/@${v.replace(/^@/, '')}`, tiktok: (v) => `https://www.tiktok.com/@${v.replace(/^@/, '')}`,
  twitter: (v) => `https://x.com/${v.replace(/^@/, '')}`, x: (v) => SOCIAL.twitter(v), threads: (v) => `https://www.threads.net/@${v.replace(/^@/, '')}`,
  mastodon: (v) => { const m = /^@?([^@\s]+)@([^@\s]+)$/.exec(v); return m ? `https://${m[2]}/@${m[1]}` : v; },
  linkedin: (v) => `https://www.linkedin.com/in/${v}`, facebook: (v) => `https://www.facebook.com/${v}`, telegram: (v) => `https://t.me/${v.replace(/^@/, '')}`,
  github: (v) => `https://github.com/${v}`, soundcloud: (v) => `https://soundcloud.com/${v}`, spotify: (v) => v,
};
const MAIL = ['email', 'mail', 'e-mail'], PHONE = ['phone', 'tel', 'telefon', 'mobile', 'handy', 'mobil'], WEB = ['website', 'url', 'homepage', 'web', 'link'];
const ADDRESS = ['address', 'adresse', 'anschrift'], BORN = ['birthday', 'geburtstag', 'born', 'bday'], ORG = ['org', 'company', 'firma', 'organisation', 'organization'];
const NOTE = ['followers', 'following', 'posts', 'follower'];
const REACH = new Set([...MAIL, ...PHONE, ...WEB, ...ADDRESS, ...Object.keys(SOCIAL)]);

const clean = (v) => String(v ?? '').replace(/\[\[([^\]]+)\]\]/g, '$1').replace(/(^|\s)#(\S+)/g, '$1$2').trim();
const many = (v) => String(v ?? '').split(/,(?![^[]*\]\])/).map(clean).filter(Boolean);
const shortName = (page) => signedPage(page)?.name || page.split('/').pop().trim(); // '👤 • lena' → 'lena' (06.12., my exports)

/** The properties at the top of a Logseq page: key → value (lower-case keys). */
export function propertiesOf(text) {
  const props = {};
  for (const raw of String(text).split(/\r?\n/)) {
    const line = raw.replace(/^\s*-\s+/, '').trim();
    if (!line) { if (Object.keys(props).length) break; continue; }
    const m = /^([A-Za-z][\w-]*)::\s*(.*)$/.exec(line);
    if (!m) break;
    props[m[1].toLowerCase()] = m[2].trim();
  }
  return props;
}

/** A wavelet that names people? → 'instagram' (an export's list) · 'logseq' (a page, read to know) · null */
export function isPeopleFile(name) {
  const n = String(name).split('/').pop().toLowerCase();
  if (/^(followers(_\d+)?|following|close_friends)\.json$/.test(n)) return 'instagram';
  if (/\.(md|markdown)$/.test(n)) return 'logseq';
  return null;
}

const typesOf = (p) => [p.type, p.tags, p.category, p.kategorie].flatMap(many);
/** Is this Logseq page a someone, a group, or neither? */
export function pageKind(name, props) {
  const types = typesOf(props), page = props.title ? clean(props.title) : pageName(name);
  if (types.some((t) => GROUP.test(t))) return 'group';
  if (types.some((t) => PERSON.test(t)) || NS.test(page) || signedPage(page)?.sign === '👤') return 'person'; // 👤 = a profile in my exports of Instagram, YouTube and YouTube Music (06.12.)
  if (types.length === 0 && Object.keys(props).some((k) => REACH.has(k))) return 'person'; // a page with a way to reach someone, typed as nothing else
  return null;
}

function cardOfPage(page, props, groups) {
  const p = [{ name: 'UID', value: `logseq:${page}` }, { name: 'FN', value: shortName(page) }];
  for (const [k, v] of Object.entries(props)) {
    if (!v) continue;
    if (k === 'alias') p.push({ name: 'NICKNAME', list: many(v) });
    else if (MAIL.includes(k)) for (const x of many(v)) p.push({ name: 'EMAIL', types: ['internet'], value: x });
    else if (PHONE.includes(k)) for (const x of many(v)) p.push({ name: 'TEL', types: k === 'mobile' || k === 'handy' || k === 'mobil' ? ['cell'] : [], value: x });
    else if (WEB.includes(k)) for (const x of many(v)) p.push({ name: 'URL', value: /^[a-z]+:/i.test(x) ? x : `https://${x}` });
    else if (SOCIAL[k]) for (const x of many(v)) { const url = /^https?:/i.test(x) ? x : SOCIAL[k](x); p.push({ name: 'URL', types: [k === 'ig' ? 'instagram' : k === 'x' ? 'twitter' : k], value: url }); }
    else if (ADDRESS.includes(k)) p.push({ name: 'ADR', parts: ['', '', clean(v), '', '', '', ''] });
    else if (BORN.includes(k)) { const d = clean(v); const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(d) ?? /^(\d{1,2})\.(\d{1,2})\.(\d{4})?$/.exec(d); if (m) p.push({ name: 'BDAY', value: m[0].includes('-') ? d : `${m[3] ?? '--'}${m[3] ? '-' : ''}${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}` }); }
    else if (ORG.includes(k)) p.push({ name: 'ORG', value: clean(v) });
  }
  const note = NOTE.filter((k) => props[k]).map((k) => `${k}: ${clean(props[k])}`);
  if (note.length) p.push({ name: 'NOTE', value: note.join('\n') });
  if (groups.size) p.push({ name: 'CATEGORIES', list: [...groups] });
  return { props: p };
}

/** Logseq pages → cards. files: [{ name (wavelet name or path), text }] */
export function logseqPeople(files) {
  const pages = files.map((f) => { const props = propertiesOf(f.text); const page = props.title ? clean(props.title) : pageName(f.name); return { page, props, text: f.text, kind: pageKind(f.name, props) }; });
  const persons = new Map(pages.filter((x) => x.kind === 'person').map((x) => [x.page.toLowerCase(), { ...x, groups: new Set(many(x.props.groups ?? x.props.group ?? x.props.gruppe ?? x.props.gruppen)) }]));
  const byShort = new Map([...persons.values()].map((x) => [shortName(x.page).toLowerCase(), x]));
  const groups = [];
  for (const g of pages.filter((x) => x.kind === 'group')) {
    const label = shortName(g.page);
    groups.push(label);
    const named = [...many(g.props.members ?? g.props.mitglieder ?? ''), ...[...String(g.text).matchAll(/\[\[([^\]|]+)/g)].map((m) => m[1].trim())];
    for (const n of named) { const who = persons.get(n.toLowerCase()) ?? byShort.get(shortName(n).toLowerCase()); if (who) who.groups.add(label); }
  }
  for (const x of persons.values()) for (const g of x.groups) if (!groups.includes(g)) groups.push(g);
  const cards = [...persons.values()].map((x) => cardOfPage(x.page, x.props, x.groups));
  return { text: writeCards(cards), people: cards.length, groups };
}

const IG_GROUP = { followers: 'Instagram followers', following: 'Instagram following', close_friends: 'Instagram close friends' };
const igListOf = (json) => (Array.isArray(json) ? json : Object.entries(json ?? {}).filter(([k]) => k.startsWith('relationships_')).flatMap(([, v]) => (Array.isArray(v) ? v : [])));
const igName = (e) => { const s = e?.string_list_data?.[0] ?? {}; const fromHref = /instagram\.com\/(?:_u\/)?([^/?#]+)/.exec(s.href ?? '')?.[1]; return String(s.value || e?.title || fromHref || '').replace(/^@/, '').trim(); };

/** An Instagram export's lists → cards. files: [{ name, text }] (followers_1.json, following.json, close_friends.json) */
export function instagramPeople(files) {
  const all = new Map();
  for (const f of files) {
    const n = String(f.name).split('/').pop().toLowerCase(), which = n.startsWith('followers') ? 'followers' : n.startsWith('following') ? 'following' : n.startsWith('close_friends') ? 'close_friends' : null;
    if (!which) continue;
    let json; try { json = JSON.parse(f.text); } catch { continue; }
    for (const e of igListOf(json)) {
      const name = igName(e);
      if (!name) continue;
      const one = all.get(name.toLowerCase()) ?? { name, groups: new Set(), since: {} };
      one.groups.add(IG_GROUP[which]);
      const t = e?.string_list_data?.[0]?.timestamp;
      if (t) one.since[which] = new Date(t * 1000).toISOString().slice(0, 10);
      all.set(name.toLowerCase(), one);
    }
  }
  const cards = [...all.values()].map((x) => ({ props: [
    { name: 'UID', value: `instagram:${x.name.toLowerCase()}` }, { name: 'FN', value: x.name }, { name: 'NICKNAME', value: x.name },
    { name: 'URL', types: ['instagram'], value: `https://www.instagram.com/${x.name}` },
    ...(Object.keys(x.since).length ? [{ name: 'NOTE', value: Object.entries(x.since).map(([k, d]) => `Instagram ${k.replace('_', ' ')} ${d}`).join('\n') }] : []),
    { name: 'CATEGORIES', list: [...x.groups] }] }));
  return { text: writeCards(cards), people: cards.length, groups: [...new Set([...all.values()].flatMap((x) => [...x.groups]))] };
}

/**
 * Someones and groups written in the context row (30.11.). text: the row in Sign's notation · group: the group open now
 * (where a someone without a bracket goes) · found: connections copied ([{ kind, value }], connections.js read) – given
 * to her when exactly one someone is written. → { text (vCard 3.0), people, groups }
 */
export function peopleFromRow(text, { group = null, found = [] } = {}) {
  let tree = [];
  try { tree = contextTree(text ?? ''); } catch { tree = []; }
  const out = [];
  const visit = (node, g) => {
    if (node.head) { const label = node.head.join(' ').trim(); for (const x of node.items ?? []) visit(x, label || g); return; }
    const name = (node.items ? node.items.map((x) => x.text).join(' ') : node.text ?? '').trim();
    if (name) out.push({ name, group: g });
  };
  for (const n of tree) visit(n, group);
  const PROP = { call: 'TEL', text: 'TEL', mail: 'EMAIL' };
  const cards = out.map((x) => ({ props: [{ name: 'FN', value: x.name },
    ...(out.length === 1 ? [...new Map(found.map((c) => [`${PROP[c.kind] ?? 'URL'}:${c.value}`, c])).values()].map((c) => ({ name: PROP[c.kind] ?? (c.kind === 'address' ? 'ADR' : 'URL'), ...(c.kind === 'address' ? { parts: ['', '', c.value, '', '', '', ''] } : { value: c.value }) })) : []),
    ...(x.group ? [{ name: 'CATEGORIES', list: [x.group] }] : [])] }));
  return { text: writeCards(cards), people: cards.length, groups: [...new Set(out.map((x) => x.group).filter(Boolean))] };
}
