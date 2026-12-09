// share-api.js — the module via-api.js on this device (29.11., user: „via API … ohne vorherige Anmeldung die
//            connection zu anderen Systemen … als eine Anwendung, einzeln, separates module“): records of another
//            system come in as a wavelet (the built-in adapter `table`: CSV or JSON), each gets the cell of its dune, and
//            the map shows them beside the swarms as arrivals at the project's sharing points (dune-map.js swarmMarks).
//
// Purpose:   kept as my description, on this device only: `connections/<person>/api.<ms>.json` in LocalStorage (the
//            folder the index passes over, as the contacts), the newest wavelet counts. Per source (the wavelet's name) the
//            newest import replaces the one before; other sources stay.
//            The dune of a record: coordinates as they are · a written dune (coordinates, a map link, geo:) as
//            1-model/dune-text.js reads it · a town's name among the base map's towns (basemap.js townNamed) · else
//            none – the record is kept, but stays off the map.
// In / out:  apiPart(ctx, { own, person }) → { take(text, { name }) → { came, placed, skipped }, wheres(), sources() }
// Depends:   8-join/via-api.js, 1-model/dune-text.js, 9-ui/basemap.js, 5-take/where.js (cellAt)
// Test:      tests/ui.test.mjs ("via API …")
// Limits:    the cell at H3 resolution 5 (≈ 250 km², as a take's) · a town only among the base map's 276 · a wavelet is read
//            whole · nothing is sent anywhere.

import { ADAPTERS, asWheres } from '../8-join/via-api.js';
import { duneOf } from '../1-model/dune-text.js';
import { townsOf, townNamed } from './basemap.js';

const enc = new TextEncoder(), dec = new TextDecoder();

export function apiPart(ctx, { own, person, cellAt = null, towns = () => townsOf() } = {}) {
  const folder = `connections/${person?.id ?? 'me'}/`, isFile = (p) => /\/api\.\d+\.json$/.test(p);
  let kept = { sources: [] }, ready = null, writing = Promise.resolve(), last = 0;
  const load = () => (ready ??= (async () => {
    const wavelets = (await own?.list(folder).catch(() => []) ?? []).map((f) => f.path).filter(isFile).sort((a, b) => Number(b.match(/(\d+)\.json$/)[1]) - Number(a.match(/(\d+)\.json$/)[1]));
    for (const path of wavelets) { try { kept = JSON.parse(dec.decode(await own.read(path))); return kept; } catch { /* half written: the one before */ } }
    return kept;
  })());
  const save = () => (writing = writing.then(async () => {
    if (!own) return;
    last = Math.max(Date.now(), last + 1); // two saves in one millisecond: still two wavelets, the newer one counts
    const path = `${folder}api.${last}.json`;
    await own.write(path, enc.encode(JSON.stringify(kept)));
    for (const f of await own.list(folder).catch(() => [])) if (isFile(f.path) && f.path !== path) await own.remove(f.path).catch(() => {});
  }).catch(() => {}));
  const cellOf = async (where) => {
    if (!where) return null;
    const at = (lat, lon) => (cellAt ?? (async (a, b) => (await import('../5-take/where.js')).cellAt(a, b, 5)))(lat, lon);
    if (where.lat != null) return at(where.lat, where.lon);
    const p = duneOf(where.text);
    if (p?.lat != null) return at(p.lat, p.lon);
    const t = townNamed(await towns(), where.text) ?? townNamed(await towns(), String(where.text).split(/[,(]/)[0]);
    return t ? at(t.lat, t.lon) : null;
  };
  /** A wavelet of another system. name: the wavelet's name (= the source, and the project of rows that name none). */
  async function take(text, { name = 'API', adapter = 'table' } = {}) {
    await load();
    const records = ADAPTERS[adapter]?.read(text, { name }) ?? [];
    if (!records.length) return { came: 0, placed: 0, skipped: records.skipped ?? 0 };
    const memo = new Map();
    for (const r of records) { const k = JSON.stringify(r.where); if (!memo.has(k)) memo.set(k, await cellOf(r.where).catch(() => null)); r.cell = memo.get(k); }
    const source = String(name).replace(/\.[^.]+$/, '') || 'API';
    kept = { sources: [...kept.sources.filter((x) => x.source !== source), { source, at: Date.now(), records }] };
    await save();
    return { came: records.length, placed: records.filter((r) => r.cell).length, skipped: records.skipped ?? 0 };
  }
  load().then(() => ctx?.draw?.(), () => {});
  return {
    take,
    /** What the map reads beside the swarms: every source's sharing points with their arrivals. */
    wheres: () => kept.sources.flatMap((x) => asWheres(x.records, { source: x.source })),
    sources: () => kept.sources.map((x) => ({ source: x.source, at: x.at, n: x.records.length })),
    loaded: load,
  };
}
