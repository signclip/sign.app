// sqlite.js — one SQLite database on this device (21.11., user: the index has one form everywhere, SQLite).
//
// Purpose:   openDevice() in the browser and the APK's WebView: a worker (sqlite-worker.js) loads SQLite as
//            WebAssembly (SQLITE_LIBRARY, from lib/ beside the app like whisper and h3, put there at build) and keeps
//            the database in the browser's own wavelet system (OPFS, VFS "opfs-sahpool": needs no special server
//            headers, so it runs on GitHub Pages and in the WebView). fromNode() gives the same four calls over
//            node:sqlite, for the tests. Whoever holds a db does not know which of the two it is.
//              all(sql, params) → rows as objects · run(sql, params) → { changes } · exec(sql) · close()
//            keepForm() (30.11.): every group of tables says which form it has (a number in the code, raised by one
//            with any change to its columns). The database keeps the number it was built with (table `form`); a
//            build that finds another one drops that group — its creator makes it anew and whoever fills it reads
//            everything again. Nothing is lost: all of it is computed, never the truth. One number per group, so a
//            change to the index tables leaves the parts beside them (the only ones that cost the network).
// Depends:   browser Worker + OPFS (Chrome/WebView ≥ 108, Safari ≥ 16.4) or node:sqlite (Node ≥ 22.5)
// Test:      tests/index.test.mjs (through merged.js, with node:sqlite), tests/tables.test.mjs (keepForm)
// Limits:    the library ≈ 1.5 MB (≈ 0.6 MB compressed), loaded once, then from the browser cache · the first call
//            waits for it (≤ 15 s, then an error: the caller falls back) · one database wavelet per name, open in one
//            tab at a time (a second tab falls back to wavelets) · a call
//            ≈ 0.1–1 ms plus the hop to the worker (≈ 0.1 ms).

export const SQLITE_LIBRARY = new URL('../lib/sqlite/index.mjs', import.meta.url).href; // beside the app (27.11., IMPORTS.md)

const queues = new WeakMap(); // db → what holds it now
/**
 * One transaction at a time on a database (22.12.): a transaction is many awaits, and the tables, the vectors of the sound
 * and every sharing point's filling write into the same database – a BEGIN inside another one was refused, and that
 * sharing point's takes were missing until the next build, 5 min later. → alone(job) → Promise(what job gives)
 */
export function aloneOn(db) {
  return (job) => { const run = (queues.get(db) ?? Promise.resolve()).then(job, job); queues.set(db, run.catch(() => {})); return run; };
}

/** The same calls over a node:sqlite DatabaseSync (tests). */
export function fromNode(db) {
  return {
    all: async (sql, params = []) => db.prepare(sql).all(...params),
    run: async (sql, params = []) => { const r = db.prepare(sql).run(...params); return { changes: Number(r.changes) }; },
    exec: async (sql) => { db.exec(sql); },
    close: async () => db.close(),
  };
}

/**
 * These tables have this form. group: their name in the table `form` · form: the number in the code ·
 * tables: what leaves when the database holds another number (their indexes leave with them).
 * No number kept = an unknown form: dropped like another one. Call it before CREATE TABLE IF NOT EXISTS,
 * which never changes a table that is already there. → true when the tables were dropped (and something was there)
 */
export async function keepForm(db, group, form, tables) {
  await db.exec('CREATE TABLE IF NOT EXISTS form (tables TEXT PRIMARY KEY, form INTEGER NOT NULL) WITHOUT ROWID');
  const [row] = await db.all('SELECT form FROM form WHERE tables = ?', [group]);
  if (row && Number(row.form) === form) return false;
  let had = false;
  for (const t of tables) { had ||= (await db.all("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = ?", [t])).length > 0; await db.exec(`DROP TABLE IF EXISTS ${t}`); } // first the tables, then the number: stopped in between, the next start drops again
  await db.run('INSERT OR REPLACE INTO form (tables, form) VALUES (?, ?)', [group, form]);
  return had;
}

/** The waits before the database is asked for again when another page still holds it (22.12.), in ms: 6 s in all. */
export const AGAIN_MS = [0, 150, 300, 600, 1200, 1800, 2000];
/** Is it held by another page: the app just reloaded (another person of this device, a new build) lets go of it only a moment later. */
export const heldElsewhere = (err) => /access ?handle|NoModificationAllowed/i.test(String(err?.message ?? err));

/** The database of this device in the browser. name: its wavelet in OPFS. → { all, run, exec, close } */
export function openDevice(name = 'sign-index.sqlite', { timeoutMs = 15000, library = SQLITE_LIBRARY } = {}) {
  const waiting = new Map();
  let n = 0, worker = null, closed = false;
  const failAll = (msg) => { for (const w of waiting.values()) w.no(new Error(msg)); waiting.clear(); };
  const begin = () => {
    worker = new Worker(new URL('./sqlite-worker.js', import.meta.url), { type: 'module' });
    worker.onmessage = ({ data }) => {
      const w = waiting.get(data.id);
      if (!w) return;
      waiting.delete(data.id);
      if (data.error) w.no(new Error(data.error)); else w.ok(data.result);
    };
    worker.onerror = (e) => failAll(`sqlite worker: ${e.message || 'failed'}`);
  };
  const ask = (op, sql, params) => new Promise((ok, no) => {
    const id = ++n;
    waiting.set(id, { ok, no });
    worker.postMessage({ id, op, sql, params, name, library });
    setTimeout(() => { if (waiting.delete(id)) no(new Error(`sqlite: no answer in ${timeoutMs} ms`)); }, timeoutMs);
  });
  // a failed start stays failed in its worker: a new one tries again (22.12.: after a reload the whole session went without
  // the tables – nothing of any sharing point in Similar)
  const ready = (async () => {
    let last = null;
    for (const ms of AGAIN_MS) {
      if (ms) await new Promise((go) => setTimeout(go, ms));
      if (closed) break;
      begin();
      try { await ask('exec', 'SELECT 1', []); return; } catch (err) { last = err; worker.terminate(); if (!heldElsewhere(err)) break; }
    }
    throw last ?? new Error('closed');
  })();
  ready.catch(() => {}); // every call says so
  const call = (op, sql, params) => ready.then(() => ask(op, sql, params));
  return {
    all: (sql, params = []) => call('all', sql, params),
    run: (sql, params = []) => call('run', sql, params),
    exec: (sql) => call('exec', sql, []),
    close: async () => { closed = true; failAll('closed'); worker?.terminate(); },
  };
}
