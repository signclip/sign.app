// kdm.js — the Key Delivery Message of digital cinema (SMPTE ST 430-1, also ISO 26430-1): made, read, opened, checked.
//            (29.11., user: "Ist ein echter KDM, DKDM für echte Kinoserver als Modul möglich – wir setzen hier alles um")
//
// Purpose:   an encrypted DCP plays on a cinema server only with a KDM made for that server: an XML message that
//              names   the composition (CPL id, title), the window the keys are valid in, the recipient's certificate,
//                      the devices trusted to play (a list of thumbprints, or "any" as the server's own business)
//              carries every content key (AES-128, one per picture, sound, subtitle track wavelet) encrypted for the
//                      recipient's RSA key (RSA-OAEP, SHA-1), in a block of 138 bytes that repeats what it is for
//              is signed (RSA-SHA256, XML signature over both parts) by a chain of ST 430-2 certificates (x509.js)
//            A DKDM is the same message addressed to someone who makes KDMs: with it and the own private key,
//            kdmFromDkdm() makes a KDM for each cinema server – the keys are opened here and ambered again for it.
//            The message is written compact (no white space between elements) and already in canonical form, so
//            what is signed is exactly what is written.
// In / out:  makeKdm({ signer: { certs: [leaf, …root] DER, key: PKCS#8 }, recipient: DER, cpl: { id, title }, keys:
//            [{ type 'MDIK' | 'MDAK' | 'MDSK' | …, id (uuid), key (16 bytes) }], from, until (ms), … }) → XML text
//            readKdm(xml) → what stands in it · openKdm(xml, pkcs8) → its keys · checkKdm(xml) → { ok, why }
//            kdmFromDkdm({ dkdm, own: { certs, key }, recipient, from, until }) → XML text
// Depends:   x509.js, WebCrypto
// Test:      tests/kdm.test.mjs · beside it, by hand with other tools (29.11.): xmllint --c14n of the whole message and
//            of each signed part gives back exactly what is written; the signature over SignedInfo verifies with
//            libxml2's canonical form and python cryptography; the same library opens every key with the recipient's
//            private key (RSA-OAEP, SHA-1) and finds the 138 bytes as ST 430-1 lays them; openssl verify accepts the
//            chain. Not checked: xmlsec1 (could not be installed here) and a real cinema server – the first KDM
//            for a real server needs one trial on that server.
// Limits:    keys of 16 bytes (AES-128), ≤ 256 keys per message · the window in whole seconds, UTC · the recipient's
//            certificate must be valid through the window (a server refuses otherwise) and a KDM from a DKDM stays
//            inside the DKDM's window · checkKdm() checks messages written compact like ours; one written by another
//            tool with white space or other prefixes is read and opened, its signature is not checked here
//            (checked: null) · SMPTE KDMs only (138-byte blocks), not the older Interop form (134).

import { readCert, readPem, signedBy, sha1, sha256, b64, fromB64, cat } from './x509.js';

const NS = { etm: 'http://www.smpte-ra.org/schemas/430-3/2006/ETM', kdm: 'http://www.smpte-ra.org/schemas/430-1/2006/KDM', ds: 'http://www.w3.org/2000/09/xmldsig#', enc: 'http://www.w3.org/2001/04/xmlenc#' };
const TYPE = 'http://www.smpte-ra.org/430-1/2006/KDM#kdm-key-type';
export const ANY_DEVICE = '2jmj7l5rSw0yVb/vlWAYkK/YBwk='; // the thumbprint of nothing: "trust the devices the server trusts"
export const STRUCTURE = Uint8Array.of(0xf1, 0xdc, 0x12, 0x44, 0x60, 0x16, 0x9a, 0x0e, 0x85, 0xbc, 0x30, 0x06, 0x42, 0xf8, 0x66, 0xab);
export const KEY_TYPES = ['MDIK', 'MDAK', 'MDSK', 'FMIK', 'FMAK', 'MDEK'];
export const BLOCK = 138, MOST_KEYS = 256;
const subtle = () => globalThis.crypto.subtle;
const enc = new TextEncoder(), dec = new TextDecoder();
const esc = (t) => String(t).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/\r/g, '&#xD;');
const unesc = (t) => String(t).replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&#xD;/g, '\r').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, '&');
/** A time as a KDM writes it: 2026-12-01T00:00:00+00:00 (25 characters, UTC). */
export const stamp = (ms) => `${new Date(Math.floor(ms / 1000) * 1000).toISOString().slice(0, 19)}+00:00`;
const uuidOf = (text) => String(text).replace(/^urn:uuid:/, '').toLowerCase();
const uuidBytes = (text) => { const h = uuidOf(text).replace(/-/g, ''); if (!/^[0-9a-f]{32}$/.test(h)) throw new Error(`kdm: not a uuid: ${text}`); return Uint8Array.from(h.match(/../g), (x) => parseInt(x, 16)); };
const uuidText = (bytes) => { const h = [...bytes].map((b) => b.toString(16).padStart(2, '0')).join(''); return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`; };
export const newUuid = () => { const b = crypto.getRandomValues(new Uint8Array(16)); b[6] = (b[6] & 0x0f) | 0x40; b[8] = (b[8] & 0x3f) | 0x80; return uuidText(b); };
const NSDECL = `xmlns="${NS.etm}" xmlns:ds="${NS.ds}" xmlns:enc="${NS.enc}"`; // in canonical order: the default one, then by prefix

/** The 138 bytes one content key travels in. */
export function keyBlock({ signerThumbprint, cplId, type, id, from, until, key }) {
  if (!KEY_TYPES.includes(type)) throw new Error(`kdm: key type ${type}`);
  if (key?.length !== 16) throw new Error('kdm: a content key has 16 bytes');
  return cat(STRUCTURE, fromB64(signerThumbprint), uuidBytes(cplId), enc.encode(type), uuidBytes(id), enc.encode(stamp(from)), enc.encode(stamp(until)), key);
}
/** 138 bytes → what they say. */
export function readBlock(bytes) {
  if (bytes.length !== BLOCK || STRUCTURE.some((b, i) => bytes[i] !== b)) throw new Error('kdm: not a key block of a SMPTE KDM');
  return { signerThumbprint: b64(bytes.subarray(16, 36)), cplId: uuidText(bytes.subarray(36, 52)), type: dec.decode(bytes.subarray(52, 56)), id: uuidText(bytes.subarray(56, 72)), from: Date.parse(dec.decode(bytes.subarray(72, 97))), until: Date.parse(dec.decode(bytes.subarray(97, 122))), key: bytes.slice(122, 138) };
}

const oaep = (spki) => subtle().importKey('spki', spki, { name: 'RSA-OAEP', hash: 'SHA-1' }, false, ['encrypt']);
const el = (name, text) => `<${name}>${esc(text)}</${name}>`;

/**
 * A KDM (or, addressed to someone who makes KDMs, a DKDM).
 * signer: { certs: [leaf, …, root] (DER), key: the leaf's private key (PKCS#8 DER) } · recipient: the server's
 * certificate (DER) · cpl: { id, title } · keys: [{ type, id, key }] · from, until: ms · devices: thumbprints trusted to
 * play (default: any, as the server holds it) · forensic: marks to switch off, e.g. ['picture', 'audio'] · issued, id:
 * for tests. → XML text
 */
export async function makeKdm({ signer, recipient, cpl, keys, from, until, annotation = null, devices = null, forensic = [], issued = Date.now(), id = newUuid(), listId = newUuid() }) {
  if (!keys?.length || keys.length > MOST_KEYS) throw new Error(`kdm: 1 … ${MOST_KEYS} keys`);
  if (!(until > from)) throw new Error('kdm: the window ends before it begins');
  const chain = await Promise.all(signer.certs.map(readCert)), leaf = chain[0], to = await readCert(recipient);
  if (to.notBefore > from || to.notAfter < until) throw new Error(`kdm: the recipient's certificate is valid ${stamp(to.notBefore)} … ${stamp(to.notAfter)}, the window leaves it`);
  const key = await oaep(to.publicKey);
  const ambered = [];
  for (const k of keys) ambered.push(b64(new Uint8Array(await subtle().encrypt({ name: 'RSA-OAEP' }, key, keyBlock({ signerThumbprint: leaf.thumbprint, cplId: cpl.id, type: k.type, id: k.id, from, until, key: k.key })))));
  const issuerSerial = (c) => `<ds:X509IssuerName>${esc(c.issuerText)}</ds:X509IssuerName><ds:X509SerialNumber>${c.serial}</ds:X509SerialNumber>`;
  const pub = [
    el('MessageId', `urn:uuid:${uuidOf(id)}`), el('MessageType', TYPE), el('AnnotationText', annotation ?? cpl.title), el('IssueDate', stamp(issued)),
    `<Signer>${issuerSerial(leaf)}</Signer>`,
    `<RequiredExtensions><KDMRequiredExtensions xmlns="${NS.kdm}">`,
    `<Recipient><X509IssuerSerial>${issuerSerial(to)}</X509IssuerSerial>${el('X509SubjectName', to.subjectText)}</Recipient>`,
    el('CompositionPlaylistId', `urn:uuid:${uuidOf(cpl.id)}`), el('ContentTitleText', cpl.title),
    el('ContentKeysNotValidBefore', stamp(from)), el('ContentKeysNotValidAfter', stamp(until)),
    `<AuthorizedDeviceInfo>${el('DeviceListIdentifier', `urn:uuid:${uuidOf(listId)}`)}<DeviceList>${(devices?.length ? devices : [ANY_DEVICE]).map((t) => el('CertificateThumbprint', t)).join('')}</DeviceList></AuthorizedDeviceInfo>`,
    `<KeyIdList>${keys.map((k) => `<TypedKeyId><KeyType scope="${TYPE}">${k.type}</KeyType>${el('KeyId', `urn:uuid:${uuidOf(k.id)}`)}</TypedKeyId>`).join('')}</KeyIdList>`,
    forensic.length ? `<ForensicMarkFlagList>${forensic.map((f) => el('ForensicMarkFlag', `http://www.smpte-ra.org/430-1/2006/KDM#mrkflg-${f}-disable`)).join('')}</ForensicMarkFlagList>` : '',
    '</KDMRequiredExtensions></RequiredExtensions><NonCriticalExtensions></NonCriticalExtensions>',
  ].join('');
  const priv = ambered.map((c) => `<enc:EncryptedKey><enc:EncryptionMethod Algorithm="http://www.w3.org/2001/04/xmlenc#rsa-oaep-mgf1p"><ds:DigestMethod Algorithm="http://www.w3.org/2000/09/xmldsig#sha1"></ds:DigestMethod></enc:EncryptionMethod><enc:CipherData><enc:CipherValue>${c}</enc:CipherValue></enc:CipherData></enc:EncryptedKey>`).join('');
  const part = (name, body, canonical) => `<${name} ${canonical ? `${NSDECL} ` : ''}Id="ID_${name}">${body}</${name}>`;
  const digest = async (name, body) => b64(await sha256(enc.encode(part(name, body, true))));
  const ref = (name, d) => `<ds:Reference URI="#ID_${name}"><ds:DigestMethod Algorithm="http://www.w3.org/2001/04/xmlenc#sha256"></ds:DigestMethod><ds:DigestValue>${d}</ds:DigestValue></ds:Reference>`;
  const info = (canonical) => `<ds:SignedInfo${canonical ? ` ${NSDECL}` : ''}><ds:CanonicalizationMethod Algorithm="http://www.w3.org/TR/2001/REC-xml-c14n-20010315#WithComments"></ds:CanonicalizationMethod><ds:SignatureMethod Algorithm="http://www.w3.org/2001/04/xmldsig-more#rsa-sha256"></ds:SignatureMethod>${refs}</ds:SignedInfo>`;
  const refs = ref('AuthenticatedPublic', await digest('AuthenticatedPublic', pub)) + ref('AuthenticatedPrivate', await digest('AuthenticatedPrivate', priv));
  const signKey = await subtle().importKey('pkcs8', signer.key, { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['sign']);
  const value = b64(new Uint8Array(await subtle().sign('RSASSA-PKCS1-v1_5', signKey, enc.encode(info(true)))));
  const keyInfo = chain.map((c) => `<ds:X509Data><ds:X509IssuerSerial>${issuerSerial(c)}</ds:X509IssuerSerial><ds:X509Certificate>${b64(c.der)}</ds:X509Certificate></ds:X509Data>`).join('');
  return `<?xml version="1.0" encoding="UTF-8"?>\n<DCinemaSecurityMessage ${NSDECL}>${part('AuthenticatedPublic', pub)}${part('AuthenticatedPrivate', priv)}<ds:Signature>${info(false)}<ds:SignatureValue>${value}</ds:SignatureValue><ds:KeyInfo>${keyInfo}</ds:KeyInfo></ds:Signature></DCinemaSecurityMessage>\n`;
}

const one = (xml, name) => { const m = new RegExp(`<(?:[\\w.-]+:)?${name}(?:\\s[^>]*)?>([\\s\\S]*?)</(?:[\\w.-]+:)?${name}>`).exec(xml); return m ? unesc(m[1].trim()) : null; };
const all = (xml, name) => [...xml.matchAll(new RegExp(`<(?:[\\w.-]+:)?${name}(?:\\s[^>]*)?>([\\s\\S]*?)</(?:[\\w.-]+:)?${name}>`, 'g'))].map((m) => m[1]);

/** What stands in a KDM, without opening its keys. Any tool's writing (prefixes, white space) is read. */
export function readKdm(xml) {
  const pub = all(xml, 'AuthenticatedPublic')[0], priv = all(xml, 'AuthenticatedPrivate')[0];
  if (pub == null || priv == null) throw new Error('kdm: no AuthenticatedPublic / AuthenticatedPrivate – not a KDM');
  const recipient = all(pub, 'Recipient')[0] ?? '', signer = all(pub, 'Signer')[0] ?? '';
  return {
    id: uuidOf(one(pub, 'MessageId') ?? ''), annotation: one(pub, 'AnnotationText'), issued: Date.parse(one(pub, 'IssueDate') ?? ''),
    signer: { issuer: one(signer, 'X509IssuerName'), serial: one(signer, 'X509SerialNumber') },
    recipient: { issuer: one(recipient, 'X509IssuerName'), serial: one(recipient, 'X509SerialNumber'), subject: one(recipient, 'X509SubjectName') },
    cpl: { id: uuidOf(one(pub, 'CompositionPlaylistId') ?? ''), title: one(pub, 'ContentTitleText') },
    from: Date.parse(one(pub, 'ContentKeysNotValidBefore') ?? ''), until: Date.parse(one(pub, 'ContentKeysNotValidAfter') ?? ''),
    devices: all(pub, 'CertificateThumbprint').map((t) => t.trim()),
    keyIds: all(pub, 'TypedKeyId').map((t) => ({ type: one(t, 'KeyType'), id: uuidOf(one(t, 'KeyId') ?? '') })),
    forensic: all(pub, 'ForensicMarkFlag').map((t) => /mrkflg-(.+)-disable/.exec(t)?.[1] ?? t.trim()),
    ambered: all(priv, 'CipherValue').map((t) => t.replace(/\s+/g, '')),
    certs: all(xml, 'X509Certificate').map((t) => fromB64(t)),
  };
}

/** The content keys of a KDM addressed to the holder of this private key (PKCS#8 DER): how a DKDM is opened. */
export async function openKdm(xml, pkcs8) {
  const k = readKdm(xml), key = await subtle().importKey('pkcs8', pkcs8, { name: 'RSA-OAEP', hash: 'SHA-1' }, false, ['decrypt']);
  const keys = [];
  for (const c of k.ambered) {
    let plain;
    try { plain = new Uint8Array(await subtle().decrypt({ name: 'RSA-OAEP' }, key, fromB64(c))); } catch { throw new Error('kdm: this key does not open the message – it is addressed to another certificate'); }
    keys.push(readBlock(plain));
  }
  return { ...k, keys };
}

/**
 * Is a KDM whole and signed by whom it says? Checks: both digests, the signature with the first certificate, every
 * certificate signed by the next (the last by itself), the signer named = the first certificate, every key block's
 * thumbprint is not checked (it is ambered for the recipient). → { ok, why, checked } – checked: null when the message
 * is not written compact like ours (see Limits).
 */
export async function checkKdm(xml) {
  const m = /<DCinemaSecurityMessage ([^>]*)>(<AuthenticatedPublic Id="ID_AuthenticatedPublic">[\s\S]*?<\/AuthenticatedPublic>)(<AuthenticatedPrivate Id="ID_AuthenticatedPrivate">[\s\S]*?<\/AuthenticatedPrivate>)<ds:Signature>(<ds:SignedInfo>[\s\S]*?<\/ds:SignedInfo>)<ds:SignatureValue>([^<]*)<\/ds:SignatureValue>/.exec(xml);
  if (!m || m[1] !== NSDECL) return { ok: false, checked: null, why: 'written by another tool: read and opened, its signature is not checked here' };
  const canon = (text, tag) => enc.encode(text.replace(`<${tag}`, `<${tag} ${NSDECL}`));
  const k = readKdm(xml), digests = all(m[4], 'DigestValue');
  if (b64(await sha256(canon(m[2], 'AuthenticatedPublic'))) !== digests[0]) return { ok: false, checked: true, why: 'the public part was changed' };
  if (b64(await sha256(canon(m[3], 'AuthenticatedPrivate'))) !== digests[1]) return { ok: false, checked: true, why: 'the keys were changed' };
  if (!k.certs.length) return { ok: false, checked: true, why: 'no certificate in it' };
  const chain = await Promise.all(k.certs.map(readCert)), leaf = chain[0];
  const key = await subtle().importKey('spki', leaf.publicKey, { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['verify']);
  if (!(await subtle().verify('RSASSA-PKCS1-v1_5', key, fromB64(m[5]), canon(m[4], 'ds:SignedInfo')))) return { ok: false, checked: true, why: 'the signature does not fit' };
  if (k.signer.issuer !== leaf.issuerText || k.signer.serial !== leaf.serial) return { ok: false, checked: true, why: 'signed by another certificate than it names' };
  for (let i = 0; i < chain.length; i++) if (!(await signedBy(chain[i], chain[i + 1] ?? chain[i]))) return { ok: false, checked: true, why: `certificate ${i + 1} of ${chain.length} is not signed by the next` };
  return { ok: true, checked: true, why: '', signer: leaf.subjectText, thumbprint: leaf.thumbprint };
}

/**
 * From a DKDM to a KDM for one cinema server: the keys opened with the own key, ambered again for the recipient.
 * dkdm: XML text · own: { certs, key } (the chain the DKDM was addressed to; it signs the new KDM) · recipient: DER
 * · from, until: inside the DKDM's window. → XML text
 */
export async function kdmFromDkdm({ dkdm, own, recipient, from, until, annotation = null, devices = null, forensic = null, issued = Date.now() }) {
  const d = await openKdm(dkdm, own.key);
  if (from < d.from || until > d.until) throw new Error(`kdm: the DKDM allows ${stamp(d.from)} … ${stamp(d.until)}, the window leaves it`);
  return makeKdm({ signer: own, recipient, cpl: d.cpl, keys: d.keys.map((k) => ({ type: k.type, id: k.id, key: k.key })), from, until, annotation: annotation ?? d.annotation, devices, forensic: forensic ?? d.forensic, issued });
}

/** The certificates of a PEM text (a server's certificate, or a chain: leaf first). → [DER] */
export const certsOf = (pem) => readPem(pem);
/** A short name for a KDM's wavelet, as the trade writes it: KDM_<title>_<recipient>_<from>_<until>.xml */
export function fileName(k, recipientName = 'server') {
  const safe = (t) => String(t ?? '').replace(/[^A-Za-z0-9._-]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60), day = (ms) => new Date(ms).toISOString().slice(0, 10).replace(/-/g, '');
  return `KDM_${safe(k.cpl.title)}_${safe(recipientName)}_${day(k.from)}_${day(k.until)}.xml`;
}
export { sha1 };
