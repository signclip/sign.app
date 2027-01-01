// open-ask.js — what this phone asks when Sign opens (09.12., user: „Ich kann frei einstellen was gefragt werden soll“ ·
//            „wir keine Einstellungen haben · In ui iwie smooth über Gesten“ · „Gerät oder Gesten (zuerst
//            Gesichtserkennung lokal, als Begriffe tippen) wissen (selber wie für markknot?) jedes Mal wenn gesperrt oder zu“).
//
// Purpose:   three asks, each on or off, freely together:
//              device     the phone's own lock: a passkey asked with finger, face or code (passkey.js); where this app
//                         cannot ask one (the APK's WebView today) it is said once and skipped
//              gestures   my face seen in the live picture, near the face kept when it was turned on (face-api, local,
//                         distance < LIKENESS.same = 0.45), and the words of my password gestures typed
//              thoughts  my thoughts – the same as for the mark knot (8-join/signers.js cleanThoughts)
//            Asked every time Sign opens, every time it goes away (another app, the screen locked: the page hidden) and
//            when I close it (↓ on my own circle, the chip „zu“). A tap on the veil asks. Until all asks that are on are
//            passed, the window lies under a warm veil: the live picture warm and blurred, nothing else to touch. Passed = the
//            veil melts (≈ 300 ms) and the take is ready – the camera opened underneath meanwhile.
//            Nothing of what I type is kept: only a check value (PBKDF2-SHA-256, 200,000 rounds, salted with this
//            device) in the keychain; the face as its 128 numbers. Turning an ask off asks it first.
// In / out:  openAsk({ keychain, device, say, note, askText, faceNow, passkey, doc, now }) →
//              { kinds(), turn(kind) → on, lock(), open() → true when passed, locked }
//            askText({ ask, again, differ, twice }) → string | null (9-ui/thoughts-ask.js) · faceNow() → Float32Array
//            of the one face in the live picture, or null · passkey: { ready(), make() → id, ask(id) → true }
// Depends:   Web Crypto, 6-compute/likeness.js (SAME), 8-join/signers.js (cleanThoughts)
// Test:      tests/open-ask.test.mjs (stand-ins for the keychain, the field, the face and the passkey)
// Limits:    PBKDF2 ≈ 0.3 s a check on a phone · 5 wrong answers in a row → a wait of 30 s, doubled each time up to
//            16 min · a face seen by the camera can be a photo: gestures are a pair with the typed words, and the
//            chips let gestures be on only beside device or thoughts.

import { LIKENESS } from '../6-compute/likeness.js';
import { cleanThoughts } from '../8-join/signers.js';
import { has } from '../1-model/has.js';

export const KINDS = Object.freeze(['device', 'gestures', 'thoughts']);
const CHOICE = 'open.ask', ROUNDS = 200_000, enc = new TextEncoder();
const subtle = () => globalThis.crypto.subtle;
const hex = (b) => Array.from(new Uint8Array(b), (x) => x.toString(16).padStart(2, '0')).join('');
const cleanTerms = (t) => cleanThoughts(t).toLowerCase().split(/[\s,;·]+/).filter(Boolean).sort().join(' '); // the words of my gestures, in any order

/** The check value of a typed answer: PBKDF2-SHA-256 salted with the kind and this device. */
export async function checkValue(kind, text, device, rounds = ROUNDS) {
  const base = await subtle().importKey('raw', enc.encode(text), 'PBKDF2', false, ['deriveBits']);
  return hex(await subtle().deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: enc.encode(`sign open ${kind} ${device}`), iterations: rounds }, base, 256));
}
const dist = (a, b) => Math.sqrt(a.reduce((s, x, i) => s + (x - b[i]) ** 2, 0));

export function openAsk({ keychain, device, say = (k) => k, note = null, askText, faceNow = async () => null, passkey = null, doc = globalThis.document, now = () => Date.now(), rounds = ROUNDS }) {
  let wrong = 0, waitUntil = 0, veil = null, asking = false;
  const tell = (k) => { const x = say(k); if (veil) veil.dataset.say = x; else note?.(x); return x; }; // shown on the veil itself: the rest lies blurred beneath
  const choice = async () => { try { return { device: false, gestures: false, thoughts: false, ...JSON.parse((await keychain.get(CHOICE)) ?? '{}') }; } catch { return { device: false, gestures: false, thoughts: false }; } };
  const value = (kind, text) => checkValue(kind, text, device, rounds);

  /** Ask one kind; true when passed. */
  async function askOne(kind) {
    if (now() < waitUntil) { tell('open.wait'); return false; }
    let ok = false;
    if (kind === 'device') {
      const id = await keychain.get('open.passkey');
      if (!passkey || !(await passkey.ready?.()) || !id) { tell('open.noDevice'); return true; } // this app cannot ask the phone here: said, skipped
      ok = Boolean(await passkey.ask(id).catch(() => false));
    }
    if (kind === 'thoughts') {
      const t = await askText({ ask: say('open.thoughts') });
      ok = t != null && (await value('thoughts', cleanThoughts(t))) === (await keychain.get('open.thoughts'));
    }
    if (kind === 'gestures' && !has('models')) { tell('open.noFaceHere'); return true; } // 28.12.: this app knows no face: said, skipped like the device above – gestures are on only beside device or thoughts, and those are asked
    if (kind === 'gestures') {
      const kept = JSON.parse((await keychain.get('open.face')) ?? 'null'), seen = await faceNow();
      if (!seen) { tell('open.noFace'); return false; }
      if (!kept || dist(Array.from(seen), kept) >= LIKENESS.same) ok = false;
      else { const t = await askText({ ask: say('open.terms') }); ok = t != null && (await value('terms', cleanTerms(t))) === (await keychain.get('open.terms')); }
    }
    if (ok) wrong = 0;
    else if (++wrong >= 5) { waitUntil = now() + Math.min(16 * 60_000, 30_000 * 2 ** (wrong - 5)); tell('open.wait'); }
    else tell('open.wrong');
    return ok;
  }

  /** Turn one on (set up now) or off (asked first). → on afterwards */
  async function turn(kind) {
    asking = true;
    try { return await turning(kind); } finally { asking = false; }
  }
  async function turning(kind) {
    const c = await choice();
    if (kind === 'gestures' && !has('models')) { tell('open.noFaceHere'); return c.gestures; } // 28.12.: neither on nor off by an app that knows no face – off would need no face at all
    if (c[kind]) {
      if (!(await askOne(kind))) return true;
      c[kind] = false;
      if (kind === 'gestures' || (!c.device && !c.thoughts)) c.gestures = false; // gestures only beside device or thoughts
      await keychain.set(CHOICE, JSON.stringify(c));
      return false;
    }
    if (kind === 'gestures' && !c.device && !c.thoughts) { tell('open.gesturesPair'); return false; }
    if (kind === 'thoughts') {
      const t = await askText({ ask: say('open.thoughts'), again: say('thoughts.again'), differ: say('thoughts.differ'), twice: true });
      if (t == null) return false;
      await keychain.set('open.thoughts', await value('thoughts', cleanThoughts(t)));
    }
    if (kind === 'gestures') {
      const seen = await faceNow();
      if (!seen) { tell('open.noFace'); return false; }
      const t = await askText({ ask: say('open.terms'), again: say('thoughts.again'), differ: say('thoughts.differ'), twice: true });
      if (t == null) return false;
      await keychain.set('open.face', JSON.stringify(Array.from(seen, (x) => Math.round(x * 1e4) / 1e4)));
      await keychain.set('open.terms', await value('terms', cleanTerms(t)));
    }
    if (kind === 'device') {
      if (!passkey || !(await passkey.ready?.())) { tell('open.noDevice'); return false; }
      const id = await passkey.make().catch(() => null);
      if (!id) return false;
      await keychain.set('open.passkey', id);
    }
    c[kind] = true;
    await keychain.set(CHOICE, JSON.stringify(c));
    return true;
  }

  function showVeil(on) {
    if (!doc?.body) return;
    if (on && !veil) {
      veil = doc.createElement('div');
      veil.className = 'open-veil';
      veil.addEventListener('pointerdown', (e) => { e.stopPropagation(); e.preventDefault(); open(); }, true);
      doc.body.append(veil);
    } else if (!on && veil) {
      const v = veil; veil = null;
      v.classList.add('melt'); setTimeout(() => v.remove(), 320);
    }
  }

  let locked = false, opening = null;
  /** Close now (the chip „zu“, and every start): a warm veil over the window until open() passes. */
  async function lock() {
    const c = await choice();
    if (!KINDS.some((k) => c[k])) return false;
    locked = true; showVeil(true);
    return true;
  }
  /** Every ask that is on, one after another; passed = the veil melts. → true when open */
  function open() {
    if (!locked) return Promise.resolve(true);
    opening ??= (async () => {
      try {
        asking = true;
        const c = await choice();
        for (const k of KINDS) if (c[k] && !(await askOne(k))) return false;
        locked = false; showVeil(false);
        return true;
      } finally { opening = null; asking = false; }
    })();
    return opening;
  }

  return { kinds: choice, turn, lock, open, get locked() { return locked; }, get asking() { return asking; } };
}

/**
 * The chips by my own circle (09.12.): held and let go there, they appear above it – device · gestures · thoughts, lit
 * when on, a tap turns one; „zu“ closes Sign now. Tapping beside them lets them go. at: { x, y } of my circle.
 * more (01.01.): what else is mine alone, before them: [{ label, go }] – a tap closes the chips and opens it.
 */
export function openChips(ask, { at, say = (k) => k, more = [], doc = globalThis.document }) {
  if (!doc?.body) return null;
  const bar = doc.createElement('div');
  bar.className = 'open-chips';
  bar.style.top = `${Math.round(at.y)}px`;
  const close = () => { bar.remove(); doc.removeEventListener('pointerdown', beside, true); };
  const beside = (e) => { if (!bar.contains(e.target)) close(); };
  /** Whole in the window (01.01.): my circle stands at its left edge – the first chip lay outside it. */
  const inside = () => { const half = (bar.offsetWidth ?? 0) / 2 + 8, wide = globalThis.innerWidth ?? 2 * half; bar.style.left = `${Math.round(Math.max(half, Math.min(wide - half, at.x)))}px`; };
  const paint = async () => {
    const c = await ask.kinds();
    bar.replaceChildren(...more.map((m) => {
      const b = doc.createElement('button');
      b.type = 'button'; b.className = 'chip'; b.textContent = m.label;
      b.addEventListener('click', () => { close(); return m.go(); });
      return b;
    }), ...[...KINDS, 'close'].map((k) => {
      const b = doc.createElement('button');
      b.type = 'button'; b.className = `chip${c[k] ? ' on' : ''}`; b.textContent = say(`open.${k}Chip`);
      b.addEventListener('click', async () => {
        if (k === 'close') { close(); return ask.lock(); } // the veil falls; a tap on it asks
        await ask.turn(k); paint();
      });
      return b;
    }));
    inside();
  };
  paint();
  doc.body.append(bar);
  setTimeout(() => doc.addEventListener('pointerdown', beside, true), 0);
  return { close };
}

/** The device ask over passkey.js: a passkey of this web address, asked with finger, face or code. passkeyReady false
 *  (the APK's WebView today) = ready() false, and the chip says so. */
export function passkeyOf(rpId, env = {}) {
  const b64 = (u) => btoa(String.fromCharCode(...u)), unb64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
  const P = () => import('./passkey.js');
  return {
    ready: async () => (await (await P()).passkeyReady()) === true,
    make: async () => b64((await (await P()).newPasskey({ rp: { id: rpId }, ...env })).credential),
    ask: async (id) => Boolean((await (await P()).askPasskey({ rpId, credential: unb64(id), ...env })).secret),
  };
}
