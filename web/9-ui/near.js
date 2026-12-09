// near.js — devices with Sign next to each other, without the internet: found by themselves, held together = connected
//           (30.11., user: „Verbindung ganz ohne Netz“, „per NFC wie bei Apple Kontakte … seamless, nicht einzeln
//           etwas aktivieren“, „Bluetooth discovery sinnvoll?“, „Setze alle vollständig um“).
//
// Purpose:   Only in the app (sign.app: Capacitor plugin "Nearby"); in the browser nothing starts. Runs while the app is
//            in front, nothing to switch on (asked once for the permission). The ways, the best one that is there carries:
//              lan        the same Wi-Fi or one phone's hotspot, no internet needed: found by DNS-SD (Bonjour), a
//                         TCP socket – Android, iPhone, mixed. Picture and sound: WebRTC, agreed through the pipe.
//              p2p        two iPhones with no network at all: Apple's own link between its devices (AWDL), through
//                         the same Bonjour – no pairing sheet. No picture and sound (see near-media.js).
//              aware      two Androids with no network at all: Wi-Fi Aware (Android 8+) opens a socket straight
//                         between them. Picture and sound: packed pieces through the pipe (near-media.js).
//              ble        Bluetooth LE finds (Android and iPhone see each other). Tapped, where the native part can
//                         (caps.link – compiled only): a Bluetooth link at once (L2CAP, ≈ 0.2–1 Mbit/s: words and
//                         takes), and an Android opens its own hotspot for an iPhone, which joins it (by itself in a
//                         signed app, else by hand – it says how); the fast link takes over (direct.js faster):
//                         picture and sound. Where the native part can pair over Wi-Fi Aware (Android 14+ on
//                         hardware that pairs, iPhone with iOS 26 – compiled only, on no phone yet), the tap pairs:
//                         the iPhone shows Apple's sheet and a PIN, the Android asks for it; from then on the
//                         Android finds her by 'aware' and connects with no shared network.
//            Found = her name as a faint bubble at the left edge (direct.js nearby). Tap = the socket; the pipe
//            (1-model/near-wire.js) ambers it end to end, then she is asked (her bubble rings) – yes = connected as
//            over WebRTC: words, takes, lines, grants.
//              iPhone     an iPhone cannot be a nearcard, but it reads one (01.12., user: „aneinanderhalten von iPhone und
//                         Android – Android erstellt automatisch die Verbindung, iPhone wählt sich ein“): when an Android
//                         with Sign comes very close over Bluetooth (rssi ≥ NEAR_RSSI), Apple's NFC sheet opens by
//                         itself; held together, the iPhone reads the Android's nearcard and links at once (Bluetooth,
//                         then the Android's own hotspot, which the iPhone joins) – both open without asking (the
//                         nearcard's once proves the touch). Needs a signed iOS app (NFC reading is an entitlement).
//              touch      two Androids back to back (NFC, ≈ 4 cm): one reads the other's nearcard (#near= link, often
//                         both) – she is kept as a contact and both connect without asking: who read a nearcard proves
//                         it in the pipe's first frame (its once), so no one else nearby can take the touch.
//                         The smaller tag connects at once, the other only if nothing came after TIE_MS (both
//                         connecting at once would close each other's socket). An iPhone reads an Android's nearcard
//                         too (it opens the link: the web app keeps the contact); an iPhone itself cannot be read
//                         (Apple lets no app act as a tag).
//            A device that is connected by WebRTC already is not connected twice.
// In / out:  nearPart(A, { plugin, keys, base, direct }) → { start, stop, pause, connect, fromLink, found, running, reaches }
// Depends:   Capacitor plugin Nearby (sign.app native/android/NearbyPlugin.java, native/ios/nearby); 1-model/near-wire.js;
//            direct.js (nearby, attach); device-keys.js (the mark knot signs the hi)
// Test:      the pipe and the nearcard: tests/near.test.mjs · this file: two pages in Chromium with a plugin made up
//            (see the PR) · on phones: not yet
// Limits:    Wi-Fi Aware: Android 8+ with the hardware (most since 2019), the socket needs Android 10 · reach
//            ≈ 30–50 m, ≈ 100–250 Mbit/s on the air; through the bridge to the native part ≈ 5–10 MB/s (base64) ·
//            Android ↔ iPhone: a shared Wi-Fi or hotspot; with no shared network only paired over Wi-Fi Aware, which
//            no phone has run yet and which only the Android can start · a nearcard read counts as yes for TOUCH_MS = 30 s · in the
//            background nothing is found; an open connection is not closed by the app (how long the system keeps it: to be seen on a phone).

import { tagOf, nearcardLink, fromNearcard, Pipe } from '../1-model/near-wire.js';
import { sign } from '../1-model/crypto.js';

export const TOUCH_MS = 30_000, TIE_MS = 1500, CARRY = ['lan', 'p2p', 'aware'], NEAR_RSSI = -50, READ_GAP_MS = 20_000; // NEAR_RSSI: ≈ ½ m, depends on the phones – to be seen on them
export const GROUP = 'Sign'; // the group of my contacts that nearcards read by touch belong to (a nearcard in no group shows nowhere: share-contacts.js)
const b64 = (bytes) => { let s = ''; for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000)); return btoa(s); };
const unb64 = (text) => Uint8Array.from(atob(text), (c) => c.charCodeAt(0));
const word = () => [...globalThis.crypto.getRandomValues(new Uint8Array(12))].map((b) => b.toString(36).padStart(2, '0')).join('');
const vcard = (c, link) => ['BEGIN:VCARD', 'VERSION:3.0', `FN:${String(c.person?.label || c.label || '?').replace(/[\r\n;]/g, ' ')}`, `URL:${link}`, `NOTE:Sign · ${c.device}`, 'END:VCARD', ''].join('\r\n');
/** The way that carries, of those she was found by: 'lan' before 'p2p' before 'aware'; none = Bluetooth only. */
export const wayOf = (ways) => CARRY.find((w) => ways.has(w)) ?? null;

export function nearPart(A, { plugin = () => globalThis.Capacitor?.Plugins?.Nearby ?? null, keys, base = '', direct = () => A.direct, now = () => Date.now() } = {}) {
  const found = new Map(), pipes = new Map(), touched = new Map(); // found: tag → { label, ways: via → plugin id } · pipes: plugin id → Pipe · touched: tag → { nearcard, at }
  let me = null, myTag = '', once = '', on = false, handles = [], caps = {}, lastRead = -Infinity; // caps: what the native part said it can do (start)
  const say = (t) => A.say?.(t);
  const shown = () => direct()?.nearby([...found.entries()].map(([tag, f]) => ({ tag, label: f.label, via: wayOf(f.ways) ?? 'ble' })));
  const pipeTo = (tag) => [...pipes.values()].find((p) => p.herTag === tag && p.readyState !== 'closed') ?? null;
  const read = (tag) => { const t = touched.get(tag); return t && now() - t.at < TOUCH_MS ? t : null; };

  async function nearcard() {
    const k = await keys();
    myTag = await tagOf(A.device); once = word();
    me = { tag: myTag, device: A.device, key: k.markKnot.public, viewKnot: k.viewKnot.public, label: A.person?.label ?? '', person: { id: A.person?.id ?? null, label: A.person?.label ?? '' } };
    return nearcardLink(base || location.href, { ...me, once }); // once only on the nearcard to touch: who read it can prove it
  }
  const keep = async (c) => { const { once: _, ...plain } = c; try { return (await A.engine?.importContacts?.(vcard(c, await nearcardLink(base || location.href, plain)), { name: GROUP })) ?? 0; } catch { return 0; } };

  /** A socket stands (either side): the hi each way, then she is asked – or it is yes at once when a nearcard was read. */
  function opened({ id, tag, asked, via }) {
    const N = plugin();
    if (!N || pipes.has(id)) return;
    const pipe = new Pipe({ me, myTag, herTag: tag, asked, once, touch: read(tag)?.nearcard.once ?? '', sign: async (t) => sign((await keys()).markKnot.privateKey, t), send: (bytes) => N.send({ id, b64: b64(bytes) }) });
    pipes.set(id, pipe);
    pipe.onhi = () => {
      const mine = read(tag), readHer = Boolean(mine && mine.nearcard.key === pipe.nearcard.key); // the nearcard I read names this key
      if (pipe.touched && !readHer) keep(pipe.nearcard); // she read my nearcard, I did not read hers: her nearcard came with the hi
      direct()?.attach(pipe, { asked, auto: pipe.touched || readHer, how: via ?? String(id).split(':')[0] });
    };
    pipe.addEventListener('close', () => { if (pipes.get(id) === pipe) pipes.delete(id); N.close({ id }).catch(() => {}); });
    pipe.start().catch(() => pipe.close());
  }

  /** After a nearcard was read: connect when a way carries and nothing stands – the smaller tag at once, the other after TIE_MS. */
  function reach(tag) {
    const ways = () => found.get(tag)?.ways ?? new Map();
    const go = () => { if (on && read(tag) && !pipeTo(tag) && (wayOf(ways()) || (caps.link && ways().has('ble')))) connect(tag); }; // no way that carries but Bluetooth: the link, then her hotspot (connect)
    if (myTag < tag || caps.nearcard === false) go(); else setTimeout(go, TIE_MS); // an iPhone cannot be read: she will not reach out too, so no waiting
  }

  /** Her nearcard came by touch (or a #near= link): kept as a contact; in the app, connected when she is in reach. */
  async function fromLink(text) {
    const c = await fromNearcard(text);
    if (!c || c.device === A.device) return null;
    touched.set(c.tag, { nearcard: c, at: now() });
    navigator.vibrate?.(15);
    await keep(c);
    if (plugin() && on) reach(c.tag);
    else say(`${c.person?.label || c.label || '?'}: als Kontakt behalten`);
    return c;
  }

  /** Tap on a bubble found nearby: the socket over the best way that carries. */
  async function connect(tag) {
    const N = plugin(), f = found.get(tag), way = f ? wayOf(f.ways) : null;
    if (!N || !f) return null;
    if (!way) {
      const only = () => say(`${f.label || '?'}: nur über Bluetooth gefunden – für eine Verbindung dasselbe WLAN oder einen Hotspot`);
      if (caps.link && f.ways.has('ble')) return N.link({ id: f.ways.get('ble') }).catch(only); // Android ↔ iPhone: the Bluetooth link at once, then the Android's own hotspot – the fast link takes over (direct.js faster)
      if (!caps.pair) { only(); return null; }
      // Wi-Fi Aware with pairing (Android 14+ ↔ iPhone with iOS 26, compiled only): the iPhone shows Apple's sheet and a PIN, the Android asks for it
      if (globalThis.Capacitor?.getPlatform?.() !== 'ios') say(`${f.label || '?'}: koppeln – auf ihrem iPhone ihre Blase tippen, die PIN von dort hier eingeben`);
      return N.pair({ tag }).catch(only);
    }
    return N.connect({ id: f.ways.get(way) }).catch((err) => say(`${f.label || '?'}: ${err?.message ?? 'nicht erreichbar'}`));
  }

  async function start() {
    const N = plugin();
    if (!N || on) return false;
    on = true;
    const link = await nearcard();
    handles = await Promise.all([
      N.addListener('found', (e) => {
        if (!e?.tag || e.tag === myTag) return;
        const f = found.get(e.tag) ?? { label: '', ways: new Map() };
        for (const [via, id] of f.ways) if (id === e.id && via !== e.via) f.ways.delete(via); // the same socket address, now another way (an iPhone: its own link ↔ the shared Wi-Fi)
        f.ways.set(e.via, e.id); if (e.label) f.label = e.label;
        found.set(e.tag, f); shown();
        if ((CARRY.includes(e.via) || (e.via === 'ble' && caps.link)) && read(e.tag)) reach(e.tag);
        // an iPhone, and an Android with Sign comes very close: Apple's sheet to read her nearcard opens by itself – held together, they connect
        if (caps.read && e.via === 'ble' && e.os === 'android' && (e.rssi ?? -127) >= NEAR_RSSI && !pipeTo(e.tag) && !read(e.tag) && now() - lastRead > READ_GAP_MS) { lastRead = now(); N.read?.().catch(() => {}); }
      }),
      N.addListener('lost', (e) => { for (const [tag, f] of found) { for (const [via, id] of f.ways) if (id === e.id) f.ways.delete(via); if (!f.ways.size) found.delete(tag); } shown(); }),
      N.addListener('open', (e) => opened(e)),
      N.addListener('message', (e) => pipes.get(e.id)?.receive(unb64(e.b64 ?? ''))),
      N.addListener('closed', (e) => { const p = pipes.get(e.id); pipes.delete(e.id); p?.ended(); }),
      N.addListener('touched', (e) => fromLink(e.url)),
      N.addListener('read', () => navigator.vibrate?.(15)),
      N.addListener('problem', (e) => { if (e?.what === 'join' && e.ssid) say(`Für Bild und Ton: in den Einstellungen das WLAN „${e.ssid}“ wählen, Passwort ${e.pass} – dann zurück zu Sign`); else console.warn('nearby', e?.what); }), // the iPhone could not join the Android's hotspot by itself (no entitlement): by hand
    ]);
    caps = (await N.start({ tag: myTag, label: me.label, nearcard: link }).catch((err) => { on = false; console.warn('nearby', err); })) ?? {};
    return on;
  }
  async function stop() {
    const N = plugin();
    on = false;
    for (const h of handles) h?.remove?.();
    handles = [];
    for (const p of pipes.values()) p.ended();
    pipes.clear(); found.clear(); shown();
    await N?.stop?.().catch(() => {});
  }
  /** The app goes to the back: finding stops; while someone is connected everything stays as it is. */
  const pause = () => (pipes.size ? null : stop());

  return { start, stop, pause, connect, fromLink, shown, running: () => on && Boolean(plugin()), reaches: (tag) => Boolean(wayOf(found.get(tag)?.ways ?? new Map())), found: () => [...found.entries()].map(([tag, f]) => ({ tag, label: f.label, ways: [...f.ways.keys()] })) };
}
