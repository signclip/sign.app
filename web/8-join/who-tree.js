// who-tree.js — "wer" as one model for both directions: from whom (Similar) and where to (sharing), with every
//               sharing point, group, device and person as the same kind of node (Beyond · wer, 28.11.).
//
// Purpose:   the one wer view (28.11., FLOWS „Similar: wer am Button“) draws the sharing menu in two meanings. What it shows
//            came from four sources that did not know each other: my list (2-storage/list.js: sharing points and the
//            always-arrows), the groups with their sharing-point.sign and join rule, their swarms (8-join/swarm.js)
//            and my grants "immer" to single people (8-join/give.js). whoTree reads them into one net, nothing more:
//              nodes    id → { id, kind, label, store, depth, within: [ids] }
//                       kind: 'me' · 'device' (a device with its key) · 'sharing-point' (a folder somewhere) ·
//                       'group' (a sharing point with a join rule) · 'person' (someone I give to)
//                       store: where it lies – 'device' 'folder' 'cloud' 'nextcloud' 'link' 'gateway' 'webdav' or null
//                       (2-storage/spec.js); the sign the view draws beside it
//                       within: who is inside a group (its swarm within, signers first), or a person's devices
//              arrows   my takes going somewhere: { from: me, to, how: 'always' | 'given', what: [kinds], until }
//            And three questions over it:
//              reach(tree, steps)   everyone within n steps from me along "inside" (Weite in wer = steps, 27.11.)
//              pathTo(tree, id)     how I am tied to someone: [me, group, group inside it, …, her]
//              asSources(tree, ids) the chosen nodes as what Similar reads ("von wem"): a group = everything in it
//            group in group (Beyond): a touch takes a device in; when that device is the sharing point of another group
//            (same q_), that group is inside – and everyone inside it is one step further. A ring of groups inside
//            each other ends where it began (seen once).
// Depends:   swarm.js (swarmOf), 2-storage/spec.js (specOf)
// Test:      tests/swarm.test.mjs ("who tree")
// Limits:    reads only, writes nothing · ≤ 40 sharing points and ≤ 48 drawn in a swarm (the view's limits, unchanged)
//            · nodes ≈ sharing points + groups × members: 40 + 10 × 500 = 5,040 nodes ≈ 1 MB, built in < 10 ms ·
//            depth is free (27.11.), a ring stops at the first node seen twice.

import { swarmOf } from './swarm.js';
import { specOf } from '../2-storage/spec.js';

/** Where a sharing point lies, from its list entry: the sign beside it. */
export function storeOf(entry) {
  if (!entry) return null;
  if (!entry.path && entry.key) return 'device';
  try { const k = specOf(entry)?.kind ?? null; return k === 'local' ? 'device' : k; } catch { return null; }
}

/**
 * One net of who. me: { id, label, device: { id, key, label } } · list: my list (readList: [{ label, path, id, key,
 * always }]) · groups: [{ label, id, path, description (readDescription: { signers, join }), touches (checked),
 * hellos }] · given: my grants "immer" ([{ to: { id, label, devices?: [{ id, key, label }] }, what, until }]).
 * → { root, nodes: Map, arrows, groups: Map label → swarm }
 */
export function whoTree({ me, list = [], groups = [], given = [] } = {}) {
  const nodes = new Map(), arrows = [], swarms = new Map();
  const root = me?.id ?? 'me';
  const put = (id, fields) => {
    if (!id) return null;
    const had = nodes.get(id);
    const node = had ? { ...had, ...Object.fromEntries(Object.entries(fields).filter(([, v]) => v != null && v !== '')) } : { id, kind: 'sharing-point', label: '', store: null, depth: null, within: [], ...fields };
    if (had && had.kind === 'group' && fields.kind && fields.kind !== 'group') node.kind = 'group'; // once a group, always a group
    nodes.set(id, node);
    return node;
  };
  put(root, { kind: 'me', label: me?.label ?? '', store: null, depth: 0 });
  if (me?.device?.id) { put(me.device.id, { kind: 'device', label: me.device.label ?? me?.label ?? '', store: 'device' }); nodes.get(root).within.push(me.device.id); }

  // my sharing points, and where my takes go by themselves
  const groupIds = new Map(groups.map((g) => [g.label, g.id ?? g.description?.id ?? `group:${g.label}`]));
  for (const e of list) {
    const id = groupIds.get(e.label) ?? e.id ?? `sp:${e.label}`;
    put(id, { kind: groupIds.has(e.label) ? 'group' : e.key && !e.path ? 'device' : 'sharing-point', label: e.label, store: storeOf(e) });
    if (id !== me?.device?.id && !nodes.get(root).within.includes(id)) nodes.get(root).within.push(id);
    if (e.always?.length) arrows.push({ from: root, to: id, how: 'always', what: [...e.always], until: null });
  }

  // groups: their swarm says who is inside; a member that is itself a group's sharing point = group in group
  const byDevice = new Map(groups.map((g) => [g.id ?? g.description?.id, g.label]).filter(([id]) => id));
  for (const g of groups) {
    const id = groupIds.get(g.label);
    const startpoints = (g.description?.signers ?? []).filter((s) => s?.id && s.key).map((s) => ({ id: s.id, key: s.key, label: s.label ?? '' }));
    const swarm = swarmOf({ startpoints, touches: g.touches ?? [], hellos: g.hellos ?? [], rule: g.description?.join ?? null, group: g.label });
    swarms.set(g.label, swarm);
    put(id, { kind: 'group', label: g.label, store: storeOf({ label: g.label, path: g.path ?? g.description?.path ?? null, id }) });
    const inside = [...swarm.within.values()].sort((a, b) => Number(b.startpoint) - Number(a.startpoint) || a.depth - b.depth);
    for (const m of inside) {
      const inner = byDevice.get(m.id);
      const mid = inner ? groupIds.get(inner) : m.id;
      if (!inner) put(m.id, { kind: 'device', label: m.label, store: 'device' });
      const node = nodes.get(id);
      if (mid !== id && !node.within.includes(mid)) node.within.push(mid);
    }
  }

  // people I give to "immer" (give.js): an arrow to her, her devices inside her
  for (const gv of given) {
    const pid = gv.to?.id ?? `person:${gv.to?.label}`;
    put(pid, { kind: 'person', label: gv.to?.label ?? '' });
    for (const d of gv.to?.devices ?? []) { put(d.id, { kind: 'device', label: d.label ?? gv.to?.label ?? '', store: 'device' }); const p = nodes.get(pid); if (!p.within.includes(d.id)) p.within.push(d.id); }
    if (!nodes.get(root).within.includes(pid)) nodes.get(root).within.push(pid);
    arrows.push({ from: root, to: pid, how: 'given', what: gv.what ?? [], until: gv.until ?? null });
  }

  // depth: steps from me along "inside", each node once (a ring of groups ends where it began)
  const queue = [root];
  nodes.get(root).depth = 0;
  while (queue.length) {
    const id = queue.shift(), node = nodes.get(id);
    for (const k of node.within) {
      const child = nodes.get(k);
      if (!child || child.depth != null) continue;
      child.depth = node.depth + 1;
      queue.push(k);
    }
  }
  return { root, nodes, arrows, groups: swarms };
}

/** Everyone within `steps` from me along "inside" (Weite in wer, 27.11.: steps along the touches). → Set of ids */
export function reach(tree, steps = Infinity) {
  return new Set([...tree.nodes.values()].filter((n) => n.depth != null && n.depth > 0 && n.depth <= steps).map((n) => n.id));
}

/** How I am tied to someone: [root, …, id] along "inside", the shortest; null when not at all. */
export function pathTo(tree, id) {
  if (!tree.nodes.has(id)) return null;
  const back = new Map([[tree.root, null]]), queue = [tree.root];
  while (queue.length) {
    const at = queue.shift();
    if (at === id) break;
    for (const k of tree.nodes.get(at)?.within ?? []) if (!back.has(k)) { back.set(k, at); queue.push(k); }
  }
  if (!back.has(id)) return null;
  const path = [];
  for (let at = id; at != null; at = back.get(at)) path.unshift(at);
  return path;
}

/**
 * The chosen nodes as Similar reads them ("von wem", the button's who): a group or person = everything inside it,
 * as deep as it goes; a sharing point or device = itself. → { ids: Set, labels: [labels of the chosen] }
 */
export function asSources(tree, chosen = []) {
  const ids = new Set(), seen = new Set();
  const walk = (id) => { if (seen.has(id)) return; seen.add(id); ids.add(id); for (const k of tree.nodes.get(id)?.within ?? []) walk(k); };
  for (const c of chosen) {
    const node = tree.nodes.get(c) ?? [...tree.nodes.values()].find((n) => n.label === c);
    if (node) walk(node.id);
  }
  return { ids, labels: chosen.map((c) => tree.nodes.get(c)?.label ?? c) };
}
