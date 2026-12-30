// Authorization Tracker (roadmap 11.6): loading and saving. The rules are in authTrackerCore.js.
// PHI: no patient name, DOB, member ID, chart number or notes. The authorization number and the start / end dates are wiped
// 90 days after it is finished. The audit log gets the action, status and service only.
import { db, S } from './supabase';
import { logAudit } from './audit';
import { hasAccess } from './access';
import { addDays, today } from './helpers';
import { checkAuth, cleanAuth, isFinished } from './authTrackerCore';

export const AUTH_CLEAR_AFTER_DAYS = 90;
/** What is still there to wipe, and the wipe itself (also used when a client is closed). */
export const AUTH_FILLED = 'auth_number.not.is.null,starts_on.not.is.null,ends_on.not.is.null,renew_by.not.is.null';
export const AUTH_WIPE = { auth_number: null, starts_on: null, ends_on: null, renew_by: null };
const now = () => new Date().toISOString();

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
    return { row: rows[0] };
  }
  const rows = await S.update('authorizations', row, { id: before.id, updated_at: before.updated_at });
  if (rows == null) return { error: 'Not saved. Please try again.' };
  if (!rows.length) return { error: 'Someone else changed this authorization. Close this window, check it, then try again.' };
  const moved = before.status !== row.status, given = before.owner_emp_id !== row.owner_emp_id;
  logAudit({ actor: user, action: moved ? 'authorization_status' : given ? 'authorization_assign' : 'authorization_edit', entityType: 'authorization', entityId: before.id,
    details: moved ? { from: before.status, to: row.status } : given ? { to: row.owner_emp_id } : null });
  return { row: rows[0] };
}

/** Added by mistake → inactive (or back). Nothing is deleted; the 90 days start here too. */
export async function setAuthActive(a, active, user) {
  const rows = await S.update('authorizations', { active, closed_at: !active ? a.closed_at ?? now() : isFinished(a) ? a.closed_at : null, updated_by: user.emp_id, updated_at: now() }, { id: a.id, updated_at: a.updated_at });
  if (!rows?.length) return false;
  logAudit({ actor: user, action: active ? 'authorization_activate' : 'authorization_deactivate', entityType: 'authorization', entityId: a.id });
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
