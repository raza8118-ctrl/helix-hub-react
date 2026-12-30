// Appeal Tracker (roadmap 11.2): loading and saving. The rules are in appealTrackerCore.js.
// PHI: no patient name, DOB, member ID, dates of service, letter or notes. The claim number is wiped 90 days after the
// appeal is finished. The audit log gets the action, status and level only.
import { db, S } from './supabase';
import { logAudit } from './audit';
import { hasAccess } from './access';
import { addDays, today } from './helpers';
import { checkAppeal, claimProblem, cleanAppeal, isFinished } from './appealTrackerCore';

export const APPEAL_CLEAR_AFTER_DAYS = 90;
const now = () => new Date().toISOString();
const changed = () => window.dispatchEvent(new Event('helix:followups-changed'));   // decisions due are in the sidebar count
const OPEN = ['to_send', 'sent', 'received'];

/** Sees and assigns other people's appeals (supervisors: their own team). Everyone works their own. */
export const canManageAppeals = user => hasAccess(user, 'appeals_manage');

/** Appeals this person may need (all for managers, own otherwise), or null when migration 61 hasn't been run. */
export async function loadAppeals(user) {
  const out = [];
  for (let from = 0; ; from += 1000) {
    let q = db('appeals').select('*');
    if (!canManageAppeals(user)) q = q.or(`owner_emp_id.eq."${user.emp_id}",created_by.eq."${user.emp_id}"`);
    const { data, error } = await q.order('id', { ascending: false }).range(from, from + 999);
    if (error) return from === 0 ? null : out;
    out.push(...(data ?? []));
    if (!data || data.length < 1000) return out;
  }
}

/**
 * Saves a new appeal (no id) or a change to one. before = the row as loaded, so a change someone else made meanwhile
 * is never overwritten. → { row } or { error }.
 */
export async function saveAppeal(appeal, before, user) {
  const problem = checkAppeal(appeal, today());
  if (problem) return { error: problem };
  const row = { ...cleanAppeal(appeal), updated_by: user.emp_id, updated_at: now() };
  row.closed_at = isFinished(row) ? before?.closed_at ?? now() : null;
  if (!before) {
    const rows = await S.set('appeals', { ...row, previous_id: appeal.previous_id ?? null, worklist_item_id: appeal.worklist_item_id ?? null, created_by: user.emp_id });
    if (!rows?.length) return { error: appeal.previous_id ? 'Not saved. The next level may already have been started.' : 'Not saved. Please try again.' };
    logAudit({ actor: user, action: 'appeal_add', entityType: 'appeal', entityId: rows[0].id, details: { level: row.level, status: row.status, next_level: !!appeal.previous_id, from_worklist: !!appeal.worklist_item_id } });
    changed();
    return { row: rows[0] };
  }
  const rows = await S.update('appeals', row, { id: before.id, updated_at: before.updated_at });
  if (rows == null) return { error: 'Not saved. Please try again.' };
  if (!rows.length) return { error: 'Someone else changed this appeal. Close this window, check it, then try again.' };
  const moved = before.status !== row.status, given = before.owner_emp_id !== row.owner_emp_id;
  logAudit({ actor: user, action: moved ? 'appeal_status' : given ? 'appeal_assign' : 'appeal_edit', entityType: 'appeal', entityId: before.id, details: moved ? { from: before.status, to: row.status } : given ? { to: row.owner_emp_id } : null });
  changed();
  return { row: rows[0] };
}

/** Open appeals for this claim number, anyone's (to warn before adding it twice). → [{ id, status, owner_emp_id }] */
export async function openAppealsFor(claimNumber, exceptId = null) {
  const claim = String(claimNumber ?? '').trim();
  if (!claim || claimProblem(claim)) return [];
  const { data } = await db('appeals').select('id,status,owner_emp_id').eq('active', true).in('status', OPEN).ilike('claim_number', claim).limit(5);
  return (data ?? []).filter(a => a.id !== exceptId);
}

/**
 * Rows for appealResults(), for people with “View reports”: the whole company, without claim numbers or owners.
 * null = migration 61 hasn't been run; { error } = could not load.
 */
export async function loadAppealResults({ from, to }, user, report = 'appeal_results') {
  const out = [];
  for (let at = 0; ; at += 1000) {
    const { data, error } = await db('appeals')
      .select('id,client_id,payer_id,payer_name,denial_code,level,amount,recovered,status,sent_on,decided_on,closed_at,active')
      .eq('active', true).or(`and(decided_on.gte.${from},decided_on.lte.${to}),status.in.(sent,received,withdrawn)`).order('id').range(at, at + 999);
    if (error) return at === 0 && ['42P01', 'PGRST205'].includes(error.code) ? null : { error: 'The appeals could not be loaded. Please try again.' };
    out.push(...(data ?? []));
    if (!data || data.length < 1000) break;
  }
  logAudit({ actor: user, action: 'report_view', entityType: 'report', details: { report, from, to } });
  return out;
}

/** The latest appeal made from each worklist claim: { worklist_item_id: { id, status } }. */
export async function trackedItems(itemIds) {
  const chunks = [];
  for (let i = 0; i < itemIds.length; i += 200) chunks.push(itemIds.slice(i, i + 200));
  const got = await Promise.all(chunks.map(ids => db('appeals').select('id,status,worklist_item_id').eq('active', true).in('worklist_item_id', ids).order('id')));
  return Object.fromEntries(got.flatMap(r => r.data ?? []).map(a => [a.worklist_item_id, a]));
}

/** Added by mistake → inactive (or back). Nothing is deleted; the 90 days for the claim number start here too. */
export async function setAppealActive(a, active, user) {
  const rows = await S.update('appeals', { active, closed_at: !active ? a.closed_at ?? now() : isFinished(a) ? a.closed_at : null, updated_by: user.emp_id, updated_at: now() }, { id: a.id, updated_at: a.updated_at });
  if (!rows?.length) return false;
  logAudit({ actor: user, action: active ? 'appeal_activate' : 'appeal_deactivate', entityType: 'appeal', entityId: a.id });
  changed();
  return true;
}

/** Wipes the claim number of appeals finished more than 90 days ago (run when the page opens). → how many. */
export async function clearOldAppeals(user) {
  const cutoff = new Date(`${addDays(today(), -APPEAL_CLEAR_AFTER_DAYS)}T00:00:00`).toISOString();
  const { data, error } = await db('appeals').update({ claim_number: null, cleared: true, updated_at: now() })
    .eq('cleared', false).not('claim_number', 'is', null).lt('closed_at', cutoff).select('id');
  if (error || !data?.length) return 0;
  logAudit({ actor: user, action: 'appeal_clear', entityType: 'appeal', details: { count: data.length } });
  return data.length;
}
