// Authorization Tracker (roadmap 11.6): loading and saving. The rules are in authTrackerCore.js.
// PHI: no patient name, DOB, member ID, chart number or notes. The authorization number and the start / end dates are wiped
// 90 days after it is finished. The audit log gets the action, status and service only.
import { db, S } from './supabase';
import { logAudit } from './audit';
import { hasAccess } from './access';
import { addDays, today } from './helpers';
import { checkAuth, cleanAuth, followupOf, isFinished } from './authTrackerCore';

export const AUTH_CLEAR_AFTER_DAYS = 90;
/** What is still there to wipe, and the wipe itself (also used when a client is closed). */
export const AUTH_FILLED = 'auth_number.not.is.null,starts_on.not.is.null,ends_on.not.is.null,renew_by.not.is.null';
export const AUTH_WIPE = { auth_number: null, starts_on: null, ends_on: null, renew_by: null };
const now = () => new Date().toISOString();
const changed = () => window.dispatchEvent(new Event('helix:followups-changed'));   // decisions and renewals due are in the sidebar count

/** Sees and assigns other people's authorizations (supervisors: their own team). Everyone works their own. */
export const canManageAuths = user => hasAccess(user, 'auths_manage');

/** Authorizations this person may need (all for managers, own otherwise), or null when migration 66 hasn't been run. { error } = could not load. */
export async function loadAuths(user) {
  const out = [];
  for (let from = 0; ; from += 1000) {
    let q = db('authorizations').select('*');
    if (!canManageAuths(user)) q = q.or(`owner_emp_id.eq."${user.emp_id}",created_by.eq."${user.emp_id}"`);
    const { data, error } = await q.order('id', { ascending: false }).range(from, from + 999);
    if (error) return ['42P01', 'PGRST205'].includes(error.code) ? null : { error: true };
    out.push(...(data ?? []));
    if (!data || data.length < 1000) return out;
  }
}

/** The payers' authorization rules (decision time, how long it is valid). */
export async function loadAuthRules() {
  const { data } = await db('payer_auth_rules').select('payer_id,plan_id,service,auth_required,visits_threshold,turnaround_days,valid_days,active').eq('active', true).order('id');
  return data ?? [];
}

/**
 * Saves a new authorization (no before) or a change to one. before = the row as loaded, so a change someone else made
 * meanwhile is never overwritten. → { row } or { error }.
 */
export async function saveAuth(auth, before, user) {
  const problem = checkAuth(auth, today());
  if (problem) return { error: problem };
  const row = { ...cleanAuth(auth), updated_by: user.emp_id, updated_at: now() };
  row.closed_at = isFinished(row) ? before?.closed_at ?? now() : null;
  if (!before) {
    const rows = await S.set('authorizations', { ...row, previous_id: auth.previous_id ?? null, created_by: user.emp_id });
    if (!rows?.length) return { error: auth.previous_id ? 'Not saved. The renewal may already have been started.' : 'Not saved. Please try again.' };
    logAudit({ actor: user, action: 'authorization_add', entityType: 'authorization', entityId: rows[0].id, details: { service: row.service, status: row.status, renewal: !!auth.previous_id } });
    changed();
    return { row: rows[0] };
  }
  const rows = await S.update('authorizations', row, { id: before.id, updated_at: before.updated_at });
  if (rows == null) return { error: 'Not saved. Please try again.' };
  if (!rows.length) return { error: 'Someone else changed this authorization. Close this window, check it, then try again.' };
  const moved = before.status !== row.status, given = before.owner_emp_id !== row.owner_emp_id;
  logAudit({ actor: user, action: moved ? 'authorization_status' : given ? 'authorization_assign' : 'authorization_edit', entityType: 'authorization', entityId: before.id,
    details: moved ? { from: before.status, to: row.status } : given ? { to: row.owner_emp_id } : null });
  changed();
  return { row: rows[0] };
}

/** Added by mistake → inactive (or back). Nothing is deleted; the 90 days start here too. */
export async function setAuthActive(a, active, user) {
  const rows = await S.update('authorizations', { active, closed_at: !active ? a.closed_at ?? now() : isFinished(a) ? a.closed_at : null, updated_by: user.emp_id, updated_at: now() }, { id: a.id, updated_at: a.updated_at });
  if (!rows?.length) return false;
  logAudit({ actor: user, action: active ? 'authorization_activate' : 'authorization_deactivate', entityType: 'authorization', entityId: a.id });
  changed();
  return true;
}

/** Wipes the number and dates of authorizations finished more than 90 days ago (run when the page opens). → how many. */
export async function clearOldAuths(user) {
  const cutoff = new Date(`${addDays(today(), -AUTH_CLEAR_AFTER_DAYS)}T00:00:00`).toISOString();
  const { data, error } = await db('authorizations').update({ ...AUTH_WIPE, cleared: true, updated_at: now() })
    .eq('cleared', false).lt('closed_at', cutoff).select('id');
  if (error || !data?.length) return 0;
  logAudit({ actor: user, action: 'authorization_clear', entityType: 'authorization', details: { count: data.length } });
  return data.length;
}

/** Every authorization of the company (the import has to recognise the ones that are already there), or null. */
export async function loadAllAuths() {
  const out = [];
  for (let from = 0; ; from += 1000) {
    const { data, error } = await db('authorizations').select('*').order('id').range(from, from + 999);
    if (error) return null;
    out.push(...(data ?? []));
    if (!data || data.length < 1000) return out;
  }
}

/** Saves an import preview (see authImportCore.js). An authorization someone changed meanwhile is left alone. → { added, updated, not_updated } */
export async function saveAuthImport({ adds, updates }, user, onProgress) {
  const stamp = { updated_by: user.emp_id, updated_at: now() };
  let added = 0, updated = 0;
  for (let i = 0; i < adds.length; i += 200) {
    const chunk = adds.slice(i, i + 200).map(r => ({ ...r.values, ...stamp, created_by: user.emp_id }));
    const { data, error } = await db('authorizations').insert(chunk).select('id');
    if (error) throw new Error(`The import stopped: ${added} of ${adds.length} new ones were saved. Import the same file again to add the rest.`);
    added += data?.length ?? 0;
    onProgress?.(`Adding authorizations… ${added} of ${adds.length}`);
  }
  for (const u of updates) {
    const { data } = await db('authorizations').update({ ...cleanAuth(u.next), ...stamp }).eq('id', u.existing.id).eq('updated_at', u.existing.updated_at).select('id');
    updated += data?.length ?? 0;
    onProgress?.(`Updating… ${updated} of ${updates.length}`);
  }
  changed();
  return { added, updated, not_updated: updates.length - updated };
}

/**
 * Rows for authResults(), for people with “View reports”: the whole company, without authorization numbers.
 * null = migration 66 hasn't been run; { error } = could not load.
 */
export async function loadAuthResults({ from, to }, user) {
  const out = [];
  for (let at = 0; ; at += 1000) {
    const { data, error } = await db('authorizations')
      .select('id,client_id,payer_id,service,previous_id,visits_requested,visits_approved,ends_on,no_renewal,sent_on,decided_on,decision,end_reason,status,owner_emp_id,created_by,closed_at,active')
      .eq('active', true).order('id').range(at, at + 999);
    if (error) return at === 0 && ['42P01', 'PGRST205'].includes(error.code) ? null : { error: 'The authorizations could not be loaded. Please try again.' };
    out.push(...(data ?? []));
    if (!data || data.length < 1000) break;
  }
  logAudit({ actor: user, action: 'report_view', entityType: 'report', details: { report: 'authorization_results', from, to } });
  return out;
}

/**
 * What these people have to follow up on their authorizations: [{ row, due, what, field }]. An error just means the tracker isn't
 * set up. A renewal can belong to someone else, so the renewals are looked up separately.
 */
export async function authFollowups(empIds) {
  const { data, error } = await db('authorizations').select('*').eq('active', true).eq('cleared', false).in('owner_emp_id', empIds).in('status', ['to_send', 'sent', 'more_info', 'approved', 'partial']);
  if (error || !data?.length) return [];
  const ids = data.filter(a => ['approved', 'partial'].includes(a.status)).map(a => a.id);
  const chunks = [];
  for (let i = 0; i < ids.length; i += 200) chunks.push(ids.slice(i, i + 200));
  const renewals = (await Promise.all(chunks.map(c => db('authorizations').select('id,previous_id,status,active').in('previous_id', c)))).flatMap(r => r.data ?? []);
  return data.map(a => ({ row: a, ...followupOf(a, renewals, today()) })).filter(f => f.due);
}
