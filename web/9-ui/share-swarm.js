// share-swarm.js — a group's swarm in the sharing menu: read it, show it, take someone in (8-join/swarm.js counts,
// swarm-view.js draws).
//
// Purpose:   spread on a group's card = its swarm opens where the cards were (squeeze or back = the cards again).
//            What is read, through every side of the group this device has (its read side, its own folder):
//              the Startpoints   the signers in the group's sharing-point.sign
//              the touches       join/touch/ and, where it can be listed, hello/
//              who said hello    hello/, where it can be listed (the signer; everyone in the object storage)
//            A Startpoint holds her own bubble = from now on everyone within takes in (rule (within 1), 12 h, this
//            dune); held again = only Startpoints. Seen: every bubble within gets the gold edge of the Startpoint.
//            A bubble within that is not mine (28.11., a group without a chain, share-give.js): a tap = the take in the
//            button goes to her now · held = always ↔ off (coral ring) · something of hers waits for me = her bubble
//            breathes blue · opened from Similar: a tap chooses her as who (filled blue).
//            A tap on a waiting bubble = my touch for that device: ambered with my mark knot, dropped into the group
//            (a member: the drop; a signer: straight into join/touch/). It shows at once here; the others see it on
//            their next look (every 20 s while the swarm is open).
//            The signer's device does the rest by itself on every look (signerLook): ambered touches move to
//            join/touch/, and whoever is within by the rule gets her ambered join without a tap.
// Depends:   browser; 8-join (swarm, group, join), 5-take/where.js, device-keys.js
// Test:      the counting and the drawing in tests/swarm.test.mjs; this wavelet needs a browser and a group.
//            The number on a group's card (27.11.): how many are within, as last read – one look per group when the
//            menu opens (≤ 6 groups, each at most every 5 min) and every look of an open swarm.
// Limits:    one swarm open at a time · ≤ 50 hellos and ≤ 500 touches read per look · a look = 2–3 listings per side ·
//            my dune is the cell of the last fix (≤ 6 h old, where.js); a rule that names a cell and no fix = no touch.

import { makeTouch, checkTouch, swarmOf, countOf, mayTouch, inRule, needOf, touchesIn, publishTouches, dropTouch, windowLeft, FOLDER, windowOf } from '../8-join/swarm.js';
import { waveletmarkedHello } from '../8-join/group.js';
import { readHello } from '../8-join/join.js';
import { createWhere } from '../5-take/where.js';
import { readDescription, trusted, signerKeys } from '../2-storage/sharing-point.js';
import { newVersion } from '../2-storage/signer.js';
import { SELF } from '../2-storage/layout.js';
import { rangeOf } from '../1-model/time.js';
import { timeLabel } from '../1-model/wavelet-name.js';
import { deviceKeys } from './device-keys.js';
import { note as debugNote } from './debug.js';

const dec = new TextDecoder(), enc = new TextEncoder();
const LOOK_MS = 20_000, WINDOW_MS = 12 * 3_600_000;
export const COUNT_GROUPS = 6, COUNT_MS = 5 * 60_000; // the number on a group's card: ≤ 6 groups per opening, each at most every 5 min

/** A group's description as it stands now: taken when waveletmarked by a signer of the version this device knew (else that one stays). */
export async function descriptionNow(store, known = null) {
  try {
    const text = dec.decode(await store.read(SELF));
    if (known && !(await trusted(text, signerKeys(known)))) return known;
    return Object.assign(readDescription(text), { trusted: true });
  } catch { return known; }
}

/** The devices that said hello in a store, as cards → [{ label, id, key, path, viewKnot, lineKnot, person }]; a store that does not list hello/ = []. */
export async function hellosIn(store) {
  const wavelets = (await store.list('hello/').catch(() => [])).filter((f) => f.path.endsWith('.chain.sign') && /\(hello /.test(f.path))
    .sort((a, b) => (a.path < b.path ? 1 : -1)); // every hello (29.11., no count)
  const out = [];
  for (const f of wavelets) {
    try {
      const text = dec.decode(await store.read(f.path));
      if (!(await waveletmarkedHello(text))) continue;
      const h = readHello(text);
      out.push({ label: h.person.label, id: h.device.id, key: h.device.key, path: f.path, viewKnot: h.viewKnot, lineKnot: h.lineKnot, person: h.person }); // viewKnot, lineKnot: what sharing to her alone needs (share-give.js)
    } catch { /* not a hello */ }
  }
  return out;
}

/** The Startpoints a group's description names: its signers and the device in its head. */
export const startpointsOf = (description) => [...(description?.signers ?? []), ...(description?.id && description.key ? [{ label: description.label ?? '', id: description.id, key: description.key }] : [])]
  .filter((x, i, all) => x.id && x.key && all.findIndex((y) => y.id === x.id) === i);

/**
 * The signer's own look at one group folder (store with all rights): touches move to join/touch/, and every hello whose
 * device is within by the rule is welcomed (welcome: the same ambered join a tap gives). waiting: the hello paths not
 * answered yet. → the paths welcomed
 */
export async function signerLook({ store, description, waiting = [], welcome }) {
  await publishTouches(store);
  if (!needOf(description?.join) || !waiting.length) return [];
  const swarm = swarmOf({ startpoints: startpointsOf(description), touches: await touchesIn(store), rule: description.join });
  const done = [];
  for (const path of waiting) { // hellos nobody answered yet (group.js waitingHellos)
    const d = await store.read(path).then((bytes) => readHello(dec.decode(bytes)).device, () => null);
    if (d && swarm.within.get(d.id)?.key === d.key) await welcome(path).then(() => done.push(path), () => {});
  }
  return done;
}

/** A signer's welcome is her touch (so the swarm shows everyone the same way). */
export async function touchOnWelcome({ store, helloPath, by, group, where = null, now = Date.now() }) {
  const h = readHello(dec.decode(await store.read(helloPath)));
  const t = await makeTouch({ by, taken: { label: h.person.label, id: h.device.id, key: h.device.key }, group, where, now });
  await store.write(`${FOLDER}${t.name}`, enc.encode(t.text)).catch(() => {}); // there already: left
  return t;
}

export function swarmPart(ctx, { here = createWhere(), clock = () => Date.now() } = {}) {
  const { s } = ctx;
  const st = { n: null, label: '', model: null, mine: [], seen: null, timer: null, busy: null, shake: null };
  const shake = (id) => { st.shake = id; ctx.draw(); setTimeout(() => { st.shake = null; ctx.draw(); }, 400); return null; };
  const dune = () => { const c = here.now(); return c ? (String(c).startsWith('o_') ? c : `o_${c}`) : null; };
  const sides = (label) => {
    const same = [...s.open.values()].filter((sp) => sp.entry?.label === label && sp.store);
    return { read: same.filter((sp) => !sp.store.dropOnly).map((sp) => sp.store), drop: same.find((sp) => sp.store.dropOnly)?.store ?? null,
      full: same.find((sp) => !sp.store.dropOnly && !sp.store.readOnly)?.store ?? null, description: same.find((sp) => sp.description)?.description ?? null };
  };
  const meNow = async () => { const keys = await deviceKeys(); return { person: ctx.person, device: { id: ctx.device, key: keys.markKnot.public, label: ctx.person.label }, markKnot: keys.device }; };

  const counts = new Map(); // group label → { within, waiting, at }: the number on its card
  const wheres = new Map(); // group label → { label, id, rule: { where, window }, touches: [{ at, where, giver, taken }] }: as last read, for the map
  const cards = new Map(); // device id → her hello as last read { label, id, key, viewKnot, lineKnot }: what sharing to her alone needs (share-give.js)
  /** One look at a group: its rule and its swarm, through every side this device has. */
  async function read(label, mine = []) {
    const side = sides(label), { read: stores } = side;
    const description = stores.length ? await descriptionNow(side.full ?? stores[0], side.description) : side.description; // the rule may be newer than at opening
    const touches = [...mine], hellos = [];
    for (const store of stores) { touches.push(...await touchesIn(store).catch(() => [])); hellos.push(...await hellosIn(store)); }
    for (const h of hellos) cards.set(h.id, h);
    const rule = description?.join ?? null;
    const swarm = swarmOf({ startpoints: startpointsOf(description), touches, hellos, rule, group: label });
    counts.set(label, { ...countOf(swarm), at: clock() });
    // where and when (29.11., user: „auf der Karte someones und sharing points … im swarm vor Ort dabei gewesen“ · „in den
    // groups sind mehrere sharing points an spezifischen Orten … swarm direkt über Startpoint, oder vor Ort connection“):
    // what the map draws – the group's own device (so a group that took it in is known to hold it), the rule's dune and
    // window, and of every touch its time, its cell (none = taken in from outside by a Startpoint) and the two who met:
    // name, person (from her hello, else the device) and device (dune-map.js swarmMarks, nestOf)
    const one = (d) => ({ label: d?.person && typeof d.person === 'string' ? d.person : d?.label ?? '', id: cards.get(d?.id)?.person?.id ?? d?.id ?? null, device: d?.id ?? null });
    wheres.set(label, { label, id: description?.id ?? null, starts: startpointsOf(description).map((x) => x.id), rule: rule ? { where: String(rule.where ?? '').startsWith('o_') ? rule.where : null, window: windowOf(rule) } : null,
      touches: touches.filter(Boolean).map((t) => ({ at: t.at, where: t.where ? (String(t.where).startsWith('o_') ? t.where : `o_${t.where}`) : null, giver: one(t.giver), taken: one(t.taken) })) });
    return { swarm, rule };
  }

  async function load() {
    if (st.n == null) return;
    const me = await meNow();
    const { swarm, rule } = await read(st.label, st.mine);
    const known = new Set([...swarm.within.keys()]), fresh = new Set(st.seen ? [...known].filter((id) => !st.seen.has(id)) : []);
    st.seen = known;
    const can = mayTouch(swarm, me.device.id, rule) && inRule({ at: clock(), where: dune() }, rule);
    st.model = { label: st.label, swarm, me: me.device.id, can, left: windowLeft(rule, clock()), fresh, rule, gives: needOf(rule) > 0 };
    ctx.draw();
    ctx.afterSwarmLook?.(st.label); // what waits for me at this group's tide (share-give.js)
  }

  /** How many are within this group, as last read – or null before the first look. The card shows it. */
  const count = (label) => counts.get(label)?.within ?? null;
  /** The menu opened: one look at each group whose number is missing or older than COUNT_MS (≤ COUNT_GROUPS). */
  async function lookAll() {
    const due = (ctx.all?.() ?? []).filter((t) => t.group && clock() - (counts.get(t.label)?.at ?? -Infinity) > COUNT_MS).slice(0, COUNT_GROUPS);
    for (const t of due) { await read(t.label).catch(() => {}); ctx.draw(); }
  }

  /** Is this card a group (so it has a swarm)? */
  const isGroup = (n) => Boolean(ctx.cardOf(n)?.group);

  function open(n) {
    const card = ctx.cardOf(n);
    if (!card?.group) return false;
    Object.assign(st, { n, label: card.label, model: null, mine: [], seen: null, busy: null });
    here.refresh().catch(() => {}); // my dune, for a rule that names one
    clearInterval(st.timer);
    st.timer = setInterval(() => load().catch(() => {}), LOOK_MS);
    load().catch((err) => debugNote({ method: 'swarm', where: st.label, error: String(err?.message ?? err), ms: 0 }));
    ctx.draw();
    return true;
  }

  function close({ silent = false } = {}) {
    if (st.n == null) return false;
    clearInterval(st.timer);
    Object.assign(st, { n: null, model: null, timer: null });
    if (!silent) ctx.draw();
    return true;
  }

  /** A tap in the swarm: on a waiting bubble = my touch · on someone within = this take to her now (opened from Similar: she is chosen). */
  async function tap(role) {
    const id = role.startsWith('swarm:') ? role.slice(6) : null, m = st.model;
    if (!id || !m || st.busy) return null;
    const her = id !== 'me' && id !== m.me ? m.swarm.within.get(id) : null;
    if (her) return ctx.onPerson?.('tap', st.label, her) ?? null;
    const taken = m.swarm.waiting.find((w) => w.id === id);
    if (!taken || id === m.me) return null;
    if (!m.can) return shake(id); // not within, outside the window or the dune
    st.busy = id; ctx.draw();
    try {
      const { drop, full } = sides(st.label);
      const t = await makeTouch({ by: await meNow(), taken: { label: taken.label, id: taken.id, key: taken.key }, group: st.label, where: dune(), now: clock() });
      if (full) await full.write(`${FOLDER}${t.name}`, enc.encode(t.text)); else if (drop) await dropTouch(drop, t); else throw new Error('this group takes nothing from here');
      st.mine.push(await checkTouch(t.text)); // seen here at once, whatever the other side lists
      globalThis.navigator?.vibrate?.(20);
    } catch (err) {
      debugNote({ method: 'touch', where: st.label, error: String(err?.message ?? err), ms: 0 });
      shake(id);
    }
    st.busy = null;
    return load();
  }

  /**
   * A Startpoint holds her own bubble: from now on everyone within takes in (the rule gets (within 1), a window of 12 h
   * from now and, with a fix, this dune) · held again: only Startpoints take in. A new ambered version of the group's
   * sharing-point.sign (2-storage/signer.js); the version before moves to chain/.
   */
  async function hold(role) {
    const m = st.model, { full } = sides(st.label);
    const her = m && role.startsWith('swarm:') && role !== 'swarm:me' ? m.swarm.within.get(role.slice(6)) : null;
    if (her && her.id !== m.me) return ctx.onPerson?.('hold', st.label, her) ?? null; // someone else's bubble held = always ↔ off (28.11., a group without a chain)
    if (role !== 'swarm:me' || !m) return null;
    const me = await meNow();
    if (!full || !m.swarm.within.get(me.device.id)?.startpoint) return shake(me.device.id);
    const now = clock(), join = m.gives ? null : { within: 1, where: dune(), time: rangeOf(now, now + WINDOW_MS).join('_') };
    try {
      await newVersion({ store: full, signer: { device: me.device.id, markKnot: me.markKnot, label: me.person.label }, change: { join }, now, time: timeLabel(now) });
      globalThis.navigator?.vibrate?.(20);
    } catch (err) { debugNote({ method: 'swarm', where: st.label, error: String(err?.message ?? err), ms: 0 }); return shake(me.device.id); }
    return load();
  }

  /** What swarm-view.js draws, or null while no swarm is open (before the first reading: only the group's name). */
  const view = () => (st.n == null ? null : { ...(st.model ?? { label: st.label, swarm: swarmOf({}), me: ctx.device, can: false, left: null }), busy: st.busy, shake: st.shake, ...(ctx.marksOf?.(st.label) ?? {}) });
  return { isGroup, open, close, tap, hold, view, count, lookAll, wheres: () => [...wheres.values()], opened: () => st.n != null, sides, card: (id) => cards.get(id) ?? null, cards: () => [...cards.values()], group: () => (st.n != null ? st.label : null), shake };
}
