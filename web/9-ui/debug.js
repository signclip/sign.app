// debug.js — what the app asked the network, to find a failure on a phone (15.11.).
//
// Purpose:   every request (method, address without query and token, answer or error, time) goes into a short log;
//            hold the line under the circles in the sharing menu = the log as a wavelet into the share row.
//            Passwords, tokens, accounts, wavelet names and contents never go in: only method, host, the kind of path
//            (redact), status, the error's text.
// Depends:   browser fetch, pocket.js (kept on this device)
// Test:      tests/ui.test.mjs (redact)
// Limits:    the last 120 requests, ≤ 40 KB · kept on this device until replaced.

import { pocket } from '../2-storage/pocket.js';

const KEY = 'sign.debug', MAX = 120;

// Path parts that say what was asked and nothing about whom or what: the servers' own words, Sign's folders.
const PLAIN = new Set(('remote.php public.php index.php status.php dav webdav files uploads ocs v1.php v2.php v1 v2 apps cloud core login flow poll '
  + 'files_sharing provisioning_api api shares users groups capabilities user s s3 '
  + 'take echo chain hello join within quiet signer amber tideline knot index backup').split(' '));

/**
 * An address as it may be logged: no query, no user info, and of the path only what names no one (27.11., audit N1) –
 * a link's token, an account, a wavelet's name (its context words, its person) become "…"; the last part keeps its ending.
 *   https://cloud/public.php/dav/files/AbCdEf123/take/2026.11/(Essen)@(Lena)….v.webm
 *   → https://cloud/public.php/dav/files/…/take/2026.11/….v.webm
 */
export function redact(url) {
  try {
    const u = new URL(String(url));
    const parts = u.pathname.split('/').map((p, i, all) => {
      let d = p;
      try { d = decodeURIComponent(p); } catch { /* as it stands */ }
      if (!d || PLAIN.has(d) || /^\d{4}\.\d{2}$/.test(d)) return d;
      return `…${i === all.length - 1 ? (/(\.[a-z0-9]{1,8}){1,2}$/i.exec(d)?.[0] ?? '') : ''}`;
    });
    return `${u.protocol}//${u.host}${parts.join('/')}`;
  } catch { return String(url).split(/[?#]/)[0].slice(0, 200); } // the app's own wavelets (relative): nothing of anyone in them
}

const read = () => pocket.json(KEY, []);
export function note(entry) {
  pocket.set(KEY, [...read(), { t: new Date().toISOString().slice(11, 19), ...entry }].slice(-MAX)); // full or private: not noted
}

/** Every fetch from now on is logged (installed after dav-fetch.js, so WebDAV verbs are seen too). */
export function installDebug(g = globalThis) {
  if (!g.fetch || g.fetch.logged) return;
  const base = g.fetch;
  const f = async (url, init = {}) => {
    const start = Date.now(), method = String(init.method ?? 'GET').toUpperCase(), where = redact(url?.url ?? url);
    try {
      const res = await base(url, init);
      note({ method, where, status: res.status, ms: Date.now() - start });
      return res;
    } catch (err) {
      note({ method, where, error: String(err?.message ?? err).slice(0, 300), ms: Date.now() - start, online: g.navigator?.onLine, hidden: g.document?.hidden });
      throw err;
    }
  };
  f.logged = true; f.dav = base.dav;
  g.fetch = f;
  // what failed in the app itself (30.11., user: „die Karte wird in der APK noch nicht geladen · audio zu Text funktioniert
  // noch nicht“): an error nobody caught, with the wavelet it came from and its line – never the values it held
  const at = (wavelet, line) => `${String(wavelet ?? '').split('/').pop() || '?'}:${line ?? '?'}`;
  g.addEventListener?.('error', (e) => note({ method: 'error', where: at(e.filename, e.lineno), error: String(e.message ?? e.error ?? '?').slice(0, 300), ms: 0 }));
  g.addEventListener?.('unhandledrejection', (e) => { const r = e.reason; note({ method: 'error', where: at(String(r?.stack ?? '').match(/\/([\w.-]+\.m?js):(\d+)/)?.[1], String(r?.stack ?? '').match(/\.m?js:(\d+)/)?.[1]), error: String(r?.message ?? r ?? '?').slice(0, 300), ms: 0 }); });
}

/** A step of the app worth knowing on a phone (30.11.): what – 'map', 'whisper' –, how far, and an error if one came. */
export function step(what, how, error = null, ms = 0) { note({ method: what, where: String(how).slice(0, 120), ...(error ? { error: String(error?.message ?? error).slice(0, 300) } : { status: 'ok' }), ms }); }

/** The log as a text wavelet (one line per request), with the app version and the device's view of the network. */
export function logFile(version = '') {
  const lines = read().map((e) => `${e.t} ${e.method} ${e.where} ${e.status ?? `ERROR ${e.error}`} ${e.ms}ms${e.hidden ? ' (in background)' : ''}${e.online === false ? ' (offline)' : ''}`);
  const native = globalThis.Capacitor?.isNativePlatform?.() ? 'APK' : 'web';
  const head = `Sign ${version} · ${native} · ${navigator.userAgent}\nonline: ${navigator.onLine} · webgpu: ${Boolean(navigator.gpu)} · memory: ${navigator.deviceMemory ?? '?'} GB · isolated: ${Boolean(globalThis.crossOriginIsolated)} · service worker: ${Boolean(navigator.serviceWorker?.controller)}\n\n`;
  return new File([head + lines.join('\n') + '\n'], 'sign-debug.txt', { type: 'text/plain' });
}
