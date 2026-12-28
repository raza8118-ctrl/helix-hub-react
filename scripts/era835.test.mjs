// 835 reader tests (roadmap 11.1) — run with `npm test`. ONLY MADE-UP REMITS: every name, ID and amount is invented.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parse835, totalsByCode } from '../src/lib/era835.js';

const ISA = 'ISA*00*          *00*          *ZZ*TESTPAYER      *ZZ*TESTAGENCY     *261201*1200*^*00501*000000001*0*T*:~';
const head = (total, date = '20261201') => `ST*835*0001~BPR*I*${total}*C*ACH*CCP*01*999*DA*1*1*1*01*999*DA*2*${date}~TRN*1*TRACE001*1999999999~N1*PR*SAMPLE HEALTH PLAN~N1*PE*DEMO HOME HEALTH*XX*1999999984~LX*1~`;
const wrap = body => `${ISA}GS*HP*A*B*20261201*1200*1*X*005010X221A1~${body}SE*1*0001~GE*1*1~IEA*1*000000001~`;
const PHI = 'NM1*QC*1*ZZFAKENAME*TESTY****MI*FAKEMEMBER77~DTM*232*20261103~DTM*233*20261104~';

// Paid 80 of 100 (CO-45); denied 200 (CO-197 + N290); partly denied: 50 paid, 30 CO-97, 20 PR-2
const BODY = `${head('130')}CLP*FAKEACCT1*1*100*80*0*MB*FAKEICN001*32*1~${PHI}CAS*CO*45*20~`
  + `CLP*FAKEACCT2*1*200*0*0*MB*FAKEICN002~${PHI}SVC*HC:G0299:GN*200*0*0551*1~DTM*472*20261103~CAS*CO*197*200~LQ*HE*N290~`
  + 'CLP*FAKEACCT3*1*100*50*20*MB*FAKEICN003~MOA***MA01~SVC*HC:G0151*70*50*0421~CAS*PR*2*20~AMT*B6*70~SVC*HC:G0152*30*0*0431~CAS*CO*97*30~';

test('reads payments, claims and outcomes', () => {
  const { payments: [p] } = parse835(wrap(BODY));
  assert.equal(p.payer_name, 'SAMPLE HEALTH PLAN');
  assert.equal(p.payee_name, 'DEMO HOME HEALTH');
  assert.equal(p.paid_on, '2026-12-01');
  assert.deepEqual(p.claims.map(c => c.outcome), ['paid', 'denied', 'partial']);
  assert.deepEqual([p.billed, p.paid, p.denied, p.claim_count, p.denied_count, p.partial_count], [400, 130, 230, 3, 1, 1]);
  assert.equal(p.balanced, true);
  const [d] = p.claims[1].adjustments;
  assert.deepEqual(d, { group_code: 'CO', reason_code: '197', remarks: ['N290'], is_denial: true, proc_code: 'G0299', rev_code: '0551', amount: 200 });
  assert.equal(p.claims[2].allowed, 70);
});

test('patient and claim identifiers never leave the reader', () => {
  const { payments } = parse835(wrap(`${BODY}PLB*1999999984*20261231*WO:FAKEICN009*0~`));
  const out = JSON.stringify(payments.map(p => ({ ...p, canonical: undefined })));
  for (const s of ['FAKENAME', 'TESTY', 'FAKEMEMBER', 'FAKEACCT', 'FAKEICN', '20261103', '2026-11-03', '20261104']) assert.ok(!out.includes(s), s);
});

test('routine adjustments and negative amounts are not denials', () => {
  const { payments: [p] } = parse835(wrap(`${head('1176')}CLP*X*1*1000*1176*0*MB*Y~CAS*CO*45*100**253*24~CAS*CO*94*-300~CLP*X*1*90*0*90*MB*Y~CAS*PR*1*90~`));
  assert.deepEqual(p.claims.map(c => [c.outcome, c.denied]), [['paid', 0], ['zero', 0]]);
  assert.equal(p.balanced, true);
});

test('deductible plus a denied line is partly denied, not fully', () => {
  const { payments: [p] } = parse835(wrap(`${head('0')}CLP*X*1*100*0*60*MB*Y~SVC*HC:G0151*60*0~CAS*PR*1*60~SVC*HC:G0152*40*0~CAS*CO*50*40~`));
  assert.deepEqual([p.claims[0].outcome, p.claims[0].denied], ['partial', 40]);
});

test('reversals are not counted as denials', () => {
  const { payments: [p] } = parse835(wrap(`${head('0')}CLP*X*22*-100*-80*0*MB*Y~CAS*CO*45*-20~CLP*X*1*100*80*0*MB*Y~CAS*CO*45*20~`));
  assert.deepEqual(p.claims.map(c => [c.outcome, c.denied]), [['reversal', 0], ['paid', 0]]);
  assert.equal(p.balanced, true);
});

test('provider adjustments (PLB) are part of the balance check', () => {
  const claim = 'CLP*X*1*100*100*0*MB*Y~';
  const ok = parse835(wrap(`${head('74.9')}${claim}PLB*1*20261231*WO:REF*25.10~`)).payments[0];
  assert.deepEqual([ok.balanced, ok.provider_adj, ok.provider_codes], [true, 25.1, [{ code: 'WO', amount: 25.1 }]]);
  const off = parse835(wrap(`${head('90')}${claim}`)).payments[0];
  assert.deepEqual([off.balanced, off.difference], [false, -10]);
  const claimOff = parse835(wrap(`${head('80')}CLP*X*1*100*80*0*MB*Y~CAS*CO*45*15~`)).payments[0];
  assert.deepEqual([claimOff.balanced, claimOff.difference, claimOff.unbalanced_claims], [false, 0, 1]);
});

test('several payments, other separators and line breaks', () => {
  const two = `${ISA}GS*HP~${BODY}SE*1*0001~${head('10').replace('SAMPLE', 'OTHER')}CLP*X*1*10*10*0*MB*Y~SE*1*0002~GE*2*1~IEA*1*1~`;
  assert.deepEqual(parse835(two).payments.map(p => p.payer_name), ['SAMPLE HEALTH PLAN', 'OTHER HEALTH PLAN']);
  const odd = wrap(BODY).replaceAll('*', '|').replaceAll('~', '\r\n').replaceAll(':', '>');
  assert.equal(parse835(odd).payments[0].denied, 230);
  assert.equal(parse835(odd).payments[0].claims[1].adjustments[0].proc_code, 'G0299');
  const joined = parse835(wrap(BODY).replaceAll('~', '~\n') + wrap(BODY));
  assert.equal(joined.payments.length, 2);
  assert.equal(joined.payments[0].canonical, joined.payments[1].canonical);   // the same payment → the same fingerprint
});

test('totals by code', () => {
  const t = totalsByCode(parse835(wrap(BODY)).payments);
  assert.deepEqual(t.map(r => [r.code, r.amount, r.claims, r.is_denial]), [['CO-197', 200, 1, true], ['CO-97', 30, 1, true], ['CO-45', 20, 1, false], ['PR-2', 20, 1, false]]);
});

test('wrong or damaged files get a clear message', () => {
  assert.match(parse835('hello').error, /isn’t an 835/);
  assert.match(parse835(`${ISA}GS*HC~ST*837*0001~SE*1*0001~`).error, /claim file \(837\)/);
  assert.match(parse835(wrap(BODY).split('SE*1')[0]).error, /cut off/);
});
