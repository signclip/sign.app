// media-meta.js — what a photo or a video says about itself: when it was made, where, and the words given to it.
//
// Purpose:   TODO apps (17.12.): „a photo's date, position and tags = date, dune and words of its take“ · map: „a wavelet
//            brought in gets its dune … from the video's own data“. A picture or a video that comes in (dropped, shared,
//            out of a .zip) carries this in its own bytes – the take takes it over: made = its day, the position = its
//            dune (5-take/where.js cellAt), the tags = words of its context. Read only; the bytes stay as they came.
//              JPEG   EXIF (DateTimeOriginal + OffsetTimeOriginal, GPS), XMP dc:subject, IPTC keywords (2:25), XPKeywords
//              PNG    an eXIf chunk · WebP an EXIF chunk (both the same TIFF as in a JPEG)
//              MP4 · MOV · M4A   mvhd's creation time · ©xyz (ISO 6709) · the QuickTime keys of an iPhone
//                     (com.apple.quicktime.location.ISO6709, …creationdate, …keywords)
// In / out:  metaOf(bytes, { name, type }) → { made: ms | null, lat: number | null, lon: number | null, words: [string] }
//            iso6709(text) → { lat, lon } | null
// Depends:   nothing (pure)
// Test:      tests/media-meta.test.mjs
// Limits:    reads the bytes it is given and walks only boxes and markers: a 1 GB video ≈ a few hundred box headers ·
//            a date without its offset is read as this device's local time (cameras write their clock as it stood) ·
//            an mvhd time of 0, or one before 1971, counts as unknown · a position at 0,0 counts as unknown ·
//            HEIC and MP3 keep what they say to themselves for now (EXTEND) · words ≤ 40, each ≤ 60 characters.

const dec = new TextDecoder('utf-8'), latin = new TextDecoder('latin1');
const EPOCH_1904 = 2082844800; // seconds from 1904-01-01 (QuickTime's start) to 1970-01-01

/** ISO 6709 as phones write it: "+52.5200+013.4050+034.5/" → { lat, lon } (decimal degrees). */
export function iso6709(text) {
  const m = /^\s*([+-]\d+(?:\.\d+)?)([+-]\d+(?:\.\d+)?)/.exec(String(text ?? ''));
  if (!m) return null;
  const lat = Number(m[1]), lon = Number(m[2]);
  return Number.isFinite(lat) && Number.isFinite(lon) && Math.abs(lat) <= 90 && Math.abs(lon) <= 180 && (lat || lon) ? { lat, lon } : null;
}

/** "2026:12:17 10:15:30" (+ "+01:00") or "2026-12-17T10:15:30+0100" → ms, or null. */
function dateOf(text, offset = null) {
  const m = /^(\d{4})[:-](\d{2})[:-](\d{2})[ T](\d{2}):(\d{2}):(\d{2})(?:\.\d+)?\s*(Z|[+-]\d{2}:?\d{2})?/.exec(String(text ?? '').trim());
  if (!m) return null;
  const [, y, mo, d, h, mi, s, z] = m, tz = z ?? offset;
  let ms;
  if (tz) {
    const o = tz === 'Z' ? 0 : (tz[0] === '-' ? -1 : 1) * (Number(tz.slice(1, 3)) * 60 + Number(tz.replace(':', '').slice(3, 5)));
    ms = Date.UTC(+y, +mo - 1, +d, +h, +mi, +s) - o * 60000;
  } else ms = new Date(+y, +mo - 1, +d, +h, +mi, +s).getTime(); // the camera's clock as it stood: read as here
  return Number.isFinite(ms) && ms > Date.UTC(1971, 0, 1) ? ms : null;
}

const cleanWords = (list) => {
  const seen = new Set(), out = [];
  for (const w of list.flatMap((x) => String(x ?? '').split(/[;,]/)).map((x) => x.replace(/[\u0000()]/g, ' ').replace(/\s+/g, ' ').trim()).filter(Boolean)) {
    const k = w.toLowerCase();
    if (seen.has(k) || w.length > 60) continue;
    seen.add(k); out.push(w);
    if (out.length >= 40) break;
  }
  return out;
};

// ---------- TIFF (EXIF in a JPEG, PNG eXIf, WebP EXIF) ----------
function tiff(b, at) {
  const out = { made: null, lat: null, lon: null, words: [] };
  if (at + 8 > b.length) return out;
  const le = b[at] === 0x49 && b[at + 1] === 0x49;
  if (!le && !(b[at] === 0x4d && b[at + 1] === 0x4d)) return out;
  const u16 = (p) => (p + 2 <= b.length ? (le ? b[p] | (b[p + 1] << 8) : (b[p] << 8) | b[p + 1]) : 0);
  const u32 = (p) => (p + 4 <= b.length ? (le ? (b[p] | (b[p + 1] << 8) | (b[p + 2] << 16)) + b[p + 3] * 2 ** 24 : b[p] * 2 ** 24 + ((b[p + 1] << 16) | (b[p + 2] << 8) | b[p + 3])) : 0);
  const SIZE = { 1: 1, 2: 1, 3: 2, 4: 4, 5: 8, 7: 1, 9: 4, 10: 8 };
  /** One IFD → Map(tag → { type, count, p }) with p where its value lies. */
  const ifd = (off) => {
    const m = new Map(), p0 = at + off, n = u16(p0);
    if (!off || p0 + 2 + n * 12 > b.length || n > 500) return m;
    for (let i = 0; i < n; i++) {
      const e = p0 + 2 + i * 12, type = u16(e + 2), count = u32(e + 4), size = (SIZE[type] ?? 1) * count;
      m.set(u16(e), { type, count, p: size <= 4 ? e + 8 : at + u32(e + 8) });
    }
    return m;
  };
  const ascii = (e) => (e && e.p + e.count <= b.length ? latin.decode(b.subarray(e.p, e.p + e.count)).replace(/\u0000+$/, '') : null);
  const rational = (e, i) => { const q = e.p + i * 8, d = u32(q + 4); return d ? u32(q) / d : 0; };
  const ifd0 = ifd(u32(at + 4));
  const exif = ifd0.has(0x8769) ? ifd(u32(ifd0.get(0x8769).p)) : new Map();
  out.made = dateOf(ascii(exif.get(0x9003)), ascii(exif.get(0x9011))) ?? dateOf(ascii(ifd0.get(0x0132)));
  if (ifd0.has(0x8825)) {
    const g = ifd(u32(ifd0.get(0x8825).p)), la = g.get(2), lo = g.get(4);
    if (la?.count === 3 && lo?.count === 3 && la.p + 24 <= b.length && lo.p + 24 <= b.length) {
      const deg = (e) => rational(e, 0) + rational(e, 1) / 60 + rational(e, 2) / 3600;
      const lat = (ascii(g.get(1)) === 'S' ? -1 : 1) * deg(la), lon = (ascii(g.get(3)) === 'W' ? -1 : 1) * deg(lo);
      if ((lat || lon) && Math.abs(lat) <= 90 && Math.abs(lon) <= 180) { out.lat = lat; out.lon = lon; }
    }
  }
  const xp = ifd0.get(0x9c9e); // Windows' tags: UCS-2, ";" between them
  if (xp && xp.p + xp.count <= b.length) out.words.push(...new TextDecoder('utf-16le').decode(b.subarray(xp.p, xp.p + xp.count)).replace(/\u0000+$/, '').split(';'));
  return out;
}

// ---------- JPEG ----------
const startsWith = (b, p, text) => { for (let i = 0; i < text.length; i++) if (b[p + i] !== text.charCodeAt(i)) return false; return true; };
function xmpWords(text) {
  const bag = /<dc:subject>([\s\S]*?)<\/dc:subject>/.exec(text)?.[1] ?? '';
  return [...bag.matchAll(/<rdf:li[^>]*>([\s\S]*?)<\/rdf:li>/g)].map((m) => m[1].replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').trim());
}
function iptcWords(b, p, end) {
  const out = [];
  for (let q = p; q + 5 <= end; ) { // 8BIM resources: '8BIM' id(2) name(pascal, even) size(4) data(even)
    if (!startsWith(b, q, '8BIM')) break;
    const id = (b[q + 4] << 8) | b[q + 5], nl = b[q + 6], np = q + 7 + nl + ((nl + 1) % 2), size = b[np] * 2 ** 24 + ((b[np + 1] << 16) | (b[np + 2] << 8) | b[np + 3]), d = np + 4;
    if (id === 0x0404) for (let r = d; r + 5 <= Math.min(end, d + size); ) { // IPTC: 0x1C record dataset size(2) data
      if (b[r] !== 0x1c) break;
      const n = (b[r + 3] << 8) | b[r + 4];
      if (b[r + 1] === 2 && b[r + 2] === 25) out.push(dec.decode(b.subarray(r + 5, r + 5 + n)));
      r += 5 + n;
    }
    q = d + size + (size % 2);
  }
  return out;
}
function jpeg(b) {
  const out = { made: null, lat: null, lon: null, words: [] };
  for (let p = 2; p + 4 <= b.length; ) {
    if (b[p] !== 0xff) break;
    const marker = b[p + 1];
    if (marker === 0xd8 || (marker >= 0xd0 && marker <= 0xd7) || marker === 0x01 || marker === 0xff) { p += marker === 0xff ? 1 : 2; continue; }
    if (marker === 0xda || marker === 0xd9) break; // the picture itself begins: nothing about it follows
    const len = (b[p + 2] << 8) | b[p + 3], d = p + 4, end = Math.min(b.length, p + 2 + len);
    if (marker === 0xe1 && startsWith(b, d, 'Exif\u0000\u0000')) { const t = tiff(b, d + 6); out.made ??= t.made; if (out.lat == null) { out.lat = t.lat; out.lon = t.lon; } out.words.push(...t.words); }
    else if (marker === 0xe1 && startsWith(b, d, 'http://ns.adobe.com/xap/1.0/')) out.words.push(...xmpWords(dec.decode(b.subarray(d, end))));
    else if (marker === 0xed && startsWith(b, d, 'Photoshop 3.0\u0000')) out.words.push(...iptcWords(b, d + 14, end));
    p += 2 + len;
  }
  return out;
}

// ---------- PNG · WebP ----------
function png(b) {
  for (let p = 8; p + 12 <= b.length; ) {
    const len = b[p] * 2 ** 24 + ((b[p + 1] << 16) | (b[p + 2] << 8) | b[p + 3]);
    if (startsWith(b, p + 4, 'eXIf')) return tiff(b, p + 8);
    if (startsWith(b, p + 4, 'IDAT') || startsWith(b, p + 4, 'IEND')) break;
    p += 12 + len;
  }
  return { made: null, lat: null, lon: null, words: [] };
}
function webp(b) {
  for (let p = 12; p + 8 <= b.length; ) {
    const len = b[p + 4] | (b[p + 5] << 8) | (b[p + 6] << 16) | (b[p + 7] * 2 ** 24);
    if (startsWith(b, p, 'EXIF')) return tiff(b, startsWith(b, p + 8, 'Exif\u0000\u0000') ? p + 14 : p + 8);
    p += 8 + len + (len % 2);
  }
  return { made: null, lat: null, lon: null, words: [] };
}

// ---------- MP4 · MOV · M4A (ISO base media) ----------
function* boxes(b, from, to) {
  for (let p = from; p + 8 <= to; ) {
    let size = b[p] * 2 ** 24 + ((b[p + 1] << 16) | (b[p + 2] << 8) | b[p + 3]), head = 8;
    const type = latin.decode(b.subarray(p + 4, p + 8));
    if (size === 1 && p + 16 <= to) { size = Number(new DataView(b.buffer, b.byteOffset + p + 8, 8).getBigUint64(0)); head = 16; }
    else if (size === 0) size = to - p;
    if (size < head || p + size > to) { if (size >= head) yield { type, at: p + head, end: to }; return; } // a box cut short: what is there
    yield { type, at: p + head, end: p + size };
    p += size;
  }
}
const child = (b, box, type) => { for (const c of boxes(b, box.at, box.end)) if (c.type === type) return c; return null; };
function iso(b) {
  const out = { made: null, lat: null, lon: null, words: [] };
  let moov = null;
  for (const x of boxes(b, 0, b.length)) if (x.type === 'moov') { moov = x; break; }
  if (!moov) return out;
  const mvhd = child(b, moov, 'mvhd');
  if (mvhd) {
    const v = b[mvhd.at], t = v === 1 ? Number(new DataView(b.buffer, b.byteOffset + mvhd.at + 4, 8).getBigUint64(0)) : b[mvhd.at + 4] * 2 ** 24 + ((b[mvhd.at + 5] << 16) | (b[mvhd.at + 6] << 8) | b[mvhd.at + 7]);
    const ms = (t - EPOCH_1904) * 1000;
    if (t > 0 && ms > Date.UTC(1971, 0, 1)) out.made = ms;
  }
  const udta = child(b, moov, 'udta'), xyz = udta && child(b, udta, '\u00a9xyz');
  if (xyz) { const n = (b[xyz.at] << 8) | b[xyz.at + 1], at = iso6709(dec.decode(b.subarray(xyz.at + 4, xyz.at + 4 + n))); if (at) { out.lat = at.lat; out.lon = at.lon; } }
  const meta = child(b, moov, 'meta'); // QuickTime's keys: what an iPhone writes
  if (meta) {
    const keys = child(b, meta, 'keys'), ilst = child(b, meta, 'ilst'), names = [];
    if (keys) for (let p = keys.at + 8, i = 0, n = b[keys.at + 4] * 2 ** 24 + ((b[keys.at + 5] << 16) | (b[keys.at + 6] << 8) | b[keys.at + 7]); i < n && p + 8 <= keys.end; i++) {
      const s = b[p] * 2 ** 24 + ((b[p + 1] << 16) | (b[p + 2] << 8) | b[p + 3]);
      names.push(latin.decode(b.subarray(p + 8, p + s))); p += Math.max(8, s);
    }
    if (ilst) for (const item of boxes(b, ilst.at, ilst.end)) {
      const k = names[(b[item.at - 8 + 4] * 2 ** 24 + ((b[item.at - 8 + 5] << 16) | (b[item.at - 8 + 6] << 8) | b[item.at - 8 + 7])) - 1];
      const data = child(b, item, 'data');
      if (!k || !data) continue;
      const text = dec.decode(b.subarray(data.at + 8, data.end));
      if (k === 'com.apple.quicktime.location.ISO6709') { const at = iso6709(text); if (at) { out.lat = at.lat; out.lon = at.lon; } }
      else if (k === 'com.apple.quicktime.creationdate') out.made = dateOf(text) ?? out.made;
      else if (k === 'com.apple.quicktime.keywords') out.words.push(text);
    }
  }
  return out;
}

/** What the bytes of a picture, a video or a sound say about themselves. → { made, lat, lon, words } */
export function metaOf(bytes, { name = '', type = '' } = {}) {
  const b = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes ?? []);
  let got = { made: null, lat: null, lon: null, words: [] };
  try {
    if (b[0] === 0xff && b[1] === 0xd8) got = jpeg(b);
    else if (b[0] === 0x89 && startsWith(b, 1, 'PNG')) got = png(b);
    else if (startsWith(b, 0, 'RIFF') && startsWith(b, 8, 'WEBP')) got = webp(b);
    else if (startsWith(b, 4, 'ftyp') || startsWith(b, 4, 'moov') || startsWith(b, 4, 'wide') || startsWith(b, 4, 'mdat') || /\.(mp4|m4v|mov|m4a)$/i.test(name) || /^video\/(mp4|quicktime)|^audio\/(mp4|x-m4a)/.test(type)) got = iso(b);
  } catch { /* bytes that say nothing readable: nothing */ }
  return { made: got.made ?? null, lat: got.lat ?? null, lon: got.lon ?? null, words: cleanWords(got.words) };
}
