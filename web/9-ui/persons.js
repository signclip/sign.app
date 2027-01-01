// persons.js — several persons on one device (14.11.): each has its own name, name sign, sharing points, settings
// and start; the device (its key q_ z_, its storage) is shared by all of them.
//
// Purpose:   a registry in the browser storage: [{ id (n_), label, start }] and who is current. What belongs to a person
//            (PERSONAL keys: name, settings, onboarding, list memory …) is kept per person: the first person keeps the
//            old keys (nothing moves), every further one gets `key@n_…`. Takes carry @(person) anyway; the list of
//            sharing points is found by the person's name (list.js findList), passwords by their sharing point (q_).
//            start: 'direct' (straight to the take, as it was left: always ready, Similar … restored) · 'choose' (the
//            persons as cards at start, tap = in). Checking a name sign or password gestures needs recognition (S5/S6).
//            01.01. (user: „wann kann ich onboarding neu aufnehmen“): a name is kept once, under her own sign.name. The registry's
//            copy stayed empty after the onboarding, so the web app never asked who goes on (start-ask.js). And two persons
//            here may have one name: whose a list is says the n_ in its head (hers), what waits to be sent is hers too.
// Depends:   the browser's key store (pocket.js browserStore); 1-model/ids (newPerson)
// Test:      tests/persons.test.mjs (with a key store in memory)
// Limits:    ≤ 12 persons per device · switching reloads the app (≈ 1 s) · a removed person's wavelets stay where they
//            are (device, sharing points); only its keys on this device go.

import { newPerson } from '../1-model/ids.js';
import { browserStore } from '../2-storage/pocket.js';

export const PERSONAL = new Set(['sign.person', 'sign.name', 'sign.settings', 'sign.onboard', 'sign.sticky', 'sign.nameSign', 'sign.removeLater',
  'sign.upkeep', 'sign.confirmed', 'sign.atlasAt', 'sign.apps', 'sign.photo', 'sign.passwords',
  'sign.lines', 'sign.series', 'sign.words', // 16.11.: the line, the series and the drawn password words of the new surface
  'sign.sending', // 01.01.: what her takes still owe her sharing points – opened as another person it waits for her, before it left the list
  'sign.wakes', 'sign.points', 'sign.home', 'sign.anew', 'sign.given']); // 22.12.: where the small pictures of her lines lie on this device · the sharing points with a moon she brought in · where a role account is at home (8-join/tides.js) · whose moon asked for new recordings
const REG = 'sign.persons', CUR = 'sign.current', BASE = 'sign.base', MAX = 12;

/** The storage seen by the app for the current person. raw: a Storage (the browser's key store) → a Storage-like object. */
export function personStorage(raw) {
  const reg = () => { try { return JSON.parse(raw.getItem(REG) || '[]'); } catch { return []; } };
  const cur = () => raw.getItem(CUR);
  const first = () => raw.getItem(BASE) || reg()[0]?.id || null; // the person who keeps the old keys (16.11.: fixed, so she can leave too)
  const key = (k) => (PERSONAL.has(k) && cur() && cur() !== first() ? `${k}@${cur()}` : k);
  const keyOf = (k, id) => (id === first() ? k : `${k}@${id}`);
  return {
    getItem: (k) => raw.getItem(key(k)), setItem: (k, v) => raw.setItem(key(k), v), removeItem: (k) => raw.removeItem(key(k)),
    current: cur,
    /** Everyone on this device, each with her name as she wrote it; a role (Moon …) is named after it. → [{ id, label, start, role? }] */
    persons: () => reg().map((p) => ({ ...p, label: (p.role ? p.label : raw.getItem(keyOf('sign.name', p.id))) || p.label || '' })),
    /** Is a list of sharing points hers, by the n_ in its head? One nobody here wrote (from before, or none said) goes to the first person. → true · false */
    hers: (n) => n === cur() || (cur() === first() && !reg().some((p) => p.id === n)),
    /** The first start with this version: the person already here becomes the first of the registry. */
    init() {
      if (reg().length) return;
      const id = raw.getItem('sign.person') || newPerson();
      raw.setItem('sign.person', id);
      raw.setItem(REG, JSON.stringify([{ id, label: raw.getItem('sign.name') || '', start: 'direct' }]));
      raw.setItem(CUR, id);
      raw.setItem(BASE, id);
    },
    /** A new person (hold the own card): current from now on, its first steps follow. → id */
    add() {
      const list = reg();
      if (list.length >= MAX) return null;
      const id = newPerson();
      raw.setItem(REG, JSON.stringify([...list, { id, label: '', start: 'direct' }]));
      raw.setItem(CUR, id);
      raw.setItem(`sign.person@${id}`, id);
      raw.setItem(`sign.onboard@${id}`, '0');
      return id;
    },
    switchTo(id) { if (reg().some((p) => p.id === id)) raw.setItem(CUR, id); },
    /** A person comes back on this device (15.11.): her ID from the paper (sign-person n_…), her first steps follow. → id */
    adopt(id) {
      if (!/^n_[0-9A-Z]{16}$/.test(id)) return null;
      if (reg().some((p) => p.id === id)) { raw.setItem(CUR, id); return id; }
      if (reg().length >= MAX) return null;
      raw.setItem(REG, JSON.stringify([...reg(), { id, label: '', start: 'direct' }]));
      raw.setItem(CUR, id);
      raw.setItem(`sign.person@${id}`, id);
      raw.setItem(`sign.onboard@${id}`, '0');
      return id;
    },
    /** ↓ on a person: off this device (its keys here); its wavelets stay. The current one cannot remove itself (switch first). */
    remove(id) {
      if (id === cur() || !reg().some((p) => p.id === id)) return false;
      if (!raw.getItem(BASE)) raw.setItem(BASE, first()); // fixed before the registry changes
      const base = id === first();
      raw.setItem(REG, JSON.stringify(reg().filter((p) => p.id !== id)));
      for (const k of PERSONAL) raw.removeItem(base ? k : `${k}@${id}`); // the first person's are the old keys
      return true;
    },
    /** A key of this person's as kept (16.11.): to read what another person on the device has (her hello). */
    keyOf,
    /** This person's role (15.11.): 'moon' · 'atlas' · 'groups' · null; she is named after it (8-join/flow.js roleOf). */
    setRole(id, role, label = null) { raw.setItem(REG, JSON.stringify(reg().map((p) => (p.id === id ? { ...p, role, ...(label ? { label } : {}) } : p)))); },
    /** Start: 'direct' ↔ 'choose'. */
    setStart(id, start) { raw.setItem(REG, JSON.stringify(reg().map((p) => (p.id === id ? { ...p, start } : p)))); },
  };
}

/** A key of something kept elsewhere (IndexedDB) per person: the first person keeps the old one. */
export function personal(key, g = globalThis) {
  const p = g.signPersons;
  return p?.keyOf && p.current() ? p.keyOf(key, p.current()) : p && p.current() && p.current() !== p.persons()[0]?.id ? `${key}@${p.current()}` : key;
}

/** In the browser: every use of the key store (pocket) goes through the current person (installed once, before the app reads it). */
export function installPersons(g = globalThis) {
  const ls = browserStore(g);
  if (!ls || g.signPersons) return g.signPersons ?? null;
  const proto = Object.getPrototypeOf(ls), og = { getItem: proto.getItem, setItem: proto.setItem, removeItem: proto.removeItem };
  const raw = { getItem: (k) => og.getItem.call(ls, k), setItem: (k, v) => og.setItem.call(ls, k, v), removeItem: (k) => og.removeItem.call(ls, k) };
  const p = personStorage(raw);
  p.init();
  proto.getItem = function getItem(k) { return this === ls ? p.getItem(k) : og.getItem.call(this, k); }; // sessionStorage stays as it is
  proto.setItem = function setItem(k, v) { return this === ls ? p.setItem(k, v) : og.setItem.call(this, k, v); };
  proto.removeItem = function removeItem(k) { return this === ls ? p.removeItem(k) : og.removeItem.call(this, k); };
  g.signPersons = p;
  return p;
}
