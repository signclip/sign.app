// sharing-point.js — a sharing point describes itself; a person keeps one list of all of them.
//
// Purpose:   consent = sharing point (LOOM.md B8). Two wavelets, both in our grammar:
//              sharing-point.sign   in the root of the sharing point:
//                                   :sharing-point^(name)=(full path)!(q_… z_…)@(n_ who wrote)'t(…)
//                                   · row {:x :l :v} = which kinds may lie here · z_ only for a device
//                                   (a device is a sharing point with a key) · optional join rule:
//                                   :_.1((join) (gestures 1) (within 2))°(Hörsaal 2)'t(2026.11.10 09.00_2026.11.10 11.00)
//              list of a person     a chain wavelet in her own chain/: one definition per sharing point
//                                   :sharing-point.1^(name)=(full path)!(q_… z_…), and sharing line lines
//                                   (sharing-line.js), e.g. {:v :x} {:sharing-point.1} (always)
//            ^( ) names the sharing point, =( ) is where it lies (a move = a new =( )), @( ) is whose.
//            Passwords are never in either wavelet; the mark knotchain holds them by q_ id.
// Depends:   wavelet.js, ids.js, layout.js, memory.js
// Test:      tests/storage.test.mjs
// Limits:    the list is read once at start (one wavelet, ~100 B per sharing point); changes: list.js.

import { readWavelet, headLine, defLine, waveletText } from '../1-model/wavelet.js';
import { write } from '../1-model/notation.js';
import { writeId } from '../1-model/ids.js';
import { partsOf, SELF } from './layout.js';
import { ExistsError } from './memory.js';
import { writeSharingLine, readSharingLine } from './sharing-line.js';
import { artOf } from '../1-model/symbols.js';

/** A default name when none is given: the last folder of the path. */
export function labelOf(path) {
  return decodeURIComponent(String(path ?? '').replace(/\/$/, '').split('/').pop() ?? '');
}

/**
 * Text of sharing-point.sign. label: its name · path: where it lies (a planned move = a new path) ·
 * kinds: what consent covers · join: { gestures, within, where, time } · key: z_ of a device ·
 * signers: [{ label, id, key, viewKnot }] who may waveletmark the next version (the moon is just the signer of atlas).
 * viewKnot (26.11., optional): the view knot of that signer's device, as a row ((view …) {:sharing-point.n}) – whoever
 * reads the description can amber something for the signers of this sharing point (8-join/amber-drop.js).
 */
export function describe({ id, by, time, label, path = null, kinds, join = null, key = null, signers = [] }) {
  const rule = join ? [defLine('_.1', {
    body: `((join)${join.gestures ? ` (gestures ${join.gestures})` : ''}${join.within ? ` (within ${join.within})` : ''})`, // within n: n devices within take her in (8-join/swarm.js)
  }) + (join.where ? `°(${join.where})` : '') + (join.time ? `'t(${join.time})` : '')] : [];
  const defs = [...signers.map((sg, i) => defLine(`sharing-point.${i + 1}`, { hint: sg.label, id: `${sg.id} z_${sg.key}` })), ...rule];
  return waveletText(headLine('sharing-point', { '^': label, '=': path, '!': key ? `${id} z_${key}` : id, '@': by, "'t": time }), defs, [
    `{${kinds.map((k) => `:${artOf(k)}`).join(' ')}}`, // l → :~l (G10)
    ...signers.flatMap((sg, i) => (sg.viewKnot ? [`((view ${sg.viewKnot}) {:sharing-point.${i + 1}})`] : [])),
  ]);
}

/** Read sharing-point.sign → { id, key, label, path, by, kinds, join, signers }. */
export function readDescription(text) {
  const f = readWavelet(text);
  const kindRow = f.rows.find((r) => r.items[0]?.t === 'line' && r.items[0].items.every((i) => i.t === 'ref'));
  const textOf = (d) => (d.body ? write([d.body]) : '');
  const rule = [...f.defs.values()].find((d) => d.kind === '_' && textOf(d).includes('(join)'));
  const num = (word) => Number(new RegExp(`\\(${word} (\\d+)\\)`).exec(rule ? textOf(rule) : '')?.[1] ?? 0);
  return {
    id: f.head.id?.q ?? null,
    key: f.head.id?.z?.slice(2) ?? null,
    label: f.head['^'] ?? null,
    path: f.head['='] ?? null,
    by: f.head['@'] ?? null, // whose waveletmark wrote this version (a device's person, or Papier: the paper, 08.12.)
    kinds: (kindRow?.items[0]?.items ?? []).map((r) => r.kind),
    join: rule ? { gestures: num('gestures'), within: num('within'), where: rule.where, time: rule.part } : null,
    signers: [...f.defs.values()].filter((d) => d.kind === 'sharing-point' && d.id?.z).map((d) => {
      const viewKnot = f.rows.map((r) => new RegExp(`^\\(\\(view ([0-9A-Z]+)\\) \\{:${d.name.replace('.', '\\.')}\\}\\)`).exec(r.text)?.[1]).find(Boolean);
      return { label: d.hint, id: d.id.q, key: d.id.z.slice(2), ...(viewKnot ? { viewKnot } : {}) };
    }),
  };
}

/**
 * Can this description be trusted? Members can write in a group folder, so anyone could widen
 * the kinds in sharing-point.sign. It counts only with a waveletmark y_ of a known signer.
 * signerKeys: { q_…: public key in Base32 } (from the last trusted version: signerKeys()).
 */
export async function trusted(text, signerKeys) {
  const { checkWitness } = await import('../1-model/crypto.js');
  for (const key of Object.values(signerKeys)) if (await checkWitness(key, text)) return true; // any signer may amber
  return false;
}

/** Signers of a description as { q_…: key }, to check the next version. */
export const signerKeys = (description) => Object.fromEntries(description.signers.map((sg) => [sg.id, sg.key]));

/** A group's description as it stands now: taken when waveletmarked by a signer of the version this device knew (else that one stays). */
export async function descriptionNow(store, known = null) {
  try {
    const text = new TextDecoder().decode(await store.read(SELF));
    if (known && !(await trusted(text, signerKeys(known)))) return known;
    return Object.assign(readDescription(text), { trusted: true });
  } catch { return known; }
}

/** May this wavelet go to this sharing point? Decided from the kind in its name. Chains go along. */
export function allows(description, path) {
  const kind = partsOf(path)?.kind;
  if (kind === 'chain') return true;
  return description.kinds.includes(kind);
}

/**
 * The person's list: her sharing points (^(name)=(full path), devices with z_) and the sharing line lines
 * between them. sharingPoints: [{ label, path, id, key, always }] · sharing lines: [{ what, from, to, marks }]
 * with from/to as 1-based positions in sharingPoints. always: kinds that always go there (always).
 */
export function listText({ id, person, time }, sharingPoints, sharingLines = []) {
  return waveletText(
    headLine('chain', { '!': writeId(id), '@': person, "'t": time }),
    sharingPoints.map((sp, i) => defLine(`sharing-point.${i + 1}`, { hint: sp.label ?? labelOf(sp.path), path: sp.path, id: sp.key ? `${sp.id} z_${sp.key}` : sp.id })),
    [...sharingPoints.map((sp, i) => (sp.always?.length ? writeSharingLine({ what: sp.always, to: i + 1, marks: ['always'], time }) : null)).filter(Boolean),
      ...sharingLines.map((r) => writeSharingLine({ ...r, time }))],
  );
}

/** Keys of a list: { q_…: public key } of every sharing point that has one (devices), to check ambers. */
export function readKeys(text) {
  return Object.fromEntries(readList(text).filter((sp) => sp.key).map((sp) => [sp.id, sp.key]));
}

/** Read the list back: [{ label, path, id, key, always }] and its sharingLines (readSharingLines). */
export function readList(text) {
  const f = readWavelet(text);
  const always = new Map();
  for (const r of readSharingLines(text).reverse()) { // oldest first, so a newer line wins
    if (r.from || !r.what?.length || r.what.some((k) => k.includes('.'))) continue;
    if (r.marks.includes('always')) always.set(r.to, r.what);
    if (r.marks.includes('quiet')) always.delete(r.to);
  }
  return [...f.defs.values()]
    .filter((d) => d.kind === 'sharing-point')
    .map((d) => ({ label: d.hint ?? labelOf(d.path), path: d.path ?? null, id: d.id?.q ?? null, ...(d.id?.z ? { key: d.id.z.slice(2) } : {}), always: always.get(d.n) ?? [] }));
}

/** All sharingLine lines of a chain, newest first. */
export function readSharingLines(text) {
  return readWavelet(text).rows.map((r) => readSharingLine(r.text)).filter(Boolean);
}

/**
 * Write wavelets to every sharing point that allows them. targets: [{ description, store }].
 * Same path = same wavelet (written once); failures are kept to try again later.
 */
export async function saveEverywhere(targets, wavelets) {
  const result = { saved: [], skipped: [], failed: [] };
  for (const { description, store } of targets) {
    for (const { path, bytes } of wavelets) {
      if (!allows(description, path)) { result.skipped.push([description.id, path]); continue; }
      try {
        await store.write(path, bytes);
        result.saved.push([description.id, path]);
      } catch (err) {
        if (err instanceof ExistsError) result.saved.push([description.id, path]);
        else result.failed.push([description.id, path, String(err.message ?? err)]);
      }
    }
  }
  return result;
}

/** Copy what is missing from one sharing point to another (move, backup, "only landmarks"). */
export async function copyMissing(from, to, { filter = () => true } = {}) {
  const have = new Set((await to.list()).map((f) => f.path));
  const copied = (await from.list()).map((f) => f.path).filter((p) => !have.has(p) && filter(p));
  for (const path of copied) await to.write(path, await from.read(path));
  return copied;
}
