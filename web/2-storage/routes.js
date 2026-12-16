// routes.js — what goes where (decision 08.11., 19.57); a backup is one of these copies (01.12., user: „Backup ist doch
//             einfach ein sharing point verschlüsselt oder entschlüsselt als Kopie von einem anderen"):
//   copy      chosen kinds – or everything – from one sharing point to another, again and again, only what is missing
//             (e.g. text + landmarks of the own Nextcloud → a Sciebo folder of the course). Whether the target is
//             ambered says its card, as for every sharing point: an ambered target (AmberedStore) waveletmarks what comes in; from
//             an ambered source into an ambered target the ambered bytes go as they are and only the wavelet key goes into a
//             run there (copyTo) – nothing opened. The backup = a copy of everything, (backup) only says how often.
//   read      bring another sharing point in, read only (WebDAV, link, federated share): whole folder
//   give      show a folder of the own Nextcloud read-only elsewhere: a share to a cloud id (Sciebo)
//             or a link; the other side takes it in (Sciebo: acceptExpected with our cloud id).
//             giveStrands: only chosen kinds, one share per strand folder (take/x, echo/l, …), no copy
//   local     the device is no server: its strands reach others by copy (copyRoute) only
// A route is copied wavelets, never moved: the source stays as it is (sharing into a group moves).
// Depends:   1-model/wavelet-name (kind from the name), memory.js (ExistsError)
// Test:      tests/connect.test.mjs
// Limits:    a copy run lists both sides once (Nextcloud: ~1 s per 10⁴ wavelets) and copies what is new;
//            Nextcloud shares whole folders; strand folders per kind make "only some kinds" a share.
// Differs (26.11.): a wavelet that is there already but with another size than here is no copy of it (strands and chains
//            never change, so the same name means the same bytes). It is told (differs), never replaced and never
//            removed here: which side is whole is said by the hash in the chain, and replacing is a decision.
//            Seen without reading a byte: both listings carry the sizes. A size of 0 or none counts as unknown.
// Large (27.11.): a wavelet above PIECE = 8 MiB goes piece by piece (pieces.js), never whole in memory where both sides
//            know pieces, and is not read back (that would bring it over the line once more): the write's answer
//            counts. A smaller wavelet is read back and compared, as before. A side that takes a wavelet only whole
//            refuses one above 256 MiB in numbers (failed), nothing is cut off.

import { readName } from '../1-model/wavelet-name.js';
import { ExistsError } from './memory.js';
import { countCopy, whereOf, tellerOf } from './flow-count.js';
import { copyPieces } from './pieces.js';
import { AmberedStore } from './amber-store.js';
import { limit } from '../1-model/limits.js';
import { KINDS, FOLDERS, withFollowers } from '../1-model/symbols.js';

const kindOf = (path) => readName(path.slice(path.lastIndexOf('/') + 1))?.kind ?? null;
const same = (a, b) => a.length === b.length && a.every((v, i) => v === b[i]);

/** Never copied: what is computed (index/) and what an ambered store keeps for itself (amber/: its wavelets come as paths). */
const OWN = ['index/', 'amber/', '.flow/', '.touched/']; // .flow/: this sharing point's own counts (flow-count.js), never copied

/**
 * copy: kinds e.g. ['x', 'l'] ('chain' comes along so the strands keep their order), or null = every wavelet (a backup:
 * also the description, the list, the tide); skip(path) for removed ones (remove.quietIds). → { copied, kept, failed, differs }
 */
export async function copyRoute(from, to, { kinds, chains = true, skip = () => false, since = null } = {}) {
  const want = kinds == null ? null : new Set([...withFollowers(kinds), ...(chains ? ['chain'] : [])]); // v brings its wake (w) along
  const amberedBoth = from instanceof AmberedStore && to instanceof AmberedStore; // nothing is opened on the way
  const have = new Map((await to.list()).map((f) => [f.path, f.size ?? 0]));
  const result = { copied: [], kept: [], failed: [], differs: [] };
  for (const { path, size = 0, readable = false } of await from.list()) {
    if (OWN.some((p) => path.startsWith(p)) || (want && !want.has(kindOf(path))) || skip(path)) continue;
    if (since && (readName(path.slice(path.lastIndexOf('/') + 1))?.time ?? '') < since) continue; // new only: made before the connection = not here
    if (have.has(path)) { (size > 0 && have.get(path) > 0 && have.get(path) !== size ? result.differs : result.kept).push(path); continue; }
    try {
      if (amberedBoth && !readable) await from.copyTo(path, to); // the ambered bytes as they are; the run there says the path (readable beside: ambered on the way in)
      else if (size > limit('piece')) await copyPieces(from, to, path, { size, hash: false });
      else {
        const bytes = await from.read(path);
        await to.write(path, bytes);
        if (!same(await to.read(path), bytes)) throw new Error('copy differs');
      }
      result.copied.push(path);
      countCopy(whereOf(from), whereOf(to), size, Date.now(), path);
      tellerOf(from)?.copied(path, 'away', size).catch(() => {}); tellerOf(to)?.copied(path, 'here', size).catch(() => {}); // a gateway learns the copy from me (11.12.): its moon sees it
      // the way between two cards (05.12., flow-count.js) · the wavelet, each once (07.12.)
    } catch (err) {
      if (err instanceof ExistsError) result.kept.push(path); else result.failed.push([path, String(err.message ?? err)]);
    }
  }
  return result;
}

/** give: show a folder read-only elsewhere. nc: own Nextcloud · to: a cloud id or 'link' (+ password). */
export function give(nc, { path, to, password = null, expires = null }) {
  return to === 'link' ? nc.readOnlyLink({ path, password, expires }) : nc.shareToCloud({ path, cloudId: to, access: 'read' });
}

/** Folders of chosen strand kinds inside a sharing point root, e.g. x → take/x and echo/x. */
export function strandFolders(root, kinds) {
  const base = root.replace(/\/$/, '');
  return withFollowers(kinds).flatMap((k) => (k === 'x' ? ['take', 'echo'] : [KINDS[k]?.folder]).filter(Boolean).map((f) => `${base}/${f}/${k}`));
}

/** give, only chosen strands: one read-only share per strand folder (no copies). → [results] */
export async function giveStrands(nc, { root, kinds, to, password = null, expires = null }) {
  const out = [];
  for (const path of strandFolders(root, kinds)) out.push(await give(nc, { path, to, password, expires }));
  return out;
}

/** give the whole sharing point: its folder, or (an account root cannot be shared) each Sign folder in it. */
export async function giveAll(nc, { root, to, password = null, expires = null }) {
  const base = root.replace(/\/$/, '');
  const paths = base ? [base] : FOLDERS;
  const out = [];
  for (const path of paths) out.push(await give(nc, { path, to, password, expires }));
  return out;
}
