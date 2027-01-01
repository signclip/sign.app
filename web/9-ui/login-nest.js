// login-nest.js — the login of an account, shown: its name and its number, a tap copies, a number of my own set in it (01.01., user:
//            „wie sehe ich die Konto Passwort von NeXT Cloud was vergeben wurde“ · „Mach so dass der Mond das Passwort in within
//            sehen kann“ · „dass die next Cloud nur mit Zahlen genutzt wird“). In the look of a nesting, as my thoughts are asked.
//
// Purpose:   one nest for both who see a login: the person her own, the moon that of someone within (share-login.js says what stands in
//            it) – and for the moon that says whose new device stands before it: the accounts as rows, a tap is the choice. It opens with
//            the touch and fills when the Nextcloud has answered.
// In / out:  loginNest({ title, rows, note, chips, field, said, copy, doc }) → { el, fill({ rows, note, chips, field }), close, shown }
//              rows   [{ label, value, shown, go }]  a tap copies value · go: a tap does this instead, and the nest closes · shown: what stands there (groups of four)
//              chips  [{ label, go, page }]       go() → a text = it stands in the chip for a moment (may come later) · page: an
//                     address the chip opens; a link itself, because Safari lets a page open another one only straight out of
//                     the touch, and go() begins in that same touch
//              field  { ask, go, more, wrong, least, set }  digits alone, seen while they are typed; more(n) = what stands over it while n are missing;
//                     wrong(number) → a text = not this one · set(number) → '' = done · else why not
//              shown  false once it was closed: what comes later fills nothing
// Depends:   look.css (.thoughts-ask .k-nest.login), system-share.js (copy)
// Test:      tests/login.test.mjs
// Limits:    one nest at a time · what stands in it is gone with it: nothing is kept here · the field stands above the chips and the
//            nest moves up while I type: the keyboard covers the lower half (≈ 300 of 844 px) · a keyboard of digits has no „done“ on an iPhone: the
//            field has its own beside it

import { copy as toClipboard } from './system-share.js';

/** A number as it is read aloud: groups of four. */
export const inFours = (w) => String(w ?? '').replace(/(.{4})(?=.)/g, '$1 ');

const STAYS_MS = 300; // the nest comes down only after the tap that left the field has landed: moved under the finger, the tap hit nothing (01.01., in Chrome)
let open = null;
export function loginNest({ title = '', said = (k) => k, copy = toClipboard, doc = globalThis.document, ...first } = {}) {
  open?.close();
  const make = (tag, className, text = '', attrs = {}) => { const el = doc.createElement(tag); if (className) el.className = className; if (text) el.textContent = text; for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, v); return el; };
  const veil = make('div', 'thoughts-ask'), box = make('form', 'k-nest login', '', { role: 'dialog', 'aria-label': title });
  const typing = (on) => { veil.className = on ? 'thoughts-ask typing' : 'thoughts-ask'; };
  let typed = null, leaves = null; // what the field does with what stands in it · the nest on its way down again
  const nest = { el: veil, fill, close, get shown() { return open === nest; } };
  function close() { if (open === nest) open = null; veil.remove(); }

  const rowOf = (r) => {
    const row = make('button', 'k-row', '', { type: 'button' }), small = make('small', '', r.label);
    row.append(...(r.label ? [small] : []), make('span', r.go ? 'who' : '', r.shown ?? r.value));
    row.addEventListener('click', r.go ? () => { close(); return r.go(); }
      : async () => { small.textContent = (await copy(r.value)) ? said('copied') : r.label; setTimeout(() => { small.textContent = r.label; }, 1200); });
    return row;
  };
  const chipOf = (c) => {
    const web = /^https?:/.test(c.page ?? ''); // nc:// opens the app itself
    const b = c.page ? make('a', 'chip', c.label, { href: c.page, rel: 'noopener', ...(web ? { target: '_blank' } : {}) }) : make('button', 'chip', c.label, { type: 'button' });
    b.addEventListener('click', (e) => {
      Promise.resolve(c.go?.()).then((x) => { if (typeof x === 'string') { b.textContent = x; setTimeout(() => { b.textContent = c.label; }, 1600); } });
      const browser = web && globalThis.Capacitor?.Plugins?.Browser;
      if (browser) { e.preventDefault(); browser.open({ url: c.page }); }
    });
    return b;
  };
  const fieldOf = (field) => {
    const ask = make('label', 'k-ask', field.ask), input = make('input', 'k-in', '', { type: 'text', inputmode: 'numeric', autocomplete: 'off', spellcheck: 'false', enterkeyhint: 'done', 'aria-label': field.ask });
    const go = make('button', 'chip k-go', field.go, { type: 'submit' }), row = make('div', 'k-field');
    let busy = false;
    const digits = () => String(input.value ?? '').replace(/\D/g, ''), missing = () => Math.max(0, field.least - digits().length);
    const look = () => { const n = digits(), less = missing(); ask.textContent = n && less ? field.more(less) : field.ask; go.disabled = busy || less > 0; };
    input.addEventListener('input', () => { const n = inFours(digits()); if (input.value !== n) input.value = n; look(); });
    input.addEventListener('focus', () => { clearTimeout(leaves); typing(true); });
    input.addEventListener('blur', () => { clearTimeout(leaves); leaves = setTimeout(() => typing(false), STAYS_MS); });
    go.addEventListener('mousedown', (e) => e.preventDefault()); // the field keeps the keyboard: a number that is refused is typed on
    typed = async () => {
      const n = digits();
      if (busy || missing()) return look();
      const no = field.wrong?.(n);
      if (no) { ask.textContent = no; return undefined; }
      busy = true; go.disabled = true; ask.textContent = '…';
      const why = await field.set(n);
      busy = false; go.disabled = false;
      if (why) ask.textContent = why; // what was typed stays there: one digit more or another one is soon changed
      return undefined;
    };
    look();
    row.append(input, go);
    return [ask, row];
  };
  function fill({ rows = [], note = '', chips = [], field = null } = {}) {
    typed = null; typing(false);
    const below = make('div', 'k-chips');
    below.append(...chips.map(chipOf));
    box.replaceChildren(make('div', 'chip k-say', title), ...rows.map(rowOf), ...(field ? fieldOf(field) : []), ...(note ? [make('p', 'k-note', note)] : []), ...(chips.length ? [below] : []));
  }

  box.addEventListener('submit', (e) => { e.preventDefault(); return typed?.(); });
  veil.addEventListener('pointerdown', (e) => { if (e.target === veil) close(); });
  veil.addEventListener('keydown', (e) => { if (e.key === 'Escape') close(); });
  veil.append(box);
  fill(first);
  doc.body.append(veil);
  open = nest;
  return nest;
}
