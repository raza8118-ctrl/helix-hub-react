// Appeal Tracker rules (roadmap 11.2) — run with `npm test`. Every claim number and amount is made up.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  sendBy, nextDate, inView, claimProblem, readCodes, checkAppeal, cleanAppeal, undoStep, canGoNextLevel, nextLevel, visibleTo, plusDays, viewOf, fromWorklist, fromBuilder, appealResults,
} from '../src/lib/appealTrackerCore.js';

const T = '2026-12-28';
const base = { client_id: 1, payer_id: 2, claim_number: 'TEST001', denial_code: 'CO-197', level: 'first', amount: '500', denial_date: '2026-12-01', send_by: '2027-03-01', status: 'to_send', owner_emp_id: 'E1' };
const sent = { ...base, status: 'sent', sent_on: '2026-12-10', sent_method: 'fax', decision_due: '2027-01-09' };
const AFL = { limit_type: 'AFL', level: 1, days: 90, measured_from: 'Denial / EOB date', plan_id: null };

test('send-by date from the payer limits', () => {
  assert.deepEqual(sendBy([AFL], 'first', '2026-12-01'), { date: '2027-03-01', days: 90, client: false, assumed: false, plan: false });
  assert.equal(sendBy([{ ...AFL, level: null }], 'first', '2026-12-01').date, '2027-03-01');
  assert.equal(sendBy([AFL], 'second', '2026-12-01').problem, 'none');                       // a level 1 limit is not used for level 2
  assert.equal(sendBy([{ ...AFL, level: 2, days: 60 }, AFL], 'second', '2026-12-01').days, 60);
  assert.equal(sendBy([{ ...AFL, limit_type: 'RECON', level: 2 }], 'recon', '2026-12-01').days, 90);
  assert.equal(sendBy([{ ...AFL, limit_type: 'TFL' }], 'first', '2026-12-01').problem, 'none');
  assert.equal(sendBy([{ ...AFL, measured_from: 'Date of service' }], 'first', '2026-12-01').problem, 'other_start');
  assert.equal(sendBy([{ ...AFL, measured_from: 'Other' }], 'first', '2026-12-01').assumed, true);
  assert.deepEqual(sendBy([{ ...AFL, plan_id: 9, days: 30 }, { ...AFL, isOverride: true }], 'first', '2026-12-01').client, true);
  assert.equal(sendBy([AFL], 'first', ''), null);
  assert.equal(plusDays('2028-02-28', 1), '2028-02-29');
});

test('claim number and codes keep patient details out', () => {
  for (const ok of ['', 'TEST001', '2026-12.A/7', '0012345']) assert.equal(claimProblem(ok), '', ok);
  for (const bad of ['JANE DOE', 'DOE', '1EG4-TE5-MK73', '1EG4TE5MK73', '123-45-6789', 'T1 born 1940']) assert.notEqual(claimProblem(bad), '', bad);
  assert.equal(readCodes('co197, n290 CO-197').text, 'CO-197 N290');
  assert.equal(readCodes('b7 ma01 16').text, 'B7 MA01 16');
  assert.equal(readCodes('').text, null);
  assert.ok(readCodes('Jane').problem);
});

test('checks before saving', () => {
  assert.equal(checkAppeal(base, T), '');
  assert.equal(checkAppeal(sent, T), '');
  const bad = [
    { ...base, client_id: '' }, { ...base, payer_id: null }, { ...base, claim_number: '' }, { ...base, amount: '0' }, { ...base, amount: '-5' },
    { ...base, denial_date: '2027-01-01' }, { ...base, send_by: '2026-11-01' }, { ...sent, sent_on: '2026-11-30' }, { ...sent, sent_on: '2026-12-29' },
    { ...sent, sent_method: '' }, { ...sent, decision_due: '2026-12-09' }, { ...sent, status: 'won', decided_on: '2026-12-20', recovered: '' },
    { ...sent, status: 'won', decided_on: '2026-12-05', recovered: 500 }, { ...sent, status: 'partial', decided_on: '2026-12-20', recovered: 500 },
    { ...sent, status: 'lost', decided_on: '' },
  ];
  bad.forEach((a, i) => assert.notEqual(checkAppeal(a, T), '', `case ${i}`));
  assert.equal(checkAppeal({ ...sent, status: 'won', decided_on: '2026-12-20', recovered: 510 }, T), '');   // interest can make it more
  assert.equal(checkAppeal({ ...base, status: 'withdrawn' }, T), '');
  assert.equal(checkAppeal({ ...sent, claim_number: null, cleared: true, status: 'lost', decided_on: '2026-12-20' }, T), '');
});

test('only what belongs to the status is saved', () => {
  const c = cleanAppeal({ ...sent, status: 'to_send', decided_on: '2026-12-20', recovered: 5, patient_name: 'X', id: 9 });
  assert.deepEqual([c.sent_on, c.decision_due, c.decided_on, c.recovered], [null, null, null, null]);
  assert.ok(!('patient_name' in c) && !('id' in c));
  assert.equal(cleanAppeal({ ...sent, status: 'lost', decided_on: '2026-12-20', recovered: 99 }).recovered, 0);
  assert.equal(cleanAppeal({ ...sent, status: 'withdrawn' }).sent_on, '2026-12-10');
});

test('views, order and overdue', () => {
  const rows = [
    { ...base, id: 1, send_by: '2027-01-05' }, { ...base, id: 2, send_by: '2026-12-20' }, { ...base, id: 3, send_by: null },
    { ...sent, id: 4 }, { ...sent, id: 5, status: 'received', decision_due: '2026-12-27' }, { ...sent, id: 6, status: 'lost', decision_due: '2026-12-01' },
  ];
  const ids = v => inView(rows, v, T).map(a => a.id);
  assert.deepEqual([ids('send'), ids('waiting'), ids('overdue'), ids('finished')], [[2, 1, 3], [5, 4], [2, 5], [6]]);
  assert.equal(nextDate(rows[5]), null);
  assert.deepEqual(inView([{ ...base, id: 7, send_by: T }], 'overdue', T), []);      // due today is not late yet
});

test('undo and next level', () => {
  const lost = { ...sent, id: 8, status: 'partial', decided_on: '2026-12-20', recovered: 120.5 };
  assert.deepEqual([undoStep(lost).status, undoStep(lost).recovered], ['sent', null]);
  assert.equal(undoStep({ ...base, status: 'withdrawn' }).status, 'to_send');
  assert.equal(undoStep(sent).sent_on, null);
  assert.equal(undoStep(base), null);
  const n = nextLevel(lost);
  assert.deepEqual([n.amount, n.denial_date, n.previous_id, n.level, n.status], [379.5, '2026-12-20', 8, 'second', 'to_send']);
  assert.equal(canGoNextLevel(lost, [lost]), true);
  assert.equal(canGoNextLevel(lost, [lost, { previous_id: 8, active: true }]), false);
  assert.equal(canGoNextLevel(lost, [lost, { previous_id: 8, active: false }]), true);
  assert.equal(canGoNextLevel({ ...lost, status: 'won' }, []), false);
});

test('track this appeal: only what is allowed is carried over', () => {
  const w = fromWorklist({ id: 9, client_id: 1, payer_id: 2, payer_name: 'P', claim_number: 'T1', denial_code: 'CO-50 N290', balance: 900, denial_date: '2026-12-16', dos_from: '2026-11-03', dos_to: '2026-11-04' });
  assert.deepEqual(w, { client_id: 1, payer_id: 2, payer_name: null, claim_number: 'T1', denial_code: 'CO-50 N290', amount: 900, denial_date: '2026-12-16', worklist_item_id: 9 });
  assert.deepEqual([fromWorklist({ id: 1, payer_name: 'X', balance: 0, denial_code: 'see notes' })].map(x => [x.payer_name, x.amount, x.denial_code, x.claim_number]), [['X', '', '', '']]);
  const form = { client_id: '1', payer_id: '2', claim_number: ' T2 ', codes: 'co197', level: 'recon', denial_date: '2026-12-01', patient_name: 'FAKE NAME', member_id: 'FAKEID', patient_dob: '1940-01-01', dos_from: '2026-11-03', disagree: 'FAKE TEXT' };
  assert.deepEqual(fromBuilder(form), { client_id: 1, payer_id: 2, claim_number: 'T2', denial_code: 'CO-197', level: 'recon', denial_date: '2026-12-01' });
  assert.equal(fromBuilder({ ...form, level: 'corrected' }), null);
  assert.deepEqual([viewOf(base), viewOf(sent), viewOf({ status: 'won' })], ['send', 'waiting', 'finished']);
});

test('appeal results: win rate, dollars, days and groups', () => {
  const d = { ...sent, decided_on: '2026-12-20', active: true };                       // sent 2026-12-10 → 10 days
  const rows = [
    { ...d, id: 1, status: 'won', amount: 500.1, recovered: 500.1 },
    { ...d, id: 2, status: 'partial', amount: 300.2, recovered: 100.1, level: 'second', denial_code: 'CO-50 N290', decided_on: '2026-12-30' },
    { ...d, id: 3, status: 'lost', amount: 200, recovered: 0, payer_id: null, payer_name: 'Other', client_id: 5, denial_code: null },
    { ...d, id: 4, status: 'lost', amount: 999, decided_on: '2026-11-30' },             // before the range
    { ...d, id: 5, status: 'won', amount: 999, recovered: 999, active: false },         // mistake
    { ...d, id: 6, status: 'withdrawn', amount: 999, decided_on: null, closed_at: '2026-12-15T10:00:00Z' },
    { ...sent, id: 7, amount: 40, sent_on: '2026-01-01' }, { ...sent, id: 8, status: 'received', amount: 2.5 }, { ...base, id: 9 },
  ];
  const o = { from: '2026-12-01', to: '2026-12-31', payers: [{ id: 2, name: 'Sample Plan' }], clients: [{ id: 1, name: 'Demo' }] };
  const r = appealResults(rows, o);
  assert.deepEqual([r.total.decided, r.total.won, r.total.partial, r.total.lost], [3, 1, 1, 1]);
  assert.deepEqual([r.total.rate.toFixed(4), r.total.appealed, r.total.recovered, r.total.days.toFixed(2)], ['0.6667', 1000.3, 600.2, '13.33']);
  assert.deepEqual([r.withdrawn, r.waiting], [1, { count: 2, amount: 42.5 }]);
  assert.deepEqual(r.byPayer.map(x => [x.name, x.decided, x.rate]), [['Sample Plan', 2, 1], ['Other', 1, 0]]);
  assert.deepEqual(r.byCode.map(x => x.name), ['CO-197', 'CO-50', 'No code']);
  assert.deepEqual(r.byLevel.map(x => [x.name, x.decided]), [['First-level appeal', 2], ['Second-level appeal', 1]]);
  assert.deepEqual([appealResults(rows, { ...o, clientId: 5 }).total.decided, appealResults(rows, { ...o, payerId: 2 }).total.decided], [1, 2]);
  // Withdrawn just before midnight / just after midnight local time, on the last and first day of the range
  const wd = (...t) => appealResults([{ ...rows[5], closed_at: new Date(...t).toISOString() }], o).withdrawn;
  assert.deepEqual([wd(2026, 11, 31, 23, 30), wd(2026, 11, 1, 0, 30), wd(2027, 0, 1, 0, 30), wd(2026, 10, 30, 23, 30)], [1, 1, 0, 0]);
  const none = appealResults([], o);
  assert.deepEqual([none.total.rate, none.total.days, none.byLevel], [null, null, []]);
});

test('who sees what', () => {
  const people = [{ emp_id: 'S', team: 'AR' }, { emp_id: 'E1', team: 'AR' }, { emp_id: 'E2', team: 'Auth' }, { emp_id: 'E3', team: 'Auth', supervisor_ids: ['S'] }];
  const rows = ['E1', 'E2', 'E3', 'S'].map((o, i) => ({ id: i, owner_emp_id: o, created_by: o }));
  const see = (user, m) => visibleTo(rows, user, people, m).map(a => a.owner_emp_id);
  assert.deepEqual(see({ emp_id: 'E1', role: 'employee', team: 'AR' }, false), ['E1']);
  assert.deepEqual(see({ emp_id: 'S', role: 'supervisor', team: 'AR' }, true), ['E1', 'E3', 'S']);
  assert.deepEqual(see({ emp_id: 'S', role: 'supervisor' }, true), ['E3', 'S']);
  assert.equal(see({ emp_id: 'M', role: 'manager' }, true).length, 4);
});
