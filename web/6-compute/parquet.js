// parquet.js — the small part of Apache Parquet a landmarks strand needs, written and read here (27.11.).
//
// Purpose:   SCHEMA B5 names .l.parquet for landmarks: an open format every analysis tool opens (pandas, DuckDB,
//            Arrow), column by column. No library is taken in for it (IMPORTS.md: rebuilt, not imported) – only what
//            this app writes:
//              columns   int32 · float · floats (a list of floats per row; an empty list = nothing there)
//              pages     one data page per column and row group, values PLAIN, levels RLE, the page gzipped
//              footer    Thrift compact: schema, row groups, key → value texts (where it came from)
//            parquetWriter takes row groups one after the other and keeps only their packed bytes, so a long take
//            never lies unpacked in memory. readParquet reads what parquetWriter wrote (and any wavelet of these
//            column kinds with PLAIN values and gzip or no compression).
// In / out:  parquetWriter(columns, meta) → { add({ rows, data }), finish(more) → Uint8Array }
//            readParquet(bytes) → { meta, rows, columns, data: { name: Int32Array | Float32Array | [Float32Array] } }
// Depends:   CompressionStream / DecompressionStream (browsers, Node ≥ 18)
// Test:      tests/compute.test.mjs (there and back; the same bytes read by pyarrow when this was written)
// Limits:    no dictionary pages, no nulls, no statistics, no nested lists · a row group ≤ 2 GiB unpacked (in use:
//            ≤ 2.4 MB) · numbers in the footer < 2^53 · little endian as the format says, written through DataView.

const enc = new TextEncoder(), dec = new TextDecoder();
const MAGIC = enc.encode('PAR1');
const TYPE = { int32: 1, float: 4, floats: 4 }; // Parquet physical types: INT32 1, FLOAT 4
const PLAIN = 0, RLE = 3, GZIP = 2, REQUIRED = 0, REPEATED = 2, LIST = 3;

// ---- Thrift compact protocol: just enough for the footer and the page headers ----

function varint(out, n) { while (n >= 0x80) { out.push((n % 0x80) | 0x80); n = Math.floor(n / 0x80); } out.push(n); }
const zigzag = (n) => (n >= 0 ? n * 2 : -n * 2 - 1);
const CODE = { i32: 5, i64: 6, string: 8, struct: 12 };

function writeValue(out, type, value) {
  if (type === 'i32' || type === 'i64') return varint(out, zigzag(value));
  if (type === 'string') { const b = enc.encode(value); varint(out, b.length); for (const x of b) out.push(x); return undefined; }
  if (type === 'struct') return writeStruct(out, value);
  const el = type.slice(5), n = value.length; // 'list:…'
  if (n < 15) out.push((n << 4) | CODE[el]); else { out.push(0xf0 | CODE[el]); varint(out, n); }
  for (const v of value) writeValue(out, el, v);
  return undefined;
}

/** fields: [[id, type, value]] in rising id; a value of null is left out. */
function writeStruct(out, fields) {
  let last = 0;
  for (const [id, type, value] of fields) {
    if (value == null) continue;
    const code = type.startsWith('list:') ? 9 : CODE[type], d = id - last;
    if (d > 0 && d <= 15) out.push((d << 4) | code); else { out.push(code); varint(out, zigzag(id)); }
    last = id;
    writeValue(out, type, value);
  }
  out.push(0);
}

function readVarint(buf, at) { let n = 0, m = 1, b; do { b = buf[at.i++]; n += (b & 0x7f) * m; m *= 0x80; } while (b & 0x80); return n; }
const unzig = (n) => (n % 2 ? -(n + 1) / 2 : n / 2);

function readValue(buf, at, code) {
  if (code === 1) return true;
  if (code === 2) return false;
  if (code === 3) return buf[at.i++];
  if (code === 4 || code === 5 || code === 6) return unzig(readVarint(buf, at));
  if (code === 7) { at.i += 8; return null; }
  if (code === 8) { const n = readVarint(buf, at), b = buf.subarray(at.i, at.i + n); at.i += n; return b; }
  if (code === 9 || code === 10) {
    const h = buf[at.i++], el = h & 15, n = h >> 4 === 15 ? readVarint(buf, at) : h >> 4, out = [];
    for (let k = 0; k < n; k++) out.push(el === 1 || el === 2 ? buf[at.i++] === 1 : readValue(buf, at, el));
    return out;
  }
  if (code === 12) return readStruct(buf, at);
  throw new Error(`parquet: a Thrift type not read here: ${code}`);
}

/** → { id: value } (texts stay bytes: text() turns them). */
function readStruct(buf, at) {
  const out = {};
  for (let last = 0; ;) {
    const b = buf[at.i++];
    if (b === 0) return out;
    const id = b >> 4 ? last + (b >> 4) : unzig(readVarint(buf, at));
    out[id] = readValue(buf, at, b & 15);
    last = id;
  }
}
const text = (b) => (b ? dec.decode(b) : '');

// ---- pages ----

const through = async (bytes, stream) => new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(stream)).arrayBuffer());
const gzip = (bytes) => through(bytes, new CompressionStream('gzip'));
const gunzip = (bytes) => through(bytes, new DecompressionStream('gzip'));

/** Runs of equal levels (bit width 1), as [count, value] pairs → the hybrid RLE bytes with their length in front. */
function levelBytes(runs) {
  const out = [];
  for (const [count, value] of runs) { varint(out, count * 2); out.push(value); }
  return [out.length & 255, (out.length >> 8) & 255, (out.length >> 16) & 255, (out.length >> 24) & 255, ...out];
}

/** One column of one row group, unpacked: → { bytes, values (level entries, as the format counts them) } */
function pageOf(type, data, rows) {
  if (type === 'int32' || type === 'float') {
    if (data.length !== rows) throw new Error(`parquet: ${data.length} values for ${rows} rows`);
    const bytes = new Uint8Array(rows * 4), view = new DataView(bytes.buffer);
    for (let i = 0; i < rows; i++) (type === 'int32' ? view.setInt32(i * 4, data[i], true) : view.setFloat32(i * 4, data[i], true));
    return { bytes, values: rows };
  }
  if (data.length !== rows) throw new Error(`parquet: ${data.length} lists for ${rows} rows`);
  const rep = [], def = [];
  let floats = 0, entries = 0;
  for (const list of data) {
    const n = list?.length ?? 0;
    rep.push([1, 0]); if (n > 1) rep.push([n - 1, 1]); // a row begins (0), its further values follow (1)
    def.push(n ? [n, 1] : [1, 0]); // a value (1) or an empty list (0)
    floats += n; entries += Math.max(1, n);
  }
  const r = levelBytes(rep), d = levelBytes(def), bytes = new Uint8Array(r.length + d.length + floats * 4), view = new DataView(bytes.buffer);
  bytes.set(r, 0); bytes.set(d, r.length);
  let at = r.length + d.length;
  for (const list of data) for (let i = 0; i < (list?.length ?? 0); i++, at += 4) view.setFloat32(at, list[i], true);
  return { bytes, values: entries };
}

/**
 * columns: [{ name, type: 'int32' | 'float' | 'floats' }] · meta: { key: text } kept in the footer.
 * add({ rows, data: { name: Int32Array | Float32Array | [Float32Array | null] } }) one row group · finish() → the wavelet
 */
export function parquetWriter(columns, meta = {}) {
  for (const c of columns) if (!(c.type in TYPE)) throw new Error(`parquet: column kind not written here: ${c.type}`);
  const parts = [MAGIC], groups = [];
  let offset = MAGIC.length, total = 0;
  return {
    get rows() { return total; },
    async add({ rows, data }) {
      const chunks = [];
      let raw = 0;
      for (const c of columns) {
        const page = pageOf(c.type, data[c.name], rows), packed = await gzip(page.bytes), head = [];
        writeStruct(head, [[1, 'i32', 0], [2, 'i32', page.bytes.length], [3, 'i32', packed.length],
          [5, 'struct', [[1, 'i32', page.values], [2, 'i32', PLAIN], [3, 'i32', RLE], [4, 'i32', RLE]]]]);
        const header = Uint8Array.from(head);
        chunks.push({ c, at: offset, values: page.values, raw: header.length + page.bytes.length, packed: header.length + packed.length });
        parts.push(header, packed);
        offset += header.length + packed.length; raw += header.length + page.bytes.length;
      }
      groups.push({ rows, raw, chunks });
      total += rows;
    },
    /** more: key → text known only now (they join meta). */
    finish(more = {}) {
      const schema = [[[4, 'string', 'schema'], [5, 'i32', columns.length]]];
      for (const c of columns) {
        if (c.type !== 'floats') { schema.push([[1, 'i32', TYPE[c.type]], [3, 'i32', REQUIRED], [4, 'string', c.name]]); continue; }
        schema.push([[3, 'i32', REQUIRED], [4, 'string', c.name], [5, 'i32', 1], [6, 'i32', LIST], [10, 'struct', [[3, 'struct', []]]]]);
        schema.push([[3, 'i32', REPEATED], [4, 'string', 'list'], [5, 'i32', 1]]);
        schema.push([[1, 'i32', TYPE.floats], [3, 'i32', REQUIRED], [4, 'string', 'element']]);
      }
      const rowGroups = groups.map((g) => [
        [1, 'list:struct', g.chunks.map((k) => [[2, 'i64', k.at], [3, 'struct', [
          [1, 'i32', TYPE[k.c.type]], [2, 'list:i32', [PLAIN, RLE]], [3, 'list:string', k.c.type === 'floats' ? [k.c.name, 'list', 'element'] : [k.c.name]],
          [4, 'i32', GZIP], [5, 'i64', k.values], [6, 'i64', k.raw], [7, 'i64', k.packed], [9, 'i64', k.at]]]])],
        [2, 'i64', g.raw], [3, 'i64', g.rows]]);
      const foot = [];
      writeStruct(foot, [[1, 'i32', 1], [2, 'list:struct', schema], [3, 'i64', total], [4, 'list:struct', rowGroups],
        [5, 'list:struct', Object.entries({ ...meta, ...more }).map(([k, v]) => [[1, 'string', k], [2, 'string', String(v)]])], [6, 'string', 'sign 6-compute']]);
      const n = foot.length, tail = Uint8Array.from([...foot, n & 255, (n >> 8) & 255, (n >> 16) & 255, (n >> 24) & 255, ...MAGIC]);
      const out = new Uint8Array(offset + tail.length);
      let at = 0;
      for (const p of [...parts, tail]) { out.set(p, at); at += p.length; }
      return out;
    },
  };
}

/** Levels of bit width 1 from their hybrid bytes (runs, or groups of eight packed bits) → Uint8Array of n */
function readLevels(buf, n) {
  const out = new Uint8Array(n), at = { i: 0 };
  let k = 0;
  while (k < n && at.i < buf.length) {
    const h = readVarint(buf, at);
    if (h & 1) { for (let g = 0; g < h >> 1; g++) { const b = buf[at.i++]; for (let bit = 0; bit < 8 && k < n; bit++) out[k++] = (b >> bit) & 1; } }
    else { const v = buf[at.i++]; out.fill(v, k, Math.min(n, k + (h >> 1))); k += h >> 1; }
  }
  return out;
}

/** bytes: a wavelet as parquetWriter makes it → { meta, rows, columns, data } with every row group put together. */
export async function readParquet(bytes) {
  const end = bytes.length, same = (at) => MAGIC.every((b, i) => bytes[at + i] === b);
  if (end < 12 || !same(0) || !same(end - 4)) throw new Error('parquet: not a Parquet file');
  const size = new DataView(bytes.buffer, bytes.byteOffset + end - 8, 4).getUint32(0, true);
  const foot = readStruct(bytes, { i: end - 8 - size });
  const columns = [], els = foot[2];
  for (let i = 1; i < els.length; i++) {
    if (els[i][5]) { columns.push({ name: text(els[i][4]), type: 'floats' }); i += 2; } // a group: our list of floats
    else columns.push({ name: text(els[i][4]), type: els[i][1] === 1 ? 'int32' : 'float' });
  }
  const pieces = Object.fromEntries(columns.map((c) => [c.name, []]));
  for (const g of foot[4] ?? []) {
    for (const [n, chunk] of g[1].entries()) {
      const c = columns[n], m = chunk[3], at = { i: m[9] }, head = readStruct(bytes, at);
      const body = bytes.subarray(at.i, at.i + head[3]), page = m[4] === GZIP ? await gunzip(body) : body;
      const view = new DataView(page.buffer, page.byteOffset, page.byteLength), values = head[5][1];
      if (c.type !== 'floats') {
        const out = c.type === 'int32' ? new Int32Array(values) : new Float32Array(values);
        for (let i = 0; i < values; i++) out[i] = c.type === 'int32' ? view.getInt32(i * 4, true) : view.getFloat32(i * 4, true);
        pieces[c.name].push(out);
        continue;
      }
      const rl = view.getUint32(0, true), rep = readLevels(page.subarray(4, 4 + rl), values);
      const dl = view.getUint32(4 + rl, true), def = readLevels(page.subarray(8 + rl, 8 + rl + dl), values);
      let p = 8 + rl + dl, row = null;
      const rows = [];
      for (let i = 0; i < values; i++) {
        if (rep[i] === 0) { if (row) rows.push(Float32Array.from(row)); row = []; }
        if (def[i]) { row.push(view.getFloat32(p, true)); p += 4; }
      }
      if (row) rows.push(Float32Array.from(row));
      pieces[c.name].push(rows);
    }
  }
  const data = {};
  for (const c of columns) {
    const all = pieces[c.name];
    if (c.type === 'floats') { data[c.name] = all.flat(); continue; }
    const out = c.type === 'int32' ? new Int32Array(foot[3]) : new Float32Array(foot[3]);
    let at = 0;
    for (const p of all) { out.set(p, at); at += p.length; }
    data[c.name] = out;
  }
  return { meta: Object.fromEntries((foot[5] ?? []).map((kv) => [text(kv[1]), text(kv[2])])), rows: foot[3], columns, data };
}
