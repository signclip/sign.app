// upkeep.js — keeps the sharing points up to date by themselves: no button, no settings page.
//
// Purpose:   the list says what goes where (list.js), sharing-points.js knows how to do one run.
//            This wavelet says WHEN and WITH WHAT, so nothing waits for the next start of the app:
//              due        a rule is due: copies daily (catch up what a take could not write) and at once
//                         when a take could not be written there (retry), backups every 7 days
//                         (decision 08.11.), any rule right after it was made
//              summary    a run → one state per sharing point: ok · waiting (disk away) · error,
//                         and how many wavelets went; the menu shows it on the card and in one line
//              reopen     a sharing point that could not be opened (offline at start) is tried again
//              bring home a sharing point dropped on this device (card 0): copy what is missing here (once, no
//                         rule) – a backup too: it is an ambered sharing point (01.12.), opened with its key note
//                         (this device, the paper) like every other, so bringing it home = a copy back
// Depends:   sharing-points.js (openAll), routes.js (copyRoute)
// Test:      tests/upkeep.test.mjs
// Limits:    a run lists source and target: ~500 B per wavelet over WebDAV, so 20,000 takes × 4 wavelets ≈ 40 MB;
//            hence copies daily (plus retries), backups weekly (both changeable per call) · one run at a time ·
//            a backup opens like every ambered sharing point: with a line of its key note (a device, the paper,
//            a passkey, 2 of 3) – losing all of them = the backup is lost (amber-keys.js deposits says before).

import { openAll } from './sharing-points.js';
import { copyRoute } from './routes.js';

export const EVERY = Object.freeze({ always: 24 * 60 * 60e3, backup: 7 * 24 * 60 * 60e3 });

/** One name per rule, to remember when it ran last: "from>to mark kinds". */
export const ruleKey = (r) => `${r.from ?? 0}>${r.to} ${r.mark} ${(r.kinds ?? []).join('')}`;

/**
 * Rules due now. last: { [ruleKey]: ms of the last run } · now: ms · every: { always, backup } in ms.
 * A rule never run is due at once; show, ask and consent have nothing to run.
 */
export function dueRules(rules, last = {}, now = Date.now(), every = EVERY) {
  return rules.filter((r) => {
    if (!(r.mark in every)) return false;
    const at = last[ruleKey(r)];
    return at == null || now - at >= every[r.mark];
  });
}

/** After a run: remember it for every rule that ran (waiting ones did not run). → new last */
export function remember(last, report, now = Date.now()) {
  const out = { ...last };
  for (const x of report) if (!x.waiting && !x.error) out[ruleKey(x.rule)] = now;
  return out;
}

/** A take could not be written to these sharing points (afterTake failed): their copy rules are due again. */
export function retry(last, rules, failedTo) {
  const out = { ...last };
  for (const r of rules) if (r.mark === 'always' && failedTo.includes(r.to)) delete out[ruleKey(r)];
  return out;
}

export const PAPER_ID = 'paper'; // the paper password in the keychain: the sheet was printed; every key note this device writes gets its line

/**
 * A run (sharing-points.runRules) → one line per sharing point that took part:
 * Map(n → { state: 'ok' | 'waiting' | 'error', copied, failed, marks: ['always' | 'backup'], error? }).
 * n is the target; the device (null) is never a target here.
 */
export function summary(report) {
  const out = new Map();
  for (const x of report) {
    const n = x.rule.to;
    const s = out.get(n) ?? { state: 'ok', copied: 0, failed: 0, marks: [] };
    if (!s.marks.includes(x.rule.mark)) s.marks.push(x.rule.mark);
    if (x.error) Object.assign(s, { state: 'error', error: x.error });
    else if (x.waiting && s.state !== 'error') s.state = 'waiting';
    else if (x.result) {
      s.copied += x.result.copied?.length ?? 0;
      s.failed += x.result.failed?.length ?? 0;
      if (x.result.differs?.length) s.differs = (s.differs ?? 0) + x.result.differs.length; // there, but not the same wavelet (routes.js, 26.11.); only named when there are some
      if ((s.failed || s.differs) && s.state === 'ok') s.state = 'error';
    }
    out.set(n, s);
  }
  return out;
}

/** Sharing points that could not be opened (offline at start): open them again, all at once – one that stays silent holds nobody (22.12.). → numbers n now open. */
export async function reopen(open, entries, opts) {
  const back = [];
  await Promise.all([...open].filter(([, sp]) => sp.error || sp.refused).map(async ([n, sp]) => {
    const again = (await openAll([entries[n - 1]], opts)).get(1);
    if (again && !again.error && !(sp.refused && again.refused)) { open.set(n, again); if (!again.refused) back.push(n); }
  }));
  return back.sort((a, b) => a - b);
}

/**
 * A sharing point dropped on this device: bring its wavelets here, once – a backup as anything else (it is an ambered
 * sharing point, opened before by its card). skip(path): removed ones never come back. → { copied, kept, failed, differs }
 */
export const bringHome = (from, own, { skip = () => false } = {}) => copyRoute(from, own, { kinds: null, skip });
