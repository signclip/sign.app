// share-tide.js — the moon's tide in the sharing menu (15.11., out of share-mount.js): the four piles
// hello · join · within · quiet, each as Similar cards; in the single view ↑ = on, ↓ = back (8-join/flow.js MOON_MOVES).
//
// Purpose:   where the tide lies: its folder found from its links (provision.tideFolder → ctx.tide), else the moon's
//            card · hello: every signer's waiting hellos and the renames · join, within, quiet: the moon's tide ·
//            an empty pile shakes and says 0; a tide not found says so (and sign-debug.txt has 'tide') · a moon device
//            that is not project.json's signer says so in the menu and welcomes nobody (21.11.).
// Depends:   8-join (tide, join, known, rename, provision), share-group.js (welcome, hellosToWelcome)
// Test:      tests/flow.test.mjs (the way through, without screen), tests/ui.test.mjs
// Limits:    40 cards per look · the piles are looked at again every 20 s while the menu is open.

import { readHello, withHello } from '../8-join/join.js';
import { helloTakes, firstPieces, knownFolder } from '../8-join/known.js';
import { tideView, toWithin, backToHello, moveAccount, deleteFolder, fromQuiet } from '../8-join/tide.js';
import { renames, adoptRename, declineRename } from '../8-join/rename.js';
import { sharedWithMe, makeFolder, userExists } from '../8-join/provision.js';
import { setDisplayName, setEnabled, deleteAccount } from '../8-join/accounts.js'; // Nextcloud, the object storage, or both (27.11.)
import { hellosToWelcome, welcome, choices, trustedHere, signerOfText, movesDue, mirrorDue, quietDue, projectTides } from './share-group.js';
import { certificatesIn, pendingSigners, verdict } from '../8-join/signers.js';
import { deviceKeys } from './device-keys.js';
import { work } from './bloom-work.js';
import { note as debugNote } from './debug.js';

const PILES = ['hello', 'join', 'within', 'quiet'];
const SLOW_MS = 400; // a look of the tide quicker than this draws nothing
import { copyRoute } from '../2-storage/routes.js';
import { WebDavStore } from '../2-storage/webdav.js';
import { webdavUrl } from '../2-storage/nextcloud.js';

const dec = new TextDecoder();

/** ctx: the sharing menu's (s, say, t, draw, moon, atlas, tide) · panel · onLookAll(items). → { refreshTide, lookPile, pileList, moonStore, signerVerdict } */
export function tidePart(ctx, { panel, onLookAll }) {
  const { s, say, t } = ctx;
  const draw = () => ctx.draw();
  /** The moon's own folder with hello/ join/ within/ quiet/ (the tide), or null. */
  const moonStore = () => ctx.tide ?? [...s.open.values()].find((sp) => sp.store && sp.spec?.kind === 'nextcloud' && sp.spec.server === ctx.moon?.server && sp.spec.user === ctx.moon?.user)?.store ?? null; // the tide's folder (from its links), else the moon's card
  ctx.moonStore = moonStore; // share-add.js (another signer) reaches the tide through it
  /** A tide in the object storage beside the Nextcloud tide (27.11.): both are looked at, every item knows its tide. */
  // the first tide of project.json first (28.11.), then the Nextcloud tide and every bucket's (29.11.): the spares hold the
  // same steps (mirror.js), so each one is shown once – from the first, where the moon's ↑ ↓ act
  const tidesHere = () => projectTides(ctx, moonStore());
  const only = (store) => ({ thereOnly: (ctx.tidesThere ?? [ctx.tideThere]).filter(Boolean).includes(store), gateway: store?.gateway ?? null }); // an account of a bucket's tide has no Nextcloud account
  async function viewAll() {
    const out = { hello: [], join: [], within: [], quiet: [] }, seen = new Set(); // a step in both tides (mirrored): once
    let reached = 0;
    for (const store of tidesHere()) {
      try { const v = await tideView(store); reached += 1; for (const k of Object.keys(out)) out[k].push(...v[k].filter((x) => !seen.has(x.folder ?? x.path)).map((x) => (seen.add(x.folder ?? x.path), { ...x, store }))); } catch { /* this tide is not reachable now */ }
    }
    if (!reached) throw new Error('no tide reachable');
    return out;
  }
  /**
   * Hellos and the tide's piles anew (on load, → on a pile, every 20 s while the menu is open). The moon sees it happen
   * (17.12., user: „als Moon möchte ich auf die hellos, die join, within sehen können“ · „visuell erkennbar: das in Arbeit und
   * das fertig“, bloom-work.js): the piles run while the tide is read, the hello pile fills as each hello is checked; a hello
   * on its way (her takes landed, her hello not yet) runs blue on it; an answer waiting in join/ for her device runs on join.
   * What came without a valid waveletmark is counted on the hello pile and named in sign-debug.txt.
   */
  async function refreshTide() {
    const moon = Boolean(ctx.moon), piles = PILES.map((p) => `pile:${p}`);
    let shown = false, checked = null; // a look of 20 s each: drawn only when it takes longer than SLOW_MS, so a quick look leaves the piles still
    const slow = moon ? setTimeout(() => { shown = true; for (const k of piles) if (!work.of(k)) work.set(k, 'read', null); if (checked) work.step('pile:hello', 'read', ...checked); }, SLOW_MS) : null;
    const got = await hellosToWelcome(ctx, { onStep: moon ? (n, of) => { checked = [n, of]; if (shown) work.step('pile:hello', 'read', n, of); } : null }).catch(() => null);
    if (got) { s.hellos = got; s.helloJunk = got.junk?.length ?? 0; s.helloArriving = got.arriving ?? []; }
    const tide = moon ? moonStore() : null;
    let reached = Boolean(tide);
    s.tide = tide ? await viewAll().catch(() => { reached = false; return s.tide; }) : null;
    if (moon) {
      clearTimeout(slow);
      for (const k of piles) if (!reached) work.fail(k, 'read'); else if (shown) work.done(k, 'read');
      if (s.helloArriving?.length) work.set('pile:hello', 'load', null); else if (work.of('pile:hello')?.kind === 'load') work.done('pile:hello', 'load');
      if (s.tide?.join?.length) work.set('pile:join', 'send', null); else if (work.of('pile:join')?.kind === 'send') work.done('pile:join', 'send');
      tell(got, reached);
    }
    s.renames = tide ? await renames(tide).catch(() => s.renames ?? []) : []; // a person renamed herself: in the hello pile
    if (tide) { const ok = await trustedHere(ctx, tide).catch(() => true); if (!ok) s.note = t('tide.notSigner'); else if (s.note === t('tide.notSigner')) s.note = ''; } // this moon device is not project.json's signer: said at once, not after a welcome (21.11.)
    if (tide && ctx.tideMade && s.note !== t('tide.notSigner')) s.note = t('tide.made'); // a tide laid by this device (08.12.): hellos come to it once project.json names its links and the app is built anew (17.12.)
    s.signersWaiting = tide ? await waitingSigners(tide).catch(() => s.signersWaiting ?? []) : [];
    if (tide) movesDue(ctx, ctx.project).then(() => quietDue(ctx, ctx.project)).then(() => mirrorDue(ctx, ctx.project)).catch(() => 0); // in the background (28./29.11.): move notes (project.json "accounts"), old locations that asked to go quiet, then the spare tides like the first
    if (s.signersWaiting.length) s.note = t('signer.waiting', { name: s.signersWaiting[0].signer.label, date: Number.isFinite(s.signersWaiting[0].until) ? new Date(s.signersWaiting[0].until).toLocaleString().slice(0, -3) : t('signer.onlyYes') }); // told on every signer device
    if (!panel.hidden) draw();
  }
  setInterval(() => { if (!panel.hidden && (ctx.moon || s.hellos.length)) refreshTide(); }, 20000);
  /** What the moon sees, in sign-debug.txt (17.12.): the counts once per change, every unchecked hello once by name. */
  const told = new Set();
  function tell(got, reached) {
    const n = (p) => (p === 'hello' ? s.hellos?.length ?? 0 : s.tide?.[p]?.length ?? 0);
    const line = `${reached ? '' : 'not reached · '}hello ${n('hello')} · unchecked ${s.helloJunk ?? 0} · arriving ${(s.helloArriving ?? []).map((x) => x.name).join(' ') || 0} · join ${n('join')} · within ${n('within')} · quiet ${n('quiet')}${ctx.tideMade ? ' · tide made here' : ''}`;
    if (line !== s.tideSaid) { s.tideSaid = line; debugNote({ method: 'tide', where: 'look', status: line, ms: 0 }); }
    for (const p of got?.junk ?? []) if (!told.has(p)) { told.add(p); debugNote({ method: 'tide', where: p.slice(p.lastIndexOf('/') + 1).slice(-80), error: 'hello without a valid waveletmark of the mark knot it names', ms: 0 }); }
  }
  /**
   * New signers of the tide within their 48 h (22.11., user: "B"), as every other signer device sees them: not the ones
   * this device made itself, not this device. → [{ u, signer, by, until }]
   */
  async function waitingSigners(tide) {
    const pinned = signerOfText(ctx.tideSigner);
    if (!pinned) return [];
    return (await pendingSigners(pinned, await certificatesIn(tide))).filter((p) => p.by !== ctx.device && p.signer.id !== ctx.device);
  }
  /** A signer device agrees (ok: the new signer counts at once) or objects (it never counts). */
  async function signerVerdict(p, ok) {
    const tide = moonStore();
    if (!p || !tide) return say(t('notReachable'));
    const me = await deviceKeys();
    const v = await verdict({ by: { id: ctx.device, label: ctx.person?.label ?? '', privateKey: me.markKnot.privateKey }, u: p.u, ok, person: ctx.person });
    await tide.write(v.path, new TextEncoder().encode(v.text));
    navigator.vibrate?.(ok ? 20 : [15, 60, 15]);
    s.note = '';
    return refreshTide();
  }
  const pileList = (name) => (name === 'hello' ? [...s.hellos, ...(s.renames ?? [])] : s.tide?.[name] ?? []);
  /**
   * Moon (15.11.): one pile as Similar cards, heaped by who; each person's name sign and password gestures together. A heap
   * dragged into the line (18.12., similar-flow.js compareFrom): she plays below, Similar above searches the other three
   * folders for her – her account found above (16.11.: „oben das vorhandene Konto“). In the single view ↑ = on to the next pile, ↓ = back:
   * hello ↑ join (welcome) ↓ quiet · join ↑ within ↓ hello anew · within ↓ quiet · quiet ↑ within. ← → = the next take.
   */
  async function lookPile(name) {
    if (name === 'index') return ctx.showIndex?.();
    const store = name === 'hello' ? null : moonStore(), items = [], again = () => refreshTide();
    for (const x of pileList(name)) {
      if (items.length >= 40) break; // the cards of one look; decided ones make room
      if (x.account && x.old) { // a rename (15.11.): the new name sign above beside the first one; ↑ = the new name, ↓ = not
        const from = x.store ?? moonStore(), first = from && (await firstPieces(from, x.folder).catch(() => new Map())).get('');
        if (!from) continue;
        const sign = (await withHello(from, x.path).catch(() => [])).find((p) => p.endsWith('.v.mp4')); // its new name sign take
        if (!sign) continue;
        items.push({ path: sign, pair: first ?? null, from, group: x.path, pile: 'hello', name: x.name ?? null,
          up: () => adoptRename(from, x).then(() => setDisplayName(ctx.moon, x.account, x.name, only(from)).catch(() => {})).then(again),
          down: () => declineRename(from, x).then(again) });
        continue;
      }
      const from = x.store ?? store ?? s.open.get(x.n)?.store; // the item's own tide first
      if (!from) continue;
      const group = x.helloPath ?? x.folder;
      const steps = name === 'hello' ? { up: (pick = {}) => welcome(ctx, x, pick) } // ↑ with the single view's choice (16.11.) · no ↓ (20.12., user: „Von hello zu quiet soll nicht“): a hello waits until the moon welcomes her
        : name === 'join' ? { up: () => toWithin(from, x.helloPath, { into: choices.get(x.helloPath), onStep: (k, of) => work.step('pile:within', 'welcome', k, of) }), down: () => takeBack(from, x) } // her wavelets into her folder: within fills as they move (17.12.)
        : name === 'within' ? { down: () => moveAccount(from, x.folder, 'within', 'quiet').then(() => setEnabled(ctx.moon, userOfFolder(x.folder), false, only(from)).catch(() => {})) }
        : { up: async () => { // quiet ↑ (20.12., user: „Quiet zu Join entspricht quasi zu within“): an account = within again; none (she went quiet from hello) = welcomed now – account and answer, she lands in join
            const user = userOfFolder(x.folder), o = only(from);
            const has = o.thereOnly || !ctx.moon?.server ? true : await userExists(ctx.moon, user).catch(() => true);
            const helloPath = has ? null : await fromQuiet(from, x.folder);
            if (helloPath) return welcome(ctx, { n: ctx.s.moonN, store: from, helloPath }, {});
            return moveAccount(from, x.folder, 'quiet', 'within').then(() => setEnabled(ctx.moon, user, true, o).catch(() => {}));
          },
          down: async (choices = {}) => { // ↓ = it asks (Backup · Modell as chips); ↓ again within 15 s = deleted for good: account and wavelets (GDPR, 15.11.)
            if (!(s.armed?.folder === x.folder && Date.now() - s.armed.at < 15000)) { s.armed = { folder: x.folder, at: Date.now() }; return 'wait'; }
            s.armed = null;
            await keepCopy(userOfFolder(x.folder), x.folder, choices); // first the copies asked for; if one fails, nothing is deleted
            await deleteAccount(ctx.moon, userOfFolder(x.folder), only(from)).catch(() => {});
            return deleteFolder(from, x.folder);
          } };
      const wrap = (f) => f && ((...a) => f(...a).then((r) => (r === 'wait' ? r : again().then(() => r))));
      const seen = x.helloPath ? await helloTakes(from, x).catch(() => ({ takes: [], folder: null })) : null; // known: by her person ID first, else by name
      const takes = seen ? seen.takes : [...(await firstPieces(from, x.folder).catch(() => new Map())).values()].map((path) => ({ path }));
      for (const t of takes) items.push({ ...t, from, group, pile: name, name: x.name ?? null, known: seen?.folder ?? null, candidates: seen?.candidates ?? [], up: wrap(steps.up), down: wrap(steps.down) }); // known: the account folder in within/ to compare with; candidates: ← → in the single view
    }
    s.tideWakePath = { ...(s.tideWakePath ?? {}), ...Object.fromEntries([...items].reverse().map((i) => [i.group, i.path])) }; // the first take of each: its wake flies when she moves on (10.12., tide-motion.js)
    if (items.length) return onLookAll(items);
    s.shake = `hello:${s.piles?.findIndex((p) => p.pile === name)}`; draw(); setTimeout(() => { s.shake = null; draw(); }, 400); // empty: it shakes, the count says 0
    if (name === 'hello' && s.helloArriving?.length) return say(t('tide.arriving', { name: s.helloArriving.map((x) => x.name).join(', ') })); // her takes are landing: her hello comes after them
    if (name === 'hello' && s.helloJunk) return say(t('tide.unchecked', { n: s.helloJunk }));
    if (ctx.tideMade) return say(t('tide.made'));
    return say(ctx.moon && !moonStore() ? t('menu.noTide') : '');
  }
  /** join ↓ (15.11.): not taken yet → the account made for this hello goes (a known person's account stays), quiet/, hello anew. */
  async function takeBack(store, x) {
    const { person } = readHello(dec.decode(await store.read(x.helloPath)));
    if (ctx.moon && !(await knownFolder(store, person.label, person.id))) await deleteAccount(ctx.moon, person.id.toLowerCase(), only(store)).catch(() => {}); // gone already = fine
    return backToHello(store, x.helloPath);
  }
  /**
   * Before an account is deleted (15.11.): Backup = its Sign/ copied whole into atlas backup/<account>/ (kept for the
   * person, not counted) · Modell = copied into atlas model/<account>/ (the person allowed modeling). Read through
   * atlas's share of that Sign/; without the atlas login here nothing can be kept, so nothing is deleted (throws).
   */
  async function keepCopy(user, folder, { backup = false, model = false } = {}) {
    if (!backup && !model) return;
    if (!ctx.atlas) throw new Error('atlas login needed to keep a copy');
    const a = ctx.atlas, at = (f = '') => new WebDavStore({ base: webdavUrl(a.server, a.user, f), user: a.user, password: a.password, name: 'atlas' });
    const share = (await sharedWithMe(a)).find((x) => x.owner?.toLowerCase() === user);
    if (!share) throw new Error('no share of that Sign/');
    for (const [want, base] of [[backup, 'backup'], [model, 'model']]) {
      if (!want) continue;
      await makeFolder(a, base).catch(() => {}); await makeFolder(a, `${base}/${folder}`).catch(() => {});
      const r = await copyRoute(at(share.folder), at(`${base}/${folder}`), { kinds: ['v', 'a', 'x', 'l', 'm'] });
      if (r.failed.length) throw new Error(`${r.failed.length} not copied`);
    }
  }
  const userOfFolder = (folder) => /!\(([^()]*)\)$/.exec(folder)?.[1]?.toLowerCase();
  return { refreshTide, lookPile, pileList, moonStore, signerVerdict };
}
