// atlas.js — the summary atlas makes over every account (decided 14.11.): atlas reads each Sign/ (shared read
// only with it when the account was made) and counts what lies there; the summary stays at atlas (28.11., user).
//
// Purpose:   the moon sees per account how many takes, chains and strands, and how much space — without
//            reading anyone's files. atlas itself is the index over all sharing points (SCHEMA B6).
// Depends:   a store per account (WebDAV on atlas's view of the share), index.js, parts.js
// Test:      tests/connect.test.mjs
// Limits:    one full listing per account per count (≈ 1 s per 1,000 wavelets over WebDAV); counted at most
//            once an hour; the summary ≈ 120 bytes per account and ≈ 30 per active day (05.12.: fjord used and streams per day, a year) · no count of accounts or atlases (29.11., user: every one
//            comes in; a pass cut off goes on where it stopped: keepParts, copyAtlases).

import { buildIndex } from './index.js';
import { cachePrefix, readThroughParts, PARTS } from './parts.js';
import { readFlowName } from '../2-storage/flow-count.js';

const dec = new TextDecoder();

export const SUMMARY = 'summary/accounts.json';
export const EVERY_MS = 60 * 60 * 1000;

const KIND = /\.([vaxl])\.(mp4|png|wav|sign|parquet)$/;

/** How many days of an account atlas keeps (05.12.): fjord used and streams per day, a year. */
export const KEEP_DAYS = 366;
const dayOf = (ms) => new Date(ms).toISOString().slice(0, 10);

/**
 * What lies in one account: { v, a, x, l, chains, bytes, days } (strands by kind, chain wavelets, bytes of all, and per day
 * (05.12.) [used, in, out, reads, writes]: used = bytes at this count, the streams its devices counted, read from the
 * names in .flow/ – the same listing, no wavelet opened).
 */
export async function countAccount(store, { now = Date.now() } = {}) {
  const out = { v: 0, a: 0, x: 0, l: 0, chains: 0, bytes: 0, days: {} }, oldest = dayOf(now - KEEP_DAYS * 864e5);
  for (const f of await store.list('')) {
    out.bytes += f.size ?? 0;
    const flow = readFlowName(f.path);
    if (flow) {
      if (flow.day >= oldest) { const d = (out.days[flow.day] ??= [null, 0, 0, 0, 0]); ['in', 'out', 'reads', 'writes'].forEach((x, i) => { d[i + 1] += flow[x]; }); }
      continue;
    }
    if (f.path.endsWith('.chain.sign')) out.chains += 1;
    else { const m = KIND.exec(f.path); if (m) out[m[1]] += 1; }
  }
  (out.days[dayOf(now)] ??= [null, 0, 0, 0, 0])[0] = out.bytes;
  return out;
}

/** shares: [{ owner, label, store }] → the summary (JSON text): { at, accounts: [{ user, label, v, a, x, l, chains, bytes }] }. */
export async function summarize(shares, { now = Date.now(), before = null } = {}) {
  const accounts = [], was = before ? readSummary(before) : new Map(), oldest = dayOf(now - KEEP_DAYS * 864e5);
  for (const s of shares) {
    try {
      const c = await countAccount(s.store, { now }), days = {};
      for (const [d, v] of Object.entries(was.get(s.owner)?.days ?? {})) if (d >= oldest) days[d] = v; // fjord used on days gone by: kept from the summary before
      for (const [d, v] of Object.entries(c.days)) days[d] = [v[0] ?? days[d]?.[0] ?? null, ...v.slice(1)];
      accounts.push({ user: s.owner, label: s.label, ...c, days });
    } catch { /* not reachable now */ }
  }
  return JSON.stringify({ at: new Date(now).toISOString(), accounts });
}

/** The summary as atlas reads it (its index) → Map(user → counts), or an empty map. */
export function readSummary(text) {
  try { return new Map((JSON.parse(text).accounts ?? []).map((a) => [a.user, a])); } catch { return new Map(); }
}

/**
 * atlas's index over every account (14.11.): the same index as on a device, read through the parts. An account's
 * Sign/ is shared read only with atlas, so atlas keeps its parts in its own account under index/<user>/;
 * parts the account's devices wrote into Sign/index/ are taken when fresh. keys: roots of trust (the tide's
 * signer); null = no checking. → Index (tables over all accounts; where a wavelet lies: tables.sharingPoints).
 * Limits: ~200–300 B per wavelet in memory → 10⁵ Takes ≈ 150 MB; beyond ~10⁶ wavelets SQLite (EXTEND S14).
 */
export function atlasIndex(shares, atlasStore, { keys = null } = {}) {
  return buildIndex(shares.map((s) => ({ name: s.owner, store: s.store, id: s.owner })), { keys, cache: atlasStore, keepAll: true });
}

export const NEXT = `${PARTS}.next`; // where a cut-off pass goes on: the owner it was at

/**
 * atlas's parts of every account, without tables in memory (29.11., user: no count, everyone comes in): one account
 * after another, its parts into own index/<user>/ (all, also the fresh ones its devices wrote), only what changed is
 * written. A pass that stops (restart, power) goes on at the account it was at: own index/.next; after a whole pass
 * it is gone. → { accounts: done in this pass, skipped: [{ owner, error }] }
 * Limits: memory of one account's parts at a time · time grows with the wavelets (≈ 1 s per 1,000 wavelets over WebDAV).
 */
export async function keepParts(shares, own) {
  const order = [...shares].sort((a, b) => (a.owner < b.owner ? -1 : a.owner > b.owner ? 1 : 0));
  const at = dec.decode(await own.read(NEXT).catch(() => new Uint8Array()));
  const from = Math.max(0, order.findIndex((s) => s.owner === at));
  const mark = async (owner) => { await own.remove(NEXT).catch(() => {}); if (owner != null) await own.write(NEXT, new TextEncoder().encode(owner)).catch(() => {}); };
  const skipped = [];
  let accounts = 0;
  for (let i = 0; i < order.length; i++) {
    const s = order[(from + i) % order.length];
    await mark(s.owner);
    try { await readThroughParts(s.store, { cache: { store: own, prefix: cachePrefix(s.owner), all: true } }); accounts += 1; }
    catch (err) { skipped.push({ owner: s.owner, error: String(err.message ?? err) }); } // not reachable now: next pass
  }
  await mark(null);
  return { accounts, skipped };
}

/**
 * Other atlases' parts into own index/<atlas>.<user>/ as they are, without tables in memory (29.11.): what the atlas
 * beside the bucket does every hour; ambers are checked by whoever reads (a device, an atlas above with composeAtlas),
 * never believed. Only parts whose size changed are read and written; what left an atlas below goes here too.
 * atlases: [{ name, store, under = 'index/' }] → { copied, removed, skipped }
 */
export async function copyAtlases(atlases, own) {
  const out = { copied: 0, removed: 0, skipped: [] };
  for (const a of atlases) {
    const under = a.under ?? 'index/', mine = cachePrefix(`${a.name}.`).slice(0, -1); // index/<atlas>.
    let listed;
    try { listed = (await a.store.list(under)).filter((f) => f.path.endsWith('.json')); }
    catch (err) { out.skipped.push({ atlas: a.name, error: String(err.message ?? err) }); continue; }
    const have = new Map((await own.list(mine).catch(() => [])).map((f) => [f.path, f.size ?? 0])), want = new Set();
    for (const f of listed) {
      const rest = f.path.slice(under.length), cut = rest.indexOf('/');
      if (cut < 1) continue; // a part of that atlas's own sharing point, not of an account
      const to = `${cachePrefix(`${a.name}.${rest.slice(0, cut)}`)}${rest.slice(cut + 1)}`;
      want.add(to);
      if (have.get(to) === (f.size ?? -1)) continue;
      try { const bytes = await a.store.read(f.path); await own.remove(to).catch(() => {}); await own.write(to, bytes); out.copied += 1; }
      catch (err) { out.skipped.push({ atlas: a.name, path: f.path, error: String(err.message ?? err) }); }
    }
    for (const p of have.keys()) if (!want.has(p)) { await own.remove(p).catch(() => {}); out.removed += 1; }
  }
  return out;
}

/**
 * A store made of one source's parts as another atlas keeps them (no media, only what the parts list): list gives
 * every wavelet the parts name, read gives a .sign's text; anything else is not there. → { list, read }
 */
function partsStore(parts) {
  const wavelets = [], texts = new Map();
  for (const p of parts) {
    for (const [n, size] of p.files ?? []) {
      const path = p.folder ? `${p.folder}/${n}` : n;
      wavelets.push({ path, size });
      if (p.texts?.[n] != null) texts.set(path, p.texts[n]);
    }
  }
  const enc = new TextEncoder();
  return {
    list: async (prefix = '') => wavelets.filter((f) => f.path.startsWith(prefix)),
    read: async (path) => { if (!texts.has(path)) throw new Error(`not in the parts: ${path}`); return enc.encode(texts.get(path)); },
  };
}


/**
 * One atlas over other atlases (29.11., user: atlas per instance, composable). Each atlas shares its index/ read only
 * with the next one (Nextcloud share of the folder, or a bucket grant r on index/). The next one reads the parts
 * there — tables, no media — one source per account: '<atlas>.<user>'. It keeps them in its own index/ (keepAll),
 * so it can in turn share its index/ further up: any number of steps, also built afterwards.
 * atlases: [{ name, store, under = 'index/' }] (under: where the parts lie in that store; '' when the share is the
 * index/ folder itself) · own: this atlas's store (its index/) · keys: roots of trust (the signers of every tide
 * below; ambers are checked again here, a part is not trusted for what it claims). → Index
 * A source gone from an atlas below is taken out of own index/ on the next composing.
 * Limits: no count of atlases; every part is read once per composing (≈ 1 part per folder per account; 500 accounts ×
 * 30 folders = 15,000 reads ≈ 15 s over WebDAV); memory as atlasIndex (10⁵ Takes ≈ 150 MB).
 */
export async function composeAtlas(atlases, own, { keys = null } = {}) {
  const sources = [], skipped = [];
  for (const a of atlases) {
    const under = a.under ?? 'index/';
    let listed;
    try { listed = (await a.store.list(under)).filter((f) => f.path.endsWith('.json')); }
    catch (err) { skipped.push({ store: a.name, error: String(err.message ?? err) }); continue; }
    const byUser = new Map();
    for (const f of listed) {
      const rest = f.path.slice(under.length), cut = rest.indexOf('/');
      if (cut < 1) continue; // a part of the atlas's own sharing point, not of an account
      try {
        const part = JSON.parse(dec.decode(await a.store.read(f.path)));
        const user = rest.slice(0, cut);
        (byUser.get(user) ?? byUser.set(user, []).get(user)).push(part);
      } catch (err) { skipped.push({ store: a.name, path: f.path, error: String(err.message ?? err) }); }
    }
    for (const [user, parts] of byUser) sources.push({ name: `${a.name}.${user}`, store: partsStore(parts), id: `${a.name}.${user}` });
    // what was kept for a source that left this atlas
    const here = new Set([...byUser.keys()].map((u) => cachePrefix(`${a.name}.${u}`)));
    const mine = cachePrefix(`${a.name}.`).slice(0, -1); // index/<atlas>.
    for (const f of await own.list(mine).catch(() => [])) {
      const top = f.path.slice(0, f.path.indexOf('/', 'index/'.length) + 1);
      if (top.startsWith(mine) && !here.has(top)) await own.remove(f.path).catch(() => {});
    }
  }
  const index = await buildIndex(sources, { keys, cache: own, keepAll: true });
  index.skipped.unshift(...skipped);
  return index;
}
