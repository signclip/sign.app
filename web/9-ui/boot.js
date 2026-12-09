// boot.js — the first lines the page runs: the two languages, the service worker, start.
//
// Purpose:   index.html names this wavelet instead of carrying the lines itself (27.11., audit M9): the page's
//            Content-Security-Policy allows scripts from the app's own wavelets only, none written into a page.
// Depends:   9-ui/app.js (start), 0-i18n/locales
// Test:      tests/ui.test.mjs (the pages carry no script of their own); the start itself in Chrome
// Limits:    two languages are read before anything shows (≈ 10 KB each).

import { start } from './app.js';

const load = (l) => fetch(new URL(`../0-i18n/locales/${l}.json`, import.meta.url)).then((r) => r.json());
const [de, en] = await Promise.all([load('de'), load('en')]);
// 30.11.: not inside the APK – its wavelets lie in the app itself, and a service worker there only stood between the app and
// them (a cached old module, a library or a map tile answered late); one registered by an earlier APK goes
const native = Boolean(globalThis.Capacitor?.isNativePlatform?.());
if ('serviceWorker' in navigator && native) navigator.serviceWorker.getRegistrations?.().then((all) => all.forEach((r) => r.unregister()), () => {});
else if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js');
start({ locales: { de, en } });
