// spot-text.js — a spot written as text (29.11., user: „Ort in Vollbild oder via Text, ///whatthreewords, Koordinaten,
//            Links“): what of a typed or pasted text says where.
//
// Purpose:   beside choosing a spot on the map, a spot can be written. Read without asking anyone:
//              50.94, 6.96 · 50.94 6.96 · 50.94N 6.96E · N 50.94 E 6.96      decimal degrees (a point, not a comma, in a number)
//              50°56'24"N 6°57'36"E · 50°56.4'N 6°57.6'E                     degrees, minutes, seconds
//              geo:50.94,6.96                                                the link every map app takes
//              …/maps/@50.94,6.96,15z · ?q=50.94,6.96 · ?ll= · !3d50.94!4d6.96   a map link with the spot written in it
//              …openstreetmap.org/#map=15/50.94/6.96 · ?mlat=50.94&mlon=6.96
//            Recognised, but not turned into a spot here:
//              ///wort.wort.wort · w3w.co/wort.wort.wort    three words name a 3 m square only what3words itself can
//                                                           look up (their service, their key) – kept as { w3w }
//              a short link (maps.app.goo.gl/…)             says where only after the service was asked: no spot
// In / out:  spotOf(text) → { lat, lon } | { w3w: 'a.b.c' } | null ·
//            spotsIn(words) → { rest: [words that are no spot], spots: [{ lat, lon } | { w3w }] } – two numbers
//            written apart ("50.94 6.96", "50.94, 6.96") are one spot
// Depends:   nothing
// Test:      tests/ui.test.mjs ("a spot written as text …")
// Limits:    latitude −90…90, longitude −180…180, else no spot · two bare numbers count only when both have a decimal
//            point (so "3 4" or "2026 11" stay words) · no names of towns here (they come from the base map,
//            9-ui/similar-flow.js) · which cell a spot is: 5-take/where.js cellAt.

const NUM = '[-+]?\\d{1,3}(?:\\.\\d+)?';
const ok = (lat, lon) => (Number.isFinite(lat) && Number.isFinite(lon) && Math.abs(lat) <= 90 && Math.abs(lon) <= 180 ? { lat, lon } : null);
const pair = (a, b) => ok(Number(a), Number(b));

/** Degrees with minutes and seconds and a letter: 50°56'24"N → 50.94 (S and W negative). */
function dms(text) {
  const one = `(\\d{1,3})\\s*°\\s*(?:(\\d{1,2}(?:\\.\\d+)?)\\s*['′]\\s*)?(?:(\\d{1,2}(?:\\.\\d+)?)\\s*(?:"|″|'')\\s*)?`;
  const m = new RegExp(`^\\s*(?:([NS])\\s*)?${one}([NS])?[\\s,;]+(?:([EWO])\\s*)?${one}([EWO])?\\s*$`, 'i').exec(text);
  if (!m) return null;
  const ns = (m[1] ?? m[5] ?? '').toUpperCase(), ew = (m[6] ?? m[10] ?? '').toUpperCase();
  if (!ns || !ew) return null;
  const deg = (d, mi, s) => Number(d) + Number(mi ?? 0) / 60 + Number(s ?? 0) / 3600;
  return ok((ns === 'S' ? -1 : 1) * deg(m[2], m[3], m[4]), (ew === 'W' ? -1 : 1) * deg(m[7], m[8], m[9]));
}

/** What a text says about where. → { lat, lon } | { w3w } | null */
export function spotOf(text) {
  const t = String(text ?? '').trim();
  if (!t || t.length > 2000) return null;
  let m = /^(?:\/\/\/|(?:https?:\/\/)?(?:www\.)?(?:w3w\.co|what3words\.com)\/)([\p{L}]+\.[\p{L}]+\.[\p{L}]+)\/?$/iu.exec(t);
  if (m) return { w3w: m[1].toLowerCase() };
  m = new RegExp(`^geo:(${NUM}),(${NUM})`, 'i').exec(t);
  if (m) return pair(m[1], m[2]);
  if (/^https?:\/\//i.test(t)) { // a map link: the spot as it stands in it
    for (const re of [`!3d(${NUM})!4d(${NUM})`, `/@(${NUM}),(${NUM})`, `[?&](?:q|ll|sll|center|query|destination|daddr)=(?:loc:)?(${NUM})(?:,|%2C)(${NUM})`, `/place/(${NUM}),(${NUM})`, `#map=\\d+(?:\\.\\d+)?/(${NUM})/(${NUM})`]) {
      const hit = new RegExp(re, 'i').exec(t);
      if (hit && pair(hit[1], hit[2])) return pair(hit[1], hit[2]);
    }
    const la = /[?&]mlat=([-+]?\d+(?:\.\d+)?)/i.exec(t), lo = /[?&]mlon=([-+]?\d+(?:\.\d+)?)/i.exec(t);
    return la && lo ? pair(la[1], lo[1]) : null;
  }
  const d = dms(t);
  if (d) return d;
  m = new RegExp(`^(${NUM})\\s*°?\\s*([NS])[\\s,;]+(${NUM})\\s*°?\\s*([EWO])$`, 'i').exec(t) ?? null; // 50.94N 6.96E
  if (m) return ok((m[2].toUpperCase() === 'S' ? -1 : 1) * Math.abs(Number(m[1])), (m[4].toUpperCase() === 'W' ? -1 : 1) * Math.abs(Number(m[3])));
  m = new RegExp(`^([NS])\\s*(${NUM})[\\s,;]+([EWO])\\s*(${NUM})$`, 'i').exec(t); // N 50.94 E 6.96
  if (m) return ok((m[1].toUpperCase() === 'S' ? -1 : 1) * Math.abs(Number(m[2])), (m[3].toUpperCase() === 'W' ? -1 : 1) * Math.abs(Number(m[4])));
  m = /^([-+]?\d{1,3}\.\d+)\s*[,;\s]\s*([-+]?\d{1,3}\.\d+)$/.exec(t); // two bare numbers: both with a decimal point
  return m ? pair(m[1], m[2]) : null;
}

/** The written words, and which of them say where. Two or three words that only together are a spot count as one. */
export function spotsIn(words) {
  const rest = [], spots = [], ws = (words ?? []).map(String);
  for (let i = 0; i < ws.length; i++) {
    let found = null, used = 0;
    for (const n of [4, 3, 2, 1]) { // "50°56'24"N 6°57'36"E" and "N 50.94 E 6.96" are several words
      if (i + n > ws.length) continue;
      const p = spotOf(ws.slice(i, i + n).join(' '));
      if (p) { found = p; used = n; break; }
    }
    if (found) { spots.push(found); i += used - 1; } else rest.push(ws[i]);
  }
  return { rest, spots };
}
