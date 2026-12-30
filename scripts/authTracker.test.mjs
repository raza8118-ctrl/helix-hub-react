// Authorization Tracker rules (roadmap 11.6) — run with `npm test`. Every number and date is made up.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  workdays, ruleFor, decisionDue, usualEnd, renewBy, attention, inView, viewOf, canRenew, renewalFrom, renewalOf, numberProblem, checkAuth, cleanAuth, undoStep, followupOf,
} from '../src/lib/authTrackerCore.js';

const T = '2026-12-30';                                   // a Wednesday
const base = { id: 1, client_id: 1, payer_id: 2, service: 'therapy', kind: 'new', visits_requested: 10, starts_on: '2027-02-01', status: 'to_send', owner_emp_id: 'E1', active: true };
const sent = { ...base, status: 'sent', sent_on: '2026-12-01', sent_method: 'fax', decision_due: '2027-01-04' };
const ok = { ...sent, status: 'approved', decided_on: '2026-12-03', auth_number: 'AUTH100', visits_approved: 10, visits_used: 2, starts_on: '2026-12-05', ends_on: '2027-02-02', renew_by: '2027-01-19' };
const keys = (a, all = [a]) => attention(a, all, T).map(x => x.key);

test('dates from the payer rule', () => {
  assert.deepEqual([workdays('2026-12-31', 1), workdays('2027-01-04', -1), workdays(T, 0)], ['2027-01-01', '2027-01-01', T]);   // weekends skipped both ways
  const rules = [{ payer_id: 2, plan_id: 9, service: 'therapy', turnaround_days: 1 }, { payer_id: 2, plan_id: null, service: 'therapy', turnaround_days: 5, valid_days: 60 }, { payer_id: 2, service: 'dme', active: false }];
  const r = ruleFor(rules, '2', 'therapy');
  assert.deepEqual([r.turnaround_days, r.plan, ruleFor(rules, 2, 'dme'), ruleFor(rules.slice(0, 1), 2, 'therapy').plan], [5, false, null, true]);
  assert.deepEqual([decisionDue(r, T), decisionDue(null, T), decisionDue(r, '')], ['2027-01-06', '2027-01-04', '']);
  assert.deepEqual([usualEnd(r, '2026-12-05'), usualEnd(null, '2026-12-05')], ['2027-02-02', '']);
  // 5 working days and 5 spare days before Feb 2; no rule = 14 days; never before the start
  assert.deepEqual([renewBy(r, '2026-12-05', '2027-02-02'), renewBy(null, '2026-12-05', '2027-02-02'), renewBy(null, '2027-01-28', '2027-02-02')], ['2027-01-21', '2027-01-19', '2027-01-28']);
});

test('what needs action', () => {
  assert.deepEqual(keys(base), []);
  assert.deepEqual([keys({ ...base, starts_on: '2027-01-06' }), attention({ ...base, starts_on: T }, [], T)[0].tone], [['send'], 'bad']);
  assert.deepEqual([keys(sent), keys({ ...sent, decision_due: T }), keys({ ...sent, decision_due: '2026-12-29' }), keys({ ...sent, status: 'more_info' })], [[], [], ['decision'], ['info']]);
  assert.deepEqual([keys(ok), keys({ ...ok, renew_by: T }), keys({ ...ok, visits_used: 7 }), keys({ ...ok, visits_used: 8 }), keys({ ...ok, visits_used: 10 }), keys({ ...ok, visits_used: 11 })], [[], ['renew'], [], ['visits'], ['used'], ['over']]);
  assert.deepEqual([keys({ ...ok, ends_on: T }), keys({ ...ok, ends_on: '2026-12-29' }), keys({ ...ok, visits_approved: null, visits_used: 50 })], [[], ['ended'], []]);
  assert.deepEqual(keys({ ...ok, ends_on: '2026-12-29', visits_used: 11 }), ['over', 'ended']);      // visits over the limit always show
  assert.deepEqual([keys({ ...ok, active: false, ends_on: '2026-12-29' }), keys({ ...ok, status: 'ended', ends_on: '2026-12-29' })], [[], []]);
});

test('a renewal, or "no renewal needed", stops the reminders; a denied renewal starts them again', () => {
  const due = { ...ok, renew_by: T, visits_used: 9 };
  const child = { ...base, id: 2, previous_id: 1 };
  assert.deepEqual([keys(due), keys(due, [due, child]), keys({ ...due, no_renewal: true }), keys(due, [due, { ...child, status: 'denied' }])], [['renew', 'visits'], [], [], ['renew', 'visits']]);
  assert.deepEqual(keys({ ...due, visits_used: 12 }, [due, child]), ['over']);                       // unpaid visits still matter
  assert.deepEqual([attention({ ...due, ends_on: '2026-12-29' }, [due, child], T)[0].text, renewalOf(due, [child]).id], ['Ended, mark it finished', 2]);
  assert.deepEqual([canRenew(due, [due]), canRenew(due, [due, child]), canRenew(due, [due, { ...child, active: false }]), canRenew(sent, [sent])], [true, false, true, false]);
  const r = renewalFrom({ ...ok, service: 'hh_soc' });
  assert.deepEqual([r.service, r.kind, r.previous_id, r.starts_on, r.auth_number, r.status, checkAuth(r, T)], ['hh_recert', 'renewal', 1, '2027-02-03', '', 'to_send', '']);
});

test('lists', () => {
  const rows = [base, { ...sent, id: 2 }, { ...ok, id: 3 }, { ...ok, id: 4, ends_on: '2027-01-15' }, { ...ok, id: 5, status: 'ended' }];
  assert.deepEqual(['send', 'waiting', 'active', 'finished', 'action'].map(v => inView(rows, rows, v, T).map(a => a.id)), [[1], [2], [4, 3], [5], []]);
  assert.deepEqual(rows.map(viewOf), ['send', 'waiting', 'active', 'active', 'finished']);
});

test('names, Medicare numbers and SSNs are refused as an authorization number', () => {
  for (const bad of ['Jane Sample', '1EG4-TE5-MK73', '123-45-6789', 'SAMPLE']) assert.match(numberProblem(bad), /authorization number/);
  assert.equal(numberProblem('A-2026/118.4'), '');
});

test('checks before saving', () => {
  const p = (a, x) => checkAuth({ ...a, ...x }, T);
  assert.deepEqual([base, sent, ok, { ...ok, status: 'ended', decision: 'approved', end_reason: 'missed' }, { ...sent, status: 'withdrawn' }].map(a => checkAuth(a, T)), ['', '', '', '', '']);
  for (const [a, x, want] of [[base, { client_id: '' }, /client/], [base, { payer_id: null }, /payer/], [base, { service: '' }, /service/], [base, { starts_on: '' }, /start date/], [base, { visits_requested: 1.5 }, /whole number/],
    [base, { ends_on: '2027-01-01' }, /before the start/], [sent, { sent_on: '2026-12-31' }, /future/], [sent, { sent_method: '' }, /how it was sent/], [sent, { decision_due: '2026-11-01' }, /before it was sent/],
    [ok, { auth_number: '' }, /authorization number/], [ok, { ends_on: '' }, /end date/], [ok, { decided_on: '2026-11-30' }, /before the sent/], [ok, { visits_approved: 5 }, /Partly approved/], [ok, { visits_used: -1 }, /used/],
    [ok, { renew_by: '2027-02-03' }, /renewal date/], [ok, { status: 'ended' }, /how it ended/]]) assert.match(p(a, x), want);
  assert.equal(p(ok, { status: 'partial', visits_approved: 5 }), '');
  assert.equal(p(ok, { status: 'ended', decision: 'partial', visits_approved: 5, end_reason: 'renewed' }), '');
  assert.equal(p(ok, { status: 'ended', end_reason: 'renewed', cleared: true, auth_number: null, starts_on: null, ends_on: null, renew_by: null }), '');   // after the wipe
});

test('already approved when added: sent and decision dates may be unknown', () => {
  const known = { ...ok, sent_on: '', sent_method: '', decision_due: '', decided_on: '' };
  assert.equal(checkAuth(known, T), '');
  assert.deepEqual([cleanAuth(known).decided_on, cleanAuth(known).sent_on, undoStep(cleanAuth(known)).status], [null, null, 'to_send']);
  assert.match(checkAuth({ ...ok, decided_on: '' }, T), /decision date/);                              // it was sent from here, so the decision date is known
  assert.match(checkAuth({ ...known, sent_on: '2026-12-01' }, T), /how it was sent/);
  assert.match(checkAuth({ ...known, status: 'sent' }, T), /date it was sent/);
});

test('follow-ups', () => {
  const f = (a, all = [a]) => { const x = followupOf(a, all, T); return x && [x.due, x.field]; };
  assert.deepEqual([f(base), f(sent), f({ ...sent, status: 'more_info' }), f(ok), f({ ...ok, renew_by: null }), f({ ...ok, status: 'ended' }), f({ ...sent, active: false })],
    [['2027-02-01', undefined], ['2027-01-04', 'decision_due'], ['2027-01-04', 'decision_due'], ['2027-01-19', 'renew_by'], ['2027-02-02', undefined], null, null]);
  const child = { previous_id: 1, status: 'to_send', active: true };
  assert.deepEqual([f(ok, [child]), f({ ...ok, no_renewal: true }), f({ ...ok, ends_on: '2026-12-29' }, [child]), f(ok, [{ ...child, status: 'denied' }])], [null, null, ['2026-12-29', undefined], ['2027-01-19', 'renew_by']]);
});

test('saving keeps only what fits the status; undo goes back one step', () => {
  const c = cleanAuth({ ...ok, status: 'sent', patient_name: 'x' });
  assert.deepEqual([c.visits_approved, c.visits_used, c.renew_by, c.decided_on, c.decision, c.sent_on, 'patient_name' in c, 'id' in c], [null, 0, null, null, null, '2026-12-01', false, false]);
  assert.deepEqual([cleanAuth(ok).decision, cleanAuth({ ...ok, status: 'ended', decision: 'partial', end_reason: 'missed' }).decision, cleanAuth({ ...ok, status: 'denied' }).ends_on], ['approved', 'partial', '2027-02-02']);
  assert.deepEqual([undoStep(base), undoStep(sent).status, undoStep(ok).status, undoStep({ ...ok, status: 'ended', decision: 'partial' }).status, undoStep({ ...base, status: 'withdrawn' }).status, undoStep({ ...sent, status: 'withdrawn' }).status],
    [null, 'to_send', 'sent', 'partial', 'to_send', 'sent']);
});
