// zip.js — the wavelets inside a .zip, read without unpacking all of it (30.11., user: „Logseq, Social Media dazuholen“:
//            an Instagram export comes as one zip, a Logseq graph is often sent zipped).
//
// Purpose:   reads the central directory at the end of the zip and gives each entry's name and size; an entry's bytes
//            only when asked (stored or deflate, through DecompressionStream). Works on a Wavelet or Blob by slices, so a
//            zip of several GB with its photos is never read whole – only its directory and the entries one wants.
// In / out:  entriesOf(blob) → [{ name, size, packed, method, at }] · bytesOf(blob, entry) → Uint8Array
// Depends:   Blob.slice, DecompressionStream('deflate-raw') (browsers, Node ≥ 18)
// Test:      tests/people.test.mjs
// Limits:    no ZIP64 (an entry or a zip over 4 GB, or more than 65,535 entries: refused with a clear error) · no
//            encrypted entries · methods 0 (stored) and 8 (deflate) only · the directory is looked for in the last
//            64 KB + 22 bytes (a longer zip comment is not found) · names in UTF-8 (flag 11) or as bytes read as UTF-8.

const dec = new TextDecoder();
const u16 = (b, o) => b[o] | (b[o + 1] << 8), u32 = (b, o) => (b[o] | (b[o + 1] << 8) | (b[o + 2] << 16) | (b[o + 3] << 24)) >>> 0;
const sliceOf = async (blob, a, b) => new Uint8Array(await blob.slice(a, b).arrayBuffer());

/** The entries of a zip (folders left out). */
export async function entriesOf(blob) {
  const tail = Math.min(blob.size, 65536 + 22), end = await sliceOf(blob, blob.size - tail, blob.size);
  let at = -1;
  for (let i = end.length - 22; i >= 0; i--) if (u32(end, i) === 0x06054b50) { at = i; break; }
  if (at < 0) throw new Error('not a zip (no directory at its end)');
  const count = u16(end, at + 10), size = u32(end, at + 12), start = u32(end, at + 16);
  if (count === 0xffff || size === 0xffffffff || start === 0xffffffff) throw new Error('ZIP64 is not read here (a zip over 4 GB or with more than 65,535 entries)');
  const dir = await sliceOf(blob, start, start + size), out = [];
  for (let o = 0, n = 0; n < count && o + 46 <= dir.length; n++) {
    if (u32(dir, o) !== 0x02014b50) throw new Error('broken zip directory');
    const flags = u16(dir, o + 8), method = u16(dir, o + 10), packed = u32(dir, o + 20), full = u32(dir, o + 24);
    const nameLen = u16(dir, o + 28), extra = u16(dir, o + 30), comment = u16(dir, o + 32), local = u32(dir, o + 42);
    const name = dec.decode(dir.subarray(o + 46, o + 46 + nameLen));
    if (!name.endsWith('/')) out.push({ name, size: full, packed, method, at: local, locked: Boolean(flags & 1) });
    o += 46 + nameLen + extra + comment;
  }
  return out;
}

/** The bytes of one entry. */
export async function bytesOf(blob, entry) {
  if (entry.locked) throw new Error(`encrypted: ${entry.name}`);
  const head = await sliceOf(blob, entry.at, entry.at + 30);
  if (u32(head, 0) !== 0x04034b50) throw new Error(`broken zip entry: ${entry.name}`);
  const from = entry.at + 30 + u16(head, 26) + u16(head, 28), raw = await sliceOf(blob, from, from + entry.packed);
  if (entry.method === 0) return raw;
  if (entry.method !== 8) throw new Error(`packed in a way not read here (${entry.method}): ${entry.name}`);
  const out = new Blob([raw]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
  return new Uint8Array(await new Response(out).arrayBuffer());
}
