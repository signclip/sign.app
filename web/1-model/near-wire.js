// near-wire.js — two devices next to each other, without any net: who I am in a few bytes, a nearcard to touch, and a
//                ambered pipe over the phones' own Wi-Fi link (30.11., user: „Verbindung ganz ohne Netz“, „per NFC wie
//                bei Apple Kontakte übertragen … seamless“).
//
// Purpose:   The native part (sign.app native/android/NearbyPlugin.java) finds devices with Sign nearby (Bluetooth LE,
//            Wi-Fi Aware) and opens a socket straight between two phones. Its Wi-Fi key comes from the two tags, which
//            anyone nearby can see – so the pipe here ambers everything once more, end to end:
//              tag        16 hex = SHA-256("sign-tag " + device id): what the phone shows nearby, says nothing more
//              nearcard       { v, tag, device, key, viewKnot, label, person } – what a touch (NFC) or a #near= link carries:
//                         enough to keep her as a contact and to know her mark knot
//                         enough to keep her as a contact and to know her mark knot; once: a random word made anew
//                         at every start – who read my nearcard knows it, nobody else
//              hi         first frame each way: a fresh ECDH key (P-256), my nearcard, my mark knot's signature over
//                         "sign-near <fresh key> <my tag> <her tag>" (bound to these two devices: not replayable to a third);
//                         touch: SHA-256 of her once and my fresh key, when I read her nearcard – her proof that I held
//                         my phone to hers (pipe.touched), so a touch can count as yes without a time window to guess
//              the pipe   ECDH → HKDF-SHA-256 (salt: both tags sorted) → one AES-GCM key per direction; nonce = a counter,
//                         a frame with a counter not above the last is dropped (replayed). One ambered frame carries
//                         everything that waited while the one before went out (≤ BATCH = 1 MiB): few crossings of the
//                         bridge to the native part, each a big one
//              yes / no   the asked side decides (direct.js: asked first, 29.11.); the asking side opens only on yes
//            Pipe looks like an RTCDataChannel to direct.js (readyState, send, close, onopen, onmessage, onclose,
//            bufferedAmount, bufferedamountlow) – so takes, lines, grants and words go the same way as over WebRTC.
//            Beside them sendMedia / onmedia: picture and sound in pieces (9-ui/near-media.js), not counted in
//            bufferedAmount (pipe.queued counts everything that waits).
// In / out:  tagOf(id) · nearcardLink(base, nearcard) · fromNearcard(text) · new Pipe({ send, me, myTag, herTag, sign, asked, once, touch })
//            → pipe.start() · pipe.receive(bytes) · pipe.accept() · pipe.close() · pipe.nearcard (hers, after hi) ·
//            pipe.touched · onhi · sendMedia(bytes) · onmedia
// Depends:   WebCrypto (ECDH, HKDF, AES-GCM); 1-model/crypto.js (verify); 1-model/direct-wire.js (pack, unpack)
// Test:      tests/near.test.mjs (two pipes wired together, a forged hi, a replayed frame, the nearcard link, a touch)
// Limits:    a frame ≤ 4 MB (the plugin's MAX_FRAME; one ambered frame ≤ 1 MiB + the largest single message) · one
//            pipe per pair of devices · the signature proves the key in her nearcard, not that the nearcard's device id is
//            hers (a nearcard is believed as a link is; known from a hello it could be compared – not built).

import { verify } from './crypto.js';
import { pack, unpack } from './direct-wire.js';

export const V = 1, TEXT = 0, BINARY = 1, CONTROL = 2, MEDIA = 3, BATCH = 1024 * 1024;
const enc = new TextEncoder(), dec = new TextDecoder();
const subtle = () => globalThis.crypto.subtle;
const hex = (bytes) => [...bytes].map((b) => b.toString(16).padStart(2, '0')).join('');
const b64u = (bytes) => { let s = ''; for (const b of bytes) s += String.fromCharCode(b); return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); };
const unb64u = (text) => Uint8Array.from(atob(String(text).replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((String(text).length + 3) % 4)), (c) => c.charCodeAt(0));

/** What this device shows nearby: 16 hex, from its id. */
export async function tagOf(id) {
  return hex(new Uint8Array(await subtle().digest('SHA-256', enc.encode(`sign-tag ${id}`)))).slice(0, 16);
}

/** The nearcard a touch carries: base (the web app's address) + #near=… – opened on a phone without the app, the web app keeps her as a contact. */
export async function nearcardLink(base, nearcard) {
  return `${String(base).replace(/#.*$/, '')}#near=${await pack({ v: V, ...nearcard })}`;
}
/** A nearcard from a link or a touch: { v, tag, device, key, viewKnot, label, person } or null. */
export async function fromNearcard(text) {
  const m = /#?near=([A-Za-z0-9_-]+)/.exec(String(text ?? ''));
  const c = m ? await unpack(m[1]) : null;
  return c && c.v === V && /^[0-9a-f]{16}$/.test(c.tag ?? '') && typeof c.device === 'string' ? c : null;
}
/** The proof of a touch: only who read the nearcard (its once) can say it, and only for this one pipe (its fresh key). */
export async function touchOf(once, fresh) {
  return hex(new Uint8Array(await subtle().digest('SHA-256', enc.encode(`sign-touch ${once} ${fresh}`))));
}

const said = (fresh, mine, hers) => `sign-near ${fresh} ${mine} ${hers}`;
async function keysOf(myPrivate, herRaw, myTag, herTag) {
  const her = await subtle().importKey('raw', herRaw, { name: 'ECDH', namedCurve: 'P-256' }, false, []);
  const bits = await subtle().deriveBits({ name: 'ECDH', public: her }, myPrivate, 256);
  const base = await subtle().importKey('raw', bits, 'HKDF', false, ['deriveKey']);
  const salt = enc.encode([myTag, herTag].sort().join(' '));
  const one = (from) => subtle().deriveKey({ name: 'HKDF', hash: 'SHA-256', salt, info: enc.encode(`send ${from}`) }, base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
  return { out: await one(myTag), in: await one(herTag) };
}
const nonce = (n) => { const b = new Uint8Array(12); new DataView(b.buffer).setBigUint64(4, BigInt(n)); return b; };

/** An ambered pipe over any byte transport. send: async (Uint8Array) → void · sign: async (text) → signature (Base32). */
export class Pipe {
  constructor({ send, me, myTag, herTag, sign, asked = false, once = '', touch = '', low = 256 * 1024 }) {
    Object.assign(this, { out: send, me, myTag, herTag, signText: sign, asked, once, touch });
    this.readyState = 'connecting'; this.binaryType = 'arraybuffer';
    this.bufferedAmount = 0; this.bufferedAmountLowThreshold = low; this.queued = 0;
    this.nearcard = null; this.keys = null; this.sent = 0; this.got = -1; this.touched = false;
    this.listeners = new Map(); this.queue = []; this.busy = false; this.pumped = Promise.resolve(); this.inbox = Promise.resolve();
    this.onopen = null; this.onmessage = null; this.onclose = null; this.onhi = null; this.onmedia = null;
  }
  addEventListener(type, fn) { (this.listeners.get(type) ?? this.listeners.set(type, new Set()).get(type)).add(fn); }
  removeEventListener(type, fn) { this.listeners.get(type)?.delete(fn); }
  emit(type, e = {}) { this[`on${type}`]?.(e); for (const fn of [...(this.listeners.get(type) ?? [])]) { fn(e); if (type === 'bufferedamountlow') this.listeners.get(type).delete(fn); } }

  /** First frame: my fresh key and nearcard, signed; with the proof of a touch when I read her nearcard. */
  async start() {
    const fresh = await subtle().generateKey({ name: 'ECDH', namedCurve: 'P-256' }, false, ['deriveBits']);
    const raw = b64u(new Uint8Array(await subtle().exportKey('raw', fresh.publicKey)));
    const sig = await this.signText(said(raw, this.myTag, this.herTag));
    const hi = { t: 'hi', v: V, fresh: raw, nearcard: this.me, sig };
    if (this.touch) hi.touch = await touchOf(this.touch, raw);
    this.fresh = fresh;
    await this.out(enc.encode(JSON.stringify(hi)));
  }
  /** Bytes from the transport, in order. */
  receive(bytes) { this.inbox = this.inbox.then(() => this.take(bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes))).catch(() => this.close()); return this.inbox; }
  async take(bytes) {
    if (!this.keys) { // the hi: her nearcard, checked
      const m = JSON.parse(dec.decode(bytes));
      const c = m?.nearcard;
      if (m?.t !== 'hi' || m.v !== V || !c?.key || c.tag !== this.herTag || (await tagOf(c.device)) !== c.tag) throw new Error('not a hi');
      if (!(await verify(c.key, said(m.fresh, c.tag, this.myTag), m.sig))) throw new Error('hi not signed by her device');
      while (!this.fresh) await new Promise((r) => setTimeout(r, 5));
      this.touched = Boolean(this.once && m.touch && m.touch === await touchOf(this.once, m.fresh));
      this.keys = await keysOf(this.fresh.privateKey, unb64u(m.fresh), this.myTag, this.herTag);
      this.nearcard = c;
      return this.emit('hi', { nearcard: c });
    }
    const n = Number(new DataView(bytes.buffer, bytes.byteOffset, 8).getBigUint64(0));
    if (n <= this.got) return null; // replayed or out of order: dropped
    const plain = new Uint8Array(await subtle().decrypt({ name: 'AES-GCM', iv: nonce(n) }, this.keys.in, bytes.subarray(8)));
    this.got = n;
    const view = new DataView(plain.buffer, plain.byteOffset, plain.byteLength);
    for (let at = 0; at + 5 <= plain.length;) { // every message that travelled in this frame, in order
      const kind = plain[at], len = view.getUint32(at + 1), body = plain.subarray(at + 5, at + 5 + len);
      at += 5 + len;
      if (kind === CONTROL) {
        const word = dec.decode(body);
        if (word === 'yes' && !this.asked) this.opened();
        if (word === 'no' || word === 'bye') return this.ended();
        continue;
      }
      if (this.readyState !== 'open') continue; // nothing before yes
      if (kind === MEDIA) this.emit('media', { data: body });
      else this.emit('message', { data: kind === TEXT ? dec.decode(body) : body.buffer.slice(body.byteOffset, body.byteOffset + body.byteLength) });
    }
    return null;
  }
  opened() { if (this.readyState !== 'connecting') return; this.readyState = 'open'; this.emit('open'); }
  ended() { if (this.readyState === 'closed') return; this.readyState = 'closed'; this.queue = []; this.queued = 0; this.bufferedAmount = 0; this.emit('close'); }

  put(kind, body, counted = false) {
    this.queue.push({ kind, body, counted });
    this.queued += body.length; if (counted) this.bufferedAmount += body.length;
    if (!this.busy) this.pumped = this.pump();
    return this.pumped;
  }
  /** Everything that waits goes out, one ambered frame after the other; what came while one went travels in the next. */
  async pump() {
    this.busy = true;
    try {
      while (this.queue.length && this.readyState !== 'closed') {
        if (!this.keys) throw new Error('no hi yet');
        let size = 0, count = 0;
        while (count < this.queue.length && (count === 0 || size + this.queue[count].body.length + 5 <= BATCH)) size += this.queue[count++].body.length + 5;
        const batch = this.queue.splice(0, count), plain = new Uint8Array(size), view = new DataView(plain.buffer);
        let at = 0, counted = 0, all = 0;
        for (const m of batch) { plain[at] = m.kind; view.setUint32(at + 1, m.body.length); plain.set(m.body, at + 5); at += 5 + m.body.length; all += m.body.length; if (m.counted) counted += m.body.length; }
        const n = this.sent++, ambered = new Uint8Array(await subtle().encrypt({ name: 'AES-GCM', iv: nonce(n) }, this.keys.out, plain));
        const out = new Uint8Array(8 + ambered.length);
        new DataView(out.buffer).setBigUint64(0, BigInt(n)); out.set(ambered, 8);
        await this.out(out);
        this.queued -= all; this.bufferedAmount -= counted;
        if (counted && this.bufferedAmount <= this.bufferedAmountLowThreshold) this.emit('bufferedamountlow');
      }
    } catch { this.busy = false; this.queued = 0; this.bufferedAmount = 0; return this.ended(); }
    this.busy = false;
    return null;
  }
  /** Like RTCDataChannel.send: text or bytes; in order, counted in bufferedAmount until the transport took it. */
  send(m) {
    if (this.readyState !== 'open') throw new Error('not open');
    const text = typeof m === 'string';
    this.put(text ? TEXT : BINARY, text ? enc.encode(m) : m instanceof Uint8Array ? m : new Uint8Array(m), true);
  }
  /** A piece of picture or sound: dropped when the pipe is not open (never an error – it is only a moment). */
  sendMedia(bytes) { if (this.readyState === 'open') this.put(MEDIA, bytes); }
  control(word) { return this.put(CONTROL, enc.encode(word)); }
  /** The asked side says yes: both open. */
  async accept() { if (!this.asked || this.readyState !== 'connecting' || !this.keys) return; await this.control('yes'); this.opened(); }
  /** No (while asking) or bye (when open): for both. */
  async close() { if (this.readyState === 'closed') return; if (this.keys) await this.control(this.readyState === 'open' ? 'bye' : 'no'); this.ended(); }
}
