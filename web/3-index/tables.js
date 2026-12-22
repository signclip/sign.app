// tables.js — the tables of the index in SQLite: step 2 of "the index has one form everywhere" (merged.js is step 1).
//
// Purpose:   index.js keeps its tables in memory and reads every .sign again at each start: fine up to ~10⁵ Takes
//            (100–150 MB). Here the same tables lie in the database of the reader — the device, a server beside a
//            large sharing point, atlas — and a question reads only the rows it needs.
//              folder   store · folder · stamp                what was read, and in which state (names and sizes)
//              copy     store · path · u                      every wavelet by its name: where copies lie
//              entry    key · u · kind · n · label · t · o · store · path · below · top · lead · flags · text
//                       :x strands and chains with their head and text; strands a chain only names, with their kind
//              sense    sense · value · u · a · b · num · ref  every sense of every wavelet (17.12., senses.js): its words
//                       (the sense context, before 17.12. a table of its own), who, dune, date, strands, length, size …
//                       – a take = its chain's rows and those of its strands (ref); asked together through ask-senses.js
//              weave    key · by                              what points to what (defines, came from, builds on)
//              flow     key · t · f · w · kind · bytes · n    the streams of the flow chains (17.12., 1-model/flow-line.js)
//            Their form has a number (TABLES_FORM, 30.11.): a database built by another form is emptied here and
//            filled again from the parts – 20,000 Takes ≈ 4.5 s in Node, a phone ≈ 14–23 s, once per such build.
//            asks() (30.11.): one sharing point asked from the tables with the questions and answers of atolls – what
//            9-ui/lantern.js needs to show a sharing point that is not in memory; fillSource() fills such a one folder
//            by folder. Since 04.12. (inTables, limit('index.memory') = 0) every sharing point but the device's own
//            LocalStorage lands here, small ones too. On the device the database of merged.js holds both (parts and tables, each with its form).
//            Every row carries its store and folder: a folder that changed is taken out and read in again, nothing
//            else is touched; a sharing point whose access is gone leaves with one statement (forget).
//            The rows come from the same reading as the tables in memory (Index.addText), so both say the same.
//            Finding: words by an ordered table (a whole word, or everything that starts with some letters),
//            then narrowed in the same statement by who, where it lies, when and what.
// Depends:   a db from sqlite.js (browser or node), index.js (the reading), 1-model/wavelet-name.js
// Test:      tests/tables.test.mjs
// Limits:    measured 26.11. with 20,000 Takes of one person (Node 22, one core; a phone ≈ 3–5 ×):
//            on disk ≈ 5 KB per Take (texts, names, the long keys in every table): 20,000 ≈ 100 MB, 10⁶ ≈ 5 GB — so a
//            device keeps what it may read, and the whole of a very large sharing point is asked from outside (step 4) ·
//            first reading 4.5 s, a later start with nothing new ≈ 1 s (the listings and parts; no row written) ·
//            a question for a word 0.2 ms, by first letters 6 ms, a month without words 22 ms; one person's rows
//            (entry_who, 01.12.) 0.05 ms instead of 4 ms (100,000 rows, 50 persons, measured); a word that stands
//            in every Take (the language) with another word 80 ms: it reads all its rows ·
//            17.12. with the sense table, the same 20,000 takes before and after (8 words, a fifth with a chamber on top):
//            on disk 9.8 → 13.2 KB a take (sense 4.5 KB: 22.5 rows a take with its two indexes; entry 5 KB; parts 1.5 KB) ·
//            first reading 9.8 → 13.7 s, then settle 1.3 s · a word in similar 0.7 ms as before ·
//            ambers are not checked here yet: `trust()` of index.js still needs every ambered text; until that step
//            a reader that must check keeps using buildIndex · months in facets() are UTC months.
// EXTEND(S14, index): the same tables as wavelets that never change inside a sharing point (step 3), read from outside
//            page by page (step 4).

import { Index, isBare } from './index.js';
import { folderOf, readThroughParts, cachePrefix, PARTS, BESIDE } from './parts.js';
import { readName } from '../1-model/wavelet-name.js';
import { readWavelet } from '../1-model/wavelet.js';
import { uOf } from '../1-model/ids.js';
import { keepForm, aloneOn } from './sqlite.js';
import { SENSES, chainIs, chainRows, contextRows, likenessRows } from './senses.js';
import { askSenses } from './ask-senses.js';

/**
 * Does a sharing point land in these tables instead of the index in memory? (04.12., user: „gerne überall SQL“ – SQLite on
 * the device for every sharing point it can reach, the small ones too.) size: the bytes of its parts · memory:
 * limit('index.memory') – 0 = every one; above 0 only those whose parts are larger (as before 04.12. with 32 MiB).
 */
export const inTables = (size, memory) => memory === 0 || size > memory;

/** The form of the tables below: raise it by one with every change to TABLES or COLUMNS (sqlite.js keepForm). */
export const TABLES_FORM = 5; // 2 (17.12.): the table flow · 3 (17.12.): the table sense instead of context, entry.u · 4 (17.12.): the senses echo and shared · 5 (22.12.): entry.flags says bare and words – raise it as well when a reader in senses.js changes

export const TABLES = [
  'CREATE TABLE IF NOT EXISTS folder (store TEXT NOT NULL, folder TEXT NOT NULL, stamp TEXT NOT NULL, PRIMARY KEY (store, folder)) WITHOUT ROWID',
  'CREATE TABLE IF NOT EXISTS copy (store TEXT NOT NULL, path TEXT NOT NULL, folder TEXT NOT NULL, u TEXT, size INTEGER, PRIMARY KEY (store, path)) WITHOUT ROWID',
  'CREATE INDEX IF NOT EXISTS copy_u ON copy (u)',
  'CREATE TABLE IF NOT EXISTS entry (key TEXT NOT NULL, store TEXT NOT NULL, folder TEXT NOT NULL, u TEXT, kind TEXT, n TEXT, label TEXT, t TEXT, o TEXT, path TEXT, below TEXT, top TEXT, lead TEXT, flags TEXT, text TEXT, PRIMARY KEY (key, store, folder)) WITHOUT ROWID',
  'CREATE INDEX IF NOT EXISTS entry_u ON entry (u)',
  'CREATE INDEX IF NOT EXISTS entry_where ON entry (store, folder)',
  'CREATE INDEX IF NOT EXISTS entry_when ON entry (t)',
  'CREATE INDEX IF NOT EXISTS entry_who ON entry (n)', // a person's Takes (01.12.): without it, every row is read
  'CREATE INDEX IF NOT EXISTS entry_below ON entry (below)',
  // a = -1: the whole take · ref = '' when the row points nowhere (a key column may not be empty in a table without rowid)
  'CREATE TABLE IF NOT EXISTS sense (sense TEXT NOT NULL, value TEXT NOT NULL, u TEXT NOT NULL, store TEXT NOT NULL, folder TEXT NOT NULL, a INTEGER NOT NULL, b INTEGER, num INTEGER, ref TEXT NOT NULL, PRIMARY KEY (sense, value, u, store, folder, a, ref)) WITHOUT ROWID',
  'CREATE INDEX IF NOT EXISTS sense_u ON sense (u, sense, num)', // num inside: a take's date, length, dune read from the index alone (17.12.: without it SQLite went through every row of the sense)
  "CREATE INDEX IF NOT EXISTS sense_ref ON sense (ref, sense) WHERE ref <> ''", // a strand → its takes, a chamber → the one above, a take → its lines
  'CREATE INDEX IF NOT EXISTS sense_where ON sense (store, folder)',
  'CREATE TABLE IF NOT EXISTS weave (key TEXT NOT NULL, by TEXT NOT NULL, store TEXT NOT NULL, folder TEXT NOT NULL, PRIMARY KEY (key, by, store, folder)) WITHOUT ROWID',
  'CREATE INDEX IF NOT EXISTS weave_where ON weave (store, folder)',
  'CREATE TABLE IF NOT EXISTS flow (key TEXT NOT NULL, store TEXT NOT NULL, folder TEXT NOT NULL, t INTEGER NOT NULL, f TEXT NOT NULL, w TEXT NOT NULL, kind TEXT NOT NULL, bytes INTEGER, n INTEGER, PRIMARY KEY (key, store, folder, t, f, w, kind)) WITHOUT ROWID',
  'CREATE INDEX IF NOT EXISTS flow_when ON flow (t)',
  'CREATE INDEX IF NOT EXISTS flow_where ON flow (store, folder)',
];
const KEPT = ['copy', 'entry', 'sense', 'weave', 'flow'];
const ALL = Object.keys(SENSES).filter((k) => SENSES[k].on && SENSES[k].chamber === 'all'); // what every chamber hands to its take (settle)
const SETTLE_SOME = 20000; // settle(only): up to so many u's touched, only their takes are renewed; beyond, every take (17.12.)

const norm = (w) => String(w).normalize('NFC').toLowerCase();
const after = (prefix) => prefix.slice(0, -1) + String.fromCharCode(prefix.charCodeAt(prefix.length - 1) + 1); // first text behind everything that starts with prefix
const marks = (list) => list.map(() => '?').join(',');
const nameOf = (path) => path.slice(path.lastIndexOf('/') + 1);
const uOfKey = (key) => /\bu_[0-9A-Z]+/.exec(key ?? '')?.[0] ?? null; // the u_ of a key: the short handle every table shares with the names

/** The state of a folder as listed: how many wavelets, their sizes, their names. The same listing, the same stamp. */
export function stampOf(wavelets) {
  let h = 2166136261, bytes = 0;
  for (const f of [...wavelets].sort((a, b) => (a.path < b.path ? -1 : 1))) {
    bytes += f.size ?? 0;
    for (const c of `${nameOf(f.path)}:${f.size ?? 0};`) h = Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0;
  }
  return `${wavelets.length}:${bytes}:${h.toString(36)}`;
}

/** The rows of one folder, read exactly as index.js reads (one Index, taken apart). files: [{ path, size, text? }] */
export function rowsOf(store, folder, wavelets) {
  const ix = new Index(), rows = { copy: [], entry: [], sense: [], weave: [], flow: [] }, skipped = [];
  const senses = (u, list) => { for (const r of list) rows.sense.push([r.sense, r.value, u, store, folder, r.a, r.b, r.num, r.ref]); };
  for (const f of wavelets) {
    const named = readName(nameOf(f.path));
    rows.copy.push([store, f.path, folder, named?.u ?? null, f.size ?? 0]);
    if (f.text == null || f.path.endsWith('sharing-point.sign')) continue;
    if (named?.kind === 'k' && named.u) { const k = likenessRows(f.text); if (k) { senses(named.u, k); continue; } } // a likeness is JSON (17.12.)
    try { ix.addText(f.text, { store, path: f.path, text: f.text }); } catch (err) { skipped.push({ path: f.path, error: String(err.message ?? err) }); }
  }
  const { strands, chains, weave, takes, similar, flows } = ix.tables;
  const head = (e) => [e.head?.id?.n ?? null, e.head?.['@'] ?? null, e.head?.["'t"] ?? null, e.head?.id?.o ?? null, e.from?.path ?? null];
  for (const s of strands.values()) {
    const u = uOfKey(s.key);
    rows.entry.push([s.key, store, folder, u, s.kind, ...head(s), null, null, s.lead?.join(' ') || null, null, s.from?.text ?? null]);
    if (u && s.kind === 'x' && s.from?.text) senses(u, contextRows(s.from.text));
  }
  for (const c of chains.values()) {
    const u = uOfKey(c.key), flags = [takes.has(c.key) && 'take', similar.has(c.key) && 'similar'].filter(Boolean).join(' ')
      || (isBare({ defs: c.defs, rows: c.lines }) ? 'bare' : c.below && [...c.defs.values()].some((d) => d.kind === 'x' && d.id) ? 'words' : null); // bare: a take without context · words: a chamber above that carries the context (22.12., asks)
    rows.entry.push([c.key, store, folder, u, 'chain', ...head(c), c.below, c.lines[0]?.text ?? null, null, flags, c.from?.text ?? null]);
    if (u) senses(u, chainRows(c, chainIs(c, { waiting: takes.has(c.key), similar: similar.has(c.key), flow: flows.has(c.key) })));
  }
  for (const [key, by] of weave) for (const b of by) rows.weave.push([key, b, store, folder]);
  for (const [key, entries] of flows) for (const e of entries) rows.flow.push([key, store, folder, e.t, e.from, e.to, e.kind, e.bytes, e.n]); // 17.12.
  return { rows, skipped };
}

const COLUMNS = {
  copy: ['store', 'path', 'folder', 'u', 'size'],
  entry: ['key', 'store', 'folder', 'u', 'kind', 'n', 'label', 't', 'o', 'path', 'below', 'top', 'lead', 'flags', 'text'],
  sense: ['sense', 'value', 'u', 'store', 'folder', 'a', 'b', 'num', 'ref'],
  weave: ['key', 'by', 'store', 'folder'],
  flow: ['key', 'store', 'folder', 't', 'f', 'w', 'kind', 'bytes', 'n'],
};

/** The tables on db. → { anew, fill, folders, drop, forget, asks, similar, words, entry, copies, weave, above, facets, count } */
export async function tablesOf(db) {
  const anew = await keepForm(db, 'tables', TABLES_FORM, ['folder', ...KEPT, 'context']); // another build's form: empty tables, no stamp – the next fill reads every folder again (context: the words until form 3)
  for (const sql of TABLES) await db.exec(sql);

  /** Many rows in few statements (200 rows each: a first reading of 20,000 Takes is ~2,000 statements, not 300,000). */
  const insert = async (table, rows) => {
    const cols = COLUMNS[table], one = `(${marks(cols)})`;
    for (let i = 0; i < rows.length; i += 200) {
      const some = rows.slice(i, i + 200);
      await db.run(`INSERT OR IGNORE INTO ${table} (${cols.join(', ')}) VALUES ${some.map(() => one).join(',')}`, some.flat());
    }
  };
  /** A folder's rows out; with `touched`, the u's they named go into it (settle then renews only their takes). */
  const clear = async (store, folder, touched = null) => {
    if (touched) for (const r of await db.all('SELECT DISTINCT u FROM sense WHERE store = ? AND folder = ? UNION SELECT u FROM copy WHERE store = ? AND folder = ? AND u IS NOT NULL', [store, folder, store, folder])) touched.add(r.u);
    for (const t of KEPT) await db.run(`DELETE FROM ${t} WHERE store = ? AND folder = ?`, [store, folder]);
  };
  // one writer at a time (17.12.): fills of several sharing points run side by side (app.js), each a transaction of many awaits;
  // the vectors in the same database wait in the same row (22.12., sqlite.js aloneOn)
  const alone = aloneOn(db);

  const shaped = (r) => ({
    key: r.key, kind: r.kind === 'chain' ? undefined : r.kind, chain: r.kind === 'chain',
    head: r.t || r.n ? { id: { n: r.n, o: r.o }, '@': r.label, "'t": r.t } : null,
    from: r.path ? { store: r.store, path: r.path } : null,
    below: r.below, top: r.top, lead: r.lead ? r.lead.split(' ') : [], flags: r.flags ? r.flags.split(' ') : [], text: r.text,
  });

  /** who · where it lies · when · what → SQL and its values (as passes() in 7-similar/filter.js). */
  const narrowed = ({ persons = [], sharingPoints = [], time = null, kinds = [] } = {}) => {
    const sql = ['e.text IS NOT NULL'], values = [];
    if (persons.length) { sql.push(`e.n IN (${marks(persons)})`); values.push(...persons); }
    if (sharingPoints.length) { sql.push(`e.store IN (${marks(sharingPoints)})`); values.push(...sharingPoints); }
    if (time) { sql.push('substr(e.t, 1, ?) >= ? AND substr(e.t, 1, ?) <= ?'); values.push(time[0].length, time[0], time[1].length, time[1]); }
    if (kinds.length) { sql.push(`(e.kind = 'chain' OR e.kind IN (${marks(kinds)}))`); values.push(...kinds); }
    return { sql: sql.join(' AND '), values };
  };

  /** settle() alone: see there. only: the u's whose rows changed (null or many: every take anew). */
  async function settleAll(only = null) {
    const some = only != null && only.size <= SETTLE_SOME;
    if (only != null && !only.size) return;
    const into = 'INSERT OR IGNORE INTO sense (sense, value, u, store, folder, a, b, num, ref)';
    const within = (col) => (some ? ` AND ${col} IN (SELECT u FROM temp.touched)` : '');
    await db.exec('BEGIN');
    try {
      if (some) {
        // the chains whose takes change: those touched, the chains of touched strands, the lines that lay them, and every chamber below and above
        await db.exec('DROP TABLE IF EXISTS temp.touched');
        await db.exec('CREATE TEMP TABLE touched (u TEXT PRIMARY KEY) WITHOUT ROWID');
        const list = [...only];
        for (let i = 0; i < list.length; i += 400) { const part = list.slice(i, i + 400); await db.run(`INSERT OR IGNORE INTO temp.touched (u) VALUES ${part.map(() => '(?)').join(',')}`, part); }
        await db.run("INSERT OR IGNORE INTO temp.touched SELECT r.u FROM temp.touched t CROSS JOIN sense r ON r.ref = t.u AND r.ref <> '' AND r.sense IN ('strand', 'line')");
        await db.run("INSERT OR IGNORE INTO temp.touched SELECT l.ref FROM temp.touched t CROSS JOIN sense l ON l.u = t.u AND l.sense = 'line' AND l.ref <> ''"); // a touched line: its elements' takes are read again too
        await db.run(`WITH RECURSIVE dn(u, n) AS (SELECT u, 0 FROM temp.touched UNION SELECT b.ref, dn.n + 1 FROM dn CROSS JOIN sense b ON b.u = dn.u AND b.sense = 'below' AND b.ref <> '' WHERE dn.n < 10000)
          INSERT OR IGNORE INTO temp.touched SELECT u FROM dn`);
        await db.run(`WITH RECURSIVE up(u, n) AS (SELECT u, 0 FROM temp.touched UNION SELECT b.u, up.n + 1 FROM up CROSS JOIN sense b ON b.ref = up.u AND b.ref <> '' AND b.sense = 'below' WHERE up.n < 10000)
          INSERT OR IGNORE INTO temp.touched SELECT u FROM up`);
        await db.run("DELETE FROM sense WHERE folder = '' AND u IN (SELECT u FROM temp.touched)");
      } else {
        const stores = await db.all("SELECT store FROM folder UNION SELECT store FROM sense WHERE sense = 'nautilus'"); // every sharing point with settled rows: each one holds takes
        for (const { store } of stores) await db.run("DELETE FROM sense WHERE store = ? AND folder = ''", [store]); // by sense_where, never through every row
      }
      // every chain → its first chamber held here (the chain below out of reach counts as none) and how far down it lies
      await db.exec('DROP TABLE IF EXISTS temp.chamber');
      await db.exec('CREATE TEMP TABLE chamber (top TEXT NOT NULL, take TEXT NOT NULL, n INTEGER NOT NULL)');
      await db.run(`WITH RECURSIVE down(top, at, n) AS (
          SELECT b.u, b.ref, 1 FROM sense b WHERE b.sense = 'below' AND b.ref <> ''${within('b.u')} AND EXISTS (SELECT 1 FROM sense k WHERE k.u = b.ref AND k.sense = 'is')
          UNION
          SELECT d.top, b.ref, d.n + 1 FROM down d CROSS JOIN sense b ON b.u = d.at AND b.sense = 'below' AND b.ref <> ''
          WHERE d.n < 10000 AND EXISTS (SELECT 1 FROM sense k WHERE k.u = b.ref AND k.sense = 'is'))
        INSERT INTO temp.chamber (top, take, n) SELECT top, at, n FROM (SELECT top, at, n, row_number() OVER (PARTITION BY top ORDER BY n DESC) AS k FROM down) WHERE k = 1`);
      await db.exec('CREATE INDEX temp.chamber_top ON chamber (top)');
      // takes: every chain that is no chamber above another – num = its chambers, ref = the newest
      await db.exec('DROP TABLE IF EXISTS temp.tally');
      await db.exec('CREATE TEMP TABLE tally (take TEXT PRIMARY KEY, above INTEGER NOT NULL, newest TEXT NOT NULL) WITHOUT ROWID');
      await db.run(`INSERT INTO temp.tally (take, above, newest) SELECT take, above, top FROM (SELECT take, top, count(*) OVER (PARTITION BY take) AS above,
        row_number() OVER (PARTITION BY take ORDER BY n DESC, top) AS k FROM temp.chamber) WHERE k = 1`);
      await db.run(`${into} SELECT 'nautilus', CAST(1 + coalesce(m.above, 0) AS TEXT), i.u, i.store, '', -1, NULL, 1 + coalesce(m.above, 0), coalesce(m.newest, i.u)
        FROM (SELECT DISTINCT u, store FROM sense WHERE sense = 'is'${within('u')}) i LEFT JOIN temp.tally m ON m.take = i.u
        WHERE NOT EXISTS (SELECT 1 FROM temp.chamber x WHERE x.top = i.u)`);
      // the rows of every chamber above, handed to its take: as they are, their dates as changed
      await db.run(`${into} SELECT DISTINCT CASE WHEN s.sense = 'date' THEN 'changed' ELSE s.sense END, s.value, c.take, s.store, '', s.a, s.b, s.num, s.ref
        FROM temp.chamber c CROSS JOIN sense s ON s.u = c.top AND s.folder <> '' WHERE s.sense = 'date' OR s.sense IN (${marks(ALL)})`, ALL);
      // a line's element also as the take it belongs to – on the line's first chamber
      await db.run(`${into} SELECT DISTINCT 'line', c.take, coalesce(lc.take, l.u), l.store, '', l.a, l.b, NULL, c.take
        FROM sense l CROSS JOIN temp.chamber c ON c.top = l.ref LEFT JOIN temp.chamber lc ON lc.top = l.u
        WHERE l.sense = 'line' AND l.ref <> '' AND l.folder <> ''${within('l.u')}`);
      // the bytes of a take's strands in the same sharing point
      await db.run(`${into} SELECT 'size', CAST(sum(sz) AS TEXT), u, store, '', -1, NULL, sum(sz), '' FROM (
          SELECT DISTINCT r.u, r.store, r.ref, c.size AS sz FROM sense r CROSS JOIN copy c ON c.u = r.ref AND c.store = r.store
          WHERE r.sense = 'strand' AND r.ref <> ''${within('r.u')}) GROUP BY u, store`);
      await db.exec('DROP TABLE temp.chamber');
      await db.exec('DROP TABLE temp.tally');
      if (some) await db.exec('DROP TABLE temp.touched');
      await db.exec('COMMIT');
    } catch (err) { await db.exec('ROLLBACK'); throw err; }
  }

  return {
    /** true when the database held these tables in another form and they were made anew (empty until the next fill). */
    anew,

    /**
     * The wavelets of one sharing point as readThroughParts gives them → the tables. Only folders whose stamp changed
     * are written again. whole: these wavelets are all of the sharing point, so folders no longer listed leave
     * (false when only some folders were read, e.g. this month's). → { folders, changed, skipped }
     */
    async fill(store, wavelets, { whole = true, settle = true } = {}) {
      const byFolder = new Map();
      for (const f of wavelets) (byFolder.get(folderOf(f.path)) ?? byFolder.set(folderOf(f.path), []).get(folderOf(f.path))).push(f);
      const skipped = [], touched = new Set();
      let changed = 0;
      await alone(async () => {
      const known = new Map((await db.all('SELECT folder, stamp FROM folder WHERE store = ?', [store])).map((r) => [r.folder, r.stamp]));
      await db.exec('BEGIN');
      try {
        for (const [folder, list] of byFolder) {
          const stamp = stampOf(list);
          if (known.get(folder) === stamp) continue;
          await clear(store, folder, touched);
          const got = rowsOf(store, folder, list);
          skipped.push(...got.skipped);
          for (const r of got.rows.sense) touched.add(r[2]);
          for (const r of got.rows.copy) if (r[3]) touched.add(r[3]);
          for (const t of KEPT) await insert(t, got.rows[t]);
          await db.run('INSERT OR REPLACE INTO folder (store, folder, stamp) VALUES (?, ?, ?)', [store, folder, stamp]);
          changed += 1;
        }
        if (whole) for (const folder of known.keys()) if (!byFolder.has(folder)) { await clear(store, folder, touched); await db.run('DELETE FROM folder WHERE store = ? AND folder = ?', [store, folder]); changed += 1; }
        await db.exec('COMMIT');
      } catch (err) { await db.exec('ROLLBACK'); throw err; }
      });
      if (changed && settle) await this.settle(touched);
      return { folders: byFolder.size, changed, skipped, touched };
    },

    /**
     * The senses computed from other rows (17.12.), over all sharing points at once – rows of folder '':
     *   nautilus  a take is its first chamber (the chain below out of reach counts as none): one row each, num = how many
     *             chambers it has, ref = the newest of them (ask-senses.js asks takes through these rows)
     *   chambers  the take gets the rows of every chamber above it: the senses with chamber 'all' as they are (strands,
     *             words through them, who, device, length …), their dates as changed – each in the sharing point it lies in
     *   line      a line's element (a chamber) also as the take it belongs to: the lines that lay a take, whatever chamber
     *   size      the bytes of a take's strands that lie in the same sharing point as its strand rows (copy, by their u)
     * Measured 17.12. (Node 22, one core): 20,000 takes, a fifth with a chamber above ≈ 1.3 s, of it 0.4 s taking out the
     * rows before; it waits for every fill in progress and runs once after a fill that changed something.
     * only: the u's a fill or drop touched (≤ SETTLE_SOME) – only their takes are renewed: the chains of those strands,
     * the lines that lay them and their elements, every chamber below and above (one take of 20,000 ≈ 0.6 s with its fill).
     */
    settle(only = null) { return alone(() => settleAll(only)); },

    /** The folders of a sharing point as the tables hold them. → Map(folder → stamp) */
    async folders(store) { return new Map((await db.all('SELECT folder, stamp FROM folder WHERE store = ?', [store])).map((r) => [r.folder, r.stamp])); },

    /** A folder that is no longer listed leaves with its rows. */
    drop(store, folder) { return alone(async () => { const touched = new Set(); await clear(store, folder, touched); await db.run('DELETE FROM folder WHERE store = ? AND folder = ?', [store, folder]); return touched; }); },

    /**
     * One sharing point asked from these tables (30.11., user: „was ist mit dem Index auf dem Gerät“): the questions a
     * far sharing point answers from its atolls (atolls.js lantern · timesOf · askTime · bysOf · askBy), with the same
     * answers – so a sharing point that is too large for this device's memory and has no atolls is filled into the
     * tables (fillSource) and asked here, through the same surface (9-ui/lantern.js). Nothing is read from the sharing
     * point for an answer, and memory holds only what was asked: a take's .sign texts come from the rows.
     * keys: () → the texts of the descriptions that announce keys there (lantern.js learns them before the takes count).
     * A take = its context (.x.sign), or – kept without a word – its chain (22.12.: before, such a take was seen by nobody else).
     * Differences to atolls: a word counts as written or, while typing, as the beginning of the last word – the same
     * stem („Kaffees“ for „Kaffee“) is not added; letters are counted by the first character as written, lower case.
     */
    asks(store, { keys = async () => [] } = {}) {
      const X = "e.store = ? AND e.kind = 'x' AND e.text IS NOT NULL";
      // every take: by its context, or by its chain when it has none and got none later (a chamber above with words)
      const TAKE = "e.store = ? AND e.text IS NOT NULL AND (e.kind = 'x' OR (e.flags = 'bare' AND NOT EXISTS (SELECT 1 FROM entry b WHERE b.below = e.key AND b.flags = 'words')))";
      /**
       * Every wavelet of these takes: its :x, the chains that define it, the wavelets of their strands (as a hit of a atoll) – of a take
       * without context its chain and the chambers above. Asked
       * together (22.12.): five statements for all of them – before, about eight per take, each a message to the database's thread
       * (48 takes ≈ 400 messages ≈ 1 s).
       */
      const filesOf = async (xKeys) => {
        if (!xKeys.length) return [];
        const some = async (sql, list, before = [], after = []) => { const rows = []; for (let k = 0; k < list.length; k += 500) { const part = list.slice(k, k + 500); rows.push(...await db.all(sql(marks(part)), [...before, ...part, ...after])); } return rows; };
        const xs = new Map((await some((m) => `SELECT e.key, e.path, e.text, e.kind FROM entry e WHERE ${TAKE} AND e.key IN (${m})`, xKeys, [store])).map((r) => [r.key, r]));
        const bare = [...xs.values()].filter((r) => r.kind === 'chain').map((r) => r.key);
        const chainsOf = new Map(); // take → its chains, from its key to them by weave (CROSS JOIN and + keep that order: 0.1 ms instead of every entry of the sharing point)
        for (const c of await some((m) => `SELECT DISTINCT w.key AS x, e.path, e.text FROM weave w CROSS JOIN entry e ON e.key = w.by WHERE w.key IN (${m}) AND +w.store = ? AND +e.store = w.store AND e.kind = 'chain' AND e.text IS NOT NULL`, xKeys, [], [store])) (chainsOf.get(c.x) ?? chainsOf.set(c.x, []).get(c.x)).push(c);
        for (const key of bare) chainsOf.set(key, [{ path: xs.get(key).path, text: xs.get(key).text, bare: true }]);
        if (bare.length) for (const c of await some((m) => `WITH RECURSIVE up(x, key, n) AS (SELECT e.key, e.key, 0 FROM entry e WHERE e.key IN (${m}) AND +e.store = ? UNION SELECT up.x, b.key, up.n + 1 FROM up CROSS JOIN entry b ON b.below = up.key WHERE up.n < 100)
          SELECT DISTINCT up.x, e.path, e.text FROM up CROSS JOIN entry e ON e.key = up.key WHERE up.n > 0 AND +e.store = ? AND e.text IS NOT NULL`, bare, [], [store, store])) chainsOf.get(c.x)?.push(c);
        const usOf = new Map(); // a chain's text → the u_ it names
        for (const list of chainsOf.values()) for (const c of list) { try { usOf.set(c.path, [...new Set([...readWavelet(c.text).defs.values()].filter((d) => d.id).map((d) => uOf(d.id)))]); } catch { usOf.set(c.path, []); } } // a chain this build cannot read names no file
        const copies = new Map(); // u_ → the wavelets of that name
        for (const r of await some((m) => `SELECT u, path FROM copy WHERE store = ? AND u IN (${m})`, [...new Set([...usOf.values()].flat())], [store])) (copies.get(r.u) ?? copies.set(r.u, []).get(r.u)).push(r.path);
        const signs = [...new Set([...copies.values()].flat())].filter((p) => p.endsWith('.sign'));
        const texts = new Map((await some((m) => `SELECT e.path, e.text FROM entry e WHERE e.store = ? AND e.u IN (${m}) AND e.text IS NOT NULL`, [...new Set(signs.map((p) => readName(nameOf(p))?.u).filter(Boolean))], [store])).map((r) => [r.path, r.text]));
        const wavelets = new Map();
        for (const key of xKeys) {
          const x = xs.get(key);
          if (!x) continue;
          if (x.kind === 'x') wavelets.set(x.path, { path: x.path, text: x.text });
          for (const c of chainsOf.get(key) ?? []) {
            wavelets.set(c.path, { path: c.path, text: c.text, ...(c.bare ? { bare: true } : {}) });
            for (const u of usOf.get(c.path) ?? []) for (const path of copies.get(u) ?? []) {
              if (wavelets.has(path)) continue;
              if (!path.endsWith('.sign')) wavelets.set(path, { path }); else if (texts.get(path) != null) wavelets.set(path, { path, text: texts.get(path) });
            }
          }
        }
        return [...wavelets.values()];
      };
      const answer = async (xKeys, n, more = {}) => ({ files: await filesOf(xKeys), keys: await keys().catch(() => []), n: Number(n), ...more });
      const by = { dune: 'o', who: 'n' };
      return {
        /** The takes that hold the words, the most words first, then the newest: `most` of them from `skip`. → { wavelets, keys, n, words } */
        async ask(words = [], { typing = false, most = 24, skip = 0 } = {}) {
          const asked = [...new Set(words.map(norm).filter(Boolean))];
          if (!asked.length) return { files: [], keys: [], n: 0, words: [] };
          const begins = (i) => typing && i === asked.length - 1;
          const arms = asked.map((w, i) => `SELECT DISTINCT u, ${i} AS asked FROM sense WHERE sense = 'context' AND store = ? AND ${begins(i) ? 'value >= ? AND value < ?' : 'value = ?'}`).join(' UNION ALL ');
          const values = asked.flatMap((w, i) => (begins(i) ? [store, w, after(w)] : [store, w]));
          // + before e.store: the takes are found from the words (by key), never by going through every entry of the sharing point
          const from = `FROM (SELECT u, count(*) AS score FROM (${arms}) GROUP BY u) s JOIN entry e ON e.u = s.u WHERE +${X}`;
          const [{ n }] = await db.all(`SELECT count(DISTINCT e.key) AS n ${from}`, [...values, store]);
          const rows = most > 0 ? await db.all(`SELECT e.key ${from} GROUP BY e.key ORDER BY s.score DESC, e.t DESC, e.key LIMIT ? OFFSET ?`, [...values, store, most, skip]) : [];
          return answer(rows.map((r) => r.key), n, { words: asked });
        },
        /** How many takes per month. → [{ when: '2026.11', n }] */
        async times() {
          return (await db.all(`SELECT substr(e.t, 1, 7) AS w, count(DISTINCT e.key) AS n FROM entry e WHERE ${TAKE} AND e.t IS NOT NULL GROUP BY w ORDER BY w`, [store])).map((r) => ({ when: r.w, n: Number(r.n) }));
        },
        /** The takes of a year, month or day ('2026' · '2026.11' · '2026.11.03'), newest first. → { wavelets, keys, n, days: Map(day → n) } */
        async time(within, { skip = 0, most = 39 } = {}) {
          const w = String(within), span = [store, w, after(w)], T = `${TAKE} AND e.t >= ? AND e.t < ?`;
          const days = new Map((await db.all(`SELECT substr(e.t, 1, 10) AS d, count(DISTINCT e.key) AS n FROM entry e WHERE ${T} GROUP BY d ORDER BY d DESC`, span)).map((r) => [r.d, Number(r.n)]));
          const rows = most > 0 ? await db.all(`SELECT e.key FROM entry e WHERE ${T} GROUP BY e.key ORDER BY e.t DESC, e.key LIMIT ? OFFSET ?`, [...span, most, skip]) : [];
          return answer(rows.map((r) => r.key), [...days.values()].reduce((a, b) => a + b, 0), { days });
        },
        /** How many takes per dune (o_…), per person (n_…) or per first letter. what: 'dune' | 'who' | 'letters' → Map(key → takes) */
        async bys(what) {
          const rows = what === 'letters'
            ? await db.all("SELECT substr(c.value, 1, 1) AS k, count(DISTINCT c.u) AS n FROM sense c WHERE c.sense = 'context' AND c.store = ? GROUP BY k ORDER BY k", [store])
            : by[what] ? await db.all(`SELECT e.${by[what]} AS k, count(DISTINCT e.key) AS n FROM entry e WHERE ${TAKE} AND e.${by[what]} IS NOT NULL GROUP BY k ORDER BY n DESC, k`, [store]) : [];
          return new Map(rows.map((r) => [r.k, Number(r.n)]));
        },
        /** The takes of one dune or one person, newest first. what: 'dune' | 'who' → { wavelets, keys, n } */
        async by(what, key, { skip = 0, most = 39 } = {}) {
          if (!by[what]) throw new Error(`no takes by ${what}`);
          const W = `${TAKE} AND e.${by[what]} = ?`;
          const [{ n }] = await db.all(`SELECT count(DISTINCT e.key) AS n FROM entry e WHERE ${W}`, [store, key]);
          const rows = most > 0 ? await db.all(`SELECT e.key FROM entry e WHERE ${W} GROUP BY e.key ORDER BY e.t DESC, e.key LIMIT ? OFFSET ?`, [store, key, most, skip]) : [];
          return answer(rows.map((r) => r.key), n);
        },
        /** How many takes of this sharing point the tables hold now (0 while its first filling has not come far). */
        async takes() { return Number((await db.all(`SELECT count(DISTINCT e.key) AS n FROM entry e WHERE ${TAKE}`, [store]))[0].n); },
      };
    },

    /** A sharing point whose access is gone leaves with all its rows. → how many entries */
    async forget(store) {
      const changes = await alone(async () => {
        const { changes: n } = await db.run('DELETE FROM entry WHERE store = ?', [store]);
        for (const t of ['copy', 'sense', 'weave', 'flow', 'folder']) await db.run(`DELETE FROM ${t} WHERE store = ?`, [store]);
        return n;
      });
      await this.settle(); // its chambers leave the takes of the others too
      return changes;
    },

    /**
     * similar over context, narrowed. words: [] → everything that passes, newest first; with words → ranked by how
     * many of them an entry holds. starts: true = a word counts when it starts with what was asked ("kaf" finds Kaffee).
     * filters: { persons: [n_], sharingPoints: [name], time: [from, to], kinds: ['x'] } → [{ key, score, entry }]
     */
    async similar({ words = [], filters = {}, limit = 40, starts = false } = {}) {
      const asked = [...new Set(words.map(norm))], n = narrowed(filters);
      if (!asked.length) {
        const rows = await db.all(`SELECT e.* FROM entry e WHERE ${n.sql} GROUP BY e.key ORDER BY e.t DESC, e.kind = 'chain', e.key LIMIT ?`, [...n.values, limit]);
        return rows.map((r) => ({ key: r.key, score: 0, entry: shaped(r) }));
      }
      // one arm per asked word: an entry scores 1 for each asked word it holds, however many of its words start with it
      const arms = asked.map(() => `SELECT DISTINCT u, ? AS asked FROM sense WHERE sense = 'context' AND ${starts ? 'value >= ? AND value < ?' : 'value = ?'}`).join(' UNION ALL ');
      const values = asked.flatMap((w, i) => (starts ? [i, w, after(w)] : [i, w]));
      const rows = await db.all(
        `SELECT e.*, s.score AS score FROM (SELECT u, count(*) AS score FROM (${arms}) GROUP BY u) s JOIN entry e ON e.u = s.u
         WHERE ${n.sql} GROUP BY e.key ORDER BY s.score DESC, e.t DESC, e.key LIMIT ?`, [...values, ...n.values, limit]);
      return rows.map((r) => ({ key: r.key, score: Number(r.score), entry: shaped(r) }));
    },

    /** The words that start with some letters, most used first (the letters at the edge of Similar). → [{ word, count }] */
    async words(start = '', limit = 50) {
      const s = norm(start);
      const rows = s
        ? await db.all("SELECT value AS word, count(DISTINCT u) AS count FROM sense WHERE sense = 'context' AND value >= ? AND value < ? GROUP BY value ORDER BY count DESC, value LIMIT ?", [s, after(s), limit])
        : await db.all("SELECT value AS word, count(DISTINCT u) AS count FROM sense WHERE sense = 'context' GROUP BY value ORDER BY count DESC, value LIMIT ?", [limit]);
      return rows.map((r) => ({ word: r.word, count: Number(r.count) }));
    },

    /** One entry by its key (the row with its text first). → entry or null */
    async entry(key) {
      const [r] = await db.all('SELECT * FROM entry WHERE key = ? ORDER BY text IS NULL LIMIT 1', [key]);
      return r ? shaped(r) : null;
    },

    /** Where the copies of a wavelet lie, by the u_ in its name. → ['store:path'] */
    async copies(u) { return (await db.all('SELECT store, path FROM copy WHERE u = ? ORDER BY store, path', [u])).map((r) => `${r.store}:${r.path}`); },

    /** Keys that point to this one (define it, came from it, build on it). */
    async weave(key) { return (await db.all('SELECT DISTINCT by FROM weave WHERE key = ?', [key])).map((r) => r.by); },

    /** The streams of the flow chains read, from … to (ms), optionally of one store (17.12.) → [{ t, from, to, kind, bytes, n, chain, store }] */
    async flows(from = 0, to = Number.MAX_SAFE_INTEGER, store = null) {
      const rows = await db.all(`SELECT key, store, t, f, w, kind, bytes, n FROM flow WHERE t >= ? AND t <= ?${store ? ' AND store = ?' : ''} ORDER BY t`, store ? [from, to, store] : [from, to]);
      return rows.map((r) => ({ t: Number(r.t), from: r.f, to: r.w, kind: r.kind, bytes: Number(r.bytes), n: Number(r.n), chain: r.key, store: r.store }));
    },

    /** The chains that stand on this one (its echoes, shares, next versions). */
    async above(key) { return (await db.all('SELECT * FROM entry WHERE below = ? GROUP BY key ORDER BY t', [key])).map(shaped); },

    /** What can be chosen: persons, sharing points, months (UTC). */
    async facets() {
      const of = (sql) => db.all(sql);
      return {
        persons: (await of('SELECT n, max(label) AS label, count(DISTINCT key) AS count FROM entry WHERE text IS NOT NULL AND n IS NOT NULL GROUP BY n ORDER BY count DESC')).map((r) => ({ n: r.n, label: r.label, count: Number(r.count) })),
        sharingPoints: (await of('SELECT store AS name, count(DISTINCT key) AS count FROM entry WHERE text IS NOT NULL GROUP BY store ORDER BY count DESC')).map((r) => ({ name: r.name, count: Number(r.count) })),
        months: (await of("SELECT DISTINCT substr(t, 1, 7) AS month FROM entry WHERE t IS NOT NULL ORDER BY month DESC")).map((r) => r.month),
      };
    },

    /** Every sense asked together (17.12., ask-senses.js): conditions, counts per sense under the others, moments. */
    senses: askSenses(db),

    /** How much is kept. → { folders, wavelets, entries, words } */
    async count() {
      const [r] = await db.all("SELECT (SELECT count(*) FROM folder) AS folders, (SELECT count(*) FROM copy) AS files, (SELECT count(DISTINCT key) FROM entry WHERE text IS NOT NULL) AS entries, (SELECT count(DISTINCT value) FROM sense WHERE sense = 'context') AS words");
      return { folders: Number(r.folders), files: Number(r.files), entries: Number(r.entries), words: Number(r.words) };
    },
  };
}

/**
 * Every sharing point into the tables, read through its parts (as buildIndex). stores: [{ name, store, write?, id?, under? }]
 * cache: where this reader keeps parts it may not write into a sharing point. → { read, changed, skipped }
 */
export async function buildTables(tables, stores, { cache = null } = {}) {
  const out = { read: 0, changed: 0, skipped: [] };
  for (const { name, store, write = false, id = null, under = null } of stores) {
    try {
      const got = await readThroughParts(store, { write, under, cache: cache ? { store: cache, prefix: cachePrefix(id ?? name) } : null });
      const filled = await tables.fill(name, got.files, { whole: !under, settle: false });
      out.read += got.read; out.changed += filled.changed;
      out.skipped.push(...[...got.skipped, ...filled.skipped].map((s) => ({ store: name, ...s })));
    } catch (err) { out.skipped.push({ store: name, error: String(err.message ?? err) }); }
  }
  if (out.changed) await tables.settle(); // once, after every sharing point (17.12.)
  return out;
}

/**
 * The LocalStorage of this device in the tables too (17.12.; 04.12., user: „Ja, auch in SQLite“): the index in memory
 * keeps following it take by take for what must answer at once (the line, playing); here every folder it writes,
 * removes or moves into is marked, and `wait` ms after the last change those folders alone are read again through
 * their parts and filled (settle follows the fill). fill(): the whole sharing point, the changed folders (fillSource),
 * at the start and with every build of all. source: { name, store, write, id } · cache: where parts are kept.
 * → { changed(path), flush() → { folders, changed }, fill() }
 * Limits: one flush at a time; a change during a flush comes with the next · one take written into a LocalStorage of
 * 20,000: its three folders read again and its takes settled ≈ 0.6 s (measured 17.12., Node; a phone ≈ 3–5 ×).
 */
export function followFolders(tables, { name, store, write = false, id = null }, { cache = null, wait = 4000, pause = null } = {}) {
  const dirty = new Set(), keep = cache ? { store: cache, prefix: cachePrefix(id ?? name) } : null;
  let timer = null, running = Promise.resolve({ folders: 0, changed: 0 });
  const flush = () => {
    clearTimeout(timer); timer = null;
    running = running.catch(() => {}).then(async () => {
      const some = [...dirty];
      dirty.clear();
      if (!some.length) return { folders: 0, changed: 0 };
      const got = await readThroughParts(store, { write, under: some.map((f) => `${f}/`), cache: keep });
      const mine = new Set(some), files = got.files.filter((f) => mine.has(folderOf(f.path)));
      const gone = some.filter((f) => !files.some((x) => folderOf(x.path) === f));
      for (const f of gone) await tables.drop(name, f); // a folder emptied here leaves
      const filled = await tables.fill(name, files, { whole: false, settle: !gone.length });
      if (gone.length) await tables.settle();
      return { folders: some.length, changed: filled.changed + gone.length };
    });
    return running;
  };
  return {
    changed(path) {
      if (!path?.includes('/') || path.startsWith(PARTS) || path.startsWith(BESIDE)) return;
      dirty.add(folderOf(path));
      clearTimeout(timer);
      timer = setTimeout(() => { flush().catch(() => {}); }, wait);
    },
    flush,
    fill: () => fillSource(tables, { name, store, write, id }, { cache, pause }),
  };
}

const monthIn = (folder) => /\d{4}\.\d{2}/.exec(folder)?.[0] ?? '';
const FIRST = ['chain', 'take/x']; // what a take is found by; the names of its picture, sound and wake after it
const rank = (folder) => { const i = FIRST.findIndex((f) => folder.startsWith(`${f}/`)); return i < 0 ? FIRST.length : i; };
/** Folders in the order they are read (22.12.): the newest month first, in it the chains and the words – before, every month of words came first and the chains last, so a sharing point showed nothing until all of it was in. */
export const newestFirst = (folders) => [...folders].sort((a, b) => monthIn(b).localeCompare(monthIn(a)) || rank(a) - rank(b) || a.localeCompare(b));

/**
 * One large sharing point into the tables, folder by folder (30.11.): one listing of its names and sizes, then only
 * the folders whose stamp changed are read through their parts, `at` folders a time – memory holds those folders'
 * texts, never the sharing point's (buildTables reads all of it at once: ≈ 1.7 KB per take). A folder no longer
 * listed leaves. source: { name, store, write?, id? } · cache: where this reader keeps parts · pause: () → awaited
 * between the steps (the page gets its turn) · onSome (22.12.): awaited after every step while more follow – the newest month is
 * there first and can be shown. → { folders, changed, gone, read, skipped }
 */
export async function fillSource(tables, { name, store, write = false, id = null }, { cache = null, at = 12, pause = null, onSome = null } = {}) {
  const byFolder = new Map(), listed = await store.list();
  for (const f of listed.filter((x) => x.path.includes('/') && !x.path.startsWith(PARTS) && !x.path.startsWith(BESIDE))) (byFolder.get(folderOf(f.path)) ?? byFolder.set(folderOf(f.path), []).get(folderOf(f.path))).push(f);
  const known = await tables.folders(name), out = { folders: byFolder.size, changed: 0, gone: 0, read: 0, skipped: [] };
  for (const folder of known.keys()) if (!byFolder.has(folder)) { await tables.drop(name, folder); out.gone += 1; }
  const due = newestFirst([...byFolder].filter(([folder, list]) => known.get(folder) !== stampOf(list)).map(([folder]) => folder)); // what is asked most comes soonest
  const months = [...new Set(due.map(monthIn))], parts = []; // whole months together: a take is there with everything it names
  for (const m of months) { const mine = due.filter((f) => monthIn(f) === m), last = parts.at(-1); if (last && parts.length > 1 && last.length + mine.length <= at) last.push(...mine); else parts.push(mine); } // the newest month alone, so it shows first
  for (const some of parts) {
    try {
      const got = await readThroughParts(store, { write, listed, under: some.map((f) => `${f}/`), cache: cache ? { store: cache, prefix: cachePrefix(id ?? name) } : null }); // the listing is here (22.12.: every folder was listed a second time)
      const mine = new Set(some), filled = await tables.fill(name, got.files.filter((f) => mine.has(folderOf(f.path))), { whole: false, settle: false });
      out.read += got.read; out.changed += filled.changed;
      out.skipped.push(...[...got.skipped, ...filled.skipped].map((s) => ({ store: name, ...s })));
    } catch (err) { out.skipped.push({ store: name, folders: some, error: String(err.message ?? err) }); }
    if (some !== parts.at(-1) && out.changed) await onSome?.(out);
    await pause?.();
  }
  if (out.changed || out.gone) await tables.settle(); // once, after all its folders (17.12.)
  return out;
}
