// start-ask.js — the web app asks once per opening (19.12., user: „Neue webapp die in Safari fragt ob bisheriges behalten
//            wie neues onboarding neues konto“): keep what is there, or begin anew as a new account.
//
// Purpose:   before the app starts in a browser (Safari, Chrome; never inside the APK), when a person on this device has a
//            name already: every person as a circle with her name (tap = on as her, everything kept), beside them a
//            dashed + (tap = a new person on this device, the onboarding from its first step: name, name sign, password
//            gestures, hello – a new account at the moon's yes). The persons before stay on the device and in the menu;
//            nothing is deleted. Asked once per opening of the page (sessionStorage), the same tab asks again after it closes.
//            A private tab keeps nothing: Safari refuses its storage there, the start broke off and the page stayed empty –
//            now one line says so (28.12., keepsHere, sayAtStart).
// Depends:   persons.js (signPersons: persons · current · switchTo · add), the browser's sessionStorage
// Test:      tests/ui.test.mjs · tests/persons.test.mjs (whom it asks for)
// Limits:    ≤ 12 persons per device (persons.js MAX): with 12, the + shakes and the app goes on as before.

const ASKED = 'sign.startAsked';

/** Ask at all? native: inside the APK · asked: this opening asked already · persons: the device's registry. */
export function shouldAsk({ native = false, asked = false, persons = [] } = {}) {
  return !native && !asked && persons.some((p) => String(p.label ?? '').trim());
}

/** The circles to show: every person (current first), then the +. → [{ id, label, current } | { add: true }] */
export function startChoices(persons = [], current = null) {
  const list = [...persons].sort((a, b) => (b.id === current) - (a.id === current));
  return [...list.map((p) => ({ id: p.id, label: String(p.label ?? '').trim(), current: p.id === current })), { add: true }];
}

/** Does this tab keep what the app lays down? → true · false (a private tab, a page without https) */
export const keepsHere = async (storage = globalThis.navigator?.storage) => { try { await storage.getDirectory(); return true; } catch { return false; } };
/** One line in the middle of the empty page. */
export function sayAtStart(text, doc = globalThis.document) {
  const el = doc.createElement('div');
  el.id = 'start-ask';
  el.innerHTML = `<p class="start-line" role="status">${esc(text)}</p>`;
  doc.body.appendChild(el);
  return el;
}

const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

/**
 * Show the question and wait for a tap. → 'keep' (on as the current person) · 'reload' (another person or a new one:
 * the page opens anew as her) · 'skip' (nothing to ask). words: { keep, add } short captions in the app's language.
 */
export function askAtStart({ native = Boolean(globalThis.Capacitor?.isNativePlatform?.()), persons = globalThis.signPersons, session = globalThis.sessionStorage, doc = globalThis.document, words = {}, reload = () => globalThis.location?.reload() } = {}) {
  let asked = false;
  try { asked = Boolean(session?.getItem(ASKED)); } catch { /* a private tab may refuse: ask */ }
  if (!persons || !doc || !shouldAsk({ native, asked, persons: persons.persons() })) return Promise.resolve('skip');
  const mark = () => { try { session?.setItem(ASKED, '1'); } catch { /* asked again next time, nothing lost */ } };
  const choices = startChoices(persons.persons(), persons.current());
  const circle = (c, i) => (c.add
    ? `<button class="start-c add" data-i="${i}" aria-label="${esc(words.add ?? '+')}"><span class="sa-plus">+</span><small>${esc(words.add ?? '')}</small></button>`
    : `<button class="start-c${c.current ? ' current' : ''}" data-i="${i}"><span>${esc(c.label || '＿')}</span><small>${c.current ? esc(words.keep ?? '') : ''}</small></button>`);
  const el = doc.createElement('div');
  el.id = 'start-ask';
  el.innerHTML = `<div class="start-row">${choices.map(circle).join('')}</div>`;
  doc.body.appendChild(el);
  return new Promise((resolve) => {
    el.addEventListener('click', (ev) => {
      const b = ev.target.closest?.('.start-c');
      if (!b) return;
      const c = choices[Number(b.dataset.i)];
      if (c.add) {
        const id = persons.add();
        if (!id) { b.classList.add('shake'); globalThis.navigator?.vibrate?.([40, 40, 40]); return; } // 12 persons: the + says no
        mark(); globalThis.navigator?.vibrate?.(20); reload(); resolve('reload');
        return;
      }
      mark();
      if (c.id !== persons.current()) { persons.switchTo(c.id); reload(); resolve('reload'); return; } // another person: the app opens as her
      el.remove(); resolve('keep');
    });
  });
}
