// Contract rate rules, roadmap 11.4. Pure (no database), so scripts/payerRates.test.mjs can test them. No patient data.

export const RATE_TYPES = [
  { value: 'visit',   label: 'Per visit',     each: 'per visit' },
  { value: 'unit',    label: 'Per unit',      each: 'per unit' },
  { value: 'day',     label: 'Per day',       each: 'per day' },
  { value: 'percent', label: '% of billed',   each: 'of billed' },
];
export const ALL_CODE = 'ALL';        // every service without its own rate, only for % of billed

const usd = n => Number(n).toLocaleString('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 4 });
export const rateText = r => (r.rate_type === 'percent' ? `${Number(r.amount)}% of billed` : `${usd(r.amount)} ${RATE_TYPES.find(t => t.value === r.rate_type)?.each ?? ''}`.trim());
export const codeLabel = code => (code === ALL_CODE ? 'All other services' : code);

export const realDate = d => {
  if (!/^20\d{2}-\d{2}-\d{2}$/.test(d ?? '')) return false;
  const t = new Date(`${d}T00:00:00Z`);
  return !Number.isNaN(t.getTime()) && t.toISOString().slice(0, 10) === d;
};
const plusDays = (d, n) => { const t = new Date(`${d}T00:00:00Z`); t.setUTCDate(t.getUTCDate() + n); return t.toISOString().slice(0, 10); };
const us = d => { const [y, m, day] = d.split('-'); return `${m}/${day}/${y}`; };

/** "g0299" → "G0299"; "421" → "0421" (Excel drops the zero of a revenue code). */
export function cleanCode(v) {
  const s = String(v ?? '').trim().toUpperCase().replace(/\s+/g, '');
  return /^\d{3}$/.test(s) ? `0${s}` : s;
}
/** "kx, gp" → "GP KX": several modifiers always in the same order. */
export const cleanModifier = v => [...new Set(String(v ?? '').toUpperCase().split(/[^A-Z0-9]+/).filter(Boolean))].sort().join(' ');
/** "$1,085.50" or "80%" → number, or null. */
export function toAmount(v) {
  const s = String(v ?? '').trim().replace(/[$,%\s]/g, '');
  return /^\d+(\.\d+)?$|^\.\d+$/.test(s) ? Number(s) : null;
}

/** What a person or a file typed → the values that are saved. */
export function cleanRate(v) {
  const rate_type = v.rate_type || '';
  return {
    client_id: v.client_id ? Number(v.client_id) : null, payer_id: v.payer_id ? Number(v.payer_id) : null, plan_id: v.plan_id ? Number(v.plan_id) : null,
    code: cleanCode(v.code), modifier: cleanModifier(v.modifier), rate_type, amount: typeof v.amount === 'number' ? v.amount : toAmount(v.amount),
    lesser_of: rate_type !== 'percent' && !!v.lesser_of, starts_on: v.starts_on || null, ends_on: v.ends_on || null, notes: String(v.notes ?? '').trim() || null,
  };
}

/** '' or why a cleaned rate can't be saved. */
export function rateProblem(v) {
  if (!v.client_id) return 'Choose a client.';
  if (!v.payer_id) return 'Choose a payer.';
  if (!v.code) return 'Enter the service code.';
  if (v.code !== ALL_CODE && !/^(\d{4}|[A-Z0-9]{5})$/.test(v.code)) return 'The service code must be 5 characters (like G0299) or a 4-digit revenue code (like 0421).';
  if (v.modifier && !v.modifier.split(' ').every(m => /^[A-Z0-9]{2}$/.test(m))) return 'Modifiers have 2 characters, like GP. Put a space between several.';
  if (!RATE_TYPES.some(t => t.value === v.rate_type)) return 'Choose how the rate is paid (per visit, per unit, per day or % of billed).';
  if (v.code === ALL_CODE && v.rate_type !== 'percent') return '“All other services” only works with % of billed.';
  if (v.code === ALL_CODE && v.modifier) return '“All other services” can’t have a modifier.';
  if (v.amount == null || !(v.amount > 0)) return 'Enter an amount above 0.';
  if (v.rate_type === 'percent' && (v.amount > 100 || v.amount < 1)) return 'The percent must be between 1 and 100 (type 80 for 80%).';
  if (v.rate_type !== 'percent' && v.amount > 1000000) return 'That amount looks too high. Please check it.';
  if (!realDate(v.starts_on)) return 'Enter the date the rate starts.';
  if (v.ends_on && !realDate(v.ends_on)) return 'The end date isn’t a real date.';
  if (v.ends_on && v.ends_on < v.starts_on) return 'The end date is before the start date.';
  return '';
}

export const rateKey = r => [r.client_id, r.payer_id, r.plan_id ?? 0, r.code, r.modifier ?? ''].join('|');
const meets = (a, b) => a.starts_on <= (b.ends_on ?? '9999') && b.starts_on <= (a.ends_on ?? '9999');

/**
 * What saving a new rate (v, cleaned) does to the ones already there.
 * → { problem, same } or { values, ends: { rate, ends_on } | null, notes: [] }. A new rate ends the one running on its
 * start date; when a later rate already exists, the new one ends the day before it.
 */
export function planRate(rates, v) {
  const others = rates.filter(r => r.active !== false && rateKey(r) === rateKey(v)).sort((a, b) => a.starts_on.localeCompare(b.starts_on));
  const same = others.find(r => r.starts_on === v.starts_on);
  if (same) return { problem: `A rate for this service already starts on ${us(v.starts_on)} (${rateText(same)}). Edit that one instead.`, same };
  const next = others.find(r => r.starts_on > v.starts_on);
  if (next && v.ends_on && v.ends_on >= next.starts_on) return { problem: `Another rate starts on ${us(next.starts_on)} (${rateText(next)}). This one must end before that.` };
  const values = next && !v.ends_on ? { ...v, ends_on: plusDays(next.starts_on, -1) } : v;
  const before = others.findLast(r => r.starts_on < v.starts_on && (r.ends_on ?? '9999') >= v.starts_on) ?? null;
  const notes = [];
  if (before) notes.push(`The current rate (${rateText(before)}) will end on ${us(plusDays(v.starts_on, -1))}.`);
  if (values !== v) notes.push(`This rate will end on ${us(values.ends_on)}, because another one starts the day after.`);
  if (before && values.ends_on && (before.ends_on ?? '9999') > values.ends_on && !(next && plusDays(values.ends_on, 1) === next.starts_on)) notes.push(`After ${us(values.ends_on)} there will be no rate for this service.`);
  return { values, ends: before ? { rate: before, ends_on: plusDays(v.starts_on, -1) } : null, notes };
}

/** '' or why a saved rate can't be changed to v (or turned back on): it must not run at the same time as another one. */
export function editProblem(rates, v, id) {
  const hit = rates.find(r => r.active !== false && r.id !== id && rateKey(r) === rateKey(v) && meets(r, v));
  return hit ? `This would overlap the rate from ${us(hit.starts_on)}${hit.ends_on ? ` to ${us(hit.ends_on)}` : ''} (${rateText(hit)}). Change the dates.` : '';
}

/** The rate that was ended the day before r started, or null: it stays ended when r is turned off. */
export const endedBy = (rates, r) => rates.find(x => x.active !== false && x.id !== r.id && rateKey(x) === rateKey(r) && x.ends_on === plusDays(r.starts_on, -1)) ?? null;

const SAVED = ['rate_type', 'amount', 'lesser_of', 'ends_on', 'notes'];
const text = v => (v == null ? '' : typeof v === 'number' || (/^\d+(\.\d+)?$/.test(v) && !/^0\d/.test(v)) ? String(Number(v)) : String(v));

/**
 * A file's rows (cleaned and checked: [{ rowNum, values, label }]) against the saved rates, oldest start date first.
 * → { adds: [{ rowNum, label, values }], ends: [{ id, from, ends_on, by }], updates: [{ rowNum, label, existing, patch, changes }], dups, errors }.
 * The same start date with other values is only changed when overwrite is on.
 */
export function planImport(rates, rows, { overwrite = false } = {}) {
  const now = rates.filter(r => r.active !== false).map(r => ({ ...r }));
  const adds = [], updates = [], dups = [], errors = [], ends = new Map();
  for (const row of [...rows].sort((a, b) => a.values.starts_on.localeCompare(b.values.starts_on) || a.rowNum - b.rowNum)) {
    const { rowNum, values, label } = row;
    const plan = planRate(now, values);
    if (plan.same) {
      if (plan.same.fresh) { dups.push({ rowNum, label, why: 'The same service and start date appear earlier in this file' }); continue; }
      const patch = Object.fromEntries(SAVED.filter(k => text(values[k]) !== text(plan.same[k]) && (values[k] != null || k === 'lesser_of')).map(k => [k, values[k]]));
      if (!Object.keys(patch).length) { dups.push({ rowNum, label, why: 'Already the same' }); continue; }
      if (!overwrite) { dups.push({ rowNum, label, why: `A different rate already starts that day (${rateText(plan.same)}). Tick “Overwrite existing values” to change it` }); continue; }
      const changed = { ...plan.same, ...patch };
      const problem = editProblem(now, changed, plan.same.id);
      if (problem) { errors.push({ rowNum, label, why: problem }); continue; }
      updates.push({ rowNum, label, values, existing: rates.find(r => r.id === plan.same.id), patch, changes: `${rateText(plan.same)} → ${rateText(changed)}` });
      Object.assign(plan.same, patch);
      continue;
    }
    if (plan.problem) { errors.push({ rowNum, label, why: plan.problem }); continue; }
    if (plan.ends) {
      const r = plan.ends.rate;
      if (!r.fresh) ends.set(r.id, { id: r.id, from: ends.get(r.id)?.from ?? r.ends_on ?? null, ends_on: plan.ends.ends_on, by: rowNum });
      r.ends_on = plan.ends.ends_on;                 // a row of this file is changed here too, before it is saved
    }
    const added = { ...plan.values, active: true, fresh: true };
    now.push(added);
    adds.push({ rowNum, label, values: added });
  }
  return { adds: adds.map(a => ({ ...a, values: Object.fromEntries(Object.entries(a.values).filter(([k]) => k !== 'fresh' && k !== 'active')) })), ends: [...ends.values()], updates, dups, errors };
}

export const RATE_STATES = { current: 'Current', future: 'Starts later', ended: 'Ended', off: 'Turned off' };
export const rateState = (r, today) => (r.active === false ? 'off' : r.starts_on > today ? 'future' : r.ends_on && r.ends_on < today ? 'ended' : 'current');
