// sharing-engine.js — what the sharing menu does, without drawing it (16.11., taken over from share-mount.js of the
// version until 16.11., done [............]/4-first-ui/): the list in force, its rules, the opened sharing points, upkeep,
// join and the moon's tide. paint-sharing.js draws the snapshot it hands to onDraw and calls its handlers with the
// same roles as before ('sp:N', 'account:i', 'person:id', 'hello:i', 'own:N', 'app:i', 'add:new', 'sp-kind:N:k', 'bridge:a:b').
//
//
// Purpose:   keeps the list in force, its rules and the opened sharing points together; after every change
//            of the list it reopens them and hands Similar its sources (show rules). What a gesture means
//            is in share-menu.js, how it looks in view/points.js; this wavelet only listens and calls.
//            A folder or disk that comes back (checked every 30 s) gets its rules run at once: backup and
//            copies catch up by themselves. Upkeep (2-storage/upkeep.js): a new rule runs right after it
//            is made, copies every hour, backups every 7 days; a sharing point offline at start is opened
//            again; each card shows how its last run went; a card dropped on this device (0) brings its
//            wavelets home. A backup is a copy onto an ambered sharing point (01.12.): its target is ambered first
//            (share-amber.js on), then copied to like any other; bringing it home = a copy back.
// Depends:   browser; 2-storage (list, sharing-point, sharing-points), 4-save/share-take,
//            9-ui (share-menu, share-add, folders, touch, view/points, view/ring)
// Test:      needs a browser; the parts are tested in tests/list.test.mjs and tests/ui.test.mjs.
// Limits:    one list per device store; 30 s until a plugged-in disk is noticed (browser: only while the
//            app is open, and after one tap on its card per session for permission); upkeep runs only while
//            the app is open (native app: EXTEND(S10, background) a background task).

import { work } from './bloom-work.js';
import { connect } from '../2-storage/connect.js';
import { note as debugNote } from './debug.js';
import { tidePart } from './share-tide.js';
import { showMine } from './share-login.js';
import { loginId } from '../8-join/own-password.js';
import { accountPart } from './share-accounts.js';
import { swarmPart } from './share-swarm.js';
import { pilesOf, roleOf, accountsOf, HELLO_TAKES, bringsWords } from '../8-join/flow.js';
import { has } from '../1-model/has.js';
import { FOLDER } from '../8-join/welcome.js';
import { findList, changeList, rulesOf } from '../2-storage/list.js';
import { readList } from '../2-storage/sharing-point.js';
import { openAll, isRefused, afterTakeTargets, afterTakeWants, sources, sourceIds, runRules, reconnect } from '../2-storage/sharing-points.js';
import { sendingOf } from '../2-storage/sending.js';
import { piecesIn } from '../2-storage/pieces.js';
import { dueRules, remember, summary, reopen, bringHome, PAPER_ID } from '../2-storage/upkeep.js';
import { AmberedStore } from '../2-storage/amber-store.js';
import { newPaperPassword } from '../1-model/amber.js';
import { readWavelet } from '../1-model/wavelet.js';
import { sheetPages, sheetData, sheetName, paperChoice } from './emergency.js';
import { makePages } from '../1-model/pdf.js';
import { openSheet } from './sheet-open.js';

const SIGNER_PAPER_ID = 'paper-signer'; // the signer code on the sheet and the path of its certificate in the tide
import { partsOf } from '../2-storage/layout.js';
import { quietIds } from '../4-save/remove.js';
import { deviceKeys, joins, lineKnot } from './device-keys.js';
import { codeOf } from '../1-model/crypto.js';
import { readPaste, gatewayParts } from '../2-storage/spec.js';
import { copyRoute } from '../2-storage/routes.js';
import { send, filesOf, targets, sendTo, defaults, printFile, saveFiles, copy } from './system-share.js';
import { shareTake } from '../4-save/share-take.js';
import { timeLabel, readName } from '../1-model/wavelet-name.js';
import { shown } from '../1-model/time.js'; // the surface shows local time
import { cards, gestureOn, targetFor, KINDS } from './share-menu.js';
import { writeMove, readMove } from '../2-storage/move-note.js';
import { addNew, bringIn, peek, pickFolder, loginAt, resumeLogin, giveOut, giveToAccount, cloudIdOf, browseChips, waitingShares, acceptWaiting, openPage, askAccount, expectedOf, makeSharingPoint, clipboard } from './share-add.js';
import { readHello, devicesOf, quietDevice, takeWavelets } from '../8-join/join.js';
import { helloTakes, accountTakes, firstPieces, knownFolder, userOf } from '../8-join/known.js';
import { tideView, tideKey, toWithin, backToHello, moveAccount, deleteFolder } from '../8-join/tide.js';
import { heldLeft } from '../2-storage/refused.js';
import { moonsOfTide, makeOrRenew, hellosToWelcome, welcome, followJoins, joinProject, bringTide, bucketOfMine, pointThere, helloToTide, checkKey, withdrawHello, ensureGroupsHere, ensureMoonHere, signerHere, wholeHere, tideThereOf, tidesThereLinks, groupOf, takeMove, tidesThereOf, locateIn, pinsDue, answerPin, silenceOf, answersLater } from './share-group.js';
import { TIDE_THERE, tidesOf, gatewayOf, gatewaysOf, tideText } from '../8-join/group.js';
import { withPoint, signedBy, serverOf, pointOf, linkOf as tideLinkOf } from '../8-join/tides.js';
import { askRemove } from '../8-join/remove-request.js';
import { folders, canPick } from './folders.js';
import { givePart, ownFolder } from './share-give.js';
import { amberPart } from './share-amber.js';
import { forPerson, linkOf, groupLink, towards, bornText } from './connections.js';
import { stepOf } from './swipe.js';
import { apiPart } from './share-api.js';
import { contactsPart } from './share-contacts.js';
import { nearSwarm } from './share-near.js';
import { foundPart } from './share-found.js';
import { tagOf } from '../1-model/near-wire.js';
import { addPoint, pointsIn, takeKnown } from '../8-join/group-points.js';
import { knownDevices } from '../8-join/amber-drop.js';
import { viewsPart, personOf } from './share-views.js';

import { revokeAppPassword, setDisplayName } from '../8-join/provision.js';
import { renames, adoptRename, declineRename } from '../8-join/rename.js';
import { nameSignOf } from '../8-join/join.js';
import { listAccounts } from '../8-join/accounts.js';
import { findPeople, isMoon, tideFolder, makeTide, setQuota, nextQuota, sharedWithMe, shareFolder, makeFolder, setEnabled, deleteAccount, groupsOf, setGroup, matchAccounts } from '../8-join/provision.js';
import { summarize, readSummary, SUMMARY, EVERY_MS } from '../3-index/atlas.js';
import { WebDavStore } from '../2-storage/webdav.js';
import { confirmMoon } from './confirm-moon.js';
import { webdavUrl } from '../2-storage/nextcloud.js';
import { newSource } from '../1-model/ids.js';
import { pocket } from '../2-storage/pocket.js';
import { mineSource } from './cove-app.js';
import { writeFlowDays, writeFlowChains } from '../2-storage/flow-count.js';



const dec = new TextDecoder();

/** Small things this device remembers about its own runs (never shared). */
function kept(key) { return pocket.json(key, {}) ?? {}; }
function keep(key, value) { pocket.set(key, JSON.stringify(value)); }

async function clipboardText() {
  try {
    const cap = globalThis.Capacitor?.Plugins?.Clipboard;
    const read = cap ? cap.read().then((r) => r.value) : navigator.clipboard.readText();
    return await Promise.race([read, new Promise((_, no) => setTimeout(() => no(new Error('clipboard')), 1000))]); // at most 1 s
  } catch {
    return '';
  }
}

/**
 * panel: element over the screen · own: the device store · keychain: { get, set } · person: { id, label } ·
 * device: q_ · t: translator · lastChain(): newest take chain · selection(): kinds on in the ring ·
 * once(): kinds for this share only (a strand held on the screen while ↑ on the point) or null ·
 * onSources(list): new sources for Similar · nameSign(): bytes of the name sign video or null (goes with each hello) ·
 * project: { label, read, drop } the project's tide (project.json): the first join, without a group text.
 * → { show(on), afterTake(paths), runRules(), dropKind(n, kind) }
 */
/** Where a person looked at may go by a tap on a pile (16.11.): on and back. within ↓ quiet goes by carry (it asks first), quiet ↓ never by tap. */
const HELD_UP = { hello: 'join', join: 'within', quiet: 'within' };
const HELD_DOWN = { join: 'hello', within: 'quiet' }; // within ↓ quiet from the menu too · a hello goes to no pile down (20.12., user: „Von hello zu quiet soll nicht“): ↓ on it = aside, still in hello (22.12.)
/** Where a person looked at can go from her pile (20.12., user: „Soll sich visuell hervorheben wohin ich etwas bringen kann“): on (↑) and back (↓). */
export const heldTargets = (pile) => ({ up: HELD_UP[pile] ?? null, down: HELD_DOWN[pile] ?? null });

/** Hours a device's question still waits (48 h from its hello, share-amber.js ASK_MS), at least 1. */
const hoursLeft = (x) => Math.max(1, Math.ceil(((x.until ?? Date.now()) - Date.now()) / 3600e3));
const HOME = 'sign.home'; // an account that plays a role at a further sharing point (22.12.): that point, read instead of the app's own project.json
const GIVEN = 'sign.given'; // folders shared with my account that came in by themselves, each once (28.12.)
const POINTS = 'sign.points'; // the sharing points with a moon brought in at + (22.12.), kept per person (persons.js)
const PATIENCE_MS = 1200; // how long a load waits for every sharing point; who has not answered by then comes in later and holds nobody (22.12.)
const DRIVES_MS = 2000; // how often a folder card is looked at while the menu is open (≈ 1 question to the phone per folder card)

export async function mountSharing({ panel, chosen = () => [], onChoose = () => {}, onInside = () => {}, onCove = () => {}, onDraw = () => {}, own, keychain, person, device, t, lastChain, selection = () => KINDS, once = () => null, onSources = () => {}, nameSign = async () => null, helloTakes = async () => [], onRegister = () => {}, project = null, onHello = () => {}, onTide = () => {}, onRole = () => {}, onOwnFolder = async () => false, onReadFolder = async () => false, onLook = () => {}, onLookAll = () => {}, wakeOf = () => null, words = () => [], context = () => '', index = () => null, direct = () => null, near = () => null }) {
  const s = {
    entries: [], // the sharing points of the list in force
    rules: [], // its rules (list.js rulesOf)
    open: new Map(), // n → opened sharing point (sharing-points.js openAll)
    focus: null, // the circle shared to last
    meaning: 'share', // how the menu was opened (28.11.): 'share' from the button · 'choose' from ◯ in Similar (a tap chooses who)
    waitSecret: null, // q_ of a sharing point that waits for a pasted password
    giveTo: null, // n that waits for a pasted cloud id
    browse: null, // after a login: choosing the folder
    appear: false, fresh: new Set(), // the menu just opened · join states that just changed (their symbols build up)
    incoming: [], // shares waiting for me in my own Nextcloud
    acceptThere: null, // after giving to a cloud id: { url, label } of the other side's page
    hellos: [], // signer: hellos waiting in my group folders
    signersWaiting: [], // signer (22.11.): new signers of the tide within their 48 h, as waiting cards (tap = agree, ↓ = object)
    joinStates: new Map(), // member: label → 'hello' | 'join'
    silent: new Map(), // tide's label → why it does not answer now ('browser' | 'offline' | 'held'): its bubble waits, it is asked again
    note: '', // one short line under the circles
    runs: new Map(), // n → how its last run went (upkeep.summary)
    last: kept('sign.upkeep'), // ruleKey → ms of its last run (this device only)
    running: false,
  };
  /** The network log as a wavelet (held on the note line): to find a failure. */
  /**
   * The log out of the phone (30.11., user: „wie finde ich die debug.txt?“ – nothing called it any more): held long on the
   * empty sheet of the sharing menu = copied as text (paste it into a chat), and offered as sign-debug.txt to share where
   * the phone can (the web app: the share sheet or a download; the APK: the clipboard).
   */
  async function exportLog() {
    navigator.vibrate?.([15, 40, 15]);
    const wavelet = await debugFile().catch(() => null);
    if (!wavelet) return say(t('debug.none'));
    let shared = false;
    try { if (navigator.canShare?.({ files: [wavelet] })) { await navigator.share({ files: [wavelet], title: 'sign-debug.txt' }); shared = true; } } catch { /* closed or not possible */ }
    if (!shared && !globalThis.Capacitor?.isNativePlatform?.()) { try { const a = document.createElement('a'); a.href = URL.createObjectURL(wavelet); a.download = 'sign-debug.txt'; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); shared = true; } catch { /* no download */ } }
    return say(t('debug.copied'));
  }
  /** The log as text over the menu (19.12.): selectable in every browser – a long press there = Select All · Copy; tapped beside = gone. */
  async function showLog() {
    const { logFile } = await import('./debug.js');
    const text = await logFile(globalThis.SIGN_VERSION ?? '').text();
    copy(text).catch(() => null); // where the browser lets it: in the clipboard at once
    const el = document.createElement('div');
    el.id = 'log-view';
    const area = document.createElement('textarea');
    area.readOnly = true; area.value = text; area.setAttribute('aria-label', 'sign-debug.txt');
    el.appendChild(area);
    el.addEventListener('click', (ev) => { if (ev.target === el) el.remove(); });
    document.body.appendChild(el);
    area.focus(); area.select(); area.setSelectionRange?.(0, text.length);
    return null;
  }
  async function debugFile() { const { logFile } = await import('./debug.js'); const wavelet = logFile(globalThis.SIGN_VERSION ?? ''); await copy(await wavelet.text()).catch(() => null); return wavelet; }

















  let amberWith = null; deviceKeys().then(async (k) => { amberWith = k.markKnot; s.code = await codeOf(k.viewKnot.public); }, () => {}); // the list is ambered like every .sign · code: my device by 4 characters, in its waiting hello and beside it at my moon (01.01.)
  const hers = () => { const P = globalThis.signPersons; return P?.hers && P.persons().length > 1 ? P.hers : null; }; // several persons on this device (01.01.): a list is hers by the n_ in its head, whatever her name
  const meta = () => ({ device, person, now: Date.now(), time: timeLabel(Date.now()), markKnot: amberWith, hers: hers() });
  // The list is changed by one writer at a time (17.11.): two changes side by side both read the same version and one was lost.
  let writing = Promise.resolve();
  const write = (edit) => { const run = writing.then(() => changeList(own, edit, meta())); writing = run.catch(() => {}); return run; };
  let amberMarks = () => null; // end to end (28.11., share-amber.js): ambered = the dark inner edge, locked = ambered and no key for this device yet
  const every = () => cards(s.entries, s.rules, s.open, s.runs).filter((x) => { const e = s.entries[x.n - 1]; return e && !(e.key && !e.path); })
    .map((x) => { const m = amberMarks(x.n); return m?.ambered || m?.locked ? { ...x, encrypted: x.encrypted || m.ambered, ambered: m.ambered, locked: m.locked, closed: m.closed } : x; }); // also the tide after the join: its state is still followed (quiet note, rename)
  const given = new Map(); // views given to this moon device and shown in Similar (27.11.): id → source
  const showSources = () => onSources([...sources(s.rules, s.open, own).filter((x) => x.name === 'own' || !isTide(x.name)), ...given.values()], { kept: sourceIds(s.rules, s.entries) }); // a tide holds hellos and answers, no take (22.12.: Similar asked it with every sharing point, and waited for it)
  const all = () => every()
    .filter((x) => !(x.group && s.joinStates?.get?.(x.label) === 'within' && s.tideLabels?.has(x.label))) // joined (15.11.): the tide is no card any more; my Sign is
    .filter((x) => !(isTide(x.label) && ['join-own', 'within'].includes(s.joinStates?.get?.(x.label)))) // 17.11.: gone the moment my own Sign came, never both side by side
    .map((x) => { const to = s.moved?.get(s.entries[x.n - 1]?.id); return to ? { ...x, moved: to, label: `→ ${to.replace(/^https?:\/\//, '').split('/')[0]}` } : x; })
    .filter((x) => ![s.moonN, s.atlasN, s.groupsN].includes(x.n)) // Moon, Atlas, Groups (15.11.): a login is an account (the small circle upper left), no storage card
    .filter((x) => !(ctx.role && tideLabel && x.label === tideLabel)); // a role has no tide // Moon and Atlas are no storage (15.11.) // devices (this one and the person's others) are no cards: their check keys are for the ambers // this device is the own card (0), not a second one

  // ---------- sending: what a take still owes its sharing points (2-storage/sending.js, 26.11.) ----------
  // In the background, kept on this device until it is there: closing the app or a sharing point that does not answer
  // loses nothing and holds nothing. A sharing point is named by its id (the number in the list may change).
  const alwaysTo = (n) => s.rules.find((r) => r.mark === 'always' && r.from == null && r.to === n);
  const shortly = (id, path) => `${s.entries.find((e) => e.id === id)?.label ?? id} ${path.slice(path.lastIndexOf('/') + 1).slice(-44)}`;
  // what goes, seen where it goes (17.12., bloom-work.js): a take's card on the line and each card here fill as their jobs
  // leave the list – total = the jobs that came since the list last held none for it, left = those still in it
  const sendTotals = new Map(); // 'take path' or 'sp:<id>' → jobs since it last had none
  const sendKeys = (j) => [j.take, `sp:${j.to}`];
  function sendProgress() {
    const left = new Map();
    for (const j of sending.waiting) for (const k of sendKeys(j)) left.set(k, (left.get(k) ?? 0) + 1);
    for (const [k, total] of sendTotals) {
      const l = left.get(k) ?? 0;
      if (!l) { sendTotals.delete(k); work.done(k, 'send'); } else work.step(k, 'send', Math.max(0, total - l), Math.max(total, l));
    }
  }
  function sendCount(add) { // add: the jobs to come → after sending.add(add), the totals grow by what was really new
    const before = new Map();
    for (const j of sending.waiting) for (const k of sendKeys(j)) before.set(k, (before.get(k) ?? 0) + 1);
    sending.add(add);
    const after = new Map();
    for (const j of sending.waiting) for (const k of sendKeys(j)) after.set(k, (after.get(k) ?? 0) + 1);
    for (const [k, n] of after) { const fresh = n - (before.get(k) ?? 0); if (fresh > 0 || !sendTotals.has(k)) sendTotals.set(k, (sendTotals.get(k) ?? 0) + Math.max(0, fresh) || n); }
    sendProgress();
  }
  const sending = sendingOf({
    read: (path) => (own.blob ? own.blob(path) : piecesIn(own, path)), // the wavelet on the disk, unread: sending asks piece by piece (27.11.)
    target: (id) => {
      const n = s.entries.findIndex((e) => e.id === id) + 1, rule = n ? alwaysTo(n) : null;
      if (!rule) return s.loaded ? undefined : null; // gone from the list, or no longer sent there by itself (said only once the list is read)
      const sp = s.open.get(n);
      return sp?.store && !sp.refused && !sp.shut ? { store: sp.store, accepts: (path) => afterTakeWants(rule, sp, path) } : null; // refused (22.12.): what I owe it waits until it lets me in again · shut (28.12.): until an app opens it that has amber – the list is the same in both
    },
    load: () => { const list = kept('sign.sending'); return Array.isArray(list) ? list : []; },
    save: (list) => keep('sign.sending', list),
    allowed: () => !globalThis.navigator?.connection?.saveData,
    // the line as it really is, for the debug file: every wavelet of 1 MB or more with its speed
    onSent: ({ to, path, bytes, ms }) => { queueMicrotask(sendProgress); if (bytes >= 1048576) debugNote({ method: 'sent', where: shortly(to, path), status: `${(bytes / 1048576).toFixed(1)} MB at ${((bytes * 8) / 1e6 / Math.max(0.001, ms / 1000)).toFixed(1)} Mbit/s`, ms }); },
    onFailed: ({ to, path, error }) => {
      debugNote({ method: 'send', where: shortly(to, path), error: error.slice(0, 200), ms: 0 });
      const sp = isRefused(error) ? s.open.get(s.entries.findIndex((e) => e.id === to) + 1) : null;
      if (sp && !sp.refused) { sp.refused = true; if (!panel.hidden) draw(); } // its card says so at once (22.12.)
    },
  });
  globalThis.addEventListener?.('online', () => { sending.wake(); sending.run().catch(() => {}); }); // the line is back: at once, not at the next rest's end

  // ---------- upkeep: what is due runs by itself (2-storage/upkeep.js) ----------
  const paper = async () => { const text = (await clipboardText()).toUpperCase().replace(/[\s-]/g, ''); return /^[0-9A-Z]{26}$/.test(text) ? text : null; }; // as printed: groups of 4 with spaces
  async function skip() { // removed takes never come back through a copy or a restore
    const texts = [];
    for (const { path } of await own.list('chain/')) if (path.includes('quiet') && path.endsWith('.sign')) texts.push(dec.decode(await own.read(path)));
    const ids = quietIds(texts);
    return (path) => ids.has(partsOf(path)?.u);
  }
  /** Run what is due (or, with only = n, everything of that sharing point now). → report */
  const run = async (only = null) => {
    await firstLoad; // the rules come with the list (26.11.: it loads beside the start)
    if (s.running) return [];
    for (const sp of s.open.values()) { const base = sp?.store?.where && sp.store.fjord ? sp.store : null; if (base) await writeFlowDays(base, base.where, device).catch(() => 0); } // 05.12.: a Nextcloud keeps its streams to itself – my counts of the days gone by land there for atlas
    await writeFlowChains(own, { device, person: person?.id, markKnot: amberWith, labels: new Map([...s.open.values()].filter((sp) => sp?.store?.where).map((sp) => [sp.store.where, sp.entry?.label ?? sp.store.where])) }).catch(() => 0); // 17.12.: every day gone by as a chain in my LocalStorage, for good; the index reads it
    const rules = only == null ? dueRules(s.rules, s.last) : s.rules.filter((r) => r.to === only || r.from === only);
    if (!rules.length) return [];
    s.running = true;
    try {
      for (const r of rules.filter((x) => x.mark === 'backup')) { // the target is an ambered sharing point: ambered first, by its card
        const target = s.open.get(r.to)?.store;
        if (target && !(target instanceof AmberedStore)) await amber.on(r.to).catch(() => null);
      }
      const report = await runRules(rules, s.open, { own, skip: await skip() });
      for (const [n, line] of summary(report)) s.runs.set(n, line);
      s.last = remember(s.last, report);
      keep('sign.upkeep', s.last);
      if (only != null) tell(only);
      if (!panel.hidden) draw();
      return report;
    } finally { s.running = false; }
  };
  /** One line about sharing point n under the cards. */
  function tell(n) {
    const line = s.runs.get(n), label = s.entries[n - 1]?.label ?? '';
    if (line?.differs) return say(t('run.differs', { label, n: line.differs })); // copies that are not the same wavelet (26.11.)
    if (line) say(t(`run.${line.state}`, { label, n: line.copied }));
  }

  /** Why a join stopped (16.11.): into sign-debug.txt and as a short note in the menu, never silent. */
  const joinNote = (why) => {
    debugNote({ method: 'join', where: project?.label ?? 'Sign', error: String(why).slice(0, 300), ms: 0 });
    if (/no name sign yet/.test(String(why)) || ctx.role) return null; // not a failure (17.11.): the onboarding is not there yet, or a role says no hello — only in the log
    s.note = String(why).slice(0, 60); if (!panel.hidden) draw(); return null;
  };
  /**
   * The project's tide, then the hello at once (16.11., user: first start = automatic). The tide comes into the list
   * (joinProject); if no hello went out yet and the tide is open, the hello goes with name sign and password gestures.
   * Tapping or dragging onto the hello bubble stays a second way (a tide with a password waits for it first).
   */
  let again = null; // a tide that is silent (19.12.): asked again every 30 s while its bubble waits, one timer at a time
  const askAgain = () => { again ??= setTimeout(() => { again = null; joinTide().catch((err) => joinNote(`join: ${err?.message ?? err}`)); }, [...s.silent.values()].every((why) => why === 'held') ? Math.max(30_000, heldLeft()) : 30_000); }; // held (01.01.): its server counts each question, so the next one waits until it may be over
  /**
   * A moon's hello carries the same everywhere (22.12., user: „Das mit Passwortgesten vielen Sharingpoints und moons
   * vereinheitlichen“; flow.js HELLO_TAKES): ready = the name sign and the three password gestures are taken – and, where her
   * moon asked for new takes (join ↓, or ↑ beside an account that exists), taken with the two words that moon drew (25.12.).
   */
  const helloReady = async (label) => {
    const takes = await helloTakes({ tide: true }).catch(() => []), ask = askOf(label);
    return takes.length >= HELLO_TAKES.moon.length && (!ask || bringsWords(takes, ask.words));
  };
  const ANEW = 'sign.anew', askedAnew = () => (pocket.json(ANEW, []) ?? []).filter((a) => a?.label && a.words?.length === 2), askOf = (label) => askedAnew().find((a) => a.label === label) ?? null;
  /** The first of my sharing points whose moon asks, or null: what the menu's note names. */
  const asksNow = () => askedAnew().find((a) => points().some((p) => p.label === a.label)) ?? null;
  /** A moon asks for new takes, with two words it drew (25.12., 8-join/tide.js askedOf): kept until my hello with them went there; the button shows the way to the menu meanwhile. */
  const askAnew = (label, words) => { pocket.set(ANEW, [...askedAnew().filter((a) => a.label !== label), { label, words }]); s.note = t('hello.anew', { label }); tellWay(); };
  /** My hello went there, or the sharing point left my list: its moon's question is done. */
  const answeredAnew = (label) => { if (!askOf(label)) return; pocket.set(ANEW, askedAnew().filter((a) => a.label !== label)); if (s.note === t('hello.anew', { label })) s.note = asksNow() ? t('hello.anew', { label: asksNow().label }) : ''; tellWay(); };
  /** What this hello needs is taken first (app.js startRegistration), then it goes there by itself. Each moon that asks gets takes with its own two words: a tap on its hello begins them. */
  const register = (label) => {
    const ask = askOf(label);
    wanted(label, true);
    return onRegister(label, ask ? { anew: true, words: ask.words } : {});
  };
  let joining = null; // one at a time (17.11.): every change of the list loads anew and asked again, three hellos went out side by side
  const joinTide = () => (joining ??= joinTideOnce().finally(() => { joining = null; }));
  globalThis.addEventListener?.('online', () => { if (!ctx.role && s.note) { s.note = null; joinTide().catch((err) => joinNote(`join: ${err?.message ?? err}`)); } }); // the network back (18.12.): the tide asked again, the note goes
  async function joinTideOnce() {
    if (await joinProject(ctx, project, { report: joinNote })) await load();
    for (const p of further()) if (tidesOf(p).length && s.entries.filter((e) => e.label === p.label).length < 2) await bringTide(ctx, p).catch(() => {}); // brought in from another account of this device, or the app was closed between its two links (22.12.)
    if (s.silent.size) askAgain(); // the bubble is there, the tide still silent: asked again in 30 s
    // the project's tide by itself; a further one (22.12.) once its hello was tapped and what it carries was still to take
    await Promise.all(points().filter((p) => p.label === tideLabel || p.wanted).map((p) => sayTo(p.label).catch((err) => joinNote(`hello: ${err?.message ?? err}`))));
    return draw();
  }
  /** A tide that was silent answered: why it was goes out of the menu with it (01.01.). */
  const spoke = (label) => { const why = s.silent.get(label); s.silent.delete(label); if (why && s.note === t(`menu.tide.${why}`)) s.note = ''; };
  /** My hello to one tide, when nothing of it is missing. */
  async function sayTo(label) {
    if (await joins.get(label).catch(() => null)) return wanted(label, false);
    if (!s.entries.some((e) => e.label === label) || s.waitSecret) return null; // not in the list, or waiting for its password
    if (!(await helloReady(label))) return null; // what it carries is taken first; until then the bubble waits
    if (s.silent.get(label) === 'held' && heldLeft()) return null; // its server turns my address away for now (01.01.): the timer above comes back to it
    const m = await helloToTide(ctx, label).catch((err) => { // the tide silent (19.12., user: „Upload zu hello … Tide nicht erreichbar“): said with why, asked again
      const why = silenceOf(err);
      if (!answersLater(why)) { joinNote(`hello: ${err?.message ?? err}`); return null; }
      s.silent.set(label, why); askAgain();
      debugNote({ method: 'hello', where: label, error: String(err?.message ?? err).slice(0, 300), ms: 0 });
      s.note = t(`menu.tide.${why}`); if (!panel.hidden) draw(); return null;
    });
    if (!m) return s.silent.has(label) ? null : joinNote('hello: nothing went out');
    spoke(label); wanted(label, false); answeredAnew(label);
    (s.joinStates ??= new Map()).set(label, m.state); s.fresh.add(label); onHello(); tellWay();
    return m;
  }
  // One load at a time, each after the one before (17.11.): two side by side left the older one's opened sharing
  // points standing over the newer list, so the tide's drop link was missing and no hello went out.
  let loading = Promise.resolve();
  let firstLoad = Promise.resolve(); // the load at the start (below); what needs the list waits for it, the take never does
  const load = ({ anew = false } = {}) => (loading = loading.then(() => loadOnce(anew), () => loadOnce(anew))); // anew: every sharing point is asked again (→ on a card), else those that are open stay open (22.12.)
  async function loadOnce(anew = false) {
    const at = await findList(own, person.label, hers()); // my list: several persons may share this device
    const text = at ? dec.decode(await own.read(at)) : '';
    s.entries = text ? readList(text) : [];
    s.rules = text ? rulesOf(text) : [];
    if (!s.entries.some((e) => e.id === device && e.key)) { // this device in my own list with its check key z_ (14.11.):
      const { markKnot: key } = await deviceKeys(); amberWith = key; // whoever reads my list (atlas too) can check my ambers
      const added = await write({ add: { label: `${person.label} · ${device.slice(2, 6)}`, path: null, id: device, key: key.public } }).catch(() => null);
      if (added) return loadOnce(anew); // once; if it cannot be written, the list stays as it was
    }
    if (await takePendingLogin().catch(() => false)) return loadOnce(anew); // a role login moved here from another account (15.11.)
    if (await moonCard().catch(() => false)) return loadOnce(anew); // the moon of the object storage alone: its card first (22.12.)
    let opened = null;
    opened = await openAll(s.entries, { ...opening(), had: anew ? null : s.open, patience: PATIENCE_MS, onStart: s.loaded ? null : (open) => { s.open = open; showSources(); }, // the very first time: what this device knows of them already shows while they open (22.12.)
      onLate: (_n, sp) => { if (sp.store) sending.wake(sp.entry?.id); if (!opened || s.open === opened) cameLate(); } }); // wake: the beginnings on a fast store (tiered.js, 29.11.) // access: an object storage through the gateway (21.11.)
    s.open = opened;
    s.loaded = true; // the list and its sharing points are there (26.11.)
    await afterOpen();
  }
  /** What follows once sharing points are open: Similar's sources, keys, who waits, the moon's tide, my joins, my role. */
  async function afterOpen() {
    showSources();
    lookAmbered(); // key notes that lie there for this device (28.11.)
    waitingShares(ctx).then(async (list) => { // asks in the background
      const expected = expectedOf(ctx, list); // from accounts I brought in: taken in without a tap
      for (const item of expected) await acceptWaiting(ctx, item).catch(() => {});
      s.incoming = [...list.filter((x) => !expected.includes(x)), ...await groupFolders().then(takeGiven).catch(() => [])]; // and folders others gave me (16.11.): in by themselves, once (28.12.)
      if (!panel.hidden) draw();
    });
    findMoon().then(refreshTide); // moon? then the signer: who said hello, and the tide's piles
    lookForJoins(); // member: my joins; a state that changed builds its symbol up once
    await roleByName(); // Moon, Atlas, Groups (15.11.): known by the login's name, before the tide is asked
    if (!ctx.role) joinTide().catch((err) => joinNote(`join: ${err?.message ?? err}`)); // the first group: the project's tide (also after its password came); a role says no hello
    checkMoves().catch(() => {});
  }
  // a sharing point that answered after PATIENCE_MS (22.12.): it comes in where it stood waiting, several within 80 ms at once
  let lateTimer = 0;
  const cameLate = () => { clearTimeout(lateTimer); lateTimer = setTimeout(() => { afterOpen().catch(() => {}); run().catch(() => {}); sending.run().catch(() => {}); if (!panel.hidden) draw(); }, 80); };
  /** My joins looked at again: on every load, every 15 s while a hello waits, and when the app comes back (17.11.). */
  let looking = null;
  /** An answer tapped (22.12.): the look under way ends first, then this one – side by side both took the answer, and she joined twice. */
  const lookTapped = async () => { while (looking) await looking.catch(() => null); const run = followJoins(ctx); looking = run.catch(() => s.joinStates).finally(() => { looking = null; }); return run; };
  const lookForJoins = () => (looking ??= followJoins(ctx).then(async (states) => {
    for (const [label, st] of states) if (st === 'within' && (await joins.get(label).catch(() => null))?.tide) (s.tideLabels ??= new Set()).add(label); // joined tides: no card
    for (const [label, st] of states) if (s.joinStates?.get?.(label) !== st) s.fresh.add(label);
    s.joinStates = states;
    if (tellWay()) navigator.vibrate?.([20, 60, 20]); // the answer is there: felt, and the button shows the way
    if (!panel.hidden) draw();
    pinsDue(ctx).then((n) => { if (n != null && !panel.hidden) draw(); }, () => {}); // keys waiting in my folders (29.11., gateway [Code SharingPoints]/pins.mjs): at most every 5 min
    return states;
  }, () => s.joinStates).finally(() => { looking = null; }));
  const waitsForAnswer = () => [...(s.joinStates?.values?.() ?? [])].some((st) => st === 'hello');
  setInterval(() => { if (!document.hidden && waitsForAnswer() && navigator.onLine !== false) lookForJoins(); }, 15000);
  document.addEventListener('visibilitychange', () => { if (!document.hidden && waitsForAnswer()) lookForJoins(); });

  /** Ambered moves (15.11.): a sharing point that says its content went elsewhere breathes "→ host"; a tap follows it. ≤ 1 look per card per 10 min. */
  async function checkMoves() {
    s.moved ??= new Map(); s.moveSeen ??= new Map();
    let changed = false;
    for (const [, sp] of s.open) {
      const id = sp.entry?.id;
      if (!sp.store?.read || !id || Date.now() - (s.moveSeen.get(id) ?? 0) < 600000) continue;
      s.moveSeen.set(id, Date.now());
      const m = await readMove(sp.store);
      const to = m && !s.entries.some((e) => e.path === m.to) ? m.to : null;
      if ((s.moved.get(id) ?? null) !== to) { if (to) s.moved.set(id, to); else s.moved.delete(id); changed = true; }
    }
    if (changed && !panel.hidden) draw();
  }
  async function edit(change) {
    if (change?.remove != null) await moveNote(change.remove).catch(() => {}); // taken away right after everything was copied out: an ambered move note stays behind
    if (change?.remove != null) await logoutEntry(change.remove).catch(() => {}); // a login taken away: its app password deletes itself, the keychain forgets it
    if (change?.remove != null && [s.moonN, s.atlasN, s.groupsN].includes(change.remove)) { ctx.moon = undefined; ctx.tide = null; ctx.tideMade = null; ctx.tideThere = null; ctx.tidesThere = null; s.moonN = s.atlasN = s.groupsN = null; ctx.groups = null; ctx.atlas = null; s.tide = null; s.accounts = s.account = s.index = null; } // Moon or Atlas taken away: asked anew
    for (const c of [change].flat()) await write(c);
    await load();
    draw();
    run().catch(() => {}); // a new copy or backup starts now, not at the next start
  }
  /** Changes that belong together (22.12.): written one after another, the list read once. Only additions and rules – what is taken away goes through edit alone. */
  const editAll = async (changes) => (changes.some((c) => c?.remove != null) ? changes.reduce((before, c) => before.then(() => edit(c)), Promise.resolve()) : edit(changes));
  /** Log out one card (15.11.): its app password deletes itself on the Nextcloud unless another card of the same login still uses it; the keychain forgets it. */
  async function logoutEntry(n) {
    const e = s.entries[n - 1], spec = s.open.get(n)?.spec;
    const secret = e?.id ? await keychain.get(e.id) : null;
    if (!secret) return;
    const others = await Promise.all(s.entries.map(async (x, i) => i + 1 !== n && x.id && (await keychain.get(x.id)) === secret));
    if (spec?.kind === 'nextcloud' && !others.some(Boolean)) { await revokeAppPassword({ server: spec.server, user: spec.user, password: secret }); await keychain.remove?.(loginId(spec.server, spec.user)); } // its login password goes with its last card (01.01.)
    await keychain.remove?.(e.id);
  }
  /** A card taken away ≤ 10 min after everything was copied from it to another: the move note in it (before its key goes). */
  async function moveNote(n) {
    const c = s.copiedTo, e = s.entries[n - 1];
    if (!c || !e || c.fromId !== e.id || Date.now() - c.at > 600000 || !c.toPath) return;
    const store = s.open.get(n)?.store, keys = await deviceKeys();
    if (store) await writeMove(store, { to: c.toPath, device: { id: device, key: keys.markKnot.public }, markKnot: keys.markKnot, person });
    s.copiedTo = null;
  }
  /** Log out every card of one account (a quiet note from the moon, 15.11.). */
  async function logout(account) {
    if (!account) return;
    for (let i = 0; i < 10; i++) { // ≤ 10 cards of one account
      const n = [...s.open].find(([, sp]) => (account.server ? sp.spec?.server === account.server && sp.spec?.user === account.user
        : sp.spec?.kind === 'gateway' && account.user && Boolean(gatewayParts(sp.entry.path)?.prefix.startsWith(`${account.user}/`))))?.[0]; // an account in the object storage alone: its cards there (27.11.)
      if (!n) return;
      await edit({ remove: n });
    }
  }
  const say = (text) => {
    if (text === t('copied')) { // copied: the touched card flashes green, no word (14.11.)
      s.flash = role ?? 'sp:0';
      s.note = '';
      draw();
      setTimeout(() => { s.flash = null; draw(); }, 700);
      return;
    }
    s.note = text;
    draw();
  };
  const tideLabel = tidesOf(project).length ? project.label || 'Sign' : null; // the project's tide, if there is one
  // the sharing points with a moon this person knows (22.12., 8-join/tides.js): the project's first, then those brought in at +
  let furtherKept = { text: null, list: [] }; // asked for at every drawing: read anew only when it changed
  const further = () => {
    const text = pocket.get(POINTS);
    if (text !== furtherKept.text) { const l = pocket.json(POINTS, []); furtherKept = { text, list: Array.isArray(l) ? l : [] }; }
    return furtherKept.list;
  };
  const points = () => (ctx.role ? [] : [...(tideLabel ? [{ ...project, label: tideLabel }] : []), ...further()]); // a role says no hello
  const isTide = (label) => label != null && points().some((p) => p.label === label);
  const signerFor = (label) => (points().find((p) => p.label === label) ?? project)?.signer ?? null;
  /** Its hello was tapped while something it carries was still to take: it goes by itself after the last take (sayTo). */
  function wanted(label, on) { const all = further(); if (all.some((p) => p.label === label && Boolean(p.wanted) !== on)) pocket.set(POINTS, all.map((p) => (p.label === label ? { ...p, wanted: on || undefined } : p))); return null; }
  /** What the button says of my ways in: an answer that waits, wherever, comes first – else how it stands at the project's tide. */
  const wayNow = () => (points().some((p) => s.joinStates?.get?.(p.label) === 'ready') ? 'ready' : asksNow() ? 'again' : tideLabel ? s.joinStates?.get?.(tideLabel) ?? null : null);
  let wayTold = null; // the way as the take last heard it (22.12.: also right after the start, when a moon asked anew before)
  /** What the button shows about my hellos: a moon answered, a moon asks for new recordings, else where the first one stands. → true when an answer just came */
  const tellWay = () => { const now = wayNow(), came = now === 'ready' && wayTold !== 'ready'; wayTold = now; onTide(now); return came; };
  /** How every sharing point is opened: grants with this device's line knot (21.11.), the beginnings on a fast store where a point names one (tiered.js, 29.11.). */
  const opening = () => ({ keychain, own, folders, lineKnot, wake: [...(project?.wake ?? []), ...further().flatMap((p) => p.wake ?? [])] });
  const ctx = { every: () => every(), confirmed: () => confirmed(), project, s, keychain, edit, editAll, logout: (a) => logout(a), load, say, t, all, device, person, nameSign, helloTakes, tideLabel, tideSigner: project?.signer ?? null, points, signerFor, askAnew, bringPoint: (p) => bringPoint(p), roleAt: (login) => roleOfLogin(login), roleAccount: (...a) => roleAccount(...a), loggedIn: (a) => loggedIn(a), bucketOfMine: (text) => bucketOfMine(ctx, text, { label: words().join(' ') }), // its name: the words in the row, as a new group folder's
    atlasUser: project?.atlas ?? null, group: project?.group ?? undefined, gateway: gatewayOf(project), cardOf: (n) => all().find((x) => x.n === n), draw: () => draw(), hasGiven: (id) => given.has(id), showGiven: (src) => { given.set(src.id, src); showSources(); }, hideGiven: (id) => { given.delete(id); showSources(); }, show: (on) => show(on) };
  // the moon's tide and what Moon, Atlas, Groups do: their own wavelets (15.11., share-tide.js, share-accounts.js)
  const { refreshTide, lookNow, lookPile, pileList, moonStore, signerVerdict } = tidePart(ctx, { panel, onLookAll });
  const swarm = swarmPart(ctx); // a group's card spread open (26.11.): who is in, who waits, a tap takes in
  const viaApi = apiPart(ctx, { own, person }); // records of other systems as arrivals at a project's sharing points (29.11., share-api.js)
  const mine = contactsPart(ctx, { own, person, words, row: context, clipboard, say, t }); // my contacts (29.11., share-contacts.js): in LocalStorage, their groups where the cards are
  const here = nearSwarm(ctx, { direct, near, person }); // who is here with me now (30.11., share-near.js): found nearby and connected directly, a swarm beside my contacts
  const byItself = foundPart(ctx, { folders, pick: (more) => pickFolder(ctx, more), bring: (text) => bringIn(ctx, text) }); // what shows up by itself (05.12., share-found.js): a drive plugged into the phone, storage in the network – a waiting card, a tap takes it in
  mine.loaded();
  // a group without a chain (28.11., share-give.js): a tap on a person = this take now, a hold = always; what waits for me at the tides
  // what each may see of my wavelets (28.11., share-views.js): hold on her = always – her own view in my ambered folder
  let views = null, seenNow = new Map(); // person id → { label, wavelets, always }
  const refreshSeen = async () => { seenNow = views ? await views.seen().catch(() => new Map()) : new Map(); if (!panel.hidden) draw(); };
  const see = async (c, on) => {
    if (!views || !(await views.ambered())) return null;
    const p = personOf(swarm.cards(), c);
    const r = on ? await views.give(p, { always: true }) : await views.hide(p.id);
    await refreshSeen();
    return r;
  };
  // a group holds sharing points (29.11., group-points.js): where each of its people receives – tap on her = straight there
  const groupStore = (label) => { const { full, drop } = swarm.sides(label); return full ?? drop ?? null; };
  const pointsCache = new Map(); // group label → { at, points }
  const pointsFor = async (label, personId) => {
    const g = groupStore(label); if (!g) return [];
    const c = pointsCache.get(label);
    const points = c && Date.now() - c.at < 60e3 ? c.points : await pointsIn(g).catch(() => []);
    pointsCache.set(label, { at: Date.now(), points });
    return points.filter((p) => p.for.id === personId);
  };
  const openDrop = async (drop) => { const r = (await openAll([{ ...drop, id: drop.id ?? `drop:${drop.path}` }], opening())).get(1); return r && !r.error ? r.store : null; };
  /**
   * My side (29.11.): drops that came straight into a sharing point of mine are taken in by themselves when the device
   * that sent them is one I know – within one of my groups (its hello) or within my tide; the others wait as before.
   */
  async function takeKnownDrops() {
    const known = Object.fromEntries(swarm.cards().filter((c) => c.id && c.key).map((c) => [c.id, c.key]));
    const { viewKnot } = await deviceKeys();
    let n = 0;
    for (const [m, sp] of s.open) {
      if (!sp?.store || sp.store.dropOnly || sp.store.readOnly || !(await amber.signs(m))) continue; // mine: I sign it
      const r = await takeKnown({ store: sp.store, known: { ...known, ...await knownDevices(sp.store).catch(() => ({})) }, device: ctx.device, viewKnotPrivate: viewKnot.privateKey }).catch(() => ({ taken: [] }));
      n += r.taken.length;
    }
    if (n) { showSources(); say(t('points.came', { n })); }
    return n;
  }
  /** A card carried onto someone's bubble in an open group: there she receives for this group (or I, onto my own). */
  async function pointFor(from, role) {
    const label = swarm.group(), card = ctx.cardOf(from), entry = s.entries[from - 1], g = label ? groupStore(label) : null;
    const id = role.slice(6), m = id === 'me' ? null : swarm.card(id);
    const shake = () => { s.shake = role; draw(); setTimeout(() => { s.shake = null; draw(); }, 400); return null; };
    if (!g || !entry?.path || !card || card.service) return shake();
    const forPerson = id === 'me' ? { id: ctx.person.id, label: ctx.person.label } : { id: m?.person?.id ?? m?.id, label: m?.person?.label ?? m?.label ?? '' };
    const cards = swarm.cards().filter((c) => (c.person?.id ?? c.id) === forPerson.id && c.viewKnot);
    const k = await deviceKeys();
    const devices = id === 'me' ? [{ id: ctx.device, viewKnot: k.viewKnot.public }, ...cards.filter((c) => c.id !== ctx.device).map((c) => ({ id: c.id, viewKnot: c.viewKnot }))] : cards.map((c) => ({ id: c.id, viewKnot: c.viewKnot }));
    if (!forPerson.id || !devices.length) return shake();
    await addPoint({ group: g, point: { for: forPerson, label: `${forPerson.label} · ${card.label}`, drop: { label: entry.label, path: entry.path, ...(entry.key ? { key: entry.key } : {}) }, devices }, by: { device: { id: ctx.device, label: ctx.person.label, key: k.markKnot.public }, markKnot: k.markKnot, person: ctx.person } }).catch(() => null);
    pointsCache.delete(label); navigator.vibrate?.(10);
    return say(t('points.added', { label: card.label, who: forPerson.label, group: label }));
  }
  const give = givePart(ctx, { own, keys: deviceKeys, lastChain, once, sides: swarm.sides, card: swarm.card, kept, keep, onTaken: () => showSources(), see, pointsFor, openDrop });
  // end to end of every storage one can choose (28.11., share-amber.js): double tap = on · → and every load = keys that lie there for me
  const reopenOne = async (n) => { const again = (await openAll([s.entries[n - 1]], opening())).get(1); if (again && !again.error) s.open.set(n, again); };
  const twinsOf = (n) => { const label = s.entries[n - 1]?.label, g = label ? groupOf(ctx, label) : null; return [...new Set([g?.read?.n, g?.drop?.n, ctx.cardOf(n)?.drop])].filter((x) => x && x !== n); };
  const amber = amberPart(ctx, { keys: deviceKeys, kept, keep, reopen: reopenOne, twins: twinsOf, describe: async (n) => ((await makeSharingPoint(ctx, s.entries[n - 1]?.id)) ? s.open.get(n)?.description ?? null : null),
    personal: (n) => { const card = ctx.cardOf?.(n); return !card?.group && !card?.under; } }); // 11.12.: a group's sharing point never decides which dolphin is my own
  amberMarks = (n) => amber.marks(n);
  const ownAmbered = async () => { // my own ambered storage: my folder in the object storage, else an ambered one I sign that is no group
    const mineThere = await ownFolder(s.entries, keychain).catch(() => null), n = mineThere ? s.entries.indexOf(mineThere.entry) + 1 : 0;
    if (n && amber.marks(n).ambered && !amber.marks(n).view) return n;
    for (const [m] of s.open) { const card = ctx.cardOf(m), mk = amber.marks(m); if (mk.ambered && !mk.view && !card?.group && !card?.under && await amber.signs(m)) return m; }
    return null;
  };
  views = viewsPart(ctx, { keys: deviceKeys, kept, keep, own: ownAmbered });
  ctx.viewAll = (n) => amber.keyOf(n); // travels in the hello back of whoever comes into an ambered group (share-group.js welcome)
  ctx.renewKey = (n) => amber.renew(n); // a group renewed = a new key for everyone within now
  /** Double tap on a storage others read too: end to end on (never off), said in one line with who opens it. */
  async function amberOn(n) {
    const label = ctx.cardOf(n)?.label ?? s.entries[n - 1]?.label ?? '';
    const deny = (why) => { s.shake = `sp:${n}`; draw(); setTimeout(() => { s.shake = null; draw(); }, 400); return say(t(why, { label })); };
    if ([s.moonN, s.atlasN, s.groupsN].includes(n) || isTide(label)) return deny('amber.no'); // a tide and the roles' logins: the join reads there
    s.flash = `sp:${n}`; draw(); // consented too (30.11.): ambered all the same – my key goes to the moons of the tide (giveDue), so the index and atlas go on reading
    const r = await amber.on(n).catch((err) => { debugNote({ method: 'amber', where: label, error: String(err?.message ?? err).slice(0, 200), ms: 0 }); return { state: 'no' }; });
    s.flash = null;
    if (r.state === 'on' || r.state === 'in') { showSources(); navigator.vibrate?.(8); await giveDue().catch(() => {}); }
    if (r.state === 'on') return say(t(r.holders > 1 || r.paper ? 'amber.on' : 'amber.onlyHere', { label, n: r.holders, paper: r.paper ? t('amber.paper') : '' }) + (r.left ? ` · ${t('amber.left', { n: r.left })}` : ''));
    if (r.state === 'no' || r.state === 'locked') return deny(`amber.${r.state}`);
    return say(t(`amber.${r.state}`, { label }));
  }
  /** The sharing point a card of mine came from: whose join brought its account – else the project's. */
  async function tideOfCard(n) {
    for (const p of points()) { const a = (await joins.get(p.label).catch(() => null))?.account; if (a && ownCardOf(a) === n) return p.label; }
    return tideLabel;
  }
  /**
   * Ambered AND consented (30.11., user: „das Gerät gibt den Schlüssel an den moon, atlas öffnet ihn“): for every ambered
   * storage I sign that has a (consent) rule, my newest key goes to the moons the tide's description names
   * (share-amber.js forMoons, 8-join/key-for.js); consent taken back = what this device gave there is removed.
   * After every load, after ambering and after ←: a moon named later, or a key renewed since, is caught up then.
   */
  const consentedAt = (n) => [n, ctx.cardOf(n)?.drop].some((x) => x && s.rules.some((r) => r.to === x && r.mark === 'consent'));
  async function giveDue() {
    for (const [n] of s.open) {
      const mk = amber.marks(n);
      if (!mk.ambered || mk.view) continue;
      if (!consentedAt(n)) { if (amber.given(n)) await amber.forMoons(n, [], false).catch(() => null); continue; }
      const moons = await moonsOfTide(ctx, { label: await tideOfCard(n) }).catch(() => []); // the moons of the sharing point it came from (22.12.)
      if (moons.length) await amber.forMoons(n, moons).catch((err) => debugNote({ method: 'amber', where: 'for the moons', error: String(err?.message ?? err).slice(0, 200), ms: 0 }));
    }
  }
  /**
   * End to end by itself (30.11., user: „Versiegelung“; decided 27.11.: on everywhere): with project.json "amber": "own"
   * my own sharing point at the project's storage is ambered without a double tap – as soon as someone besides this
   * device could open it: the emergency sheet is printed (paper), or I consented there and the tide names a moon (my
   * key goes to it, giveDue). Alone it would be closed for good with a lost or newly installed phone, so it waits.
   * Looked at after every load; a role's login (Moon, Atlas, Groups) is never ambered.
   */
  async function amberOwn() {
    if (ctx.role) return null;
    let last = null;
    for (const p of points()) if (p.amber === 'own') last = (await amberOwnAt(p)) ?? last; // every sharing point that says so (22.12.)
    return last;
  }
  async function amberOwnAt(point) {
    const mine = (await joins.get(point.label).catch(() => null))?.account ?? null; // the account that came with the join
    const there = await ownFolder(s.entries.filter((e) => gatewaysOf(point).some((g) => String(e.path ?? '').startsWith(`${g.replace(/\/$/, '')}/`))), keychain).catch(() => null); // its object storage: my folder with my grant
    const n = there ? s.entries.indexOf(there.entry) + 1 : ownCardOf(mine);
    if (!n || !s.open.get(n)?.store) return null;
    const mk = amber.marks(n);
    if (mk.ambered || mk.locked) return null;
    const paper = Boolean(await Promise.resolve(keychain.get(PAPER_ID)).catch(() => null));
    const moons = consentedAt(n) ? await moonsOfTide(ctx, { label: point.label }).catch(() => []) : [];
    if (!paper && !moons.length) return null;
    const r = await amber.on(n).catch((err) => { debugNote({ method: 'amber', where: 'own', error: String(err?.message ?? err).slice(0, 200), ms: 0 }); return { state: 'no' }; });
    if (r.state === 'on' || r.state === 'in') showSources();
    return r.state === 'on' || r.state === 'in' ? r.state : null;
  }
  /** Keys that lie in the storages for this device, and the signer's upkeep; after every load, in the background. */
  let amberLook = null, askedOnce = false;
  const lookAmbered = () => (amberLook ??= amber.lookAll({ each: () => { showSources(); if (!panel.hidden) draw(); } }).then(async (changed) => { // each one shows as soon as it opens (22.12.)
    for (const [n] of s.open) await amber.step(n).catch(() => null);
    if (await amberOwn().catch(() => null)) changed.push(0);
    await giveDue().catch(() => {});
    const asks = await amber.askKeys().catch(() => []); // a new device of mine: a hello where my notes lack me (05.12.)
    if (asks.length && !askedOnce) { askedOnce = true; say(t('amber.askedKeys', { code: asks[0].code })); }
    s.devicesWaiting = await amber.asked().catch(() => s.devicesWaiting ?? []); // the other side: my devices asking
    await takeKnownDrops().catch(() => {}); // what came into my sharing points from people I know (29.11.)
    await views?.applyAlso().catch(() => {}); // the store was opened again: whoever gets every new wavelet, gets it
    await refreshSeen();
    if (changed.length) showSources();
    if (!panel.hidden) draw();
  }, () => {}).finally(() => { amberLook = null; }));
  let givenLook = null;
  const lookGiven = () => (givenLook ??= give.look(all().filter((x) => x.group).map((x) => x.label)).then(() => { if (!panel.hidden) draw(); }, () => {}).finally(() => { givenLook = null; }));
  const seesByDevice = () => { const m = new Map(); for (const c of swarm.cards()) { const p = seenNow.get(c.person?.id ?? c.id); if (p) m.set(c.id, p.files); } return m; };
  // connections (29.11., connections.js): the ways to reach a someone outside Sign – a ring round her bubble, a swipe that way opens the app
  const someoneOf = (id) => { const c = swarm.card(id); return c ? { id: c.person?.id ?? c.id, label: c.person?.label ?? c.label ?? '' } : null; };
  const waysOf = (id) => { if (mine.opened()) return mine.waysOf(id); const p = id === 'me' ? null : someoneOf(id); return p ? forPerson(mine.all(), p) : []; };
  const waysOfAll = () => { if (mine.opened()) return mine.waysOfAll(); const all = mine.all(), seen = new Set(), out = []; for (const c of swarm.cards()) { const p = { id: c.person?.id ?? c.id, label: c.person?.label ?? c.label ?? '' }; if (seen.has(p.id)) continue; seen.add(p.id); out.push(...forPerson(all, p)); } return out; }; // from my bubble: everyone in the open group, each person once
  const waysMarks = () => { const m = new Map(), all = mine.all(); for (const c of swarm.cards()) { const k = forPerson(all, { id: c.person?.id ?? c.id, label: c.person?.label ?? c.label ?? '' }).map((x) => x.kind); if (k.length) m.set(c.id, k); } const mine = [...new Set(waysOfAll().map((x) => x.kind))].filter((k) => k === 'mail' || k === 'text'); if (mine.length) m.set('me', mine); return m; };
  /** A swipe from a bubble by dx, dy: the kind of connection that lies that way, or null (then the bubble is carried as before). */
  const connectionAt = (id, dx, dy) => towards(dx, dy, mine.opened() ? mine.marks(id) : id === 'me' ? (waysMarks().get('me') ?? []) : waysOf(id).map((x) => x.kind));
  /** Open it: her app at her (the newest of that kind), or from my bubble one link with everyone in the group who has that kind. */
  function reach(id, kind) { // not connect (29.11.): that name is 2-storage/connect.js' – since #174 this one hid it where the moon's tide is opened
    const one = id === 'me' ? null : waysOf(id).find((x) => x.kind === kind);
    const url = id === 'me' ? groupLink(kind, waysOfAll()) : one ? linkOf(one) : null;
    if (!url) { s.shake = `swarm:${id}`; draw(); setTimeout(() => { s.shake = null; draw(); }, 400); return null; }
    navigator.vibrate?.(8);
    try { if (/^https?:/i.test(url)) globalThis.open(url, '_blank', 'noopener'); else globalThis.location.href = url; } catch { /* no app takes it */ }
    return null;
  }
  /** + carried onto her bubble: a date written or copied = her birthday · a number, a mail address, a link to an account on the clipboard = her connection. */
  async function addConnection(id) {
    if (id === 'me' && mine.opened()) { // + onto my bubble in my contacts (30.11.): the written row as someones, a group in brackets
      const n = await mine.create().catch(() => 0);
      if (!n) { s.shake = 'swarm:me'; draw(); setTimeout(() => { s.shake = null; draw(); }, 400); return say(t('connections.none')); }
      navigator.vibrate?.([10, 40, 10]); draw();
      return say(t('connections.contacts', { n }));
    }
    const who = mine.opened() ? { id, label: mine.all()[id]?.label ?? '' } : someoneOf(id);
    const r = who ? await mine.addTo(who.id, { label: who.label }) : null;
    if (!r) { s.shake = `swarm:${id}`; draw(); setTimeout(() => { s.shake = null; draw(); }, 400); return say(t('connections.none')); }
    navigator.vibrate?.(10); draw();
    return say(r.born ? t('connections.born', { who: r.label || who.label, date: bornText(r.born) }) : t('connections.added', { who: r.label || who.label, n: new Set(r.found.map((x) => x.kind)).size }));
  }
  /** A contacts app's export (.vcf, 29.11.): every card kept as my description of that someone (share-mine.js). name: the wavelet's name. */
  async function importContacts(text, { name = '' } = {}) {
    const came = await mine.take(text, { name });
    say(t('connections.contacts', { n: came }));
    return came;
  }
  const receivesIn = (label) => { // devices whose person named where she receives in this group (29.11.)
    const c = pointsCache.get(label); if (!c) { pointsFor(label, null).then(() => draw()).catch(() => {}); return new Set(); }
    const people = new Set(c.points.map((p) => p.for.id));
    return new Set(swarm.cards().filter((x) => people.has(x.person?.id ?? x.id)).map((x) => x.id));
  };
  ctx.marksOf = (label) => ({ ...give.marks(label), sees: seesByDevice(), receives: receivesIn(label), ways: waysMarks(), chosen: s.meaning === 'choose' ? new Set(chosen()) : null, duneTo: direct()?.duneTo?.() ?? null }); // the dune in the moment (08.12.): to whom mine goes
  ctx.afterSwarmLook = () => { lookGiven(); };
  ctx.onPerson = async (how, label, b) => { // a bubble within an open group, not my own
    if (how === 'tap' && s.meaning === 'choose') { navigator.vibrate?.(5); await onChoose(b.label); return draw(); } // opened from Similar: she is who
    const d = direct();
    if (d?.has(b.id)) { // connected directly (30.11.): at once through the connection, nothing waits at a tide
      if (how === 'hold') { const chain = await give.chainFor(label, b.id).catch(() => null); if (!chain || !d.sendGrant(b.id, chain, label)) { swarm.shake(b.id); return say(t('give.no', { label: b.label })); } navigator.vibrate?.([15, 40, 15]); return say(t('give.always', { label: b.label })); }
      const chainPath = await lastChain();
      if (!chainPath) { swarm.shake(b.id); return say(t('give.nothing', { label: b.label })); }
      const n = await d.sendChain(b.id, chainPath);
      navigator.vibrate?.(15);
      return say(n ? `${t('share')} → ${b.label}` : t('notReachable'));
    }
    try {
      const r = how === 'hold' ? await give.hold(label, b.id) : await give.tap(label, b.id);
      if (r === 'no' || r === 'nothing') { swarm.shake(b.id); return say(t(`give.${r}`)); }
      navigator.vibrate?.(r === 'always' ? [15, 40, 15] : 15);
      return say(r === 'sent' ? `${t('share')} → ${b.label}` : t(`give.${r}`, { label: b.label }));
    } catch (err) {
      debugNote({ method: 'give', where: `${label} ${b.label}`, error: String(err?.message ?? err).slice(0, 200), ms: 0 });
      swarm.shake(b.id);
      return say(t('notReachable'));
    }
  };
  /**
   * Direct (30.11., 9-ui/direct.js): double tap on her bubble in an open group = call her · on my bubble = call everyone
   * within · on a contact (no shared group) = a link to send her through any app. What is given to someone connected
   * (tap: the take or line in the button · hold: my folder) goes through the connection.
   */
  const directTideOf = (label) => { const side = swarm.sides(label); return { group: label, read: side.read, write: side.full ?? side.drop, card: (id) => swarm.card(id) }; };
  function directOn(id) {
    const d = direct();
    if (!d) return null;
    if (here.opened()) return here.twice(id); // who is here: her = connect · my bubble = everyone found
    if (mine.opened()) { const c = mine.all()[id]; if (!c) return null; navigator.vibrate?.(10); return d.invite(c.label); }
    const v = swarm.view();
    if (!v) return null;
    const where = directTideOf(v.label), within = [...(v.swarm?.within?.values() ?? [])].filter((b) => b.id !== v.me);
    const byTide = (b) => { const card = swarm.card(b.id) ?? b; return card?.viewKnot ? d.call({ ...card, label: card.label ?? b.label }, where) : (swarm.shake(b.id), null); };
    const call = async (b) => { const way = near(), tag = way?.running?.() ? await tagOf(b.id) : ''; return tag && way.reaches(tag) ? way.connect(tag) : byTide(b); }; // her device is found nearby (its tag is the one of its id): through that way, no net needed – else a note at the group's tide
    if (id === 'me' || id === v.me) { navigator.vibrate?.([10, 40, 10]); show(false); return Promise.all(within.map(call)); }
    const her = v.swarm?.within?.get(id);
    if (!her) return null;
    navigator.vibrate?.(10); show(false);
    return call(her);
  }
  /**
   * ◎ drawn in an open swarm (08.12., user: „Baue das“, after „von dem Standort Icon dahinziehen“): onto her bubble =
   * my dune goes to her in the moment (direct.js shareDune) – not connected yet: she is called, it goes once the
   * connection stands · onto my own bubble = to everyone within (as a double tap there calls everyone) · the small ◎
   * at her bubble drawn off = it stops. Hers to me: her card on my map (paint-over.js personMarks). → the result of shareDune, or null
   */
  function duneOnto(id) {
    const d = direct(), v = swarm.view();
    if (!d || !v) return null;
    if (id === 'me' || id === v.me) {
      const within = [...(v.swarm?.within?.values() ?? [])].filter((b) => b.id !== v.me);
      for (const b of within) d.shareDune(b.id);
      navigator.vibrate?.([10, 40, 10]);
      return within.some((b) => !d.has(b.id)) ? directOn('me') : draw();
    }
    if (!v.swarm?.within?.get(id)) return null;
    const r = d.shareDune(id);
    navigator.vibrate?.(10);
    return r === 'waits' ? directOn(id) : draw();
  }
  function duneOff(id) { direct()?.shareDune(id, false); navigator.vibrate?.(6); return draw(); }
  /** Someone onto a group card (28.11.): the group's invitation, ambered for her at the tide of a group we share. */
  async function toGroup(card, via, onto) {
    const target = onto ? ctx.cardOf(onto) : null, role = `sp:${onto}`;
    if (!target?.group) { draw(); return null; }
    s.sending = role; draw();
    const r = await give.invite(card, via, target.label).catch((err) => { debugNote({ method: 'invite', where: `${via} → ${target.label}`, error: String(err?.message ?? err).slice(0, 200), ms: 0 }); return 'fail'; });
    s.sending = null;
    if (r !== 'invited') { s.shake = role; draw(); setTimeout(() => { s.shake = null; draw(); }, 400); return say(r === 'fail' ? t('notReachable') : t(`give.${r}`, { label: target.label })); }
    navigator.vibrate?.([15, 40, 15]);
    return say(t('give.invited', { label: card.label ?? '', group: target.label }));
  }
  /** Her bubble carried out of an open group: the cards come back under the finger, the drag goes on (28.11.). */
  function carry(id) {
    const v = swarm.view(), c = v && swarm.card(id);
    if (!v || !c || s.carry) return false;
    s.carry = { card: c, via: v.label };
    swarm.close({ silent: true });
    draw();
    return true;
  }
  /** A card spread open (28.11.): what is inside – the menu closes, Similar shows the takes of this sharing point (0 = this device) and nothing else. */
  async function inside(n) {
    const card = n === 0 ? null : ctx.cardOf(n), role = `sp:${n}`;
    if (n !== 0 && (!card || card.service || card.dropOnly || card.state !== 'ok')) { s.shake = role; draw(); setTimeout(() => { s.shake = null; draw(); }, 400); return null; }
    if (card) { const r = gestureOn(card.n, 'choose', s.rules); if (r.edit) await edit(r.edit); } // Similar reads it from now on
    navigator.vibrate?.(8);
    show(false);
    return onInside(card ? card.label : 'own');
  }
  /** A card that waits for me at a group's tide, tapped: taken (a grant = her folder as a card of mine · a take = into my wavelets). */
  async function takeWaiting(i, role) {
    s.sending = role; draw();
    const r = await give.take(i).catch((err) => { debugNote({ method: 'take', where: 'tide', error: String(err?.message ?? err).slice(0, 200), ms: 0 }); return null; });
    s.sending = null;
    if (!r) { s.shake = role; draw(); setTimeout(() => { s.shake = null; draw(); }, 400); return say(t('notReachable')); }
    navigator.vibrate?.(20);
    return say(r.until ? t('give.until', { label: r.label, until: shown(r.until) }) : `${t('share')} ← ${r.label}`);
  }
  const movesWaiting = () => [...(s.movesWaiting?.values() ?? [])]; // moves she is asked about (move.js (ask), share-group followJoins)
  const pinsWaiting = () => [...(s.pinsWaiting?.values() ?? [])]; // keys the moon gave past her, waiting in her folder (29.11., pins.mjs): tap = yes, ↓ = no
  const pinAt = (a) => givenAt(a) - give.waiting().length - movesWaiting().length; // after the moves
  const devicesWaiting = () => s.devicesWaiting ?? []; // my other devices asking for my keys (05.12., share-amber.js asked): ↑ = give, ↓ = not now
  const devAt = (a) => pinAt(a) - pinsWaiting().length; // after the pins
  const givenAt = (a) => Number(a) - s.incoming.length - (s.signersWaiting?.length ?? 0); // cards that wait: shares, new signers, then what lies at the tides
  const { coveOf, keyOfAccount, atlasCount, newGroup, showIndex, indexCards, showAccounts, accountCards, showGroups, groupCards, addToGroup, givenCount, given: givenN } = accountPart(ctx, { words, onLookAll, project });
  // cove (05.12., cove-app.js): the sharing points zoomed together = cove where similar lies, there at once, its sizes follow (01.01.) – every sharing point
  // I reach; the moon: every account of its coves, the ones within by name first, and over its own circle or a card of its own what it reaches itself
  const coveFrom = (src) => { show(false); navigator.vibrate?.(8); return onCove(src); };
  const openCoveAll = () => coveFrom({ kind: 'all', title: project?.label || 'Sign', items: (s.tide?.within ?? []).map((x) => ({ id: userOf(x.folder), label: x.name, given: null, used: 0 })), frame: {}, waits: true, load: async () => [], later: (say) => coveOf().then((all) => say({ ...all, waits: false })) });
  /** over: the role that lay between the two fingers, or null (the ground) */
  const openCove = (over = null) => (ctx.moon && (circleOf(over) == null || circleOf(over) === s.moonN) ? openCoveAll() : coveFrom(mineSource(lying(), person.label, own)));
  /** What lies in the menu, each once with every way into it (a group: its two links), and a role's own logins (Moon, Atlas, Groups) */
  const lying = () => [...all().filter((x) => !x.under), ...[s.moonN, s.atlasN, s.groupsN].filter(Boolean).map((n) => ({ n, label: s.entries[n - 1]?.label }))]
    .map((x) => ({ label: x.label, stores: [x.n, x.drop].map((n) => s.open.get(n)?.store).filter(Boolean) })).filter((x) => x.stores.length);
  ctx.withPaper = async (word, thoughts = null) => { const r = await amber.withPaper(word, thoughts); if (r.opened.length) { showSources(); navigator.vibrate?.(8); } return r; }; // ← paste of the paper password (share-add.js)
  ctx.keyOfAccount = (user) => keyOfAccount(ctx.atlas, user); // the moon's welcome of a known person's next device (share-group.js): her view all, if she gave it
  ctx.showIndex = showIndex;

  // ---------- doing what a gesture says ----------
  async function shareTo(n, kinds = null) {
    const sp = s.open.get(n);
    const chainPath = await lastChain();
    if (sp?.shut) return say(t('amber.shut', { label: sp.entry.label }));
    if (!sp?.store || !chainPath) return say(t('notReachable'));
    s.focus = n;
    const card = ctx.cardOf(n);
    const target = { entry: { ...sp.entry, always: kinds ?? (card.kinds.length ? card.kinds : KINDS) }, description: sp.description ?? { kinds: KINDS }, store: sp.store };
    await shareTake({ own, chainPath, device, person, now: Date.now(), targets: [target], once: once(), markKnot: (await deviceKeys()).markKnot }); // once: a held strand (parallel)
    return say(`${t('share')} → ${sp.entry.label}`);
  }

  /** The last take through the system share sheet (14.11.): video or picture, sound, text as files. */
  async function outside(target = undefined) {
    if (s.pending) { // something prepared (the emergency sheet): it goes, then the sheet closes
      const p = s.pending;
      if (target?.glyph === 'print') return printFile(p.files[0]).then((ok) => { if (ok) return show(false); debugNote({ method: 'print', where: 'sheet', error: 'no print dialog', ms: 0 }); return send(p).then(() => show(false)); }, (e) => { debugNote({ method: 'print', where: 'sheet', error: String(e?.message ?? e).slice(0, 200), ms: 0 }); return send(p).then(() => show(false), () => say(t('notReachable'))); }); // the print dialog failed (06.12.): the system share sheet instead, the reason in sign-debug.txt
      if (target?.glyph === 'save') return saveFiles(p.files).then(() => show(false), () => null);
      const done = target === undefined ? send(p) : sendTo(target, p);
      return done.then(() => show(false), () => say(t('notReachable')));
    }
    if (mine.opened()) { // my contacts open (29.11.): the open group as one .vcf – to any app, saved, or downloaded
      const { file: wavelet, n } = await mine.file(), wavelets = [wavelet];
      say(t('connections.out', { n, name: wavelet.name }));
      if (target === undefined) return send({ title: wavelet.name, files: wavelets }).catch(() => null);
      if (target.glyph === 'save') return saveFiles(wavelets).catch(() => null);
      return sendTo(target, { files: wavelets }).catch(() => say(t('notReachable')));
    }
    const chainPath = await lastChain();
    if (!chainPath) return say(t('notReachable'));
    const defs = [...readWavelet(dec.decode(await own.read(chainPath))).defs.values()].filter((d) => ['v', 'a', 'x'].includes(d.kind) && d.id);
    const wavelets = await filesOf(own, defs.map((d) => d.id));
    if (!wavelets.length) return say(t('notReachable'));
    if (target === undefined) return send({ title: 'Sign', files: wavelets }).catch(() => null);
    if (target.glyph === 'save') return saveFiles(wavelets).catch(() => null); // into a folder the person picks
    s.flash = role; draw(); setTimeout(() => { s.flash = null; draw(); }, 700); // seen at once; the app opens after the wavelets are ready
    return sendTo(target, { files: wavelets }).catch(() => say(t('notReachable')));
  }
  const FIRST_APPS = ['com.whatsapp', 'org.thoughtcrime.securesms', 'org.telegram', 'com.google.android.gm', 'com.google.android.apps.messaging', 'com.google.android.apps.docs', 'com.google.android.documentsui', 'com.google.android.gms', 'com.android.bluetooth', 'com.instagram']; // messenger, mail, Drive, save to wavelets, Nearby Share
  /** Android (14.11.): the apps that take a share, the most used first, loaded once when the menu first opens. */
  async function loadApps() {
    if (s.apps) return;
    let used = {};
    used = pocket.json('sign.apps', {}) ?? {};
    const [found, mine] = await Promise.all([targets('*/*'), defaults()]);
    const list = found.filter((a, i) => found.findIndex((b) => b.pkg === a.pkg) === i); // one per app
    if (!list.length) { s.apps = { list: [], x: 0 }; return; }
    // fixed in front (15.11.): the person's wavelet manager (saves into a folder), print, the own mail app, WhatsApp, Bluetooth — then the rest
    const take = (test) => { const i = list.findIndex(test); return i < 0 ? [] : list.splice(i, 1); };
    const FILES = ['com.google.android.apps.nbu.files', 'com.sec.android.app.myfiles', 'com.mi.android.globalFileexplorer', 'com.android.fileexplorer', 'com.coloros.filemanager', 'com.huawei.filemanager', 'com.google.android.documentsui'];
    take((a) => FILES.includes(a.pkg) || (mine.files && a.pkg === mine.files.pkg)); // the wavelet manager's own share entry: saving goes through the folder picker below
    const front = [
      { label: mine.files?.label ?? 'Dateien', pkg: '__save', glyph: 'save', icon: mine.files?.icon }, // looks like the own Wavelets app, opens its folder picker
      { label: 'Drucken', pkg: '__print', glyph: 'print' },
      ...take((a) => mine.mail && a.pkg === mine.mail), ...take((a) => a.pkg === 'com.whatsapp'), ...take((a) => /bluetooth/.test(a.pkg)),
    ];
    s.apps = { list: [...front, ...list.sort((a, b) => (used[b.pkg] ?? 0) - (used[a.pkg] ?? 0))], x: 0 };
    if (!panel.hidden) draw();
  }
  /** The row as shown: printing only for a page (the emergency sheet), not for a take. */
  const rowApps = () => (s.apps?.list ?? []).filter((x) => x.glyph !== 'print' || s.pending);
  function usedApp(app) {
    { const used = pocket.json('sign.apps', {}) ?? {}; used[app.pkg] = (used[app.pkg] ?? 0) + 1; pocket.set('sign.apps', used); }
  }

  /** Moon: the paper as a signer, certified by this device into the tide (lost phone → the code certifies the new one).
   *  The code stands on the paper only (27.11., audit H3): the keychain keeps the paper's public half and where its
   *  certificate lies. A sheet made later names the paper without its code; a new code is a new paper (renew). Until
   *  the app closes the code just made is still at hand, for a sheet that did not get through.
   *  → { code (only when just made), id, key, path, at } */
  async function paperForTide(renew, word, thoughts) { // moon (08.12., 09.12.): the paper's mark knot (paper password + thoughts) is the tide's signer, like every person's
    const { markKnot, certify } = await import('../8-join/signers.js');
    const kept = await paperOnly(), paper = await markKnot(word, thoughts);
    if (kept?.key === paper.key && !renew) return kept;
    const me = await deviceKeys();
    const cert = await certify({ by: { id: device, label: person.label, privateKey: me.markKnot.privateKey }, signer: paper, person });
    await moonStore().write(cert.path, new TextEncoder().encode(cert.text));
    if (kept?.path && kept.key !== paper.key) await moonStore().remove(kept.path).catch(() => {}); // the old paper no longer certifies
    const mine = { id: paper.id, key: paper.key, path: cert.path, at: Date.now() };
    await keychain.set(SIGNER_PAPER_ID, JSON.stringify(mine));
    return mine;
  }
  /**
   * My thoughts, asked now (09.12.): once when a mark knot stands somewhere to check it against, twice when none does yet
   * (the first sheet sets it). A wrong one says so and gives null; closing the field gives null.
   */
  async function thoughtsHere() {
    const { askThoughts } = await import('./thoughts-ask.js');
    const first = !(await amber.markThere().catch(() => false));
    const k = await askThoughts({ twice: first, say: { ask: t('thoughts.ask'), again: t('thoughts.again'), differ: t('thoughts.differ') } });
    if (k == null) return null;
    if (first) return k;
    if (await amber.knows(k).catch(() => false)) return k;
    say(t('thoughts.wrong'));
    return null;
  }
  /** What is kept of the paper as the tide's signer: { id, key, path, at }. */
  const paperOnly = async () => JSON.parse((await keychain.get(SIGNER_PAPER_ID)) ?? 'null');
  /** The emergency sheet (14.11.): a paper password for the backups (kept in the keychain, ambered into each backup), with every
   *  sharing point, the access IDs and what the index adds up to, as PDF (emergency.js). */
  let sheet_ = null;
  async function emergency(from_ = '') {
    const key = await checkKey(ctx), stored = await keychain.get(PAPER_ID);
    const choice = paperChoice(stored, stored ? await clipboardText().catch(() => null) : null); // new only with the current one copied
    const thoughts = await thoughtsHere(); // two things of mine (09.12.): this phone + my thoughts, before every sheet
    if (thoughts == null) return;
    const paper = choice === 'keep' ? stored : newPaperPassword();
    if (choice !== 'keep') {
      await keychain.set(PAPER_ID, paper); // 'new': the old paper password stops opening
      await amber.paperAll(paper, thoughts).catch(() => 0); // every ambered storage I sign – the backups too – gets a view knot line for the new sheet, its mark knot signs
    } else await amber.paperAll(paper, thoughts).catch(() => 0); // the same paper: its mark knot signs where it is missing (the first sheet sets my thoughts)
    const moon = await findMoon().catch(() => null); // only user and server reach the sheet, never the password
    const accounts = moon ? await sheetAccounts().catch(() => []) : [];
    const onPaper = moon && moonStore() ? await paperForTide(choice !== 'keep', paper, thoughts).catch(() => null) : null; // moon: the paper's mark knot becomes a signer of the tide too (08.12., 09.12.)
    const sheet = sheetData({ person, device, key, paper, signerLine: onPaper ? `${onPaper.id} z_${onPaper.key}` : null, last: s.last ?? {}, joins: await sheetJoins(), services: { moon: s.moonN, atlas: s.atlasN }, date: shown(Date.now(), 'day'), entries: s.entries, rules: s.rules, open: s.open, index: index(), moon, accounts, project, nameSign: Boolean(await nameSign().catch(() => null)) });
    sheet.dunes = await dunesOf(sheet.stats.cells).catch((e) => { debugNote({ method: 'sheet', where: 'dunes', error: String(e?.message ?? e).slice(0, 200), ms: 0 }); return []; }); // where the takes were: o_ cells → their middle (h3, loaded once); offline without h3 in the cache = an empty earth (06.12., user: „im Cache dann nicht vorhanden“)
    sheet.context.heaps = await import('../7-similar/alike.js').then(({ heapsInWorker }) => heapsInWorker(sheet.context.dots.map((d) => ({ x: Math.min(1, Math.max(0, d.x)), y: Math.min(1, Math.max(0, d.y)), text: d.text ?? '' })))).catch(() => null); // the heaps of Embedding Atlas on the context page (02.12.); none: as before
    const pages = sheetPages(sheet), name = sheetName(sheet);
    const pdf = makePages(pages, { title: name.slice(0, -4) }); // (Sign Overview)@(Name)'t(…)!(u_…).pdf, as every wavelet name
    const paperKey = onPaper ? `${onPaper.id} z_${onPaper.key}` : null; // the paper's public half, kept without its code
    const tides = moon ? [ctx.tideMade ?? (ctx.tide ? tidesOf(project)[0] : null), ...(moon.there ? await tidesThereLinks(ctx, project).catch(() => []) : [])] : []; // the Nextcloud tide (laid here or found), then one per bucket (27.11., 08.12.)
    const forProject = moon ? tideText({ tides, signers: [key, paperKey] }) : null; // moon (08.12.): one text for project.json – tides and both tidemarks, public halves only
    if (forProject) await copy(forProject).catch(() => null); // on the clipboard as well (08.12., user: „Ich dachte bei hoch kommt die PDF“): the PDF opens as before, the text rides with it when sent and lies ready to paste
    const p = { title: 'Sign Overview', text: (forProject ?? [key, paperKey].filter(Boolean).join('\n')), files: [new File([pdf], name, { type: 'application/pdf' })] }; // moon (22.11.): both tidemarks for project.json signer (device + paper, public halves only)
    const from = panel.querySelector?.(`[data-role="${from_}"]`)?.getBoundingClientRect() ?? null; // the card it grows out of (01.12.)
    if (!s.apps?.list?.length) { // no row (iOS, browser): the pages large, one sign below = the system sheet
      sheet_ = openSheet(pages, { from, onClose: () => { sheet_ = null; }, row: '<span class="app" data-sheet="share"><i>⤴</i></span>' });
      sheet_.el.querySelector('[data-sheet="share"]')?.addEventListener('click', () => { send(p).catch(() => null); sheet_?.close(); sheet_ = null; });
      return null;
    }
    s.pending = p; s.apps.x = 0; draw(); // the menu folds down to its share row: choose where it goes (14.11.)
    const rowTop = panel.querySelector?.('.row')?.getBoundingClientRect().top ?? innerHeight;
    sheet_ = openSheet(pages, { from, bottom: Math.max(0, innerHeight - rowTop), onClose: () => { sheet_ = null; show(false); } }); // above it the pages, large, to scroll (01.12.)
    return null;
  }

  /** o_ cells [[o_, takes, name]] → dunes for the earth; without h3 (offline) the earth stays empty. */
  async function dunesOf(cells) {
    const { centre } = await import('../5-take/where.js');
    const out = [];
    for (const [o, n, name] of cells) { const c = await centre(o).catch(() => null); if (c) out.push({ name, ...c, n }); }
    return out;
  }
  /** My joins for the sheet: per group the state and the time labels of my hello and of its answer (from the wavelet names). */
  async function sheetJoins() {
    const timeOf = (path) => (path ? readName(path.slice(path.lastIndexOf('/') + 1))?.time ?? null : null);
    const out = [];
    for (const [label, state] of s.joinStates ?? []) {
      if (state === 'tide') continue;
      const mine = await joins.get(label).catch(() => null);
      out.push({ label, state: state === 'join-own' ? 'within' : state, hello: timeOf(mine?.helloPath), join: timeOf(mine?.answer) });
    }
    return out;
  }
  /** Every account for the sheet (moon): quiet = switched off · within = has logged in, or lives in the object storage
   *  · join = made, not yet in · hello = a request without an account; bytes from the Nextcloud quota or the fjord in the
   *  object storage. What lies in an account (takes per strand) stays with atlas (28.11.), so none of it is printed here. */
  async function sheetAccounts() {
    const list = await listAccounts(ctx.moon, { tideThere: ctx.tideThere, locate: locateIn(ctx, project), group: project?.group, skip: [project?.atlas, project?.moon, project?.groups, ctx.moon?.user] });
    const made = list.map((a) => ({ user: a.user, label: a.label, state: a.enabled === false ? 'quiet' : a.lastLogin || a.only === 'there' ? 'within' : 'join', bytes: a.used || 0 }));
    const asked = (s.hellos ?? []).filter((h) => !h.aside).map((h) => ({ user: h.name ?? 'hello', label: h.name ?? 'hello', state: 'hello', bytes: 0 }));
    return [...made, ...asked];
  }

  // ---------- the first circle (14.11.): the first time something goes to a sharing point, it shows what and how much ----------
  const confirmedPaths = () => { try { return new Set(pocket.json('sign.confirmed', [])); } catch { return new Set(); } };
  /** What a result would send for the first time: { n, how: 'one' (this take) | 'new' (from now on) | 'all' (and everything so far) } */
  function firstTime(result) {
    const f = result?.action === 'share' ? { n: result.n, how: 'one' } : result?.once ? { n: result.once.n, how: 'all' }
      : result?.edit?.on && result.edit.rule?.mark === 'always' && result.edit.rule.from == null ? { n: result.edit.rule.to, how: 'new' } : null;
    const card = f && ctx.cardOf(f.n), entry = f && s.entries[f.n - 1];
    return f && f.n !== 0 && card && !card.private && entry && !confirmedPaths().has(entry.path) ? f : null;
  }
  async function askFirst(f, result) {
    const card = ctx.cardOf(f.n);
    const count = f.how === 'one' ? 1 : f.how === 'new' ? null : (await own.list('chain/').catch(() => [])).filter((x) => x.path.endsWith('.chain.sign')).length;
    s.confirm = { ...f, result, label: card.label, kinds: card.kinds.length ? [...card.kinds] : [...KINDS], count };
    return draw();
  }
  /** Tapped in the first circle: a strand on / off, or the middle = yes. */
  async function confirmTap(part) {
    const c = s.confirm;
    if (!c) return null;
    if (part !== 'ok') { c.kinds = c.kinds.includes(part) ? c.kinds.filter((k) => k !== part) : KINDS.filter((k) => [...c.kinds, part].includes(k)); return draw(); }
    s.confirm = null;
    if (!c.kinds.length) return draw();
    const seen = confirmedPaths(); seen.add(s.entries[c.n - 1].path);
    pocket.set('sign.confirmed', [...seen]);
    const r = structuredClone({ ...c.result }); // the chosen strands go into what the gesture does
    if (r.action === 'share') return shareTo(c.n, c.kinds);
    if (r.edit?.rule) r.edit.rule.kinds = c.kinds.length === KINDS.length ? [] : c.kinds;
    if (r.once) r.once.kinds = c.kinds;
    return apply(r, { asked: true });
  }

  async function apply(result, { asked = false } = {}) {
    if (!result) return null;
    const closes = [result.edit, ...(result.edits ?? [])].find((c) => c?.on && c.rule?.mark === 'backup'); // a backup always lies ambered: an app that came without amber says where it is (28.12.)
    if (closes && !has('amber')) return say(t('amber.later', { label: s.entries[closes.rule.to - 1]?.label ?? '' }));
    const first = !asked && firstTime(result);
    if (first) return askFirst(first, result);
    if (result.once) { // a copy: the connection, and everything so far once, now
      for (const change of result.edits ?? [result.edit]) await edit(change);
      const from = result.once.from == null ? own : s.open.get(result.once.from)?.store;
      const to = s.open.get(result.once.n)?.store;
      if (!from || !to) return say(t('notReachable'));
      const r = await copyRoute(from, to, { kinds: result.once.kinds ? [...result.once.kinds, 'm'] : ['v', 'a', 'x', 'l', 'm'], skip: await skip() }).catch(() => null);
      if (r && result.once.from != null) s.copiedTo = { fromId: s.entries[result.once.from - 1]?.id, toPath: s.entries[result.once.n - 1]?.path, at: Date.now() }; // ↓ on the old one now = a move
      return say(r ? t('run.ok', { label: ctx.cardOf(result.once.n)?.label ?? '', n: r.copied.length }) : t('notReachable'));
    }
    if (result.action === 'share') return shareTo(result.n);
    if (result.deny) { s.shake = `sp:${result.deny}`; draw(); setTimeout(() => { s.shake = null; draw(); }, 400); return null; } // not possible: the card shakes
    if (result.give) { // my Nextcloud dropped on another account: the line, and the share now
      for (const change of result.edits ?? [result.edit]) await edit(change);
      const entry = s.entries[result.give.n - 1];
      const cloudId = entry?.path?.startsWith('cloud:') ? entry.path.slice(6) : cloudIdOf(readPaste(entry?.path ?? ''));
      return cloudId ? giveOut(ctx, result.give.from, cloudId) : say(t('notReachable'));
    }
    if (result.action === 'give' && ctx.role === 'groups' && words().length) return groupTo(result.n, words()); // Groups (16.11.): ↑ on a group folder with names as context = those people get it
    if (result.action === 'give') return giveOut(ctx, result.n, 'link'); // ↑ = its link to the clipboard (16.11.: giving to an account is drawing a line onto its card)
    for (const change of result.edits ?? [result.edit]) await edit(change);
    return null;
  }

  async function tapped(role) {
    if (!role) return show(false); // a tap beside the sheet = back
    if (role === 'sheet' || role === 'row-area') return null; // the sheet itself, the row's strip
    if (role === 'note') return showLog(); // 19.12. (user, iPadOS: „Txt lässt sich nicht durch halten kopieren“): the note tapped = the log, to read and copy
    if (mine.opened() && (role === 'swarm' || role.startsWith('swarm:'))) return mine.tap(role); // my contacts (29.11.): a group = its people, the number = the next ones
    if (here.opened() && (role === 'swarm' || role.startsWith('swarm:'))) { // who is here (30.11.): waiting = connect or yes · connected = the take in the button goes to her
      if (here.tap(role) !== 'give') return null;
      const p = here.peer(role.slice(6));
      return ctx.onPerson('tap', '', { id: p.id, label: p.label });
    }
    if (role === 'near') { navigator.vibrate?.(5); return here.open(); }
    if (role === 'swarm' || role.startsWith('swarm:')) return swarm.tap(role); // an open swarm: a waiting bubble = my touch
    if (role === 'contacts') return mine.open();
    const [what, a, b] = role.split(':');
    if (what === 'found') { navigator.vibrate?.(5); return byItself.tap(Number(a)).then(() => draw(), () => say(t('notReachable'))); } // a drive plugged in, a store in the network (05.12.): one tap = in
    if (what === 'sp' && a === '0' && s.meaning === 'choose') { navigator.vibrate?.(5); await onChoose('own'); return draw(); } // opened from Similar: my own takes are who
    if (what === 'sp' && a === '0') { // this device (14.11.): a tap chooses a new folder or disk on it
      if (canPick()) return pickFolder(ctx);
      if (await onReadFolder()) return null; // Safari (06.12.): a folder read once – its takes and notes come in, nothing is written there
      s.shake = 'sp:0'; draw(); setTimeout(() => { s.shake = null; draw(); }, 400); return null; // where nothing can even read a folder: the card shakes
    }
    if (what === 'account') { // an account upper left (16.11.): what its role does; my own: its Sign/ card lights up
      const acc = logins()[Number(a)];
      if (acc?.role === 'moon') return lookPile('hello');
      if (acc?.role === 'atlas') return showIndex();
      if (acc?.role === 'groups') return showGroups(); // Groups (16.11.): tap = all groups; ← = a new one
      const n = acc && [...s.open].find(([, sp]) => sp.spec?.server === acc.server && sp.spec?.user === acc.user && sp.spec?.folder)?.[0];
      if (n) { s.flash = `sp:${n}`; draw(); setTimeout(() => { s.flash = null; draw(); }, 600); }
      return null;
    }
    if (what === 'person' && a === globalThis.signPersons?.current()) return ctx.role === 'moon' ? lookPile('hello') : ctx.role === 'atlas' ? showIndex() : null; // my own account: what my role does
    if (what === 'person') { globalThis.signPersons?.switchTo(a); return location.reload(); } // another person on this device: in
    if (what === 'sp' && ctx.cardOf(Number(a))?.moved) return bringIn(ctx, ctx.cardOf(Number(a)).moved); // moved: a tap follows to the new sharing point
    const svc = what === 'sp' ? ctx.cardOf(Number(a))?.service : null;
    if (svc === 'moon') return lookPile('hello'); // Moon: a tap = the hellos (the piles stand beside it)
    if (svc === 'atlas') return showIndex(); // Atlas: a tap = the index (takes per account)
    if (what === 'sp' && s.joinStates.get(ctx.cardOf(Number(a))?.label) === 'ready') { // join breathes: a tap takes the answer (15.11.)
      const label = ctx.cardOf(Number(a)).label, mine = await joins.get(label);
      await joins.set(label, { ...mine, tapped: true });
      s.sending = role; navigator.vibrate?.(10); draw(); // the answer comes in, the key turns, my Sign is opened
      const states = await lookTapped().catch(() => s.joinStates);
      s.sending = null; navigator.vibrate?.(states.get(label) === 'ready' ? [40, 40, 40] : 20);
      for (const [l, st] of states) if (s.joinStates?.get?.(l) !== st) s.fresh.add(l);
      s.joinStates = states;
      tellWay();
      if (states.get(label) === 'ready') { await joins.set(label, { ...(await joins.get(label)), tapped: false }); s.note = t(s.joinWhy ?? 'notReachable'); s.joinWhy = null; s.shake = role; draw(); setTimeout(() => { s.shake = null; draw(); }, 400); return null; } // not taken: it shakes and says why (21.11.) // not taken (amber, network): a tap tries again
      if (states.get(label) === 'join-own') return arrived(label);
      return draw();
    }
    if (what === 'sp' && isTide(ctx.cardOf(Number(a))?.label) && s.joinStates.get(ctx.cardOf(Number(a)).label) === 'hello') { // my hello waits (28.12.): a tap looks for the answer now – before, it offered my last take to the tide
      s.sending = role; navigator.vibrate?.(10); draw();
      await lookForJoins().catch(() => null);
      s.sending = null;
      return draw();
    }
    if (what === 'own' && s.joinStates.get(ctx.cardOf(Number(a))?.label) === 'join-own') { // the icon complete: tap my space = on to the consent (15.11.)
      const label = ctx.cardOf(Number(a)).label, mine = await joins.get(label);
      await joins.set(label, { ...mine, state: 'within' });
      (s.leaving ??= new Set()).add(label); draw(); // hello and join go …
      await new Promise((ok) => setTimeout(ok, 700));
      s.leaving.delete(label); (s.tideLabels ??= new Set()).add(label);
      s.joinStates.set(label, 'within');
      const n = ownCardOf(mine?.account);
      if (n) { s.fresh.add(`sp:${n}`); s.focus = n; } // … my Sign appears beside me: tap = consent (the first circle), carry me onto it = always there
      navigator.vibrate?.(20);
      return draw();
    }
    if (what === 'own') { // my own space still dashed (14.11.): the answer came without an account → ask again (a new hello)
      const label = ctx.cardOf(Number(a))?.label;
      if (!label || s.joinStates.get(label) !== 'join') return null;
      return helloToTide(ctx, label).then((m) => { if (m) { s.joinStates.set(label, m.state); s.fresh.add(label); } onHello(); draw(); });
    }
    if (what === 'sp' && s.joinStates.get(ctx.cardOf(Number(a))?.label) === 'tide') { // onboarding: tap the hello bubble = hello (14.11.)
      const label = ctx.cardOf(Number(a)).label;
      // 18.12. (user: „wie kann ich mich später nochmal eintragen, in Sharingpoint auf hello tippen dann beginnt“): the hello
      // carries the name sign and the password gestures – while one of them is still to take, the tap begins them (app.js
      // startRegistration: the series stands in the context), and the hello goes by itself after the last one (joinTide)
      if (!(await helloReady(label))) { navigator.vibrate?.(10); return register(label); }
      s.sending = role; s.sent = 0; navigator.vibrate?.(10); draw(); // on its way: the line runs, a dot per wavelet (name sign, gestures)
      return helloToTide(ctx, label).catch((err) => { const why = silenceOf(err); if (answersLater(why)) { s.silent.set(label, why); wanted(label, true); s.note = t(`menu.tide.${why}`); askAgain(); } return null; }).then((m) => { // silent: it shakes and says why (19.12.); it goes by itself once the tide answers
        s.sending = null;
        if (m) { spoke(label); wanted(label, false); answeredAnew(label); s.joinStates.set(label, m.state); s.fresh.add(label); onHello(); navigator.vibrate?.(20); } else { s.shake = role; navigator.vibrate?.([40, 40, 40]); } // sent: the dotted line builds up · nothing went out: it shakes
        draw(); setTimeout(() => { s.shake = null; draw(); }, 400);
      });
    }
    if (what === 'sp') {
      const card = ctx.cardOf(Number(a));
      if (card?.state === 'cloud') return askAccount(ctx, card.n); // my cloud id copied, their server opens
      if (card?.state === 'error') { // not reachable at start: try again now, then catch up
        const back = await reopen(s.open, s.entries, opening());
        for (const n of back) sending.wake(s.entries[n - 1]?.id);
        if (back.length) { showSources(); await run(card.n); }
        return draw();
      }
      if (card?.state === 'waiting') { // permission needs a tap; then its rules catch up
        const back = await reconnect(s.open, folders, { ask: true, only: card.n, keychain });
        if (back.length) {
          showSources();
          await run(card.n);
        }
        return draw();
      }
      if (s.meaning === 'choose') { // opened from ◯ in Similar (28.11.): the tap chooses who; a card Similar did not read yet is read from now on
        if (!card || card.dropOnly || card.state !== 'ok') { s.shake = role; draw(); setTimeout(() => { s.shake = null; draw(); }, 400); return null; }
        const r = gestureOn(card.n, 'choose', s.rules);
        if (r.edit) await edit(r.edit);
        navigator.vibrate?.(5);
        await onChoose(card.label);
        return draw();
      }
      return apply(gestureOn(targetFor(card, 'tap'), 'tap', s.rules));
    }
    if (what === 'confirm') return confirmTap(a); // the first circle
    if (what === 'sp-kind') return apply(gestureOn(targetFor(ctx.cardOf(Number(a)), 'tap-kind'), 'tap-kind', s.rules, { kind: b }));
    if (what === 'add' && s.group) return addToGroup(); // a group open (Groups, 16.11.): + = the names written as context get access
    if (what === 'add' && s.groupList) return words().length && s.groupsN ? newGroup(s.groupsN).then(showGroups) : say(t('menu.paste')); // all groups open: + with a name written as context = a new group folder (16.11.)
    if (what === 'add') return addNew(ctx); // the one + card
    if (what === 'out') return outside(); // the share sign: the last take to other apps (the system sheet)
    if (what === 'app') { const app = rowApps()[Number(a)]; if (!app) return null; if (!app.glyph) usedApp(app); return outside(app); } // one app of the row: straight there
    if (what === 'browse') { const x = (s.index ? indexCards() : s.accounts ? accountCards() : s.groupList ? groupCards() : browseChips(ctx))[Number(a)]; return x?.go ? x.go() : x?.look ? x.look() : null; } // an account: tap = look at it
    if (what === 'incoming' && devAt(a) >= 0) { const x = devicesWaiting()[devAt(a)]; return x ? say(t(x.paper ? 'amber.paperAdded' : 'amber.deviceAsks', { label: x.label, code: x.code, hours: hoursLeft(x) })) : null; } // tap: what ↑ would do, with the code to compare
    if (what === 'incoming' && pinAt(a) >= 0) { const x = pinsWaiting()[pinAt(a)]; return x ? answerPin(ctx, x, true).then(() => draw(), () => say(t('notReachable'))) : null; } // a device for my folder (29.11.): tap = yes, it counts now
    if (what === 'incoming' && givenAt(a) >= give.waiting().length) { const m = movesWaiting()[givenAt(a) - give.waiting().length]; return m ? takeMove(ctx, m, { tide: m.tide }).then(() => draw(), () => say(t('notReachable'))) : null; } // a move she is asked about (28.11.): tap = the new sharing point, connected
    if (what === 'incoming' && givenAt(a) >= 0) return takeWaiting(givenAt(a), role);
    if (what === 'incoming' && Number(a) >= s.incoming.length) return signerVerdict(s.signersWaiting[Number(a) - s.incoming.length], true); // a new signer waiting (22.11.): tap = agree, it counts at once
    if (what === 'incoming') { const x = s.incoming[Number(a)]; return x?.groupFolder ? takeGroupFolder(x) : acceptWaiting(ctx, x); } // a group folder: one tap = in my menu, like join
    if (what === 'hello' && s.carry && s.piles?.[Number(a)]?.pile === s.carry.to) { // a person carried here (within ↓ → quiet, 16.11.): the tap moves her
      const { go } = s.carry; s.carry = null; s.pulse = null; draw();
      return go().then(() => { navigator.vibrate?.(20); return refreshTide(); }, () => { navigator.vibrate?.([40, 40, 40]); say(t('notReachable')); });
    }
    if (what === 'hello' && s.held) { // a person looked at, then the menu (16.11., user: hello angesehen → tap on join = account + answer)
      const h = s.held, pile = s.piles?.[Number(a)]?.pile, go = pile === HELD_UP[h.pile] ? h.up : pile === HELD_DOWN[h.pile] ? h.down : null;
      if (go) {
        s.held = null; s.pulse = null; draw();
        const goes = `pile:${pile}`; // the pile she goes to fills while it happens (17.12., bloom-work.js): hello → join = account and answer
        if (!work.of(goes) || work.of(goes).kind !== 'welcome') work.set(goes, 'welcome', null);
        return go().then(() => { navigator.vibrate?.(20); if (work.of(goes)?.state === 'running') work.done(goes, 'welcome'); return refreshTide(); }, async (err) => {
          work.fail(goes, 'welcome');
          navigator.vibrate?.([40, 40, 40]);
          if (await needsConfirm(err)) { s.held = h; s.pulse = `hello:${a}`; s.retry = () => tapped(`hello:${a}`); return say(t('menu.confirm')); } // the Moon password once, in the browser; then this tap goes on by itself
          const why = String(err?.message ?? err).slice(0, 200);
          debugNote({ method: 'tide', where: `${h.pile} → ${pile}`, error: why, ms: 0 });
          s.held = h; s.pulse = `hello:${a}`; // she stays in the line and join lit: tapped again it is tried again (22.12.)
          say(why); draw();
        });
      }
    }
    if (what === 'hello') return lookPile(s.piles?.[Number(a)]?.pile); // tap = this pile as Similar cards (15.11.)
    if (what === 'accept-there') {
      const { url } = s.acceptThere;
      s.acceptThere = null;
      draw();
      return openPage(url);
    }
    return null;
  }

  /** The card of the sharing point that came with an account: on a Nextcloud by its login, in a bucket by my folder there (22.12.: only the Nextcloud was looked for, so in a bucket nobody was asked and no take went there). → n or 0 */
  function ownCardOf(account) {
    if (!account) return 0;
    const mine = s.entries.map((e, i) => ({ e, n: i + 1, sp: s.open.get(i + 1)?.spec })).filter(({ e, sp }) => (account.server ? sp?.kind === 'nextcloud' && sp.server === account.server && sp.user === account.user
      : sp?.kind === 'gateway' && Boolean(account.user) && Boolean(gatewayParts(e.path)?.prefix.startsWith(`${account.user}/`)) && (!account.path || e.path === account.path)));
    return (mine.find(({ e }) => /\/Sign\/?$/.test(e.path ?? '')) ?? mine[0])?.n ?? 0; // Sign/ first: a group's folder of the same login is another card
  }
  /**
   * The login of my account (01.01., the chip „Passwort“ above my own circle): the project's first – one whose number this
   * device keeps before one it does not know. → what shows it (share-login.js), or null: no Nextcloud account came to this device
   */
  async function myLogin() {
    const all = (await Promise.all(points().map(async (p) => ({ ...(await joins.get(p.label).catch(() => null))?.account, label: p.label })))).filter((a) => a.server && a.user); // label: the tide it came through – a number of mine goes to its moon
    const kept = await Promise.all(all.map((a) => keychain.get(loginId(a.server, a.user)).catch(() => null)));
    const account = all.find((_, i) => kept[i]) ?? all[0];
    return account ? () => showMine(ctx, account) : null;
  }
  /**
   * My own Sign came with the join (17.11.): the tide is gone, my Sign stands beside me and asks at once, in the first
   * circle, what goes there from now on (strands on/off, the middle = yes; pushed away = nothing goes, a tap on the card
   * asks again). That yes is the consent: only what the person sends lies on the project's Nextcloud.
   */
  async function arrived(label) {
    const mine = await joins.get(label).catch(() => null);
    if (mine) await joins.set(label, { ...mine, state: 'within' });
    (s.tideLabels ??= new Set()).add(label);
    const n = ownCardOf(mine?.account);
    navigator.vibrate?.(20);
    if (mine?.account?.server && (await keychain.get(loginId(mine.account.server, mine.account.user)).catch(() => null))) s.note = t('login.arrived'); // where its name and password stand, and my own is set (01.01.)
    if (!n) return draw();
    s.fresh.add(`sp:${n}`); s.focus = n;
    const card = ctx.cardOf(n);
    if (card && !card.always) return apply(gestureOn(targetFor(card, 'hold'), 'hold', s.rules, { selection: selection(), private: card.private }));
    return draw();
  }

  // ---------- a further sharing point with a moon (22.12., 8-join/tides.js) ----------
  /** The role a login plays: at a further sharing point by its server, else by its name at the project's. → { role, point (null = the project's) } | null */
  function roleOfLogin({ server, user }) {
    const p = further().find((x) => serverOf(x) === server), role = roleOf(user, p ?? project ?? {});
    return role ? { role, point: p ?? null } : null;
  }
  /**
   * A role at a further sharing point: an account of its own on this device, at home there (app.js reads HOME instead of the app's
   * project.json) – so each moon keeps its own tide, list and keys. entry: its login, its password already in the keychain.
   */
  function roleAccount(role, point, entry = null) {
    const P = globalThis.signPersons, label = `${point[role] || role[0].toUpperCase() + role.slice(1)} · ${point.label}`;
    if (!P) return null;
    const there = P.persons().find((x) => x.role && x.label === label), id = there?.id ?? P.add(); // the same again = that account
    if (!id) return null;
    if (there) P.switchTo(id);
    P.setRole(id, role, label);
    pocket.set('sign.name', label); pocket.set('sign.onboard', '99'); pocket.set(HOME, point);
    if (entry) pocket.set('sign.pendingLogin', { for: id, entry });
    location.reload();
    return id;
  }
  /**
   * A sharing point brought in at + (or opened by its link). This device is its signer: its moon's account opens. Else its card
   * comes with its hello, which waits for a tap – nothing goes out by bringing it in. The one I am within already lights up.
   */
  async function bringPoint(point) {
    const { markKnot } = await deviceKeys(), { list, point: p, had } = withPoint(further(), point, tideLabel ? project : null, s.entries.map((e) => e.label));
    const own = p.label === tideLabel && !list.some((x) => x.label === p.label);
    if (own && ctx.role) { s.flash = `person:${globalThis.signPersons?.current()}`; show(true); setTimeout(() => { s.flash = null; draw(); }, 700); return true; } // the moon's own: it lights up
    if (!own && signedBy(p, device, markKnot.public) && (gatewayOf(p) || !tidesOf(p).length)) return roleAccount('moon', p);
    if (!tidesOf(p).length) return say(t('menu.noTide')); // a bucket without a way in, and not mine
    if (ctx.role) { // a role says no hello: the first person on this device brings it in
      const P = globalThis.signPersons, who = own ? null : P?.persons().find((x) => !x.role);
      if (!who) return say(t('notReachable'));
      const key = P.keyOf(POINTS, who.id), kept_ = withPoint(furtherOf(who.id), point, null);
      pocket.set(key, kept_.list); P.switchTo(who.id); location.reload();
      return true;
    }
    if (!own) pocket.set(POINTS, list);
    const mine = await joins.get(p.label).catch(() => null);
    if (mine && ['join', 'join-own', 'within'].includes(mine.state) && !ownCardOf(mine.account)) await joins.set(p.label, null); // my folder there was taken out of the list: the way in begins anew
    let why = null;
    await bringTide(ctx, p, { report: (text) => { why = text; } });
    const n = s.entries.findIndex((e) => e.label === p.label) + 1;
    if (!n && !own && !had) { pocket.set(POINTS, list.filter((x) => x.label !== p.label)); return say(why ?? t('menu.noTide')); } // its links are gone: nothing is kept
    show(true);
    const at = ownCardOf(mine?.account) || n;
    if (had) { s.flash = `sp:${at}`; setTimeout(() => { s.flash = null; draw(); }, 700); } else s.fresh.add(`sp:${at}`);
    navigator.vibrate?.(20);
    if (why) s.note = why;
    draw();
    return true;
  }
  /** ↓ on a further sharing point whose hello waits or was never said: out of the list, its hello asked back, forgotten. */
  async function forgetPoint(label) {
    const p = further().find((x) => x.label === label);
    if (!p) return null;
    await withdrawHello(ctx, { id: person.id, label: person.label }, { own, takeWavelets, askRemove, points: [p] }).catch(() => false);
    pocket.set(POINTS, further().filter((x) => x.label !== label));
    answeredAnew(label); // its moon's question goes with it (25.12.: the menu went on naming a sharing point that had left my list)
    await joins.set(label, null).catch(() => {}); await joins.setTries(label, null).catch(() => {}); s.joinStates.delete(label); s.silent.delete(label);
    for (const n of s.entries.map((e, i) => (e.label === label ? i + 1 : 0)).filter(Boolean).reverse()) await edit({ remove: n });
    navigator.vibrate?.(15);
    return draw();
  }
  /** A tide whose way in is open: its hello offered, sent or answered. */
  const waits = (label) => isTide(label) && ['tide', 'hello', 'ready'].includes(s.joinStates.get(label));
  /** Its hello held: log in at its Nextcloud, one click in the browser – an account I have there, or a role. A bucket has no login: its card shakes. */
  function logInAt(label) {
    const server = serverOf(points().find((p) => p.label === label));
    if (server) return loginAt(ctx, server);
    const n = s.entries.findIndex((e) => e.label === label) + 1;
    s.shake = `sp:${n}`; draw(); setTimeout(() => { s.shake = null; draw(); }, 400);
    return null;
  }
  /** Logged in with a password at a sharing point whose hello waits here (held hello, or + with its server): I am within, no hello is needed. */
  async function loggedIn(account) {
    const p = points().find((x) => serverOf(x) === account.server);
    if (!p || roleOfLogin(account)) return null;
    await joins.set(p.label, { ...(await joins.get(p.label).catch(() => null)), state: 'within', tide: true, account });
    (s.tideLabels ??= new Set()).add(p.label); s.joinStates.set(p.label, 'within'); tellWay();
    return draw();
  }
  /** The link that brings this sharing point in elsewhere: opened in the web app, or copied and + in the app. label: which of mine; none = the one this moon keeps. */
  async function giveTide(label = null) {
    const p = label ? points().find((x) => x.label === label) : project, web = p?.web || project?.web || 'https://signclip.github.io/sign.app/';
    const there = !label && ctx.moon && !tidesOf(p).length ? await tidesThereLinks(ctx, p).catch(() => []) : [];
    const tides = tidesOf(p).length ? p.tides : there.map((d) => ({ hello: d.drop, join: d.read }));
    if (!tides.length) return say(t('menu.noTide'));
    await copy(tideLinkOf({ ...p, label: p.label || 'Sign', tides }, web));
    return say(t('copied'));
  }

  // ---------- drawing ----------
  /**
   * Is one of my Nextcloud logins an administrator of its instance or of the group Sign (14.11.)? Then this device is the moon app: hellos in its
   * folders get an account each, and → on that card shows the accounts. Asked once per login and session.
   */
  // 15.11. (storage review): every load looks again, so a login added later (Moon, Atlas, Groups) counts at once,
  // not only after a restart; a login is asked once whether it may manage accounts, an unreachable one again later.
  const askedMoon = new Map(); // "server user" → true | false (null = not reachable: not kept)
  async function findMoon() {
    for (const [n, sp] of s.open) {
      if (sp.spec?.kind !== 'nextcloud' || further().some((p) => serverOf(p) === sp.spec.server)) continue; // a login at a further sharing point (22.12.) says nothing about the project's moon
      const login = { server: sp.spec.server, user: sp.spec.user, password: await keychain.get(sp.entry.id) };
      if (!login.password) continue;
      const user = login.user.toLowerCase(), key = `${login.server} ${user}`;
      if (project?.groups && user === project.groups.toLowerCase() && s.groupsN !== n) { s.groupsN = n; ctx.groups = login; } // the account that holds the group folders (15.11.)
      if (project?.atlas && user === project.atlas.toLowerCase() && s.atlasN !== n) { s.atlasN = n; ctx.atlas = login; atlasCount(login).catch(() => {}); } // this device also holds the atlas login
      if (ctx.moon) continue;
      if (!askedMoon.has(key)) { const yes = await isMoon(login, { group: project?.group ?? undefined }); if (yes !== null) askedMoon.set(key, yes); }
      if (askedMoon.get(key) || roleOf(login.user, project ?? {}) === 'moon') { // the Moon login of project.json owns the tide even without account rights (then welcome says why)
        ctx.moon = login; s.moonN = n; await setRole('moon', n).catch(() => {});
        let at = await tideFolder(login, tidesOf(project)).catch(() => null); // where hello/ and join/ really lie (15.11.)
        if (at == null) { // a new moon device, or project.json still names an earlier account (08.12.): it lays the tide itself, its links go to project.json through the own card ↑
          const made = await makeTide(login).catch((err) => { debugNote({ method: 'tide', where: user, error: `make: ${String(err?.message ?? err).slice(0, 160)}`, ms: 0 }); return null; });
          if (made) { at = made.folder; ctx.tideMade = { read: made.read, drop: made.drop }; }
        }
        ctx.tide = at == null ? null : connect({ kind: 'nextcloud', label: 'tide', id: 'tide', server: login.server, user: login.user, folder: at }, { secret: login.password }).store;
        debugNote({ method: 'tide', where: user, ...(at == null ? { error: 'not found among the shares of this login' } : { status: `at ${at || '/'}` }), ms: 0 }); // in sign-debug.txt
      }
    }
    if (gatewayOf(project)) { // the object storage (27.11.): the signer's device is its moon, beside a Nextcloud or alone
      const w = await wholeHere(ctx).catch(() => null);
      if (w) {
        const theres = gatewaysOf(project).map((g) => ({ gateway: g, ...w })), there = theres[0], moonPath = `${gatewayOf(project).replace(/\/$/, '')}/s3/${TIDE_THERE}`; // one per bucket (29.11.), the same grant: the signer's over the whole bucket
        if (!ctx.moon && !(tideLabel && (await joins.get(tideLabel).catch(() => null)))) { // alone, and not an account that said hello as a person: the card at <gateway>/s3/moon/ is the account, its folder the tide
          const e = await ensureMoonHere(ctx, project).catch(() => null);
          if (e) { ctx.moon = { user: project.moon || 'Moon', there, theres }; s.moonN = s.entries.indexOf(e) + 1; await setRole('moon', s.moonN).catch(() => {}); }
        } else if (ctx.moon && (ctx.moon.there?.grant !== there.grant || ctx.moon.theres?.length !== theres.length)) ctx.moon = { ...ctx.moon, there, theres };
        if (ctx.moon && !ctx.tidesThere) { ctx.tidesThere = await tidesThereOf(ctx, project).catch(() => []); ctx.tideThere = ctx.tidesThere[0] ?? null; } // a tide moon/ in every bucket, the first one's first
        if (ctx.moon && !ctx.moon.server) { ctx.tide = ctx.tideThere; const i = s.entries.findIndex((x) => x.path === moonPath); if (i >= 0) s.moonN = i + 1; }
        if (ctx.moon) sayPoint().catch((err) => debugNote({ method: 'tide', where: 'project.json', error: String(err?.message ?? err).slice(0, 200), ms: 0 }));
      }
    }
    if (ctx.moon?.server) { const real = await keychain.get(confirmId(ctx.moon)).catch(() => null); if (real && ctx.moon.password !== real) ctx.moon = { ...ctx.moon, password: real }; } // 17.11.: accounts are managed with the account's own password (below)
    if (ctx.moon && gatewayOf(project)) await ensureGroupsHere(ctx, project).catch(() => null); // Groups in the object storage (22.11.): the moon's Groups card there (a card; ← = new group folder), waveletmarked by this device for itself
    return ctx.moon ?? null;
  }
  /**
   * The moon's buckets say at their address who they are (22.12., share-group.js pointThere): once per session. A moon at home at a
   * further sharing point makes its tides here, once, and keeps them: its links stay the same for everyone.
   */
  let said_ = false;
  async function sayPoint() {
    if (said_ || !ctx.tidesThere?.length) return;
    said_ = true;
    if (!tidesOf(project).length) {
      if (!pocket.get(HOME)) return; // the app's own project.json names them (own card ↑)
      project.tides = (await tidesThereLinks(ctx, project)).map((d) => ({ hello: d.drop, join: d.read }));
      pocket.set(HOME, project);
    }
    for (const tide of ctx.tidesThere) await pointThere(tide, { ...project, label: project.label || 'Sign' });
  }
  /**
   * Nextcloud asks for the account's own password before it creates, changes or deletes an account ("Password
   * confirmation is required"): the app password from the one-click login opens the wavelets, not the user management.
   * So the moon gives the Moon account's password once: copied, then + (never typed, never shown); it stays in this
   * device's keychain and goes only to the project's Nextcloud, with each of those requests. Limits: a Moon account
   * with a second factor cannot confirm this way.
   */
  const confirmId = (a) => `confirm ${a.server} ${String(a.user).toLowerCase()}`;
  async function needsConfirm(err) {
    const why = String(err?.message ?? err);
    if (!ctx.moon?.server || !/confirm|\b403\b|\b401\b|997/i.test(why)) return false; // only a Nextcloud administrator has a password to confirm
    const had = await keychain.get(confirmId(ctx.moon)).catch(() => null);
    if (had) await keychain.remove?.(confirmId(ctx.moon)); // sent and refused (20.12., user: „kommt direkt Password required ohne daß sich etwas dafür öffnet“): asked anew, the window opens again
    if (!had && !/confirm/i.test(why)) return false;
    askPassword();
    return true;
  }
  /** The browser opens with one field for the Moon password (20.11.: it is not on the phone to copy); copied, + still takes it. Only when Nextcloud asks for it. */
  function askPassword() {
    s.waitSecret = confirmId(ctx.moon); s.waitSecretAlso = null; s.clip = 'ready';
    confirm.ask({ id: confirmId(ctx.moon), server: ctx.moon.server, user: ctx.moon.user }).catch(() => {});
  }
  const confirm = confirmMoon({ web: project?.web || 'https://signclip.github.io/sign.app/', keychain, open: openPage, onDone: () => confirmed() });
  /** The password came back from the browser: kept; the tap that asked goes on by itself. */
  async function confirmed() {
    s.waitSecret = null; s.clip = null; s.note = ''; navigator.vibrate?.(20);
    await load();
    const real = ctx.moon && await keychain.get(confirmId(ctx.moon)).catch(() => null);
    if (real) ctx.moon = { ...ctx.moon, password: real }; // before the tap goes on (20.11.: it went on with the app password and was refused again)
    const again = s.retry; s.retry = null;
    if (again) return again();
    return draw();
  }
  /** The other persons on this device (persons.js), with how each starts. */
  /** The other persons on this device (persons.js), with their roles. */
  const others = () => { const p = globalThis.signPersons; return p ? accountsOf(p.persons(), p.current(), new Map(p.persons().map((x) => [x.id, x.role ?? null]))).filter((x) => !x.current) : []; };
  /**
   * The accounts kept on this device (16.11.): every login (server + user) once, a small circle upper left, as the + is
   * upper right. Role as form and colour (flow.js roleOf); the one in use is ringed. → [{ server, user, label, role, current, n }]
   */
  function logins() {
    const seen = new Map();
    for (const [n, sp] of s.open) {
      const { kind, server, user } = sp.spec ?? {};
      if (!user || !['nextcloud', 'webdav'].includes(kind) || seen.has(`${server} ${user}`)) continue;
      const role = roleOf(user, project ?? {}, { moon: ctx.moon?.server === server && ctx.moon?.user === user });
      seen.set(`${server} ${user}`, { server, user, label: user, role, n });
    }
    const list = [...seen.values()];
    const inUse = list.find((a) => (ctx.role ? a.role === ctx.role : !a.role)) ?? null;
    return list.map((a) => ({ ...a, current: a === inUse, ...(a.role === 'moon' && givenN() ? { count: givenN() } : {}) })); // moon: how many persons gave me their view (27.11.)
  }
  /** This person's role, from her logins' names (project.json); isMoon may add 'moon' later (findMoon). */
  async function roleByName() {
    for (const [n, sp] of s.open) {
      const at = sp.spec?.kind === 'nextcloud' ? roleOfLogin(sp.spec) : null;
      if (at?.point) { const e = sp.entry; await write({ remove: n }); return roleAccount(at.role, at.point, { label: e.label, path: e.path, id: e.id }); } // a role at a further sharing point (22.12.): an account of its own
      if (at) return setRole(at.role, n).catch(() => {});
    }
    if (!ctx.role && (await moonByKey())) { // the object storage alone (27.11.): the signer's device is the moon, known by its key; its card came with this load (moonCard)
      const n = s.entries.findIndex((e) => e.path === moonPathHere()) + 1;
      if (n) return setRole('moon', n).catch(() => {});
    }
  }
  const moonPathHere = () => `${gatewayOf(project).replace(/\/$/, '')}/s3/${TIDE_THERE}`;
  /** Is this device the moon of the object storage by its key: a gateway, the project's signer here, and no person who said hello at the tide. */
  const moonByKey = async () => Boolean(gatewayOf(project)) && !(tideLabel && (await joins.get(tideLabel).catch(() => null))) && signerHere(ctx).catch(() => false);
  /**
   * The moon's card in the object storage, written while the list is read (22.12.): until then ensureMoonHere asked for an
   * edit from inside a load – the edit waited for that load, the load for the edit, and on a project with a bucket alone the
   * menu stayed empty and no take was sent. A login that is a role already needs none. → true when the list changed
   */
  async function moonCard() {
    if (ctx.role || !gatewayOf(project) || s.entries.some((e) => e.path === moonPathHere() || roleOf(readPaste(e.path ?? '')?.user, project ?? {})) || !(await moonByKey())) return false;
    let added = false;
    await ensureMoonHere(ctx, project, async (e) => { await write({ add: e }); added = true; });
    return added;
  }
  /**
   * A role login came in (15.11.). This person has not said hello yet: she becomes that account (named after the role,
   * ringed upper left; her request at the tide goes). She has: the login moves to a new account of its own on this device
   * (its password stays in the keychain by its q_), and the app opens as that account.
   */
  async function setRole(role, n) {
    if (ctx.role === role) return;
    const P = globalThis.signPersons, label = pocket.get(HOME) ? person.label : { moon: project?.moon, atlas: project?.atlas, groups: project?.groups }[role] || role; // at home at a further point (22.12.): named after it when the account was made
    const e = s.entries[n - 1], said = tideLabel && (await joins.get(tideLabel).catch(() => null));
    if (said && P && e && !P.persons().some((x) => x.id === P.current() && x.role)) {
      await write({ remove: n }); // out of my list, not logged out
      const id = P.add();
      if (!id) return;
      P.setRole(id, role, label);
      pocket.set('sign.name', label); pocket.set('sign.onboard', '99'); // the new account: its name, no onboarding steps
      pocket.set('sign.pendingLogin', { for: id, entry: { label: e.label, path: e.path, id: e.id } });
      return location.reload();
    }
    ctx.role = role; s.note = ''; onRole(role); // a role says no hello: no onboarding steps, no note about one
    if (role === 'moon') s.moonN ??= n; else if (role === 'atlas') s.atlasN ??= n; else s.groupsN ??= n;
    P?.setRole?.(P.current(), role, label);
    s.fresh.add(`person:${P?.current()}`); // it builds up there: the request disappears into the small circle
    if (!panel.hidden) draw();
  }
  /**
   * Groups (16.11.): a group folder of the Groups account given to people of this Nextcloud, found by the names written
   * as context (the sharing search); they read and add (no deleting). Each gets it as a waiting card, a tap = in.
   */
  async function groupTo(n, names) {
    const sp = s.open.get(n), login = ctx.groups;
    if (!sp?.spec?.folder || !login || sp.spec.user !== login.user) return say(t('notReachable'));
    s.flash = `sp:${n}`; draw();
    let given = 0;
    for (const name of names) {
      const found = await findPeople(login, name).catch(() => []);
      const one = found.find((x) => x.label.toLowerCase() === name.toLowerCase() || x.id.toLowerCase() === name.toLowerCase()) ?? (found.length === 1 ? found[0] : null);
      if (one && await shareFolder(login, sp.spec.folder, one.id, { permissions: 5 }).then(() => true, () => false)) given++;
    }
    s.flash = null; navigator.vibrate?.(given === names.length ? 20 : [40, 40, 40]);
    return say(`${sp.entry.label} → ${given}/${names.length}`);
  }
  /** Folders others gave to my own account and not yet in my list → [{ groupFolder, n, folder, owner }]. */
  async function groupFolders() {
    const out = [], asked = new Set();
    for (const [n, sp] of s.open) {
      const spec = sp.spec, home = !spec?.folder || spec.folder.replace(/\/$/, '') === FOLDER, whose = `${spec?.server} ${spec?.user}`; // the account itself, or Sign/ in it: an account the moon made was passed over until 28.12.
      if (spec?.kind !== 'nextcloud' || !home || asked.has(whose) || sp.store?.readOnly || roleOf(spec.user, project ?? {})) continue; // my own account's login, not a role
      asked.add(whose);
      const secret = await keychain.get(sp.entry.id);
      for (const x of await sharedWithMe({ server: spec.server, user: spec.user, password: secret }).catch(() => [])) {
        const path = webdavUrl(spec.server, spec.user, x.folder);
        if (!s.entries.some((e) => e.path === path) && !out.some((o) => o.folder === x.folder)) out.push({ groupFolder: true, n, folder: x.folder, owner: x.owner, path });
      }
    }
    return out;
  }
  /** Does a folder given to me hold takes? One look at its top. */
  async function holdsTakes(x) {
    const sp = s.open.get(x.n), secret = sp?.entry && await keychain.get(sp.entry.id);
    if (!secret) return false;
    return new WebDavStore({ base: x.path, user: sp.spec.user, password: secret }).propfind('').then((list) => list.some((f) => f.folder && /^(take|chain)\/$/.test(f.path)), () => false);
  }
  /**
   * What others share with my account comes in by itself and shows in Similar (28.12., user: „In similar mir diese angezeigt
   * werden die in meiner nextCloud Konto Zugriff habe“); before, each waited for a tap. Once each: taken away again, it waits as
   * a card. Only what holds takes; my own go there when I say so. list: groupFolders() → those that wait for a tap
   */
  async function takeGiven(list) {
    const wait = [];
    for (const x of list) {
      if (pocket.json(GIVEN, []).includes(x.path) || !(await holdsTakes(x))) { wait.push(x); continue; }
      pocket.set(GIVEN, [...pocket.json(GIVEN, []), x.path]);
      await takeGroupFolder(x, { marks: ['show'], quiet: true });
    }
    return wait;
  }
  /** One tap on a waiting group folder: it comes into my menu, reached with my own login (like join). */
  async function takeGroupFolder(x, { marks = ['show', 'write'], quiet = false } = {}) {
    const login = s.open.get(x.n)?.entry, id = newSource();
    const secret = login && await keychain.get(login.id);
    if (!secret) return say(t('notReachable'));
    await keychain.set(id, secret);
    s.incoming = s.incoming.filter((y) => y !== x);
    await edit({ add: { label: x.folder.split('/').pop(), path: x.path, id }, marks });
    return quiet ? null : say(`${t('share')} ← ${x.owner}`);
  }
  /** A login waiting for this account (setRole moved it here): into my list once. */
  async function takePendingLogin() {
    const p = pocket.json('sign.pendingLogin', null);
    if (!p || p.for !== globalThis.signPersons?.current()) return false;
    pocket.remove('sign.pendingLogin');
    await write({ add: p.entry });
    return true;
  }
  const START = ['direct', 'record', 'choose']; // straight to the take as left · records at once · the persons to choose at start
  /** The project's own Nextcloud (its tide's server), where the moon logs in. */
  const projectServer = () => { try { return new URL(tidesOf(project)[0]?.read).origin; } catch { return null; } };
  /**
   * 16.11. (user): a person shows upper left only once her hello went out whole – dashed while it waits, solid once she
   * is taken in. Moon, Atlas, Groups: their login is the account, always solid. No tide in project.json: always shown.
   */
  const personStates = new Map(); let statesAt = 0;
  function refreshPersonStates() {
    const P = globalThis.signPersons;
    if (!P || !tideLabel || Date.now() - statesAt < 5000) return;
    statesAt = Date.now();
    Promise.all(P.persons().map(async (p) => [p.id, wayOf(await Promise.all([tideLabel, ...furtherOf(p.id).map((x) => x.label)].map((label) => joins.getFor(label, p.id).catch(() => null))))]))
      .then((list) => { let changed = false; for (const [id, st] of list) if (personStates.get(id) !== st) { personStates.set(id, st); changed = true; } if (changed) draw(); }, () => {});
  }
  const SHOWN = ['hello', 'ready', 'join', 'join-own', 'within'];
  /** The sharing points another person on this device brought in. */
  const furtherOf = (id) => { const l = pocket.json(globalThis.signPersons?.keyOf?.(POINTS, id) ?? POINTS, []); return Array.isArray(l) ? l : []; };
  /** Of several ways in, the one that got furthest: within somewhere = she is in (22.12.). */
  const wayOf = (list) => list.map((x) => x?.state ?? null).filter((x) => SHOWN.includes(x)).sort((a, b) => SHOWN.indexOf(b) - SHOWN.indexOf(a))[0] ?? null;
  function withState(p) {
    if (p.role || !tideLabel) return { ...p, joined: 'in' };
    const st = p.id === globalThis.signPersons?.current() ? wayOf(points().map((x) => ({ state: s.joinStates.get(x.label) }))) ?? personStates.get(p.id) : personStates.get(p.id);
    if (SHOWN.includes(st)) return { ...p, joined: ['hello', 'ready'].includes(st) ? 'waiting' : 'in' };
    return p.label ? { ...p, joined: 'waiting' } : null; // a person with a name stays in sight, dashed, until her hello is out (06.12., user: „Moon hinzufüge, dann ist das ursprüngliche Konto irgendwie weg“): + made a new person, the first one was only hidden
  }
  function draw() {
    refreshPersonStates();
    const { width: w, height: h } = panel.getBoundingClientRect();
    const browse = s.index ? indexCards() : s.accounts ? accountCards() : s.groupList ? groupCards() : s.browse ? browseChips(ctx) : null;
    const incoming = [...s.incoming.map((x) => ({ label: x.groupFolder ? x.folder.split('/').pop() : x.share.name })), ...(s.signersWaiting ?? []).map((p) => ({ label: `signer: ${p.signer.label}` })),
      ...give.waiting().map((x) => ({ label: x.label, given: x.kind })), // what was left for this device at the tides of my groups (28.11.): a grant (always) or a take (now)
      ...movesWaiting().map((m) => ({ label: `→ ${m.to.label}`, given: 'always' })), // her sharing point goes elsewhere and she is asked (move.js (ask)): tap = take it
      ...pinsWaiting().map((x) => ({ label: `+ ${x.by || x.key.slice(0, 6)}`, given: 'now' })),
      ...devicesWaiting().map((x) => ({ label: x.paper ? `${t('amber.paperCard')} + ${x.label} · ${hoursLeft(x)} h` : `+ ${x.label} · ${x.code} · ${hoursLeft(x)} h`, given: 'device' }))]; // a device of mine asks for my keys: the code is the one it shows, the hours it still waits (06.12.) // a device for my folder, given by the moon (pins.mjs): tap = yes, ↓ = no
    const ws = words().map((w) => w.toLowerCase());
    const found = (x) => ws.every((w) => x.name.toLowerCase().includes(w)); // context words find persons in the piles too
    const count = (p) => pileList(p).filter((x) => !x.aside && found(x)).length; // a hello set aside waits for nothing: counted by itself (22.12.)
    s.piles = ctx.moon ? pilesOf(Object.fromEntries(['hello', 'join', 'within', 'quiet'].map((p) => [p, count(p)])), { atlas: Boolean(s.atlasN) }) // the moon: always all four (15.11.), 0 = faint
      : s.hellos.length ? pilesOf({ hello: count('hello') }).slice(0, 1) : []; // a group's signer: its hellos
    s.piles = s.piles.map((p) => ({ ...p, n: s.moonN, label: p.count == null ? p.pile : `${p.pile} ${p.count}` }));
    const hellos = s.piles;
    /** The tide's four piles by key (10.12., tide-motion.js; tide.js tideKey): a hello by its u_, an account by its folder – what moved since the last look flies. */
    function tideKeys() { return Object.fromEntries(['hello', 'join', 'within', 'quiet'].map((p) => [p, pileList(p).map((x) => { const key = tideKey(x); return { key, name: x.name ?? '', wake: wakeOf(s.tideWakePath?.[key] ?? null) }; })])); }
    onDraw({ tide: tideLabel, code: s.code ?? null, cards: all().map((t) => ({ ...(t.group ? { ...t, count: swarm.count(t.label) } : t), workKey: s.entries[t.n - 1]?.id ? `sp:${s.entries[t.n - 1].id}` : null /* what goes there or is read there fills its edge (bloom-work.js, 17.12.) */ })), found: s.index || s.accounts || s.groupList || s.browse || s.meaning === 'choose' ? [] : byItself.list(), confirm: s.confirm ?? null, own: person.label, sent: s.sent ?? 0, moon: s.moonN ?? null, pulse: s.pulse ?? null, targets: s.held ? heldTargets(s.held.pile) : null, flash: s.flash ?? null, appear: s.appear, fresh: new Set(s.fresh), focus: s.focus, waitSecret: Boolean(s.waitSecret), clip: s.clip ?? 'ghost', shake: s.shake ?? null, clipHint: Boolean(s.clipHint), tideKeys: ctx.moon ? tideKeys() : null, tideExtra: { unchecked: ctx.moon ? s.helloJunk ?? 0 : 0, arriving: ctx.moon ? s.helloArriving ?? [] : [], aside: s.hellos.filter((x) => x.aside && found(x)).length }, ownDue: Boolean(ctx.moon && [t('tide.made'), t('tide.notSigner')].includes(s.note)) /* the text for project.json is due: my circle breathes (17.12.) */, apps: s.index || s.accounts || s.groupList || s.browse || s.meaning === 'choose' ? [] : rowApps(), outOnly: Boolean(s.pending), persons: others().map(withState).filter(Boolean), self: (() => { const P = globalThis.signPersons, me = P?.persons().find((x) => x.id === P.current()); return me ? withState({ ...me, label: me.label || person.label }) : null; })(), accounts: logins(), choosing: Boolean(s.choosing), browse, incoming, acceptThere: s.acceptThere, hellos, joinStates: new Map(s.joinStates), leaving: new Set(s.leaving ?? []), sending: s.sending ?? null, note: s.note, role: ctx.role ?? null, swarm: swarm.view() ?? mine.view() ?? here.view(), contacts: s.index || s.accounts || s.groupList || s.browse || s.meaning === 'choose' ? null : mine.count(), near: s.index || s.accounts || s.groupList || s.browse || s.meaning === 'choose' || !here.shown() ? null : here.count(), meaning: s.meaning, chosen: s.meaning === 'choose' ? [...chosen()] : [] });

    s.appear = false; // only the first drawing after opening builds up
    s.fresh.clear();

  }

  // ---------- touch: the role is read when the finger goes down ----------
  let role = null, pinchFrom = 1, spreadOn = null; // pinchFrom: the scale of this pinch where its last step was taken (swipe.js stepOf)
  const roleAt = (el) => el?.closest?.('[data-role]')?.dataset.role ?? null; // 20.11.: was named roleOf and hid flow.js roleOf — Moon, Atlas, Groups never had a role
  const circleOf = (r) => (r?.startsWith('sp:') ? Number(r.split(':')[1]) : null);
  const handlers = {
    down: (e) => {
      role = roleAt(e.target);
      return role; // touch.js lets the share row slide by it
    },
    slide: (r, dx) => { // the share row follows the finger (14.11.): moved by CSS on every frame, drawn anew only at the end
      if (!s.apps) return null;
      const limit = -Infinity, x = s.apps.x ?? 0; // the row is short now (≤ 5): no sliding limit needed
      s.apps.drag = Math.max(limit - x, Math.min(-x, (s.apps.drag ?? 0) + dx));
      for (const el of panel.querySelectorAll('.row')) el.style.transform = `translateX(${s.apps.drag}px)`;
      return null;
    },
    slideEnd: () => { if (!s.apps?.drag) return null; s.apps.x = (s.apps.x ?? 0) + s.apps.drag; s.apps.drag = 0; return draw(); },
    tap: () => tapped(role), // waits 300 ms: it may become a double-tap
    doubleTap: () => { // 14.11.: on a sharing point = encrypted ↔ readable (the line from this device turns double / single)
      if (role?.startsWith('swarm:')) return directOn(role.slice(6)); // a bubble double-tapped (30.11.): a direct connection – her, everyone in the group (my bubble), or a contact by link
      if (role?.startsWith('hello:')) return lookPile(s.piles?.[Number(role.split(':')[1])]?.pile);
      if (role?.startsWith('person:') || role === 'sp:0') { // how a person starts: direct → records at once → chooses
        const P = globalThis.signPersons, id = role === 'sp:0' ? P?.current() : role.slice(7), now = P?.persons().find((x) => x.id === id)?.start ?? 'direct';
        P?.setStart(id, START[(START.indexOf(now) + 1) % START.length]);
        return draw();
      }
      const n = circleOf(role);
      if (n && !ctx.cardOf(n)?.private) return amberOn(n); // others read it too (28.11.): end to end with a view all, on and never off
      return n ? apply(gestureOn(n, 'double', s.rules, { private: ctx.cardOf(n)?.private })) : null;
    },

    swipe: (dir) => {
      if (s.confirm && (dir === 'down' || dir === 'down-out')) { s.confirm = null; return draw(); } // the first circle pushed away: nothing goes
      if (role === 'sheet' && (dir === 'down' || dir === 'down-out')) return show(false); // pulled down = egal, nothing changes
      if (role?.startsWith('bridge:') && (dir === 'down' || dir === 'down-out')) { // ↓ on a line = cut it
        const [, a, b] = role.split(':');
        return apply(gestureOn(Number(b), 'cut', s.rules, { from: Number(a) }));
      }
      if (role?.startsWith('browse:') && s.group && ['down', 'down-out', 'up'].includes(dir)) { const x = groupCards()[Number(role.split(':')[1])]; return dir === 'up' ? x?.up?.() : x?.down?.(); } // a member ↓ = out of this group · ↑ on the group = new member links
      if (role?.startsWith('browse:') && s.accounts && ['down', 'down-out', 'up'].includes(dir)) { const x = accountCards()[Number(role.split(':')[1])]; return dir === 'up' ? x?.up?.() : x?.down?.(); } // account: ↓ rests ↑ wakes · device: ↓ quiet · group: ↓ out (14.11.)
      if (role?.startsWith('person:') && (dir === 'down' || dir === 'down-out')) { // off this device; its wavelets stay, its hello at the tide goes back (16.11.)
        const P = globalThis.signPersons, who = P?.persons().find((x) => x.id === role.slice(7));
        if (!who || who.id === P.current()) { s.shake = role; draw(); setTimeout(() => { s.shake = null; draw(); }, 400); return null; }
        return withdrawHello(ctx, who, { own, takeWavelets, askRemove, points: [...(tideLabel ? [project] : []), ...furtherOf(who.id)] }).catch((err) => { debugNote({ method: 'withdraw', where: who.label, error: String(err?.message ?? err) }); return false; })
          .then((sent) => { P.remove(who.id); navigator.vibrate?.(sent ? [15, 60, 15] : 15); return draw(); });
      }
      if ((role?.startsWith('app:') || role === 'out:system' || role === 'row-area') && dir === 'up') return outside(); // ↑ on the row: the system share sheet // ↑ on the row: the classic Android / iOS share sheet
      if (role?.startsWith('hello:') && dir === 'right' && s.piles?.[Number(role.split(':')[1])]?.pile === 'index') { say(t('menu.wait')); return atlasCount(ctx.atlas, { now: true }).then(showIndex, () => say(t('notReachable'))); } // → on index: atlas counts now
      if (role?.startsWith('hello:') && dir === 'right') return refreshTide(); // → look again; deciding is in the cards (15.11.)
      if (role?.startsWith('hello:') && dir === 'up' && ctx.moon && s.piles?.[Number(role.split(':')[1])]?.pile === 'hello') return giveTide(); // ↑ on hello = the link that brings this sharing point in elsewhere (22.12.)
      if (role?.startsWith('browse:') && s.accounts && dir === 'right') return back(); // → in the accounts: one step back
      if (role?.startsWith('incoming:') && devAt(role.split(':')[1]) >= 0) { // my other device asking for my keys (05.12.): ↑ = give, ↓ = not now
        const x = devicesWaiting()[devAt(role.split(':')[1])];
        if (!x) return null;
        s.devicesWaiting = devicesWaiting().filter((y) => y !== x);
        if (x.paper && (dir === 'down' || dir === 'down-out')) return amber.objectPaper(x).then(() => { navigator.vibrate?.(12); draw(); }, () => say(t('notReachable'))); // the paper wrote a device in (08.12.): ↓ = no, out again
        if (x.paper && dir === 'up') { amber.agreePaper(x); navigator.vibrate?.(8); return draw(); } // ↑ = yes, mine: believed here at once
        if (dir === 'down' || dir === 'down-out') { amber.quietDevice(x); navigator.vibrate?.(8); return draw(); }
        if (dir === 'up') return thoughtsHere().then((k) => { if (k == null) { s.devicesWaiting = [...devicesWaiting(), x]; return draw(); } return amber.giveDevice(x).then((n) => { navigator.vibrate?.(12); say(t('amber.deviceGiven', { label: x.label, n })); draw(); }); }).catch(() => say(t('notReachable'))); // ↑ = mine, with my thoughts (09.12.: two things of mine)
        return null;
      }
      if (role?.startsWith('incoming:') && (dir === 'down' || dir === 'down-out') && pinAt(role.split(':')[1]) >= 0) { const x = pinsWaiting()[pinAt(role.split(':')[1])]; if (x) answerPin(ctx, x, false).then(() => draw(), () => say(t('notReachable'))); navigator.vibrate?.(8); return draw(); } // ↓ = no: this key never counts in my folder (until a yes)
      if (role?.startsWith('incoming:') && (dir === 'down' || dir === 'down-out') && givenAt(role.split(':')[1]) >= give.waiting().length) { const m = movesWaiting()[givenAt(role.split(':')[1]) - give.waiting().length]; if (m) s.movesWaiting.delete(m.path); navigator.vibrate?.(8); return draw(); } // ↓ = not now: asked again at the next look
      if (role?.startsWith('incoming:') && (dir === 'down' || dir === 'down-out') && givenAt(role.split(':')[1]) >= 0) { give.quiet(givenAt(role.split(':')[1])); navigator.vibrate?.(8); return draw(); } // ↓ = not now: this device does not show it again
      if (role?.startsWith('incoming:') && (dir === 'down' || dir === 'down-out') && Number(role.split(':')[1]) >= s.incoming.length) return signerVerdict(s.signersWaiting[Number(role.split(':')[1]) - s.incoming.length], false); // ↓ = object: it never counts
      const n = circleOf(role);
      if (role?.startsWith('account:')) { // ← = what its role opens · ↓ = log out (its app password deletes itself)
        const acc = logins()[Number(role.split(':')[1])];
        if (dir === 'left') return acc?.role === 'moon' ? openCoveAll() : acc?.role === 'atlas' ? showIndex() : acc?.role === 'groups' ? newGroup(acc.n) : null;
        if (dir === 'down' || dir === 'down-out') return logout(acc);
      }
      if (role === `person:${globalThis.signPersons?.current()}` && dir === 'left') return ctx.role === 'moon' ? openCoveAll() : ctx.role === 'atlas' ? showIndex() : ctx.role === 'groups' ? newGroup(s.groupsN) : null; // ← on my account: what my role opens
      if (n && n === s.moonN && dir === 'left') return openCoveAll(); // ← on Moon: the accounts, as cove (06.12.: the list and cove are one)
      if (n && n === s.atlasN && dir === 'left') return showIndex(); // ← on Atlas: the index
      if (n && (n === s.groupsN || /\/s3\/groups\/$/.test(s.entries[n - 1]?.path ?? '')) && dir === 'left') return newGroup(n); // ← on Groups (Nextcloud login or the card in the object storage): a new group folder, named by the context words
      if (n && dir === 'right') { // → on a card = look again, and how many wavelets still wait to go there (28.11.)
        s.flash = role; draw();
        return (n === s.moonN || n === s.atlasN ? refreshTide() : load({ anew: true })).then(() => {
          s.flash = null;
          const card = ctx.cardOf(n), ids = [n, card?.drop].filter(Boolean).map((x) => s.entries[x - 1]?.id), owed = sending.waiting.filter((w) => ids.includes(w.to)).length;
          const left = amber.marks(n).readable; // ambered, and wavelets still lie readable there (28.11.)
          return owed ? say(t('menu.owed', { label: card?.label ?? '', n: owed })) : left ? say(`${card?.label ?? ''}: ${t('amber.left', { n: left })}`) : draw();
        });
      }
      if ((n === 0 || (n && n === s.moonN)) && dir === 'up') return emergency(role); // ↑ on my own card: the emergency sheet as PDF in the share sheet (the check key goes along as text)
      if (!n) return null;
      const card = ctx.cardOf(n);
      if (waits(card?.label)) { // a sharing point whose way in is open (22.12.): ↑ = its link for others · ↓ = out of the list, forgotten; the rest has no meaning yet
        if (dir === 'up') return giveTide(card.label);
        if (dir === 'down' || dir === 'down-out') return card.label === tideLabel ? null : forgetPoint(card.label);
        return null;
      }
      if (dir === 'left') { // ← = consents, how many (28.11.): every strand that goes there ↔ none
        const r = gestureOn(targetFor(card, 'tap-kind'), 'left', s.rules);
        if (r?.deny) return apply({ deny: n });
        return Promise.resolve(apply(r)).then(async () => {
          if (!card?.ambered) return say(t('menu.consent', { label: card?.label ?? '', n: r.consent, of: r.of }));
          await giveDue().catch(() => {}); // ambered (30.11.): consent = my key for the moons of the tide; taken back = what was given goes
          const m = amber.given(n);
          return say(r.consent ? t(m ? 'amber.moons' : 'amber.noMoon', { label: card.label, n: m }) : t('menu.consent', { label: card.label, n: 0, of: r.of }));
        });
      }
      if (dir === 'down' && card?.shown) { navigator.vibrate?.(8); return apply(gestureOn(n, 'down', s.rules)); } // ↓ = quiet first: Similar no longer looks there, the card stays
      if (card?.drop && (dir === 'down' || dir === 'down-out')) { // a group goes with both its links, the higher number first
        return apply({ edits: [Math.max(n, card.drop), Math.min(n, card.drop)].map((x) => ({ remove: x })) });
      }
      return apply(gestureOn(n, dir, s.rules));
    },
    pinch: (factor) => { // factor: the pinch's scale against where the fingers came down (swipe.js) · two fingers on an account: apart = more space, together = less (steps of 25 %)
      // 17.12. (review): until then every move multiplied its whole scale in again – a spread of 10 % in 20 moves counted ≈ 2.7×: the swarm opened at a touch, an account took a step at every move
      const groupN = role?.startsWith('sp:') && swarm.isGroup(Number(role.split(':')[1])) ? Number(role.split(':')[1]) : null, step = stepOf(factor, pinchFrom);
      if (swarm.opened() || groupN) { // a group's card spread = its swarm (26.11.); squeezed anywhere = the cards again
        if (step > 0 && groupN && !swarm.opened()) { pinchFrom = factor; return swarm.open(groupN); }
        if (step < 0 && swarm.opened()) { pinchFrom = factor; return swarm.close(); }
        return null;
      }
      const cardN = role?.startsWith('sp:') && !s.accounts ? Number(role.split(':')[1]) : null;
      if (cardN != null) { spreadOn = { n: cardN, scale: factor }; return null; } // a card spread = what is inside (28.11., user); done when the fingers lift (pinchEnd), so the rest of the spread zooms nothing else
      if (role?.startsWith('person:') && factor > 1.2) { globalThis.signPersons?.switchTo(role.slice(7)); return location.reload(); } // a small person pulled big = that person (15.11.)
      if (!role?.startsWith('browse:') || !s.accounts) return null;
      s.zoom = { role, scale: Math.max(0.7, Math.min(1.4, factor / pinchFrom)) }; // seen: the card follows the fingers, from its last step
      draw();
      if (!step) return null;
      pinchFrom = factor;
      return accountCards()[Number(role.split(':')[1])]?.more?.(step);
    },
    /** A touch lost (gestures-take.js letGo, 17.12.): a pinch that began here counts for nothing, the card settles. */
    cancel: () => { pinchFrom = 1; spreadOn = null; if (s.zoom) { s.zoom = null; draw(); } },
    pinchEnd: () => { // the card settles back to its size (250 ms)
      pinchFrom = 1;
      if (spreadOn) { const { n, scale } = spreadOn; spreadOn = null; if (scale >= 1.25) return inside(n); } // Similar opens with this sharing point as who (a group: its swarm, in pinch above) · zoomed together = cove, wherever the fingers are (gestures-take.js, 01.01.)
      if (!s.zoom) return;
      const from = s.zoom.scale, start = performance.now();
      const step = (now) => {
        const p = Math.min(1, (now - start) / 250);
        s.zoom = p < 1 ? { ...s.zoom, scale: from + (1 - from) * (1 - (1 - p) ** 3) } : null;
        draw();
        if (p < 1) requestAnimationFrame(step);
      };
      requestAnimationFrame(step);
    },
    holdLong: () => { if (role === 'sheet') return exportLog(); if (role?.startsWith('swarm:')) navigator.vibrate?.(15); if (circleOf(role) != null) { navigator.vibrate?.(15); s.flash = role; draw(); } }, // held on: now carried = everything so far too (15.11.)
    holdMove: () => null, // the line that follows the finger is drawn by paint-sharing.js








    dragEnd: (el, moved, _r, { long = false } = {}) => {
      if (s.flash === role) s.flash = null;
      if (role?.startsWith('swarm') && moved && s.carry) { const c = s.carry; s.carry = null; return toGroup(c.card, c.via, circleOf(roleAt(el))); } // her bubble carried out of a group onto a group card = she is invited there (28.11.)
      if (role?.startsWith('swarm') && (mine.opened() || here.opened())) return null; // my contacts, who is here: holding does nothing
      if (role?.startsWith('swarm')) return moved ? null : swarm.hold(role); // a Startpoint holds her bubble: everyone within takes in ↔ only Startpoints (26.11.) · someone else's bubble held = always ↔ off (28.11.)
      if (role === 'add:new' && !moved) return addNew(ctx, { server: projectServer() }); // + held: what is on the clipboard, else the project's Nextcloud – one click in the browser (14.11., again 10.12.: a new moon device comes in so)
      if (role?.startsWith('person:') && moved) { globalThis.signPersons?.switchTo(role.slice(7)); return location.reload(); } // a small person dragged out = pulled big: that person (15.11.)
      const from = circleOf(role);
      if (!moved && from === 0) return onOwnFolder().then((ok) => { if (!ok) { s.shake = 'sp:0'; draw(); setTimeout(() => { s.shake = null; draw(); }, 400); } }); // my own card held still (06.12.): where my takes lie – a folder I choose holds all of them; where nothing can pick a folder it shakes
      if (!moved && ctx.cardOf(from)?.service) return null; // nothing goes into Moon or Atlas
      if (!moved && from && waits(ctx.cardOf(from)?.label)) return logInAt(ctx.cardOf(from).label); // its hello held (22.12.): in with a password instead – before, every take from now on would have gone into hello/
      if (!moved) return from ? apply(gestureOn(targetFor(ctx.cardOf(from), 'hold'), 'hold', s.rules, { selection: selection(), private: ctx.cardOf(from)?.private })) : null; // held still: new goes there
      const onto = circleOf(roleAt(el));
      if (from && roleAt(el)?.startsWith('swarm:')) return pointFor(from, roleAt(el)); // a card onto someone in an open group: she receives there (29.11.)
      if (from === 0 && onto && s.joinStates.get(ctx.cardOf(onto)?.label) === 'tide') { // me onto the tide's hello bubble = hello
        const label = ctx.cardOf(onto).label;
        return helloReady(label).then((ready) => (ready ? helloToTide(ctx, label).then((m) => { if (m) { s.joinStates.set(label, m.state); answeredAnew(label); } onHello(); draw(); }) : register(label))); // not everything taken yet (18.12.): the series begins, as a tap on hello
      }
      if (from && onto === 0) return home(from); // onto this device: bring its wavelets here (a backup is restored)
      if (from && ctx.cardOf(from)?.canGive && roleAt(el) === 'add:new') return makeOrRenew(ctx, from); // my Nextcloud onto + = a group (read + drop link)
      const target = onto ? ctx.cardOf(onto) : null;
      const person = from ? give.contactOf(ctx.cardOf(from)?.label) : null;
      if (person && target?.group) return toGroup(person.card, person.group, onto); // someone's card onto a group card = she is invited there (28.11., user)
      const giveTo = Boolean(from && ctx.cardOf(from)?.canGive && target && (target.state === 'cloud' || s.open.get(onto)?.spec?.kind === 'nextcloud')); // my Nextcloud onto another account
      if (giveTo) return apply(gestureOn(onto, 'drop-point', s.rules, { from, give: true }));
      if (target?.service) return null; // nothing goes into Moon or Atlas
      navigator.vibrate?.(long ? [15, 40, 15] : 15); // felt: from now on = one pulse, with everything so far = two
      return from != null && onto ? apply(gestureOn(onto, 'drop-point', s.rules, { from, private: ctx.cardOf(onto)?.private, sofar: long })) : null; // carried onto another: from now on; held on first = everything so far too (encrypted when only I read it)
    },
  };
  // the touches come from paint-sharing.js: it calls handlers with the role under the finger

  /** A card dropped on this device: its wavelets come here once (no rule). An ambered one (a backup) opens first with its
   *  key note: this device, or the paper password on the clipboard (a backup of a lost device). */
  async function home(n) {
    if (!s.open.get(n)?.store) return say(t('notReachable'));
    if (!(s.open.get(n).store instanceof AmberedStore)) await amber.look(n, { word: await paper() }).catch(() => null);
    const store = s.open.get(n).store;
    if (!(store instanceof AmberedStore) && (await store.list('amber/knot/').catch(() => [])).length) return say(t('home.key')); // ambered, but nothing here opens it
    try {
      const r = await bringHome(store, own, { skip: await skip() });
      say(t('home.copied', { n: r.copied.length }));
      showSources(); // Similar sees what came home
    } catch { say(t('home.key')); } // a backup of another device: the paper password on the clipboard opens it
  }

  // The first load runs beside the start (26.11., user: the app hung): it opens every sharing point over the network,
  // and until 26.11. the take window, the gestures and the camera waited for the last of them to answer. Now the menu
  // is there at once, empty, and fills when the list is read; afterTake and the rules wait for it by themselves.
  firstLoad = load().then(() => { if (!panel.hidden) draw(); }, (err) => { debugNote({ method: 'load', where: 'sharing points', error: String(err?.message ?? err).slice(0, 200), ms: 0 }); });
  firstLoad.then(() => { sendCount([]); return sending.run(); }).catch(() => {}); // what was still owed when the app was closed – its cards fill from here
  // A stick, a drive, a folder I chose (06.12., user: „wird er mir dann automatisch beim nächsten einstecken gezeigt“): looked
  // at every DRIVES_MS while the menu is open and whenever the app comes to the front – iOS says nothing when a stick
  // comes or goes, Android does (folders.watch), both are asked. There again = its card full, its rules run; gone = waiting.
  const drives = async () => {
    let changed = false;
    for (const [n, sp] of s.open) {
      if (!String(sp.entry?.path ?? '').startsWith('folder:')) continue;
      const there = await folders.there(sp.entry.id).catch(() => false);
      if (there && sp.waiting) { const back = await reconnect(s.open, folders, { only: n, keychain }); if (back.length) { changed = true; run(n).catch(() => {}); } }
      else if (!there && !sp.waiting) { s.open.set(n, { entry: sp.entry, spec: sp.spec, waiting: true }); changed = true; }
    }
    if (changed) { showSources(); if (!panel.hidden) draw(); }
  };
  setInterval(() => { if (!panel.hidden && globalThis.document?.visibilityState !== 'hidden') drives().catch(() => {}); }, DRIVES_MS);
  globalThis.document?.addEventListener?.('visibilitychange', () => { if (globalThis.document.visibilityState === 'visible') drives().catch(() => {}); });
  globalThis.Capacitor?.Plugins?.App?.addListener?.('resume', () => drives().catch(() => {}));
  /** Sharing points that did not answer, or let me in no more, are asked again: every 30 s, and when the menu opens (22.12.; at most every 5 s). → those there again */
  let askedBack = 0;
  async function askBack() {
    if (globalThis.navigator?.onLine === false || Date.now() - askedBack < 5000 || ![...s.open.values()].some((sp) => sp.error || sp.refused)) return [];
    askedBack = Date.now();
    const back = await reopen(s.open, s.entries, opening());
    for (const n of back) sending.wake(s.entries[n - 1]?.id);
    if (back.length) sending.run().catch(() => {}); // what it is owed goes now
    return back;
  }
  setInterval(async () => { // every 30 s: a disk plugged in again, a sharing point online again, what is due
    if (!s.loaded) await load().catch(() => {}); // the list could not be read at the start: once more
    let changed = false;
    for (const n of await reconnect(s.open, folders, { keychain })) { changed = true; await run(n).catch(() => {}); }
    if ((await askBack()).length) changed = true;
    if (changed) showSources();
    sending.run().catch(() => {}); // what is still owed and can go now
    await run().catch(() => {});
    if (changed && !panel.hidden) draw();
  }, 30e3);

  async function look() { // the + appears when the clipboard holds something it can take (14.11.)
    const now = await peek(s);
    if (now !== s.clip) { s.clip = now; if (now === 'ready') s.fresh.add('add:new'); if (!panel.hidden) draw(); }
  }
  document.addEventListener('visibilitychange', () => { if (!document.hidden && !panel.hidden) look(); }); // back after copying a link
  setTimeout(() => resumeLogin(ctx).catch(() => {}), 1500); // a login left open when Android closed the app: it goes on
  function show(on, { meaning = 'share' } = {}) {
    s.meaning = on ? meaning : 'share';
    panel.hidden = !on;
    if (!on) { sheet_?.close(); sheet_ = null; s.pending = null; s.held = null; if (s.carry) { s.carry = null; s.pulse = null; } swarm.close({ silent: true }); mine.close(); here.close(); } // closed: nothing prepared waits, nobody carried, no swarm read on
    if (on && !s.note && asksNow()) s.note = t('hello.anew', { label: asksNow().label }); // also after the app was closed in between: who asks – a sharing point that left my list asks nothing (25.12.)
    if (on) { s.appear = true; draw(); look(); lookNow(); sending.wake(); sending.run().catch(() => {}); askBack().then((back) => { if (back.length) { showSources(); if (!panel.hidden) draw(); } }, () => {}); byItself.start(); byItself.refresh().then(() => { if (!panel.hidden) draw(); }, () => {}); loadApps().catch(() => {}); swarm.lookAll().catch(() => {}); lookGiven(); if (ctx.role === 'moon' || ctx.moon) givenCount().catch(() => {}); }
  }
  /** One step back (Android back, → in the accounts): an account → the accounts → closed. → true if it stepped */
  function back() {
    if (swarm.close()) return true; // an open swarm = the cards again
    if (mine.back()) return true; // my contacts: people → groups → the cards
    if (here.back()) return true; // who is here = the cards again
    if (s.index) { s.index = null; draw(); return true; }
    if (s.account) { s.account = null; draw(); return true; }
    if (s.accounts) { s.accounts = null; draw(); return true; }
    if (s.group) { s.group = null; draw(); return true; }
    if (s.groupList) { s.groupList = null; draw(); return true; }
    return false;
  }

  return {
    handlers, debugFile, draw, tapped, carry, connectionAt, connect: reach, addConnection, duneOnto, duneOff, importContacts, cove: openCove,
    /** Where and when the groups took someone in, as last read (29.11., for the map: dune-map.js swarmMarks). */
    whereAll: () => [...swarm.wheres(), ...viaApi.wheres()],
    /** A wavelet of another system (29.11., via-api.js): its rows as arrivals at a project's sharing points. → { came, placed, skipped } */
    async importApi(text, { name = '' } = {}) {
      const r = await viaApi.take(text, { name });
      if (r.came) say(t('api.came', { n: r.came, on: r.placed }));
      return r;
    },
    /** One look at the groups whose last one is older than 5 min (≤ 6 per call, share-swarm.js lookAll) – only once the sharing points are open here: a look before that would count nobody and stand for 5 min. → Promise */
    lookWhere: () => (s.open?.size ? swarm.lookAll() : Promise.resolve()),
    /** Everyone who is here, in the view of wer (30.11., share-near.js): a bubble at the edge of the take was held. */
    openNear: () => { show(true); swarm.close({ silent: true }); mine.close(); return here.open(); },
    /** Who is there, or how, changed (direct.js): the card's number and the open swarm are drawn anew. */
    nearChanged: () => (panel.hidden ? null : draw()),
    /** Where calls for this device can lie (30.11., 9-ui/direct.js): every group I have opened, its read sides and where I may write. */
    directTides: () => (s.open?.size ? all().filter((x) => x.group).map((x) => directTideOf(x.label)).filter((p) => p.read.length) : []),
    /** A grant that came straight through a direct connection: her folder as a card of mine (share-give.js keepGrant). */
    keepGrant: (x) => give.keepGrant(x),
    /** The connections of a someone by her person and name, wherever she is shown (29.11., the map): what was put to her by hand and what the one contact of her name holds. → [{ kind, value }] */
    waysFor: (who) => (who ? forPerson(mine.all(), { id: who.id ?? null, label: who.label ?? '' }) : []),
    /** Her app opened at her, by kind – the newest of that kind (29.11., the ring round a someone on the map). → false = she has none of that kind */
    reachFor(who, kind) {
      const one = (who ? forPerson(mine.all(), { id: who.id ?? null, label: who.label ?? '' }) : []).find((x) => x.kind === kind), url = one ? linkOf(one) : null;
      if (!url) return false;
      navigator.vibrate?.(8);
      try { if (/^https?:/i.test(url)) globalThis.open(url, '_blank', 'noopener'); else globalThis.location.href = url; } catch { /* no app takes it */ }
      return true;
    },
    /** A group's swarm from outside (29.11., held on the map): the view of wer, spread at that group. → false = no such group */
    openSwarm(label) { const card = all().find((x) => x.group && x.label === label); if (!card) return false; show(true, { meaning: 'choose' }); return swarm.open(card.n); }, roleState: () => ({ moonN: s.moonN ?? null, atlasN: s.atlasN ?? null, groupsN: s.groupsN ?? null, piles: s.piles ?? [] }),
    show,
    back,
    login: myLogin,
    /** A sharing point's link opened in the browser (22.12.): brought in as if it lay on the clipboard. */
    bringLink: async (text) => { const p = pointOf(text); if (!p) return null; await firstLoad; return bringPoint(p); },
    /**
     * Moon (16.11.): the person just looked at, when the menu opens: the pile she may go on to breathes, a tap moves her
     * (hello → join = account + answer in join/, join → within, quiet → within; back: join → hello, within → quiet).
     */
    hold(held) {
      s.held = held?.pile ? held : null;
      const to = s.held && HELD_UP[s.held.pile];
      if (to) s.pulse = `hello:${s.piles?.findIndex((p) => p.pile === to) ?? -1}`;
      return draw();
    },
    /** Moon (16.11.): a person to move by hand – the sharing menu opens, the target pile breathes, a tap on it moves her. */
    carry(to, go) {
      s.carry = { to, go };
      show(true);
      s.pulse = `hello:${s.piles?.findIndex((p) => p.pile === to) ?? -1}`;
      return draw();
    },
    /** Start 'choose' (14.11.): the persons of this device breathe, tap = in. */
    choose: () => { s.choosing = true; show(true); },
    /** A take was kept: its wavelets go to every (always) sharing point – in the background, kept until they are there (sending.js, 26.11.). → { waiting } */
    async afterTake(paths) {
      await firstLoad; // a take made in the first seconds: sent once the list is read
      const take = paths.find((p) => p.endsWith('.chain.sign')) ?? paths.at(-1); // what belongs together: its chain goes last
      sendCount(afterTakeTargets(s.rules, s.open, paths).map(({ n, path }) => ({ to: s.entries[n - 1]?.id, path, take }))); // its card on the line fills as they go (bloom-work.js)
      await sending.run();
      return { waiting: sending.waiting.length };
    },
    runRules: () => run(), // what is due (all new rules at the first start)
    /** The open store of the sharing point with this path (a share target named in a chain), or null. */
    storeOf: (path) => [...s.open.values()].find((sp) => sp.entry.path === path)?.store ?? null,
    /** The name sign was just taken: the hello to the project's tide goes out now. */
    joinProject: () => (ctx.role ? Promise.resolve(null) : joinTide().catch((err) => joinNote(`join: ${err?.message ?? err}`))),
    /** A ring arc dropped on card n (app.js): that strand always goes there. */
    dropKind: (n, kind) => apply(gestureOn(targetFor(ctx.cardOf(n), 'drop-kind'), 'drop-kind', s.rules, { kind })),
  };
}
