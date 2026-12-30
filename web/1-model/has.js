// has.js — which parts this app came with (28.12., user: „In sign.lite legen und da webapp“).
//
// Purpose:   the whole app has every part: OUT is empty. The Lite copy is the same code without some of them (lite/parts.mjs);
//            lite/make.mjs writes their names in here. Whoever draws a sign that leads to a part asks has() first, so no sign
//            leads nowhere: ◎ in Similar and in the whole line, the map's band at Similar's top edge, „Karte“ by voice.
// Depends:   –
// Test:      tests/lite.test.mjs
// Limits:    a part is asked for by its name in lite/parts.mjs: models · map · swarm · direct connection · amber · dcp

export const OUT = Object.freeze([]);
export const has = (part) => !OUT.includes(part);
