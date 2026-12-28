// sw.js — the web app starts offline: the shell and all modules are kept on the device.
// Limits: the cache is the app (≈ 200 KB); Takes never go here (they live in OPFS / sharing points).
// Network first (14.11.): a new version is used at once; the cache answers only when the network does not (offline);
// the browser's own cache is asked to check again (no-cache, 19.12.).
// 17.12. (user: „iwie hält die Seite beim Öffnen“): it answered after 3 s too – on a slow network some modules came from
// the cache, older than the rest, and the page stood still at an import of something they did not have yet. Now: only
// offline. Older caches are deleted, so modules of two versions never mix. Only its own (28.12.): sign.app and sign.lite share
// one address (signclip.github.io), so each sees the other's cache as well.
const OWN = 'sign-shell-', SHELL = `${OWN}21`;
self.addEventListener('install', (e) => { self.skipWaiting(); e.waitUntil(caches.open(SHELL).then((c) => c.addAll(['./', './index.html', './manifest.json', './icons/icon.svg', './icons/icon-192.png', './9-ui/look.css']))); });
self.addEventListener('activate', (e) => e.waitUntil(caches.keys()
  .then((keys) => Promise.all(keys.filter((k) => k.startsWith(OWN) && k !== SHELL).map((k) => caches.delete(k))))
  .then(() => self.clients.claim())));
self.addEventListener('fetch', (e) => {
  // shared to the installed app (manifest share_target, 27.11.): the wavelets wait in their own cache, the app takes them in (9-ui/intake.js)
  if (e.request.method === 'POST' && new URL(e.request.url).pathname.endsWith('/share')) {
    e.respondWith((async () => {
      const form = await e.request.formData(), cache = await caches.open('sign-shared');
      let n = 0;
      // a post or a page shared as text and link (28.11.): kept as a small page, so it becomes a Take of words like any page
      const words = ['title', 'text', 'url'].map((k) => String(form.get(k) ?? '').trim());
      if (words.some(Boolean)) {
        const esc = (t) => t.replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]));
        const link = words[2] || (words[1].match(/https?:\/\/\S+/) ?? [''])[0], host = (() => { try { return new URL(link).hostname.replace(/^www\./, ''); } catch { return 'shared'; } })();
        const page = `<html><head><title>${esc(words[0] || host)}</title></head><body><p>${esc(words[1])}</p><a href="${esc(link)}">${esc(link)}</a></body></html>`;
        await cache.put(`./shared/${Date.now()}-${n++}`, new Response(page, { headers: { 'content-type': 'text/html', 'x-name': encodeURIComponent(`${host}.html`) } }));
      }
      for (const f of form.getAll('files')) if (f && typeof f !== 'string') await cache.put(`./shared/${Date.now()}-${n++}`, new Response(f, { headers: { 'content-type': f.type || 'application/octet-stream', 'x-name': encodeURIComponent(f.name || 'shared') } }));
      return Response.redirect('./index.html', 303);
    })());
    return;
  }
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  // 19.12. (user: „In Safari funktioniert das noch nicht · Cache löschen?“): the browser's own cache held a module up to 10 min
  // (GitHub Pages: max-age 600) – every module is asked again (no-cache: a short 304 when it is the same), so a new build is there at the next opening
  const fresh = fetch(e.request.url, { cache: 'no-cache', credentials: 'same-origin' }).then((res) => {
    if (res.ok) { const copy = res.clone(); caches.open(SHELL).then((c) => c.put(e.request, copy)); }
    return res;
  });
  e.respondWith(fresh.catch(() => caches.match(e.request, { cacheName: SHELL }).then((hit) => hit ?? Response.error())));
});
