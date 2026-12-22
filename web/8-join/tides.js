// tides.js — the sharing points with a moon this person knows: the one the app comes with, and those brought in at + (22.12.).
//
// Purpose:   until 22.12. the app knew one tide and one signer, both from its own project.json. Now every sharing point
//            brings its own (user 22.12.: „Verallgemeinerung der Anmeldung an Sharingpoints ggf. Mit moon · Kann voreingestellt
//            sein bei App Download wie jetzt, weitere … Link Domain zu sharingpoint auf plus einfügen“ · „Der Ablauf in buckets
//            und mit mehreren Sharingpoints soll funktionieren Teile lokal Teile mit moon“). On + it comes as
//              a domain      https://<domain>/project.json is read: the same wavelet the app carries itself; a bucket's
//                            gateway answers there too (gateway [Code SharingPoints]/server.mjs)
//              a link        <web app>#tide=… carries all of it; opened in the browser it does the same
//              a text        a project.json, or the piece of one a moon's own card copies: "tides": […], "signer": "…"
//            Each is a point: { label, tides: [{ hello, join }], signer, … }. Its label is its name on this device; a second
//            „Sign“ gets its host behind it, so two never share a hello, an answer or a card.
//            Bringing one in sends nothing: its hello waits for a tap.
//            A point with gateways and this device as its signer needs no tides: its moon makes them (group.js gatewayTide).
// In / out:  pointOf(text) → point | null · pointAt(text, { fetch }) → Promise(point | null) · linkOf(point, web) → text ·
//            withPoint(kept, point, home) → { list, point, had } · serverOf(point) → its Nextcloud | null · signedBy(point, q_, key)
// Depends:   group.js (tidesOf, gatewaysOf), 2-storage/spec.js (readPaste, gatewayParts)
// Test:      tests/tides.test.mjs
// Limits:    a domain has 4 s to answer · a link with a bucket's two grants ≈ 1.6 KB · the web app reads a domain that lets
//            every page read it (CORS; GitHub Pages and the gateway do), the APK any · any number of points per person.

import { readPaste, gatewayParts } from '../2-storage/spec.js';
import { tidesOf, gatewaysOf } from './group.js';

/** What a point keeps of a project.json: how one comes in, whose answer counts, what its moon's device needs. */
const TEXTS = ['web', 'moon', 'atlas', 'group', 'groups', 'amber'], REST = ['accounts', 'limits', 'ice'];
const enc = new TextEncoder(), dec = new TextDecoder();
export const ANSWER_MS = 4000;

const named = (p) => p?.name ?? p?.label ?? 'Sign'; // as it calls itself; label = as it is called here
const hostIn = (url) => { try { return new URL(url).host; } catch { return ''; } };
const isGateway = (url) => { const g = gatewayParts(`${String(url).trim().replace(/\/$/, '')}/s3/`); return Boolean(g) && readPaste(`${g.base}/s3/`) !== null; }; // https, or this very device

/**
 * A project.json as a point, held to what a device may take from outside: tides are links and gateway paths, tidemarks
 * are written as such, a fast wake store counts for this point's own takes alone. → point, or null (no way in, no gateway)
 */
export function fairPoint(p, { from = null } = {}) {
  if (!p || typeof p !== 'object') return null;
  const way = (x) => ['link', 'gateway'].includes(readPaste(x)?.kind);
  const tides = tidesOf(p).filter((d) => way(d.read) && way(d.drop)).map((d) => ({ hello: d.drop, join: d.read }));
  const gateways = gatewaysOf(p).filter(isGateway).map((g) => g.replace(/\/$/, ''));
  if (!tides.length && !gateways.length) return null;
  const signer = (Array.isArray(p.signer) ? p.signer : String(p.signer ?? '').split(/[\n,]+/)).map((x) => String(x).trim()).filter((x) => /^q_\S+\s+z_\S+$/.test(x)).join('\n');
  const out = { label: 'Sign', tides, signer, gateways };
  for (const k of TEXTS) if (typeof p[k] === 'string' && p[k].trim()) out[k] = p[k].trim().slice(0, 200);
  for (const k of REST) if (p[k] != null && p[k] !== '') out[k] = p[k];
  const mine = new Set([...tides.map((d) => hostIn(readPaste(d.join).path)), ...gateways.map(hostIn)]);
  const wake = (Array.isArray(p.wake) ? p.wake : []).filter((x) => x?.for && x?.at && mine.has(hostIn(x.for)));
  if (wake.length) out.wake = wake;
  out.label = String(p.label ?? '').replace(/[^\p{L}\p{N} .·&'-]/gu, ' ').replace(/\s+/g, ' ').trim().slice(0, 40) || 'Sign'; // it stands in ( ) in my list and in the hello's name
  if (from) out.from = from;
  return out;
}

/** A name out of a host, for a sharing point nobody named: gateway.kino.example → kino · sign.uni-koeln.de → uni-koeln · an address of numbers as it is. */
export function nameOfHost(host) {
  const parts = String(host ?? '').split('.');
  if (parts.length < 2 || /^[\d.]+$/.test(host) || host.includes(':')) return String(host ?? '');
  const own = parts.slice(0, -1);
  return (own.length > 1 && /^(gateway|gw|s3|api|www|sign|cloud|nextcloud)(-?\d+)?$/i.test(own[0]) ? own[1] : own[0]);
}

/** The host a point lies at. */
export const hostOf = (point) => hostIn(readPaste(point?.tides?.[0]?.join ?? '')?.path ?? point?.gateways?.[0] ?? '');
/** The Nextcloud of a point, where its moon logs in, or null (a bucket: its moon is known by the device's key). */
export const serverOf = (point) => (point?.tides ?? []).map((d) => readPaste(d.join)).find((x) => x?.kind === 'link')?.server ?? null;
/** Is this device (q_ and the public half of its mark knot) named as the point's signer? */
export const signedBy = (point, device, key) => String(point?.signer ?? '').split('\n').some((x) => { const [q, z] = x.trim().split(/\s+/); return q === device && z === `z_${key}`; });

const pack = (o) => btoa(String.fromCharCode(...enc.encode(JSON.stringify(o)))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const unpack = (s) => { try { return JSON.parse(dec.decode(Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0)))); } catch { return null; } };

/** What a point tells others: how one comes in and whose answer counts, under its own name. */
export const shown = (point) => { const { from, limits, ice, accounts, ...rest } = fairPoint({ ...point, label: named(point) }) ?? {}; return rest; };
/** The link that carries a point: opened = the web app with it, on + = the same in the app. web: where the web app lies. */
export const linkOf = (point, web) => `${String(web ?? '').split('#')[0]}#tide=${pack(shown(point))}`;

/** A point from a text: a link with #tide=, a project.json, or the piece of one a moon's card copies. → point | null */
export function pointOf(text) {
  const s = String(text ?? '').trim(), link = /#tide=([A-Za-z0-9_-]+)$/.exec(s);
  if (link) return fairPoint(unpack(link[1]));
  if (!/"(tides|gateways)"\s*:/.test(s)) return null;
  for (const t of [s, `{${s.replace(/^\{|\}$/g, '').replace(/,\s*$/, '')}}`]) { try { return fairPoint(JSON.parse(t)); } catch { /* the piece without its brackets comes next */ } }
  return null;
}

/** Where the project.json of a pasted domain or page lies, or null: an address that is something else (a share, a folder, a bucket). */
export function projectAddress(text) {
  const s = String(text ?? '').trim();
  const url = /^[a-z0-9-]+(\.[a-z0-9-]+)*\.[a-z]{2,}\/?$/i.test(s) ? `https://${s}` : s;
  if (!/^https:\/\/\S+$/i.test(url) && !/^http:\/\/(localhost|127(\.\d{1,3}){3}|\[::1\])(:\d+)?(\/\S*)?$/i.test(url)) return null;
  let u; try { u = new URL(url); } catch { return null; }
  if (/\/(s|remote\.php|public\.php|index\.php|apps|s3|api)(\/|$)/.test(u.pathname)) return null;
  const path = u.pathname.endsWith('project.json') ? u.pathname : `${u.pathname.replace(/\/?(index\.html)?$/, '')}/project.json`;
  return `${u.origin}${path}`;
}

/** The point a domain names in its project.json. → Promise(point | null): none there, or not readable from here */
export async function pointAt(text, { fetch = globalThis.fetch, ms = ANSWER_MS } = {}) {
  const at = projectAddress(text);
  if (!at) return null;
  let timer = 0;
  try {
    const read = Promise.resolve(fetch(at, { cache: 'no-cache' })).then((r) => (r.ok ? r.json() : null));
    return fairPoint(await Promise.race([read, new Promise((done) => { timer = setTimeout(() => done(null), ms); })]), { from: at });
  } catch { return null; } finally { clearTimeout(timer); }
}

const signersOf = (p) => String(p?.signer ?? '').split('\n').filter(Boolean);
const oneSigner = (a, b) => (signersOf(a).length || signersOf(b).length ? signersOf(a).some((x) => signersOf(b).includes(x)) : true);
/**
 * The same sharing point: the same way in – or, its links renewed, the same address or the same name at the same host with a
 * signer in common (one moon may hold several points, so its signer alone says nothing; a new signer at the same address is another point).
 */
export const samePoint = (a, b) => Boolean(a && b) && ((Boolean(a.tides?.[0]?.join) && a.tides[0].join === b.tides?.[0]?.join)
  || (oneSigner(a, b) && ((Boolean(a.from) && a.from === b.from) || (hostOf(a) === hostOf(b) && named(a) === named(b)))));

/**
 * A point comes to those this person keeps. home: the one of the app. Known already = its links are renewed, its name stays.
 * → { list: the points to keep, point: as it is known here, had: true when it was known before }
 */
export function withPoint(kept, point, home = null, others = []) { // others: the names my other cards have here – a folder of mine called „Kino“ is no tide of the sharing point „Kino“
  const all = Array.isArray(kept) ? kept : [], fair = home ? fairPoint(home) : null;
  if (fair && samePoint(fair, point)) return { list: all, point: { ...home, label: home.label || 'Sign' }, had: true };
  const i = all.findIndex((x) => samePoint(x, point));
  if (i >= 0) { const now = { ...point, label: all[i].label, name: named(point) }; return { list: all.map((x, j) => (j === i ? now : x)), point: now, had: true }; }
  const taken = new Set([...(home ? [home.label || 'Sign'] : []), ...all.map((x) => x.label), ...others.filter(Boolean)].map((x) => x.toLowerCase()));
  let label = point.label;
  if (taken.has(label.toLowerCase())) label = `${point.label} · ${hostOf(point)}`;
  for (let n = 2; taken.has(label.toLowerCase()); n++) label = `${point.label} · ${hostOf(point)} ${n}`;
  const mine = { ...point, label, name: named(point) };
  return { list: [...all, mine], point: mine, had: false };
}
