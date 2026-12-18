// direct.js — a direct connection between devices, in real time: video and sound of everyone, words, takes, lines and
//            grants, device to device (30.11., user: „Direct Connection (wie LocalSend …) und Echtzeit (Stream Video
//            all, mit Datei- und Takeaustausch, grants z. B. vom Objektspeicher, lines teilen) aus group, someone“).
//
// Purpose:   WebRTC: one RTCPeerConnection per other device – camera and microphone as tracks (what the strands say:
//            :v on = picture, :a on = sound), beside them one data channel (1-model/direct-wire.js). In the same
//            network the devices find each other directly (as LocalSend does, without a server in between); across the
//            internet a STUN server tells each its outside address (project.json "ice", default two public ones).
//            How two devices agree (offer, answer), in this order:
//              a third through an open one   relay: the offer goes through a device both are connected to (a mesh:
//                                            everyone in the connection with everyone)
//              a group both are in           a note ambered for her view knot at the group's tide (8-join/direct.js)
//              nothing shared                a link (#direct=…) through her chat, text or mail – the system share
//                                            sheet picks the app; she answers with a link back, I take it from the
//                                            clipboard (tap on her bubble)
//            Asked first (29.11.: „davor wird angefragt“): a call comes in as her bubble at the top, breathing – tap =
//            yes, ↓ = no. A third one that someone in my connection brings is taken without asking (she is in it already).
//            Down the left edge, one bubble per device (sorted by when it came): her picture live, else her initial, her
//            name under it, the last three words she wrote beside it, each a chip – tapped = into my context. What her
//            phone recognises in her signing, all the time (01.12., user: „in Echtzeit die Gebärden erkannt … innerhalb
//            des oberen double Feldes wie sonst unten die Chips … gestrichelt“; swell-words.js on her phone): each
//            recognised sign comes as its surest word and lies in her big picture (the upper field of Double) along
//            its lower edge, as the chips lie under a take – dashed, so it shows it comes from the model; the last
//            `swell.chips` (6), each for `swell.shown` ms (20 s), both adjustable (04.12.); tapped = into my context like a word she wrote. Her bubble tapped = big over the take
//            window, again = small · ↓ = gone (for both). A take or a line given to her (wer: tap on her bubble) and a
//            grant (hold on her bubble) go through the connection when it stands – at once, nothing waits at a tide.
//            What comes in: wavelets go into my own sharing point as they are (their ambers hold), Similar shows them;
//            a grant becomes her folder's card (share-give.js keepGrant).
//            Nearby without a net (30.11., near.js): a device found nearby is a faint bubble (tap = connect, ↓ = not
//            again); its pipe (1-model/near-wire.js) stands in for the data channel – words, takes, lines, grants alike.
//            Her bubble is the swarm's bubble (swarm-view.js): her name in it, dashed = waiting, the blue dashed ring
//            breathing = she asks; held = the view of wer with everyone who is here (share-near.js).
//            Picture and sound for her: in the same network WebRTC, agreed through the pipe (host addresses only);
//            over the phones' own link (Wi-Fi Aware), or when that does not stand within RTC_OVER_MS = 6 s, packed
//            pieces through the pipe (near-media.js).
//            My dune in the moment (08.12., user: „Die map öffnen ist für den in Moment swarm gedacht“ · „Ich sehe wer
//            mit mir teilen möchte“ · „direkt von Gerät zu Gerät mit der Person“): shareDune(id) = where I am goes to
//            her through this connection, anew whenever the phone says it moved, as long as we are connected – nothing
//            is written anywhere, she keeps it in memory. Not yet connected: it waits and goes when the connection
//            stands. What comes to me (dunes()) stands on my large map as her card (paint-over.js).
// In / out:  directPart(A, { tides, keys, ice, rtc, base, near }) → { call, invite, accept, end, words, sendChain,
//            sendGrant, open, gesture, poll, peers, paint, fromLink, has, nearby, attach, shareDune, duneTo, dunes }
// Depends:   browser (RTCPeerConnection, MediaStream); 1-model/direct-wire.js, 8-join/direct.js, 4-save/chain-wavelets.js
// Test:      the wire and the notes: tests/direct.test.mjs · this file: two pages in Chromium (see the PR), no phone yet
// Limits:    video for ≤ 4 others (each sends its picture to each: a mesh; 4 × ≈ 1 Mbit/s up), with more the picture of
//            the 5th on is left out and only words and wavelets go · without a TURN server about 1 in 5 connections
//            across the internet does not come up (both behind strict NAT): then it says so and the tide stays the
//            way · a call waits ≤ 2 min (EXPIRE_MS) · a wavelet goes whole into memory on both sides · a camera turned or
//            changed during a connection is not sent anew (the old picture stops) · one transfer at a time per device.

import { waveletsOut, Receiver, inviteLink, fromInvite, offersTo } from '../1-model/direct-wire.js';
import { directNote, sendNote, notesFor, EXPIRE_MS } from '../8-join/direct.js';
import { chainWavelets } from '../4-save/chain-wavelets.js';
import { canSend, canTake, takes, mediaOut, mediaIn, HIGH } from './near-media.js';
import { short } from './swarm-view.js';
import { limit } from '../1-model/limits.js';

export const DEFAULT_ICE = [{ urls: ['stun:stun.l.google.com:19302', 'stun:stun.cloudflare.com:3478'] }];
export const VIDEO_PEERS = 4, LOOK_MS = 15_000, WAIT_LOOK_MS = 2_000, GATHER_MS = 3_000, LOW = 256 * 1024, RTC_OVER_MS = 6_000, OLD_MS = 10_000;
const rnd = () => [...globalThis.crypto.getRandomValues(new Uint8Array(9))].map((b) => b.toString(36).padStart(2, '0')).join('').slice(0, 14);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

export function directPart(A, { tides = () => [], keys, ice = DEFAULT_ICE, rtc = globalThis.RTCPeerConnection, base = '', root = () => document.querySelector('#direct'), now = () => Date.now(), near = () => A.near, onChange = () => {} } = {}) {
  const peers = new Map(), seen = new Set(), sessions = new Map(), hidden = new Set();
  let said = '';
  const change = () => { const now = [...peers.values()].map((p) => `${p.id} ${p.state}`).join('|'); if (now !== said) { said = now; onChange(); } }; // who is there or how changed: the view of wer draws anew (share-near.js)
  let timer = null, waitTimer = null, big = null, frames = null; // frames: my camera and microphone packed once for everyone reached through a pipe (near-media.js)
  const me = () => A.device;
  const say = (t) => A.say?.(t);
  const local = () => document.querySelector('#live')?.srcObject ?? null;
  const fromMe = async () => { const k = await keys(); return { person: { id: A.person?.id ?? null, label: A.person?.label ?? '' }, device: { id: A.device, key: k.markKnot.public, label: A.person?.label ?? '' }, markKnot: k.markKnot, viewKnot: k.viewKnot.public }; };
  const open = () => [...peers.values()].filter((p) => p.state === 'open');

  // ---------- my dune in the moment (08.12.) ----------
  const duneTo = new Set(), duneWaits = new Set(); // to whom my dune goes · to whom it goes once connected
  let fixWatch = null, fix = null; // fix: where I am, in memory only – sent to whom I chose, never written
  const fixOut = (p) => (fix ? send(p, { t: 'dune', lat: fix.lat, lon: fix.lon, at: fix.at }) : false);
  function watching() {
    const geo = globalThis.navigator?.geolocation;
    if (duneTo.size && fixWatch == null && geo) fixWatch = geo.watchPosition((pos) => {
      const f = { lat: pos.coords.latitude, lon: pos.coords.longitude, at: now() };
      if (fix && fix.lat === f.lat && fix.lon === f.lon) return; // the same dune: nothing new to say
      fix = f;
      for (const id of duneTo) { const p = peers.get(id); if (p?.state === 'open') fixOut(p); }
    }, () => {}, { enableHighAccuracy: true, maximumAge: 0 }); // as exact as the phone says, as often as it says it (06.12., user: „ohne Werte“)
    if (!duneTo.size && fixWatch != null) { geo?.clearWatch(fixWatch); fixWatch = null; fix = null; }
  }
  /** My dune to her (on) or no more (off). → 'sent' | 'waits' (connected later) | 'off' */
  function shareDune(id, on = true) {
    const p = peers.get(id);
    if (!on) { duneTo.delete(id); duneWaits.delete(id); if (p) send(p, { t: 'dune-off' }); watching(); onChange(); paint(); return 'off'; }
    if (p?.state !== 'open') { duneWaits.add(id); return 'waits'; }
    duneWaits.delete(id); duneTo.add(id); fixOut(p); watching(); onChange(); paint();
    return 'sent';
  }
  const dunes = () => open().filter((p) => p.dune).map((p) => ({ id: p.id, label: p.person?.label || p.label || '?', lat: p.dune.lat, lon: p.dune.lon, at: p.dune.at }));
  const hi = (to) => ({ t: 'hi', v: 1, person: { id: A.person?.id ?? null, label: A.person?.label ?? '' }, device: me(), peers: open().filter((x) => x !== to && !x.link).map((x) => x.id) });

  // ---------- one connection ----------
  function connection(p, servers = ice) {
    const pc = new rtc({ iceServers: servers });
    p.pc = pc;
    const s = local(), withVideo = open().filter((x) => x !== p).length < VIDEO_PEERS;
    if (s) for (const t of s.getTracks()) if ((t.kind === 'video' && A.st?.strands?.v !== false && withVideo) || (t.kind === 'audio' && A.st?.strands?.a !== false)) pc.addTrack(t, s);
    pc.ontrack = (e) => { p.remote = e.streams[0] ?? new MediaStream([e.track]); paint(); };
    pc.onconnectionstatechange = () => {
      if (p.pipe) { if (pc.connectionState === 'failed' && p.pc === pc) framesInstead(p, true); return; } // nearby: the pipe is the connection, this one only carries picture and sound
      if (pc.connectionState === 'failed') { say(`${p.label}: keine direkte Verbindung`); gone(p, false); }
      if (pc.connectionState === 'closed' || pc.connectionState === 'disconnected') setTimeout(() => { if (pc.connectionState !== 'connected') gone(p, false); }, 4000);
    };
    pc.ondatachannel = (e) => channel(p, e.channel);
    return pc;
  }
  function channel(p, ch) {
    p.ch = ch; ch.binaryType = 'arraybuffer'; ch.bufferedAmountLowThreshold = LOW;
    p.receiver = new Receiver();
    ch.onopen = () => {
      p.state = 'open'; p.at = p.at ?? now();
      for (const x of open()) send(x, hi(x)); // the newcomer learns who else is here, the others learn of her: each connects to each (a mesh)
      navigator.vibrate?.(20); paint();
      if (duneWaits.has(p.id)) shareDune(p.id); // ◎ was drawn onto her before we were connected (08.12.)
      if (p.pipe) nearMedia(p);
    };
    if (p.pipe && canTake()) ch.onmedia = (e) => { p.media ??= mediaIn(() => { p.remote = p.media.stream; paint(); }); p.media.push(e.data); };
    ch.onclose = () => gone(p, false);
    ch.onmessage = (e) => { p.inbox = (p.inbox ?? Promise.resolve()).then(() => p.receiver.push(e.data)).then((got) => got.forEach((m) => received(p, m))).catch((err) => console.warn('direct', err)); };
  }
  const gathered = (pc) => new Promise((done) => {
    if (pc.iceGatheringState === 'complete') return done();
    const t = setTimeout(done, GATHER_MS);
    pc.addEventListener('icegatheringstatechange', () => { if (pc.iceGatheringState === 'complete') { clearTimeout(t); done(); } });
  });
  function send(p, m) { try { if (p.ch?.readyState === 'open') p.ch.send(typeof m === 'string' || m instanceof Uint8Array ? m : JSON.stringify(m)); return true; } catch { return false; } }
  const drained = (ch) => (ch.bufferedAmount <= LOW ? Promise.resolve() : new Promise((done) => { ch.addEventListener('bufferedamountlow', done, { once: true }); setTimeout(done, 5000); }));

  /** How an offer or answer reaches her: through a device both are connected to, her group's tide, or a link. */
  async function deliver(p, kind, sdp = '') {
    const via = p.via ?? {};
    if (via.near) return null; // nearby: the pipe itself says yes, no and bye (near.js)
    if (via.relay) { const r = peers.get(via.relay); if (r?.state === 'open') return send(r, { t: 'relay', to: p.id, note: { kind, session: p.session, sdp, from: { person: { id: A.person?.id ?? null, label: A.person?.label ?? '' }, device: { id: me() } } } }); }
    if (via.write && p.card?.viewKnot) return sendNote(via.write, await directNote({ to: p.card, from: await fromMe(), kind, session: p.session, sdp, group: via.group ?? '', now: now() }));
    if (via.link) {
      const { url } = await inviteLink(base || location.href, { kind, session: p.session, sdp, from: { label: A.person?.label ?? '' } });
      if (kind === 'bye') return null;
      const text = kind === 'offer' ? `Sign · direkt: ${url}` : url;
      try { await navigator.clipboard?.writeText(text); } catch { /* not allowed here */ }
      try { if (navigator.share) await navigator.share({ text }); else say('Link kopiert'); } catch { say('Link kopiert'); }
      return url;
    }
    if (kind === 'bye') return null;
    throw new Error('no way to reach her: no shared tide, no connection to pass it through');
  }

  // ---------- asking, answering, ending ----------
  /** Call someone of a group. card: her hello { id, viewKnot, key, label, person } · via: { group, read: [stores], write: store } */
  async function call(card, via = {}, { relay = null, quiet = false } = {}) {
    if (!card?.id || card.id === me()) return null;
    const had = peers.get(card.id);
    if (had && had.state !== 'gone') return had;
    const p = { id: card.id, card, label: card.person?.label ?? card.label ?? '?', person: card.person ?? null, group: via.group ?? '', via: relay ? { relay } : via, session: rnd(), state: 'calling', words: [], at: now() };
    peers.set(p.id, p); sessions.set(p.session, p.id);
    const pc = connection(p);
    channel(p, pc.createDataChannel('sign', { ordered: true }));
    await pc.setLocalDescription(await pc.createOffer());
    await gathered(pc);
    await deliver(p, 'offer', pc.localDescription.sdp).catch((err) => { say(`${p.label}: nicht erreichbar`); console.warn('direct', err); gone(p, false); });
    if (!quiet) navigator.vibrate?.(10);
    watchFast();
    paint();
    return p;
  }
  /** Someone without a shared sharing point: a link to send through any app (the system share sheet). */
  async function invite(label = '') {
    const id = `link:${rnd()}`;
    const p = { id, label: label || '?', via: { link: true }, session: rnd(), state: 'calling', words: [], at: now(), link: true };
    peers.set(id, p); sessions.set(p.session, id);
    const pc = connection(p);
    channel(p, pc.createDataChannel('sign', { ordered: true }));
    await pc.setLocalDescription(await pc.createOffer());
    await gathered(pc);
    await deliver(p, 'offer', pc.localDescription.sdp);
    paint();
    return p;
  }
  /** A call came in (a note, a relay or a link): her bubble breathes until yes or no. */
  function ringing(n, via) {
    const id = n.from.device?.id ?? `link:${n.session}`;
    const had = peers.get(id);
    if (had && (had.state === 'open' || had.state === 'ringing')) return had;
    if (had && had.state === 'calling') { // both called at once: the smaller id's offer counts
      if (offersTo(me(), id)) return had;
      had.pc?.close(); sessions.delete(had.session);
    }
    const p = { id, label: n.from.person?.label || n.from.label || '?', person: n.from.person ?? null, card: via.card ?? null, group: n.group ?? via.group ?? '', via, session: n.session, offer: n.sdp, state: 'ringing', words: [], at: now(), link: Boolean(via.link) };
    peers.set(id, p); sessions.set(p.session, id);
    navigator.vibrate?.([20, 60, 20]);
    paint();
    return p;
  }
  /** Yes to a call. */
  async function accept(id) {
    const p = peers.get(id);
    if (!p || p.state !== 'ringing') return null;
    p.state = 'joining';
    if (p.pipe) { channel(p, p.pipe); await p.pipe.accept(); paint(); return p; } // nearby: no offer, the pipe is there already
    const pc = connection(p);
    await pc.setRemoteDescription({ type: 'offer', sdp: p.offer });
    await pc.setLocalDescription(await pc.createAnswer());
    await gathered(pc);
    await deliver(p, 'answer', pc.localDescription.sdp).catch(() => gone(p, false));
    paint();
    return p;
  }
  /** No, or gone: for both. */
  async function end(id) {
    const p = peers.get(id);
    if (!p) return;
    if (p.state === 'open') send(p, { t: 'bye' });
    else if (p.pipe) await p.pipe.close();
    else if (p.state === 'near') hidden.add(p.tag); // found nearby, wiped away: not shown again while the app runs
    else if (p.state === 'ringing' || p.state === 'calling') await deliver(p, 'bye').catch(() => {});
    gone(p, true);
  }
  function gone(p, mine) {
    if (!peers.has(p.id) || p.state === 'gone') return;
    const was = p.state;
    p.state = 'gone';
    try { p.pc?.close(); } catch { /* closed */ }
    p.pipe?.close().catch(() => {});
    clearTimeout(p.rtcTimer); p.media?.stop();
    if (p.tag && was !== 'near') setTimeout(() => near()?.shown?.(), 0); // still nearby: her faint bubble again
    if (p.sink) { frames?.remove(p.sink); if (frames && !frames.size()) { frames.stop(); frames = null; } }
    peers.delete(p.id); sessions.delete(p.session);
    if (duneTo.delete(p.id) | duneWaits.delete(p.id)) watching(); // the moment is over: my dune stops going to her (08.12.)
    if (p.dune) onChange(); // her card leaves my map
    if (big === p.id) big = null;
    if (!mine) navigator.vibrate?.(10);
    paint();
  }
  /** An answer to one of my calls: the connection comes up. */
  async function answered(n) {
    const p = peers.get(sessions.get(n.session));
    if (!p || p.state !== 'calling' || !p.pc) return;
    p.state = 'joining';
    await p.pc.setRemoteDescription({ type: 'answer', sdp: n.sdp }).catch(() => gone(p, false));
    paint();
  }

  // ---------- what comes through ----------
  async function received(p, m) {
    if (m.t === 'hi') {
      p.label = m.person?.label || p.label; p.person = m.person ?? p.person;
      for (const other of m.peers ?? []) if (other !== me() && !peers.has(other) && offersTo(me(), other)) await call({ id: other, label: '' }, {}, { relay: p.id, quiet: true }); // a mesh: whoever she is connected to, I connect to too
      return paint();
    }
    if (m.t === 'seen') { // a sign her phone recognised (swell-words.js): its surest word, dashed in her big picture
      const w = [].concat(m.words ?? [])[0];
      if (w) p.signed = [...(p.signed ?? []).filter((x) => now() - x.at < limit('swell.shown')), { word: String(w.word ?? w), step: Number(w.step) || 3, at: now() }].slice(-limit('swell.chips'));
      return paint();
    }
    if (m.t === 'words') { p.words = [...p.words, ...String(m.text ?? '').split(/\s+/).filter(Boolean)].slice(-6); navigator.vibrate?.(5); return paint(); }
    if (m.t === 'bye') return gone(p, false);
    if (m.t === 'dune') { const lat = Number(m.lat), lon = Number(m.lon); if (Math.abs(lat) <= 90 && Math.abs(lon) <= 180) { p.dune = { lat, lon, at: now() }; onChange(); } return paint(); } // her dune in the moment (08.12.): in memory, on my map
    if (m.t === 'dune-off') { delete p.dune; onChange(); return paint(); }
    if (m.t === 'rtc' && p.pipe) return rtcOver(p, m);
    if (m.t === 'relay') {
      if (m.to !== me()) { const next = peers.get(m.to); if (next?.state === 'open') send(next, { ...m, note: { ...m.note, from: { ...m.note.from, device: { ...m.note.from.device, id: m.note.from.device?.id ?? p.id } } } }); return null; } // passed on to the one it is for
      const n = m.note;
      if (n.kind === 'offer') { const q = ringing(n, { relay: p.id, group: p.group }); return accept(q.id); } // brought by someone in my connection: she is in it already
      if (n.kind === 'answer') return answered(n);
      if (n.kind === 'bye') { const q = peers.get(n.from.device?.id); if (q) gone(q, false); }
      return null;
    }
    if (m.t === 'grant') { await A.engine?.keepGrant?.({ group: p.group, chain: m.chain, from: { person: p.person ?? { label: p.label }, device: { id: p.id } } }); return say(`${p.label}: ${m.label || 'Ordner'} lesbar`); }
    if (m.t === 'files') {
      let wrote = 0;
      for (const f of m.files) { try { await A.store.write(f.path, f.bytes); wrote++; } catch { /* already here */ } }
      if (m.bad.length) say(`${p.label}: ${m.bad.length} Datei(en) beschädigt angekommen, nicht übernommen`);
      if (wrote) { A.reindex?.(); say(`${m.what === 'line' ? 'line' : 'Take'} von ${p.label}${m.label ? ` · ${m.label}` : ''}`); navigator.vibrate?.(15); }
    }
    return null;
  }

  /** Words I wrote, to everyone in the connection. */
  function words(list) {
    const text = [].concat(list).filter(Boolean).join(' ');
    if (!text) return 0;
    let n = 0;
    for (const p of open()) n += send(p, { t: 'words', text, at: now() }) ? 1 : 0;
    return n;
  }
  /** A sign my phone recognised (swell-words.js), to everyone in the connection (01.12.): [{ word, step }], surest first → how many got it. */
  function signed(list) {
    const ws = [].concat(list ?? []).filter((w) => w?.word).slice(0, 3).map((w) => ({ word: w.word, step: w.step }));
    if (!ws.length) return 0;
    let n = 0;
    for (const p of open()) n += send(p, { t: 'seen', words: ws, at: now() }) ? 1 : 0;
    return n;
  }
  /** A take or a line to her (or to everyone): every wavelet of its chain as it lies. → how many wavelets */
  async function sendChain(id, chainPath, { label = '' } = {}) {
    const to = id ? [peers.get(id)].filter((p) => p?.state === 'open') : open();
    if (!to.length || !chainPath) return 0;
    const { paths, line } = await chainWavelets(A.store, chainPath), what = line ? 'line' : 'take';
    const wavelets = [];
    for (const path of paths) wavelets.push({ path, bytes: await A.store.read(path) });
    for (const p of to) {
      p.sending = true; paint();
      for await (const m of waveletsOut({ id: rnd(), what, label, files: wavelets })) { await drained(p.ch); if (!send(p, m)) break; }
      p.sending = false; paint();
    }
    return wavelets.length;
  }
  /** A grant chain (8-join/give.js alwaysFor) to her. */
  const sendGrant = (id, chain, label = '') => { const p = peers.get(id); return p?.state === 'open' ? send(p, { t: 'grant', chain: typeof chain === 'string' ? chain : JSON.stringify(chain), label }) : false; };

  // ---------- looking for calls ----------
  async function poll() {
    const k = await keys().catch(() => null);
    if (!k) return 0;
    let n = 0;
    for (const tide of tides()) {
      const found = await notesFor(tide.read ?? [], { device: me(), viewKnotPrivate: k.viewKnot.privateKey, seen, now: now() }).catch(() => []);
      for (const note of found) {
        const card = tide.card?.(note.from.device.id) ?? null;
        if (card && card.key !== note.from.device.key) continue; // the group knows this id by another key
        n++;
        if (note.kind === 'offer') ringing(note, { group: tide.group, write: tide.write, read: tide.read, card: { id: note.from.device.id, key: note.from.device.key, label: note.from.person?.label, ...(card ?? {}), viewKnot: card?.viewKnot ?? note.from.viewKnot } });
        else if (note.kind === 'answer') await answered(note);
        else { const p = peers.get(note.from.device.id); if (p && p.session === note.session) gone(p, false); }
      }
    }
    if (![...peers.values()].some((p) => p.state === 'calling' || p.state === 'joining')) { clearInterval(waitTimer); waitTimer = null; }
    return n;
  }
  function watch() { clearInterval(timer); timer = setInterval(() => poll().catch(() => {}), LOOK_MS); }
  function watchFast() { if (!waitTimer) waitTimer = setInterval(() => poll().catch(() => {}), WAIT_LOOK_MS); setTimeout(() => { clearInterval(waitTimer); waitTimer = null; }, EXPIRE_MS); }

  /** A link that asks (opened, or pasted): her bubble rings. */
  async function fromLink(text) {
    const n = await fromInvite(text);
    if (!n) return null;
    if (n.kind === 'answer') { const p = peers.get(sessions.get(n.session)); if (p) await answered(n); return p ?? null; }
    return ringing({ ...n, from: { label: n.from?.label ?? '?' } }, { link: true });
  }
  /** Her bubble tapped while my link waits for her answer: the answer from the clipboard. */
  async function answerFromClipboard(p) {
    const text = await navigator.clipboard?.readText?.().catch(() => '') ?? '';
    const n = await fromInvite(text);
    if (n?.kind === 'answer' && n.session === p.session) return answered(n);
    say('Antwort-Link kopieren, dann hier tippen');
    return null;
  }

  // ---------- on the screen ----------
  /** How her bubble looks, in the swarm's own signs (swarm-view.js, look.css .sw): found or asked by me = waiting, dashed
   *  (asked: the edge of something being sent) · she asks = something of hers waits for me, the blue dashed ring, breathing ·
   *  connected = a bubble within · wavelets going = the edge of something being sent. */
  const look = (p) => (p.state === 'near' ? 'sw waits' : p.state === 'calling' || p.state === 'joining' ? 'sw waits sending' : p.state === 'ringing' ? 'sw brings breathe' : `sw${p.sending ? ' sending' : ''}`);
  function paint() {
    change();
    const el = root();
    if (!el) return;
    const list = [...peers.values()].sort((a, b) => a.at - b.at), L = A.L, k = L?.k ?? 1;
    el.hidden = !list.length;
    const keep = new Set(list.map((p) => p.id));
    for (const node of [...el.children]) if (!keep.has(node.dataset.id)) node.remove();
    const size = Math.round(50 * k), gap = Math.round(24 * k); // down the left edge (30.11.): the button and the middle stay free
    list.forEach((p, i) => {
      let node = el.querySelector(`[data-id="${CSS.escape(p.id)}"]`);
      if (!node) {
        node = document.createElement('div'); node.className = 'dp'; node.dataset.id = p.id;
        node.innerHTML = '<div class="dp-face sw"><video autoplay playsinline></video><b></b></div><span class="dp-name"></span><div class="dp-words"></div><div class="dp-signed"></div>';
        el.appendChild(node);
      }
      const shows = Boolean(p.remote?.getVideoTracks().length);
      node.className = `dp ${p.state}${big === p.id ? ' big' : ''}${p.link ? ' link' : ''}${shows ? ' shows' : ''}`;
      const face = node.querySelector('.dp-face'), v = node.querySelector('video');
      face.className = `dp-face ${look(p)}`; // the same bubble as in a swarm (swarm-view.js), so a someone looks the same everywhere
      face.dataset.role = `direct:${p.id}`;
      if (big === p.id && L) { Object.assign(node.style, { left: `${L.cx - L.rx}px`, top: `${L.cy - L.ry}px`, width: `${2 * L.rx}px` }); node.style.setProperty('--s', `${2 * L.ry}px`); }
      else { Object.assign(node.style, { left: '6px', top: `${i * (size + gap)}px`, width: `${size}px` }); node.style.setProperty('--s', `${size}px`); }
      if (v.srcObject !== (p.remote ?? null)) { v.srcObject = p.remote ?? null; v.play?.().catch(() => {}); }
      v.muted = false;
      node.querySelector('b').textContent = shows ? '' : short(p.label || '?', size / 2);
      node.querySelector('.dp-name').textContent = p.label;
      const ws = node.querySelector('.dp-words'), html = p.words.slice(-3).map((w, j) => `<span class="chip next" data-role="dword:${esc(p.id)}:${p.words.length - Math.min(3, p.words.length) + j}">${esc(w)}</span>`).join('');
      if (ws.dataset.html !== html) { ws.innerHTML = html; ws.dataset.html = html; }
      const sg = node.querySelector('.dp-signed'), swell = (p.signed ?? []).map((w, j) => ({ ...w, j })).filter((w) => now() - w.at < limit('swell.shown')).slice(-limit('swell.chips'));
      const sh = swell.map((w) => `<span class="chip next model s${w.step}" data-role="dsign:${esc(p.id)}:${w.j}">${esc(w.word)}</span>`).join('');
      if (sg.dataset.html !== sh) { sg.innerHTML = sh; sg.dataset.html = sh; }
      if (swell.length && !p.signedTimer) p.signedTimer = setTimeout(() => { p.signedTimer = null; paint(); }, limit('swell.shown') + 50);
    });
  }
  /** A touch on a bubble or one of its words (gestures-take.js passes everything with role direct:, dword: or dsign:). */
  function gesture(ev) {
    const r = ev.role ?? '';
    if (r.startsWith('dword:') || r.startsWith('dsign:')) {
      if (ev.type !== 'tap') return null;
      const [, kind, id, j] = /^d(word|sign):(.+):(\d+)$/.exec(r) ?? [];
      const w = kind === 'sign' ? peers.get(id)?.signed?.[Number(j)]?.word : peers.get(id)?.words[Number(j)];
      if (!w) return null;
      navigator.vibrate?.(6);
      return A.dispatch({ type: 'context', text: [A.st.context, `(${w})`].filter(Boolean).join(' ') }); // her word into my context
    }
    const p = peers.get(r.slice(7));
    if (!p) return null;
    if (ev.type === 'swipe' && !ev.held && (ev.dir === 'down' || ev.dir === 'down-out')) return end(p.id); // a hold opened who is here: its lift, drawn down or not, never ends the call (17.12.: a held move ends as a swipe now, swipe.js)
    if (ev.type === 'hold') { navigator.vibrate?.(8); return A.engine?.openNear?.() ?? null; } // held: everyone who is here, in the view of wer (as a group held on the map opens its swarm there)
    if (ev.type !== 'tap') return null;
    if (p.state === 'near') { navigator.vibrate?.(10); return near()?.connect(p.tag); }
    if (p.state === 'ringing') return accept(p.id);
    if (p.state === 'calling' && p.link) return answerFromClipboard(p);
    if (p.state === 'open') { big = big === p.id ? null : p.id; navigator.vibrate?.(6); return paint(); }
    return null;
  }

  // ---------- picture and sound for someone reached through a pipe ----------
  /** The pipe is open. In the same network (how 'lan'): WebRTC, agreed through the pipe – the smaller id offers; when it
   *  does not stand after RTC_OVER_MS, or the phones only have their own link (Wi-Fi Aware): packed pieces through the pipe. */
  function nearMedia(p) {
    if (p.how === 'ble') return null; // Bluetooth carries ≈ 0.2–1 Mbit/s: words and takes, no picture or sound
    takes().then((t) => { if (p.state === 'open') send(p, { t: 'rtc', kind: 'takes', ...t }); }); // what I can unpack: she packs what I can show (an iPhone: H.264, no sound)
    if (p.how !== 'lan' || !rtc) { p.useFrames = true; return framesTo(p); }
    if (offersTo(me(), p.id)) rtcOver(p, null).catch((err) => { console.warn('direct', err); framesInstead(p, true); });
    return null;
  }
  async function rtcOver(p, m) {
    if (m?.kind === 'takes') { p.takes = { video: Array.isArray(m.video) ? m.video : [], audio: Array.isArray(m.audio) ? m.audio : m.audio ? ['opus'] : [] }; if (p.sink) { frames?.remove(p.sink); p.sink = null; } return framesTo(p); }
    if (m?.kind === 'frames') return framesInstead(p, false);
    if (m?.kind === 'answer') return p.pc?.setRemoteDescription({ type: 'answer', sdp: m.sdp }).catch(() => framesInstead(p, true));
    const pc = connection(p, []); // host addresses only: nothing outside is asked
    if (!m) for (const kind of ['audio', 'video']) if (!pc.getSenders().some((x) => x.track?.kind === kind)) pc.addTransceiver(kind, { direction: 'recvonly' }); // so her picture comes even when I send none
    if (m) await pc.setRemoteDescription({ type: 'offer', sdp: m.sdp });
    await pc.setLocalDescription(m ? await pc.createAnswer() : await pc.createOffer());
    await gathered(pc);
    send(p, { t: 'rtc', kind: m ? 'answer' : 'offer', sdp: pc.localDescription.sdp });
    clearTimeout(p.rtcTimer);
    p.rtcTimer = setTimeout(() => { if (p.pc === pc && pc.connectionState !== 'connected') framesInstead(p, true); }, RTC_OVER_MS);
    return null;
  }
  /** WebRTC did not stand: both go on with pieces through the pipe. */
  function framesInstead(p, tell) {
    clearTimeout(p.rtcTimer);
    const pc = p.pc; p.pc = null;
    try { pc?.close(); } catch { /* closed */ }
    if (p.state !== 'open') return;
    if (tell) send(p, { t: 'rtc', kind: 'frames' });
    p.useFrames = true;
    framesTo(p);
  }
  function framesTo(p) {
    const s = local();
    if (!s || !canSend() || p.sink || !p.useFrames || !p.takes || (!p.takes.video.length && !p.takes.audio.length)) return; // she said what she can unpack, and it is something
    if (frames && frames.stream !== s) { const old = frames.sinks(); frames.stop(); frames = mediaOut(s); old.forEach((x) => frames.add(x)); } // the camera was changed since
    frames ??= mediaOut(s);
    p.sink = { send: (b) => p.pipe.sendMedia(b), busy: () => p.pipe.queued > HIGH, codecs: p.takes.video, sounds: p.takes.audio, video: p.takes.video.length > 0 && A.st?.strands?.v !== false && open().filter((x) => x !== p && x.sink?.video).length < VIDEO_PEERS, audio: p.takes.audio.length > 0 && A.st?.strands?.a !== false };
    frames.add(p.sink);
  }

  // ---------- nearby, without a net (near.js) ----------
  /** Who is nearby now: [{ tag, label, via }] – a faint bubble each, until tapped (= connect) or wiped away. */
  function nearby(found) {
    const tags = new Set(found.map((f) => f.tag));
    for (const p of [...peers.values()]) if (p.state === 'near' && !tags.has(p.tag)) { peers.delete(p.id); }
    const busy = new Set([...peers.values()].map((p) => p.card?.tag ?? p.tag).filter(Boolean));
    for (const f of found) {
      if (hidden.has(f.tag) || busy.has(f.tag)) continue;
      peers.set(`near:${f.tag}`, { id: `near:${f.tag}`, tag: f.tag, label: f.label || '?', via: { near: true }, state: 'near', words: [], at: now(), how: f.via });
    }
    paint();
  }
  /** A pipe stands (its hi checked): asked = she wants to connect (her bubble rings, or yes at once when auto, e.g. after a touch). */
  function attach(pipe, { asked = false, auto = false, how = 'aware' } = {}) {
    const c = pipe.nearcard, id = c.device, now0 = peers.get(id);
    if (now0?.pipe && now0.state === 'open' && now0.how === 'ble' && how !== 'ble') return faster(now0, pipe, how, asked); // her hotspot stands now: the fast link takes over from Bluetooth
    if (now0?.pipe && now0.how !== 'ble' && how === 'ble') { pipe.close().catch(() => {}); return now0; } // Bluetooth while a faster link stands: not needed
    if (id === me() || peers.get(id)?.state === 'open') { pipe.close().catch(() => {}); return null; } // already connected (WebRTC): one way is enough
    const had = peers.get(id), starter = (x) => (x.asked ? x.herTag : x.myTag);
    if (had?.pipe && starter(had.pipe) < starter(pipe)) { pipe.close().catch(() => {}); return had; } // both reached out at once (a touch reads both ways): the pipe started by the smaller tag stays, on both sides
    if (had) gone(had, true);
    peers.delete(`near:${c.tag}`);
    const p = { id, card: c, tag: c.tag, label: c.person?.label || c.label || '?', person: c.person ?? null, group: '', via: { near: true }, session: rnd(), state: asked ? 'ringing' : 'calling', words: [], at: now(), pipe, how };
    peers.set(id, p); sessions.set(p.session, id);
    pipe.addEventListener('close', () => { if (peers.get(id) === p && p.pipe === pipe) gone(p, false); }); // she took it back, or the link broke – also while it rings
    if (!asked) channel(p, pipe); // opens on her yes
    else if (auto) accept(id);
    else navigator.vibrate?.([20, 60, 20]);
    paint();
    return p;
  }

  /** The Bluetooth link stood, now a fast one (her hotspot): words, takes, picture and sound go there from now on. Both
   *  sides already said yes: the new pipe opens without asking. The old link is let go after OLD_MS, so that her side,
   *  which may take the new one a moment later, does not see it end while she still uses it. */
  function faster(p, pipe, how, asked) {
    const old = p.pipe;
    p.pipe = pipe; p.how = how; p.state = 'joining';
    if (p.sink) { frames?.remove(p.sink); p.sink = null; }
    p.media?.stop(); p.media = null; p.remote = null; p.useFrames = false; p.takes = null;
    old.onclose = null; old.onmessage = null; old.onmedia = null; old.onopen = null;
    setTimeout(() => old.close().catch(() => {}), OLD_MS);
    pipe.addEventListener('close', () => { if (peers.get(p.id) === p && p.pipe === pipe) gone(p, false); });
    channel(p, pipe);
    if (asked) pipe.accept();
    navigator.vibrate?.(10); paint();
    return p;
  }

  /** The app drew anew (app.js paint): her big picture lies over the take window, so it moves with it; under the view of wer the bubbles do not show. */
  let laid = '';
  function layout() {
    root()?.classList.toggle('under', Boolean(A.st?.share)); // the view of wer is open: there they are a swarm (share-near.js), not also bubbles over it
    const L = A.L; if (!big || !L) return;
    const at = `${L.cx} ${L.cy} ${L.rx} ${L.ry}`; if (at !== laid) { laid = at; paint(); }
  }

  watch();
  return { call, invite, accept, end, words, signed, sendChain, sendGrant, poll, paint, layout, gesture, fromLink, nearby, attach, peers: () => [...peers.values()], open: () => open().map((p) => p.id), has: (id) => peers.get(id)?.state === 'open', watch, shareDune, duneTo: () => new Set([...duneTo, ...duneWaits]), dunes };
}
