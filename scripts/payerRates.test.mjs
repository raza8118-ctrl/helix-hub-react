// Contract rate rules (roadmap 11.4) — run with `npm test`. Every rate is made up.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cleanRate, cleanCode, cleanModifier, toAmount, rateProblem, planRate, editProblem, planImport, rateState, rateText, realDate, endedBy } from '../src/lib/payerRatesCore.js';
import { handoverSheets } from '../src/lib/clientHandoverCore.js';

const base = { client_id: 1, payer_id: 2, plan_id: null, code: 'G0299', modifier: '', rate_type: 'visit', amount: 100, lesser_of: false, starts_on: '2026-01-01', ends_on: null, notes: null };
const r = (id, x = {}) => ({ id, active: true, ...base, ...x });
const v = (x = {}) => cleanRate({ ...base, ...x });

test('typed values are cleaned', () => {
  assert.equal(cleanCode(' g0299 '), 'G0299');
  assert.equal(cleanCode('421'), '0421');                 // Excel drops the zero
  assert.equal(cleanModifier('kx, gp GP'), 'GP KX');
  assert.deepEqual(['$1,085.50', '80%', '.5', '', 'abc', '-5', '1.2.3'].map(toAmount), [1085.5, 80, 0.5, null, null, null, null]);
  assert.equal(realDate('2027-02-29'), false);
  assert.equal(cleanRate({ ...base, rate_type: 'percent', lesser_of: true }).lesser_of, false);
  assert.equal(rateText(r(1, { amount: '32.1250', rate_type: 'unit' })), '$32.125 per unit');
});

test('what can’t be saved', () => {
  assert.equal(rateProblem(v()), '');
  for (const [x, re] of [[{ client_id: '' }, /client/], [{ payer_id: null }, /payer/], [{ code: 'G02' }, /service code/], [{ modifier: 'GPX' }, /Modifiers/], [{ rate_type: '' }, /how the rate/],
    [{ amount: 0 }, /above 0/], [{ amount: 'x' }, /above 0/], [{ rate_type: 'percent', amount: 0.8 }, /between 1 and 100/], [{ rate_type: 'percent', amount: 120 }, /between 1 and 100/],
    [{ code: 'ALL' }, /only works with %/], [{ starts_on: '2026-02-30' }, /starts/], [{ ends_on: '2025-12-31' }, /before the start/]]) assert.match(rateProblem(v(x)), re);
  assert.equal(rateProblem(v({ code: 'ALL', rate_type: 'percent', amount: 80 })), '');
});

test('a new rate ends the running one, across a leap day', () => {
  const p = planRate([r(1)], v({ amount: 110, starts_on: '2028-03-01' }));
  assert.deepEqual([p.ends.rate.id, p.ends.ends_on, p.values.ends_on], [1, '2028-02-29', null]);
  assert.equal(planRate([r(1, { ends_on: '2026-06-30' })], v({ starts_on: '2026-07-01' })).ends, null);        // already ended
  for (const x of [{ client_id: 9 }, { payer_id: 9 }, { plan_id: 3 }, { code: 'G0300' }, { modifier: 'GP' }, { active: false }]) assert.equal(planRate([r(1, x)], v({ starts_on: '2026-07-01' })).ends, null);
});

test('a rate before a later one stops in time; clashes are refused', () => {
  const later = r(2, { starts_on: '2027-01-01', amount: 120 });
  assert.equal(planRate([later], v()).values.ends_on, '2026-12-31');
  assert.match(planRate([later], v({ ends_on: '2027-01-01' })).problem, /Another rate starts/);
  assert.match(planRate([r(1)], v({ amount: 5 })).problem, /already starts/);
  const gap = planRate([r(1)], v({ starts_on: '2026-07-01', ends_on: '2026-07-31' }));
  assert.ok(gap.notes.some(n => /no rate/.test(n)));
  assert.match(editProblem([r(1, { ends_on: '2026-12-31' }), later], r(1), 1), /overlap/);
  assert.equal(editProblem([r(1), later], r(1, { ends_on: '2026-12-31' }), 1), '');
});

test('turning a rate off: the one it ended is found', () => {
  const old = r(1, { ends_on: '2026-06-30' }), cur = r(2, { starts_on: '2026-07-01' });
  assert.equal(endedBy([old, cur], cur)?.id, 1);
  assert.equal(endedBy([r(1, { ends_on: '2026-05-31' }), cur], cur), null);
  assert.equal(endedBy([r(1, { ends_on: '2026-06-30', code: 'G0300' }), cur], cur), null);
});

test('import: order in the file doesn’t matter, nothing overlaps', () => {
  const rows = [{ rowNum: 3, label: 'c', values: v({ amount: 130, starts_on: '2028-01-01' }) }, { rowNum: 2, label: 'b', values: v({ amount: 120, starts_on: '2027-01-01' }) }, { rowNum: 4, label: 'd', values: v({ amount: 9, starts_on: '2028-01-01' }) }];
  const p = planImport([r(1)], rows);
  assert.deepEqual(p.ends, [{ id: 1, from: null, ends_on: '2026-12-31', by: 2 }]);
  assert.deepEqual(p.adds.map(a => [a.rowNum, a.values.starts_on, a.values.ends_on]), [[2, '2027-01-01', '2027-12-31'], [3, '2028-01-01', null]]);
  assert.match(p.dups[0].why, /earlier in this file/);
  assert.ok(p.adds.every(a => !('fresh' in a.values) && !('active' in a.values)));
});

test('import: a different amount on the same start date needs overwrite', () => {
  const rows = [{ rowNum: 2, label: 'a', values: v({ amount: 105 }) }];
  assert.match(planImport([r(1, { amount: '100' })], rows).dups[0].why, /different rate/);
  const u = planImport([r(1, { amount: '100' })], rows, { overwrite: true }).updates;
  assert.deepEqual([u[0].patch, u[0].changes], [{ amount: 105 }, '$100.00 per visit → $105.00 per visit']);
  assert.match(planImport([r(1, { amount: '105.00' })], rows).dups[0].why, /same/);
});

test('status, and the handover sheet', () => {
  assert.deepEqual([r(1), r(1, { starts_on: '2027-01-01' }), r(1, { ends_on: '2026-06-29' }), r(1, { ends_on: '2026-06-30' }), r(1, { active: false })].map(x => rateState(x, '2026-06-30')), ['current', 'future', 'ended', 'current', 'off']);
  const none = Object.fromEntries(['worklistItems', 'followups', 'queries', 'handoverItems', 'escalations', 'appeals', 'adrs', 'overpayments', 'rtps', 'remits', 'remitCodes', 'providers', 'enrollments', 'expirables', 'sops', 'sopMedia', 'sopDocuments', 'denialSteps', 'limits', 'portals', 'authorizations'].map(k => [k, []]));
  const s = handoverSheets({ ...none, rates: [r(1, { plan_id: 5, amount: '85.5' })] }, { payers: { 2: 'Sample Plan' }, plans: { 5: 'Gold' }, codes: {}, software: {} }, { medicare: {} }).find(x => x.name === 'Contract rates');
  assert.deepEqual([s.rows[0].Payer, s.rows[0].Plan, s.rows[0].Rate, s.rows[0]['How it is paid']], ['Sample Plan', 'Gold', 85.5, 'Per visit']);
});
