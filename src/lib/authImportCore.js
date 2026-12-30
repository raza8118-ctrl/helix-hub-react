// Excel import of current authorizations (roadmap 11.6 Stage 2). Pure (no database), so scripts/authImport.test.mjs can test it.
import { AUTH_METHODS, AUTH_SERVICES, matchOption } from './payerOptions.js';
import { END_REASONS, STATUSES, authRef, checkAuth, cleanAuth, decisionDue, isActive, isFinished, renewBy, ruleFor } from './authTrackerCore.js';

const norm = v => String(v ?? '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
const SERVICE_WORDS = {
  therapy: ['pt', 'ot', 'st', 'slp', 'pt ot', 'pt ot st', 'physical therapy', 'occupational therapy', 'speech therapy'], skilled_nursing: ['sn', 'rn', 'lpn', 'nursing', 'skilled nursing', 'skilled nurse'],
  hh_soc: ['soc', 'start of care', 'home health', 'home health soc'], hh_recert: ['recert', 'recertification', 'extension', 'home health recert'],
};
const STATUS_WORDS = {
  approved: ['approved', 'active', 'authorized', 'auth approved', 'open'], partial: ['partial', 'partially approved', 'partly approved', 'partial approval'],
  sent: ['sent', 'pending', 'submitted', 'waiting', 'in review', 'requested'], more_info: ['more info', 'more info needed', 'more information needed', 'additional info', 'pended'],
  to_send: ['to send', 'not sent', 'not sent yet', 'new', 'to do', 'needed'],
};
const fromWords = (words, v) => Object.entries(words).find(([k, list]) => norm(k) === norm(v) || list.includes(norm(v)))?.[0] ?? '';

/**
 * One row of the file → the authorization to save, or what is wrong with it. look = { clients, payers, people, rules, today, user, toDate }.
 * → { values } or { why }. Nothing from other columns is ever read, and the reasons never repeat what was typed as a number.
 */
export function readAuthRow(raw, look) {
  const v = Object.fromEntries(Object.entries(raw).map(([k, x]) => [k, String(x ?? '').trim()]));
  const only = (list, what, name) => (list.length === 1 ? list[0] : { why: list.length ? `More than one ${what} is called “${name}”` : `${what[0].toUpperCase()}${what.slice(1)} “${name}” isn’t in Helix Hub` });
  if (!v.client) return { why: 'Missing client' };
  if (!v.payer) return { why: 'Missing payer' };
  if (!v.service) return { why: 'Missing service' };
  const client = only(look.clients.filter(c => c.active !== false && (norm(c.name) === norm(v.client) || (c.code && norm(c.code) === norm(v.client)))), 'client', v.client);
  if (client.why) return { why: client.why };
  const aliases = p => (Array.isArray(p.aliases) ? p.aliases : String(p.aliases ?? '').split(','));
  const payer = only(look.payers.filter(p => p.active !== false && (norm(p.name) === norm(v.payer) || aliases(p).some(a => a && norm(a) === norm(v.payer)))), 'payer', v.payer);
  if (payer.why) return { why: payer.why };
  const service = fromWords(SERVICE_WORDS, v.service) || matchOption(AUTH_SERVICES, v.service);
  if (!service) return { why: `Unknown service “${v.service}”. Use one of: ${AUTH_SERVICES.map(s => s.label).join(', ')}` };

  const dates = {};
  for (const [key, name] of [['starts_on', 'Start date'], ['ends_on', 'End date'], ['renew_by', 'Renew by'], ['sent_on', 'Sent on'], ['decision_due', 'Decision expected'], ['decided_on', 'Decision date']]) {
    const d = v[key] ? look.toDate(v[key]) : null;
    if (v[key] && !/^20\d{2}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/.test(d ?? '')) return { why: `${name} isn’t a date (use MM/DD/YYYY)` };
    dates[key] = d;
  }
  const counts = {};
  for (const [key, name] of [['visits_requested', 'Visits asked for'], ['visits_approved', 'Visits approved'], ['visits_used', 'Visits used']]) {
    if (v[key] && !/^\d{1,4}(\.0+)?$/.test(v[key])) return { why: `${name} must be a whole number` };
    counts[key] = v[key] ? Number(v[key]) : null;
  }
  if (/^\d(\.\d+)?E\+?\d+$/i.test(v.auth_number ?? '')) return { why: 'Excel shortened the authorization number (like 1.23E+11). Format that column as Text and type it again' };
  const method = v.sent_method ? matchOption(AUTH_METHODS, v.sent_method) : '';
  if (v.sent_method && !method) return { why: `Unknown “Sent by”. Use one of: ${AUTH_METHODS.map(m => m.label).join(', ')}` };
  if (v.kind && !/^(new|initial|renewal|renew|recert|extension)$/i.test(v.kind)) return { why: '“New or renewal” must be New or Renewal' };

  let status = v.status ? fromWords(STATUS_WORDS, v.status) : v.auth_number && dates.ends_on ? 'approved' : dates.sent_on ? 'sent' : 'to_send';
  if (!status) {
    const done = [...STATUSES.filter(s => s.done).map(s => s.label), ...END_REASONS.map(r => r.label), 'expired', 'closed', 'cancelled', 'discharged'].some(x => norm(x) === norm(v.status));
    return { why: done ? 'Already finished. Only current authorizations are imported' : `Unknown status. Use one of: ${STATUSES.filter(s => !s.done).map(s => s.label).join(', ')}` };
  }
  if (status === 'approved' && counts.visits_requested && counts.visits_approved && counts.visits_approved < counts.visits_requested) status = 'partial';
  if (isActive({ status }) && dates.ends_on && dates.ends_on < look.today) return { why: 'It has already ended. Only current authorizations are imported' };

  const owner = v.owner ? look.people.filter(p => norm(p.emp_id) === norm(v.owner) || norm(p.name) === norm(v.owner)) : [look.user];
  if (owner.length !== 1) return { why: owner.length ? 'More than one person has this owner name. Use the employee ID' : 'This owner isn’t someone you can give authorizations to' };

  const rule = ruleFor(look.rules, payer.id, service);
  const values = cleanAuth({
    client_id: client.id, payer_id: payer.id, service, kind: /^(renewal|renew|recert|extension)$/i.test(v.kind) || (!v.kind && service === 'hh_recert') ? 'renewal' : 'new', auth_number: v.auth_number, status,
    ...counts, ...dates, visits_used: counts.visits_used ?? 0, used_on: counts.visits_used == null ? null : look.today, sent_method: method,
    decision_due: dates.decision_due || decisionDue(rule, dates.sent_on), renew_by: dates.renew_by || renewBy(rule, dates.starts_on, dates.ends_on), owner_emp_id: owner[0].emp_id,
  });
  const why = checkAuth(values, look.today);
  return why ? { why: why.replace(/\.$/, '') } : { values, given: Object.keys(v).filter(k => v[k] !== '') };
}

const FILL = ['visits_requested', 'visits_approved', 'visits_used', 'starts_on', 'ends_on', 'renew_by', 'sent_on', 'sent_method', 'decision_due', 'decided_on'];
const NAMES = { visits_requested: 'visits asked for', visits_approved: 'visits approved', visits_used: 'visits used', starts_on: 'start date', ends_on: 'end date', renew_by: 'renew by', sent_on: 'sent on', sent_method: 'sent by', decision_due: 'decision expected', decided_on: 'decision date' };
const overlaps = (a, b) => !a.starts_on || !b.starts_on || ((!a.ends_on || a.ends_on >= b.starts_on) && (!b.ends_on || b.ends_on >= a.starts_on));
const about = v => `${v.client_id}|${v.payer_id}|${v.service}`;

/**
 * rows = [{ rowNum, values, given, label }] · existing = every authorization of the company · mayChange(row) = this person may edit it.
 * Same one = same client, payer and number with overlapping dates. Without a number two patients can look the same, so only as many
 * rows are skipped as there are already. → { adds, updates, dups, errors }
 */
export function planAuthImport(rows, existing, { overwrite = false, mayChange = () => true, today }) {
  const adds = [], updates = [], dups = [], errors = [];
  const live = existing.filter(a => a.active !== false && !a.cleared);
  const taken = new Set();
  const number = v => String(v.auth_number ?? '').toUpperCase();
  for (const r of rows) {
    const v = r.values, n = number(v);
    if (n && adds.some(x => number(x.values) === n && x.values.client_id === v.client_id && x.values.payer_id === v.payer_id && overlaps(x.values, v))) { dups.push({ ...r, why: 'The same authorization is earlier in this file' }); continue; }
    const cur = n ? live.find(a => number(a) === n && a.client_id === v.client_id && a.payer_id === v.payer_id && overlaps(a, v))
      : live.find(a => !taken.has(a.id) && !a.auth_number && about(a) === about(v) && a.starts_on === v.starts_on && !isFinished(a));
    if (!cur) { adds.push(r); continue; }
    if (taken.has(cur.id)) { dups.push({ ...r, why: 'The same authorization is earlier in this file' }); continue; }
    taken.add(cur.id);
    if (!n) { dups.push({ ...r, why: `Looks like ${authRef(cur.id)}, already there without a number` }); continue; }
    if (isFinished(cur)) { dups.push({ ...r, why: `${authRef(cur.id)} is already finished` }); continue; }
    const patch = {};
    if (isActive(cur) && isActive(v)) {
      for (const k of FILL) {
        if (v[k] == null || !(r.given.includes(k)) || String(cur[k] ?? '') === String(v[k])) continue;
        const empty = cur[k] == null || (k === 'visits_used' && !cur.used_on && !cur.visits_used);
        if (empty || overwrite) patch[k] = v[k];
      }
      if (patch.visits_used != null) patch.used_on = today;
    }
    if (!Object.keys(patch).length) { dups.push({ ...r, why: isActive(cur) && isActive(v) ? `${authRef(cur.id)} is already there${overwrite ? ' and the same' : ''}` : `${authRef(cur.id)} is already there. Change its status on the page` }); continue; }
    if (!mayChange(cur)) { errors.push({ rowNum: r.rowNum, label: r.label, why: `${authRef(cur.id)} belongs to another team` }); continue; }
    const next = { ...cur, ...patch };
    if (isActive(next) && next.visits_requested && next.visits_approved) next.status = next.visits_approved < next.visits_requested ? 'partial' : cur.status;
    const why = checkAuth(next, today);
    if (why) { errors.push({ rowNum: r.rowNum, label: r.label, why: why.replace(/\.$/, '') }); continue; }
    updates.push({ ...r, existing: cur, patch, next, changes: Object.keys(patch).filter(k => NAMES[k]).map(k => NAMES[k]).join(', ') });
  }
  return { adds, updates, dups, errors };
}
