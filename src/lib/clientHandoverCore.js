// Client Handover rules, roadmap 11.3. Pure (no database), so scripts/clientHandover.test.mjs can test them.
// Turns one client's rows into the sheets of the handover file. Never included: staff names, QA scores, internal notes.

import { RATE_TYPES, codeLabel } from './payerRatesCore.js';

export const CLAIM_REMOVED = 'claim number removed';
const AUTH_REMOVED = 'number and dates removed';
const CELL_MAX = 32000;      // Excel refuses more than 32,767 characters in one cell

const money = n => (n == null || n === '' ? '' : Math.round(Number(n) * 100) / 100);
const day = v => (v ? String(v).slice(0, 10) : '');
const claim = r => r.claim_number || (r.cleared ? CLAIM_REMOVED : '');
const ref = (prefix, id) => `${prefix}-${String(id).padStart(4, '0')}`;
const label = (list, v) => list?.find(o => o.value === v)?.label ?? v ?? '';
const byDue = (a, b) => (a.Due || '9999').localeCompare(b.Due || '9999');

/** Long text cut into pieces that fit in an Excel cell. */
export function pieces(text) {
  const t = String(text ?? '').trim();
  const out = [];
  for (let i = 0; i < t.length; i += CELL_MAX) out.push(t.slice(i, i + CELL_MAX));
  return out;
}

/** A safe Excel file name: client-handover-Sample-Home-Health-2026-12-29.xlsx */
export const handoverFileName = (client, date) =>
  `client-handover-${client.replace(/[^A-Za-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60) || 'client'}-${date}.xlsx`;

/**
 * d = rows already limited to this client (see lib/clientHandover.js) · names = { payers, codes, software } (id → name) ·
 * labels = the option lists of each module. → [{ name, rows, open }] in file order; open = rows still to be finished (null = not work).
 */
export function handoverSheets(d, names, labels) {
  const payer = r => names.payers[r.payer_id] ?? r.payer_name ?? '';
  const work = [];
  const add = (type, r, done, row) => work.push({
    done, Type: type, 'Claim #': claim(r), Payer: payer(r), Status: '', Due: '', 'Amount $': '', 'Service from': '', 'Service to': '', Details: '', ...row,
  });
  d.worklistItems.forEach(r => add('Worklist claim', r, ['paid', 'denied_final', 'closed'].includes(r.status), {
    Status: label(labels.item, r.status), Due: day(r.deadline || r.follow_up), 'Amount $': money(r.balance), 'Service from': day(r.dos_from), 'Service to': day(r.dos_to),
    Details: [r.reason, r.follow_up && `Follow-up ${day(r.follow_up)}`].filter(Boolean).join(' · '),
  }));
  d.followups.forEach(r => add('Follow-up', r, r.status === 'done', { Status: r.status === 'done' ? 'Done' : 'Open', Due: day(r.due_date), Details: label(labels.action, r.action) }));
  d.queries.forEach(r => add('Client query', r, ['closed', 'cancelled'].includes(r.status), {
    Status: label(labels.query, r.status), Due: day(r.expected_on),
    Details: [`${ref('Q', r.id)}, asked ${day(r.asked_on)}: ${r.question}`, r.answer && `Answer: ${r.answer}`].filter(Boolean).join('\n').slice(0, CELL_MAX),
  }));
  d.handoverItems.forEach(r => add('Handover item', r, r.status === 'done', { Status: label(labels.handover, r.status), Details: String(r.what ?? '').slice(0, CELL_MAX) }));
  d.escalations.forEach(r => add('Escalation', r, ['resolved', 'closed'].includes(r.status), { Status: label(labels.escalation, r.status), Due: day(r.target_date), Details: `${label(labels.escalationType, r.type)}: ${r.title}` }));
  const strip = list => list.map(r => Object.fromEntries(Object.entries(r).filter(([k]) => k !== 'done')));
  const openWork = work.filter(w => !w.done).sort(byDue);
  const finished = work.filter(w => w.done);

  const appealDone = r => ['won', 'partial', 'lost', 'withdrawn'].includes(r.status);
  const appeals = [...d.appeals].sort((a, b) => appealDone(a) - appealDone(b) || a.id - b.id).map(r => ({
    Appeal: ref('AP', r.id), 'Claim #': claim(r), Payer: payer(r), 'Denial code': r.denial_code ?? '', Level: label(labels.level, r.level), Status: label(labels.appeal, r.status),
    'Appealed $': money(r.amount), 'Won $': money(r.recovered), 'Denial date': day(r.denial_date), 'Send by': day(r.send_by), Sent: day(r.sent_on), 'Sent by': label(labels.method, r.sent_method),
    'Decision due': day(r.decision_due), Decided: day(r.decided_on),
  }));

  const authDone = r => ['denied', 'withdrawn', 'ended'].includes(r.status);
  const auths = [...d.authorizations].sort((a, b) => authDone(a) - authDone(b) || a.id - b.id).map(r => ({
    Record: ref('AU', r.id), 'Authorization #': r.auth_number || (r.cleared ? AUTH_REMOVED : ''), Payer: payer(r), Service: label(labels.authService, r.service), Type: label(labels.authKind, r.kind),
    Renews: r.previous_id ? ref('AU', r.previous_id) : '', Status: label(labels.auth, r.status), 'Visits asked': r.visits_requested ?? '', 'Visits approved': r.visits_approved ?? '',
    'Visits used': ['approved', 'partial', 'ended'].includes(r.status) ? r.visits_used : '', Starts: day(r.starts_on), Ends: day(r.ends_on), 'Renew by': day(r.renew_by),
    Sent: day(r.sent_on), 'Sent by': label(labels.authMethod, r.sent_method), 'Decision due': day(r.decision_due), Decided: day(r.decided_on),
  }));

  const med = [];
  const isDone = (key, r) => !!labels.medicare[key].find(s => s.value === r)?.done;
  d.adrs.forEach(r => med.push({ done: isDone('adr', r.status), Type: 'ADR', 'Claim #': claim(r), Payer: payer(r), Status: label(labels.medicare.adr, r.status), 'Amount $': money(r.amount), Started: day(r.adr_date), Due: day(r.due_date), Details: [r.received_on && `Records received ${day(r.received_on)}`, r.submitted_on && `Submitted ${day(r.submitted_on)}`, r.decision_on && `Decision ${day(r.decision_on)}`].filter(Boolean).join(' · ') }));
  d.overpayments.forEach(r => med.push({ done: isDone('overpayment', r.status), Type: 'Overpayment', 'Claim #': claim(r), Payer: payer(r), Status: label(labels.medicare.overpayment, r.status), 'Amount $': money(r.amount), Started: day(r.identified_on), Due: day(r.due_date), Details: r.refunded_on ? `Refunded ${day(r.refunded_on)}${r.refunded_amount == null ? '' : `: $${money(r.refunded_amount)}`}` : '' }));
  d.rtps.forEach(r => med.push({ done: isDone('rtp', r.work_status), Type: 'RTP claim', 'Claim #': claim(r), Payer: 'Medicare', Status: label(labels.medicare.rtp, r.work_status), 'Amount $': money(r.amount), Started: day(r.in_status_since), Due: '', Details: [r.location, r.reason_code && `Reason ${r.reason_code}`, r.in_fiss === false && 'No longer on the latest list'].filter(Boolean).join(' · ') }));
  med.sort((a, b) => a.done - b.done || byDue(a, b));

  const codesOf = {};
  d.remitCodes.filter(a => a.is_denial).forEach(a => {
    const file = (codesOf[a.file_id] ??= {});
    const code = `${a.group_code}-${a.reason_code}`;
    file[code] = (file[code] ?? 0) + Math.round(Number(a.amount) * 100);
  });
  const remits = [...d.remits].sort((a, b) => day(a.paid_on).localeCompare(day(b.paid_on)) || a.id - b.id).map(r => ({
    'Paid on': day(r.paid_on), Payer: payer(r), 'Payment $': money(r.payment_total), Claims: r.claim_count, 'Billed $': money(r.billed), 'Paid $': money(r.paid), 'Denied $': money(r.denied),
    'Denied claims': r.denied_count, 'Partly denied claims': r.partial_count,
    'Denial codes': Object.entries(codesOf[r.id] ?? {}).sort((a, b) => b[1] - a[1]).map(([c, x]) => `${c} $${(x / 100).toFixed(2)}`).join('; '),
  }));

  const cred = [];
  const provider = Object.fromEntries(d.providers.map(p => [p.id, p]));
  const credRow = (p, row) => cred.push({ Provider: p?.name ?? '', NPI: p?.npi ?? '', Record: '', Payer: '', Status: '', Number: '', Started: '', 'Due / expires': '', ...row });
  d.providers.forEach(p => credRow(p, { Record: `Provider: ${label(labels.providerType, p.provider_type)}`, Status: p.active === false ? 'Inactive' : 'Active', Number: p.caqh_id ? `CAQH ${p.caqh_id}` : '', Started: p.caqh_attested_on ? `CAQH attested ${day(p.caqh_attested_on)}` : '' }));
  d.enrollments.forEach(r => credRow(provider[r.provider_id], { Record: 'Payer enrollment', Payer: payer(r), Status: label(labels.enrollment, r.status), Number: r.payer_provider_id ?? '', Started: day(r.effective_on || r.submitted_on), 'Due / expires': day(r.revalidation_due) }));
  d.expirables.forEach(r => credRow(provider[r.provider_id], { Record: label(labels.expirable, r.item_type), Payer: r.issuer ?? '', Number: r.number ?? '', 'Due / expires': day(r.expires_on) }));

  const rules = [];
  const text = (type, name, section, body) => pieces(body).forEach((t, i) => rules.push({ Type: type, Name: name, Section: i ? `${section} (continued)` : section, Text: t }));
  d.sops.forEach(s => {
    const name = `${s.title}${s.status === 'draft' ? ' (draft)' : ''}`;
    text('SOP', name, 'Summary', s.summary);
    text('SOP', name, 'Purpose', s.purpose);
    text('SOP', name, 'Before you start', s.prerequisites);
    (s.steps ?? []).forEach((step, i) => text('SOP', name, `Step ${i + 1}`, step));
    text('SOP', name, 'What you should see', s.expected_result);
    text('SOP', name, 'If it goes wrong', s.troubleshooting);
    const pictures = d.sopMedia.filter(m => m.sop_id === s.id).length;
    if (pictures) text('SOP', name, 'Pictures / videos', `${pictures}, not in this file`);
    d.sopDocuments.filter(x => x.sop_id === s.id).forEach(x => text('SOP', name, 'Document (not in this file)', x.file_name || x.title));
  });
  d.denialSteps.forEach(r => text('Denial steps', names.codes[r.code_id] ?? 'Code', payer(r) || 'All payers', r.steps));
  d.limits.forEach(r => text('Payer limit', payer(r), `${label(labels.limit, r.limit_type)}${r.level ? ` (level ${r.level})` : ''}`, [r.days != null && `${r.days} days`, r.measured_from && `from ${r.measured_from}`, r.notes].filter(Boolean).join(' · ')));
  d.portals.forEach(r => text('Portal link', r.label || names.software[r.software_id]?.name || payer(r) || 'Link', 'Link', [r.url || names.software[r.software_id]?.url || 'No link saved', r.access_note].filter(Boolean).join(' · ')));

  const rates = [...d.rates].sort((a, b) => payer(a).localeCompare(payer(b)) || a.code.localeCompare(b.code) || a.starts_on.localeCompare(b.starts_on)).map(r => ({
    Payer: payer(r), Plan: names.plans?.[r.plan_id] ?? '', 'Service code': codeLabel(r.code), Modifier: r.modifier ?? '', Rate: Number(r.amount), 'How it is paid': label(RATE_TYPES, r.rate_type),
    'Billed amount if lower': r.lesser_of ? 'Yes' : 'No', 'Starts on': day(r.starts_on), 'Ends on': day(r.ends_on), Note: r.notes ?? '',
  }));

  return [
    { name: 'Open work', rows: strip(openWork), open: openWork.length },
    { name: 'Finished work', rows: strip(finished), open: 0 },
    { name: 'Appeals', rows: appeals, open: d.appeals.filter(r => !appealDone(r)).length },
    { name: 'Authorizations', rows: auths, open: d.authorizations.filter(r => !authDone(r)).length },
    { name: 'Medicare', rows: strip(med), open: med.filter(m => !m.done).length },
    { name: 'Remit totals', rows: remits, open: null },
    { name: 'Contract rates', rows: rates, open: null },
    { name: 'Credentialing', rows: cred, open: null },
    { name: 'SOPs and rules', rows: rules, open: null },
  ];
}

/** Rows whose claim number has already been wiped, so the client has to match them by date and amount. */
export const removedCount = sheets => sheets.reduce((n, s) => n + s.rows.filter(r => r['Claim #'] === CLAIM_REMOVED).length, 0);

/** The Summary sheet (item / value / note). */
export function summaryRows({ client, date, sheets, extras }) {
  return [
    { Item: 'Client', Value: client, Note: '' },
    { Item: 'Prepared on', Value: date, Note: '' },
    ...sheets.map(s => ({ Item: s.name, Value: s.rows.length, Note: s.open ? `${s.open} still open` : '' })),
    { Item: 'Claim numbers already removed', Value: removedCount(sheets), Note: 'Claim numbers are wiped about 90 days after work is finished or uploaded' },
    { Item: 'Not in this file', Value: '', Note: 'The 835 files and patient details (never saved), escalation notes, SOP pictures and documents' },
    { Item: 'Not in this file', Value: '', Note: 'Work Allocation lists: they are not linked to a client' },
    ...(extras.templates ? [{ Item: 'Not in this file', Value: extras.templates, Note: 'Appeal letter templates and claim note formats made for this client' }] : []),
  ];
}

// ── Close-out (Stage 2) ────────────────────────────────────────────────────

export const SENT_METHODS = [
  { value: 'sftp', label: 'SFTP' }, { value: 'portal', label: 'Client’s portal' }, { value: 'secure_email', label: 'Encrypted email' },
  { value: 'drive', label: 'Secure shared folder' }, { value: 'other', label: 'Other secure way' },
];

/** What can be done now. h = client_handovers row (or null). */
export function closeoutSteps(h) {
  const confirmed = !!(h?.sent_on && h.sent_method && h.received_by && h.confirmed_on);
  return { file: !!h?.file_on, sent: !!h?.sent_on, confirmed, closed: !!h?.closed_at, wiped: !!h?.wiped_at, canClose: !!h?.file_on && !h.closed_at, canWipe: confirmed && !!h.closed_at && !h.wiped_at };
}

/** Problem with the typed sent / confirmed details, or null. Confirmation can be added later, but both parts together. */
export function recordProblem(r, day) {
  if (!r.sent_on || !r.sent_method) return 'Enter when and how the file was sent.';
  if (r.sent_on > day) return 'The sent date can’t be in the future.';
  const who = r.received_by?.trim();
  if (!!who !== !!r.confirmed_on) return 'Enter both who confirmed it and the date, or leave both empty for now.';
  if (r.confirmed_on && r.confirmed_on > day) return 'The confirmed date can’t be in the future.';
  if (r.confirmed_on && r.confirmed_on < r.sent_on) return 'It can’t be confirmed before it was sent.';
  return null;
}

export const sameName = (typed, name) => typed.trim().toLowerCase().replace(/\s+/g, ' ') === name.trim().toLowerCase().replace(/\s+/g, ' ');

/** Sheets with more records now than in the file that was made: [{ name, more }]. */
export const addedSince = (counts, sheets) => sheets.map(s => ({ name: s.name, more: s.rows.length - (counts?.[s.name] ?? 0) }))
  // Work moves from open to finished by itself, so the two are compared together
  .reduce((out, s) => {
    const key = ['Open work', 'Finished work'].includes(s.name) ? 'Work' : s.name;
    const at = out.find(o => o.name === key);
    if (at) at.more += s.more; else out.push({ name: key, more: s.more });
    return out;
  }, []).filter(s => s.more > 0);

/**
 * What to save when the file is made again. Not sent yet: the new counts. Already sent: nothing, unless records were added
 * since; then the sent / confirmed details are emptied, because the client doesn't have the new file yet. null = leave as it is.
 */
export function fileMadePatch(h, sheets) {
  const counts = Object.fromEntries(sheets.map(s => [s.name, s.rows.length]));
  if (h?.wiped_at) return null;
  if (!h?.sent_on) return { file_counts: counts };
  if (!addedSince(h.file_counts, sheets).length) return null;
  return { file_counts: counts, sent_on: null, sent_method: null, received_by: null, confirmed_on: null };
}

/** Which typed texts still mention one of these claim numbers. texts = [{ ref, text }] → unique refs. Very short numbers are skipped. */
export function textsWith(numbers, texts) {
  const list = [...new Set(numbers.map(n => String(n ?? '').trim().toUpperCase()).filter(n => n.length >= 4))];
  return [...new Set(texts.filter(t => { const up = String(t.text ?? '').toUpperCase(); return up && list.some(n => up.includes(n)); }).map(t => t.ref))];
}

/** The proof page: [{ head } | { label, value } | { note }]. Says only what was done. nameOf(emp_id) → name, day(value) → text. */
export function proofLines(h, { company, nameOf, day }) {
  const counts = c => Object.entries(c ?? {}).filter(([, n]) => n > 0).map(([k, n]) => `${k}: ${n}`).join(', ') || 'No records';
  const out = [
    { label: 'Client', value: h.client_name }, { label: 'Prepared by', value: company },
    { head: 'Data handed over' },
    { label: 'File made', value: h.file_on ? `${day(h.file_on)} by ${nameOf(h.file_by)}` : 'Not recorded' },
    { label: 'Records in the file', value: counts(h.file_counts) },
    { label: 'Sent', value: h.sent_on ? `${day(h.sent_on)}, ${SENT_METHODS.find(m => m.value === h.sent_method)?.label ?? ''}` : 'Not recorded' },
    { label: 'Receipt confirmed', value: h.confirmed_on ? `${day(h.confirmed_on)} by ${h.received_by}` : 'Not confirmed yet' },
    { head: 'Close-out in Helix Hub' },
    { label: 'Client closed', value: h.closed_at ? `${day(h.closed_at)} by ${nameOf(h.closed_by)}` : 'Not closed yet' },
    { label: 'Claim details wiped', value: h.wiped_at ? `${day(h.wiped_at)} by ${nameOf(h.wiped_by)}` : 'Not wiped yet' },
  ];
  if (h.wiped_at) {
    out.push({ label: 'Records wiped', value: counts(h.wiped_counts) });
    out.push({ note: 'Wiped means the claim number, authorization number, service date and authorization date fields were emptied on this client’s records in Helix Hub. This can’t be undone. Statuses, other dates, dollar amounts and totals were kept.' });
    if (h.text_refs?.length) out.push({ note: `When the fields were wiped, ${h.text_refs.length} record${h.text_refs.length === 1 ? '' : 's'} still mentioned a claim or authorization number in typed text.` });
  }
  out.push({ note: 'This page covers Helix Hub only. It doesn’t cover files already downloaded or sent, database backups, Work Allocation lists, or records saved without a client.' });
  return out;
}
