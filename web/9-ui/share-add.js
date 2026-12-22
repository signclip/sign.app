// share-add.js — bring a sharing point in (paste, folder, one-click login) and give one out read-only.
//
// Purpose:   in:  ← paste: a link, a WebDAV address, a Nextcloud or Sciebo server (one click, then
//                  choose: ganzes Konto or one folder, step by step into subfolders), a password
//                  when one was asked for (straight into the keychain, never shown) ·
//                  Ordner wählen: a folder or a disk (folders.js), read and write · a sharing point with a moon
//                  (22.12., 8-join/tides.js): its domain, its link or its project.json – its hello comes, a tap says it.
//            out: a Nextcloud folder of mine, whole or only the strands that go there (its mini arcs), read-only:
//                  WebDAV-Adresse kopieren (to bring it in elsewhere; one per folder) · an Adresse (paste a
//                  cloud id: Sciebo, another Nextcloud; in the PWA too, via WebAppPassword). iCloud, Google Drive, OneDrive have no
//                  read-only share an app can make: there the way is a backup into their folder.
// Depends:   browser; 2-storage (spec, login-flow, nextcloud, routes); folders.js, system-share.js
// Test:      needs a browser; readPaste and give are tested (list.test.mjs, connect.test.mjs).
//            waiting shares: native app = one tap accepts in the background; PWA = one tap opens the own
//            Nextcloud to accept there. After giving to a cloud id: one tap opens the other side's page.
// Limits:    the browser blocks the one-click login and the pending-share API (CORS); a link per kind.

import { readPaste, gatewayParts } from '../2-storage/spec.js';
import { startLogin, waitLogin } from '../2-storage/login-flow.js';
import { Nextcloud, webdavUrl } from '../2-storage/nextcloud.js';
import { giveStrands, giveAll } from '../2-storage/routes.js';
import { connect, takeIn, acceptPage, pendingPage, myCloudId, cloudIdParts } from '../2-storage/connect.js';
import { newSource } from '../1-model/ids.js';
import { userId, appPasswordFor } from '../8-join/provision.js';
import { roleOf } from '../8-join/flow.js';
import { pointOf, pointAt, projectAddress } from '../8-join/tides.js';
import { timeLabel } from '../1-model/wavelet-name.js';
import { describeNew } from '../2-storage/sharing-points.js';
import { deviceKeys } from './device-keys.js';

/**
 * A folder brought in that is not a sharing point yet becomes one: its sharing-point.sign, this device as signer,
 * ambered (the card then shows the filled amber). Folders others described stay as they are (their waveletmark is checked).
 */
export async function makeSharingPoint(ctx, id) {
  const sp = [...ctx.s.open.values()].find((x) => x.entry.id === id);
  if (!sp?.store || sp.description) return false;
  const { markKnot } = await deviceKeys();
  const made = await describeNew(sp.store, { id, label: sp.entry.label, path: sp.entry.path, time: timeLabel(Date.now()),
    signer: { device: ctx.device, label: ctx.person.label, markKnot } }).catch(() => null);
  if (made) { sp.description = made; ctx.draw(); }
  return Boolean(made);
}
import { folders, canPick } from './folders.js';
import { copy } from './system-share.js';
import { bringInvitation } from './share-group.js';
import { pocket } from '../2-storage/pocket.js';

export async function clipboard() { // at most 1 s: a clipboard that asks and never answers must not swallow the tap
  const cap = globalThis.Capacitor?.Plugins?.Clipboard;
  const read = cap ? cap.read().then((r) => r.value) : navigator.clipboard.readText();
  return Promise.race([read, new Promise((_, no) => setTimeout(() => no(new Error('clipboard')), 1000))]);
}

/**
 * The one + card: whatever brings a sharing point in. A link, an address, a server, a cloud id, a group text or an
 * awaited password on the clipboard → bringIn; nothing usable there: the copy sign shakes. Folders and disks come
 * from a tap on this device's own card (pickFolder, 14.11.): the + is only for links.
 */
const SIGNER_KEY = /^q_[0-9A-Z]{16}\s+z_[0-9A-Z]{40,60}$/i, PERSON_CODE = /^sign-person\s+(n_[0-9A-Z]{16})$/i;
const PAPER = /^(?:[0-9A-HJKMNP-TV-Z]{4}[\s-]*){6}[0-9A-HJKMNP-TV-Z]{2}$/i; // the paper password as printed: 26 Crockford Base32 characters in groups of 4 (01.12.)
const MOON_LINE = /^q_[0-9A-Z]{16}\s+z_[0-9A-Z]{40,60}\s+[0-9A-Z]{100,108}$/i; // a device that reads for the moon: its check key and its view knot (gateway [Code SharingPoints]/compute.mjs prints it)
const usable = (s, text) => Boolean(s.waitSecret || s.giveTo || text.includes('\n') || readPaste(text) || pointOf(text) || MOON_LINE.test(text.trim()) || PAPER.test(text.trim()) || SIGNER_KEY.test(text.trim()) || PERSON_CODE.test(text.trim()));

/**
 * Without a tap (14.11.): is there something the + could take? → 'ready' | 'ghost'. The native app reads the clipboard;
 * the browser only when reading was allowed before (else it would ask).
 */
export async function peek(s) {
  if (s.waitSecret || s.giveTo) return 'ready';
  let text = '';
  try {
    const cap = globalThis.Capacitor?.Plugins?.Clipboard;
    const allowed = cap || (await navigator.permissions?.query?.({ name: 'clipboard-read' }).then((p) => p.state === 'granted', () => false));
    if (allowed) text = (await clipboard()) ?? '';
  } catch { /* empty or not allowed */ }
  return usable(s, text) ? 'ready' : 'ghost';
}

/** How long the + shows the clipboard's sign after a tap with nothing fitting there (10.12.): 1.4 s. */
export const HINT_MS = 1400;
/**
 * server (10.12., review – the 14.11. way, lost in the rewrite of 16.11.): + held with nothing fitting on the clipboard =
 * log in at the project's own Nextcloud (its tide's server, one click in the browser) – how a new moon device comes in.
 */
export async function addNew(ctx, { server = null } = {}) {
  let text = '';
  try { text = (await clipboard()) ?? ''; } catch { /* no permission: the same as empty */ }
  if (usable(ctx.s, text)) return bringIn(ctx);
  if (server) return loginAt(ctx, server);
  // nothing fitting on the clipboard (10.12., user: „kurze visuelle response und das abstrakte Icon für Zwischenablage“): the +
  // shakes and turns into the clipboard's sign for 1.4 s – copy a link, a server, a paper, then + (before: silence, the new
  // account of 16.11. was lost in the rewrite)
  ctx.s.clip = 'ghost'; ctx.s.shake = 'add:new'; ctx.s.clipHint = true; ctx.draw();
  navigator.vibrate?.([8, 60, 8]);
  setTimeout(() => { ctx.s.shake = null; ctx.draw(); }, 400);
  setTimeout(() => { ctx.s.clipHint = false; ctx.draw(); }, HINT_MS);
  return null;
}

/** ← paste. ctx: { s, keychain, edit, load, say, t } (share-mount.js). */
/**
 * A pasted text that carries a link and its password together (14.11.) → { text, secret }. The password is a line
 * "Passwort: …" / "Password: …", or the one word beside a single link (next line or after a space; no spaces in it).
 * Everything else is left as it was. The password goes straight into the keychain, never shown.
 */
export function splitSecret(pasted) {
  let rest = String(pasted ?? '').split('\n').map((l) => l.trim()).filter(Boolean);
  let secret = null;
  rest = rest.filter((l) => {
    const m = /^(?:passwor[dt]|kennwort|pw)\s*[:=]\s*(\S.*)$/i.exec(l);
    if (m) secret = m[1].trim();
    return !m;
  });
  const isLink = (l) => /^https?:\/\//.test(l);
  const links = rest.filter(isLink);
  if (!secret && links.length === 1) {
    const other = rest.filter((l) => !isLink(l));
    if (rest.length === 2 && !/\s/.test(other[0])) { secret = other[0]; rest = links; }
    else if (rest.length === 1 && /^\S+\s+\S+$/.test(rest[0])) { const [url, word] = rest[0].split(/\s+/); secret = word; rest = [url]; }
  }
  return { text: rest.join('\n'), secret };
}

/** Moon, Atlas or Groups – of the project, or of a further sharing point whose server this is (22.12.). */
const roleHere = (ctx, { server, user }) => (ctx.roleAt ? ctx.roleAt({ server, user })?.role ?? null : roleOf(user, ctx.project ?? {}));

export async function bringIn(ctx, given = null) { // given: a text instead of the clipboard (a moved sharing point followed, 15.11.)
  const { s, keychain, edit, say, t } = ctx;
  let pasted = '';
  try { pasted = given ?? await clipboard(); } catch { return say(t('notReachable')); }
  const point = !s.waitSecret && ctx.bringPoint ? pointOf(pasted) : null; // a sharing point with a moon (22.12., 8-join/tides.js): its link, or its project.json as text
  if (point) return ctx.bringPoint(point);
  const { text, secret } = s.waitSecret ? { text: pasted, secret: null } : splitSecret(pasted); // link and password in one text
  if (text.includes('\n') && await bringInvitation(ctx, text, secret)) return say(t('share')); // a group invitation: name, read link, drop link
  if (s.waitSecret) { // the password a sharing point asked for (given privately): straight into the keychain, never shown
    for (const id of [s.waitSecret, ...(s.waitSecretAlso ?? [])]) await keychain.set(id, text.trim());
    s.lastSecret = s.waitSecret;
    s.waitSecret = null;
    s.waitSecretAlso = null;
    await ctx.load(); // a tide waiting for its password: the hello goes out now (joinProject)
    if (ctx.confirmed && /^confirm /.test(String(ctx.s.lastSecret ?? ''))) return ctx.confirmed(); // the Moon password (20.11.): Atlas, Groups, the waiting join go on
    return say(t('copied'));
  }
  if (s.giveTo) return giveOut(ctx, s.giveTo, text.trim());
  if (MOON_LINE.test(text.trim())) return addMoon(ctx, text.trim()); // moon: a device without a person that reads for the project (30.11.)
  if (PAPER.test(text.trim()) && ctx.withPaper) { // the paper password (01.12.): every ambered sharing point with a paper line opens
    const { askThoughts } = await import('./thoughts-ask.js'); // paper = view knot, it opens; with my thoughts its mark knot writes this phone in (09.12.); closed = open only
    const thoughts = await askThoughts({ say: { ask: t('thoughts.ask') } });
    const r = await ctx.withPaper(text.trim(), thoughts);
    const atTide = thoughts && ctx.moonStore?.() ? await addSigner(ctx, text.trim(), { quiet: true, thoughts }).catch(() => false) : false; // the moon's paper (08.12.): its mark knot certifies this device at the tide – it counts after 48 h, the moon phone can say no
    if (r.added?.length || atTide) return say(t('amber.paperSigns', { n: r.opened.length }));
    return say(r.opened.length ? t('amber.paperIn', { n: r.opened.length }) : t(r.tried ? 'amber.paperNone' : 'amber.paperNothing'));
  }
  if (SIGNER_KEY.test(text.trim())) return addSigner(ctx, text.trim()); // moon: a second device
  const back = PERSON_CODE.exec(text.trim())?.[1]?.toUpperCase().replace(/^N_/, 'n_'); // a person comes back from her paper (15.11.): her ID here, the hello carries it, the moon finds her account by it
  if (back) return globalThis.signPersons?.adopt(back) ? location.reload() : say(t('notReachable'));
  const what = readPaste(text);
  if (!secret && ctx.bringPoint && (!what || ['login', 'webdav'].includes(what.kind)) && projectAddress(text)) { // a domain or a page (22.12.): the sharing point it names, else what stands there itself
    s.flash = 'add:new'; ctx.draw();
    const there = await pointAt(text) ?? await ctx.bucketOfMine?.(text) ?? null;
    s.flash = null; ctx.draw();
    if (there) return ctx.bringPoint(there);
  }
  if (!what) return say(t('menu.paste'));
  if (what.kind === 'cloud') { // a cloud id brought in: its shares to me are taken in by themselves
    const host = what.cloudId.slice(what.cloudId.lastIndexOf('@') + 1);
    return edit({ add: { label: host, path: `cloud:${what.cloudId}`, id: newSource() } });
  }
  if (what.kind === 'nextcloud' && !what.folder && secret && roleHere(ctx, what)) return bringRole(ctx, what, secret); // Atlas, Groups: made in the browser, brought in with their own password (20.11.)
  const id = newSource();
  if (what.kind === 'gateway') { // object storage (22.11.): a folder inside my own sharing point there opens with my grant
    const mine = s.entries.find((e) => { const p = gatewayParts(e.path), q = gatewayParts(what.path); return p && q && !p.side && p.base === q.base && q.prefix.startsWith(p.prefix); });
    const grant = what.grant ?? (mine ? await keychain.get(mine.id).catch(() => null) : null);
    if (!grant) return say(t('notReachable'));
    await keychain.set(id, grant);
  }
  if (secret) await keychain.set(id, secret); // came with the link: the folder opens at once
  if (what.kind === 'login') return loginAt(ctx, what.server, id);
  await edit({ add: { path: what.path, id }, marks: ['show'] });
  const sp = [...s.open.values()].find((x) => x.entry.id === id);
  try { await sp.store.list('chain/'); } catch { s.waitSecret = id; return say(t('menu.secret')); }
  await makeSharingPoint(ctx, id); // a new, writable folder becomes a sharing point (waveletmarked by this device)
}

/**
 * Atlas or Groups (20.11., user: made by hand in the browser, brought in with the password they already have): the
 * account link and its password copied together, then +. The password only asks Nextcloud for an app password for this
 * device; that one opens and writes the wavelets, the password itself is not kept. The account shows as its circle upper
 * left, as after the one-click login. Nothing about the account changes.
 */
async function bringRole(ctx, what, password) {
  const { keychain, edit, say, t } = ctx;
  let appPassword;
  try { appPassword = await appPasswordFor({ server: what.server, user: what.user, password }); } catch { return say(t('notReachable')); } // wrong password or no network: nothing kept
  const id = newSource();
  await keychain.set(id, appPassword);
  await edit({ add: { label: what.user, path: webdavUrl(what.server, what.user, ''), id } });
  ctx.show?.(true);
  return say(t('menu.account'));
}

/**
 * Log in at a Nextcloud (Login Flow v2): its page opens in the system browser, the server makes an app password for
 * this device, the app waits for it (every 2 s), keeps it in the keychain, then shows the account's folders to pick.
 * Also the moon's own way (14.11.): hold the copy sign / + = log in at the project's server, no clipboard needed.
 */
export async function loginAt(ctx, server, id = newSource()) {
  const { say, t } = ctx;
  let step = '1 start';
  try {
    const { login, poll } = await startLogin(server);
    step = '2 wait';
    pocket.set(PENDING, { poll, id, at: Date.now() }); // Android may close the app while the browser is open
    say(t('menu.wait'));
    await openPage(login); // the native app: the system browser (window.open does nothing in its web view)
    const got = await waitLogin(poll);
    step = '3 folders';
    return await finishLogin(ctx, got, id);
  } catch (err) { return loginFailed(ctx, err, step); }
}

const PENDING = 'sign.pendingLogin';
function loginFailed({ say, t }, err, step = '') { // the browser is blocked (CORS); in the app: which step failed, short, to find it
  const why = `${step} ${String(err?.message ?? err)}`.trim().slice(0, 90);
  return say(globalThis.Capacitor?.isNativePlatform?.() ? `${t('notReachable')} · ${why}` : t('menu.native'));
}

/** Back in the app after the browser (or the app was restarted meanwhile): a login still open goes on (≤ 20 min). */
export async function resumeLogin(ctx) {
  let p = null;
  p = pocket.json(PENDING, null);
  if (!p || Date.now() - p.at > 20 * 60 * 1000) return null;
  let step = '2 wait (again)';
  try { const got = await waitLogin(p.poll); step = '3 folders'; return await finishLogin(ctx, got, p.id); } catch (err) { return loginFailed(ctx, err, step); }
}

/**
 * The login is through: the app password goes into the keychain; then the folders that matter are taken at once (15.11.):
 * the tide (a folder with hello/ and join/, for the moon) and Sign/ (each account's own). Only if neither is there,
 * the account's folders are shown to choose.
 */
async function finishLogin(ctx, got, id) {
  const { s, keychain, say, t, edit } = ctx;
  pocket.remove(PENDING);
  globalThis.Capacitor?.Plugins?.Browser?.close?.().catch?.(() => {}); // logged in: back to the app by itself
  await keychain.set(id, got.appPassword);
  got = { ...got, user: await userId({ server: got.server, user: got.user, password: got.appPassword }) }; // the id, not the typed login (16.11.): the WebDAV path needs it
  if (roleHere(ctx, got)) { // Moon, Atlas, Groups (16.11.): an account, no folder to choose; it shows as its circle upper left
    await edit({ add: { label: got.user, path: webdavUrl(got.server, got.user, ''), id } });
    ctx.show?.(true);
    return say(t('menu.account'));
  }
  const account = { kind: 'nextcloud', server: got.server, user: got.user, folder: '' };
  const { store } = connect(account, { secret: got.appPassword });
  const root = await store.folders('');
  const name = (f) => f.replace(/\/$/, '').split('/').pop();
  const isTide = (list, at = '') => list.includes(`${at}hello/`) && list.includes(`${at}join/`);
  let tide = isTide(root) ? '' : null;
  for (const f of root.slice(0, 20)) { if (tide !== null) break; if (isTide(await store.folders(f).catch(() => []), f)) tide = f; }
  const sign = root.find((f) => /^sign\/?$/i.test(f));
  // the person chooses (15.11.): the folders found go first and are taken with one tap — the tide (hello/, join/) first, then Sign/
  const suggest = [...(tide !== null ? [tide] : []), ...(sign && sign !== tide ? [sign] : [])];
  s.browse = { id, server: got.server, user: got.user, store, at: '', inside: [...suggest, ...root.filter((f) => !suggest.includes(f))], suggest };
  ctx.show?.(true);
  ctx.draw?.();
  return say(t('menu.account'));
}

/**
 * Moon (14.11.): another signer for the tide, so a changed moon device needs no new app.
 *   "q_… z_…" on the clipboard (the check key of a second device) → this device certifies it.
 *   the paper password with my thoughts (its mark knot, 09.12.) → the paper certifies THIS device (the moon phone was
 *   lost); it counts after 48 h, the moon phone may object meanwhile (8-join/signers.js).
 * Needs the moon's own folder (hold + = log in). The certificate goes to join/signer/ of the tide.
 */
export async function addSigner(ctx, text, { quiet = false, thoughts = null } = {}) {
  const store = ctx.moonStore?.();
  if (!store) return quiet ? false : ctx.say(ctx.t('notReachable'));
  const { deviceKeys } = await import('./device-keys.js');
  const { certify, markKnot } = await import('../8-join/signers.js');
  const me = await deviceKeys();
  const self = { id: ctx.device, key: me.markKnot.public, label: ctx.person.label, privateKey: me.markKnot.privateKey };
  const word = PAPER.test(text) && thoughts ? text : null;
  if (PAPER.test(text) && !thoughts) return false; // the paper alone decides nothing (09.12.)
  const [q, z] = text.split(/\s+/);
  const cert = word ? await certify({ by: await markKnot(word, thoughts), signer: self, person: ctx.person })
    : await certify({ by: self, signer: { id: q, key: z.slice(2), label: 'Gerät' }, person: ctx.person });
  await store.write(cert.path, new TextEncoder().encode(cert.text));
  return quiet ? true : ctx.say(ctx.t('copied')); // done: the card flashes
}

/**
 * Moon (30.11.): a device that reads for the project without being a person – the service that computes for atlas
 * prints "q_… z_… <view knot>" at its start (gateway [Code SharingPoints]/compute.mjs, index.mjs). This device names it in the tide's
 * description (8-join/key-for.js nameMoon): from then on an ambered sharing point whose person consents gives it her key.
 * It gets no certificate: it answers no hello and ambers nothing the join believes.
 */
export async function addMoon(ctx, text) {
  const store = ctx.moonStore?.();
  if (!store) return ctx.say(ctx.t('notReachable'));
  const { deviceKeys } = await import('./device-keys.js');
  const { nameMoon } = await import('../8-join/key-for.js');
  const [q, z, viewKnot] = text.split(/\s+/), me = await deviceKeys();
  await nameMoon({ store, signer: { device: ctx.device, markKnot: me.markKnot, label: ctx.person.label }, moon: { id: q, key: z.slice(2), viewKnot: viewKnot.toUpperCase(), label: 'Atlas' }, time: timeLabel(Date.now()) });
  return ctx.say(ctx.t('copied')); // done: the card flashes
}

/** Ordner wählen: a folder or disk, read and write, brought into Similar. volume (05.12.): a drive plugged into the phone – the picker opens there. */
export async function pickFolder(ctx, { volume = null } = {}) {
  if (!canPick()) return ctx.say(ctx.t('menu.native'));
  const id = newSource();
  try {
    const { name } = await folders.pick(id, { volume });
    await ctx.edit({ add: { label: name, path: `folder:${name}`, id }, marks: ['show', 'write'] });
    await makeSharingPoint(ctx, id);
  } catch { /* the person closed the picker */ }
}

/**
 * Give card n out read-only: how = 'link' → links on the clipboard · 'address' → wait for a paste ·
 * a cloud id (from bringIn) → shared to it. Only the kinds of the card (all when none chosen).
 */
export async function giveOut(ctx, n, how) {
  const { s, keychain, say, t } = ctx;
  if (how === 'address') { s.giveTo = n; return say(t('menu.paste')); }
  s.giveTo = null;
  const sp = s.open.get(n);
  if (sp?.spec?.kind === 'link') { // a link (a group's read link): it is itself the way in
    await copy(sp.entry.path);
    return say(t('copied'));
  }
  try {
    const nc = new Nextcloud({ server: sp.spec.server, user: sp.spec.user, password: await keychain.get(sp.entry.id) });
    const cardKinds = ctx.cardOf(n)?.kinds ?? [];
    const kinds = cardKinds.length && cardKinds.length < 4 ? cardKinds : []; // the strands that go there, else the whole folder
    const to = how === 'link' ? 'link' : readPaste(how)?.cloudId;
    if (!to) return say(t('menu.paste'));
    const root = sp.spec.folder;
    const given = kinds.length ? await giveStrands(nc, { root, kinds, to }) : await giveAll(nc, { root, to });
    if (to === 'link') await copy(given.map((g) => g.webdav).join('\n')); // WebDAV addresses, read-only, no account
    else s.acceptThere = { url: acceptPage(to), label: new URL(acceptPage(to)).host }; // one tap → their page to accept
    say(t(to === 'link' ? 'copied' : 'share'));
  } catch { say(t('notReachable')); } // WebAppPassword missing or the address not entered there
}

/** After a login: chips to choose what to bring in. → [{ label, go }] · ganzes Konto / diesen Ordner, then subfolders. */
export function browseChips(ctx) {
  const { s, edit, t } = ctx, b = s.browse;
  const nameOf = (folder) => folder.replace(/\/$/, '').split('/').pop();
  const take = (at) => {
    s.browse = null;
    const folder = at.replace(/\/$/, '');
    return edit({ add: { label: at ? nameOf(at) : b.user, path: webdavUrl(b.server, b.user, folder), id: b.id }, marks: ['show', 'write'] })
      .then((r) => { ctx.loggedIn?.({ server: b.server, user: b.user }); return r; }); // a sharing point with a moon (22.12.): I am within, no hello is needed
  };
  const into = async (at) => { b.at = at; b.inside = await b.store.folders(at); ctx.draw(); };
  return [
    { label: b.at ? `${nameOf(b.at)} ✓` : `${b.user} ✓`, go: () => take(b.at) }, // this folder (or the whole account) as it is
    ...(b.at ? [{ label: '↑', go: () => into(b.at.replace(/[^/]+\/$/, '')) }] : []),
    ...b.inside.map((f) => (b.suggest?.includes(f) && !b.at
      ? { label: f ? nameOf(f) : b.user, go: () => take(f), found: true } // found by its folders: one tap takes it
      : { label: nameOf(f), go: () => into(f) })),
  ];
}

/** Open a page outside the app: the system browser in the native app, a new tab in the PWA. */
export async function openPage(url) {
  const browser = globalThis.Capacitor?.Plugins?.Browser;
  if (browser) return browser.open({ url });
  return globalThis.open?.(url, '_blank');
}

/**
 * Shares waiting for me in my own Nextcloud (sent from another Nextcloud or Sciebo).
 * → [{ n (my Nextcloud card), share }] · empty when nothing waits or the browser is blocked (CORS).
 */
export async function waitingShares(ctx) {
  const { s, keychain } = ctx;
  const out = [];
  for (const [n, sp] of s.open) {
    if (sp.spec?.kind !== 'nextcloud' || sp.store?.readOnly) continue;
    try {
      const nc = new Nextcloud({ server: sp.spec.server, user: sp.spec.user, password: await keychain.get(sp.entry.id) });
      for (const share of await nc.pending()) out.push({ n, share });
    } catch { /* the PWA cannot ask (CORS); the native app can */ }
  }
  return out;
}

/**
 * Tap on a waiting share: native app = accept it in the background and bring the folder in as a
 * sharing point; PWA = open my own Nextcloud's page to accept it there.
 */
export async function acceptWaiting(ctx, { n, share }) {
  const { s, keychain, edit, say, t } = ctx;
  const sp = s.open.get(n);
  const secret = await keychain.get(sp.entry.id);
  const nc = new Nextcloud({ server: sp.spec.server, user: sp.spec.user, password: secret });
  try {
    const entry = await takeIn(nc, share, { newId: newSource });
    await keychain.set(entry.id, secret); // reached with the same login as my own Nextcloud
    await edit({ add: entry, marks: ['show'] });
    return say(`${t('share')} ← ${share.owner}`);
  } catch {
    return openPage(pendingPage(sp.spec.server)); // accept it there; it then shows as a folder in my account
  }
}

/**
 * Tap on an expected account (cloud:…): my own Nextcloud's cloud id goes onto the clipboard and its
 * server opens, where the folder is shared to that id; my app then takes it in by itself.
 */
/** A cloud id from what was pasted: an id itself, or another Nextcloud account's address (user@host). */
export function cloudIdOf(pasted) {
  if (pasted?.kind === 'cloud') return pasted.cloudId;
  if (pasted?.kind === 'nextcloud' && pasted.user) return `${pasted.user}@${new URL(pasted.path).host}`;
  return null;
}

/**
 * My Nextcloud card n given out read-only to an account (cloud id): it comes in as a card (if new), a line from
 * my card shows the share, a tap on it opens that account's page to accept (askAccount).
 */
export async function giveToAccount(ctx, n, cloudId) {
  let m = ctx.s.entries.findIndex((e) => e.path === `cloud:${cloudId}`) + 1;
  if (!m) {
    await ctx.edit({ add: { label: cloudId.slice(cloudId.lastIndexOf('@') + 1), path: `cloud:${cloudId}`, id: newSource() } });
    m = ctx.s.entries.findIndex((e) => e.path === `cloud:${cloudId}`) + 1;
  }
  if (m) await ctx.edit({ rule: { from: n, to: m, mark: 'show', kinds: [] }, on: true });
  await giveOut(ctx, n, cloudId);
  ctx.s.acceptThere = null; // the account's own card leads to its page now
}

export async function askAccount(ctx, n) {
  const entry = ctx.s.entries[n - 1];
  const cloudId = entry.path.slice(6);
  if (ctx.all().some((t) => t.giveTo?.includes(n))) return openPage(acceptPage(cloudId)); // I shared to it: accept there
  const mine = [...ctx.s.open.values()].find((sp) => sp.spec?.kind === 'nextcloud' && !sp.store?.readOnly);
  if (!mine) return loginAt(ctx, cloudIdParts(cloudId).remote); // no own Nextcloud yet (14.11.): log in there, not just its page
  await copy(myCloudId(mine.spec.server, mine.spec.user));
  return openPage(`${cloudIdParts(cloudId).remote}/index.php/apps/files/`);
}

/** Waiting shares from accounts I brought in (cloud:…) → taken in without a tap (native app). */
export function expectedOf(ctx, waiting) {
  const expected = ctx.s.entries.filter((e) => e.path?.startsWith('cloud:')).map((e) => cloudIdParts(e.path.slice(6)));
  return waiting.filter(({ share }) => expected.some((x) => share.owner === x.owner && String(share.remote).replace(/\/$/, '').startsWith(x.remote)));
}
