// direct-wire.js — what two devices say to each other on a direct connection (30.11., user: „Direct Connection wie
//            LocalSend … und Echtzeit: Video aller, Takes und Dateien austauschen, lines teilen, grants z. B. für den
//            Objektspeicher – aus group und someone“).
//
// Purpose:   a direct connection is one WebRTC data channel between two devices (9-ui/direct.js opens it; video and
//            sound go beside it as tracks). On the channel, text messages (JSON) and pieces of wavelets (binary):
//              hi      { t, v, person: { id, label }, device, peers: [device ids] }   first, both ways: who, and whom
//                      else I am connected to (so a third one connects to everyone: a mesh)
//              words   { t, text, at }            what I wrote, to everyone in the connection
//              wavelets   { t, id, what, label, files: [{ path, size, hash }] }   then the bytes of every wavelet in this
//                      order, in pieces (PIECE), then { t: 'end', id }. what: 'take' | 'line' – the wavelets of a chain
//                      as they lie (4-save/chain-wavelets.js), unchanged: their ambers stay valid
//              grant   { t, chain, label }        a grant chain as text (8-join/give.js alwaysFor): her folder to read
//              relay   { t, to, note }            a note for a device I am connected to and the sender is not: the
//                      offer and answer of a third one go through an open connection, not through a sharing point
//              dune    { t, lat, lon, at }        where I am, in the moment (08.12.): to whom I drew ◎ onto, anew
//                      whenever the phone says it moved; she keeps it in memory only · dune-off { t } = no more
//              bye     { t }                      gone
//            Receiver puts pieces together, checks every wavelet against its SHA-256 and gives whole things only.
//            pack / unpack: a description of a connection (SDP) as short text – for a note (8-join/direct.js) or a
//            link (inviteLink: someone without a shared sharing point, sent through her chat or mail connection).
// Depends:   CompressionStream (browsers, Node ≥ 18), crypto.subtle
// Test:      tests/direct.test.mjs
// Limits:    PIECE = 16 KiB (what every browser's data channel carries in one message) · a wavelet waits whole in memory
//            until its last piece came (a take of 30 s ≈ 8 MB) · one transfer at a time per connection, in order ·
//            an SDP of audio, video and data ≈ 3–6 KB, packed ≈ 1.5–2.5 KB · a link longer than ≈ 2,000 characters
//            may be cut by a messenger (inviteLink says how long it is).

export const PIECE = 16 * 1024, V = 1;
const enc = new TextEncoder(), dec = new TextDecoder();

async function through(bytes, stream) {
  const out = new Blob([bytes]).stream().pipeThrough(stream);
  return new Uint8Array(await new Response(out).arrayBuffer());
}
const b64u = (bytes) => { let s = ''; for (const b of bytes) s += String.fromCharCode(b); return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); };
const unb64u = (text) => Uint8Array.from(atob(String(text).replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((String(text).length + 3) % 4)), (c) => c.charCodeAt(0));

/** Any JSON value → short text (deflate, base64url). */
export const pack = async (value) => b64u(await through(enc.encode(JSON.stringify(value)), new CompressionStream('deflate-raw')));
/** Short text → the value, or null when it is not one. */
export async function unpack(text) {
  try { return JSON.parse(dec.decode(await through(unb64u(text), new DecompressionStream('deflate-raw')))); } catch { return null; }
}

/** SHA-256 of bytes, hex. */
export async function hashOf(bytes) {
  return [...new Uint8Array(await globalThis.crypto.subtle.digest('SHA-256', bytes))].map((b) => b.toString(16).padStart(2, '0')).join('');
}

/** A link that asks for a direct connection: base (the web app's address) + #direct=… · → { url, length } */
export async function inviteLink(base, offer) {
  const url = `${String(base).replace(/#.*$/, '')}#direct=${await pack({ v: V, ...offer })}`;
  return { url, length: url.length };
}
/** What a link or a pasted text asks for: { kind, session, sdp, from } or null. */
export async function fromInvite(text) {
  const m = /#?direct=([A-Za-z0-9_-]+)/.exec(String(text ?? ''));
  const v = m ? await unpack(m[1]) : null;
  return v && v.v === V && ['offer', 'answer'].includes(v.kind) && typeof v.sdp === 'string' ? v : null;
}

/** The messages that send files: the head, then each wavelet in pieces, then the end. files: [{ path, bytes }] */
export async function* waveletsOut({ id, what, label = '', files: wavelets }) {
  const list = await Promise.all(wavelets.map(async (f) => ({ path: f.path, size: f.bytes.length, hash: await hashOf(f.bytes) })));
  yield JSON.stringify({ t: 'files', id, what, label, files: list });
  for (const f of wavelets) for (let i = 0; i < f.bytes.length; i += PIECE) yield f.bytes.subarray(i, Math.min(f.bytes.length, i + PIECE));
  yield JSON.stringify({ t: 'end', id });
}

const KNOWN = new Set(['hi', 'words', 'files', 'end', 'grant', 'relay', 'bye', 'rtc']);

/**
 * The other side: push every message as it comes (text or bytes) → the things that became whole:
 *   { t: 'hi' | 'words' | 'grant' | 'relay' | 'bye', … } as sent ·
 *   { t: 'wavelets', id, what, label, files: [{ path, bytes }], bad: [paths whose hash did not match] } after its end.
 * A wavelet that does not fit what its head said is never given; a message of an unknown kind is skipped.
 */
export class Receiver {
  constructor() { this.now = null; }
  async push(message) {
    if (typeof message !== 'string') {
      const bytes = message instanceof Uint8Array ? message : new Uint8Array(message);
      const n = this.now;
      if (!n) return [];
      let at = 0;
      while (at < bytes.length && n.i < n.head.files.length) {
        const f = n.head.files[n.i], part = n.parts[n.i], room = f.size - part.got;
        const take = bytes.subarray(at, at + room);
        part.chunks.push(take.slice()); part.got += take.length; at += take.length;
        if (part.got >= f.size) n.i++;
      }
      return [];
    }
    let m;
    try { m = JSON.parse(message); } catch { return []; }
    if (!m || !KNOWN.has(m.t)) return [];
    if (m.t === 'files') {
      this.now = { head: m, i: 0, parts: m.files.map(() => ({ got: 0, chunks: [] })) };
      while (this.now.i < m.files.length && m.files[this.now.i].size === 0) this.now.i++;
      return [];
    }
    if (m.t === 'end') {
      const n = this.now;
      this.now = null;
      if (!n || n.head.id !== m.id) return [];
      const wavelets = [], bad = [];
      for (let i = 0; i < n.head.files.length; i++) {
        const f = n.head.files[i], part = n.parts[i];
        const bytes = new Uint8Array(part.got); let o = 0;
        for (const c of part.chunks) { bytes.set(c, o); o += c.length; }
        if (part.got !== f.size || (await hashOf(bytes)) !== f.hash) bad.push(f.path); else wavelets.push({ path: f.path, bytes });
      }
      return [{ t: 'files', id: n.head.id, what: n.head.what, label: n.head.label, files: wavelets, bad }];
    }
    return [m];
  }
}

/** Who calls whom in a mesh: of two devices, the one with the smaller id offers (so two never offer at once). */
export const offersTo = (me, other) => String(me) < String(other);
