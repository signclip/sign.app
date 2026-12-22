// colours.js — the tones of the app: six things, each in the pastel I choose for it.
//
// Purpose:   22.12. (user: „Farb Auswahlen öffnen, rund schön Pastelltöne · Mit schematischer appskizze wo welcher
//            Farbton“). look.css holds the app's colours as variables, a family per
//            thing (DESIGN „colours“: five pastels, one meaning each). A tone { h, s } turns a whole family at once:
//              h   the hue in degrees (OKLCH) – every colour of the family turns by as much as the tone lies from the
//                  family's own hue, so what was apart stays apart
//              s   how strong: 1 = as strong as look.css has it, 0 = grey, up to 1.2
//            The lightness of every colour stays as it is: text on a chip reads as well in lilac as in coral (the test
//            holds the contrast at every hue). Nothing chosen = nothing set: look.css as it stands, to the digit.
//              THINGS     take · similar · context · sharing · swarm · ground – where each colour is seen: the sketch
//                         (colour-ring.js). The swarm is blue like similar until it gets a tone of its own (22.12., user:
//                         „Mit Sharingpoints und swarm ist unklar wenn das neben similar liegt“)
//              wear       one colour in a tone → the colour · pastel: a tone as a dot of the ring
//              worn       a colour the code writes itself (a nesting's edge, a glow on the canvas), as its thing wears it now
//              applyTones everything chosen onto the page; the originals are read from look.css, light and dark alike
//            Green for what is grabbed (--hold) stays: it says a state, no thing.
// Depends:   nothing (applyTones: the page)
// Test:      tests/colours.test.mjs
// Limits:    sRGB: a hue that cannot be as strong at that lightness is as strong as it can be (cyan below L 0.6 ≈ 2/3) ·
//            ≈ 30 variables, ≈ 0.2 ms to work out, one style pass of the page per change · the printed sheets keep their own.

export const THINGS = Object.freeze(['take', 'similar', 'context', 'sharing', 'swarm', 'ground']);

/** The variables of look.css each thing wears. A new colour there belongs to one of them, or says a state. */
export const FAMILY = Object.freeze({
  take: ['--rc', '--rc-stroke', '--c-head', '--c-now', '--c-next', '--c-later', '--b-now', '--b-next', '--b-later', '--ink', '--mark'],
  similar: ['--sc', '--sc-stroke', '--sc-ink', '--sc-deep', '--sc-mid', '--heap-blue'],
  context: ['--nest', '--nest-b', '--nest-paper', '--nest-in', '--nest-in2', '--meta', '--meta-b', '--meta-on', '--meta-open', '--meta-ink', '--heap-sand'],
  sharing: ['--mint', '--mint-b', '--mint-ink', '--mint-now'],
  swarm: ['--sw', '--sw-stroke', '--sw-ink', '--sw-deep'],
  ground: ['--rest', '--bg', '--line'],
});
/** Where each thing stands on the ring as look.css has it. */
export const ORIGINAL = Object.freeze({ take: { h: 37, s: 1 }, similar: { h: 250, s: 1 }, context: { h: 88, s: 1 }, sharing: { h: 168, s: 1 }, swarm: { h: 250, s: 1 }, ground: { h: 89, s: 0.2 } });
export const MOST = 1.2; // the strongest a tone gets
const GROUND = { c: 0.034, '--bg': 0.5 }; // the ground is nearly grey: its strength counts from here, not from the 0.007 it has; the window's ground half of it

// ---------- a colour as lightness, strength, hue (OKLCH, Björn Ottosson 2020) ----------
const lin = (v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
const gam = (v) => (v <= 0.0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - 0.055);
const wrap = (h) => ((h % 360) + 360) % 360;
/** '#rgb' | '#rrggbb' | 'rgb(r, g, b)' → [r, g, b] 0…1, or null */
function rgbOf(text) {
  const t = String(text ?? '').trim();
  if (/^#[0-9a-f]{3}$/i.test(t)) return [1, 2, 3].map((i) => parseInt(t[i] + t[i], 16) / 255);
  if (/^#[0-9a-f]{6}$/i.test(t)) return [1, 3, 5].map((i) => parseInt(t.slice(i, i + 2), 16) / 255);
  const m = /^rgba?\(\s*(\d+)[,\s]+(\d+)[,\s]+(\d+)/.exec(t);
  return m ? m.slice(1, 4).map((x) => Number(x) / 255) : null;
}
/** A colour → { l: 0…1, c: strength, h: degrees } or null when it is none this reads. */
export function toLch(text) {
  const rgb = rgbOf(text);
  if (!rgb) return null;
  const [r, g, b] = rgb.map(lin);
  const L = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b), M = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b), S = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  const A = 1.9779984951 * L - 2.428592205 * M + 0.4505937099 * S, B = 0.0259040371 * L + 0.7827717662 * M - 0.808675766 * S;
  return { l: 0.2104542553 * L + 0.793617785 * M - 0.0040720468 * S, c: Math.hypot(A, B), h: wrap((Math.atan2(B, A) * 180) / Math.PI) };
}
function rgbAt(l, c, h) {
  const a = c * Math.cos((h * Math.PI) / 180), b = c * Math.sin((h * Math.PI) / 180);
  const L = (l + 0.3963377774 * a + 0.2158037573 * b) ** 3, M = (l - 0.1055613458 * a - 0.0638541728 * b) ** 3, S = (l - 0.0894841775 * a - 1.291485548 * b) ** 3;
  return [4.0767416621 * L - 3.3077115913 * M + 0.2309699292 * S, -1.2684380046 * L + 2.6097574011 * M - 0.3413193965 * S, -0.0041960863 * L - 0.7034186147 * M + 1.707614701 * S];
}
const fits = (rgb) => rgb.every((v) => v >= -0.0005 && v <= 1.0005);
/** { l, c, h } → '#rrggbb'; stronger than a screen shows at that lightness: as strong as it can. */
export function toHex({ l, c, h }) {
  let k = c;
  if (!fits(rgbAt(l, c, h))) { let lo = 0, hi = c; for (let i = 0; i < 14; i++) { k = (lo + hi) / 2; if (fits(rgbAt(l, k, h))) lo = k; else hi = k; } k = lo; }
  return `#${rgbAt(l, k, h).map((v) => Math.round(255 * gam(Math.min(1, Math.max(0, v)))).toString(16).padStart(2, '0')).join('')}`;
}

// ---------- a tone ----------
/** Any input → a tone { h: 0…360, s: 0…MOST }, or null (= as look.css has it). */
export function toneOf(x) {
  if (!x || typeof x !== 'object' || !Number.isFinite(x.h)) return null;
  return { h: Math.round(wrap(x.h) * 10) / 10, s: Math.round(Math.min(MOST, Math.max(0, Number.isFinite(x.s) ? x.s : 1)) * 100) / 100 };
}
/** What is kept (settings.colours) → { thing: tone } with only what was chosen. */
export function tonesOf(input) {
  const out = {};
  for (const t of THINGS) { const tone = toneOf(input?.[t]); if (tone) out[t] = tone; }
  return out;
}
/** The tone a thing is in: chosen, or its own. */
export const toneNow = (thing, tones = {}) => tones[thing] ?? ORIGINAL[thing];

/** One colour of a thing in a tone: its lightness stays, its hue turns with the family, its strength × s. No tone = the same colour. */
export function wear(colour, thing, tone, name = null) {
  const o = tone && toLch(colour);
  if (!o) return colour;
  const own = ORIGINAL[thing];
  if (thing === 'ground') return toHex({ l: o.l, c: GROUND.c * tone.s * (GROUND[name] ?? 1), h: tone.h });
  return toHex({ l: o.l, c: o.c * tone.s, h: wrap(o.h + tone.h - own.h) });
}
/** A tone as a dot of the ring: one lightness for all hues, paler as it gets weaker. */
export const pastel = ({ h, s }) => toHex({ l: 0.957 - 0.09 * Math.min(1, s), c: 0.08 * s, h });
/** The line round a dot, and a thread, in that tone: the same hue, deeper. */
export const deeper = ({ h, s }) => toHex({ l: 0.72, c: 0.11 * Math.max(0.12, s), h });

// ---------- on the page ----------
let now = {}; // what is worn now: { thing: tone }
const memo = new Map();
/** A colour the code writes itself, as its thing wears it now (nothing chosen: the same colour). */
export function worn(colour, thing) {
  const tone = now[thing];
  if (!tone) return colour;
  const key = `${thing}|${colour}|${tone.h}|${tone.s}`;
  if (!memo.has(key)) { if (memo.size > 400) memo.clear(); memo.set(key, wear(colour, thing, tone)); }
  return memo.get(key);
}

const dark = () => Boolean(globalThis.matchMedia?.('(prefers-color-scheme: dark)').matches);
let own = {}; // look.css as it is, read once per scheme: { light: { name: colour }, dark: … }
/**
 * Everything chosen onto the page: the variables of each chosen thing set at the root, the rest left to look.css. The
 * originals are read from look.css itself (with nothing set), so there is one source, and the dark scheme brings its own.
 * bar: the browser's bar takes the ground's tone too (index.html theme-color). → the variables set { name: colour }
 */
export function applyTones(tones, { root = globalThis.document?.documentElement, style = (el) => globalThis.getComputedStyle(el), scheme = dark() ? 'dark' : 'light', bar = globalThis.document?.querySelector?.('meta[name="theme-color"]') } = {}) {
  now = tonesOf(tones); memo.clear();
  const set = {}, all = Object.values(FAMILY).flat();
  if (!root) return set;
  if (!own[scheme] && THINGS.some((t) => now[t])) {
    for (const n of all) root.style.removeProperty(n);
    const cs = style(root);
    own[scheme] = Object.fromEntries(all.map((n) => [n, cs.getPropertyValue(n).trim()]));
  }
  for (const t of THINGS) for (const n of FAMILY[t]) {
    const had = own[scheme]?.[n], c = now[t] && had ? wear(had, t, now[t], n) : null;
    if (c && c !== had) { set[n] = c; root.style.setProperty(n, c); } else root.style.removeProperty(n);
  }
  if (bar) { bar.dataset.own ??= bar.content; bar.content = set['--rest'] ?? bar.dataset.own; }
  return set;
}
