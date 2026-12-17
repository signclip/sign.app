// flow-line.js — the streams of one day as a chain that stays (17.12., user: „Sollen dauerhaft in einer Chain und Index
//                gespeichert“). Until 17.12. a device kept its streams in pocket only (hours 31 days, then days as long
//                as the browser keeps them); now every day gone by becomes one chain wavelet, and the days hang together.
//
// Purpose:   a stream is already a sentence of the loom: G4a `{what} {from} {to} (marks)'t(…)` (2-storage/sharing-line.js).
//            One day of one device:
//              :chain!(q_… n_… t_… u_…)'t(2026.12.05)                          head: the device, the person, the day
//              :sharing-point.1!(q_…)                                          this device (`me` in flow-count.js)
//              :sharing-point.2(Nextcloud)=(https://…/Sign)                    every other address of the day, once
//              :chain.1!(…)                                                    the day before (optional)
//              {} {:sharing-point.2} {:sharing-point.1} (view) (734003 3)'t(2026.12.05 14)
//              {} {:sharing-point.1} {:sharing-point.2} (move) (1048576 1)'t(2026.12.05 09)
//              {:chain.1}                                                      builds on the day before
//            what = {} (bytes, any wavelet) · from → to as references · marks: the kind (view · move · copy) and
//            (bytes count) · 't = the hour (a prefix of the time, loom: ranges are prefixes). Newest hour on top.
//            {:chain.1} at the bottom makes every day one more link of the same chain: index.js versions() walks it.
// Depends:   wavelet.js
// Test:      tests/flow-line.test.mjs
// Limits:    one line ≈ 70–110 B · a day with 3 ways active 24 hours ≈ 72 lines ≈ 7 KB · a year of such days ≈ 2.6 MB,
//            in 365 wavelets · an address may be any text; `me` is always sharing-point.1.

import { readWavelet, headLine, defLine, waveletText } from './wavelet.js';

export const FLOW_WORD = 'flow';
export const KINDS_OF_FLOW = Object.freeze(['view', 'move', 'copy']);
const ROW = /^\{\} \{:sharing-point\.(\d+)\} \{:sharing-point\.(\d+)\} \(([a-z]+)\) \((\d+) (\d+)\)'t\((\d{4})\.(\d{2})\.(\d{2}) (\d{2})\)$/;

/** "2026-12-05" → "2026.12.05" (the loom's time) */
export const dayLabel = (day) => String(day).replace(/-/g, '.');
const hourLabel = (ms) => { const iso = new Date(ms).toISOString(); return `${dayLabel(iso.slice(0, 10))} ${iso.slice(11, 13)}`; };

/**
 * The text of one day's chain (unsigned; flow-count.js signs it when the device has a mark knot).
 * id: the head's !( ) as written (writeId) · device: q_ · day: "YYYY-MM-DD" · entries: [{ t, from, to, kind, bytes, n }]
 * with `me` for this device · labels: Map(address → label) · below: the id text of the day before, or null
 */
export function flowChainText({ id, device, day, entries, labels = new Map(), below = null, me = 'me' }) {
  const refs = new Map([[me, 1]]), defs = [defLine('sharing-point.1', { id: device })];
  const ref = (where) => {
    if (!refs.has(where)) { refs.set(where, refs.size + 1); defs.push(defLine(`sharing-point.${refs.size}`, { label: labels.get(where) ?? null, path: where })); }
    return refs.get(where);
  };
  const rows = [...entries]
    .filter((e) => e.from && e.to && KINDS_OF_FLOW.includes(e.kind ?? 'move'))
    .sort((a, b) => b.t - a.t || String(a.from).localeCompare(b.from) || String(a.to).localeCompare(b.to))
    .map((e) => `{} {:sharing-point.${ref(e.from)}} {:sharing-point.${ref(e.to)}} (${e.kind ?? 'move'}) (${Math.max(0, Math.round(e.bytes ?? 0))} ${Math.max(0, Math.round(e.n ?? 0))})'t(${hourLabel(e.t)})`);
  if (below) { defs.push(defLine('chain.1', { id: below })); rows.push('{:chain.1}'); }
  return waveletText(headLine('chain', { '!': id, "'t": dayLabel(day) }), defs, rows);
}

/** Is this the name of a day's flow chain? (the name starts with the word, as buildName writes it) */
export const isFlowName = (path) => String(path).slice(String(path).lastIndexOf('/') + 1).startsWith(`(${FLOW_WORD})`);

/**
 * The entries of a flow chain, from its text or a read wavelet → [{ t, from, to, kind, bytes, n }] with `me` for its
 * device. Lines of another form are left out (a chain may carry more lines later; only these are streams).
 */
export function readFlowLines(textOrWavelet, { me = 'me' } = {}) {
  const w = typeof textOrWavelet === 'string' ? readWavelet(textOrWavelet) : textOrWavelet;
  const where = (n) => (n === '1' ? me : w.defs.get(`sharing-point.${n}`)?.path ?? null);
  const out = [];
  for (const row of w.rows) {
    const m = ROW.exec(row.text);
    if (!m) continue;
    const from = where(m[1]), to = where(m[2]);
    if (!from || !to) continue;
    out.push({ t: Date.parse(`${m[6]}-${m[7]}-${m[8]}T${m[9]}:00:00Z`), from, to, kind: m[3], bytes: Number(m[4]), n: Number(m[5]) });
  }
  return out;
}

/** Does a read chain carry streams? (at least one line of the form) */
export const hasFlowLines = (wavelet) => wavelet.rows.some((r) => ROW.test(r.text));
