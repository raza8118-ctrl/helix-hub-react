// PDF EOB reader (roadmap 11.5) — run with `npm test`. ONLY MADE-UP EOBs (scripts/sample-eob.mjs).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { eobTo835 } from '../src/lib/eobPdfCore.js';
import { parse835 } from '../src/lib/era835.js';
import { samplePages } from './sample-eob.mjs';

const paid = { proc: 'G0299', units: 4, billed: 250, allowed: 107.88, adj: [['CO-45', 142.12], ['CO-253', 2.16]], paid: 105.72 };
const claims = [
  { icn: 'PDF001', moa: 'MA15', lines: [paid, { proc: 'G0151', mods: 'GP KX', units: 3, billed: 200, allowed: 94.05, deduct: 20, coins: 5, adj: [['CO-45', 105.95]], paid: 69.05 }] },
  { icn: 'PDF002', status: 4, lines: [{ proc: 'G0299', billed: 250, allowed: 0, adj: [['CO-197', 250]], paid: 0, rem: 'N290' }] },
  { icn: 'PDF003', status: 2, lines: [{ proc: 'G0151', billed: 200, allowed: 200, adj: [['OA-23', 165.32]], paid: 34.68 }] },
  { icn: 'PDF004', status: 22, lines: [{ proc: '0431', units: -1, billed: -400, allowed: -182.66, adj: [['CO-45', -217.34]], paid: -182.66 }] },
];
const read = options => { const r = eobTo835(samplePages(options)); return r.error ? r : { ...r, ...parse835(r.text) }; };

test('reads payment, claims, lines and codes; everything balances', () => {
  const { payments: [p], error } = read({ claims, plb: [['FB', 10], ['L6', -1.5]] });
  assert.equal(error, undefined);
  assert.deepEqual([p.payer_name, p.payee_name, p.trace, p.method, p.paid_on, p.payment_total, p.provider_adj, p.balanced], ['SAMPLE HEALTH PLAN, INC', 'SAMPLE INDEPENDENT HH', '900001', 'CHK', '2026-12-15', 18.29, 8.5, true]);
  assert.deepEqual(p.claims.map(c => [c.outcome, c.billed, c.paid, c.denied, c.allowed]), [['paid', 450, 174.77, 0, 201.93], ['denied', 250, 0, 250, 0], ['paid', 200, 34.68, 0, 200], ['reversal', -400, -182.66, 0, -182.66]]);
  const [a, b] = p.service[0].lines;
  assert.deepEqual([a.proc, a.units, a.allowed, a.date], ['G0299', 4, 107.88, '2026-11-10']);
  assert.deepEqual([b.mods, b.allowed], [['GP', 'KX'], 94.05]);                     // the deductible and coinsurance columns count
  assert.deepEqual(p.claims[1].adjustments[0].remarks, ['N290']);
  assert.equal(p.service[3].lines[0].rev, '0431');
  assert.deepEqual(p.denied_claims, [{ claim_no: 2, claim_number: 'PDF002', dos_from: '2026-11-10', dos_to: '2026-11-10' }]);
});

test('no names, member IDs, account numbers or references are picked out', () => {
  const { text } = eobTo835(samplePages({ claims, plb: [['WO', 5]] }));
  for (const s of ['ZZFAKE', 'NAMEY', 'ZZOTHER', 'FAKEID', 'FAKEACCT', 'FAKEREF', '5555', 'SAMPLETOWN', '1999999984', '999999999']) assert.ok(!text.includes(s), s);
});

test('a claim that runs onto the next page, whatever the page length', () => {
  const whole = read({ claims }).text;
  for (const perPage of [4, 5, 6, 7, 9, 13]) assert.equal(read({ claims, perPage }).text, whole, `${perPage} rows`);
});

test('PR-1 / PR-2 among the codes are not counted twice', () => {
  const line = { proc: 'G0299', billed: 250, allowed: 100, deduct: 100, adj: [['CO-45', 150], ['PR-1', 100]], paid: 0 };
  assert.deepEqual(read({ claims: [{ icn: 'A1', lines: [line] }] }).payments[0].claims[0].adjustments.map(a => [a.reason_code, a.amount]), [['45', 150], ['1', 100]]);
});

test('service dates across the new year; a span keeps both dates', () => {
  const at = (from, to) => read({ claims: [{ icn: 'A1', lines: [{ ...paid, from, to }] }] }).payments?.[0].service[0];
  assert.deepEqual([at('1230', '010227').dos_from, at('1230', '010227').dos_to], ['2026-12-30', '2027-01-02']);
  assert.match(read({ claims: [{ icn: 'A1', lines: [{ ...paid, from: '0230', to: '023026' }] }] }).error, /could not be read/);
});

test('an episode code is kept as an episode', () => {
  const p = read({ claims: [{ icn: 'A1', lines: [{ proc: '4JC21', units: 30, billed: 0, allowed: 0, paid: 0 }, paid] }] }).payments[0];
  assert.deepEqual([p.service[0].lines[0].proc, p.service[0].lines[0].rev], ['4JC21', '0023']);
});

test('two checks in one PDF become two payments', () => {
  const pages = [...samplePages({ claims: [claims[0]] }), ...samplePages({ claims: [claims[2]], number: '900002', eft: true })];
  assert.deepEqual(parse835(eobTo835(pages).text).payments.map(p => [p.trace, p.method, p.payment_total]), [['900001', 'CHK', 174.77], ['900002', 'ACH', 34.68]]);
});

test('anything that doesn’t add up is refused', () => {
  const only = x => ({ claims: [{ icn: 'A1', lines: [{ ...paid, ...x }] }] });
  assert.match(read({ claims, breakTotals: 1 }).error, /don’t add up/);
  assert.match(read({ claims, total: 5 }).error, /check amount/);
  assert.match(read({ claims, count: 9 }).error, /lists 9 claims/);
  assert.match(read(only({ paid: 100 })).error, /don’t add up/);
  assert.match(read(only({ proc: 'G02' })).error, /could not be read/);
  const cut = samplePages({ claims, perPage: 9 });
  assert.match(eobTo835(cut.slice(0, -1)).error, /cut off|missing/);
});

test('scans and other layouts get a clear message', () => {
  assert.match(eobTo835([[], []]).error, /scan/);
  assert.match(eobTo835([[{ x: 10, y: 700, w: 60, str: 'Dear provider' }]]).error, /isn’t supported/);
  assert.match(eobTo835([samplePages({ claims })[0].filter(p => p.str !== 'MODS')]).error, /isn’t supported/);
});
