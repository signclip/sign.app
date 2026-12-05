// share-found.js — what shows up among the sharing points by itself: a drive plugged into the phone, storage in the
//            network (05.12., user: „In the Phone Show external storage via thunderbolt · With LAN in Netzwerk shown
//            in sharingpoints“; before: „so smooth wie eine externe Festplatte anschließen“).
//
// Purpose:   a card that waits (dashed, as a waiting share does – its name says what it is, no sign of its own: 05.12.,
//            user: „Symbole Icons für Nas und USB … auf Kacheln weg – abstrakter“), after the sharing points of my
//            list, what is plugged in first:
//              plugged   a stick, a drive or a card in the phone (folders.volumes) that is no sharing point of mine yet
//              webdavs   a store in the same network that speaks WebDAV over https (DNS-SD _webdavs._tcp)
//              webdav · smb · sftp   found too, in ways Sign leaves to the phone
//            One tap = in:
//              plugged   the phone's folder picker opens at that drive – its consent is the system's own step, once
//                        (two taps there); the card then is LocalStorage as on a computer
//              webdavs   its address goes the way of a pasted link (share-add.js bringIn): the card asks for its
//                        password, then it is a sharing point
//              others    the phone's folder picker: a share the phone itself reaches is taken as a folder
//            Gone again (unplugged, out of the network) = the card goes; a drive that is a sharing point already
//            stays in the list as "nicht verbunden", as before.
//              foundCards({ volumes, taken, lan, entries }) → [{ key, label, way, … }]   pure
//              addressOf(service) → 'https://host:port/path/' or null
//              foundPart(ctx, { folders, pick, bring }) → { list, cards, tap, refresh, start }
// Depends:   folders.js (volumes, taken, watch), the plugin Folders for the network (lan, storage, its events)
// Test:      tests/plugged.test.mjs (the cards, the address)
// Limits:    found in the network = announced there (DNS-SD); a store that stays silent comes by + as before ·
//            WebDAV over http stays out (27.11., audit N5: a password would travel in the clear) · the list is asked
//            anew when the menu opens and when the phone tells a change.

const WAYS = { '_webdavs._tcp': 'webdavs', '_webdav._tcp': 'webdav', '_smb._tcp': 'smb', '_sftp-ssh._tcp': 'sftp' };
export const wayOf = (type) => WAYS[String(type ?? '').replace(/\.$/, '').replace(/\.local$/, '')] ?? null;

/** A found WebDAV over https → its address; anything else → null. host: a name or an IPv4/IPv6 address. */
export function addressOf({ way, host, port, path = '/' } = {}) {
  if (way !== 'webdavs' || !host) return null;
  const h = host.includes(':') && !host.startsWith('[') ? `[${host}]` : host.replace(/\.$/, '');
  const p = `/${String(path || '/').replace(/^\/+/, '')}`;
  return `https://${h}${port && Number(port) !== 443 ? `:${Number(port)}` : ''}${p.endsWith('/') ? p : `${p}/`}`;
}

/**
 * volumes: [{ id, label }] plugged into the phone · taken: ids of drives that are sharing points already ·
 * lan: [{ name, way, host, port, path }] · entries: my list (their paths: a store bound already shows once).
 * → the cards, drives first, each once.
 */
export function foundCards({ volumes = [], taken = [], lan = [], entries = [] } = {}) {
  const out = [], seen = new Set();
  const hostOf = (p) => { try { const u = new URL(String(p)); return u.protocol === 'https:' ? u.host : null; } catch { return null; } };
  const bound = new Set(entries.map((e) => hostOf(e.path)).filter(Boolean)); // host and port of every store of my list
  for (const v of volumes) {
    if (!v?.id || taken.includes(v.id) || seen.has(`plugged:${v.id}`)) continue;
    seen.add(`plugged:${v.id}`);
    out.push({ key: `plugged:${v.id}`, label: v.label || 'USB', way: 'plugged', volume: v.id });
  }
  for (const s of lan) {
    if (!s?.name || !s.way) continue;
    const address = addressOf(s), key = `${s.way}:${s.name}`;
    if (seen.has(key) || (address && bound.has(hostOf(address)))) continue;
    seen.add(key);
    out.push({ key, label: s.name, way: s.way, ...(address ? { address } : {}) });
  }
  return out;
}

/**
 * ctx: the sharing engine's (s.entries, say, t, draw) · folders: folders.js · pick(more): the folder picker
 * (share-add.js pickFolder) · bring(text): a pasted address (bringIn) · plugin(): the Folders plugin or null.
 */
export function foundPart(ctx, { folders, pick, bring, plugin = () => globalThis.Capacitor?.Plugins?.Folders ?? null }) {
  let volumes = [], taken = [], lan = [], started = false;
  const cards = () => foundCards({ volumes, taken, lan, entries: ctx.s.entries });
  async function refresh() {
    volumes = await folders.volumes().catch(() => []);
    taken = volumes.length ? await folders.taken().catch(() => []) : [];
    const p = plugin();
    if (p?.storage) lan = ((await p.storage().catch(() => null))?.storage ?? []).map((s) => ({ ...s, way: s.way ?? wayOf(s.type) })).filter((s) => s.way);
    return cards();
  }
  /** Listen from now on (once): a drive comes or goes, a store in the network is found or lost. */
  function start() {
    if (started) return;
    started = true;
    const again = () => refresh().then(() => ctx.draw?.(), () => {});
    folders.watch(again);
    const p = plugin();
    if (p?.lan) p.lan({ on: true }).catch(() => {});
    for (const event of ['storage', 'storageLost']) p?.addListener?.(event, again);
    again();
  }
  async function tap(i) {
    const card = cards()[i];
    if (!card) return null;
    if (card.way === 'plugged') { await pick({ volume: card.volume }); return refresh(); }
    if (card.address) return bring(card.address);
    ctx.say?.(ctx.t('found.folder')); // a way Sign leaves to the phone: its own folder picker
    await pick({});
    return refresh();
  }
  return { cards, list: () => cards().map((c) => ({ label: c.label, found: c.way })), tap, refresh, start };
}
