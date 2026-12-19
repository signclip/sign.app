// via-api.js — who comes into a project from another system, without a hello first (29.11., user: „via API meine ich
//            z. B. ohne vorherige Anmeldung die connection zu anderen Systemen, die z. B. via Comscore API in ein Projekt
//            kommen – als eine Anwendung, einzeln, separates module“ · „wie jemand dazu kam, differenziert aufzeigen“).
//
// Purpose:   the fourth way into a project, beside the three of a swarm (a Startpoint takes in, a touch on site, a
//            touch by someone within from outside): records of another system – a cinema with how many came on which
//            evening, a list of people who bought a ticket – read as arrivals at a sharing point of the project.
//            Nobody said hello, nobody ambered a touch: what such a record says is what that system says, no more.
//            This module only reads and shapes; it fetches nothing. Each system is an adapter:
//              { name, read(text, { name }) → [record] }
//            record: { label (the sharing point, e.g. the cinema) · where: { lat, lon } | { text } | null ·
//                      at, to (ms; to = at for one moment) · n (how many, e.g. admissions; 0 = not said) ·
//                      who: [names] · project (the group it belongs to, e.g. the film) }
//            Built in: `table` – a wavelet of rows (CSV with , ; or tab, or JSON as a list of objects) with a header
//            the user's system writes; the columns are found by their names in German or English (COLUMNS).
//            Not built: an adapter that asks a service itself (e.g. Comscore Movies – a service for subscribers;
//            its key would lie at the gateway, never in the repo or the app). Its records would come in the same shape.
//            Where they are kept: on this device (LocalStorage), as my description – never written into a sharing
//            point (that would need an addition to the schema, md [Overview]/TODO.md „Karte: wer wo wann“).
// In / out:  readTable(text, { name }) → [record] · asWheres(records, { source }) → what the map reads beside the
//            swarms (dune-map.js swarmMarks: arrivals) · ADAPTERS
// Test:      tests/ui.test.mjs ("via API …")
// Limits:    a wavelet is read whole (≈ 100 B per row: 100,000 rows ≈ 10 MB) · a row without a sharing point or a time
//            is skipped (counted in `skipped`) · times: 2026-11-20, 20.11.2026, 2026.11.20 (with or without hh:mm) or
//            ms; a date without a time = the whole day · the dune of a record is resolved by the caller (a town's
//            name, coordinates – 9-ui/share-api.js); one that cannot be resolved stays off the map.

/** Which column says what, by its name (lower case, without spaces, dots and hyphens). */
export const COLUMNS = {
  label: ['name', 'label', 'kino', 'cinema', 'theater', 'theatre', 'venue', 'spielstatte', 'spielstaette', 'haus', 'sharingpoint', 'standort'],
  where: ['ort', 'stadt', 'city', 'town', 'location', 'adresse', 'address', 'point'],
  lat: ['lat', 'latitude', 'breite'],
  lon: ['lon', 'lng', 'long', 'longitude', 'lange', 'laenge'],
  at: ['datum', 'date', 'tag', 'day', 'zeit', 'time', 'von', 'from', 'start', 'beginn', 'at'],
  to: ['bis', 'to', 'until', 'ende', 'end'],
  n: ['anzahl', 'besucher', 'zuschauer', 'admissions', 'attendance', 'tickets', 'count', 'n', 'menge'],
  who: ['person', 'wer', 'who', 'gast', 'guest'],
  project: ['projekt', 'project', 'film', 'titel', 'title', 'group', 'gruppe'],
};
const key = (s) => String(s ?? '').normalize('NFD').replace(/\p{M}/gu, '').replace(/ß/g, 'ss').toLowerCase().replace(/[\s._-]+/g, '');

/** A time as written → ms (local); a date alone = its first moment, `end` = its last. */
export function timeOf(v, { end = false } = {}) {
  if (typeof v === 'number' && Number.isFinite(v)) return v > 1e11 ? v : v * 1000;
  const s = String(v ?? '').trim();
  let m = /^(\d{4})[-./](\d{1,2})[-./](\d{1,2})(?:[ T](\d{1,2}):(\d{2}))?/.exec(s) ?? null, y, mo, d, h = null, mi = 0;
  if (m) [, y, mo, d, h, mi] = m;
  else if ((m = /^(\d{1,2})\.(\d{1,2})\.(\d{4})(?:,?\s+(\d{1,2}):(\d{2}))?/.exec(s))) [, d, mo, y, h, mi] = m;
  else return null;
  if (h == null) return new Date(+y, +mo - 1, +d + (end ? 1 : 0)).getTime() - (end ? 1 : 0);
  return new Date(+y, +mo - 1, +d, +h, +(mi ?? 0)).getTime();
}

function rowsOf(text) {
  const t = String(text ?? '').replace(/^﻿/, '').trim();
  if (!t) return [];
  if (t[0] === '[' || t[0] === '{') {
    try { const j = JSON.parse(t), list = Array.isArray(j) ? j : Array.isArray(j?.rows) ? j.rows : Array.isArray(j?.data) ? j.data : []; return list.filter((x) => x && typeof x === 'object'); } catch { return []; }
  }
  const lines = t.split(/\r?\n/).filter((l) => l.trim());
  const sep = [';', '\t', ','].sort((a, b) => lines[0].split(b).length - lines[0].split(a).length)[0];
  const cells = (line) => { const out = []; let cur = '', q = false; for (const c of line) { if (c === '"') q = !q; else if (c === sep && !q) { out.push(cur); cur = ''; } else cur += c; } out.push(cur); return out.map((x) => x.trim()); };
  const head = cells(lines[0]);
  return lines.slice(1).map((l) => Object.fromEntries(cells(l).map((v, i) => [head[i] ?? `c${i}`, v])));
}

/**
 * The built-in adapter: a table from another system. name: the wavelet's name – a row that names no project belongs to
 * the project called like the wavelet (as a contacts wavelet's group). → records, with `skipped` (rows left out) on the list
 */
export function readTable(text, { name = '' } = {}) {
  const rows = rowsOf(text), out = [];
  let skipped = 0;
  const fallback = String(name).replace(/\.[^.]+$/, '').trim();
  for (const row of rows) {
    const by = {};
    for (const [k, v] of Object.entries(row)) { const kk = key(k); for (const [what, names] of Object.entries(COLUMNS)) if (by[what] == null && names.includes(kk) && v !== '' && v != null) by[what] = v; }
    const label = String(by.label ?? '').trim(), at = timeOf(by.at);
    if (!label || at == null) { skipped++; continue; }
    const to = by.to != null ? timeOf(by.to, { end: true }) : timeOf(by.at, { end: true });
    const lat = Number(String(by.lat ?? '').replace(',', '.')), lon = Number(String(by.lon ?? '').replace(',', '.'));
    const where = by.lat != null && by.lon != null && Number.isFinite(lat) && Number.isFinite(lon) ? { lat, lon } : by.where ? { text: String(by.where).trim() } : null;
    const n = Number(String(by.n ?? '').replace(/[.\s](?=\d{3}\b)/g, '').replace(',', '.'));
    out.push({ label, where, at, to: to != null && to >= at ? to : at, n: Number.isFinite(n) && n > 0 ? Math.round(n) : 0, who: by.who ? String(by.who).split(/\s*[,;/]\s*/).filter(Boolean) : [], project: String(by.project ?? fallback).trim() });
  }
  return Object.assign(out, { skipped });
}

export const ADAPTERS = { table: { name: 'table', read: readTable } };

/**
 * Records with their cell (resolved by the caller) as what the map reads beside the swarms: one entry per sharing
 * point, its arrivals each with time, cell, how many and who, the project as the group it lies in.
 * records: [{ …record, cell }] · source: what system it came from (shown) · → [{ label, id: null, api, in, rule: null,
 * touches: [], arrivals: [{ at, to, where, n, who, source }] }]
 */
export function asWheres(records, { source = 'API' } = {}) {
  const by = new Map();
  for (const r of records ?? []) {
    if (!r?.label) continue;
    if (!by.has(r.label)) by.set(r.label, { label: r.label, id: null, api: { source }, in: r.project || null, rule: null, touches: [], arrivals: [] });
    by.get(r.label).arrivals.push({ at: r.at, to: r.to ?? r.at, where: r.cell ?? null, n: r.n ?? 0, who: r.who ?? [], source });
  }
  return [...by.values()];
}
