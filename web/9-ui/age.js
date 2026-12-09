// age.js — how new a take is, as a colour (02.12., user: „das Datum in der Wolke durch Farbigkeit darstellen wie in der
//            PDF, von Grau älter bis neu, und die Leiste auch diesen farbigen Touch“).
//
// Purpose:   one scale for the context map on the emergency sheet (view/sheet-context.js), the cards of Similar (their
//            edge, paint-similar.js) and the date's rail (each period's bar): teal for when – dark this week, lighter the
//            month, the quarter, the year – and grey for older or unknown.
// In / out:  ageOf(at, now) → 0 … 4 · ageInk(at, now) → colour · AGES = [[days, colour]]
// Depends:   nothing
// Test:      tests/alike.test.mjs ("age")
// Limits:    five steps: ≤ 7 days, ≤ 30, ≤ 91, ≤ 365, older (and no date).

export const AGES = Object.freeze([[7, '#2f9aa0'], [30, '#6fbcc0'], [91, '#a6d6d8'], [365, '#d0e9ea'], [Infinity, '#d6d3cd']]);
export const ageOf = (at, now = Date.now()) => (at == null || !Number.isFinite(at) || at <= 0 ? AGES.length - 1 : AGES.findIndex(([d]) => (now - at) / 86_400_000 < d));
export const ageInk = (at, now = Date.now()) => AGES[ageOf(at, now)][1];
