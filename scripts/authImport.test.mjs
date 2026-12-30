// Authorization import rules (roadmap 11.6 Stage 2) — run with `npm test`. Every name, number and date is made up.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readAuthRow, planAuthImport } from '../src/lib/authImportCore.js';

const T = '2026-12-30';
const toDate = s => { const m = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/); return m ? `${m[3]}-${m[1].padStart(2, '0')}-${m[2].padStart(2, '0')}` : null; };
const look = {
  today: T, toDate, user: { emp_id: 'ME' }, people: [{ emp_id: 'E1', name: 'Pat Made-Up' }, { emp_id: 'E2', name: 'Sam Made-Up' }],
  clients: [{ id: 1, name: 'Sunrise HH' }, { id: 2, name: 'Closed HH', active: false }], payers: [{ id: 5, name: 'Sample Plan', aliases: ['SP'] }],
  rules: [{ payer_id: 5, plan_id: null, service: 'therapy', turnaround_days: 5, valid_days: 60 }],
};
const raw = { client: 'sunrise hh', payer: 'SP', service: 'PT', auth_number: 'A100', starts_on: '12/05/2026', ends_on: '02/02/2027', visits_approved: '10' };
const read = x => readAuthRow({ ...raw, ...x }, look);
const row = (x, rowNum = 2) => ({ rowNum, label: 'row', ...read(x) });

test('a typical row: approved, with the renewal date from the payer rule', () => {
  const { values: v } = read({ visits_used: '3' });
  assert.deepEqual([v.client_id, v.payer_id, v.service, v.status, v.decision, v.visits_used, v.used_on, v.renew_by, v.owner_emp_id, v.sent_on, v.decided_on], [1, 5, 'therapy', 'approved', 'approved', 3, T, '2027-01-21', 'ME', null, null]);
  assert.deepEqual(['20', '10'].map(n => read({ visits_requested: n }).values.status), ['partial', 'approved']);
});

test('waiting and to send, owner by name or ID', () => {
  const s = read({ status: 'Pending', auth_number: '', ends_on: '', visits_approved: '', sent_on: '12/28/2026', sent_method: 'fax', owner: 'pat made-up' }).values;
  assert.deepEqual([s.status, s.decision_due, s.owner_emp_id, s.visits_approved], ['sent', '2027-01-04', 'E1', null]);
  assert.deepEqual([read({ auth_number: '', ends_on: '', owner: 'e2' }).values.status, read({ service: 'recert' }).values.kind], ['to_send', 'renewal']);
});

test('bad rows say why, without repeating what was in the number column', () => {
  const why = x => read(x).why;
  for (const [x, want] of [[{ client: '' }, /Missing client/], [{ client: 'Closed HH' }, /isn’t in Helix Hub/], [{ payer: 'Nope' }, /isn’t in Helix Hub/], [{ service: 'zzz' }, /Unknown service/], [{ starts_on: 'soon' }, /Start date isn’t a date/],
    [{ starts_on: '13/40/2026' }, /isn’t a date/], [{ starts_on: '' }, /start date/], [{ visits_used: '3.5' }, /whole number/], [{ status: 'expired' }, /finished/], [{ status: 'huh' }, /Unknown status/], [{ ends_on: '12/29/2026' }, /already ended/],
    [{ owner: 'Nobody' }, /owner/], [{ auth_number: '1.23457E+11' }, /Excel shortened/], [{ status: 'pending' }, /date it was sent/], [{ sent_method: 'pigeon' }, /Sent by/]]) assert.match(why(x), want);
  const name = why({ auth_number: 'Jane Sample' });
  assert.match(name, /authorization number/);
  assert.equal(name.includes('Jane'), false);
});

test('already there: skipped, filled in, or overwritten', () => {
  const cur = { id: 7, client_id: 1, payer_id: 5, service: 'therapy', auth_number: 'a100', status: 'approved', active: true, starts_on: '2026-12-05', ends_on: '2027-02-02', renew_by: '2027-01-10', visits_approved: 10, visits_used: 2, used_on: '2026-12-20', owner_emp_id: 'E1' };
  const plan = (rows, o = {}) => planAuthImport(rows, [cur], { today: T, ...o });
  const counts = p => [p.adds, p.updates, p.dups, p.errors].map(x => x.length);
  assert.deepEqual([counts(plan([row({})])), counts(plan([row({ visits_used: '6' })]))], [[0, 0, 1, 0], [0, 0, 1, 0]]);
  const p = plan([row({ visits_used: '6' })], { overwrite: true });
  assert.deepEqual([counts(p), p.updates[0].patch, p.updates[0].changes, p.updates[0].next.renew_by], [[0, 1, 0, 0], { visits_used: 6, used_on: T }, 'visits used', '2027-01-10']);   // its own renewal date stays
  assert.deepEqual(plan([row({ visits_requested: '20' })]).updates[0].next.status, 'partial');
  assert.match(plan([row({ visits_used: '6' })], { overwrite: true, mayChange: () => false }).errors[0].why, /another team/);
  assert.deepEqual(counts(plan([row({ starts_on: '02/03/2027', ends_on: '04/01/2027' })])), [1, 0, 0, 0]);                 // same number, next period
  assert.deepEqual(counts(planAuthImport([row({}), row({}, 3)], [], { today: T })), [1, 0, 1, 0]);
  assert.deepEqual(counts(planAuthImport([row({})], [{ ...cur, status: 'ended' }], { today: T, overwrite: true })), [0, 0, 1, 0]);
  assert.deepEqual(counts(planAuthImport([row({})], [{ ...cur, active: false }], { today: T })), [1, 0, 0, 0]);
});

test('without a number, two patients can look the same: only as many are skipped as are there', () => {
  const r = n => row({ auth_number: '', ends_on: '', visits_approved: '' }, n);
  const there = { id: 9, client_id: 1, payer_id: 5, service: 'therapy', auth_number: null, starts_on: '2026-12-05', status: 'to_send', active: true };
  const p = planAuthImport([r(2), r(3)], [there], { today: T });
  assert.deepEqual([p.adds.map(x => x.rowNum), p.dups.map(x => x.rowNum)], [[3], [2]]);
});
