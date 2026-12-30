// where.js — the o_ of a take (15.11.): the H3 cell, resolution 5 (~250 km², SCHEMA B2), of where the phone is.
//
// Purpose:   refresh() asks the phone where it is (coarse, no GPS needed: enableHighAccuracy false, a position up to
//            30 min old is fine) and keeps the cell; now() gives it to the next take (or null: no permission, no fix,
//            older than 6 h). Called when a take starts, so the take never waits for it – writing it does (29.12., user:
//            „Dune schreibt den Standort mit“): soon() gives the cell once the phone has answered. A head is never written
//            anew, and the first take of a visit is often over before the question for the position is answered.
//            centre(o_) → { lat, lon } for the earth on the emergency sheet.
//            Only the cell leaves the phone, never the position: 250 km² ≈ a circle of 9 km radius. The position
//            itself stays in memory (point()), for the dot on this device's own map, and is gone with the page.
// Depends:   h3-js 4.5.0 (IMPORTS.md), loaded on first use from lib/ beside the app, put there at build, not in the repo
// Test:      tests/model.test.mjs (with a fake position and a fake h3)
// Limits:    h3-js ≈ 550 kB once · a fix takes 0.1–8 s (timeout 8 s) · the browser asks once for permission; denied →
//            o_ stays empty, nothing else changes · a take is written ≤ 8 s later for it, once per look: a question left
//            open holds up one take, not the next ones.

export const H3_LIBRARY = new URL('../lib/h3/h3-js.es.js', import.meta.url).href; // beside the app (27.11., IMPORTS.md)
const RES = 5, FRESH = 6 * 3_600_000, WAIT = 8000;

let lib = null;
const h3 = async (load) => (lib ??= await (load ?? ((url) => import(/* @vite-ignore */ url)))(H3_LIBRARY));

/** geo: navigator.geolocation (or a fake) · load: how to load h3 (tests) · clock: ms. */
export function createWhere({ geo = globalThis.navigator?.geolocation, load = null, clock = () => Date.now() } = {}) {
  let cell = null, at = 0, busy = null, point = null; // point: where exactly, in memory only – for the dot on this device's own map (29.11.), never written anywhere
  const position = () => new Promise((done) => {
    if (!geo) return done(null);
    geo.getCurrentPosition(done, () => done(null), { enableHighAccuracy: false, maximumAge: 30 * 60_000, timeout: 8000 });
  });
  async function refresh() {
    busy ??= (async () => {
      const p = await position();
      if (p) {
        const h = await h3(load).catch(() => null);
        if (h) { cell = h.latLngToCell(p.coords.latitude, p.coords.longitude, RES); at = clock(); point = { lat: p.coords.latitude, lon: p.coords.longitude }; }
      }
      busy = null;
      return cell;
    })();
    return busy;
  }
  const now = () => (cell && clock() - at < FRESH ? cell : null);
  let waited = null; // the look a take has waited for already
  async function soon(ms = WAIT) {
    if (now() || !busy || waited === busy) return now();
    waited = busy;
    await new Promise((done) => { const t = setTimeout(done, ms); busy.finally(() => { clearTimeout(t); done(); }); });
    return now();
  }
  return { refresh, now, soon, point: () => (point && clock() - at < FRESH ? point : null) };
}

/** The area a written dune lies in (29.11., 1-model/dune-text.js): lat, lon → 'o_…' at a resolution (5 = the cell of a take, ≈ 250 km²; 4 = its surroundings, ≈ 1,770 km²; 3 = the region). */
export async function cellAt(lat, lon, res = RES, { load = null } = {}) {
  return `o_${(await h3(load)).latLngToCell(lat, lon, res)}`;
}

/** The middle of a cell at once – [lat, lon], or null while h3 is not loaded yet (it is, as soon as a map was drawn or a take made). For how far a take lies from a chosen area (29.11.). */
const middles = new Map();
export function middleNow(o) {
  if (!o || !lib?.cellToLatLng) return null;
  const id = String(o).replace(/^o_/, '');
  if (!middles.has(id)) { try { middles.set(id, lib.cellToLatLng(id)); } catch { middles.set(id, null); } }
  return middles.get(id);
}

/**
 * Chosen cells pushed across the map (06.12., user: „einen Bereich … über Leiste oder Karte bewegen und in Echtzeit
 * sehen“): every cell moves as far as from → to, each at its own resolution. → the cells, written as they came, or null while h3 is not loaded.
 */
export function shiftedNow(cells, from, to, h = lib) {
  if (!h?.latLngToCell || !h?.getResolution || !h?.cellToLatLng) return null;
  const mid = (o) => { try { return h.cellToLatLng(String(o).replace(/^o_/, '')) ?? null; } catch { return null; } };
  const a = mid(from), b = mid(to);
  if (!a || !b) return null;
  const out = [];
  for (const c of cells) {
    const m = mid(c), id = String(c).replace(/^o_/, '');
    if (!m) return null;
    try { const cell = h.latLngToCell(Math.max(-89.9, Math.min(89.9, m[0] + b[0] - a[0])), m[1] + b[1] - a[1], h.getResolution(id)); out.push(String(c).startsWith('o_') ? `o_${cell}` : cell); } catch { return null; } // written as it came: with o_ or the bare cell
  }
  return [...new Set(out)];
}

/** The outline of a cell, for the map of Similar's dunes (22.11.): 'o_…' → [[lat, lon], …]. */
export async function outlineOf(o, { load = null } = {}) {
  return (await h3(load)).cellToBoundary(String(o).replace(/^o_/, ''));
}
/** The library loaded ahead (02.12., user: „das Karten laden dauert sehr lange“): ≈ 550 kB parsed once in idle time, so the first map does not wait for it. */
export const warm = ({ load = null } = {}) => h3(load).then(() => true, () => false);
/** The middle of a cell: 'o_851fa19bfffffff' → { lat, lon }. */
export async function centre(o, { load = null } = {}) {
  const [lat, lon] = (await h3(load)).cellToLatLng(String(o).replace(/^o_/, ''));
  return { lat, lon };
}
