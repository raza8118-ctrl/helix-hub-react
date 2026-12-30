// 835 reader tests (roadmap 11.1) — run with `npm test`. ONLY MADE-UP REMITS: every name, ID and amount is invented.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parse835, totalsByCode, eraDashboard, denialItems } from '../src/lib/era835.js';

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

test('patient details never leave the reader; claim numbers and dates only in denied_claims', () => {
  const { payments } = parse835(wrap(`${BODY}PLB*1999999984*20261231*WO:FAKEICN009*0~`));
  const out = JSON.stringify(payments.map(p => ({ ...p, canonical: undefined, denied_claims: undefined, service: undefined })));
  for (const s of ['FAKENAME', 'TESTY', 'FAKEMEMBER', 'FAKEACCT', 'FAKEICN', '20261103', '2026-11-03', '20261104']) assert.ok(!out.includes(s), s);
  // Only the denied and the partly denied claim, only the payer's claim number and the service dates
  assert.deepEqual(payments[0].denied_claims, [
    { claim_no: 2, claim_number: 'FAKEICN002', dos_from: '2026-11-03', dos_to: '2026-11-04' },
    { claim_no: 3, claim_number: 'FAKEICN003', dos_from: null, dos_to: null },
  ]);
});

test('routine adjustments and negative amounts are not denials', () => {
  const { payments: [p] } = parse835(wrap(`${head('1176')}CLP*X*1*1000*1176*0*MB*Y~CAS*CO*45*100**253*24~CAS*CO*94*-300~CLP*X*1*90*0*90*MB*Y~CAS*PR*1*90~`));
  assert.deepEqual(p.claims.map(c => [c.outcome, c.denied]), [['paid', 0], ['zero', 0]]);
  assert.equal(p.balanced, true);
});

test('CO-279 on a paid line is a price cut; on an unpaid line it is a denial', () => {
  const claim = (status, paid, lines) => `CLP*X*${status}*400.01*${paid}*0*MB*Y~${lines}`;
  const paid = claim(1, '177.79', 'SVC*NU:0421*400*177.79**1~CAS*CO*279*218.58**253*3.63~SVC*NU:0421*0.01*0**1~CAS*CO*279*.01~');
  const unpaid = claim(1, '0', 'SVC*NU:0421*400.01*0**1~CAS*CO*279*400.01~');
  const { payments: [p] } = parse835(wrap(`${head('177.79')}${paid}${unpaid}`));
  assert.deepEqual(p.claims.map(c => [c.outcome, c.denied]), [['paid', 0], ['denied', 400.01]]);
  assert.equal(p.balanced, true);
  assert.equal(p.service[0].lines[0].allowed, 181.42);
});

test('the claim’s allowed amount comes from its lines, not from a claim total that is really the billed amount', () => {
  const line = 'SVC*HC:G0152*558*110**4~CAS*CO*45*448~AMT*B6*110~';
  const { payments: [p] } = parse835(wrap(`${head('220')}CLP*X*1*1116*220*0*13*Y~AMT*AU*1116~${line}${line}CLP*X*1*90*0*90*13*Z~AMT*AU*90~CAS*PR*1*90~`));
  assert.deepEqual(p.claims.map(c => c.allowed), [220, 90]);
});

test('OA-23 (primary payer already paid) is routine; a real denial beside it still counts', () => {
  const { payments } = parse835(wrap(`${head('20')}CLP*X*2*100*20*0*MB*ICN1~CAS*OA*23*80~CLP*X*2*100*0*0*MB*ICN2~CAS*OA*23*100~CLP*X*2*100*0*0*MB*ICN3~CAS*OA*23*70~CAS*CO*50*30~`));
  const [p] = payments;
  assert.deepEqual(p.claims.map(c => [c.outcome, c.denied]), [['paid', 0], ['zero', 0], ['denied', 30]]);
  assert.deepEqual([p.denied, p.balanced], [30, true]);
  assert.deepEqual(denialItems(payments, 1).map(i => [i.claim_number, i.balance, i.denial_code]), [['ICN3', 30, 'CO-50']]);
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

// ── Smart Worklist items (Stage 3) ──
test('denied claims become worklist items', () => {
  const { payments } = parse835(wrap(BODY));
  const items = denialItems(payments.map(p => ({ ...p, payer_id: 7 })), 3);
  assert.deepEqual(items[0], {
    claim_number: 'FAKEICN002', payer_name: 'SAMPLE HEALTH PLAN', payer_id: 7, client_id: 3, dos_from: '2026-11-03', dos_to: '2026-11-04',
    billed: 200, balance: 200, aging_days: null, denial_date: '2026-12-01', last_billed: null, denial_code: 'CO-197 N290',
  });
  assert.deepEqual([items.length, items[1].balance, items[1].denial_code], [2, 30, 'CO-97']);
  assert.ok(!/FAKEACCT|FAKENAME|FAKEMEMBER|TESTY/.test(JSON.stringify(items)));
});

test('service line dates, repeat denials and odd claim numbers', () => {
  const claim = (icn, lines) => `CLP*ACCT*1*50*0*0*MB*${icn}~${lines}`;
  const line = d => `SVC*HC:G0299*25*0~DTM*472*${d}~CAS*CO*50*25~`;
  const one = date => parse835(wrap(`${head('0', date)}${claim('ICN1', line('20261105') + line('20261102'))}${claim('<bad>', line('20261101') + line('20261101'))}`)).payments[0];
  const items = denialItems([one('20261215'), one('20261201')], 1);
  assert.deepEqual([items[0].dos_from, items[0].dos_to, items[0].denial_date], ['2026-11-02', '2026-11-05', '2026-12-15']);   // latest denial kept
  assert.deepEqual(items.map(i => i.claim_number), ['ICN1', null, null]);
});

test('long code lists are cut at a whole code', () => {
  const cas = ['197', '16', '50', '96', '97', '109', '151', '204'].map(c => `CAS*CO*${c}*10~`).join('');
  const { payments } = parse835(wrap(`${head('0')}CLP*X*1*80*0*0*MB*Y~${cas}`));
  const code = denialItems(payments, 1)[0].denial_code;
  assert.ok(code.length <= 40 && /^(CO-\d+ ?)+$/.test(code), code);
});

// ── Denial Dashboard (Stage 2) ──
const file = (id, x) => ({ id, client_id: 1, payer_id: 1, payer_name: 'P', paid_on: '2026-12-01', status: 'saved', active: true, claim_count: 10, denied_count: 1, partial_count: 1, billed: 1000, paid: 700, denied: 100.1, ...x });
const adj = (file_id, claim_no, reason_code, amount, remarks = []) => ({ file_id, claim_no, group_code: 'CO', reason_code, amount, remarks, is_denial: true });
const span = { from: '2026-11-01', to: '2026-12-31', payers: [{ id: 1, name: 'Payer One' }], clients: [{ id: 1, name: 'Client A' }, { id: 2, name: 'Client B' }] };

test('dashboard totals, rate and groups', () => {
  const d = eraDashboard({
    files: [file(1), file(2, { client_id: 2, payer_id: null, payer_name: 'Other', paid_on: '2026-12-15', denied: 200.2, claim_count: 12 })],
    adjustments: [adj(1, 1, '197', 60.1, ['N290']), adj(1, 1, '197', 10), adj(1, 2, '97', 30), adj(2, 1, '197', 200.2, ['N290', 'MA01'])],
    notCounted: [{ file_id: 2 }, { file_id: 2 }],
  }, span);
  assert.deepEqual([d.total.claims, d.total.denied, d.total.denied_count, d.total.partial_count, d.total.rate], [20, 300.3, 2, 2, 0.2]);
  assert.deepEqual(d.byCode.map(r => [r.code, r.amount, r.claims, r.remarks]), [['CO-197', 270.3, 2, ['N290', 'MA01']], ['CO-97', 30, 1, []]]);
  assert.deepEqual(d.byPayer.map(r => [r.name, r.denied]), [['Other', 200.2], ['Payer One', 100.1]]);
  assert.deepEqual(d.byClient.map(r => r.name), ['Client B', 'Client A']);
  assert.deepEqual(d.weeks.map(r => [r.key, r.denied]), [['2026-11-30', 100.1], ['2026-12-07', 0], ['2026-12-14', 200.2]]);
});

test('dashboard leaves out wrong uploads, unfinished uploads and other dates, and filters', () => {
  const files = [file(1), file(2, { active: false }), file(3, { status: 'saving' }), file(4, { paid_on: '2026-10-31' }), file(5, { paid_on: null }), file(6, { client_id: 2 })];
  const adjustments = files.map(f => adj(f.id, 1, '50', 5));
  const all = eraDashboard({ files, adjustments, notCounted: [] }, span);
  assert.deepEqual([all.total.claims, all.byCode[0].amount, all.undated], [20, 10, 1]);
  const one = eraDashboard({ files, adjustments, notCounted: [] }, { ...span, clientId: 2 });
  assert.deepEqual([one.total.claims, one.byCode[0].amount, one.undated], [10, 5, 0]);
  const none = eraDashboard({ files: [], adjustments: [], notCounted: [] }, span);
  assert.deepEqual([none.total.rate, none.weeks, none.byCode], [null, [], []]);
});
