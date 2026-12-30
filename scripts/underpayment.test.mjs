// Underpayment check (roadmap 11.4) — run with `npm test`. ONLY MADE-UP REMITS AND RATES.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parse835 } from '../src/lib/era835.js';
import { checkPayment, groupRows, workItems, underpaymentResults } from '../src/lib/underpaymentCore.js';

const read = (body, sub = ':') => {
  const isa = `ISA*00*          *00*          *ZZ*TESTPAYER      *ZZ*TESTAGENCY     *261201*1200*^*00501*000000001*0*T*${sub}~`;
  const { payments: [p] } = parse835(`${isa}GS*HP*A*B*20261201*1200*1*X*005010X221A1~ST*835*1~BPR*I*0*C*ACH************20261201~N1*PR*SAMPLE PLAN~${body}SE*1*1~GE*1*1~IEA*1*1~`);
  return { ...p, payer_id: 2 };
};
let n = 0;
/** A line that adds up: billed, allowed, then what comes off the allowed amount. */
const svc = (code, billed, allowed, { units = 1, seq = 0, share = 0, date = '20261103', extra = '' } = {}) => {
  const f = x => x.toFixed(2), cut = billed - allowed;
  return `SVC*${code}*${f(billed)}*${f(allowed - seq - share)}**${units}~${date ? `DTM*472*${date}~` : ''}${cut ? `CAS*CO*45*${f(cut)}~` : ''}${seq ? `CAS*CO*253*${f(seq)}~` : ''}${share ? `CAS*PR*1*${f(share)}~` : ''}${extra}`;
};
const clp = (lines, { status = 1, paid = 1, no = `ICN${++n}` } = {}) => `CLP*A*${status}*500*${paid}*0*MB*${no}~${lines}`;
const rate = (code, amount, x = {}) => ({ client_id: 1, payer_id: 2, plan_id: null, code, modifier: '', rate_type: 'visit', amount, lesser_of: false, starts_on: '2026-01-01', ends_on: null, active: true, ...x });
const one = (line, rates, opts) => { const c = checkPayment(read(clp(line, opts)), rates, 1).claims[0]; return c && [c.result, c.short, c.rows[0].why]; };

test('short, matches, paid more', () => {
  const r = [rate('G0299', 107.88)];
  assert.deepEqual(one(svc('HC:G0299', 250, 100), r), ['short', 7.88, null]);
  assert.deepEqual(one(svc('HC:G0299', 250, 107.88), r), ['match', 0, null]);
  assert.deepEqual(one(svc('HC:G0299', 250, 120), r), ['over', 0, null]);
  assert.deepEqual(one(svc('HC:G0299', 250, 107), r), ['match', 0, null]);                 // under $1.00 on a claim
});

test('deductible and sequestration are not short', () => {
  const r = [rate('G0299', 107.88)];
  assert.deepEqual(one(svc('HC:G0299', 250, 107.88, { seq: 2.16 }), r), ['match', 0, null]);
  assert.deepEqual(one(svc('HC:G0299', 250, 107.88, { share: 107.88 }), r), ['match', 0, null]);
});

test('per visit: the 15-minute units of a G-code are one visit; other codes with several units are not guessed', () => {
  assert.deepEqual(one(svc('HC:G0151', 200, 94.05, { units: 4 }), [rate('G0151', 94.05)]), ['match', 0, null]);
  const t = [rate('T1502', 50)];
  assert.deepEqual(one(svc('HC:T1502', 400, 150, { units: 3 }), t), ['match', 0, null]);
  assert.deepEqual(one(svc('HC:T1502', 400, 50, { units: 3 }), t), ['unknown', 0, 'units']);
  assert.deepEqual(one(svc('HC:T1502', 400, 40, { units: 3 }), t), ['short', 10, null]);
});

test('per unit, percent, lower of billed', () => {
  assert.deepEqual(one(svc('HC:G0156', 200, 81.44, { units: 8 }), [rate('G0156', 10.18, { rate_type: 'unit' })]), ['match', 0, null]);
  assert.deepEqual(one(svc('HC:G0156', 200, 71.26, { units: 8 }), [rate('G0156', 10.18, { rate_type: 'unit' })]), ['short', 10.18, null]);
  assert.deepEqual(one(svc('HC:G0299', 200, 150), [rate('ALL', 80, { rate_type: 'percent' })]), ['short', 10, null]);
  assert.deepEqual(one(svc('HC:G0299', 90, 90), [rate('G0299', 100)]), ['unknown', 0, 'billed_low']);
  assert.deepEqual(one(svc('HC:G0299', 90, 90), [rate('G0299', 100, { lesser_of: true })]), ['match', 0, null]);
});

test('the best rate: modifier, then plain code, then revenue code, then all other services', () => {
  const r = [rate('G0299', 107.88), rate('G0299', 87.43, { modifier: 'UD' }), rate('0421', 60), rate('ALL', 50, { rate_type: 'percent' })];
  assert.deepEqual(one(svc('HC:G0299:UD', 250, 87.43), r), ['match', 0, null]);
  assert.deepEqual(one(svc('HC:G0299', 250, 87.43), r), ['short', 20.45, null]);
  assert.deepEqual(one(svc('NU:0421', 250, 60), r), ['match', 0, null]);
  assert.deepEqual(one(svc('HC:G0300', 250, 125), r), ['match', 0, null]);
});

test('dates: the rate on the day of service', () => {
  const r = [rate('G0299', 100, { ends_on: '2026-11-03' }), rate('G0299', 110, { starts_on: '2026-11-04' })];
  assert.equal(one(svc('HC:G0299', 250, 100), r)[0], 'match');
  assert.deepEqual(one(svc('HC:G0299', 250, 100, { date: '20261104' }), r), ['short', 10, null]);
  assert.deepEqual(one(svc('HC:G0299', 250, 100, { date: '20251231' }), r), ['unknown', 0, 'no_rate_date']);
  assert.deepEqual(one(svc('HC:G0299', 250, 100, { date: null }), r), ['unknown', 0, 'no_date']);
});

test('plans: the remit doesn’t name the plan, so only what is short for every plan counts', () => {
  const r = [rate('G0299', 100), rate('G0299', 80, { plan_id: 5 })];
  assert.equal(one(svc('HC:G0299', 250, 80), r)[0], 'match');
  assert.deepEqual(one(svc('HC:G0299', 250, 90), r), ['unknown', 0, 'several']);
  assert.deepEqual(one(svc('HC:G0299', 250, 70), r), ['short', 10, null]);
});

test('what can’t be checked, and what is left out', () => {
  const r = [rate('G0299', 100)];
  assert.equal(one(svc('HC:G0151', 250, 50), r)[2], 'no_rate');
  assert.equal(one(svc('HC:G0299', 250, 50), [rate('G0299', 100, { payer_id: 9 })])[2], 'no_rates');
  assert.equal(one('', r)[2], 'no_lines');
  assert.equal(one(`CAS*CO*45*10~${svc('HC:G0299', 250, 50)}`, r)[2], 'claim_level');
  assert.equal(one('SVC*HC:G0299*250*50**1~DTM*472*20261103~CAS*CO*45*10~', r)[2], 'unbalanced');
  assert.equal(one(`SVC*HP:4JC21*0*900*0023*30~${svc('HC:G0299', 250, 50)}`, r)[2], 'episode');
  assert.equal(checkPayment({ ...read(clp(svc('HC:G0299', 250, 50))), payer_id: null }, r, 1).claims[0].rows[0].why, 'no_payer');
  const p = read(clp(svc('HC:G0299', 250, 50), { status: 2 }) + clp(svc('HC:G0299', 250, 50), { status: 22 }) + clp(svc('HC:G0299', 250, 50), { status: 4 })
    + clp('SVC*HC:G0299*200*34.68**4~CAS*OA*23*165.32~') + clp('SVC*HC:G0299*250*0**1~CAS*CO*197*250~', { paid: 0 }));
  const k = checkPayment(p, r, 1);
  assert.deepEqual([k.claims.length, k.skipped], [0, { secondary: 2, other: 3 }]);
  assert.equal(checkPayment(p, [], 1).hasRates, false);
});

test('a payer that writes CO-279 as its price cut is still checked', () => {
  const line = 'SVC*NU:0421*400*177.79**1~DTM*472*20261103~CAS*CO*279*218.58**253*3.63~';
  assert.deepEqual(one(line, [rate('0421', 190)]), ['short', 8.58, null]);
});

test('saved rows hold no dates or claim numbers; totals add up', () => {
  const p = read(clp(svc('HC:G0299', 250, 90) + svc('HC:G0299', 250, 95) + svc('HC:G0151', 200, 50), { no: 'SECRETICN' }));
  const k = checkPayment(p, [rate('G0299', 100)], 1);
  const out = JSON.stringify(k);
  for (const s of ['SECRETICN', '2026-11-03', '20261103']) assert.ok(!out.includes(s), s);
  assert.deepEqual([k.short, k.counts.short, k.claims[0].rows.length], [15, 1, 2]);
  const [g] = groupRows([k, k], 'short');
  assert.deepEqual([g.claims, g.lines, g.expected, g.allowed, g.short], [2, 4, 400, 370, 30]);
});

test('worklist: underpaid claims, and one row for a claim that is also partly denied', () => {
  const both = `${svc('HC:G0299', 250, 90)}SVC*HC:G0151*30*0**1~CAS*CO*97*30~`;
  const p = read(clp(both, { no: 'T1' }) + clp(svc('HC:G0299', 250, 80), { no: 'T2' }) + clp(svc('HC:G0299', 250, 100), { no: 'T3' }));
  const k = [checkPayment(p, [rate('G0299', 100)], 1)];
  assert.deepEqual(workItems([p], k, 1, true).map(i => [i.claim_number, i.balance, i.denial_code, i.denial_date, i.dos_from]),
    [['T1', 40, 'CO-97 UNDERPAID', '2026-12-01', '2026-11-03'], ['T2', 20, 'UNDERPAID', '2026-12-01', '2026-11-03']]);
  assert.deepEqual(workItems([p], k, 1, false).map(i => [i.claim_number, i.balance]), [['T1', 30]]);
});

test('results: totals, groups, what was not checked, wrong uploads left out', () => {
  const file = (id, x = {}) => ({ id, client_id: 1, payer_id: 2, payer_name: 'P', paid_on: '2026-12-01', status: 'saved', active: true, ...x });
  const row = (file_id, claim_no, result, x = {}) => ({ file_id, claim_no, proc_code: 'G0299', rev_code: null, modifier: '', result, why: null, lines: 1, billed: '250', allowed: '100', expected: '107.88', short: result === 'short' ? '7.88' : '0', ...x });
  const files = [file(1), file(2, { client_id: 5, payer_id: null }), file(3, { active: false }), file(4, { status: 'failed' }), file(5, { paid_on: '2026-11-01' })];
  const checks = [row(1, 1, 'short', { lines: 2 }), row(1, 1, 'unknown', { proc_code: 'G0151', why: 'no_rate', allowed: '50', expected: null }), row(1, 2, 'match'), row(2, 1, 'short', { modifier: 'UD' }),
    row(3, 1, 'short'), row(4, 1, 'short'), row(5, 1, 'short')];
  const range = { from: '2026-12-01', to: '2026-12-31', payers: [{ id: 2, name: 'Payer Two' }], clients: [{ id: 1, name: 'One' }] };
  const r = underpaymentResults({ files, checks, appeals: null }, range);
  assert.deepEqual([r.total.short, r.total.short_claims, r.total.claims, r.total.all_claims, r.total.unknown_claims, r.total.lines], [15.76, 2, 3, 3, 1, 3]);
  assert.deepEqual(r.byPayer.map(x => [x.name, x.short]), [['Payer Two', 7.88], ['P', 7.88]]);
  assert.deepEqual(r.byCode.map(x => x.name), ['G0299', 'G0299 UD']);
  assert.deepEqual(r.unknown.map(x => [x.why, x.payer, x.service, x.claims]), [['no_rate', 'Payer Two', 'G0151', 1]]);
  assert.equal(r.recovery, null);
  assert.equal(underpaymentResults({ files, checks, appeals: null }, { ...range, clientId: 1 }).total.short, 7.88);
});

test('won back: only appeals that are about the underpayment alone', () => {
  const a = (x = {}) => ({ client_id: 1, payer_id: 2, denial_code: 'UNDERPAID', amount: '20', recovered: '15', status: 'won', decided_on: '2026-12-10', active: true, ...x });
  const appeals = [a(), a({ status: 'lost', recovered: null }), a({ decided_on: '2026-11-10' }), a({ status: 'sent', decided_on: null, recovered: null }), a({ denial_code: 'CO-97 UNDERPAID' }), a({ denial_code: 'CO-97' }), a({ status: 'withdrawn' })];
  const { recovery: r } = underpaymentResults({ files: [], checks: [], appeals }, { from: '2026-12-01', to: '2026-12-31' });
  assert.deepEqual(r, { recovered: 15, appealed: 40, decided: 2, waiting: { count: 1, amount: 20 }, mixed: 1 });
});
