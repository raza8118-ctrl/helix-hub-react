// Authorization results (roadmap 11.6 Stage 3). Pure (no database), so scripts/authResults.test.mjs can test it.
import { plusDays } from './appealTrackerCore.js';
import { isActive, isWaiting, renewalOf } from './authTrackerCore.js';

const localDay = time => { const d = new Date(time); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };

/** Working days (Mon–Fri) from one date to a later one: Friday to Monday = 1, the same day = 0. The payer rules count this way too. */
export function workdaysBetween(from, to) {
  let n = 0;
  for (let d = from; d < to;) { d = plusDays(d, 1); if (![0, 6].includes(new Date(`${d}T00:00:00Z`).getUTCDay())) n += 1; }
  return n;
}

/** The payer's decision: 'approved' | 'partial' | 'denied', or null when there is none yet (or it was withdrawn). */
export const decisionOf = a => (a.status === 'ended' ? a.decision ?? 'approved' : isActive(a) || a.status === 'denied' ? a.status : null);

/** When it ended without a renewal, or null. The end date is wiped after 90 days; then the day it was finished is used. */
export function missedOn(a, all, today) {
  if (a.status === 'ended') return a.end_reason !== 'missed' ? null : a.ends_on ?? (a.closed_at ? localDay(a.closed_at) : null);
  return isActive(a) && !a.no_renewal && a.ends_on && a.ends_on < today && !renewalOf(a, all) ? a.ends_on : null;
}

/**
 * rows = every authorization of the company (renewals are looked up in it). Decisions count by their decision date, missed
 * renewals by their end date. A closed client's open ones are left out, as on the Authorizations page.
 */
export function authResults(rows, { from, to, today, clientId = null, payerId = null, payers = [], clients = [] }) {
  const closed = new Set(clients.filter(c => c.active === false).map(c => c.id));
  const inRange = d => !!d && d >= from && d <= to;
  const mine = rows.filter(a => a.active !== false && (!clientId || a.client_id === clientId) && (!payerId || a.payer_id === payerId));
  const open = a => !closed.has(a.client_id);
  const decided = mine.filter(a => decisionOf(a) && inRange(a.decided_on));
  const missed = mine.map(a => ({ row: a, on: missedOn(a, rows, today) })).filter(m => inRange(m.on) && (m.row.status === 'ended' || open(m.row)));

  const sum = (key, name, list, gone) => {
    const n = d => list.filter(a => decisionOf(a) === d).length;
    const [approved, partial, denied] = [n('approved'), n('partial'), n('denied')];
    const timed = list.filter(a => a.sent_on);
    // Only where both numbers are known: visits were asked for, and approved with a number (a denial approves none)
    const counted = list.filter(a => a.visits_requested && (decisionOf(a) === 'denied' || a.visits_approved));
    const asked = counted.reduce((s, a) => s + a.visits_requested, 0);
    const got = counted.reduce((s, a) => s + (decisionOf(a) === 'denied' ? 0 : a.visits_approved), 0);
    return {
      key, name, decided: list.length, approved, partial, denied, rate: list.length ? (approved + partial) / list.length : null,
      days: timed.length ? timed.reduce((s, a) => s + workdaysBetween(a.sent_on, a.decided_on), 0) / timed.length : null,
      asked, got, share: asked ? got / asked : null, missed: gone.length,
    };
  };
  const group = (keyOf, names, unknown) => {
    const keys = [...new Set([...decided, ...missed.map(m => m.row)].map(keyOf))];
    return keys.map(k => sum(k, names.find(x => x.id === k)?.name ?? unknown, decided.filter(a => keyOf(a) === k), missed.filter(m => keyOf(m.row) === k)))
      .sort((a, b) => b.decided - a.decided || b.missed - a.missed || a.name.localeCompare(b.name));
  };
  return {
    total: sum('total', 'Total', decided, missed),
    byPayer: group(a => a.payer_id, payers, 'Unknown payer'),
    byClient: group(a => a.client_id, clients, 'Client'),
    missed: missed.sort((a, b) => b.on.localeCompare(a.on) || b.row.id - a.row.id),
    waiting: mine.filter(a => isWaiting(a) && open(a)).length,
    noDate: mine.filter(a => decisionOf(a) && !a.decided_on).length,
  };
}
