// share-login.js — whose login it is and what stands in its nest: my own account's, or that of someone within, for the moon (01.01.).
//
// Purpose:   person  ← on my own circle, the chip „Passwort“ (open-ask.js openChips): name and number of my account, a tap copies. A number of
//                    my own is typed there, digits alone. In the app it counts at once; where the app is a page, or this device does
//                    not know the number that counts, my moon sets it at its next look (8-join/number-note.js) – until then the one from before goes on
//            moon    a person looked at in within: the chip at her single view opens her login, with the number that counts: the number belongs to this
//                    app alone, so the moon may read it, also one she chose. Nobody here knows it (an account from before 28.12., one set on the
//                    Nextcloud's own page): „neue Zahl“ draws one. Beside it the moon's phone has a way in of its own, listed at her
//                    Nextcloud as „Sign (Moon)“: the Nextcloud app opens with it, whatever number counts later
//                    a hello looked at: the chip with the device's code asks whose device it is (whoseDevice) – the accounts within as rows
// Depends:   8-join (own-password, number-note, provision), 2-storage (nextcloud), login-nest.js, share-number.js, device-keys.js
// Test:      tests/login.test.mjs, tests/number.test.mjs
// Limits:    a Nextcloud account alone: one in a bucket has no login · the app opens by its link on Android (nc://login, read
//            01.01. in the Nextcloud app's own source); an iPhone or iPad has no such link: its login page opens in the browser

import { accessId, loginId, LEAST, counts, dropAccess, enters, keepAccess, loginPage, setNumber, wrongNumber } from '../8-join/own-password.js';
import { forgetTold, numberNow, toldNumber } from '../8-join/number-note.js';
import { appPasswordFor, inBrowser } from '../8-join/provision.js';
import { loginLink } from '../2-storage/nextcloud.js';
import { sayNumberTo } from './share-group.js';
import { fileNumbers, newNumberFor } from './share-number.js';
import { deviceKeys } from './device-keys.js';
import { loginNest, inFours } from './login-nest.js';
import { copy } from './system-share.js';
import { note as debugNote } from './debug.js';

const host = (server) => { try { return new URL(server).host; } catch { return String(server); } };
const android = () => /android/i.test(globalThis.navigator?.userAgent ?? '');

/** The account in text, to keep it somewhere: server, name, number. */
export const loginText = ({ server, user, password }, t) => [server, `${t('login.name')}: ${user}`, `${t('login.password')}: ${password}`].join('\n');

/** The Nextcloud app was asked for and this page is still in front: it is not there. → what the chip says then */
const appMissing = async (t) => { await new Promise((done) => setTimeout(done, 1600)); return globalThis.document?.visibilityState === 'visible' ? t('login.noApp') : null; };
/** What opens the Nextcloud as this account: its app on Android, by its own login link, else its login page with the name filled in and the number on the clipboard. */
const nextcloudChip = ({ server, user }, word, t) => (android() ? { label: t('login.open'), page: loginLink(server, encodeURIComponent(user), encodeURIComponent(word)), go: () => appMissing(t) }
  : { label: t('login.open'), page: loginPage(server, user), go: () => { copy(word); } });
const copyChip = (login, t) => ({ label: t('login.copy'), go: async () => ((await copy(loginText(login, t))) ? t('copied') : null) });
const rowsOf = ({ server, user, password }, t) => [{ label: `${host(server)} · ${t('login.name')}`, value: user },
  ...(password ? [{ label: t('login.password'), value: password, shown: inFours(password) }] : [])];

/** What the moon knows of the login of someone within → { server, user, password (the number that counts, or null: nobody here knows it), access (its own way in) }; throws when the Nextcloud does not answer. */
export async function loginWithin(ctx, { store, folder = null, user }) {
  const { server } = ctx.moon, keys = await deviceKeys();
  const [password, had] = await Promise.all([numberNow(store, { server, folder, user }, keys.viewKnot.privateKey), ctx.keychain.get(accessId(server, user)).catch(() => null)]);
  const open = had ? await counts({ server, user, password: had }) : false;
  let access = open ? had : null;
  if (had && !open) await dropAccess(ctx, user); // ended at her Nextcloud, or by a Nextcloud app that logged out with it
  if (!access && password && !inBrowser()) access = await keepAccess(ctx, { server, user, password }).catch(() => null); // an account from before 01.01.: taken now
  return { server, user, password, access };
}

/**
 * Moon: the nest of someone within. folder: hers in within/ – her number is found in one look; one she sent just now is taken in first. anew: a look at the
 * whole tide (share-tide.js) – only where no number counts that lies there: a device that joined just now may still stand in hello/ itself.
 */
export async function showWithin(ctx, { store, folder = null, user, name, anew: lookAnew = async () => {} }) {
  const { t } = ctx, nest = loginNest({ title: name, note: '…', said: t }), read = () => loginWithin(ctx, { store, folder, user }).catch(() => null);
  await fileNumbers(ctx, store).catch(() => 0);
  let login = await read();
  if (login && !login.password && nest.shown) { await lookAnew().catch(() => null); login = await read(); }
  if (!nest.shown) return null;
  const show = (note = '') => {
    const way = android() ? login.access ?? login.password : login.password; // its way in is an app password: the Nextcloud app takes it, a login page does not
    nest.fill({ rows: rowsOf(login, t), note: note || (login.password ? '' : t('login.none')),
      chips: [...(login.password ? [copyChip(login, t)] : [{ label: t('login.anew'), go: anew }]), ...(way ? [nextcloudChip(login, way, t)] : [])] });
  };
  const anew = async () => {
    nest.fill({ rows: rowsOf(login, t), note: '…' });
    const why = await newNumberFor(ctx, { store, folder, user }).then((x) => { Object.assign(login, x); return ''; }, (err) => t('login.refused', { why: String(err?.message ?? err) }));
    if (!why && !login.access && !inBrowser()) login.access = await keepAccess(ctx, login).catch(() => null);
    if (!why) navigator.vibrate?.(20);
    if (nest.shown) show(why);
  };
  if (login) show(); else nest.fill({ note: t('notReachable') });
  return nest;
}

/** Moon: whose device says this hello (01.01., user: „dass ich als Moon einem Gerät den Zugang zu einem bestehenden nextcloudkonto gebe“)? The accounts within as rows, her name first; a tap chooses(folder). → the nest */
export function whoseDevice(ctx, { code, name = '', accounts, choose }) {
  const { t } = ctx, same = (a) => (a.name === name ? 0 : 1), twice = (a) => accounts.filter((x) => x.name === a.name).length > 1;
  const sorted = [...accounts].sort((a, b) => same(a) - same(b) || String(a.name).localeCompare(String(b.name)) || a.folder.localeCompare(b.folder));
  return loginNest({ title: t('hello.device', { code }), note: t(accounts.length ? 'hello.whose' : 'hello.nobody', { code }), said: t,
    rows: sorted.map((a) => ({ label: twice(a) ? /!\(([^()]*)\)$/.exec(a.folder)?.[1]?.slice(2, 6) ?? '' : '', value: a.name, go: () => choose(a.folder) })) }); // two of one name: told apart by their ID, as in the single view
}

/** Where a number I asked my moon for is remembered until it counts. */
const askedId = (server, user) => `asked ${loginId(server, user)}`;
const AGAIN_MS = 5 * 60_000, tried = new Map(); // … and when it was tried here: once in 5 min, a wrong login is one of the ten tries this address has in 30
/** The app password this device goes in with, from the card of my own folder there. */
async function myAccess(ctx, { server, user }) {
  const entry = [...(ctx.s?.open?.values() ?? [])].find((x) => x.spec?.kind === 'nextcloud' && x.spec.server === server && x.spec.user === user)?.entry;
  return entry ? ctx.keychain.get(entry.id).catch(() => null) : null;
}

/** Person: the login of my own account. account: { server, user, label: the tide it came through } → the nest, or null (no Nextcloud account here) */
export async function showMine(ctx, account) {
  const { t, keychain } = ctx;
  if (!account?.server || !account.user) return null;
  const { server, user, label } = account, id = loginId(server, user), page = inBrowser(), nest = loginNest({ title: ctx.person?.label || t('login.name'), note: '…', said: t });
  const [kept, asked, access, keys] = await Promise.all([keychain.get(id).catch(() => null), keychain.get(askedId(server, user)).catch(() => null), myAccess(ctx, account), deviceKeys()]);
  const told = access ? await toldNumber({ server, user, password: access }, keys.viewKnot.privateKey).catch(() => null) : null; // what the moon wrote last is the newest
  const login = { server, user, password: null };
  try {
    for (const password of [told?.password, kept]) if (password && await counts({ server, user, password })) { login.password = password; break; }
    const mine = `${user} ${asked}`;
    if (!login.password && asked && !(Date.now() - tried.get(mine) < AGAIN_MS)) { // no other one counts: my moon has just set it and has yet to say so
      tried.set(mine, Date.now());
      if (await enters({ server, user, password: asked })) login.password = asked;
    }
  } catch { if (nest.shown) nest.fill({ note: t('notReachable') }); return nest.shown ? nest : null; }
  if (login.password && login.password !== kept) await keychain.set(id, login.password).catch(() => {});
  let waits = asked && asked !== login.password && told?.not !== asked ? asked : null; // my moon has not looked yet
  if (asked && !waits) await keychain.remove?.(askedId(server, user)).catch(() => {});
  if (!nest.shown) return null;

  const set = async (next) => {
    const why = await (!page && login.password ? setMine(next) : askMoon(next)).catch((err) => { debugNote({ method: 'number', where: label ?? '', error: String(err?.message ?? err).slice(0, 200), ms: 0 }); return null; });
    if (why == null) return t('notReachable'); // it could not be asked: nothing changed
    if (why) return t('login.refused', { why });
    navigator.vibrate?.(20);
    return '';
  };
  /** The app, and this device knows the number that counts: mine counts at once, and my moon hears of it. */
  const setMine = async (next) => {
    const why = await setNumber(login, user, next);
    if (why) return why;
    login.password = next; waits = null;
    await keychain.set(id, next);
    await forgetTold(login); // what was told there is over; the moon writes it anew for all my devices
    await sayNumberTo(ctx, label, { user, password: next, set: true }).catch(() => {}); // not to be reached now: the moon sees that another one counts, and draws one when it wants to
    show(t('login.set'));
    return '';
  };
  const askMoon = async (next) => {
    if (!(await sayNumberTo(ctx, label, { user, password: next, set: false }))) return null; // no moon shows itself at that tide now
    await keychain.set(askedId(server, user), next);
    waits = next;
    show();
    return '';
  };
  const show = (note = '') => nest.fill({ rows: rowsOf(login, t),
    note: note || (waits ? t('login.waits', { number: inFours(waits) }) : asked && told?.not === asked ? t('login.refused', { why: told.why }) : t(login.password ? 'login.moonToo' : 'login.unknown')),
    field: { ask: t('login.ask'), go: t('login.go'), least: LEAST, more: (n) => t('login.more', { n }), wrong: (n) => (wrongNumber(n) ? t('login.simple') : ''), set },
    chips: [...(login.password ? [copyChip(login, t)] : []),
      // in the app the Nextcloud app gets a way in of its own, so it goes on when I set another number
      ...(login.password && !page && android() ? [{ label: t('login.open'), go: async () => { globalThis.location.href = loginLink(server, encodeURIComponent(user), encodeURIComponent(await appPasswordFor(login, { as: 'Nextcloud App' }))); return appMissing(t); } }]
        : login.password ? [nextcloudChip(login, login.password, t)] : [])] });
  show(asked && asked === login.password ? t('login.set') : '');
  return nest;
}
