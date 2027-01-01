// refused.js — a server's no stands for a while, and a server that turns my address away is left alone until it is over (01.01.).
//
// Purpose:   a Nextcloud counts every failed try per address, whatever device asks: behind one router all by IPv4 are one, all by
//            IPv6 another (the first 56 bits), and a phone on mobile data is a third. More than 10
//            within 30 min and it turns the whole address away, the right link and the right password too: a public link
//            says 500 (MaxDelayReached), an account 429. The two are counted apart: dead links shut the links, and an APK logged in
//            as Moon goes in beside an iPad that gets 500 (measured 01.01.). At a link each question asked meanwhile counts as one
//            more try, so whoever goes on asking keeps it shut for everyone (user 31.12.: „tide nicht gefunden (500)“ at the first start,
//            Safari and Firefox on the iPad, from the home screen). The app did that itself: the link of an earlier tide in a list
//            is a failed try, asked 3 times every 30 s – two of them, and after 30 s nobody in that Wi-Fi came in. Now
//              no           401 = kept for NO_MS: asked there again, it is said here and nothing goes out. Another password is
//                           another question.
//              gone         410 = a link the server does not know (its 401 says so), or whose folder is gone (404 at its root);
//                           a link that only wants its password stays 401
//              turned away  429, also where a link says 500 = that server's links, or its accounts, are asked again after
//                           HELD_MS, then each time after twice as long; the first other answer ends it. The app opened anew
//                           asks after HELD_MS at the latest.
//              at rest      403 = an account switched off (a Nextcloud says 503, DisabledUserException): it costs no try and is
//                           asked as often as before
// In / out:  wayOf({ base, user, password }) → way · standing(way) → a status to go on with, or null = ask ·
//            heard(way, { method, path, began }, res) → the answer the app goes on with · heldLeft() → ms
// Depends:   pocket.js (what stands is still there after a restart; of a login nothing is written down)
// Test:      tests/refused.test.mjs · held against a real Nextcloud 34.0.6 with WebAppPassword 26.11.0 (01.01.2027)
// Limits:    the 10 tries are Nextcloud's (auth.bruteforce.max-attempts), links and accounts counted apart · a dead link costs 1 try
//            in 30 min and device, 180 before · turned away, a device asks after 5, 15, 35, 75 min …: 2 tries of its own in the 30 min
//            that count, so up to 5 devices that wait are in again after 35 min, any number of them after 75.

import { pocket } from './pocket.js';

export const NO_MS = 30 * 60_000, HELD_MS = 5 * 60_000, HELD_MAX_MS = 160 * 60_000;
const KEY = 'sign.refused';

const nos = new Map(); // way.key → { status, at, keep }
const held = new Map(); // way.server → { at, times }
let known = false;
/** What stood when the app was last open. Someone opened it again: a server that turned me away is asked after HELD_MS at the latest. */
function recall() {
  if (known) return;
  known = true;
  const was = pocket.json(KEY, null);
  for (const [key, no] of Object.entries(was?.nos ?? {})) nos.set(key, { ...no, keep: true });
  for (const [server, h] of Object.entries(was?.held ?? {})) held.set(server, { at: h.at, times: 1 });
}
const keep = () => pocket.set(KEY, { nos: Object.fromEntries([...nos].filter(([, no]) => no.keep && lasts(no.at, NO_MS)).map(([key, { status, at }]) => [key, { status, at }])), held: Object.fromEntries(held) });
/** Is it less than ms ago? A clock set back in between ends it. */
const lasts = (at, ms) => { const since = Date.now() - at; return since >= 0 && since < ms; };
const pauseOf = (h) => Math.min(HELD_MAX_MS, HELD_MS * 2 ** (h.times - 1));

/** The way a store asks: what a no belongs to (this address with this login), and whose tries are counted together. */
export function wayOf({ base, user = '', password = '' }) {
  const link = /\/public\.php\//.test(base), cloud = link || /\/remote\.php\//.test(base);
  return { link, cloud, server: `${/^https?:\/\/[^/]+/.exec(base)?.[0] ?? base} ${link ? 'links' : 'accounts'}`, key: link && !password ? base : `${base} ${user}:${password}`, keep: link && !password };
}

/** What stands against asking now. → 429 (turned away) · 401 · 410 · null = ask */
export function standing(way) {
  recall();
  const h = held.get(way.server), no = nos.get(way.key);
  if (h && lasts(h.at, pauseOf(h))) return 429;
  return no && lasts(no.at, NO_MS) ? no.status : null;
}

/** An answer came. began: when it was asked – what was under way as the server turned me away is the same once, not a second time. */
export async function heard(way, { method, path, began }, res) {
  const text = way.cloud && [401, 500, 503].includes(res.status) ? await res.text() : '', h = held.get(way.server), late = h && began <= h.at;
  if (way.cloud && (res.status === 429 || (res.status === 500 && /MaxDelayReached/.test(text)))) {
    if (!late) { held.set(way.server, { at: Date.now(), times: (h?.times ?? 0) + 1 }); keep(); }
    return new Response(null, { status: 429 });
  }
  const as = res.status === 401 ? (way.link && /Username or password was incorrect/.test(text) ? 410 : 401)
    : res.status === 404 && way.link && method === 'PROPFIND' && !path ? 410
      : res.status === 503 && /DisabledUserException/.test(text) ? 403 : null;
  const over = !late && held.delete(way.server), no = as === 401 || as === 410;
  if (no) nos.set(way.key, { status: as, at: Date.now(), keep: way.keep });
  if ((!no && nos.delete(way.key)) || over || (no && way.keep)) keep();
  if (as) return new Response(null, { status: as });
  return text ? new Response(text, { status: res.status, headers: res.headers }) : res;
}

/** How long until a server that turned me away may be asked again, the nearest one: ms, 0 = none does. */
export function heldLeft() {
  recall();
  const left = [...held.values()].map((h) => h.at + pauseOf(h) - Date.now()).filter((ms) => ms > 0);
  return left.length ? Math.min(...left) : 0;
}

/** Tests only: as if nothing had been asked yet (kept = true: as if the app was opened anew). */
export function forgetRefused({ kept = false } = {}) { nos.clear(); held.clear(); known = false; if (!kept) pocket.remove(KEY); }
