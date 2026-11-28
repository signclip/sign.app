// words.js — finding words the way people type them: the beginning while typing, the plural, a slip of a finger
//            (Textsuche Stufe 1–3, user 28.11.: „Wortanfänge während des Tippens, Wortähnlichkeit, Mehrzahl …“).
//
// Purpose:   similar over context asked for the exact word: "Äpfel" did not find a take of "Apfel", "Apfl" found
//            nothing, and while typing "Ap" nothing was offered. Three steps, all from the words the takes already
//            have (index.tables.context: word → takes), nothing from outside:
//              ① complete(prefix)   words of the takes that begin so, the most used first
//              ② stem(word)         the stem of a German (CISTEM, Weissweiler & Fraser 2017, written anew here) or
//                                   English word: Äpfel → apfel, Bananen → bana, Häuser → hau; same stem = same word
//              ③ spelling           a slip of a finger: words that share a three-letter piece (trigram) are the
//                                   candidates, letters swapped, missing, too many or wrong decide – 1 for a word of
//                                   4–6 letters (the first letter kept), 2 from 7 (Apfl → Apfel, Kaffe → Kaffee,
//                                   Gebaerde → Gebärde; not Apfel → Ampel, 2 for 5 letters; not Haus → Maus)
//            expand(word) gives the words to ask for, each with a weight: the word itself 1, the same stem 0.8, a
//            spelling near it 0.6 × (1 − slips / length). Stufe 4 and 5 (synonyms, broader words, clusters, word clouds) come
//            from a word list or a text model's vectors (6-compute) and plug in here as one more kind of nearness.
// Depends:   nothing (pure)
// Test:      tests/similar.test.mjs ("words")
// Limits:    built once per index (WeakMap): 50,000 words ≈ 30 ms and ≈ 6 MB (stems, trigrams) · complete ≤ 1 ms over
//            50,000 words · a word under 4 letters is matched only whole or by its beginning (too short to guess) ·
//            a slip is looked for only among words that share a trigram and differ in length by ≤ 2 · German and English stems; other languages: the
//            word whole (EXTEND: a stemmer per language, chosen by the app language).

const fold = (w) => String(w ?? '').normalize('NFC').toLowerCase().trim();

/** CISTEM (German), written anew from the paper: umlauts folded, ß = ss, ge- off long words, endings off. */
function stemDe(word, { capital = false } = {}) {
  let w = fold(word).replace(/ü/g, 'u').replace(/ö/g, 'o').replace(/ä/g, 'a').replace(/ß/g, 'ss');
  w = w.replace(/^ge(.{4,})/, '$1');
  w = w.replace(/sch/g, '$').replace(/ei/g, '%').replace(/ie/g, '&'); // kept whole while endings go
  w = w.replace(/(.)\1/g, '$1*'); // a double letter counts as one
  for (;;) {
    if (w.length <= 3) break;
    if (w.length > 5 && /e[mr]$/.test(w)) { w = w.slice(0, -2); continue; }
    if (w.length > 5 && /nd$/.test(w)) { w = w.slice(0, -2); continue; }
    if (!capital && /t$/.test(w)) { w = w.slice(0, -1); continue; }
    if (/[esn]$/.test(w)) { w = w.slice(0, -1); continue; }
    break;
  }
  return w.replace(/(.)\*/g, '$1$1').replace(/&/g, 'ie').replace(/%/g, 'ei').replace(/\$/g, 'sch');
}

/** English: the plural off (berries → berry, boxes → box, apples → apple), nothing more. */
function stemEn(word) {
  const w = fold(word);
  if (w.length > 4 && w.endsWith('ies')) return `${w.slice(0, -3)}y`;
  if (w.length > 4 && /(x|ch|sh|ss)es$/.test(w)) return w.slice(0, -2);
  if (w.length > 3 && w.endsWith('s') && !w.endsWith('ss')) return w.slice(0, -1);
  return w;
}

/** The stem of a word. lang: 'de' (default) or 'en'; a word written with a capital (a German noun) keeps a final t. */
export function stem(word, lang = 'de') {
  if (lang === 'en') return stemEn(word);
  const s = String(word ?? '').trim();
  return stemDe(s, { capital: s.charAt(0) !== s.charAt(0).toLowerCase() });
}

/** The three-letter pieces of a word, with its edges: "apfel" → " ap", "apf", …, "el ". */
export function trigrams(word) {
  const w = ` ${fold(word).replace(/ü/g, 'u').replace(/ö/g, 'o').replace(/ä/g, 'a').replace(/ß/g, 'ss')} `;
  const out = new Set();
  for (let i = 0; i + 3 <= w.length; i++) out.add(w.slice(i, i + 3));
  return out;
}

/** How near two spellings are by their pieces: shared / all (0…1; the candidates for a slip). */
export function nearness(a, b) {
  const x = trigrams(a), y = trigrams(b);
  let both = 0;
  for (const g of x) if (y.has(g)) both++;
  return both / (x.size + y.size - both || 1);
}

/** Slips between two words (letters swapped, missing, too many, wrong – each 1), umlauts as their vowel; stops past `most`. */
export function slips(a, b, most = 2) {
  const x = fold(a).replace(/ü/g, 'u').replace(/ö/g, 'o').replace(/ä/g, 'a').replace(/ß/g, 'ss'), y = fold(b).replace(/ü/g, 'u').replace(/ö/g, 'o').replace(/ä/g, 'a').replace(/ß/g, 'ss');
  if (Math.abs(x.length - y.length) > most) return most + 1;
  let before = null, prev = Array.from({ length: y.length + 1 }, (_, j) => j);
  for (let i = 1; i <= x.length; i++) {
    const row = [i];
    let low = i;
    for (let j = 1; j <= y.length; j++) {
      const cost = x[i - 1] === y[j - 1] ? 0 : 1;
      let v = Math.min(prev[j] + 1, row[j - 1] + 1, prev[j - 1] + cost);
      if (before && i > 1 && j > 1 && x[i - 1] === y[j - 2] && x[i - 2] === y[j - 1]) v = Math.min(v, before[j - 2] + 1); // two letters swapped
      row.push(v); low = Math.min(low, v);
    }
    if (low > most) return most + 1;
    before = prev; prev = row;
  }
  return prev[y.length];
}

const built = new WeakMap();

/**
 * The words of an index, ready to look up. context: index.tables.context (Map word → Set of keys) · lang.
 * → { words: [{ word, n }] (most used first), byStem: Map, byGram: Map, lang }
 */
export function wordsOf(context, lang = 'de') {
  const had = built.get(context);
  if (had && had.size === context.size && had.lang === lang) return had.value;
  const words = [...context].map(([word, keys]) => ({ word, n: keys?.size ?? keys?.length ?? 0 })).sort((a, b) => b.n - a.n || a.word.localeCompare(b.word));
  const byStem = new Map(), byGram = new Map();
  for (const { word } of words) {
    const s = stem(word, lang);
    byStem.set(s, [...(byStem.get(s) ?? []), word]);
    if (word.length >= 4) for (const g of trigrams(word)) { if (!byGram.has(g)) byGram.set(g, new Set()); byGram.get(g).add(word); }
  }
  const value = { words, byStem, byGram, lang };
  built.set(context, { size: context.size, lang, value });
  return value;
}

/** ① While typing: the words of the takes that begin with prefix, the most used first. → [{ word, n }] */
export function complete(ws, prefix, { limit = 8 } = {}) {
  const p = fold(prefix);
  if (!p) return [];
  const out = [];
  for (const w of ws.words) { if (w.word.startsWith(p) && w.word !== p) { out.push(w); if (out.length >= limit) break; } }
  return out;
}

/**
 * The words to ask for when someone writes `word`: itself (1), the same stem (0.8), a spelling near it
 * (0.6 × (1 − slips / length); 1 slip for 4–6 letters, 2 from 7). → [{ word, weight, why: 'same' | 'stem' | 'spelling' }], best first
 */
export function expand(ws, word, { most = 6 } = {}) {
  const w = fold(word);
  if (!w) return [];
  const out = new Map([[w, { word: w, weight: 1, why: 'same' }]]);
  for (const other of ws.byStem.get(stem(word, ws.lang)) ?? []) if (!out.has(other)) out.set(other, { word: other, weight: 0.8, why: 'stem' });
  if (w.length >= 4) {
    const allowed = w.length >= 7 ? 2 : 1, seen = new Set();
    for (const g of trigrams(w)) for (const other of ws.byGram.get(g) ?? []) if (!out.has(other) && Math.abs(other.length - w.length) <= allowed && (allowed > 1 || other[0] === w[0])) seen.add(other); // a short word keeps its first letter (Haus is no slip of Maus)
    const close = [...seen].map((other) => ({ other, d: slips(w, other, allowed) })).filter((x) => x.d <= allowed)
      .map((x) => ({ ...x, k: 1 - x.d / Math.max(w.length, x.other.length) })).sort((a, b) => b.k - a.k).slice(0, most);
    for (const { other, k } of close) out.set(other, { word: other, weight: Math.round(60 * k) / 100, why: 'spelling' });
  }
  return [...out.values()].sort((a, b) => b.weight - a.weight);
}

/**
 * What combine.js asks for, from the words someone wrote: each word with its stems and spellings, every word of a take
 * counted once at its best weight. → [{ kind: 'x', words: [word], weight }]
 */
export function sourcesFor(ws, written, { weight = 1 } = {}) {
  const best = new Map();
  for (const word of written) for (const e of expand(ws, word)) best.set(e.word, Math.max(best.get(e.word) ?? 0, e.weight * weight));
  return [...best].map(([w, k]) => ({ kind: 'x', words: [w], weight: k }));
}
