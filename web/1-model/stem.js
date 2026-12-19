// stem.js — the stem of a word (17.12., out of 7-similar/words.js): German by CISTEM (Weissweiler & Fraser 2017,
//            written anew), English by its plural endings. Same stem = same word: Äpfel → apfel, Bananen → bana.
//
// Purpose:   two layers ask for it – similar (7-similar/words.js expand) and the index's atolls (3-index/atolls.js).
//            In the model it serves both; a lower number never reaches up (app [Code Mobile - Sync to Repo Sign.App]/README.md).
// In / out:  stem(word, lang = 'de') → the stem, lower case, umlauts folded
// Depends:   nothing (pure)
// Test:      tests/similar.test.mjs ("words")
// Limits:    German and English; other languages: the word whole, lower case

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
