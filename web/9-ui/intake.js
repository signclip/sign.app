// intake.js — wavelets come into the app: dropped onto the window, or shared from another app (27.11., user).
//
// Purpose:   the screen side of 5-take/intake.js. A wavelet dropped anywhere on the app, or shared to the installed web
//            app (manifest share_target → sw.js keeps the wavelets → picked up here at the start), becomes a Take in the
//            own sharing point, goes on by the rules like every Take (engine.afterTake) and is found in Similar.
//            One short line says what came in and what was refused. No button, no menu: the window is the target.
//            30.11.: a .zip is opened (only what names people, notes and .vcf inside); an Instagram export's lists and
//            Logseq pages that are someones or groups become my contacts (1-model/people-import.js); a Logseq page stays a
//            note too.
//            05.12. (user: „Import von Logseq … mit eigenständigen Videodateien eingebettet“): a note and the videos it
//            embeds come in together – dropped together, or in one .zip (a Logseq folder: pages/, journals/, assets/).
//            Each video is a Take of its own (its words: its name, the note's title, the block that embeds it; its
//            day: the note's, where the note says it); the note keeps its own wavelet and gets a line on top that names
//            its videos in their order (5-take/intake.js besideOf, linePages). Out of a .zip only the videos a note
//            embeds are read, one at a time; a video that came in before is found by its name.
//            17.12. (TODO apps: „a photo's date, position and tags = date, dune and words of its take“ · „.jpg .mov .webm
//            .mp3 .m4a through import-take.js: the intake calls it“): a picture, a .mov, a .webm, a sound on its own goes in
//            as it came (4-save/import-take.js); what its bytes say about themselves (1-model/media-meta.js) gives its
//            take a day, a dune and words – a note that embeds it says first.
// Depends:   browser; 5-take/intake.js, note-view.js (takesBeside), device-keys.js
// Test:      the logic in tests/intake.test.mjs and tests/outline.test.mjs; drop and share on a device.
// Limits:    wavelets one after the other · a video's length is read from the wavelet by the browser (≤ 3 s wait, else 0) ·
//            a video out of a .zip lies whole in memory while it is saved (≤ 500 MiB, 5-take/intake.js sortWavelet) ·
//            sharing into the app needs the installed web app on Android (Chrome); iOS has no share target for web
//            apps — there the way is the native app · a dropped folder is not walked: folders come in by Plus.

import { takeFromFile, sortWavelet, besideOf, linePages, nameKey } from '../5-take/intake.js';
import { importTake } from '../4-save/import-take.js';
import { takesBeside } from './note-view.js';
import { entriesOf, bytesOf } from '../1-model/zip.js';
import { logseqPeople, instagramPeople, isPeopleFile, propertiesOf, pageKind } from '../1-model/people-import.js';
import { deviceKeys } from './device-keys.js';
import { metaOf } from '../1-model/media-meta.js';
import { nameContext } from '../5-take/intake.js';
import { limit } from '../1-model/limits.js';

export const SHARED = 'sign-shared'; // the cache where sw.js lays shared wavelets down
const MEDIA = /\.(mp4|m4v|mov|webm|jpe?g|png|webp|gif|heic|avif|mp3|m4a|aac|wav|ogg|opus|flac)$/i, OTHER = /\.(m4v|mov|webm|jpe?g|png|webp|gif|heic|avif|mp3|m4a|aac|wav|ogg|opus|flac)$/i; // OTHER: what goes in as it came (import-take.js)
const TYPES = { mp4: 'video/mp4', m4v: 'video/mp4', mov: 'video/quicktime', webm: 'video/webm', jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp', gif: 'image/gif', heic: 'image/heic', avif: 'image/avif', mp3: 'audio/mpeg', m4a: 'audio/mp4', aac: 'audio/aac', wav: 'audio/wav', ogg: 'audio/ogg', opus: 'audio/ogg', flac: 'audio/flac' };
const typeOf = (name) => TYPES[/\.([a-z0-9]+)$/i.exec(String(name))?.[1]?.toLowerCase()] ?? '';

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
  /** files: Wavelet[] or Blob-likes with a name → how many became Takes */
  async function take(given) {
    if (!A.store || !A.person) { A.say?.('noch nicht bereit'); return 0; }
    const markKnot = (await deviceKeys().catch(() => null))?.markKnot ?? null;
    let came = 0, people = 0, joined = 0;
    const refused = [];
    // a .zip (30.11.: an Instagram export, a Logseq graph): what is inside that names people or is a note or a contacts wavelet
    const files = [], packed = []; // packed (05.12.): the videos inside a .zip – read only when a note embeds them
    for (const f of given) {
      if (!/\.zip$/i.test(f.name ?? '') && f.type !== 'application/zip') { files.push(f); continue; }
      try {
        for (const e of await entriesOf(f)) {
          if (/(^|\/)(\.|__MACOSX|logseq\/bak|logseq\/\.recycle)/.test(e.name)) continue;
          if (MEDIA.test(e.name)) { packed.push({ zip: f, entry: e }); continue; } // a video, a picture, a sound: read only when a note embeds it (06.12.: pictures and sound too)
          if (!(isPeopleFile(e.name) || /\.(vcf|md|markdown)$/i.test(e.name))) continue;
          const bytes = await bytesOf(f, e);
          files.push(Object.assign(new Blob([bytes], { type: /\.vcf$/i.test(e.name) ? 'text/vcard' : /\.json$/i.test(e.name) ? 'application/json' : 'text/markdown' }), { name: e.name })); // its kind when it is made: a Blob's type cannot be set afterwards (05.12., seen in Chrome: every .zip was refused)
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
    // notes and what they embed (05.12.): each note read once – the words and the day it gives the wavelets beside it, and which videos of a .zip it wants
    const leaf = (name) => String(name ?? 'file').split(/[\\/]/).pop() || 'file'; // a name without the folders of its .zip: they say where it lay, the name is its own
    const notes = files.filter((f) => sortWavelet({ name: f.name ?? '', type: f.type ?? '', size: f.size ?? 0 }).as === 'note');
    for (const f of notes) f.page ??= await f.text().catch(() => '');
    const about = besideOf(notes.map((f) => ({ name: leaf(f.name), text: f.page })));
    notes.forEach((f, i) => { f.outline = about.outlines[i]; });
    for (const p of packed) if (about.wanted.has(nameKey(p.entry.name))) files.push({ name: p.entry.name, type: typeOf(p.entry.name), size: p.entry.size, bytes: () => bytesOf(p.zip, p.entry) });
    const cellOf = async (key) => { const d = about.at.get(key); if (!d) return null; try { return await (await import('../5-take/where.js')).cellAt(d.lat, d.lon); } catch { return null; } }; // the dune a note names (📍 with lat:: lng::, 06.12.)
    /** What a wavelet's bytes say about themselves, its position as a dune (17.12.). */
    const metaFor = async (bytes, file) => {
      const m = metaOf(bytes, file);
      let cell = null;
      if (m.lat != null) { try { cell = await (await import('../5-take/where.js')).cellAt(m.lat, m.lon); } catch { cell = null; } }
      return { ...m, cell };
    };
    const both = (a, b) => { const seen = new Set(); return [...a, ...b].filter((w) => w && !seen.has(w.toLowerCase()) && seen.add(w.toLowerCase())); };
    const takesNow = new Map(), embedding = []; // nameKey → where this intake's video lies as a Take · the notes with what they embed
    for (const f of files) {
      if (isPeopleFile(f.name ?? '') === 'instagram') continue; // a list of accounts: no Take
      const file = { name: f.name ?? 'file', type: f.type ?? '', size: f.size ?? 0 };
      try {
        if (/\.vcf$/i.test(file.name) || /^text\/(x-)?vcard|^text\/directory/i.test(file.type)) { // a contacts app's export (29.11.): no Take – my description of each someone (connections.js)
          const n = (await A.engine?.importContacts(await f.text(), { name: file.name })) ?? 0; // the name: a card in no group belongs to the group called like the wavelet
          if (n) people += n; else refused.push(file.name);
          continue;
        }
        if (/\.(csv|tsv|json)$/i.test(file.name)) { // a table of another system (29.11., via-api.js): no Take – arrivals at a project's sharing points on the map
          const r = (await A.engine?.importApi?.(await f.text(), { name: file.name })) ?? { came: 0 };
          if (r.came) people += r.came; else refused.push(file.name);
          continue;
        }
        const key = nameKey(file.name);
        if (about.wanted.has(key) && OTHER.test(file.name)) { // a picture or a sound a note embeds (06.12.): a Take as it came – its words, day and dune from the note
          const data = f.bytes ? await f.bytes() : new Uint8Array(await f.arrayBuffer()), type = file.type || typeOf(file.name), meta = await metaFor(data, file), words = both(about.words.get(key) ?? [], meta.words);
          const r = await importTake({ device: A.device, person: A.person, store: A.store, markKnot, now: Date.now(), files: [{ data, name: leaf(file.name), type }],
            context: words.length ? `(${words.join(' ')})` : '', made: about.made.get(key) ?? meta.made, cell: (await cellOf(key)) ?? meta.cell, lengthMs: /^video\//.test(type) ? await lengthOf(new Blob([data], { type })) : 0 });
          came += 1; takesNow.set(key, { store: A.store, path: r.chain.path });
          A.engine?.afterTake(r.paths).catch(() => {});
          continue;
        }
        if (OTHER.test(file.name)) { // on its own (17.12.): a picture, a .mov, a .webm, a sound – as it came, with what it says about itself
          if (file.size > limit('intake')) { refused.push(file.name); continue; }
          const data = f.bytes ? await f.bytes() : new Uint8Array(await f.arrayBuffer()), type = file.type || typeOf(file.name), meta = await metaFor(data, file);
          const words = both(nameContext(leaf(file.name)).slice(1, -1).split(' '), meta.words);
          const r = await importTake({ device: A.device, person: A.person, store: A.store, markKnot, now: Date.now(), files: [{ data, name: leaf(file.name), type }],
            context: words.length ? `(${words.join(' ')})` : '', made: meta.made, cell: meta.cell, lengthMs: /^video\//.test(type) ? await lengthOf(new Blob([data], { type })) : 0 });
          came += 1;
          A.engine?.afterTake(r.paths).catch(() => {});
          continue;
        }
        const as = sortWavelet(file).as;
        if (!as) { refused.push(file.name); continue; } // sorted before reading: a refused wavelet is never loaded
        const bytes = f.bytes ? await f.bytes() : new Uint8Array(await f.arrayBuffer()), meta = as === 'v' ? await metaFor(bytes, file) : null; // an .mp4 says its day and dune too (17.12.)
        const got = await takeFromFile({ ...file, name: leaf(file.name), bytes }, { store: A.store, device: A.device, person: A.person, markKnot, now: Date.now(), outline: f.outline ?? null,
          lengthMs: as === 'v' ? await lengthOf(f.bytes ? new Blob([bytes], { type: 'video/mp4' }) : f) : 0, ...(as === 'v' ? { beside: both(about.words.get(key) ?? [], meta.words), made: about.made.get(key) ?? meta.made, cell: (await cellOf(key)) ?? meta.cell } : {}) });
        if (got.refused) { refused.push(file.name); continue; }
        came += 1;
        if (as === 'v') takesNow.set(key, { store: A.store, path: got.saved.chain.path });
        else if (got.embeds?.length) embedding.push({ chain: got.saved.chain.path, embeds: got.embeds });
        A.engine?.afterTake(got.saved.paths).catch(() => {});
        A.computed?.after(got); // a visual brought in gets its landmarks and mask like a take of one's own (computed.js)
        A.likeness?.after(got); // and its faces: an imported picture with one face and one name gives that name (likeness-flow.js)
      } catch (err) { console.warn('intake', err); refused.push(file.name); }
    }
    if (embedding.length) { // a note and the wavelets it embeds: a line on top of the note; a wavelet that came in before is found by the name at its strand
      const takes = new Map(takesNow), missing = [...new Set(embedding.flatMap((p) => p.embeds))].filter((k) => !takes.has(k));
      if (missing.length && A.index) for (const [k, c] of takesBeside(null, A.index.tables, missing)) { const src = (A.sources ?? []).find((x) => x.name === c.from?.store); if (src && c.from?.path) takes.set(k, { store: src.store, path: c.from.path }); }
      try { joined = (await linePages({ own: A.store, pages: embedding, takes, device: A.device, person: A.person, markKnot })).reduce((n, l) => n + l.joined, 0); } catch (err) { console.warn('line of a note', err); }
    }
    if (came) A.reindex?.();
    A.say?.([came ? `${came} herein` : '', joined ? `${joined} eingebettet` : '', people ? `${people} Kontakte herein` : '', refused.length ? `nicht: ${refused.slice(0, 2).join(', ')}${refused.length > 2 ? ' …' : ''}` : ''].filter(Boolean).join(' · '));
    return came + people;
  }

  /** Wavelets shared to the installed web app wait in a cache (sw.js): take them in, then clear. */
  async function shared() {
    if (!globalThis.caches || !A.store || !A.person) return 0; // not ready yet: the wavelets wait in the cache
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
