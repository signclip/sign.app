// graph-lines.js — the lines of the graph: why two nodes belong together (28.11., user: "Linien können auch durch
//            gleiche Begriffe im context entstehen oder durch das similar modeling … Seiten und Social Media, wobei
//            einzelne Text-strands sich überschneiden, nicht gleich sind, oder gleiche Begriffe drin vorkommen").
//
// Purpose:   four kinds, each shown while its strand is on (10.12., user: „durch Hinterlegen … von visuell, context, line
//            oder auch audio strands sichtbar, wonach welche Verbindungen angezeigt“ – similar-arrange.js strandLines):
//              terms   (context as it stands; Whisper's words once taken over – 10.12.) the same words: every shared word counts by how rare it is
//                      (idf = log(nodes / nodes with the word)), so "Kaffee" joins more than "und"; two texts that
//                      overlap only in part are joined by what they share – a page, a post, a note, a Take alike
//              sound   (audio, 10.12., user: „Audio soll Sound gesamt umfassen, similar“) near by the whole sound: the
//                      sound vector of each take (6-compute/music.js), compared by angle as the model
//              model   (visual) near by the model (vectors of the strands, 3-index/vectors.js): the mean vector of a node,
//                      compared by angle; texts with other words for the same thing are near too
//              links   (a line chosen) joined on purpose: a chain that builds on another, a series that holds both (index weave)
//            Each node keeps its best few lines of each kind (MOST); a line has a weight 0…1.
// In / out:  linesOf(nodes, { kinds, wordsOf, vecOf, soundOf, linksOf }) → [{ a, b, kind, w }] (a < b, node indices)
// Depends:   nothing
// Test:      tests/ui.test.mjs ("the graph's lines …")
// Limits:    terms: words per node from its takes (≤ 60 per node, the most frequent), pairs through an inverted list –
//            40 nodes ≈ 1 ms, 500 ≈ 20 ms (estimate) · model: n² angles of 256 numbers, 500 nodes ≈ 125,000 pairs ≈
//            30 ms · links: as many as the weave holds · ≤ MOST = 3 lines per node and kind · a word of 1 letter or in
//            STOP never counts.

export const KINDS = ['terms', 'sound', 'model', 'links'];
export const MOST = 3, WORDS = 60, MIN = { terms: 0.18, sound: 0.55, model: 0.55, links: 0 };
const STOP = new Set(['und', 'oder', 'der', 'die', 'das', 'ein', 'eine', 'ist', 'mit', 'von', 'zu', 'im', 'in', 'am', 'an', 'auf', 'für', 'the', 'a', 'and', 'or', 'of', 'to', 'is', 'in', 'on', 'for', 'with']);
const norm = (w) => String(w).normalize('NFC').toLocaleLowerCase('de').replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, '');

/** The words of a take: its context words and what was heard in it, each once. */
const clean = (list) => [...new Set((list ?? []).flatMap((w) => String(w).split(/\s+/)).map(norm).filter((w) => w.length > 1 && !STOP.has(w)))];
/** The words of a take's context alone (terms) · the words heard in it alone (heard, 10.12.). */
export const contextWordsOf = (e) => clean(e.words);
export const heardWordsOf = (e) => clean(e.heard);
export const wordsOfEntry = (e) => [...new Set([...(e.words ?? []), ...(e.heard ?? [])].flatMap((w) => String(w).split(/\s+/)).map(norm).filter((w) => w.length > 1 && !STOP.has(w)))];

/** Keep the best few of each node: a line stays when it is among the best MOST of either end. */
function best(pairs, n, most = MOST) {
  const by = Array.from({ length: n }, () => []);
  for (const p of pairs) { by[p.a].push(p); by[p.b].push(p); }
  const keep = new Set();
  for (const list of by) for (const p of list.sort((x, y) => y.w - x.w).slice(0, most)) keep.add(p);
  return [...keep];
}

/** Lines by shared words, weighed by how rare each word is among the nodes. wordsOf(entry) → [word] */
export function termLines(nodes, wordsOf = wordsOfEntry, kind = 'terms') {
  const n = nodes.length, bag = nodes.map((x) => {
    const count = new Map();
    for (const e of x.entries ?? []) for (const w of wordsOf(e)) count.set(w, (count.get(w) ?? 0) + 1);
    return new Set([...count].sort((a, b) => b[1] - a[1]).slice(0, WORDS).map(([w]) => w));
  });
  const holders = new Map();
  bag.forEach((ws, i) => { for (const w of ws) { if (!holders.has(w)) holders.set(w, []); holders.get(w).push(i); } });
  const idf = (w) => Math.log((n + 1) / holders.get(w).length);
  const self = bag.map((ws) => Math.sqrt([...ws].reduce((s, w) => s + idf(w) ** 2, 0)) || 1);
  const sum = new Map();
  for (const [w, list] of holders) {
    if (list.length < 2 || list.length > Math.max(2, n * 0.6)) continue; // shared by (nearly) all: says nothing
    const v = idf(w) ** 2;
    for (let i = 0; i < list.length; i++) for (let j = i + 1; j < list.length; j++) { const id = list[i] * n + list[j]; sum.set(id, (sum.get(id) ?? 0) + v); }
  }
  const pairs = [];
  for (const [id, v] of sum) { const a = Math.floor(id / n), b = id % n, w = v / (self[a] * self[b]); if (w >= MIN[kind]) pairs.push({ a, b, kind, w: Math.min(1, w) }); }
  return best(pairs, n);
}

/** Lines by the model: the mean vector of each node, compared by angle. vecOf(entry) → numbers or null */
export function modelLines(nodes, vecOf, kind = 'model') {
  if (!vecOf) return [];
  const means = nodes.map((x) => {
    let m = null, k = 0;
    for (const e of x.entries ?? []) { // each vector counted at length 1 (10.12., review): one read back from the index (bytes −127…127) and one just computed (≈ ±1) weigh the same
      const v = vecOf(e); if (!v?.length) continue; m ??= new Float64Array(v.length); if (v.length !== m.length) continue;
      let len = 0; for (let i = 0; i < v.length; i++) len += v[i] * v[i]; len = Math.sqrt(len) || 1;
      for (let i = 0; i < v.length; i++) m[i] += v[i] / len; k++;
    }
    if (!m) return null;
    const len = Math.hypot(...m) || 1;
    return m.map((x) => x / len);
  });
  const pairs = [];
  for (let a = 0; a < nodes.length; a++) for (let b = a + 1; b < nodes.length; b++) {
    const p = means[a], q = means[b];
    if (!p || !q) continue;
    let dot = 0; for (let i = 0; i < p.length; i++) dot += p[i] * q[i];
    if (dot >= MIN[kind]) pairs.push({ a, b, kind, w: (dot - MIN[kind]) / (1 - MIN[kind]) });
  }
  return best(pairs, nodes.length);
}

/** Lines joined on purpose. linksOf(entry) → Set of the keys it is joined with; keyOf(entry) its own key. */
export function linkLines(nodes, linksOf, keyOf = (e) => e.chain?.key ?? e.key) {
  if (!linksOf) return [];
  const where = new Map();
  nodes.forEach((x, i) => { for (const e of x.entries ?? []) where.set(keyOf(e), i); });
  const count = new Map();
  nodes.forEach((x, a) => {
    for (const e of x.entries ?? []) for (const k of linksOf(e) ?? []) {
      const b = where.get(k);
      if (b == null || b === a) continue;
      const id = Math.min(a, b) * nodes.length + Math.max(a, b);
      count.set(id, (count.get(id) ?? 0) + 1);
    }
  });
  const top = Math.max(1, ...count.values());
  return best([...count].map(([id, c]) => ({ a: Math.floor(id / nodes.length), b: id % nodes.length, kind: 'links', w: c / top })), nodes.length);
}

/** All lines of the kinds switched on. → [{ a, b, kind, w }] */
export function linesOf(nodes, { kinds = KINDS, wordsOf = contextWordsOf, vecOf = null, soundOf = null, linksOf = null } = {}) {
  return [
    ...(kinds.includes('terms') ? termLines(nodes, wordsOf, 'terms') : []), // the context as it stands – a word of Whisper counts once it is taken over into it, its offers alone do not (10.12., user: „Whisper zeigt zuerst als Vorschlag und erst wenn übernommen“)
    ...(kinds.includes('sound') ? modelLines(nodes, soundOf, 'sound') : []),
    ...(kinds.includes('model') ? modelLines(nodes, vecOf) : []),
    ...(kinds.includes('links') ? linkLines(nodes, linksOf) : []),
  ];
}
