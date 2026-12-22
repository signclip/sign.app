// one-login.js — in the native app: each login speaks to a Nextcloud in a session of its own (22.12.).
//
// Purpose:   in the APK every request goes through CapacitorHttp and shares one set of cookies. A Nextcloud opens a
//            session with the first login it sees and, on its OCS addresses, believes that session before the login
//            sent along (ocs/v1.php: handleLogin only while nobody is logged in). So right after Moon made an account
//            everything asked as the new person was still answered as Moon: her Sign/ was looked for at Moon, and the
//            app password meant for her was one of Moon's. A device with Moon, Atlas and Groups mixes them the same way.
//            Here one login at a time speaks to a server: before another one asks, those under way end and the
//            server's cookies go, so Nextcloud logs in what is sent. The same login asks side by side as before.
//            A session older than FRESH_MS goes too: what changes accounts wants a password seen lately (Nextcloud:
//            30 min), and gets it with each new login.
// In / out:  oneLogin(fetch, clear) → fetch · installOneLogin(globalThis) → true when installed (native app only; a
//            browser sends no cookies to another address by itself)
// Depends:   native: Capacitor.Plugins.CapacitorCookies.clearCookies({ url })
// Test:      tests/onboard.test.mjs (a Nextcloud with sessions), tests/ui.test.mjs
// Limits:    only a Nextcloud's own addresses (/ocs/, /remote.php/, /public.php/, /index.php/); the gateway and the
//            app's own wavelets pass as they are · WebDAV verbs and bytes go through DavHttp, which keeps no cookies
//            · a request that never answers holds the next login HANG_MS at most.

export const FRESH_MS = 10 * 60_000, HANG_MS = 60_000;
const NEXTCLOUD = /\/(ocs|remote\.php|public\.php|index\.php)\//;

const loginOf = (url, init) => new Headers(init?.headers ?? (typeof url === 'object' && url?.headers) ?? {}).get('authorization') ?? '';

/** fetch, one login at a time per server. clear(origin): the server's cookies go. now, hangMs: for tests. */
export function oneLogin(base, clear, { now = () => Date.now(), hangMs = HANG_MS } = {}) {
  const servers = new Map(); // origin → { who, since, ready, under: Set, queue: [{ who, go }] }
  const pump = (s, origin) => {
    while (s.queue.length) {
      const next = s.queue[0], same = s.who === next.who && now() - s.since < FRESH_MS;
      if (!same) {
        if (s.under.size) return; // another login is still under way: it ends first
        s.who = next.who; s.since = now();
        s.ready = Promise.resolve(clear(origin)).catch(() => {});
      }
      s.queue.shift();
      const mark = {};
      s.under.add(mark);
      const end = () => { clearTimeout(mark.timer); if (s.under.delete(mark)) pump(s, origin); };
      mark.timer = setTimeout(end, hangMs);
      mark.timer?.unref?.(); // in node a test ends without waiting for it
      next.go(s.ready, end);
    }
  };
  return (url, init) => {
    let at = null;
    try { at = new URL(typeof url === 'object' && url?.url ? url.url : String(url)); } catch { /* the app's own wavelets, by a relative path */ }
    if (!at || !NEXTCLOUD.test(at.pathname)) return base(url, init);
    const s = servers.get(at.origin) ?? { who: null, since: 0, ready: null, under: new Set(), queue: [] };
    servers.set(at.origin, s);
    return new Promise((resolve, reject) => {
      s.queue.push({ who: loginOf(url, init), go: (ready, end) => ready.then(() => base(url, init)).then(resolve, reject).finally(end) });
      pump(s, at.origin);
    });
  };
}

/** In the native app: fetch keeps the logins apart. Installed before dav-fetch.js, which hands on what it does not send itself. */
export function installOneLogin(g = globalThis) {
  const cookies = g.Capacitor?.Plugins?.CapacitorCookies;
  if (!cookies?.clearCookies || !g.Capacitor?.isNativePlatform?.() || g.fetch?.oneLogin) return false;
  const f = oneLogin(g.fetch.bind(g), (url) => cookies.clearCookies({ url }));
  f.oneLogin = true;
  g.fetch = f;
  return true;
}
