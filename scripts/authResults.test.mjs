// Authorization results (roadmap 11.6 Stage 3) — run with `npm test`. Every number and date is made up.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { authResults, decisionOf, missedOn, workdaysBetween } from '../src/lib/authResultsCore.js';

const T = '2026-12-30';                                   // a Wednesday
const view = { from: '2026-12-01', to: T, today: T, payers: [{ id: 5, name: 'Plan A' }, { id: 6, name: 'Plan B' }], clients: [{ id: 1, name: 'Sunrise' }, { id: 2, name: 'Closed HH', active: false }] };
let id = 0;
const auth = x => ({ id: ++id, client_id: 1, payer_id: 5, active: true, status: 'approved', sent_on: '2026-12-01', decided_on: '2026-12-03', visits_requested: 10, visits_approved: 10, ends_on: '2027-02-02', ...x });

test('working days', () => {
  assert.deepEqual([workdaysBetween('2026-12-04', '2026-12-07'), workdaysBetween(T, T), workdaysBetween('2026-12-01', '2026-12-08'), workdaysBetween('2026-12-04', '2026-12-05')], [1, 0, 5, 0]);
});

test('approval rate, days and visits', () => {
  const { total: t, byPayer } = authResults([auth(), auth({ status: 'partial', visits_approved: 5, decided_on: '2026-12-08' }), auth({ status: 'denied', visits_approved: null, payer_id: 6 }),
    auth({ status: 'ended', decision: 'partial', end_reason: 'renewed', visits_approved: null }), auth({ status: 'withdrawn', decided_on: null }), auth({ decided_on: '2026-11-30' }), auth({ active: false })], view);
  assert.deepEqual([t.decided, t.approved, t.partial, t.denied, t.rate, t.asked, t.got, t.share, t.days], [4, 1, 2, 1, 0.75, 30, 15, 0.5, (2 + 5 + 2 + 2) / 4]);   // no visit limit: not in the visits
  assert.deepEqual(byPayer.map(r => [r.name, r.decided, r.rate]), [['Plan A', 3, 1], ['Plan B', 1, 0]]);
});

test('unknown dates are left out, not guessed', () => {
  const r = authResults([auth({ sent_on: null, decided_on: null }), auth({ sent_on: null }), auth({ status: 'sent', decided_on: null })], view);
  assert.deepEqual([r.total.decided, r.total.days, r.noDate, r.waiting], [1, null, 1, 1]);
  assert.deepEqual([authResults([], view).total.rate, authResults([], view).total.share], [null, null]);
});

test('ended without a renewal', () => {
  const gone = auth({ ends_on: '2026-12-29' });
  const on = (a, all = [a]) => missedOn(a, all, T);
  assert.deepEqual([on(gone), on({ ...gone, ends_on: T }), on({ ...gone, no_renewal: true }), on(gone, [gone, { previous_id: gone.id, status: 'to_send', active: true }]), on(gone, [gone, { previous_id: gone.id, status: 'denied', active: true }])],
    ['2026-12-29', null, null, null, '2026-12-29']);
  const ended = auth({ status: 'ended', end_reason: 'missed', ends_on: '2026-12-10', closed_at: '2026-12-15T17:00:00Z' });
  assert.deepEqual([on(ended), on({ ...ended, ends_on: null }), on({ ...ended, end_reason: 'renewed' })], ['2026-12-10', '2026-12-15', null]);
  // counted by end date, whenever it was decided; a closed client's open ones are left out
  const r = authResults([{ ...gone, decided_on: '2026-10-01' }, ended, auth({ client_id: 2, ends_on: '2026-12-20' }), auth({ ends_on: '2026-11-20' })], view);
  assert.deepEqual([r.total.missed, r.missed.map(m => m.on), r.byClient.find(c => c.key === 1).missed], [2, ['2026-12-29', '2026-12-10'], 2]);
});

test('filters, and renewals under another payer still count as renewed', () => {
  const a = auth({ ends_on: '2026-12-20' }), b = auth({ payer_id: 6, previous_id: a.id, status: 'sent', decided_on: null });
  const r = authResults([a, b], { ...view, payerId: 5 });
  assert.deepEqual([r.total.missed, r.waiting, r.byPayer.length, authResults([a, b], { ...view, payerId: 6 }).waiting], [0, 0, 1, 1]);
  assert.deepEqual([decisionOf({ status: 'ended' }), decisionOf({ status: 'to_send' })], ['approved', null]);
});
