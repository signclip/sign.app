// provision.js — the signer app creates what a new person needs on the Nextcloud: account (its password is the number her device
// drew, own-password.js) → an app password for this one device → ambered into hello back (join.js). Only in the signer app
// (native), never in the browser.
//
// Depends:   fetch (CapacitorHttp in the native app), 1-model/crypto (newNumber)
// Test:      tests/connect.test.mjs (fake server)
// Limits:    Nextcloud user ids: letters, digits, _ . @ - (we use n_ in lower case, 18 chars) ·
//            quota as Nextcloud text ("100 GB", "none" = no limit) · one app password per device (revocable) ·
//            accounts listed per group (Sign, without Moon and Atlas), ≤ 500 per look; Nextcloud tells space, not the number of files.

import { newNumber } from '../1-model/crypto.js';

const ocsHeaders = (auth) => ({ Authorization: auth, 'OCS-APIRequest': 'true', Accept: 'application/json' });
/** The login of a request. In UTF-8 (01.01.): a password someone chose herself may hold any letter; btoa alone breaks on it. */
export const basic = (user, password) => `Basic ${btoa(String.fromCharCode(...new TextEncoder().encode(`${user}:${password}`)))}`;

/**
 * Create an account. moon: { server, user, password } (from the signer device's keychain) ·
 * person: { id (n_), label } · → { user, password } — the password goes straight on to appPasswordFor.
 */
/** New accounts get this much (14.11.: up to 100 GB by default; the moon changes it per account). */
/** The group of the Nextcloud's own administrators, as Nextcloud names it – not the moon. */
const NEXTCLOUD_ADMINISTRATORS = 'admin'; // Nextcloud's own group

export const QUOTA = '100 GB';
/** The steps the moon walks through per account (↑ more, ↓ less); none = no limit. */
export const GB = 2 ** 30, STEP_GB = 10; // space moves in steps of 10 GB (27.11.)

export const GROUP = 'Sign'; // the Nextcloud group of every Sign account (14.11.: Moon, Atlas and the group Sign exist)

/** OCS answers HTTP 200 also when it refused (16.11.): v1 says yes only with 100, v2 with 200; 101–107 = no (102 = exists, 104 = no such group). */
export const okCode = (c) => c == null || c === 100 || c === 200;
/** A no of the Nextcloud as an error. refused (01.01.): its words, when it is the matter itself it says no to (OCS 101–199: a password it does not take, a name that is there) – any other no (a login, a server turned busy) is none of that. */
const noOf = (what, res, d) => {
  const meta = d.ocs?.meta ?? {}, c = Number(meta.statuscode), says = meta.message || `statuscode ${meta.statuscode ?? res.status}`;
  return Object.assign(new Error(`${what}: ${says}`), { code: c || res.status, refused: c > 100 && c < 200 ? says : null });
};

export async function createAccount(moon, person, { groups = [GROUP], quota = QUOTA, password = newNumber(), fetch = globalThis.fetch } = {}) { // password: the number her device drew (own-password.js, 28.12., 01.01.), else one drawn here
  const user = person.id.toLowerCase();
  const body = new URLSearchParams({ userid: user, password, displayName: person.label });
  for (const g of groups) body.append('groups[]', g);
  const res = await fetch(`${moon.server.replace(/\/$/, '')}/ocs/v1.php/cloud/users?format=json`, {
    method: 'POST', headers: { ...ocsHeaders(basic(moon.user, moon.password)), 'Content-Type': 'application/x-www-form-urlencoded' }, body: body.toString(),
  });
  const d = await res.json().catch(() => ({}));
  if (!res.ok || !okCode(d.ocs?.meta?.statuscode)) throw noOf('account', res, d);
  if (quota) {
    await fetch(`${moon.server.replace(/\/$/, '')}/ocs/v1.php/cloud/users/${encodeURIComponent(user)}?format=json`, {
      method: 'PUT', headers: { ...ocsHeaders(basic(moon.user, moon.password)), 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ key: 'quota', value: quota }).toString(),
    });
  }
  return { user, password };
}

/** Has this Nextcloud an account by that name? (20.12.: quiet ↑ – an account again, or a welcome from the start) → true · false; throws when it cannot say */
export async function userExists(moon, user, { fetch = globalThis.fetch } = {}) {
  const res = await fetch(`${base(moon.server)}/ocs/v1.php/cloud/users/${encodeURIComponent(user)}?format=json`, { headers: ocsHeaders(basic(moon.user, moon.password)) });
  const d = await res.json().catch(() => ({})), c = d.ocs?.meta?.statuscode;
  if (res.ok && okCode(c)) return true;
  if (c === 998 || c === 404 || res.status === 404) return false; // OCS: 998 = no such user
  throw new Error(`users/${user}: ${d.ocs?.meta?.message || c || res.status}`);
}

/**
 * An app password for one device, asked as the new user. → app password (into the ambered answer). It is tried before it
 * is handed on (22.12.): the server must know it as this user's own, else nothing leaves – a session of Moon's still
 * open in the APK once had one of Moon's app passwords made instead (2-storage/one-login.js keeps the logins apart).
 * as (01.01.): whose it is, as her Nextcloud lists it under devices and sessions – before, every one of them stood there as the
 * moon's phone, which asks for it.
 */
export async function appPasswordFor({ server, user, password }, { fetch = globalThis.fetch, as = null } = {}) {
  const ask = async (path, word) => {
    const res = await fetch(`${server.replace(/\/$/, '')}/ocs/v2.php/${path}?format=json`, { headers: { ...ocsHeaders(basic(user, word)), ...(as ? { 'User-Agent': plainName(as) } : {}) } });
    if (!res.ok) throw new Error(`app password: ${res.status}`);
    return (await res.json()).ocs.data;
  };
  const { apppassword } = await ask('core/getapppassword', password), whose = (await ask('cloud/user', apppassword))?.id;
  if (String(whose ?? '').toLowerCase() !== String(user).toLowerCase()) throw new Error(`app password: made for ${whose ?? 'nobody'}, kept back`);
  return apppassword;
}

/** Does this login open the account as its own? One request. → true · false; throws when the server does not answer (28.12.: a welcome that broke off goes on in the account it had made) */
export async function opens({ server, user, password }, { fetch = globalThis.fetch } = {}) {
  const res = await fetch(`${base(server)}/ocs/v2.php/cloud/user?format=json`, { headers: ocsHeaders(basic(user, password)) });
  return res.ok && String((await res.json().catch(() => null))?.ocs?.data?.id ?? '').toLowerCase() === String(user).toLowerCase();
}

/** A name a request header carries: plain letters, ≤ 60. */
const plainName = (s) => String(s).normalize('NFKD').replace(/[^\x20-\x7e]/g, '').trim().slice(0, 60) || 'Sign';
const base = (server) => server.replace(/\/$/, '');
const ocs = async (moon, path, { method = 'GET', body = null, fetch = globalThis.fetch } = {}) => {
  const res = await fetch(`${base(moon.server)}/ocs/v1.php/cloud/${path}${path.includes('?') ? '&' : '?'}format=json`, {
    method, headers: { ...ocsHeaders(basic(moon.user, moon.password)), ...(body ? { 'Content-Type': 'application/x-www-form-urlencoded' } : {}) }, body,
  });
  const d = await res.json().catch(() => ({}));
  if (!res.ok || !okCode(d.ocs?.meta?.statuscode)) throw noOf(path, res, d);
  return d.ocs.data;
};

/**
 * May this login manage the Sign accounts? Then this device is the moon app (14.11.). Yes for a Nextcloud administrator of the
 * instance and for a group administrator (subadmin) of the Sign group (15.11.): Nextcloud lets a subadmin create, change and
 * delete the accounts of her group, nothing else. → true · false · null (not reachable now: ask again later)
 */
export async function isMoon(login, { group = GROUP, fetch = globalThis.fetch } = {}) {
  try {
    const d = await ocs(login, `users/${encodeURIComponent(login.user)}`, { fetch });
    return d.groups?.includes(NEXTCLOUD_ADMINISTRATORS) === true || (d.subadmin ?? []).includes(group);
  } catch (err) { return /: (401|403|404)\b|statuscode|997|998/.test(String(err.message)) ? false : null; }
}

/**
 * The accounts of a group with their space: [{ user, label, used, quota (bytes, -3 = no limit), lastLogin }],
 * the fullest first. Limits: one request per account, 8 side by side; ≤ 500.
 */
export async function listAccounts(moon, { group = GROUP, skip = [], max = 500, fetch = globalThis.fetch } = {}) {
  const not = new Set(skip.filter(Boolean).map((u) => u.toLowerCase())); // Moon and Atlas may sit in the group too: they are no person's account
  const users = ((await ocs(moon, `groups/${encodeURIComponent(group)}`, { fetch })).users ?? []).filter((u) => !not.has(u.toLowerCase())).slice(0, max);
  const out = [], one = async (user) => {
    try {
      const d = await ocs(moon, `users/${encodeURIComponent(user)}`, { fetch });
      return { user, label: d.displayname || user, used: d.quota?.used ?? 0, quota: d.quota?.quota ?? -3, lastLogin: d.lastLogin ?? 0, enabled: d.enabled !== false, groups: (d.groups ?? []).filter((g) => g !== NEXTCLOUD_ADMINISTRATORS) };
    } catch { return { user, label: user, used: 0, quota: -3, lastLogin: 0, groups: [] }; }
  };
  for (let i = 0; i < users.length; i += 8) out.push(...await Promise.all(users.slice(i, i + 8).map(one))); // 8 side by side (01.01.), as in the bucket
  return out.sort((a, b) => b.used - a.used);
}

/**
 * Find accounts like Similar finds takes (14.11.): every context word must match the name or one of its groups
 * (case and accents ignored, a word may be the start). No words = all.
 */
export function matchAccounts(accounts, words = []) {
  const norm = (x) => String(x).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  const ws = words.map(norm).filter(Boolean);
  return accounts.filter((a) => ws.every((w) => [a.label, a.user, ...(a.groups ?? [])].some((x) => norm(x).split(/\s+/).some((part) => part.startsWith(w)) || norm(x).startsWith(w))));
}

/** Let an account rest (no login, no sync; its wavelets stay) or wake it again (OCS disable / enable). */
/** Log out (15.11.): an app password deletes itself on its Nextcloud (asked with that very password); then it opens nothing. */
export async function revokeAppPassword({ server, user, password }, { fetch = globalThis.fetch } = {}) {
  const res = await fetch(`${base(server)}/ocs/v2.php/core/apppassword?format=json`, { method: 'DELETE', headers: ocsHeaders(basic(user, password)) });
  return res.ok || res.status === 401; // 401: it was gone already
}

/** The name Nextcloud shows for an account (15.11.: a person renamed herself; the account, n_, stays). */
export async function setDisplayName(moon, user, label, { fetch = globalThis.fetch } = {}) {
  await ocs(moon, `users/${encodeURIComponent(user)}`, { method: 'PUT', body: new URLSearchParams({ key: 'displayname', value: label }).toString(), fetch });
}

/** A new login password for an existing account (15.11.: a new device of a known person gets its own app password;
 * the app passwords of her other devices keep working). Her own as well (01.01., own-password.js setNumber): moon is then her login. */
export async function setPassword(moon, user, password, { fetch = globalThis.fetch } = {}) {
  await ocs(moon, `users/${encodeURIComponent(user)}`, { method: 'PUT', body: new URLSearchParams({ key: 'password', value: password }).toString(), fetch });
}

/** Take an account back (15.11.: join ↓ before the device took it): the Nextcloud user goes, its wavelets with it. */
export async function deleteAccount(moon, user, { fetch = globalThis.fetch } = {}) {
  await ocs(moon, `users/${encodeURIComponent(user)}`, { method: 'DELETE', fetch });
}

export async function setEnabled(moon, user, on, { fetch = globalThis.fetch } = {}) {
  await ocs(moon, `users/${encodeURIComponent(user)}/${on ? 'enable' : 'disable'}`, { method: 'PUT', fetch });
}

/**
 * Groups as context of an account (14.11.: "Gruppe zuordnen = context hinzufügen"): all groups of the instance and
 * the ones the account is in. Limits: ≤ 200 groups per look; Moon's own group "moon" is never offered.
 */
export async function groupsOf(moon, user, { fetch = globalThis.fetch } = {}) {
  const [all, mine] = await Promise.all([ocs(moon, 'groups?limit=200', { fetch }), ocs(moon, `users/${encodeURIComponent(user)}/groups`, { fetch })]);
  return { all: (all.groups ?? []).filter((g) => g !== NEXTCLOUD_ADMINISTRATORS), mine: (mine.groups ?? []).filter((g) => g !== NEXTCLOUD_ADMINISTRATORS) };
}

/** Put an account into a group (on = true) or take it out. */
export async function setGroup(moon, user, group, on, { fetch = globalThis.fetch } = {}) {
  const q = new URLSearchParams({ groupid: group }).toString();
  if (on) await ocs(moon, `users/${encodeURIComponent(user)}/groups`, { method: 'POST', body: q, fetch });
  else await ocs(moon, `users/${encodeURIComponent(user)}/groups?${q}`, { method: 'DELETE', fetch }); // DELETE: in the address, not a body
}

/** Change an account's space: "60 GB" (a step of nextQuota) or "none" (the limit lifted). */
export async function setQuota(moon, user, quota, { fetch = globalThis.fetch } = {}) {
  await ocs(moon, `users/${encodeURIComponent(user)}`, { method: 'PUT', body: new URLSearchParams({ key: 'quota', value: quota }).toString(), fetch });
}

/**
 * The next step of space for an account (27.11., user: fluid limits in 10-GB steps): up (+1) or down (−1) by 10 GB,
 * from its quota in bytes (−3 = no limit) and what it holds. Never below what it holds (rounded up to the next
 * step), never below 10 GB, no upper end. No limit: up stays (null), down = the first step above what it holds.
 * → "60 GB" or null (no change)
 */
export function nextQuota(bytes, by, used = 0) {
  const least = Math.max(STEP_GB, Math.ceil(used / GB / STEP_GB) * STEP_GB);
  if (bytes < 0) return by < 0 ? `${(Math.floor(used / GB / STEP_GB) + 1) * STEP_GB} GB` : null; // the first step above what it holds
  const next = Math.round(bytes / GB / STEP_GB) * STEP_GB + by * STEP_GB;
  return next < least ? null : `${next} GB`;
}

/**
 * Where the tide lies (15.11.): the folder that holds hello/ and join/, found from the tide's links (project.json) among
 * the shares of this login, so the moon app never guesses a folder. → 'Sign/Tide' · '' (the account itself) · null
 * (none of the links is a share of this login). Limits: one request; ≤ 1000 shares of the login looked through.
 */
export async function tideFolder({ server, user, password }, tides = [], { fetch = globalThis.fetch } = {}) {
  const res = await fetch(`${base(server)}/ocs/v2.php/apps/files_sharing/api/v1/shares?format=json`, { headers: ocsHeaders(basic(user, password)) });
  if (!res.ok) return null;
  const shares = (await res.json().catch(() => ({})))?.ocs?.data ?? [];
  const tokenOf = (url) => /\/s\/([A-Za-z0-9]+)/.exec(url ?? '')?.[1] ?? null;
  for (const d of tides) {
    for (const url of [d.read, d.drop]) {
      const s = shares.find((x) => x.token && x.token === tokenOf(url));
      if (!s) continue;
      const p = String(s.path ?? '').replace(/^\/+|\/+$/g, ''); // e.g. "Tide/join"
      return p.includes('/') ? p.slice(0, p.lastIndexOf('/')) : '';
    }
  }
  return null;
}

/**
 * A new moon device lays the tide itself (08.12., user: „ein neues Gerät als moon in die App, den Speicher Nextcloud dann
 * Bucket aufnehmen können“): in the moon account's own wavelets the folder <folder>/ with hello/ join/ within/ quiet/, and
 * its two links – hello = a wavelet drop (permissions 4: lay in only, nobody reads), join = a read link (permissions 1).
 * Links already there on these two folders are kept (one tide, however often it is called); the folders stay as they are.
 * Then project.json "tides" takes { hello: drop, join: read } – the moon's own card ↑ copies the line (8-join/group.js tideText).
 * → { folder, drop, read } · throws when the Nextcloud refuses (a policy that wants a password on links: say so, it stops)
 */
export const TIDE_FOLDER = 'tide';
export async function makeTide({ server, user, password }, { folder = TIDE_FOLDER, fetch = globalThis.fetch } = {}) {
  const at = String(folder).replace(/^\/+|\/+$/g, '');
  for (const f of [at, ...['hello', 'join', 'within', 'quiet'].map((x) => `${at}/${x}`)]) {
    const res = await fetch(`${base(server)}/remote.php/dav/files/${encodeURIComponent(user)}/${f.split('/').map(encodeURIComponent).join('/')}/`, { method: 'MKCOL', headers: { Authorization: basic(user, password) } });
    if (![201, 405].includes(res.status)) throw new Error(`tide folder ${f}: ${res.status}`);
  }
  const url = `${base(server)}/ocs/v2.php/apps/files_sharing/api/v1/shares?format=json`;
  const listed = await fetch(`${url}&path=${encodeURIComponent(`/${at}`)}&subfiles=true`, { headers: ocsHeaders(basic(user, password)) });
  const there = listed.ok ? (await listed.json().catch(() => ({})))?.ocs?.data ?? [] : [];
  const linkOf = async (part, permissions) => {
    const path = `/${at}/${part}`, had = there.find((s) => Number(s.share_type) === 3 && String(s.path ?? '').replace(/\/+$/, '') === path && Number(s.permissions) === permissions);
    if (had?.url) return had.url;
    const body = new URLSearchParams({ path, shareType: '3', permissions: String(permissions), ...(permissions === 4 ? { publicUpload: 'true', hideDownload: 'true' } : {}) });
    const res = await fetch(url, { method: 'POST', headers: { ...ocsHeaders(basic(user, password)), 'Content-Type': 'application/x-www-form-urlencoded' }, body: body.toString() });
    const d = await res.json().catch(() => ({}));
    if (!res.ok || !okCode(d.ocs?.meta?.statuscode) || !d.ocs?.data?.url) throw new Error(`tide link ${part}: ${d.ocs?.meta?.message || res.status}`);
    return d.ocs.data.url;
  };
  return { folder: at, drop: await linkOf('hello', 4), read: await linkOf('join', 1) };
}

/**
 * The account's real user id (16.11.): a login may be typed as an e-mail or in another case, but the WebDAV path
 * needs the id. → id, or the given user when it cannot be asked (offline, the browser blocks it).
 */
export async function userId({ server, user, password }, { fetch = globalThis.fetch } = {}) {
  try {
    const res = await fetch(`${base(server)}/ocs/v2.php/cloud/user?format=json`, { headers: ocsHeaders(basic(user, password)) });
    return (res.ok && (await res.json())?.ocs?.data?.id) || user;
  } catch { return user; }
}

/** A folder in someone's own wavelets (WebDAV MKCOL; there already = fine). */
export async function makeFolder({ server, user, password }, folder, { fetch = globalThis.fetch } = {}) {
  const res = await fetch(`${base(server)}/remote.php/dav/files/${encodeURIComponent(user)}/${encodeURIComponent(folder)}/`, { method: 'MKCOL', headers: { Authorization: basic(user, password) } });
  if (![201, 405].includes(res.status)) throw new Error(`folder: ${res.status}`);
}

/** Share a folder of mine with another user of the same Nextcloud; permissions 1 = read only. → share id */
export async function shareFolder({ server, user, password }, folder, withUser, { permissions = 1, fetch = globalThis.fetch } = {}) {
  const body = new URLSearchParams({ path: `/${folder}`, shareType: '0', shareWith: withUser, permissions: String(permissions) });
  const res = await fetch(`${base(server)}/ocs/v2.php/apps/files_sharing/api/v1/shares?format=json`, {
    method: 'POST', headers: { ...ocsHeaders(basic(user, password)), 'Content-Type': 'application/x-www-form-urlencoded' }, body: body.toString(),
  });
  const d = await res.json().catch(() => ({}));
  if (!res.ok && d.ocs?.meta?.statuscode !== 403) throw new Error(`share: ${d.ocs?.meta?.message ?? res.status}`); // 403 = shared already
  return d.ocs?.data?.id ?? null;
}

/** People of this Nextcloud a name finds (16.11., the sharing search, no moon needed). → [{ id, label }] */
export async function findPeople({ server, user, password }, search, { fetch = globalThis.fetch } = {}) {
  const res = await fetch(`${base(server)}/ocs/v2.php/apps/files_sharing/api/v1/sharees?search=${encodeURIComponent(search)}&itemType=folder&shareType[]=0&perPage=20&format=json`, { headers: ocsHeaders(basic(user, password)) });
  if (!res.ok) throw new Error(`sharees: ${res.status}`);
  const d = (await res.json()).ocs?.data ?? {};
  return [...(d.exact?.users ?? []), ...(d.users ?? [])].map((x) => ({ id: x.value?.shareWith, label: x.label })).filter((x) => x.id);
}

/** Who has access to one of my folders (16.11.): [{ id (share), user, label }] — people of this Nextcloud and cloud ids. */
export async function sharesOf({ server, user, password }, folder, { fetch = globalThis.fetch } = {}) {
  const res = await fetch(`${base(server)}/ocs/v2.php/apps/files_sharing/api/v1/shares?path=${encodeURIComponent(`/${folder}`)}&format=json`, { headers: ocsHeaders(basic(user, password)) });
  if (!res.ok) throw new Error(`shares: ${res.status}`);
  return ((await res.json()).ocs?.data ?? []).filter((x) => [0, 6].includes(Number(x.share_type))).map((x) => ({ id: x.id, user: x.share_with, label: x.share_with_displayname || x.share_with }));
}

/** One access taken back (a share deleted). */
export async function unshare({ server, user, password }, id, { fetch = globalThis.fetch } = {}) {
  const res = await fetch(`${base(server)}/ocs/v2.php/apps/files_sharing/api/v1/shares/${encodeURIComponent(id)}?format=json`, { method: 'DELETE', headers: ocsHeaders(basic(user, password)) });
  if (!res.ok) throw new Error(`unshare: ${res.status}`);
}

/** Does this app run as a page of another address? There a Nextcloud answers on its WebDAV alone, each of its OCS addresses says 405 (28.12.). */
export const inBrowser = () => typeof document !== 'undefined' && !globalThis.Capacitor?.isNativePlatform?.();
/**
 * The same as sharedWithMe, read off the folder itself (28.12., user: „In similar mir diese angezeigt werden die in meiner
 * nextCloud Konto Zugriff habe“): what lies at the top of my wavelets with S (shared) in its rights and another owner. One request.
 */
export async function sharedAtTop({ server, user, password }, { fetch = globalThis.fetch } = {}) {
  const res = await fetch(`${base(server)}/remote.php/dav/files/${encodeURIComponent(user)}/`, { method: 'PROPFIND', headers: { Authorization: basic(user, password), Depth: '1', 'Content-Type': 'application/xml' },
    body: '<?xml version="1.0"?><d:propfind xmlns:d="DAV:" xmlns:oc="http://owncloud.org/ns"><d:prop><d:resourcetype/><oc:permissions/><oc:owner-id/><oc:owner-display-name/></d:prop></d:propfind>' });
  if (res.status !== 207) throw new Error(`shares: ${res.status}`);
  const plain = (s) => String(s ?? '').replace(/&(lt|gt|quot|apos|amp);/g, (_, n) => ({ lt: '<', gt: '>', quot: '"', apos: "'", amp: '&' }[n]));
  const said = (block, name) => plain(new RegExp(`<oc:${name}>([^<]*)<`, 'i').exec(block)?.[1]);
  return (await res.text()).split(/<d:response>/i).slice(1).flatMap((block) => {
    const folder = decodeURIComponent(plain(/<d:href>([^<]*)</i.exec(block)?.[1])).split('/files/')[1]?.split('/').slice(1).join('/').replace(/\/$/, ''), owner = said(block, 'owner-id');
    return folder && /<d:collection\s*\/>/i.test(block) && said(block, 'permissions').includes('S') && owner && owner.toLowerCase() !== user.toLowerCase() ? [{ owner, label: said(block, 'owner-display-name') || owner, folder }] : [];
  });
}

/** What others shared with me: [{ owner, label, folder (where it sits in my wavelets) }]. */
export async function sharedWithMe({ server, user, password }, { fetch = globalThis.fetch } = {}) {
  if (inBrowser()) return sharedAtTop({ server, user, password }, { fetch });
  const res = await fetch(`${base(server)}/ocs/v2.php/apps/files_sharing/api/v1/shares?shared_with_me=true&format=json`, { headers: ocsHeaders(basic(user, password)) });
  if (!res.ok) throw new Error(`shares: ${res.status}`);
  return ((await res.json()).ocs?.data ?? []).filter((x) => x.item_type === 'folder').map((x) => ({ owner: x.uid_owner, label: x.displayname_owner || x.uid_owner, folder: String(x.file_target ?? x.path).replace(/^\//, '') }));
}

/**
 * What the Nextcloud holds in all (05.12., user: „die Daten direkt von Nextcloud“): its app serverinfo answers its own
 * administrators – the free room of its disk, how many wavelets and accounts. A moon that is only the Sign group's
 * administrator (subadmin) gets null: then the frame is the sum of what is given. → { free, wavelets, users } | null
 */
export async function serverFjord(moon, { fetch = globalThis.fetch } = {}) {
  try {
    const res = await fetch(`${base(moon.server)}/ocs/v2.php/apps/serverinfo/api/v1/info?format=json&skipApps=true&skipUpdate=true`, { headers: ocsHeaders(basic(moon.user, moon.password)) });
    if (!res.ok) return null;
    const d = (await res.json()).ocs?.data ?? {};
    const free = d.nextcloud?.system?.freespace, storage = d.nextcloud?.storage ?? {};
    return Number.isFinite(free) ? { free, files: storage.num_files ?? null, users: storage.num_users ?? null } : null;
  } catch { return null; }
}
