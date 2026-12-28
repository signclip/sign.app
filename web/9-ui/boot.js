// boot.js — the first lines the page runs: the two languages, the service worker, start.
//
// Purpose:   index.html names this wavelet instead of carrying the lines itself (27.11., audit M9): the page's
//            Content-Security-Policy allows scripts from the app's own wavelets only, none written into a page.
// Depends:   9-ui/app.js (start), 0-i18n/locales, 9-ui/rest.js (closed by the ground held on: one point, until it is touched)
// Test:      tests/ui.test.mjs (the pages carry no script of their own); the start itself in Chrome
// Limits:    two languages are read before anything shows (≈ 10 KB each).


const rested = await import('./rest.js').then((m) => m.atRest(), () => null); // 22.12.: the app was closed here – nothing of it is loaded before a touch
const load = (l) => fetch(new URL(`../0-i18n/locales/${l}.json`, import.meta.url)).then((r) => r.json());
const [de, en] = await Promise.all([load('de'), load('en')]);
// 30.11.: not inside the APK – its wavelets lie in the app itself, and a service worker there only stood between the app and
// them (a cached old module, a library or a map tile answered late); one registered by an earlier APK goes
const native = Boolean(globalThis.Capacitor?.isNativePlatform?.());
if ('serviceWorker' in navigator && native) navigator.serviceWorker.getRegistrations?.().then((all) => all.forEach((r) => r.unregister()), () => {});
else if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js');
// 17.12.: the app's modules loaded here, not by a static import – if one fails (two versions mixed in a cache, a module
// missing), the page says so instead of standing still, empties the caches and loads once more by itself
try {
  // 19.12. (user: „Neue webapp die in Safari fragt ob bisheriges behalten wie neues onboarding neues konto“): the persons of this
  // device first, then the question – on as one of them, or + = a new person from the first step (start-ask.js)
  await import('./persons-boot.js');
  const { askAtStart, keepsHere, sayAtStart } = await import('./start-ask.js');
  const L = (navigator.language ?? '').toLowerCase().startsWith('de') ? de : en;
  if (!native && !(await keepsHere())) { sayAtStart(L['start.private']); await new Promise(() => {}); } // 28.12.: a private tab: said, nothing is begun that would be gone
  const answer = await askAtStart({ native, words: { keep: L['start.keep'], add: L['start.add'] } });
  if (answer === 'reload') await new Promise(() => {}); // the page opens anew as the person chosen, or as the new one
  const { start } = await import('./app.js');
  sessionStorage.removeItem('sign-reloaded');
  start({ locales: { de, en } });
  if (rested) (await import('./closing.js')).openFrom(rested); // it opens out of the point it rested in
} catch (err) {
  console.error('start', err);
  rested?.el.remove();
  if (!sessionStorage.getItem('sign-reloaded')) {
    sessionStorage.setItem('sign-reloaded', '1');
    await Promise.all([
      ...(await caches?.keys?.().catch(() => []) ?? []).filter((k) => k !== 'sign-shared').map((k) => caches.delete(k)),
      ...(await navigator.serviceWorker?.getRegistrations?.().catch(() => []) ?? []).map((r) => r.unregister()),
    ]).catch(() => {});
    location.reload();
  } else {
    document.body.insertAdjacentHTML('beforeend', `<pre style="position:fixed;inset:auto 12px 12px;white-space:pre-wrap;font:12px monospace;background:#fff;color:#a33;padding:8px;border-radius:8px">${String(err?.stack ?? err).replace(/[<&]/g, (c) => ({ '<': '&lt;', '&': '&amp;' })[c]).slice(0, 900)}</pre>`);
  }
}
