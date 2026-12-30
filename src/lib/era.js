// Remits (ERA / 835), roadmap 11.1 Stage 1: read in the browser, save amounts and codes only.
// PHI: the 835 file stays in this browser. No patient details, claim numbers, dates of service or file names are saved
// with a remit or logged (see lib/era835.js). claim_no is only the claim's position in the payment. Stage 3: denied claims
// can be sent to the Smart Worklist, which keeps the payer's claim number and dates of service under its 90-day rule.
import { db, S } from './supabase';
import { logAudit } from './audit';
import { hasAccess } from './access';
import { findCode } from './denials';
import { matchPayerName, addDeadlines, saveWorklist } from './worklist';
import { parse835, totalsByCode } from './era835';
import { isPdf, readEobPdf } from './eobPdf';
import { loadAppealResults } from './appealTracker';

export const canManageEra = user => hasAccess(user, 'era_manage');
const MAX_MB = 50;
const now = () => new Date().toISOString();

export const PLB_LABELS = {
  WO: 'Overpayment recovery', FB: 'Forwarding balance', L6: 'Interest', 72: 'Refund', CS: 'Adjustment', 50: 'Late filing penalty',
  51: 'Interest penalty', AP: 'Advance payment', B2: 'Rebate', IR: 'IRS withholding', J1: 'Non-reimbursable', LE: 'Levy', PL: 'Payment final',
};

async function fingerprintOf(text) {
  const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return [...new Uint8Array(hash)].map(b => b.toString(16).padStart(2, '0')).join('');
}

/** Reads the picked files: 835, or a PDF EOB (11.5), which is turned into 835 text first. → { payments (with payer_id matched and a fingerprint), errors: [{ name, message }] } */
export async function readEraFiles(files, payers) {
  const payments = [], errors = [];
  const seen = new Set();
  for (const file of files) {
    if (file.size > MAX_MB * 1024 * 1024) { errors.push({ name: file.name, message: `Larger than ${MAX_MB} MB.` }); continue; }
    const pdf = isPdf(file);
    let r;
    try {
      const eob = pdf ? await readEobPdf(file) : { text: await file.text() };
      r = eob.error ? eob : parse835(eob.text);
    } catch { r = { error: 'This file could not be read.' }; }
    if (r.error) { errors.push({ name: file.name, message: r.error }); continue; }
    for (const { canonical, ...p } of r.payments) {
      const fingerprint = await fingerprintOf(canonical);
      payments.push({ ...p, from_pdf: pdf, fingerprint, repeat: seen.has(fingerprint), payer_id: matchPayerName(payers, p.payer_name)?.id ?? null });
      seen.add(fingerprint);
    }
  }
  return { payments, errors };
}

/** Same date and amount. A $0 remit has no amount to go by, so its claims and billed amount have to match too. */
const sameMoney = (a, b) => a.paid_on === b.paid_on && Number(a.payment_total) === Number(b.payment_total)
  && (Number(a.payment_total) !== 0 || (a.claim_count === b.claim_count && Number(a.billed) === Number(b.billed)));

/**
 * Marks what is already saved: saved = the same remit; similar = 'saved' (this client has one with the same date and amount,
 * e.g. its 835 or PDF, or from another portal) or 'files' (a PDF next to such a payment in the picked files).
 */
export function markSaved(payments, saved, clientId) {
  const live = saved.filter(f => f.active && f.status === 'saved');
  return payments.map((p, i) => {
    const same = live.find(f => f.fingerprint === p.fingerprint) ?? null;
    const twin = p.from_pdf && !p.repeat && payments.some((x, n) => n !== i && !x.repeat && (!x.from_pdf || n < i) && sameMoney(x, p));
    const similar = same ? null : live.some(f => f.client_id === clientId && sameMoney(f, p)) ? 'saved' : twin ? 'files' : null;
    return { ...p, saved: same, similar };
  });
}

/** Codes in the remits that the Denial library doesn't have yet: [{ code, reason: bool }]. Denials only. */
export function missingCodes(payments, codes) {
  const out = new Set();
  totalsByCode(payments).filter(t => t.is_denial && t.reason !== '?').forEach(t => { if (!findCode(codes, { type: 'carc', code: t.reason })) out.add(t.reason); });
  payments.forEach(p => p.claims.forEach(c => c.adjustments.filter(a => a.is_denial).forEach(a => a.remarks.forEach(r => {
    if (!findCode(codes, { type: 'rarc', code: r })) out.add(r);
  }))));
  return [...out].sort();
}

/** Saved payments, newest first, or null when migration 60 hasn't been run. */
export async function loadEraFiles() {
  const out = [];
  for (let from = 0; ; from += 1000) {
    const { data, error } = await db('era_files').select('*').order('id', { ascending: false }).range(from, from + 999);
    if (error) return from ? out : null;
    out.push(...data);
    if (data.length < 1000) return out;
  }
}

async function insertAll(table, rows, onRows) {
  for (let i = 0; i < rows.length; i += 500) {
    const chunk = rows.slice(i, i + 500);
    const r = await S.set(table, chunk);
    if (r?.length !== chunk.length) return false;
    onRows?.(chunk.length);
  }
  return true;
}

/**
 * Saves one payment. It only counts once every row has arrived (status 'saving' → 'saved'); if something fails it is
 * marked failed and inactive, so half a remit is never in the totals. → { ok } or { error }.
 */
async function savePayment(p, check, clientId, user, onRows) {
  const rows = await S.set('era_files', {
    client_id: clientId, payer_id: p.payer_id, payer_name: p.payer_name?.slice(0, 120) ?? null, paid_on: p.paid_on, method: p.method,
    payment_total: p.payment_total, provider_adj: p.provider_adj, provider_codes: p.provider_codes, claim_count: p.claim_count,
    denied_count: p.denied_count, partial_count: p.partial_count, billed: p.billed, paid: p.paid, denied: p.denied,
    balanced: p.balanced, difference: p.difference, fingerprint: p.fingerprint, status: 'saving', uploaded_by: user.emp_id, updated_by: user.emp_id,
  });
  const id = rows?.[0]?.id;
  if (!id) return { error: 'Could not save this payment.' };
  const base = { file_id: id, client_id: clientId, payer_id: p.payer_id, paid_on: p.paid_on };
  const claims = p.claims.map(c => ({
    ...base, claim_no: c.claim_no, outcome: c.outcome, status_code: c.status_code, billed: c.billed, allowed: c.allowed, paid: c.paid,
    patient_resp: c.patient_resp, denied: c.denied,
  }));
  const adjustments = p.claims.flatMap(c => c.adjustments.map(a => ({ ...base, claim_no: c.claim_no, ...a })));
  const all = await insertAll('era_claims', claims, onRows) && await insertAll('era_adjustments', adjustments, onRows)
    && await insertAll('era_rate_checks', checkRows(check).map(r => ({ ...base, ...r })), onRows);
  const done = all && await S.update('era_files', { status: 'saved', updated_at: now() }, { id });
  if (!done?.length) {
    await S.update('era_files', { status: 'failed', active: false, updated_at: now() }, { id });
    return { error: 'Not everything arrived, so this payment was not counted. Please upload it again.' };
  }
  logAudit({ actor: user, action: 'era_upload', entityType: 'era_file', entityId: id,
    details: { client_id: clientId, payer_id: p.payer_id, claims: p.claim_count, denied: p.denied_count, partial: p.partial_count, balanced: p.balanced, from_pdf: !!p.from_pdf, underpaid: check?.counts.short ?? 0, short: check?.short ?? 0 } });
  return { ok: true };
}

/** Rows of the contract rate check that are saved with the remit. A client without any contract rates has none. */
const checkRows = check => (check?.hasRates ? check.claims.flatMap(c => c.rows.map(r => ({ claim_no: c.claim_no, ...r }))) : []);

/** Saves every payment in turn (checks[i] = the contract rate check of payments[i]). → { saved, failed: [{ payer_name, error }] } */
export async function saveEra(payments, checks, clientId, user, onProgress) {
  const total = payments.reduce((s, p) => s + p.claims.length + p.claims.reduce((n, c) => n + c.adjustments.length, 0), 0)
    + checks.reduce((s, c) => s + checkRows(c).length, 0);
  let done = 0, saved = 0;
  const failed = [];
  for (const [i, p] of payments.entries()) {
    const r = await savePayment(p, checks[i], clientId, user, n => { done += n; onProgress?.(total ? Math.round((done / total) * 100) : 100); });
    if (r.ok) saved++; else failed.push({ fingerprint: p.fingerprint, payer_name: p.payer_name, error: r.error });
  }
  return { saved, failed };
}

/** May send denied claims to the Smart Worklist (same people who can upload a worklist). */
export const canSendDenials = user => hasAccess(user, 'worklist_manage');

/**
 * Makes one Smart Worklist from the denied (and underpaid) claims of saved payments, with the usual deadlines.
 * items = workItems() of those payments.
 * → { sent, expected } or { error } (nothing was made, safe to try again).
 */
export async function sendDenials(items, clientId, { name, team, countTask }, user) {
  if (!items.length) return { sent: 0, expected: 0 };
  let wl;
  try {
    wl = await saveWorklist({ name, client_id: clientId, team: team || null, count_task: countTask || null, dropped_columns: 0 }, await addDeadlines(items, clientId), user);
  } catch { wl = null; }
  if (!wl) return { error: 'The worklist could not be made.' };
  const { count, error } = await db('worklist_items').select('id', { count: 'exact', head: true }).eq('worklist_id', wl.id);
  return { sent: error ? items.length : count ?? 0, expected: items.length };
}

/** Wrong upload → inactive (kept, not counted), or back to active. → true / false */
export async function setEraActive(file, active, user) {
  const ok = await S.update('era_files', { active, updated_by: user.emp_id, updated_at: now() }, { id: file.id });
  if (!ok?.length) return false;
  logAudit({ actor: user, action: active ? 'era_activate' : 'era_deactivate', entityType: 'era_file', entityId: file.id });
  return true;
}

// ── Denial Dashboard (Stage 2) ──────────────────────────────────────────────

/** Every row of a query (the server returns at most 1,000 per request), five requests at a time. Throws on an error. */
async function readAll(query) {
  const first = await query({ count: 'exact' }).range(0, 999);
  if (first.error) throw first.error;
  const out = [...first.data];
  const starts = [];
  for (let from = 1000; from < (first.count ?? 0); from += 1000) starts.push(from);
  for (let i = 0; i < starts.length; i += 5) {
    const pages = await Promise.all(starts.slice(i, i + 5).map(from => query({}).range(from, from + 999)));
    pages.forEach(p => { if (p.error) throw p.error; out.push(...p.data); });
  }
  return out;
}

/** Rows for eraDashboard() between two payment dates. null = migration 60 hasn't been run; { error } = could not load. */
export async function loadEraDashboard({ from, to }, user) {
  const files = await loadEraFiles();
  if (!files) return null;
  try {
    const [adjustments, notCounted] = await Promise.all([
      readAll(opts => db('era_adjustments').select('file_id,claim_no,group_code,reason_code,remarks,amount,is_denial', opts)
        .eq('is_denial', true).gte('paid_on', from).lte('paid_on', to).order('id')),
      readAll(opts => db('era_claims').select('file_id', opts)
        .in('outcome', ['reversal', 'info']).gte('paid_on', from).lte('paid_on', to).order('id')),
    ]);
    logAudit({ actor: user, action: 'report_view', entityType: 'report', details: { report: 'denial_dashboard', from, to } });
    return { files, adjustments, notCounted };
  } catch {
    return { error: 'The remits could not be loaded. Please try again.' };
  }
}

// ── Underpayment results (roadmap 11.4 Stage 3) ─────────────────────────────

/** Rows for underpaymentResults() between two payment dates. null = migration 65 hasn't been run; { error } = could not load. */
export async function loadUnderpayments({ from, to }, user) {
  const probe = await db('era_rate_checks').select('id').limit(1);
  if (probe.error) return ['42P01', 'PGRST205'].includes(probe.error.code) ? null : { error: 'The results could not be loaded. Please try again.' };
  try {
    const [files, checks, appeals] = await Promise.all([
      readAll(opts => db('era_files').select('id,client_id,payer_id,payer_name,paid_on,status,active', opts).gte('paid_on', from).lte('paid_on', to).order('id')),
      readAll(opts => db('era_rate_checks').select('file_id,claim_no,proc_code,rev_code,modifier,result,why,lines,billed,allowed,expected,short', opts)
        .gte('paid_on', from).lte('paid_on', to).order('id')),
      loadAppealResults({ from, to }, user, 'underpayments'),            // also writes the audit entry
    ]);
    return { files, checks, appeals: Array.isArray(appeals) ? appeals : null };
  } catch {
    return { error: 'The results could not be loaded. Please try again.' };
  }
}
