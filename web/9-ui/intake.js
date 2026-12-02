// intake.js — files come into the app: dropped onto the window, or shared from another app (27.11., user).
//
// Purpose:   the screen side of 5-take/intake.js. A file dropped anywhere on the app, or shared to the installed web
//            app (manifest share_target → sw.js keeps the files → picked up here at the start), becomes a Take in the
//            own sharing point, goes on by the rules like every Take (engine.afterTake) and is found in Similar.
//            One short line says what came in and what was refused. No button, no menu: the window is the target.
//            30.11.: a .zip is opened (only what names people, notes and .vcf inside); an Instagram export's lists and
//            Logseq pages that are someones or groups become my contacts (1-model/people-import.js); a Logseq page stays a
//            note too.
// Depends:   browser; 5-take/intake.js, device-keys.js
// Test:      the logic in tests/intake.test.mjs; drop and share on a device.
// Limits:    files one after the other · a video's length is read from the file by the browser (≤ 3 s wait, else 0) ·
//            sharing into the app needs the installed web app on Android (Chrome); iOS has no share target for web
//            apps — there the way is the native app · a dropped folder is not walked: folders come in by Plus.

import { takeFromFile, sortFile } from '../5-take/intake.js';
import { entriesOf, bytesOf } from '../1-model/zip.js';
import { logseqPeople, instagramPeople, isPeopleFile, propertiesOf, pageKind } from '../1-model/people-import.js';
import { deviceKeys } from './device-keys.js';

export const SHARED = 'sign-shared'; // the cache where sw.js lays shared files down

/** How long a video is, read by the browser. → ms (0 if it cannot tell) */
function lengthOf(blob) {
  return new Promise((done) => {
    const v = document.createElement('video'), url = URL.createObjectURL(blob);
    const end = (ms) => { URL.revokeObjectURL(url); done(ms); };
    v.preload = 'metadata'; v.onloadedmetadata = () => end(Number.isFinite(v.duration) ? Math.round(v.duration * 1000) : 0); v.onerror = () => end(0);
    setTimeout(() => end(0), 3000); v.src = url;
  });
}

export function intakeOf(A) {
  /** files: File[] or Blob-likes with a name → how many became Takes */
  async function take(given) {
    if (!A.store || !A.person) { A.say?.('noch nicht bereit'); return 0; }
    const deviceKey = (await deviceKeys().catch(() => null))?.device ?? null;
    let came = 0, people = 0;
    const refused = [];
    // a .zip (30.11.: an Instagram export, a Logseq graph): what is inside that names people or is a note or a contacts file
    const files = [];
    for (const f of given) {
      if (!/\.zip$/i.test(f.name ?? '') && f.type !== 'application/zip') { files.push(f); continue; }
      try {
        for (const e of await entriesOf(f)) {
          if (!(isPeopleFile(e.name) || /\.(vcf|md|markdown)$/i.test(e.name)) || /(^|\/)(\.|__MACOSX|logseq\/bak|logseq\/\.recycle)/.test(e.name)) continue;
          const bytes = await bytesOf(f, e);
          files.push(Object.assign(new Blob([bytes]), { name: e.name, type: /\.vcf$/i.test(e.name) ? 'text/vcard' : /\.json$/i.test(e.name) ? 'application/json' : 'text/markdown' }));
        }
      } catch (err) { console.warn('zip', err); refused.push(f.name); }
    }
    // people (30.11., people-import.js): an Instagram export's lists together, Logseq pages that are someones or groups together – as cards for my contacts
    const insta = [], pages = [];
    for (const f of files) {
      const kind = isPeopleFile(f.name ?? '');
      if (kind === 'instagram') insta.push({ name: f.name, text: await f.text() });
      else if (kind === 'logseq') { const text = await f.text(); f.page = text; if (pageKind(f.name, propertiesOf(text))) pages.push({ name: f.name, text }); }
    }
    for (const [list, read, label] of [[insta, instagramPeople, 'Instagram'], [pages, logseqPeople, 'Logseq']]) {
      if (!list.length) continue;
      const r = read(list);
      if (r.people) people += (await A.engine?.importContacts(r.text, { name: label })) ?? 0;
    }
    for (const f of files) {
      if (isPeopleFile(f.name ?? '') === 'instagram') continue; // a list of accounts: no Take
      const file = { name: f.name ?? 'file', type: f.type ?? '', size: f.size ?? 0 };
      try {
        if (/\.vcf$/i.test(file.name) || /^text\/(x-)?vcard|^text\/directory/i.test(file.type)) { // a contacts app's export (29.11.): no Take – my description of each someone (connections.js)
          const n = (await A.engine?.importContacts(await f.text(), { name: file.name })) ?? 0; // the name: a card in no group belongs to the group called like the file
          if (n) people += n; else refused.push(file.name);
          continue;
        }
        if (/\.(csv|tsv|json)$/i.test(file.name)) { // a table of another system (29.11., via-api.js): no Take – arrivals at a project's sharing points on the map
          const r = (await A.engine?.importApi?.(await f.text(), { name: file.name })) ?? { came: 0 };
          if (r.came) people += r.came; else refused.push(file.name);
          continue;
        }
        if (sortFile(file).refused) { refused.push(file.name); continue; } // sorted before reading: a refused file is never loaded
        const bytes = new Uint8Array(await f.arrayBuffer());
        const got = await takeFromFile({ ...file, bytes }, { store: A.store, device: A.device, person: A.person, deviceKey, now: Date.now(), lengthMs: sortFile(file).as === 'v' ? await lengthOf(f) : 0 });
        if (got.refused) { refused.push(file.name); continue; }
        came += 1;
        A.engine?.afterTake(got.saved.paths).catch(() => {});
        A.computed?.after(got); // a visual brought in gets its landmarks and mask like a take of one's own (computed.js)
        A.likeness?.after(got); // and its faces: an imported picture with one face and one name gives that name (likeness-flow.js)
      } catch (err) { console.warn('intake', err); refused.push(file.name); }
    }
    if (came) A.reindex?.();
    A.say?.([came ? `${came} herein` : '', people ? `${people} Kontakte herein` : '', refused.length ? `nicht: ${refused.slice(0, 2).join(', ')}${refused.length > 2 ? ' …' : ''}` : ''].filter(Boolean).join(' · '));
    return came + people;
  }

  /** Files shared to the installed web app wait in a cache (sw.js): take them in, then clear. */
  async function shared() {
    if (!globalThis.caches || !A.store || !A.person) return 0; // not ready yet: the files wait in the cache
    const cache = await caches.open(SHARED), keys = await cache.keys();
    const files = [];
    for (const k of keys) {
      const res = await cache.match(k), blob = await res.blob();
      files.push(Object.assign(blob, { name: decodeURIComponent(res.headers.get('x-name') ?? 'shared') }));
      await cache.delete(k);
    }
    return files.length ? take(files) : 0;
  }

  function listen(target = document) {
    target.addEventListener('dragover', (e) => { if (e.dataTransfer?.types?.includes('Files')) e.preventDefault(); });
    target.addEventListener('drop', (e) => {
      const files = [...(e.dataTransfer?.files ?? [])];
      if (!files.length) return;
      e.preventDefault();
      take(files);
    });
    shared().catch((err) => console.warn('shared', err));
    document.addEventListener('visibilitychange', () => { if (!document.hidden) shared().catch(() => {}); });
  }

  return { take, shared, listen };
}
