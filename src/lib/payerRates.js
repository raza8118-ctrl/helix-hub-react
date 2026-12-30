// 📑 Contract Rates, roadmap 11.4 Stage 1: loading and saving. The rules are in payerRatesCore.js. No patient data.
import { db } from './supabase';
import { logAudit } from './audit';
import { hasAccess } from './access';
import { cleanRate, rateProblem, planRate, editProblem } from './payerRatesCore';

export const canManageRates = user => hasAccess(user, 'rates_manage');
const now = () => new Date().toISOString();
const FAILED = 'Could not save. Please try again.';
const MISSING = ['42P01', 'PGRST205'];      // table not set up in this company

async function all(table, columns, narrow = q => q) {
  const out = [];
  for (let from = 0; ; from += 1000) {
    const { data, error } = await narrow(db(table).select(columns)).order('id').range(from, from + 999);
    if (error) return MISSING.includes(error.code) ? null : { error: true };
    out.push(...(data ?? []));
    if (!data || data.length < 1000) return out;
  }
}
/** Every rate, turned-off ones too. null = not set up yet, { error } = could not load. */
export const loadRates = () => all('payer_rates', '*');
export async function loadPlans() {
  const rows = await all('payer_plans', 'id,payer_id,plan_name,active');
  return Array.isArray(rows) ? rows : [];
}

const log = (user, action, r, more = {}) => logAudit({ actor: user, action, entityType: 'payer_rate', entityId: r.id,
  details: { client_id: r.client_id, payer_id: r.payer_id, code: r.code, rate_type: r.rate_type, amount: Number(r.amount), ...more } });

const setEnd = async (id, ends_on, user) => {
  const { data, error } = await db('payer_rates').update({ ends_on, updated_by: user.emp_id, updated_at: now() }).eq('id', id).select('id');
  return !error && data?.length === 1;
};
/** One client's rates, or null when they could not be read. */
export const forClient = async id => { const r = await all('payer_rates', '*', q => q.eq('client_id', id)); return Array.isArray(r) ? r : null; };

/** Adds a rate (ending the one it replaces) or changes one. Checked again against what is saved now. → { row } or { error }. */
export async function saveRate(form, item, user) {
  const v = cleanRate(form);
  const problem = rateProblem(v);
  if (problem) return { error: problem };
  const rates = await forClient(v.client_id);
  if (!rates) return { error: FAILED };
  const who = { updated_by: user.emp_id, updated_at: now() };

  if (item) {
    const clash = editProblem(rates, v, item.id);
    if (clash) return { error: clash };
    const { data, error } = await db('payer_rates').update({ ...v, ...who }).eq('id', item.id).select().single();
    if (error) return { error: FAILED };
    log(user, 'rate_edit', data, { before: Number(item.amount), before_type: item.rate_type });
    return { row: data };
  }

  const plan = planRate(rates, v);
  if (plan.problem) return { error: plan.problem };
  if (plan.ends && !await setEnd(plan.ends.rate.id, plan.ends.ends_on, user)) return { error: FAILED };
  const { data, error } = await db('payer_rates').insert({ ...plan.values, created_by: user.emp_id, ...who }).select().single();
  if (error) {
    const back = !plan.ends || await setEnd(plan.ends.rate.id, plan.ends.rate.ends_on ?? null, user);
    return { error: back ? FAILED : 'The new rate was not saved, but the old one was already ended. Please correct its end date in the list.' };
  }
  log(user, 'rate_add', data, plan.ends ? { ended: plan.ends.rate.id } : {});
  return { row: data };
}

/** Entered by mistake → turned off (kept, never used), or back on. → { ok } or { error }. */
export async function setRateActive(rate, active, user) {
  if (active) {
    const rates = await forClient(rate.client_id);
    if (!rates) return { error: FAILED };
    const clash = editProblem(rates, rate, rate.id);
    if (clash) return { error: clash };
  }
  const { data, error } = await db('payer_rates').update({ active, updated_by: user.emp_id, updated_at: now() }).eq('id', rate.id).select('id');
  if (error || data?.length !== 1) return { error: FAILED };
  log(user, active ? 'rate_on' : 'rate_off', rate);
  return { ok: true };
}

/** Saves a planned import (planImport): changes first, then each group of new rates together with the ones it ends. */
export async function saveImport(plan, stamp, user, onProgress) {
  const who = { updated_by: user.emp_id, updated_at: now() };
  let added = 0, updated = 0;
  const stop = m => { throw new Error(`${m} ${added} new and ${updated} changed rates were saved before it stopped. Import the same file again to add the rest.`); };
  for (const u of plan.updates) {
    const { data, error } = await db('payer_rates').update({ ...u.patch, ...stamp, ...who }).eq('id', u.existing.id).select('id');
    if (error || data?.length !== 1) stop('Saving stopped.');
    updated++;
  }
  for (let i = 0; i < plan.adds.length; i += 200) {
    const chunk = plan.adds.slice(i, i + 200);
    const rows = new Set(chunk.map(a => a.rowNum));
    const ends = plan.ends.filter(e => rows.has(e.by));
    const ended = [];
    let ok = true;
    for (const e of ends) { ok = await setEnd(e.id, e.ends_on, user); if (!ok) break; ended.push(e); }
    if (ok) {
      const { data, error } = await db('payer_rates').insert(chunk.map(a => ({ ...a.values, created_by: user.emp_id, ...stamp, ...who }))).select('id');
      ok = !error && data?.length === chunk.length;
    }
    if (!ok) {
      let back = true;
      for (const e of ended) back = await setEnd(e.id, e.from, user) && back;
      stop(back ? 'Saving stopped.' : 'Saving stopped, and some older rates may have been ended too early. Please check their end dates.');
    }
    added += chunk.length;
    onProgress?.(`Adding rates… ${added} of ${plan.adds.length}`);
  }
  return { added, updated };
}
