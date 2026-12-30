// Client Handover rules (roadmap 11.3) — run with `npm test`. Every claim number, name and amount is made up.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { handoverSheets, summaryRows, removedCount, handoverFileName, pieces, CLAIM_REMOVED, closeoutSteps, recordProblem, sameName, addedSince, textsWith, proofLines, fileMadePatch } from '../src/lib/clientHandoverCore.js';

const L = (...v) => v.map(x => ({ value: x, label: x.toUpperCase() }));
const labels = {
  item: L('new', 'paid'), action: L('call_back'), query: L('waiting', 'closed'), escalation: L('open', 'closed'), escalationType: L('client'), handover: L('open', 'done'),
  medicare: { adr: [{ value: 'received', label: 'ADR received' }, { value: 'closed', label: 'Closed', done: true }], overpayment: L('identified'), rtp: L('new') },
  enrollment: L('approved'), expirable: L('clia'), providerType: L('agency'), level: L('first'), method: L('fax'), appeal: L('sent', 'won'), limit: L('AFL'),
};
const names = { payers: { 2: 'Sample Plan' }, codes: { 7: 'CO-197' }, software: { 3: { name: 'Demo EMR', url: 'https://example.com' } } };
const empty = {
  worklistItems: [], followups: [], queries: [], handoverItems: [], escalations: [], appeals: [], adrs: [], overpayments: [], rtps: [], remits: [], remitCodes: [],
  providers: [], enrollments: [], expirables: [], sops: [], sopMedia: [], sopDocuments: [], denialSteps: [], limits: [], portals: [], rates: [], authorizations: [],
};
const sheet = (d, name) => handoverSheets({ ...empty, ...d }, names, labels).find(s => s.name === name);

test('work: open first by due date, finished apart, wiped claim numbers marked', () => {
  const d = {
    worklistItems: [
      { id: 1, claim_number: 'T1', payer_id: 2, status: 'new', deadline: '2027-02-01', balance: '10.129', assigned_to: 'EMP9' },
      { id: 2, claim_number: null, cleared: true, payer_name: 'Other', status: 'paid', balance: 5 },
    ],
    followups: [{ id: 3, claim_number: 'T3', action: 'call_back', status: 'open', due_date: '2027-01-01', emp_id: 'EMP9' }],
    queries: [{ id: 4, status: 'waiting', question: 'Which code?', asked_on: '2026-12-01', owner_emp_id: 'EMP9' }],
    escalations: [{ id: 5, type: 'client', title: 'Portal down', details: 'INTERNAL', status: 'closed', raised_by: 'EMP9' }],
  };
  const open = sheet(d, 'Open work');
  assert.deepEqual(open.rows.map(r => r['Claim #']), ['T3', 'T1', '']);           // a query with no due date goes last
  assert.deepEqual([open.open, open.rows[1]['Amount $'], open.rows[1].Payer], [3, 10.13, 'Sample Plan']);
  const done = sheet(d, 'Finished work');
  assert.deepEqual(done.rows.map(r => r['Claim #']), [CLAIM_REMOVED, '']);        // never had one = blank, not "removed"
  const all = JSON.stringify(handoverSheets({ ...empty, ...d }, names, labels));
  assert.equal(/EMP9|INTERNAL|"done"/.test(all), false);                          // no staff, no internal notes
});

test('appeals, Medicare and remits', () => {
  const a = sheet({ appeals: [{ id: 1, status: 'won', claim_number: 'A1', amount: 900, recovered: 900, payer_id: 2, owner_emp_id: 'E' }, { id: 2, status: 'sent', claim_number: 'A2', amount: 100 }] }, 'Appeals');
  assert.deepEqual([a.open, a.rows.map(r => r.Appeal), a.rows[0]['Won $']], [1, ['AP-0002', 'AP-0001'], '']);   // open first; not decided = blank, not 0
  const m = sheet({ adrs: [{ id: 1, status: 'closed' }, { id: 2, status: 'received', due_date: '2027-01-05' }], rtps: [{ id: 1, work_status: 'new', in_fiss: true }] }, 'Medicare');
  assert.deepEqual([m.open, m.rows.length, m.rows.at(-1).Status], [2, 3, 'Closed']);
  const r = sheet({
    remits: [{ id: 9, paid_on: '2026-12-02', payer_id: 2, denied: 0.3, claim_count: 2 }, { id: 8, paid_on: '2026-12-01' }],
    remitCodes: [{ file_id: 9, group_code: 'CO', reason_code: '16', amount: 0.1, is_denial: true }, { file_id: 9, group_code: 'CO', reason_code: '16', amount: 0.2, is_denial: true }, { file_id: 9, group_code: 'CO', reason_code: '45', amount: 50, is_denial: false }],
  }, 'Remit totals');
  assert.deepEqual(r.rows.map(x => x['Denial codes']), ['', 'CO-16 $0.30']);
});

test('credentialing, SOPs and rules', () => {
  const c = sheet({ providers: [{ id: 1, name: 'Demo Agency', provider_type: 'agency', npi: '1234567893' }], enrollments: [{ id: 1, provider_id: 1, payer_id: 2, status: 'approved' }], expirables: [{ id: 1, provider_id: 1, item_type: 'clia', expires_on: '2027-05-01' }] }, 'Credentialing');
  assert.deepEqual([c.rows.length, c.rows[1].Provider, c.rows[2]['Due / expires']], [3, 'Demo Agency', '2027-05-01']);
  const s = sheet({
    sops: [{ id: 1, title: 'Billing', status: 'draft', purpose: 'Why', steps: ['Open it', ''] }], sopMedia: [{ sop_id: 1 }], sopDocuments: [{ sop_id: 1, title: 'Guide', file_name: 'guide.pdf' }],
    denialSteps: [{ code_id: 7, steps: 'Call first' }], limits: [{ payer_id: 2, limit_type: 'AFL', level: 1, days: 90, measured_from: 'Denial / EOB date' }], portals: [{ software_id: 3 }],
  }, 'SOPs and rules');
  assert.deepEqual(s.rows.map(r => [r.Name, r.Section]), [['Billing (draft)', 'Purpose'], ['Billing (draft)', 'Step 1'], ['Billing (draft)', 'Pictures / videos'], ['Billing (draft)', 'Document (not in this file)'], ['CO-197', 'All payers'], ['Sample Plan', 'AFL (level 1)'], ['Demo EMR', 'Link']]);
  assert.deepEqual([s.rows[5].Text, s.rows[6].Text], ['90 days · from Denial / EOB date', 'https://example.com']);
  assert.deepEqual(pieces('x'.repeat(70000)).map(p => p.length), [32000, 32000, 6000]);      // Excel's limit for one cell
});

test('authorizations: open first, wiped ones marked, no staff names', () => {
  const s = sheet({ authorizations: [{ id: 1, status: 'ended', cleared: true, payer_id: 2, visits_used: 4, owner_emp_id: 'EMP9' }, { id: 2, status: 'to_send', starts_on: '2027-01-05', previous_id: 1, visits_used: 0 }] }, 'Authorizations');
  assert.deepEqual([s.open, s.rows.map(r => [r.Record, r['Authorization #'], r['Visits used'], r.Renews])], [1, [['AU-0002', '', '', 'AU-0001'], ['AU-0001', 'number and dates removed', 4, '']]]);
  assert.equal(JSON.stringify(s).includes('EMP9'), false);
});

test('summary and file name', () => {
  const sheets = handoverSheets({ ...empty, appeals: [{ id: 1, status: 'won', cleared: true }] }, names, labels);
  assert.equal(removedCount(sheets), 1);
  const rows = summaryRows({ client: 'Demo', date: '2026-12-29', sheets, extras: { templates: 2 } });
  assert.deepEqual([rows.find(r => r.Item === 'Appeals').Value, rows.at(-1).Value], [1, 2]);
  assert.equal(handoverFileName('A/B: Home & Health, Inc.', '2026-12-29'), 'client-handover-A-B-Home-Health-Inc-2026-12-29.xlsx');
  assert.equal(handoverSheets(empty, names, labels).every(s => s.rows.length === 0), true);
});

test('close-out: the wipe needs a confirmed handover and a closed client', () => {
  const sent = { file_on: 'x', sent_on: '2026-12-01', sent_method: 'sftp' };
  const confirmed = { ...sent, received_by: 'Pat', confirmed_on: '2026-12-02' };
  const can = h => { const s = closeoutSteps(h); return [s.canClose, s.canWipe]; };
  assert.deepEqual([null, sent, { ...sent, closed_at: 'x' }, confirmed, { ...confirmed, closed_at: 'x' }, { ...confirmed, closed_at: 'x', wiped_at: 'x' }].map(can),
    [[false, false], [true, false], [false, false], [true, false], [false, true], [false, false]]);
  const T = '2026-12-29';
  assert.equal(recordProblem({ sent_on: '2026-12-01', sent_method: 'sftp' }, T), null);
  assert.equal(recordProblem({ ...confirmed }, T), null);
  for (const bad of [{}, { sent_on: '2026-12-30', sent_method: 'sftp' }, { ...sent, received_by: 'Pat' }, { ...sent, received_by: ' ', confirmed_on: '2026-12-02' }, { ...confirmed, confirmed_on: '2026-11-30' }]) assert.ok(recordProblem(bad, T));
  assert.deepEqual([sameName('  sample  HOME health', 'Sample Home Health'), sameName('', 'A'), sameName('Sample Home', 'Sample Home Health')], [true, false, false]);
});

test('close-out: records added after the file, and claim numbers left in typed text', () => {
  const sheets = [{ name: 'Open work', rows: [1, 2] }, { name: 'Finished work', rows: [1, 2, 3] }, { name: 'Appeals', rows: [1, 2] }];
  assert.deepEqual(addedSince({ 'Open work': 5, 'Finished work': 0, Appeals: 1 }, sheets), [{ name: 'Appeals', more: 1 }]);     // 5 items, only moved to finished
  assert.deepEqual(textsWith(['TEST001', 'ab12', '12', null], [{ ref: 'Q-1', text: 'see test001 please' }, { ref: 'Q-1', text: 'AB12' }, { ref: 'E-2', text: 'level 12' }, { ref: 'E-3', text: null }]), ['Q-1']);
});

test('close-out: the proof says only what was done', () => {
  const o = { company: 'Demo Co', nameOf: x => x, day: v => v };
  const base = { client_name: 'Demo', file_on: 'D1', file_by: 'Ann', file_counts: { Appeals: 2, Medicare: 0 }, sent_on: 'D2', sent_method: 'sftp', text_refs: [] };
  const val = (h, l) => proofLines(h, o).find(r => r.label === l)?.value;
  assert.deepEqual([val(base, 'Records in the file'), val(base, 'Receipt confirmed'), val(base, 'Claim details wiped'), val(base, 'Records wiped')], ['Appeals: 2', 'Not confirmed yet', 'Not wiped yet', undefined]);
  const done = { ...base, closed_at: 'D3', closed_by: 'Ann', wiped_at: 'D4', wiped_by: 'Ann', wiped_counts: { Appeals: 2 }, text_refs: ['Q-0001'] };
  assert.equal(val(done, 'Claim details wiped'), 'D4 by Ann');
  assert.ok(proofLines(done, o).some(r => /1 record still mentioned/.test(r.note ?? '')));
});

test('close-out: a file made again after sending', () => {
  const sheets = [{ name: 'Appeals', rows: [1, 2] }];
  assert.deepEqual(fileMadePatch(null, sheets), { file_counts: { Appeals: 2 } });
  assert.equal(fileMadePatch({ sent_on: 'x', file_counts: { Appeals: 2 } }, sheets), null);                    // same records: keep the record of the sending
  assert.deepEqual(fileMadePatch({ sent_on: 'x', confirmed_on: 'x', file_counts: { Appeals: 1 } }, sheets), { file_counts: { Appeals: 2 }, sent_on: null, sent_method: null, received_by: null, confirmed_on: null });
  assert.equal(fileMadePatch({ sent_on: 'x', wiped_at: 'x', file_counts: { Appeals: 1 } }, sheets), null);     // after the wipe the record never changes
});
