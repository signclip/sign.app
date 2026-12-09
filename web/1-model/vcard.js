// vcard.js — what a contacts app exports and takes: vCard 2.1, 3.0 and 4.0 read, every property kept, and written
//            again as 3.0 (29.11., user: "aus meiner Kontakt-App alles importieren, sodass das Schema übernommen
//            werden kann · Bilder behalten · nehme die Exportbeschränkungen weg · wie kann ich exportieren").
//
// Purpose:   every contacts app (Android, Google, iOS, a Nextcloud address book) exports .vcf: one text, one card per
//            person, one line per property:   [group.]NAME[;PARAM=value…]:value
//            This reads all of it without knowing what a property means – nothing is dropped and nothing is cut, so
//            the whole schema of the contacts app arrives; what Sign does with a property is said elsewhere
//            (9-ui/connections.js fromCard).
//              folded lines (a break followed by a blank)      joined
//              ENCODING=QUOTED-PRINTABLE (2.1, Android)        decoded, soft breaks joined
//              \n \, \; \\                                     unescaped
//              TYPE=cell,voice · bare 2.1 types (TEL;CELL)     → types: ['cell', 'voice']
//              item1.TEL … item1.X-ABLABEL:Büro               the label of a group becomes a type of its property
//              PHOTO, LOGO written into the card               → bytes and mime (ENCODING=b / BASE64, or a data: link)
//              PHOTO, LOGO as a link · SOUND, KEY              the value as it stands (a link is never fetched)
//            writeCards() gives the same cards back as vCard 3.0 (what every contacts app takes): lines folded at
//            75 bytes, values escaped, pictures as ENCODING=b.
// In / out:  readCards(text) → [{ props: [{ name, group, types, params, value, parts, bytes?, mime? }] }] · parts: the
//            value split at ";" (N, ADR, ORG are lists) · writeCards(cards) → text · mimeOf(bytes) → 'image/jpeg' …
// Depends:   nothing (atob / btoa: every browser, Node from 16)
// Test:      tests/ui.test.mjs ("contacts …")
// Limits:    no count and no length is cut (29.11.) – what bounds it is memory: the text lies there as a whole while
//            it is read (10,000 contacts without pictures ≈ 3 MB; a picture ≈ 30–100 KB of text, so 1,000 pictures
//            ≈ 30–100 MB, twice that while they are decoded – not tried on a phone) · charset: UTF-8 (a 2.1 wavelet in
//            another charset shows its umlauts wrong) · written: 3.0 only.

const PICTURE = new Set(['PHOTO', 'LOGO']);
const qp = (text) => {
  const bytes = [];
  for (let i = 0; i < text.length; i++) {
    if (text[i] === '=' && /^[0-9A-Fa-f]{2}$/.test(text.slice(i + 1, i + 3))) { bytes.push(parseInt(text.slice(i + 1, i + 3), 16)); i += 2; } else bytes.push(...new TextEncoder().encode(text[i]));
  }
  return new TextDecoder().decode(Uint8Array.from(bytes));
};
/** Split at a separator that is not escaped. */
const split = (text, sep) => { const out = ['']; for (let i = 0; i < text.length; i++) { if (text[i] === '\\' && i + 1 < text.length) { out[out.length - 1] += text[i] + text[i + 1]; i++; } else if (text[i] === sep) out.push(''); else out[out.length - 1] += text[i]; } return out; };
const unescape = (text) => text.replace(/\\([nN,;\\:])/g, (m, c) => (c === 'n' || c === 'N' ? '\n' : c));
const escape = (text) => String(text ?? '').replace(/\\/g, '\\\\').replace(/\r?\n/g, '\\n').replace(/,/g, '\\,').replace(/;/g, '\\;');

const fromBase64 = (text) => { const bin = atob(text.replace(/\s+/g, '')), out = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i); return out; };
const toBase64 = (bytes) => { let bin = ''; for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000)); return btoa(bin); };
/** What kind of picture these bytes are, by their first bytes. → mime or null */
export function mimeOf(bytes) {
  const b = bytes ?? [];
  if (b[0] === 0xff && b[1] === 0xd8) return 'image/jpeg';
  if (b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47) return 'image/png';
  if (b[0] === 0x47 && b[1] === 0x49 && b[2] === 0x46) return 'image/gif';
  if (b[0] === 0x52 && b[1] === 0x49 && b[2] === 0x46 && b[3] === 0x46 && b[8] === 0x57 && b[9] === 0x45) return 'image/webp';
  return null;
}

/** The logical lines of a vCard text: folded lines and quoted-printable soft breaks joined. */
function lines(text) {
  const raw = String(text).replace(/\r\n?/g, '\n').split('\n'), out = [];
  for (let i = 0; i < raw.length; i++) {
    let line = raw[i];
    if (/^[ \t]/.test(line) && out.length) { out[out.length - 1] += line.slice(1); continue; }
    const head = line.slice(0, Math.max(0, line.indexOf(':')));
    while (/ENCODING=QUOTED-PRINTABLE/i.test(head) && line.endsWith('=') && i + 1 < raw.length) line = line.slice(0, -1) + raw[++i];
    out.push(line);
  }
  return out.filter((l) => l.trim());
}

/** A vCard text → its cards. */
export function readCards(text) {
  const cards = [];
  let card = null;
  for (const line of lines(text)) {
    const at = line.indexOf(':');
    if (at < 0) continue;
    const head = split(line.slice(0, at), ';'), body = line.slice(at + 1);
    const full = head[0].toUpperCase(), dot = full.indexOf('.'), group = dot > 0 ? full.slice(0, dot) : null, name = dot > 0 ? full.slice(dot + 1) : full;
    if (name === 'BEGIN' && /^VCARD$/i.test(body.trim())) { card = { props: [] }; continue; }
    if (name === 'END') { if (card) cards.push(card); card = null; continue; }
    if (!card) continue;
    const params = {}, types = [];
    for (const p of head.slice(1)) {
      const eq = p.indexOf('='), k = (eq < 0 ? 'TYPE' : p.slice(0, eq)).toUpperCase(), v = (eq < 0 ? p : p.slice(eq + 1)).replace(/^"|"$/g, '');
      if (k === 'TYPE') types.push(...v.split(',').map((x) => x.trim().toLowerCase()).filter(Boolean)); else params[k] = v;
    }
    if (PICTURE.has(name)) { // a picture written into the card: its bytes · a link: the value as it stands
      const data = /^data:([^;,]*)[^,]*;base64,(.*)$/is.exec(body.trim()), inline = data || /^(b|base64)$/i.test(params.ENCODING ?? '');
      let bytes = null;
      if (inline) { try { bytes = fromBase64(data ? data[2] : body); } catch { bytes = null; } }
      if (bytes?.length) { card.props.push({ name, group, types, params, value: '', parts: [], bytes, mime: mimeOf(bytes) ?? data?.[1] ?? (types[0] ? `image/${types[0]}` : 'application/octet-stream') }); continue; }
    }
    const plain = /QUOTED-PRINTABLE/i.test(params.ENCODING ?? '') ? qp(body) : body;
    if (/QUOTED-PRINTABLE/i.test(params.ENCODING ?? '')) { delete params.ENCODING; delete params.CHARSET; } // decoded: the value is plain text from here on
    card.props.push({ name, group, types, params, value: unescape(plain).trim(), parts: split(plain, ';').map((x) => unescape(x).trim()) });
  }
  for (const c of cards) { // item1.X-ABLABEL names the kind of item1.TEL (Apple, Google)
    const labels = new Map(c.props.filter((p) => p.name === 'X-ABLABEL' && p.group).map((p) => [p.group, p.value.replace(/^_\$!<|>!\$_$/g, '').toLowerCase()]));
    for (const p of c.props) if (p.group && labels.has(p.group) && p.name !== 'X-ABLABEL') p.types.push(labels.get(p.group));
  }
  return cards;
}

/** One line, folded at 75 bytes (a break and a blank), never inside a letter. */
function folded(line) {
  const enc = new TextEncoder(), out = [];
  let now = '', size = 0;
  for (const ch of line) {
    const n = enc.encode(ch).length;
    if (size + n > (out.length ? 74 : 75)) { out.push(now); now = ''; size = 0; }
    now += ch; size += n;
  }
  out.push(now);
  return out.join('\r\n ');
}

/**
 * Cards → one vCard 3.0 text. A property: { name, types?, params?, parts? (structured: joined with ";") | list?
 * (several values: joined with ",") | value? | bytes + mime? (a picture) }. VERSION, BEGIN and END are written here.
 */
export function writeCards(cards) {
  const out = [];
  for (const card of cards) {
    out.push('BEGIN:VCARD', 'VERSION:3.0');
    for (const p of card.props ?? []) {
      const name = String(p.name ?? '').toUpperCase();
      if (!name || ['BEGIN', 'END', 'VERSION'].includes(name)) continue;
      const params = Object.entries(p.params ?? {}).filter(([k]) => !['ENCODING', 'CHARSET', 'TYPE'].includes(k.toUpperCase())).map(([k, v]) => `;${k}=${/[;:,]/.test(v) ? `"${v}"` : v}`).join('');
      if (p.bytes?.length) { out.push(folded(`${name};ENCODING=b;TYPE=${(p.mime ?? mimeOf(p.bytes) ?? 'image/jpeg').split('/').pop().toUpperCase()}${params}:${toBase64(p.bytes)}`)); continue; }
      const types = (p.types ?? []).length ? `;TYPE=${p.types.join(',')}` : '';
      const body = p.list ? p.list.map(escape).join(',') : p.parts?.length > 1 ? p.parts.map(escape).join(';') : escape(p.parts?.length === 1 ? p.parts[0] : p.value);
      out.push(folded(`${name}${types}${params}:${body}`));
    }
    out.push('END:VCARD');
  }
  return out.length ? `${out.join('\r\n')}\r\n` : '';
}

/** The first value of a property, or ''. */
export const first = (card, name) => card.props.find((p) => p.name === name)?.value ?? '';
/** A card's name: FN, else N put together (given family), else the organisation. */
export function nameOf(card) {
  const fn = first(card, 'FN');
  if (fn) return fn;
  const n = card.props.find((p) => p.name === 'N')?.parts ?? [];
  return [n[3], n[1], n[2], n[0], n[4]].filter(Boolean).join(' ') || (card.props.find((p) => p.name === 'ORG')?.parts[0] ?? '');
}
