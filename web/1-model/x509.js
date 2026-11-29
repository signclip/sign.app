// x509.js — certificates as digital cinema uses them (SMPTE ST 430-2), read and made, for KDMs (kdm.js).
//            (29.11., user: "Ist ein echter KDM, DKDM für echte Kinoserver als Modul möglich – wir setzen hier alles um")
//
// Purpose:   a cinema server (its security manager) is named by its X.509 certificate; a KDM names it, encrypts each
//            content key for its RSA key, and is signed by a chain of certificates that ST 430-2 shapes:
//              RSA 2048, e = 65537, sha256WithRSAEncryption, version 3, a positive serial ≤ 64 bits
//              names O · OU · CN · dnQualifier, where dnQualifier = base64(SHA-1(the RSA public key, DER)) – the
//              certificate's own key, so a name cannot be put on another key
//              CN = role(s) "." name: the root and the middle one sign certificates, the leaf ("CS.…") signs KDMs
//              basicConstraints and keyUsage marked critical; subject and authority key ids (SHA-1 of the key)
//            thumbprint = base64(SHA-1(the DER of the TBSCertificate)) – what a KDM uses to name a signer or device.
// In / out:  readPem(text) → [DER] · readCert(DER) → { der, tbs, serial, issuer, subject, issuerText, subjectText,
//            publicKey (SPKI DER), notBefore, notAfter, thumbprint, dnQualifier, ca } · makeChain({ org, name, … }) →
//            { certs: [leaf, middle, root] (DER), key (PKCS#8), pem } · pemOf(der, label)
// Depends:   WebCrypto (crypto.subtle) – in the browser and in Node ≥ 19
// Test:      tests/kdm.test.mjs (Node's own X509Certificate reads and checks what this makes)
// Limits:    reads the DER of certificates (any size), makes only RSA 2048 chains of three · names as UTF8String,
//            reads PrintableString, UTF8String, IA5String · times: UTCTime until 2049, GeneralizedTime after · no
//            CRLs, no other extensions are read.

const subtle = () => globalThis.crypto.subtle;
const b64 = (bytes) => { let s = ''; for (const b of bytes) s += String.fromCharCode(b); return btoa(s); };
export const fromB64 = (text) => Uint8Array.from(atob(String(text).replace(/\s+/g, '')), (c) => c.charCodeAt(0));
const cat = (...parts) => { const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0)); let i = 0; for (const p of parts) { out.set(p, i); i += p.length; } return out; };
const enc = new TextEncoder(), dec = new TextDecoder();
export const sha1 = async (bytes) => new Uint8Array(await subtle().digest('SHA-1', bytes));
export const sha256 = async (bytes) => new Uint8Array(await subtle().digest('SHA-256', bytes));
export { b64, cat };

// ---------- DER ----------
/** One DER element at i → { tag, len, head (bytes of tag and length), start, end, bytes (the whole element) } */
export function der(bytes, i = 0) {
  const tag = bytes[i];
  let len = bytes[i + 1], at = i + 2;
  if (len & 0x80) { const n = len & 0x7f; len = 0; for (let k = 0; k < n; k++) len = len * 256 + bytes[at + k]; at += n; }
  return { tag, len, start: at, end: at + len, bytes: bytes.subarray(i, at + len), body: bytes.subarray(at, at + len) };
}
/** The elements inside a constructed element. */
export function inside(el) { const out = []; let i = 0; while (i < el.body.length) { const c = der(el.body, i); out.push(c); i = c.end; } return out; }
const lenOf = (n) => (n < 128 ? [n] : n < 256 ? [0x81, n] : n < 65536 ? [0x82, n >> 8, n & 255] : [0x83, n >> 16, (n >> 8) & 255, n & 255]);
export const tlv = (tag, ...parts) => { const body = cat(...parts); return cat(Uint8Array.of(tag, ...lenOf(body.length)), body); };
const SEQ = (...p) => tlv(0x30, ...p), SET = (...p) => tlv(0x31, ...p);
const INT = (bytes) => tlv(0x02, bytes[0] & 0x80 ? cat(Uint8Array.of(0), bytes) : bytes);
const OID = (text) => {
  const n = text.split('.').map(Number), out = [n[0] * 40 + n[1]];
  for (const v of n.slice(2)) { const s = []; let x = v; do { s.unshift(x & 0x7f); x = Math.floor(x / 128); } while (x); out.push(...s.map((b, i) => (i < s.length - 1 ? b | 0x80 : b))); }
  return tlv(0x06, Uint8Array.from(out));
};
const oidText = (body) => { const out = [Math.floor(body[0] / 40), body[0] % 40]; let v = 0; for (const b of body.subarray(1)) { v = v * 128 + (b & 0x7f); if (!(b & 0x80)) { out.push(v); v = 0; } } return out.join('.'); };
const UTF8 = (t) => tlv(0x0c, enc.encode(t)), BIT = (bytes) => tlv(0x03, Uint8Array.of(0), bytes), OCT = (bytes) => tlv(0x04, bytes), BOOL = (on) => tlv(0x01, Uint8Array.of(on ? 0xff : 0));
const time = (ms) => { const d = new Date(ms), z = (n, w = 2) => String(n).padStart(w, '0'), core = `${z(d.getUTCMonth() + 1)}${z(d.getUTCDate())}${z(d.getUTCHours())}${z(d.getUTCMinutes())}${z(d.getUTCSeconds())}Z`; return d.getUTCFullYear() < 2050 ? tlv(0x17, enc.encode(`${z(d.getUTCFullYear() % 100)}${core}`)) : tlv(0x18, enc.encode(`${d.getUTCFullYear()}${core}`)); };
const timeOf = (el) => { const t = dec.decode(el.body), long = el.tag === 0x18, y = long ? Number(t.slice(0, 4)) : Number(t.slice(0, 2)) + (Number(t.slice(0, 2)) < 50 ? 2000 : 1900), r = long ? t.slice(4) : t.slice(2); return Date.UTC(y, Number(r.slice(0, 2)) - 1, Number(r.slice(2, 4)), Number(r.slice(4, 6)), Number(r.slice(6, 8)), Number(r.slice(8, 10)) || 0); };

export const OIDS = { rsa: '1.2.840.113549.1.1.1', sha256rsa: '1.2.840.113549.1.1.11', O: '2.5.4.10', OU: '2.5.4.11', CN: '2.5.4.3', dnQualifier: '2.5.4.46', basic: '2.5.29.19', usage: '2.5.29.15', ski: '2.5.29.14', aki: '2.5.29.35' };
const SHORT = Object.fromEntries(Object.entries(OIDS).filter(([k]) => ['O', 'OU', 'CN', 'dnQualifier'].includes(k)).map(([k, v]) => [v, k]));

/** A name (RDNSequence) → [[short, value]] in its order. */
function nameOf(el) { return inside(el).map((set) => { const [atv] = inside(set), [oid, val] = inside(atv); return [SHORT[oidText(oid.body)] ?? oidText(oid.body), dec.decode(val.body)]; }); }
/**
 * A name as XML-DSig's X509IssuerName writes it (RFC 2253: last RDN first, "," between, the specials escaped).
 * libdcp and the servers compare it as text; dnQualifier is written as its OID name.
 */
export function nameText(parts) {
  const esc = (v) => v.replace(/([,+"\\<>;])/g, '\\$1').replace(/^([ #])/, '\\$1').replace(/ $/, '\\ ');
  return [...parts].reverse().map(([k, v]) => `${k}=${esc(v)}`).join(',');
}
/** A positive serial as decimal text (it may be longer than a number holds). */
const serialText = (bytes) => { let n = 0n; for (const b of bytes) n = n * 256n + BigInt(b); return n.toString(); };

// ---------- reading ----------
/** PEM text → the DER of each certificate (or key) in it, in its order. */
export function readPem(text, label = 'CERTIFICATE') {
  return [...String(text).matchAll(new RegExp(`-----BEGIN ${label}-----([\\s\\S]*?)-----END ${label}-----`, 'g'))].map((m) => fromB64(m[1]));
}
export const pemOf = (bytes, label = 'CERTIFICATE') => `-----BEGIN ${label}-----\n${b64(bytes).match(/.{1,64}/g).join('\n')}\n-----END ${label}-----\n`;

/** A certificate's DER → what a KDM needs of it. */
export async function readCert(bytes) {
  const cert = der(bytes), [tbs] = inside(cert), f = inside(tbs);
  const at = f[0].tag === 0xa0 ? 1 : 0; // [0] version
  const serial = f[at].body, issuer = nameOf(f[at + 2]), [nb, na] = inside(f[at + 3]), subject = nameOf(f[at + 4]), spki = f[at + 5];
  const [, keyBits] = inside(spki), rsaKey = keyBits.body.subarray(1); // the BIT STRING's contents: the RSAPublicKey DER
  const ext = f.find((x) => x.tag === 0xa3), basic = ext ? inside(inside(ext)[0]).find((e) => oidText(inside(e)[0].body) === OIDS.basic) : null;
  const ca = basic ? (() => { const v = inside(basic).at(-1), seq = der(v.body); return inside(seq).some((x) => x.tag === 0x01 && x.body[0]); })() : false;
  const signature = inside(cert)[2].body.subarray(1);
  return {
    der: bytes, tbs: tbs.bytes, signature, serial: serialText(serial), issuer, subject, issuerText: nameText(issuer), subjectText: nameText(subject),
    publicKey: spki.bytes, notBefore: timeOf(nb), notAfter: timeOf(na), ca,
    thumbprint: b64(await sha1(tbs.bytes)), dnQualifier: b64(await sha1(rsaKey)), keyId: await sha1(rsaKey),
  };
}

// ---------- making (an own signer chain, ST 430-2) ----------
const RSA = { name: 'RSASSA-PKCS1-v1_5', modulusLength: 2048, publicExponent: Uint8Array.of(1, 0, 1), hash: 'SHA-256' };
const ALG = SEQ(OID(OIDS.sha256rsa), tlv(0x05));
const text = (v) => (/^[A-Za-z0-9 '()+,\-./:=?]*$/.test(v) ? tlv(0x13, enc.encode(v)) : UTF8(v)); // PrintableString where it can be, as cinema certificates do
const nameDer = (parts) => SEQ(...parts.map(([k, v]) => SET(SEQ(OID(OIDS[k]), text(v)))));
const extension = (oid, critical, value) => SEQ(OID(oid), ...(critical ? [BOOL(true)] : []), OCT(value));

async function oneCert({ serial, issuer, subject, publicKey, signKey, from, until, ca, pathLen = null, issuerKeyId }) {
  const spki = new Uint8Array(await subtle().exportKey('spki', publicKey)), rsaKey = der(inside(der(spki))[1].body.subarray(1)).bytes;
  const keyId = await sha1(rsaKey), dnq = b64(keyId);
  const subj = [...subject.filter(([k]) => k !== 'dnQualifier'), ['dnQualifier', dnq]];
  const usage = ca ? Uint8Array.of(0x01, 0x06) : Uint8Array.of(0x05, 0xa0); // CA: keyCertSign, cRLSign · leaf: digitalSignature, keyEncipherment
  const exts = tlv(0xa3, SEQ(
    extension(OIDS.basic, true, SEQ(...(ca ? [BOOL(true), ...(pathLen != null ? [INT(Uint8Array.of(pathLen))] : [])] : []))),
    extension(OIDS.usage, true, tlv(0x03, usage)),
    extension(OIDS.ski, false, OCT(keyId)),
    extension(OIDS.aki, false, SEQ(tlv(0x80, issuerKeyId ?? keyId))),
  ));
  const iss = issuer ?? subj;
  const tbs = SEQ(tlv(0xa0, INT(Uint8Array.of(2))), INT(serial), ALG, nameDer(iss), SEQ(time(from), time(until)), nameDer(subj), spki, exts);
  const sig = new Uint8Array(await subtle().sign('RSASSA-PKCS1-v1_5', signKey, tbs));
  return { der: SEQ(tbs, ALG, BIT(sig)), subject: subj, keyId };
}

/**
 * An own chain of three for signing KDMs: root → middle → leaf ("CS.<name>"), RSA 2048, valid from now for `years`.
 * The private keys never leave the caller: kept where the device keeps keys, never in a repo.
 * → { certs: [leaf, middle, root] (DER), key (the leaf's private key, PKCS#8 DER – for the keychain), pem }
 */
export async function makeChain({ org, unit = 'KDM', name, years = 10, now = Date.now() } = {}) {
  const pair = () => subtle().generateKey(RSA, true, ['sign', 'verify']);
  const [root, middle, leaf] = await Promise.all([pair(), pair(), pair()]);
  const until = now + years * 365.25 * 86400e3, serial = () => { const s = crypto.getRandomValues(new Uint8Array(8)); s[0] &= 0x7f; s[0] |= 0x01; return s; };
  const r = await oneCert({ serial: serial(), subject: [['O', org], ['OU', unit], ['CN', `.${name} root`]], publicKey: root.publicKey, signKey: root.privateKey, from: now - 3600e3, until, ca: true, pathLen: 3 });
  const m = await oneCert({ serial: serial(), issuer: r.subject, subject: [['O', org], ['OU', unit], ['CN', `.${name} middle`]], publicKey: middle.publicKey, signKey: root.privateKey, from: now - 3600e3, until: until - 86400e3, ca: true, pathLen: 2, issuerKeyId: r.keyId });
  const l = await oneCert({ serial: serial(), issuer: m.subject, subject: [['O', org], ['OU', unit], ['CN', `CS.${name}`]], publicKey: leaf.publicKey, signKey: middle.privateKey, from: now - 3600e3, until: until - 2 * 86400e3, ca: false, issuerKeyId: m.keyId });
  return { certs: [l.der, m.der, r.der], key: new Uint8Array(await subtle().exportKey('pkcs8', leaf.privateKey)), pem: [l.der, m.der, r.der].map((d) => pemOf(d)).join('') };
}

/** Does `issuer` (a read certificate) vouch for `cert`? Its key must have signed cert's TBS (sha256WithRSAEncryption). */
export async function signedBy(cert, issuer) {
  if (cert.issuerText !== issuer.subjectText) return false;
  const key = await subtle().importKey('spki', issuer.publicKey, { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['verify']);
  return subtle().verify('RSASSA-PKCS1-v1_5', key, cert.signature, cert.tbs);
}
