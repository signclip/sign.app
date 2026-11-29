// vcard.js — what a contacts app exports: vCard 2.1, 3.0 and 4.0 read, every property kept (29.11., user: "aus meiner
//            Kontakt-App alles importieren, sodass das Schema übernommen werden kann").
//
// Purpose:   every contacts app (Android, Google, iOS, a Nextcloud address book) exports .vcf: one text, one card per
//            person, one line per property:   [group.]NAME[;PARAM=value…]:value
//            This reads all of it without knowing what a property means – nothing is dropped, so the whole schema of
//            the contacts app arrives; what Sign does with a property is said elsewhere (9-ui/connections.js fromCard).
//              folded lines (a break followed by a blank)      joined
//              ENCODING=QUOTED-PRINTABLE (2.1, Android)        decoded, soft breaks joined
//              \n \, \; \\                                     unescaped
//              TYPE=cell,voice · bare 2.1 types (TEL;CELL)     → types: ['cell', 'voice']
//              item1.TEL … item1.X-ABLABEL:Büro               the label of a group becomes a type of its property
//              PHOTO, LOGO, SOUND, KEY                         only counted (bytes), never kept: a picture is no text
// In / out:  readCards(text) → [{ props: [{ name, types, params, value, parts }], binary: n }] · parts: the value split
//            at ";" (N, ADR, ORG are lists)
// Depends:   nothing
// Test:      tests/ui.test.mjs ("contacts …")
// Limits:    ≤ 5,000 cards and ≤ 200 properties per card are read, a value ≤ 2,000 characters (a longer note is cut) ·
//            charset: UTF-8 (a 2.1 file in another charset shows its umlauts wrong) · the text as a whole lies in memory
//            (10,000 contacts ≈ 3 MB).

export const MOST_CARDS = 5000, MOST_PROPS = 200, MOST_VALUE = 2000;
const BINARY = new Set(['PHOTO', 'LOGO', 'SOUND', 'KEY']);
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

/** The logical lines of a vCard text: folded lines and quoted-printable soft breaks joined. */
function lines(text) {
  const raw = String(text).replace(/\r\n?/g, '\n').split('\n'), out = [];
  for (let i = 0; i < raw.length; i++) {
    let line = raw[i];
    while (/ENCODING=QUOTED-PRINTABLE/i.test(line.split(':')[0]) && line.endsWith('=') && i + 1 < raw.length) line = line.slice(0, -1) + raw[++i];
    if (/^[ \t]/.test(line) && out.length) out[out.length - 1] += line.slice(1); else out.push(line);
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
    if (name === 'BEGIN' && /^VCARD$/i.test(body.trim())) { card = { props: [], binary: 0 }; continue; }
    if (name === 'END') { if (card && cards.length < MOST_CARDS) cards.push(card); card = null; continue; }
    if (!card || card.props.length >= MOST_PROPS) continue;
    if (BINARY.has(name)) { card.binary += body.length; continue; }
    const params = {}, types = [];
    for (const p of head.slice(1)) {
      const eq = p.indexOf('='), k = (eq < 0 ? 'TYPE' : p.slice(0, eq)).toUpperCase(), v = (eq < 0 ? p : p.slice(eq + 1)).replace(/^"|"$/g, '');
      if (k === 'TYPE') types.push(...v.split(',').map((x) => x.trim().toLowerCase()).filter(Boolean)); else params[k] = v;
    }
    const plain = /QUOTED-PRINTABLE/i.test(params.ENCODING ?? '') ? qp(body) : body;
    const parts = split(plain, ';').map((x) => unescape(x).trim().slice(0, MOST_VALUE));
    card.props.push({ name, group, types, params, value: unescape(plain).trim().slice(0, MOST_VALUE), parts });
  }
  for (const c of cards) { // item1.X-ABLABEL names the kind of item1.TEL (Apple, Google)
    const labels = new Map(c.props.filter((p) => p.name === 'X-ABLABEL' && p.group).map((p) => [p.group, p.value.replace(/^_\$!<|>!\$_$/g, '').toLowerCase()]));
    for (const p of c.props) if (p.group && labels.has(p.group) && p.name !== 'X-ABLABEL') p.types.push(labels.get(p.group));
  }
  return cards;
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
