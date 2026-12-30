// share-accounts.js — what Moon, Atlas and Groups do in the sharing menu (15.11., out of share-mount.js).
//
// Purpose:   Atlas counts every account's Sign/ and keeps the summary to itself (28.11., user: it stays at atlas – the
//            moon is a person like any other) · Moon: the accounts with their space (↓ rests, ↑ wakes, apart/together = more/less space), one account with its
//            devices and groups · Groups: a new group folder named by the context words.
//            Given (27.11., user: B): in an account looked at, every group where this person gave the moon her view
//            (2-storage/amber-keys.js giveView) as a card "(Kino) ✓"; tap = her wavelets of that group come into Similar
//            like any sharing point (read only), tap again = out. The moon account's bubble shows how many persons gave
//            the moon something. Looked through: ≤ 30 group folders, one listing of amber/knot/ each, at most every 5 min.
// Depends:   8-join (provision, join, known), 3-index/atlas.js, share-group.js (makeOrRenew)
// Test:      tests/ui.test.mjs
// Limits:    ≤ once an hour counted (EVERY_MS) · the accounts of one group (project.json group).

import { devicesOf, quietDevice } from '../8-join/join.js';
import { accountTakes } from '../8-join/known.js';
import { nextQuota, sharedWithMe, shareFolder, makeFolder, matchAccounts, sharesOf, unshare, findPeople } from '../8-join/provision.js';
import { listAccounts, setQuota, setEnabled, groupsOf, setGroup, held, quietDeviceThere } from '../8-join/accounts.js'; // Nextcloud, the object storage, or both (27.11.)
import { summarize, readSummary, SUMMARY, EVERY_MS } from '../3-index/atlas.js';
import { makeOrRenew, groupOf, signerOf, locateIn } from './share-group.js';
import { answerFor, withHello } from '../8-join/join.js';
import { readName } from '../1-model/wavelet-name.js';
import { WebDavStore } from '../2-storage/webdav.js';
import { webdavUrl } from '../2-storage/nextcloud.js';
import { shown } from '../1-model/time.js';
import { openKeys } from '../2-storage/amber-keys.js';
import { AmberedStore } from '../2-storage/amber-store.js';
import { signerKeys } from '../2-storage/sharing-point.js';
import { descriptionNow } from '../2-storage/sharing-point.js';
import { deviceKeys } from './device-keys.js';
import { readHello } from '../8-join/join.js';
import { ReadOnlyStore } from '../2-storage/connect.js';
import { pocket } from '../2-storage/pocket.js';
import { openGiven } from '../8-join/key-for.js';
import { coveAll } from '../8-join/cove-all.js';

export const GIVEN_GROUPS = 30, GIVEN_MS = 5 * 60_000; // groups looked through for views given to the moon; how often

const dec = new TextDecoder();

/** ctx: the sharing menu's · words(): the context words · onLookAll(items) · project. */
export function accountPart(ctx, { words, onLookAll, project }) {
  const { s, say, t } = ctx;
  const draw = () => ctx.draw();
  const moonStore = () => ctx.moonStore?.() ?? null;
  /**
   * atlas (14.11.): every account's Sign/ is shared read only with atlas; atlas counts what lies there and writes
   * the summary (summary/accounts.json) into its own files. 28.11. (user): it stays at atlas – a share of summary/
   * to anyone (the moon, until 28.11.) is taken back here. The same with a Nextcloud beside the object storage or
   * the object storage alone: the moon never reads it. ≤ once an hour.
   */
  async function atlasCount(login, { now = false } = {}) {
    let last = 0;
    last = Number(pocket.get('sign.atlasAt') || 0);
    if (!now && Date.now() - last < EVERY_MS) return; // → on index: count now (15.11.)
    const root = (folder = '') => new WebDavStore({ base: webdavUrl(login.server, login.user, folder), user: login.user, password: login.password, name: 'atlas' });
    const viewKnot = (await deviceKeys().catch(() => null))?.viewKnot ?? null; // an ambered Sign/ whose person consented gave this device her key (30.11., 8-join/key-for.js): counted like a readable one
    const shares = await Promise.all((await sharedWithMe(login)).filter((x) => x.folder !== 'summary').map(async (x) => ({ ...x, store: (viewKnot ? await openGiven(root(x.folder), { device: ctx.device, privateKey: viewKnot.privateKey }).catch(() => null) : null)?.store ?? root(x.folder) })));
    await makeFolder(login, 'summary');
    const store = root();
    const before = await store.read(SUMMARY).then((b) => dec.decode(b), () => null); // the days gone by stay (05.12.)
    try { await store.remove?.(SUMMARY); } catch { /* first time */ }
    await store.write(SUMMARY, new TextEncoder().encode(await summarize(shares, { before })));
    for (const x of await sharesOf(login, 'summary').catch(() => [])) await unshare(login, x.id).catch(() => {}); // it stays at atlas (28.11.)
    pocket.set('sign.atlasAt', String(Date.now()));
  }
  /**
   * Groups (15.11.): group folders live in their own account, so a group outlives the account of any one person. ← on
   * Groups = a new folder there, named by the context words (else the date), with its read and drop links as cards; the
   * invitation goes to the clipboard. Whoever holds the Groups login welcomes; dragging the group onto a teacher's
   * account shares it there.
   */
  async function newGroup(n) {
    const sp = s.open.get(n), name = words().join(' ').trim() || `Gruppe ${shown(Date.now(), 'day')}`;
    if (!sp?.spec) return say(t('notReachable'));
    s.flash = `sp:${n}`; draw();
    if (sp.spec.kind === 'gateway') { // object storage (22.11.): groups/<name>/ with tide grants, ambered under the Groups grant; no folder to make
      try {
        await makeOrRenew({ ...ctx, s: { ...s, open: new Map([...s.open, [n, { ...sp, entry: { ...sp.entry, path: `${sp.entry.path}${name}/`, label: name } }]]) } }, n);
        navigator.vibrate?.(20);
      } catch { navigator.vibrate?.([40, 40, 40]); say(t('notReachable')); }
      s.flash = null; return draw();
    }
    try {
      const folder = [sp.spec.folder, name].filter(Boolean).join('/');
      await makeFolder(ctx.groups, folder);
      await makeOrRenew({ ...ctx, s: { ...s, open: new Map([...s.open, [n, { ...sp, spec: { ...sp.spec, folder }, entry: { ...sp.entry, label: name } }]]) } }, n);
      navigator.vibrate?.(20);
    } catch { navigator.vibrate?.([40, 40, 40]); say(t('notReachable')); }
    s.flash = null; return draw();
  }
  /**
   * The moon's cove (05.12.): every account of its coves with fjord given, used and its streams (8-join/cove-all.js);
   * the Nextcloud's streams and the fjord of days gone by from atlas's summary – the index – when an Atlas login is here.
   */
  async function coveOf() {
    let summary = null;
    if (ctx.atlas) {
      try { summary = readSummary(dec.decode(await new WebDavStore({ base: webdavUrl(ctx.atlas.server, ctx.atlas.user), user: ctx.atlas.user, password: ctx.atlas.password, name: 'atlas' }).read(SUMMARY))); } catch { /* counted later */ }
    }
    const setGiven = async (item, steps) => { // one finger holds an account's card, the other pulls (05.12.): 10 GB a step, Nextcloud and bucket alike
      const a = item.account;
      let quota = a.quota, q = null;
      for (let n = 0; n < Math.abs(steps); n++) { const next = nextQuota(quota, Math.sign(steps), a.used); if (!next) break; q = next; quota = next === 'none' ? -3 : Math.round(Number.parseFloat(next) * 2 ** 30); }
      if (!q) return null;
      await setQuota(ctx.moon, a.user, q, only(a));
      a.quota = quota;
      return quota >= 0 ? quota : null;
    };
    const rest = (item, on) => setEnabled(ctx.moon, item.account.user, on, only(item.account)).then(() => { item.account.enabled = on; item.rests = !on; return true; }); // ↓ rests · ↑ wakes, as in the list before (14.11.)
    return { setGiven, rest, ...await coveAll(ctx.moon, { summary, tideThere: ctx.tideThere, locate: locateIn(ctx, project), group: project?.group, skip: [project?.atlas, project?.moon, project?.groups, ctx.moon?.user] }) };
  }
  /** Atlas (15.11.): the index — every account with its takes per strand, from atlas's own summary; first card = back. */
  async function showIndex() {
    say(t('menu.wait'));
    try {
      const store = new WebDavStore({ base: webdavUrl(ctx.atlas.server, ctx.atlas.user), user: ctx.atlas.user, password: ctx.atlas.password, name: 'atlas' });
      s.index = [...readSummary(dec.decode(await store.read(SUMMARY)))].map(([user, c]) => ({ user, c }));
      say('');
    } catch { s.index = null; return say(t('notReachable')); }
    return draw();
  }
  const countedAt = () => { const at = Number(pocket.get('sign.atlasAt') || 0); return at ? shown(at).slice(5, 16) : '–'; };
  const indexCards = () => [{ label: `← ${countedAt()}`, go: () => { s.index = null; draw(); } }, ...s.index.filter((x) => words().every((w) => (x.c.label ?? x.user).toLowerCase().includes(w.toLowerCase()))).map((x) => ({ label: `@${x.c.label ?? x.user} · ${statsOf(x.c)}` }))];
  /** → on the moon card: the accounts with their space as cards; ↓ rests, ↑ wakes, two fingers apart / together = more / less space, the first card = back (14.11.). */
  async function showAccounts() {
    s.accounts = [];
    say(t('menu.wait'));
    try {
      s.accounts = await listAccounts(ctx.moon, { tideThere: ctx.tideThere, locate: locateIn(ctx, project), group: project?.group, skip: [project?.atlas, project?.moon, project?.groups, ctx.moon?.user] }); // name, space, last login – what lies in an account stays with atlas (28.11.)
      say('');
    } catch { s.accounts = null; return say(t('notReachable')); }
    return draw();
  }
  const gb = (b) => (b < 0 ? '∞' : `${Math.round(b / 2 ** 30)}`);
  function accountCards() {
    if (!s.accounts) return null;
    if (s.account) return lookCards(s.account);
    return [{ label: '←', go: () => { s.accounts = null; s.account = null; draw(); } }, ...matchAccounts(s.accounts, words()).map((a) => ({ // the context words find accounts, like Similar
      label: `${a.enabled ? '' : '◌ '}${a.quota > 0 && a.used / a.quota >= 0.9 ? '⚠ ' : ''}@${a.label}${a.lastLogin ? ` · ${shown(a.lastLogin, 'day').slice(5, 10)}` : ''} · ${gb(a.used)}/${gb(a.quota)} GB`, full: a.quota > 0 ? a.used / a.quota : 0,
      look: () => openAccount(a), // tap = look at it: its devices and groups
      down: () => setEnabled(ctx.moon, a.user, false, only(a)).then(showAccounts, () => say(t('notReachable'))), // ↓ rests (◌)
      up: () => setEnabled(ctx.moon, a.user, true, only(a)).then(showAccounts, () => say(t('notReachable'))), // ↑ wakes
      more: (by) => { const q = nextQuota(a.quota, by, a.used); return q ? setQuota(ctx.moon, a.user, q, only(a)).then(showAccounts, () => say(t('notReachable'))) : null; }, // 10 GB per step, Nextcloud and object storage alike
    }))];
  }
  /** An account that lives only in the object storage (it came through the tide there, 27.11.): Nextcloud is not asked; its tide is that one. */
  const only = (a) => ({ thereOnly: a.only === 'there', gateway: a.gateway ?? null }); // her bucket (29.11.: several)
  const tideOf = (a) => (a.only === 'there' ? ctx.tideThere ?? null : moonStore()); // the tides are mirrored (mirror.js): the first bucket's holds every device of hers
  /** An account's name signs and password gestures (all its devices), oldest first, as Similar cards. */
  async function lookAccount(a) {
    const store = tideOf(a), folder = store && (await store.list('within/').catch(() => [])).map((f) => f.path).find((p) => p.toLowerCase().includes(`!(${a.user.toLowerCase()})/`));
    if (!folder) return say(t('notReachable'));
    const paths = await accountTakes(store, folder.slice(7, folder.indexOf('/', 7)));
    return paths.length ? onLookAll(paths.map((path) => ({ path, from: store }))) : null;
  }
  /**
   * Views given to this moon device (27.11.): through every group folder of the Groups login, the key notes there,
   * opened with this device's view knot. members: { q_: z_ } the devices whose notes count (a person's devices, or
   * every device within). → [{ folder, view: { name, key, at, by } }]
   */
  let givenSeen = null; // { at, list } for the count on the moon account
  async function givenViews(members) {
    if (!ctx.groups || !Object.keys(members).length) return [];
    const folders = (await groupsStore().folders('').catch(() => [])).map((f) => f.replace(/\/$/, '')).filter((f) => f && f !== 'summary').slice(0, GIVEN_GROUPS);
    const { viewKnot } = await deviceKeys(), out = [];
    for (const folder of folders) {
      const store = folderStore(folder), description = await descriptionNow(store);
      const got = await openKeys({ store, signers: description ? signerKeys(description) : {}, members, device: ctx.device, viewKnotPrivate: viewKnot.privateKey }).catch(() => null);
      for (const view of got?.views ?? []) if (members[view.by]) out.push({ folder, view });
    }
    return out;
  }
  /** How many persons gave this moon device a view: on the moon account's bubble. Read when the menu opens, ≤ every 5 min. */
  async function givenCount() {
    if (givenSeen && Date.now() - givenSeen.at < GIVEN_MS) return givenSeen.n;
    const store = moonStore();
    if (!store || !ctx.groups) return null;
    const paths = (await store.list('within/').catch(() => [])).map((f) => f.path).filter((p) => p.endsWith('.chain.sign'));
    const owner = {}, members = {};
    for (const p of paths) {
      try { const h = readHello(dec.decode(await store.read(p))); members[h.device.id] = h.device.key; owner[h.device.id] = h.person.id; } catch { /* no hello */ }
    }
    const list = await givenViews(members);
    givenSeen = { at: Date.now(), n: new Set(list.map((g) => owner[g.view.by])).size };
    draw();
    return givenSeen.n;
  }
  /** Her wavelets of one group into Similar (read only, like any sharing point) – or out again. */
  function toggleGiven(a, g) {
    const id = `given:${g.view.name}`;
    if (ctx.hasGiven(id)) { ctx.hideGiven(id); return draw(); }
    const view = new AmberedStore({ store: folderStore(g.folder), keys: [g.view], view: true, name: `${a.label} · ${g.folder}` });
    ctx.showGiven({ name: `${a.label} · ${g.folder}`, store: new ReadOnlyStore(view), write: false, id });
    return draw();
  }

  /** An account looked at (14.11.): its devices (↓ = quiet, "Gerät sperren") and its groups as context chips (tap a faint one = in, ↓ = out). */
  async function openAccount(a) {
    say(t('menu.wait'));
    const store = tideOf(a);
    const [devices, groups, there] = await Promise.all([store ? devicesOf(store, a.user).catch(() => []) : [], groupsOf(ctx.moon, a.user, only(a)).catch(() => ({ all: [], mine: [] })), a.only ? null : Promise.resolve(held(ctx.moon, a.user)).catch(() => null)]);
    const given = await givenViews(Object.fromEntries(devices.map((d) => [d.device.id, d.device.key]))).catch(() => []);
    s.account = { a, devices, groups, store, there, given };
    say('');
    return draw();
  }
  /** Takes and strands of an account, from atlas: '12 Takes · v 12 · a 9 · x 12 · l 3'. */
  const statsOf = (c) => (c ? [`${c.chains ?? 0} Takes`, ...['v', 'a', 'x', 'l'].map((k) => `${k} ${c[k] ?? 0}`)].join(' · ') : '–');
  function lookCards({ a, devices, groups, store, there = null, given = [] }) {
    const again = () => openAccount(a), fail = () => say(t('notReachable'));
    return [
      { label: `← @${a.label}`, go: () => { s.account = null; draw(); } },
      { label: 'hello', look: () => lookAccount(a) }, // tap = the takes of her hello: name sign and password gestures (what she holds stays with atlas, 28.11.)
      ...(there ? [{ label: `s3 · ${gb(there.used)}/${there.fjord ? gb(there.fjord) : '∞'} GB` }] : []), // the object storage: what it holds of its fjord
      ...devices.map((d) => ({ label: d.device.label, down: () => Promise.resolve(quietDeviceThere(ctx.moon, d.device.id)).catch(() => {}).then(() => signerOf(ctx)).then((signer) => quietDevice(store, d.helloPath, { signer })).then(again, fail) })), // ↓ = quiet: in the object storage no grant naming this device counts any more, then its wavelets move with a note waveletmarked by the signer (the device follows only its signer)
      ...groups.all.map((g) => (groups.mine.includes(g)
        ? { label: `(${g})`, down: () => setGroup(ctx.moon, a.user, g, false).then(again, fail) } // in this group: ↓ = out
        : { label: `(${g})`, faint: true, look: () => setGroup(ctx.moon, a.user, g, true).then(again, fail) })), // tap = in
      ...given.map((g) => ({ label: `(${g.folder}) ✓`, shown: ctx.hasGiven(`given:${g.view.name}`), look: () => toggleGiven(a, g) })), // what she gave me (27.11.): tap = in Similar / out
    ];
  }
  /**
   * Groups (16.11.): every group folder of the Groups account as a card; tap = who has access (↓ on one = taken back);
   * + with names written as context = those people get it too (in their menu as a waiting card, a tap = in).
   */
  const groupsStore = () => ctx.groups && new WebDavStore({ base: webdavUrl(ctx.groups.server, ctx.groups.user), user: ctx.groups.user, password: ctx.groups.password, name: 'groups' });
  async function showGroups() {
    if (!ctx.groups) return say(t('notReachable'));
    say(t('menu.wait'));
    try { s.groupList = (await groupsStore().folders('')).map((f) => f.replace(/\/$/, '')).filter((f) => f && f !== 'summary'); s.group = null; say(''); } catch { s.groupList = null; return say(t('notReachable')); }
    return draw();
  }
  const folderStore = (folder) => new WebDavStore({ base: webdavUrl(ctx.groups.server, ctx.groups.user, folder), user: ctx.groups.user, password: ctx.groups.password, name: folder });
  /** Who is in a group: accounts with access (shares) and devices that joined by its links (a hello with an answer). */
  async function openGroup(folder) {
    say(t('menu.wait'));
    try {
      const paths = (await folderStore(folder).list('hello/').catch(() => [])).map((f) => f.path);
      const joined = paths.filter((p) => p.endsWith('.chain.sign') && answerFor(paths, p)).map((helloPath) => ({ helloPath, label: readName(helloPath.slice(6))?.person ?? '?' }));
      s.group = { folder, access: await sharesOf(ctx.groups, folder), joined };
      say('');
    } catch { return say(t('notReachable')); }
    return draw();
  }
  /**
   * The group got smaller (16.11.): new read and drop links, the old ones stop, and every device still in gets a new ambered
   * join; its app follows the new links by itself (share-group.js followJoins). An account's access ends at once anyway.
   */
  async function leaveGroup(folder, helloPath) { // her records of joining this group go (hello, its takes, answer); her own takes and her account stay
    const store = folderStore(folder), paths = (await store.list().catch(() => [])).map((f) => f.path);
    for (const p of [helloPath, ...(await withHello(store, helloPath).catch(() => [])), answerFor(paths, helloPath)].filter(Boolean)) await store.remove(p).catch(() => {});
  }
  async function renewLinks(folder) {
    const n = s.groupsN, sp = s.open.get(n), label = folder.split('/').pop();
    if (!sp?.spec || !groupOf(ctx, label)) return; // no links made for this group: nothing to renew
    await makeOrRenew({ ...ctx, s: { ...s, open: new Map([...s.open, [n, { ...sp, store: folderStore(folder), spec: { ...sp.spec, folder }, entry: { ...sp.entry, label } }]]) } }, n);
  }
  /** + while a group is open: the names written as context get access (one person each, as on the Nextcloud). → given / asked */
  async function addToGroup(names = words()) {
    if (!s.group || !names.length) return say(t('menu.paste'));
    let given = 0;
    for (const name of names) {
      const found = await findPeople(ctx.groups, name).catch(() => []);
      const one = found.find((x) => x.label.toLowerCase() === name.toLowerCase() || x.id.toLowerCase() === name.toLowerCase()) ?? (found.length === 1 ? found[0] : null);
      if (one && await shareFolder(ctx.groups, s.group.folder, one.id, { permissions: 5 }).then(() => true, () => false)) given++;
    }
    navigator.vibrate?.(given === names.length ? 20 : [40, 40, 40]);
    say(`${s.group.folder} + ${given}/${names.length}`);
    return openGroup(s.group.folder);
  }
  function groupCards() {
    if (!s.groupList) return null;
    const out = (go) => () => go().then(() => openGroup(s.group.folder), () => say(t('notReachable'))); // ↓ = out of this group only (16.11.): her account stays as it is, no link changes
    if (s.group) return [{ label: `← ${s.group.folder}`, go: () => { s.group = null; draw(); }, up: () => renewLinks(s.group.folder).then(() => openGroup(s.group.folder), () => say(t('notReachable'))) }, // ↑ = new member links (a link given out to view stays)
      ...s.group.access.map((a) => ({ label: `@${a.label}`, down: out(() => unshare(ctx.groups, a.id)) })), // an account with access
      ...s.group.joined.map((j) => ({ label: `@${j.label}`, faint: true, down: out(() => leaveGroup(s.group.folder, j.helloPath).then(() => renewLinks(s.group.folder))) }))]; // a device by the links (faint): ↓ = out, and at once new member links (the others follow; links given out to view stay)
    return [{ label: '←', go: () => { s.groupList = null; draw(); } }, ...s.groupList.filter((g) => words().every((w) => g.toLowerCase().includes(w.toLowerCase()))).map((g) => ({ label: g, look: () => openGroup(g) }))];
  }
  /**
   * Moon, with the Atlas login on this device (30.11.): the view all a person gave this device when she consented at
   * her ambered Sign/ (8-join/key-for.js) – so her next device gets it in its hello back (welcome.js keysFor).
   * login: the Atlas login · user: her account. → key bytes | null (not ambered, not consented, no Atlas login here)
   */
  async function keyOfAccount(login, user) {
    const viewKnot = (await deviceKeys().catch(() => null))?.viewKnot ?? null;
    if (!login || !viewKnot || !user) return null;
    const share = (await sharedWithMe(login)).find((x) => x.folder !== 'summary' && String(x.owner).toLowerCase() === String(user).toLowerCase());
    if (!share) return null;
    const store = new WebDavStore({ base: webdavUrl(login.server, login.user, share.folder), user: login.user, password: login.password, name: 'atlas' });
    return (await openGiven(store, { device: ctx.device, privateKey: viewKnot.privateKey })).keys.at(-1)?.key ?? null; // the newest she gave
  }

  return { coveOf, keyOfAccount, atlasCount, newGroup, showIndex, indexCards, showAccounts, accountCards, lookAccount, openAccount, showGroups, groupCards, addToGroup, givenCount, given: () => givenSeen?.n ?? null };
}
