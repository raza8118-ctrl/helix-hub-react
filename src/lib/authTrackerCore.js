// Authorization Tracker rules, roadmap 11.6. Pure (no database), so scripts/authTracker.test.mjs can test them.
import { claimProblem, daysTo, plusDays } from './appealTrackerCore.js';

export const DECISION_WORKDAYS = 3;     // the payer has no rule for how long a decision takes
export const RENEW_DAYS = 14;           // the payer has no rule: renew this long before the end
export const SPARE_DAYS = 5;            // on top of the payer's decision time
export const SEND_SOON_DAYS = 7;
export const VISITS_WARN = 0.8;

export const KINDS = [{ value: 'new', label: 'New' }, { value: 'renewal', label: 'Renewal' }];
export const STATUSES = [
  { value: 'to_send',   label: 'To send',          tone: 'warn' },
  { value: 'sent',      label: 'Sent',             tone: 'info' },
  { value: 'more_info', label: 'More info needed', tone: 'warn' },
  { value: 'approved',  label: 'Approved',         tone: 'good' },
  { value: 'partial',   label: 'Partly approved',  tone: 'good' },
  { value: 'denied',    label: 'Denied',           tone: 'bad',     done: true },
  { value: 'withdrawn', label: 'Withdrawn',        tone: 'neutral', done: true },
  { value: 'ended',     label: 'Ended',            tone: 'neutral', done: true },
];
export const END_REASONS = [
  { value: 'renewed',       label: 'Renewed' },
  { value: 'care_finished', label: 'Care finished, no renewal needed' },
  { value: 'missed',        label: 'Renewal was missed' },
];
export const statusOf = v => STATUSES.find(s => s.value === v) ?? STATUSES[0];
export const endReasonLabel = v => END_REASONS.find(r => r.value === v)?.label ?? '';
export const isFinished = a => !!statusOf(a.status).done;
export const isActive = a => ['approved', 'partial'].includes(a.status);
export const isWaiting = a => ['sent', 'more_info'].includes(a.status);
export const authRef = id => `AU-${String(id).padStart(4, '0')}`;

// ── Dates (yyyy-mm-dd) from the payer's auth rule ──────────────────────────

const realDate = d => /^20\d{2}-\d{2}-\d{2}$/.test(d ?? '');
const weekend = d => [0, 6].includes(new Date(`${d}T00:00:00Z`).getUTCDay());
/** n working days (Mon–Fri) after a date, or before it when n is negative. */
export function workdays(date, n) {
  const step = n < 0 ? -1 : 1;
  let d = date;
  for (let left = Math.abs(n); left > 0;) { d = plusDays(d, step); if (!weekend(d)) left -= 1; }
  return d;
}

/** The payer's rule for this service: the one for all plans first. plan = it is recorded for one plan only. */
export function ruleFor(rules, payerId, service) {
  const fits = (rules ?? []).filter(r => r.active !== false && r.payer_id === Number(payerId) && r.service === service);
  const rule = fits.find(r => r.plan_id == null) ?? fits[0];
  return rule ? { ...rule, plan: rule.plan_id != null } : null;
}
const positive = n => (Number(n) > 0 ? Number(n) : null);
export const decisionDue = (rule, sentOn) => (realDate(sentOn) ? workdays(sentOn, positive(rule?.turnaround_days) ?? DECISION_WORKDAYS) : '');
/** Usual end date: valid for N days, the first day included. '' when the payer has no rule for it. */
export const usualEnd = (rule, startsOn) => (realDate(startsOn) && positive(rule?.valid_days) ? plusDays(startsOn, positive(rule.valid_days) - 1) : '');
/** The end date minus the payer's decision time and a few spare days, but never before the start. */
export function renewBy(rule, startsOn, endsOn) {
  if (!realDate(endsOn)) return '';
  const days = positive(rule?.turnaround_days);
  const by = days ? plusDays(workdays(endsOn, -days), -SPARE_DAYS) : plusDays(endsOn, -RENEW_DAYS);
  return realDate(startsOn) && by < startsOn ? startsOn : by;
}

// ── What needs doing ───────────────────────────────────────────────────────

/** The renewal of this authorization that still counts (denied, withdrawn and "mistake" ones don't). */
export const renewalOf = (a, all) => all.find(x => x.previous_id === a.id && x.active !== false && !['denied', 'withdrawn'].includes(x.status)) ?? null;
export const canRenew = (a, all) => a.active !== false && (isActive(a) || a.status === 'ended') && !renewalOf(a, all);

/** Why someone has to act on it now: [{ key, text, tone }], most urgent first. */
export function attention(a, all, today) {
  if (a.active === false || isFinished(a)) return [];
  if (a.status === 'more_info') return [{ key: 'info', text: 'The payer needs more information', tone: 'bad' }];
  if (a.status === 'sent') return a.decision_due && a.decision_due < today ? [{ key: 'decision', text: 'Decision overdue', tone: 'bad' }] : [];
  if (a.status === 'to_send') {
    if (!a.starts_on || daysTo(today, a.starts_on) > SEND_SOON_DAYS) return [];
    return [{ key: 'send', text: a.starts_on <= today ? 'Care has started, not sent yet' : 'Starts soon, not sent yet', tone: a.starts_on <= today ? 'bad' : 'warn' }];
  }
  const out = [];
  const renewed = !!renewalOf(a, all), settled = renewed || a.no_renewal;
  const ended = !!a.ends_on && a.ends_on < today;
  if (ended) out.push({ key: 'ended', text: settled ? 'Ended, mark it finished' : 'Ended without a renewal', tone: settled ? 'warn' : 'bad' });
  else if (!settled && a.renew_by && a.renew_by <= today) out.push({ key: 'renew', text: 'Renewal due', tone: 'warn' });
  const share = a.visits_approved ? a.visits_used / a.visits_approved : 0;
  if (share > 1) out.unshift({ key: 'over', text: 'More visits used than approved', tone: 'bad' });
  else if (!ended && !settled && share === 1) out.unshift({ key: 'used', text: 'All visits used', tone: 'bad' });
  else if (!ended && !settled && share >= VISITS_WARN) out.push({ key: 'visits', text: `${Math.floor(share * 100)}% of visits used`, tone: 'warn' });
  return out;
}

/**
 * What its owner has to follow up and when (⏰ Follow-ups): send it before care starts, the decision, the renewal, or finishing
 * it after its end. field = the date that Snooze moves (none = it can't be snoozed). null = nothing.
 */
export function followupOf(a, all, today) {
  if (a.active === false || isFinished(a)) return null;
  if (a.status === 'to_send') return a.starts_on ? { due: a.starts_on, what: 'Auth to send, care starts' } : null;
  if (isWaiting(a)) return a.decision_due ? { due: a.decision_due, what: a.status === 'more_info' ? 'Auth: payer needs more info' : 'Auth decision due', field: 'decision_due' } : null;
  if (!a.no_renewal && !renewalOf(a, all)) return a.renew_by ? { due: a.renew_by, what: 'Auth renewal due', field: 'renew_by' } : a.ends_on ? { due: a.ends_on, what: 'Auth ends' } : null;
  return a.ends_on && a.ends_on < today ? { due: a.ends_on, what: 'Auth ended, mark it finished' } : null;
}

/** The date it is waiting for. */
export const nextDate = a => (isFinished(a) ? null : a.status === 'to_send' ? a.starts_on : isWaiting(a) ? a.decision_due : a.ends_on) ?? null;

export const VIEWS = [
  { value: 'action',   label: 'Needs action',           has: (a, all, today) => attention(a, all, today).length > 0 },
  { value: 'send',     label: 'To send',                has: a => a.status === 'to_send' },
  { value: 'waiting',  label: 'Waiting for a decision', has: isWaiting },
  { value: 'active',   label: 'Active',                 has: isActive },
  { value: 'finished', label: 'Finished',               has: isFinished },
];
/** rows = what is listed, all = everything this person may see (to find renewals). */
export function inView(rows, all, view, today) {
  const v = VIEWS.find(x => x.value === view);
  const list = rows.filter(a => v.has(a, all, today));
  if (view === 'finished') return list.sort((a, b) => (b.closed_at ?? '').localeCompare(a.closed_at ?? '') || b.id - a.id);
  return list.sort((a, b) => (nextDate(a) ?? '9999').localeCompare(nextDate(b) ?? '9999') || a.id - b.id);
}
export const viewOf = a => (isFinished(a) ? 'finished' : isActive(a) ? 'active' : isWaiting(a) ? 'waiting' : 'send');

// ── What people type ───────────────────────────────────────────────────────

/** '' or why this can't be an authorization number (keeps names, Medicare numbers and SSNs out). */
export const numberProblem = v => claimProblem(v).replace('claim number', 'authorization number');

const whole = v => (v === '' || v == null ? null : Number(v));
const badCount = (v, min) => v !== null && (!Number.isInteger(v) || v < min || v > 9999);
const wasSent = a => !!a.sent_on || ['sent', 'more_info', 'approved', 'partial', 'denied', 'ended'].includes(a.status);
const wasApproved = a => isActive(a) || a.status === 'ended';

/** Checks the whole authorization as it would be saved. → '' or the first problem, in plain words. */
export function checkAuth(a, today) {
  if (!a.client_id) return 'Choose the client.';
  if (!a.payer_id) return 'Choose the payer.';
  if (!a.service) return 'Choose the service.';
  const number = numberProblem(a.auth_number);
  if (number) return number;
  const [asked, approved, used] = [whole(a.visits_requested), whole(a.visits_approved), whole(a.visits_used) ?? 0];
  if (badCount(asked, 1)) return 'Visits asked for must be a whole number from 1.';
  if (!a.cleared) {
    if (!realDate(a.starts_on)) return 'Enter the start date.';
    if (a.ends_on && !realDate(a.ends_on)) return 'Check the end date.';
    if (a.ends_on && a.ends_on < a.starts_on) return 'The end date is before the start date.';
  }
  // One that was already approved when it was added may have no sent details; everything else must
  const traced = !!a.sent_on || ['sent', 'more_info'].includes(a.status);
  if (traced) {
    if (!realDate(a.sent_on)) return 'Enter the date it was sent.';
    if (a.sent_on > today) return 'The sent date is in the future.';
    if (!a.sent_method) return 'Choose how it was sent.';
    if (!realDate(a.decision_due)) return 'Enter when a decision is expected.';
    if (a.decision_due < a.sent_on) return 'The decision can’t be expected before it was sent.';
  }
  if (wasApproved(a) || a.status === 'denied') {
    if (!a.decided_on ? traced : !realDate(a.decided_on)) return 'Enter the decision date.';
    if (a.decided_on && a.decided_on > today) return 'The decision date is in the future.';
    if (a.decided_on && traced && a.decided_on < a.sent_on) return 'The decision date is before the sent date.';
  }
  if (wasApproved(a)) {
    if (badCount(approved, 1)) return 'Visits approved must be a whole number from 1. Leave it empty when there is no visit limit.';
    if (badCount(used, 0)) return 'Visits used must be a whole number.';
    if ((a.status === 'approved' || a.decision === 'approved') && a.status !== 'partial' && asked && approved && approved < asked) return 'Fewer visits were approved than asked for. Choose Partly approved.';
    if (!a.cleared) {
      if (!String(a.auth_number ?? '').trim()) return 'Enter the authorization number, or the payer’s reference number.';
      if (!realDate(a.ends_on)) return 'Enter the end date.';
      if (a.renew_by && (!realDate(a.renew_by) || a.renew_by > a.ends_on)) return 'The renewal date must be on or before the end date.';
    }
  }
  if (a.status === 'ended' && !a.end_reason) return 'Choose how it ended.';
  return '';
}

/** Only the columns people may set, tidied for saving. */
export function cleanAuth(a) {
  const sent = wasSent(a), ok = wasApproved(a);
  return {
    client_id: Number(a.client_id), payer_id: Number(a.payer_id), service: a.service, kind: a.kind === 'renewal' ? 'renewal' : 'new',
    auth_number: String(a.auth_number ?? '').trim() || null, visits_requested: whole(a.visits_requested),
    visits_approved: ok ? whole(a.visits_approved) : null, visits_used: ok ? whole(a.visits_used) ?? 0 : 0, used_on: ok ? a.used_on || null : null,
    starts_on: a.starts_on || null, ends_on: a.ends_on || null, renew_by: ok ? a.renew_by || null : null, no_renewal: ok && !!a.no_renewal,
    sent_on: sent ? a.sent_on || null : null, sent_method: sent ? a.sent_method || null : null, decision_due: sent ? a.decision_due || null : null,
    decided_on: ok || a.status === 'denied' ? a.decided_on || null : null,
    decision: isActive(a) || a.status === 'denied' ? a.status : a.status === 'ended' ? a.decision ?? 'approved' : null,
    end_reason: a.status === 'ended' ? a.end_reason : null, status: a.status, owner_emp_id: a.owner_emp_id,
  };
}

/** One step back, for a wrong click. null = nothing to undo. */
export function undoStep(a) {
  if (a.status === 'to_send') return null;
  if (a.status === 'ended') return { ...a, status: a.decision ?? 'approved', end_reason: null };
  if (a.status === 'withdrawn') return { ...a, status: a.sent_on ? 'sent' : 'to_send' };
  if (isActive(a) || a.status === 'denied') return { ...a, status: a.sent_on ? 'sent' : 'to_send', decision: null };
  if (a.status === 'more_info') return { ...a, status: 'sent' };
  return { ...a, status: 'to_send', sent_on: null, sent_method: null, decision_due: null };
}

/** A renewal of this authorization, starting the day after it ends. */
export const renewalFrom = a => ({
  client_id: a.client_id, payer_id: a.payer_id, service: a.service === 'hh_soc' ? 'hh_recert' : a.service, kind: 'renewal', previous_id: a.id, auth_number: '',
  visits_requested: a.visits_requested ?? '', starts_on: a.ends_on ? plusDays(a.ends_on, 1) : '', ends_on: '', status: 'to_send', owner_emp_id: a.owner_emp_id,
});
