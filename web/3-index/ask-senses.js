// ask-senses.js — every sense asked together (17.12., user: „überlege dir dazu welche verschiedenen Details welche Eigenschaften
//            es gibt und setze sie zusammen“ · „entwickelt das abstrakt strukturell“): conditions on any senses, the counts of every sense under
//            all the other conditions, and the moments inside the takes where all of them hold at once.
//
// Purpose:   one question = conditions, each on one sense (senses.js), combined: every sense must hold (and), the values
//            given for one sense are alternatives (or), `not` turns a condition into „without“. A condition is
//              { sense, is: [values] }            these values ('n_…', 'v', 'kaffee'; for a dune also a coarser cell o_…)
//              { sense, starts: 'kaf' }           values that begin so (words, labels, names)
//              { sense, from, to }                num from … to (to excluded): ms of a date, ms of a length, bytes …
//              { sense, step, is: [groups] }      the group at a step: '2026.11' at month, '0' (Sunday) at weekday …
//            and `store` asks for the sharing point a take lies in. Every take is a chain (sense is: take · line …):
//            its own rows answer for its chain, the rows of its strands answer through its strand rows (ref).
//              ask(q)              → { takes: [{ u, key, store, path, t, n, label, chambers, newest, newestPath }], n } –
//                                     a take is its first chamber with the rows of all above it (chambers: true = every
//                                     chamber on its own); ordered by a sense with a number (date first, the newest first)
//              count(q, wanted)    → { 'date@month': [{ value, n }], who: [{ value, n, label }], … } – each sense
//                                     counted under every condition but its own: a rail shows what else it could be
//              moments(q, us)      → [{ u, spans: [[a, b]] }] – where all conditions hold at once inside each take
//                                     (b = null: to its end); a line can lay exactly these parts
//              alongside(u, o)     → the takes of the same moment: their time in the world overlaps this one's and their
//                                     dune shares its cell at a step – one moment seen from several devices
//              line(q, by)         → the moments of the takes that answer q, ordered along the senses in by (18.12.):
//                                     a timeline, a mapline, a lexicon of every word where it stands, or several at once
// In / out:  askSenses(db) → { ask, count, moments, alongside, line } · q: { where, is = ['take'], chambers = false, order =
//            { sense: 'date', dir: 'desc' }, most = 40, skip = 0, offset = 0 (minutes east of UTC, for time steps) }
// Depends:   senses.js (SENSES, FORMS, cells) · a db from sqlite.js with the tables of tables.js
// Test:      tests/senses.test.mjs
// Limits:    measured 17.12. with 20,000 takes of 50 people at 343 dunes, 8 words each (Node 22, one core; a phone ≈ 3–5 ×):
//            one person 4 ms · one word 2 ms · a word, a person and a month 17 ms · a coarser dune and a length 20 ms ·
//            every take, the newest made first 65 ms · five senses counted 0.3 s (0.6 s under a word asked by two
//            letters, which most takes hold) · alongside 50 ms · the moments of a page ≤ 5 ms · a condition's values
//            ≤ 999 (SQLite's bound values) · counts per sense ≤ `most` values (default 200) · moments read the spans of
//            the takes given (default: the first page of ask) · SQL steers the order of joins by CROSS JOIN and
//            INDEXED BY: its own guess went through every row of a sense (17.12., 4.9 s instead of 5 ms).

import { SENSES, FORMS, pathOfCell, stepOfCell, pathAt, cellOfPath } from './senses.js';

const marks = (list) => list.map(() => '?').join(',');
const norm = (w) => String(w).normalize('NFC').toLowerCase();
const after = (prefix) => prefix.slice(0, -1) + String.fromCharCode(prefix.charCodeAt(prefix.length - 1) + 1);
const BASE = { coarse: 10, fine: 2 };

const known = (sense) => {
  if (sense === 'store') return { form: 'id', on: 'store' };
  const s = SENSES[sense];
  if (!s?.on) throw new Error(`the index reads no sense ${sense}`);
  return s;
};

/** One condition → SQL over the row s and its values. Words are asked as written (NFC, lower case). */
function test(c, values, offset) {
  const s = known(c.sense), form = FORMS[s.form], parts = [];
  const words = s.form === 'word' ? (v) => norm(v) : (v) => v;
  if (c.is && c.step == null && s.form === 'cell') { // a dune by cells of any step: each at its own step
    const or = [];
    for (const o of c.is) {
      const step = stepOfCell(o), path = pathOfCell(o);
      if (step == null || path == null) continue;
      or.push(`(s.num >> ${3 * (15 - step)}) = ?`); values.push(pathAt(path, step));
    }
    parts.push(or.length ? `(${or.join(' OR ')})` : '0');
  } else if (c.is && c.step != null) {
    const list = s.form === 'cell' ? c.is.map((o) => (typeof o === 'number' ? o : pathAt(pathOfCell(o), c.step))) : s.form === 'word' ? c.is.map(norm) : c.is.map(String);
    parts.push(`${form.sql(c.step, offset)} IN (${marks(list)})`); values.push(...list);
  } else if (c.is) { parts.push(`s.value IN (${marks(c.is)})`); values.push(...c.is.map((v) => String(words(v)))); }
  if (c.starts != null) { const w = words(c.starts); parts.push('s.value >= ? AND s.value < ?'); values.push(w, after(w)); }
  if (c.from != null) { parts.push('s.num >= ?'); values.push(c.from); }
  if (c.to != null) { parts.push('s.num < ?'); values.push(c.to); }
  return parts.length ? parts.join(' AND ') : '1';
}

/** The takes (u of their chains) one condition finds. */
function takesOf(c, values, offset) {
  const s = known(c.sense);
  if (s.on === 'store') { values.push(...c.is); return `SELECT i.u FROM sense i WHERE i.sense = 'is' AND i.store IN (${marks(c.is)})`; }
  values.push(c.sense);
  const t = test(c, values, offset);
  return s.on === 'chain'
    ? `SELECT s.u FROM sense s WHERE s.sense = ? AND ${t}`
    : `SELECT r.u FROM sense s CROSS JOIN sense r ON r.ref = s.u AND r.ref <> '' AND r.sense = 'strand' WHERE s.sense = ? AND ${t}`; // CROSS: the found rows first, then their takes
}

/** The chains that answer: what they are, takes (first chambers) or every chamber, every condition (but those on `leave`). */
function candidates(q, values, leave = null) {
  const { where = [], is = ['take'], chambers = false, offset = 0 } = q;
  const sql = [`SELECT DISTINCT i.u FROM sense i WHERE i.sense = 'is' AND i.value IN (${marks(is)})`];
  values.push(...is);
  if (!chambers) sql.push("AND EXISTS (SELECT 1 FROM sense t WHERE t.u = i.u AND t.sense = 'nautilus')"); // a take: its first chamber (settle)
  for (const c of where) {
    if (c.sense === leave) continue;
    sql.push(`AND i.u ${c.not ? 'NOT IN' : 'IN'} (${takesOf(c, values, offset)})`);
  }
  return sql.join(' ');
}

/** A group's value as the reader sees it: a cell's o_, an amount's span. */
function shown(sense, step, g) {
  const s = known(sense);
  if (s.form === 'cell') return { value: cellOfPath(Number(g), step ?? 5) };
  if (s.form === 'amount') { const base = BASE[step ?? 'coarse'], i = Number(g); return { value: i, from: i < 0 ? 0 : base ** i, to: i < 0 ? 1 : base ** (i + 1) }; }
  return { value: g };
}

export function askSenses(db) {
  return {
    /** The takes that hold every condition, a page of them. → { takes, n } */
    async ask(q = {}) {
      const { order = { sense: 'date', dir: 'desc' }, most = 40, skip = 0 } = q;
      const values = [], c = candidates(q, values);
      known(order.sense);
      const dir = order.dir === 'asc' ? 'ASC' : 'DESC', by = SENSES[order.sense]?.form === 'word' ? 'min(o.value)' : 'max(o.num)';
      if (!(most > 0)) return { takes: [], n: Number((await db.all(`WITH c AS MATERIALIZED (${c}) SELECT count(*) AS n FROM c`, values))[0].n) };
      const page = await db.all(`WITH c AS MATERIALIZED (${c}) SELECT c.u, (SELECT ${by} FROM sense o WHERE o.u = c.u AND o.sense = ?) AS o, count(*) OVER () AS n FROM c ORDER BY o IS NULL, o ${dir}, c.u LIMIT ? OFFSET ?`, [...values, order.sense, most, skip]);
      const n = page.length ? page[0].n : Number((await db.all(`WITH c AS MATERIALIZED (${c}) SELECT count(*) AS n FROM c`, values))[0].n); // a page behind the last: count alone
      const us = page.map((r) => r.u);
      const tops = new Map(us.length ? (await db.all(`SELECT u, max(ref) AS newest, max(num) AS chambers FROM sense WHERE sense = 'nautilus' AND u IN (${marks(us)}) GROUP BY u`, us)).map((r) => [r.u, r]) : []);
      const all = [...new Set([...us, ...[...tops.values()].map((r) => r.newest)])];
      const rows = all.length ? await db.all(`SELECT u, key, store, path, t, n, label FROM entry WHERE u IN (${marks(all)}) AND kind = 'chain' AND text IS NOT NULL`, all) : [];
      const byU = new Map(); for (const r of rows) if (!byU.has(r.u)) byU.set(r.u, r);
      return {
        takes: us.map((u) => { const top = tops.get(u); return { u, ...(byU.get(u) ?? {}), chambers: Number(top?.chambers ?? 1), newest: top?.newest ?? u, newestPath: byU.get(top?.newest ?? u)?.path ?? null }; }),
        n: Number(n),
      };
    },

    /** How many takes each value of each wanted sense has, under all conditions but the sense's own. wanted: [{ sense, step, most }] */
    async count(q = {}, wanted = []) {
      const out = {}, offset = q.offset ?? 0;
      for (const w of wanted.map((x) => (typeof x === 'string' ? { sense: x } : x))) {
        const s = known(w.sense), form = FORMS[s.form], values = [], c = candidates(q, values, w.sense), most = w.most ?? 200;
        const g = s.on === 'store' ? 'i.store' : w.step != null ? form.sql(w.step, offset) : s.form === 'cell' ? form.sql(5) : s.form === 'amount' ? form.sql('coarse') : 's.value';
        const join = s.on === 'store' ? "CROSS JOIN sense i ON i.u = c.u AND i.sense = 'is'" // CROSS: the takes first, then their rows by u
          : s.on === 'chain' ? 'CROSS JOIN sense s ON s.u = c.u AND s.sense = ?'
          : "CROSS JOIN sense r ON r.u = c.u AND r.sense = 'strand' AND r.ref <> '' CROSS JOIN sense s ON s.u = r.ref AND s.sense = ?";
        if (s.on !== 'store') values.push(w.sense);
        const rows = await db.all(`WITH c AS MATERIALIZED (${c}) SELECT ${g} AS g, count(DISTINCT c.u) AS n FROM c ${join} GROUP BY g ORDER BY n DESC, g LIMIT ?`, [...values, most]);
        let list = rows.map((r) => ({ ...shown(w.sense, w.step, r.g), n: Number(r.n) }));
        if (w.sense === 'who' && list.length) { // names only for reading (G8): the label each person wrote last
          const names = new Map((await db.all(`SELECT n, max(label) AS label FROM entry WHERE n IN (${marks(list)}) GROUP BY n`, list.map((x) => x.value))).map((r) => [r.n, r.label]));
          list = list.map((x) => ({ ...x, label: names.get(x.value) ?? null }));
        }
        out[w.step != null ? `${w.sense}@${w.step}` : w.sense] = list;
      }
      return out;
    },

    /** Where inside each take every condition holds at once. us: the takes (default: the first page of ask). → [{ u, spans }] */
    async moments(q = {}, us = null) {
      const takes = us ?? (await this.ask(q)).takes.map((t) => t.u), where = (q.where ?? []).filter((c) => !c.not && c.sense !== 'store');
      if (!takes.length) return [];
      const spans = new Map(takes.map((u) => [u, null])); // null: the whole take
      for (const c of where) {
        const values = [], s = known(c.sense);
        values.push(c.sense);
        const t = test(c, values, q.offset ?? 0);
        const sql = s.on === 'chain'
          ? `SELECT s.u AS take, s.a, s.b FROM sense s INDEXED BY sense_u WHERE s.sense = ? AND ${t} AND s.u IN (${marks(takes)})`
          : `SELECT r.u AS take, s.a, s.b FROM sense r INDEXED BY sense_u CROSS JOIN sense s INDEXED BY sense_u ON s.u = r.ref AND s.sense = ? WHERE r.sense = 'strand' AND r.ref <> '' AND ${t} AND r.u IN (${marks(takes)})`; // by the takes given · values in the order they stand: the sense, the test, the takes
        const found = new Map();
        for (const r of await db.all(sql, [...values, ...takes])) (found.get(r.take) ?? found.set(r.take, []).get(r.take)).push(r.a < 0 ? [0, null] : [Number(r.a), r.b == null ? Number(r.a) : Number(r.b)]);
        for (const u of takes) spans.set(u, cut(spans.get(u), found.get(u) ?? []));
      }
      return takes.map((u) => ({ u, spans: spans.get(u) ?? [[0, null]] })).filter((m) => m.spans.length);
    },

    /**
     * A line laid along senses (18.12., user: „Mit MetadatenStrands-Line meine ich alle Strands in einer Dimensionskombination
     * der Metadaten … nach den Metadaten lassen sich lines (multidimensionale lines) legen z.b. Timeline · Verallgemeinert
     * abstrakt“): the senses in `by` span a room; every take that answers q stands in it with its moments (where every
     * condition holds), split into the parts where one value of each sense holds; the line orders them by the first sense
     * at its step, inside one step by its value, then by the next sense, then by the date the take was made.
     *   by [{ sense: 'date' }]                         a timeline · [{ sense: 'dune', step: 4 }] a mapline
     *   by [{ sense: 'context' }]                      every word where it is said or written, as a lexicon
     *   by [{ sense: 'who' }, { sense: 'date', step: 'month' }]  each someone, inside by months …
     * A take with two values of a sense (two someones, words at two moments) stands at each; one without stands last.
     * → { parts: [{ u, a, b, at: [{ value, group }] }], runs: [{ depth, from, to, group }], n } – a part: a span of a take
     *   (b null = to its end), at: per sense its value and its group at the step (null: the take has none) · runs: where
     *   each step of each sense begins and ends along the line (from, to = indices of parts) · n: takes that answer q
     */
    async line(q = {}, by = [{ sense: 'date' }], { most = 200 } = {}) {
      const dims = by.map((d) => (typeof d === 'string' ? { sense: d } : d));
      for (const d of dims) { const f = FORMS[known(d.sense).form]; if (d.step != null && !f.steps.includes(d.step)) throw new Error(`no step ${d.step} in the form ${known(d.sense).form}`); }
      const asked = await this.ask({ ...q, most }), takes = asked.takes.map((t) => t.u);
      if (!takes.length) return { parts: [], runs: [], n: asked.n };
      let parts = (await this.moments(q, takes)).flatMap((m) => m.spans.map(([a, b]) => ({ u: m.u, a, b, at: [] })));
      const made = await rowsOf('date', takes);
      for (const d of dims) {
        const rows = await rowsOf(d.sense, takes), next = [];
        for (const p of parts) {
          const list = rows.get(p.u) ?? [];
          if (!list.length) { next.push({ ...p, at: [...p.at, null] }); continue; }
          for (const r of list) {
            const piece = r.a < 0 ? [p.a, p.b] : overlap([p.a, p.b], [r.a, r.b ?? r.a]);
            if (piece) next.push({ u: p.u, a: piece[0], b: piece[1], at: [...p.at, { raw: r, ...groupOf(d, r, q.offset ?? 0) }] });
          }
        }
        parts = next;
      }
      const dateOf = (u) => made.get(u)?.[0]?.num ?? null;
      parts.sort((x, y) => {
        for (let i = 0; i < dims.length; i += 1) { const c = cmpAt(x.at[i], y.at[i]); if (c) return c; }
        return cmp(dateOf(x.u), dateOf(y.u)) || cmp(x.a, y.a) || (x.u < y.u ? -1 : x.u > y.u ? 1 : 0);
      });
      const runs = [];
      dims.forEach((d, depth) => {
        let from = 0;
        for (let i = 1; i <= parts.length; i += 1) {
          const same = i < parts.length && parts[i].at.slice(0, depth + 1).every((g, k) => (g?.key ?? null) === (parts[i - 1].at[k]?.key ?? null));
          if (!same) { runs.push({ depth, from, to: i - 1, group: parts[from].at[depth]?.group ?? null }); from = i; }
        }
      });
      return { parts: parts.map((p) => ({ u: p.u, a: p.a, b: p.b, at: p.at.map((g) => (g ? { value: g.raw.value, group: g.group } : null)) })), runs, n: asked.n };

      /** The rows of one sense for these takes → Map(take → [{ value, num, a, b }]), each once. */
      async function rowsOf(sense, us) {
        const s = known(sense), out = new Map(), seen = new Set();
        const sql = s.on === 'store' ? `SELECT i.u AS take, i.store AS value, NULL AS num, -1 AS a, NULL AS b FROM sense i INDEXED BY sense_u WHERE i.sense = 'is' AND i.u IN (${marks(us)})`
          : s.on === 'chain' ? `SELECT s.u AS take, s.value, s.num, s.a, s.b FROM sense s INDEXED BY sense_u WHERE s.sense = ? AND s.u IN (${marks(us)})`
          : `SELECT r.u AS take, s.value, s.num, s.a, s.b FROM sense r INDEXED BY sense_u CROSS JOIN sense s INDEXED BY sense_u ON s.u = r.ref AND s.sense = ? WHERE r.sense = 'strand' AND r.ref <> '' AND r.u IN (${marks(us)})`;
        for (const r of await db.all(sql, s.on === 'store' ? us : [sense, ...us])) {
          const k = `${r.take}|${r.value}|${r.a}|${r.b}`;
          if (seen.has(k)) continue;
          seen.add(k);
          (out.get(r.take) ?? out.set(r.take, []).get(r.take)).push({ value: r.value, num: r.num == null ? null : Number(r.num), a: Number(r.a), b: r.b == null ? null : Number(r.b) });
        }
        return out;
      }
    },

    /** The takes of the same moment as u: their time in the world overlaps, their dune shares its cell at `step`. */
    async alongside(u, { step = 4, slack = 60000, most = 40 } = {}) {
      const [me] = await db.all("SELECT d.num AS t0, (SELECT max(l.num) FROM sense l WHERE l.u = d.u AND l.sense = 'length') AS len, (SELECT max(o.num) FROM sense o WHERE o.u = d.u AND o.sense = 'dune') AS path FROM sense d WHERE d.u = ? AND d.sense = 'date' LIMIT 1", [u]);
      if (!me || me.t0 == null) return [];
      if (!FORMS.cell.steps.includes(step)) throw new Error(`no step ${step} in the form cell`);
      const t0 = Number(me.t0), t1 = t0 + Number(me.len ?? 0), values = [], c = candidates({}, values);
      const near = me.path == null ? '' : `AND EXISTS (SELECT 1 FROM sense o WHERE o.u = d.u AND o.sense = 'dune' AND (o.num >> ${3 * (15 - step)}) = ?)`;
      const rows = await db.all(`SELECT DISTINCT d.u, d.num AS t FROM sense d WHERE d.sense = 'date' AND d.u <> ? AND d.num < ?
          AND d.num + coalesce((SELECT max(l.num) FROM sense l WHERE l.u = d.u AND l.sense = 'length'), 0) > ? ${near}
          AND d.u IN (${c}) ORDER BY d.num LIMIT ?`, [u, t1 + slack, t0 - slack, ...(me.path == null ? [] : [pathAt(Number(me.path), step)]), ...values, most]);
      return rows.map((r) => ({ u: r.u, t: Number(r.t) }));
    },
  };
}

/** Spans held so far (null = the whole take) cut by the spans of one more condition → what both hold. */
function cut(held, more) {
  const open = (x) => (x[1] == null ? Infinity : x[1]);
  if (!more.length) return [];
  if (held == null) return merge(more);
  const out = [];
  for (const a of held) for (const b of merge(more)) {
    const from = Math.max(a[0], b[0]), to = Math.min(open(a), open(b));
    if (to > from || (to === from && (a[0] === a[1] || b[0] === b[1]))) out.push([from, to === Infinity ? null : to]);
  }
  return merge(out);
}
function merge(spans) {
  const s = [...spans].sort((x, y) => x[0] - y[0]), out = [];
  for (const x of s) {
    const last = out.at(-1), end = (v) => (v == null ? Infinity : v);
    if (last && x[0] <= end(last[1])) last[1] = end(x[1]) > end(last[1]) ? x[1] : last[1];
    else out.push([x[0], x[1]]);
  }
  return out;
}

/** Two spans (b null = open to the end) → the part both hold, or null. A point (a = b) inside a span counts. */
function overlap([a1, b1], [a2, b2]) {
  const end = (v) => (v == null ? Infinity : v), from = Math.max(a1, a2), to = Math.min(end(b1), end(b2));
  if (to < from) return null;
  return [from, to === Infinity ? null : to];
}
/** A row's group at the dimension's step, and what it is ordered by. */
function groupOf(d, r, offset) {
  const s = SENSES[d.sense] ?? { form: 'id' }, form = FORMS[s.form];
  const raw = ['time', 'amount', 'cell'].includes(s.form) ? r.num : r.value;
  if (raw == null || !form.group) return { key: String(r.value), group: r.value, order: r.value, within: r.value };
  const g = s.form === 'time' ? form.group(raw, d.step ?? 'day', offset) : s.form === 'cell' ? form.group(raw, d.step ?? 5) : s.form === 'amount' ? form.group(raw, d.step ?? 'coarse') : s.form === 'word' ? form.group(raw, d.step ?? 'word') : raw;
  return { key: String(g), group: shown(d.sense, d.step ?? (s.form === 'cell' ? 5 : s.form === 'amount' ? 'coarse' : null), g).value, order: g, within: raw };
}
function cmp(x, y) { if (x == null && y == null) return 0; if (x == null) return 1; if (y == null) return -1; return x < y ? -1 : x > y ? 1 : 0; }
function cmpAt(x, y) { if (!x && !y) return 0; if (!x) return 1; if (!y) return -1; return cmp(x.order, y.order) || cmp(x.within, y.within); }
