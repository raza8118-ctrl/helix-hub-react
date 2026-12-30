// 📤 Client Handover, roadmap 11.3: everything held for one client, read for the handover file, and the close-out steps
// (record, close, wipe, proof) at the end of this file. Only wipeClient() removes anything. The rules for the sheets are in clientHandoverCore.js.
// The file holds claim numbers, so it is made in the browser and saved on the admin's own computer, never uploaded.
import { db, supabase, getActiveCompany, getTablePrefix } from './supabase';
import { logAudit } from './audit';
import { hasAccess } from './access';
import { ITEM_STATUSES } from './worklist';
import { REMINDER_ACTIONS } from './followups';
import { QUERY_STATUSES } from './clientQueries';
import { ESC_STATUSES, ESC_TYPES } from './escalations';
import { ITEM_STATUSES as HANDOVER_STATUSES } from './handover';
import { TRACKERS } from './medicareTrackers';
import { ENROLL_STATUSES, ITEM_TYPES, PROVIDER_TYPES } from './credentialing';
import { LEVELS, METHODS, STATUSES } from './appealTrackerCore';
import { KINDS, STATUSES as AUTH_STATUSES } from './authTrackerCore';
import { AUTH_FILLED, AUTH_WIPE } from './authTracker';
import { AUTH_METHODS, AUTH_SERVICES } from './payerOptions';
import { LIMIT_LABELS } from './deadlines';
import { sopSteps } from './sops';
import { handoverSheets, summaryRows, handoverFileName, removedCount, closeoutSteps, textsWith, proofLines, fileMadePatch } from './clientHandoverCore';
import { today } from './helpers';

export const canHandover = user => hasAccess(user, 'client_handover');

const LABELS = {
  item: ITEM_STATUSES, action: REMINDER_ACTIONS, query: QUERY_STATUSES, escalation: ESC_STATUSES, escalationType: ESC_TYPES, handover: HANDOVER_STATUSES,
  medicare: { adr: TRACKERS.adr.statuses, overpayment: TRACKERS.overpayment.statuses, rtp: TRACKERS.rtp.statuses },
  enrollment: ENROLL_STATUSES, expirable: ITEM_TYPES, providerType: PROVIDER_TYPES, level: LEVELS, method: METHODS, appeal: STATUSES,
  auth: AUTH_STATUSES, authKind: KINDS, authService: AUTH_SERVICES, authMethod: AUTH_METHODS,
  limit: Object.entries(LIMIT_LABELS).map(([value, label]) => ({ value, label })),
};

const MISSING = ['42P01', 'PGRST205'];      // table not set up in this company

/** All rows of a query, 1,000 at a time. A table that isn't set up counts as empty; any other problem stops the export. */
async function all(table, columns, narrow) {
  const out = [];
  for (let at = 0; ; at += 1000) {
    const { data, error } = await narrow(db(table).select(columns)).order('id').range(at, at + 999);
    if (error) {
      if (at === 0 && MISSING.includes(error.code)) return [];
      throw error;
    }
    out.push(...(data ?? []));
    if (!data || data.length < 1000) return out;
  }
}
/** Rows whose column is one of these ids, in groups so the address stays short. */
async function allIn(table, columns, column, ids, narrow = q => q) {
  const out = [];
  for (let i = 0; i < ids.length; i += 100) out.push(...await all(table, columns, q => narrow(q.in(column, ids.slice(i, i + 100)))));
  return out;
}

/** Every client, closed ones too. null = could not load. */
export async function loadHandoverClients() {
  const { data, error } = await db('clients').select('id,name,active').order('name');
  return error ? null : data;
}

/** → { clientId, sheets, unlinked: [{ label, count }], extras } or { clientId, error }. */
export async function loadHandover(client, user) {
  const id = client.id;
  const mine = q => q.eq('client_id', id);
  const live = q => q.eq('client_id', id).eq('active', true);
  try {
    const [worklists, itemsOwn, followups, queries, handoverItems, escalations, appeals, adrs, overpayments, rtps, remits, remitCodes, providers, sops, denialSteps, limits, portals, templates, formats, payers, codes, software, rates, plans, authorizations] = await Promise.all([
      all('worklists', 'id,client_id', q => q),
      all('worklist_items', 'id,claim_number,payer_id,payer_name,dos_from,dos_to,balance,deadline,follow_up,reason,status,cleared', live),
      all('followups', 'id,payer_id,claim_number,action,due_date,status,cleared', mine),
      all('client_queries', 'id,payer_id,claim_number,question,answer,asked_on,expected_on,status,cleared', mine),
      all('handover_items', 'id,payer_id,claim_number,what,status,cleared', live),
      all('escalations', 'id,payer_id,claim_number,title,type,status,target_date,cleared', mine),
      all('appeals', 'id,payer_id,payer_name,claim_number,denial_code,level,amount,recovered,denial_date,send_by,sent_on,sent_method,decision_due,decided_on,status,cleared', live),
      all('medicare_adrs', 'id,payer_id,claim_number,amount,adr_date,due_date,received_on,submitted_on,decision_on,status,cleared', mine),
      all('medicare_overpayments', 'id,payer_id,claim_number,amount,identified_on,due_date,refunded_on,refunded_amount,status,cleared', mine),
      all('medicare_rtp_items', 'id,claim_number,location,reason_code,amount,in_status_since,in_fiss,work_status,cleared', mine),
      all('era_files', 'id,payer_id,payer_name,paid_on,payment_total,claim_count,denied_count,partial_count,billed,paid,denied', q => live(q).eq('status', 'saved')),
      all('era_adjustments', 'id,file_id,group_code,reason_code,amount,is_denial', q => mine(q).eq('is_denial', true)),
      all('cred_providers', 'id,name,provider_type,npi,caqh_id,caqh_attested_on,active', mine),
      all('sops', '*', live),
      all('denial_steps', 'id,code_id,payer_id,steps', q => live(q).eq('scope', 'client')),
      all('payer_limits', 'id,payer_id,limit_type,level,days,measured_from,notes', live),
      all('client_portals', 'id,software_id,payer_id,label,url,access_note', live),
      all('appeal_templates', 'id', live),
      all('note_formats', 'id', live),
      all('payers', 'id,name', q => q),
      all('denial_codes', 'id,code', q => q),
      all('sop_software', 'id,name,portal_url', q => q),
      all('payer_rates', 'id,payer_id,plan_id,code,modifier,rate_type,amount,lesser_of,starts_on,ends_on,notes', live),
      all('payer_plans', 'id,plan_name', q => q),
      all('authorizations', 'id,payer_id,service,kind,previous_id,auth_number,visits_requested,visits_approved,visits_used,starts_on,ends_on,renew_by,sent_on,sent_method,decision_due,decided_on,status,cleared', live),
    ]);
    // Claims saved without a client, on a worklist that belongs to this client
    const ids = list => list.map(r => r.id);
    const lists = ids(worklists.filter(w => w.client_id === id));
    const noClientLists = ids(worklists.filter(w => w.client_id == null));
    const noClient = q => q.is('client_id', null).eq('active', true);
    const [itemsByList, enrollments, expirables, sopMedia, sopDocuments, looseItems, ...loose] = await Promise.all([
      allIn('worklist_items', 'id,claim_number,payer_id,payer_name,dos_from,dos_to,balance,deadline,follow_up,reason,status,cleared', 'worklist_id', lists, noClient),
      allIn('cred_enrollments', 'id,provider_id,payer_id,status,submitted_on,effective_on,payer_provider_id,revalidation_due', 'provider_id', ids(providers), q => q.eq('active', true)),
      allIn('cred_expirables', 'id,provider_id,item_type,number,issuer,expires_on', 'provider_id', ids(providers), q => q.eq('active', true)),
      allIn('sop_media', 'id,sop_id', 'sop_id', ids(sops), q => q.eq('active', true)),
      allIn('sop_documents', 'id,sop_id,title,file_name', 'sop_id', ids(sops), q => q.eq('active', true)),
      allIn('worklist_items', 'id', 'worklist_id', noClientLists, noClient),
      ...['followups', 'escalations', 'medicare_adrs', 'medicare_overpayments', 'medicare_rtp_items'].map(t => all(t, 'id', q => q.is('client_id', null))),
      ...['handover_items', 'cred_providers'].map(t => all(t, 'id', noClient)),
    ]);
    const byId = (list, value) => Object.fromEntries(list.map(r => [r.id, value(r)]));
    const sheets = handoverSheets({
      worklistItems: [...itemsOwn, ...itemsByList], followups, queries, handoverItems, escalations, appeals, adrs, overpayments, rtps, remits, remitCodes, providers, enrollments, expirables,
      sops: sops.map(s => ({ ...s, steps: sopSteps(s).map(x => [x.text, x.tip && `Tip: ${x.tip}`].filter(Boolean).join('\n')) })), sopMedia, sopDocuments, denialSteps, limits, portals, rates, authorizations,
    }, { payers: byId(payers, p => p.name), plans: byId(plans, p => p.plan_name), codes: byId(codes, c => c.code), software: byId(software, s => ({ name: s.name, url: s.portal_url })) }, LABELS);
    const looseLabels = ['Follow-ups', 'Escalations', 'Medicare ADRs', 'Medicare overpayments', 'RTP claims', 'Handover items', 'Credentialing providers'];
    logAudit({ actor: user, action: 'client_handover_view', entityType: 'client', entityId: id, details: { counts: Object.fromEntries(sheets.map(s => [s.name, s.rows.length])) } });
    return {
      clientId: id, sheets, extras: { templates: templates.length + formats.length },
      unlinked: [{ label: 'Worklist claims', count: looseItems.length }, ...loose.map((r, i) => ({ label: looseLabels[i], count: r.length }))].filter(u => u.count),
    };
  } catch {
    return { clientId: id, error: 'Some records could not be read, so no file was made. Please try again.' };
  }
}

/** Makes the Excel file and saves it on this computer. The audit log gets counts only. */
export async function downloadHandover(client, { sheets, extras }, user) {
  const XLSX = await import('xlsx');
  const wb = XLSX.utils.book_new();
  const add = (name, rows) => {
    const ws = XLSX.utils.json_to_sheet(rows.length ? rows : [{ 'Nothing to hand over': 'No records of this kind' }]);
    const first = rows[0] ?? { x: '' };
    ws['!cols'] = Object.keys(first).map(k => ({ wch: ['Details', 'Text', 'Note'].includes(k) ? 70 : Math.min(40, Math.max(k.length + 2, ...rows.slice(0, 200).map(r => String(r[k] ?? '').length + 2))) }));
    XLSX.utils.book_append_sheet(wb, ws, name);
  };
  add('Summary', summaryRows({ client: client.name, date: today(), sheets, extras }));
  sheets.forEach(s => add(s.name, s.rows));
  XLSX.writeFile(wb, handoverFileName(client.name, today()));
  logAudit({ actor: user, action: 'client_handover_export', entityType: 'client', entityId: client.id, details: { counts: Object.fromEntries(sheets.map(s => [s.name, s.rows.length])), claim_numbers_removed: removedCount(sheets) } });
}

// ── Close-out (Stage 2) ────────────────────────────────────────────────────

const now = () => new Date().toISOString();

/** The client's current handover row. undefined = migration 62 hasn't been run · null = none yet · { error } = could not load. */
export async function loadCloseout(clientId) {
  const { data, error } = await db('client_handovers').select('*').eq('client_id', clientId).is('reopened_at', null).maybeSingle();
  if (error) return MISSING.includes(error.code) ? undefined : { error: true };
  return data;
}

async function saveRow(client, row, patch, user) {
  const stamp = { ...patch, updated_by: user.emp_id, updated_at: now() };
  const q = row ? db('client_handovers').update(stamp).eq('id', row.id) : db('client_handovers').insert({ ...stamp, client_id: client.id, client_name: client.name, created_by: user.emp_id });
  const { data, error } = await q.select().single();
  return error ? null : data;
}

/** After the file is made: notes when and how much (see fileMadePatch for a file made again after sending). */
export async function noteFileMade(client, sheets, user) {
  const row = await loadCloseout(client.id);
  if (row === undefined || row?.error) return row === undefined;
  const patch = fileMadePatch(row, sheets);
  return !patch || !!await saveRow(client, row, { file_on: now(), file_by: user.emp_id, ...patch }, user);
}

export async function saveSent(client, row, r, user) {
  const saved = await saveRow(client, row, { sent_on: r.sent_on, sent_method: r.sent_method, received_by: r.received_by?.trim() || null, confirmed_on: r.confirmed_on || null }, user);
  if (saved) logAudit({ actor: user, action: 'client_handover_sent', entityType: 'client', entityId: client.id, details: { sent_on: r.sent_on, method: r.sent_method, confirmed: !!r.confirmed_on } });
  return saved;
}

// Through a database function, so someone with only Client Handover access can close a client but not edit it
async function setClientActive(client, active) {
  const { data, error } = await supabase.rpc('set_client_active', { p_prefix: getTablePrefix(), p_client_id: client.id, p_active: active });
  return !error && data === true;
}

/** Hides the client from pick lists and Follow-ups. Can be undone. */
export async function closeClient(client, row, user) {
  if (!await setClientActive(client, false)) return false;
  if (!await saveRow(client, row, { closed_at: now(), closed_by: user.emp_id }, user)) {
    await setClientActive(client, client.active !== false);
    return false;
  }
  logAudit({ actor: user, action: 'client_close', entityType: 'client', entityId: client.id });
  window.dispatchEvent(new Event('helix:followups-changed'));
  return true;
}

/** Brings the client back. Wiped claim details stay wiped. */
export async function reopenClient(client, row, user) {
  if (!await setClientActive(client, true)) return false;
  if (!await saveRow(client, row, { reopened_at: now(), reopened_by: user.emp_id }, user)) {
    await setClientActive(client, false);
    return false;
  }
  logAudit({ actor: user, action: 'client_reopen', entityType: 'client', entityId: client.id });
  window.dispatchEvent(new Event('helix:followups-changed'));
  return true;
}

// Every table that holds a claim number for a client (worklist claims have service dates too and are handled apart)
const CLAIM_TABLES = [
  ['followups', 'Follow-ups'], ['client_queries', 'Client queries'], ['handover_items', 'Handover items'], ['escalations', 'Escalations'], ['appeals', 'Appeals'], ['qa_audits', 'QA audits'],
  ['medicare_adrs', 'Medicare ADRs'], ['medicare_overpayments', 'Medicare overpayments'], ['medicare_rtp_items', 'RTP claims'],
];
const ITEM_FILLED = 'claim_number.not.is.null,dos_from.not.is.null,dos_to.not.is.null';
const ref = (prefix, id) => `${prefix}-${String(id).padStart(4, '0')}`;

/** Typed text that mentions one of the client's claim or authorization numbers (it isn't changed by the wipe). → ['Q-0012', …] */
async function findTextRefs(clientId, lists) {
  const mine = q => q.eq('client_id', clientId);
  const [items, listItems, queries, escalations, handoverItems, audits, adrs, ops, rtps, ...numbers] = await Promise.all([
    all('worklist_items', 'id,claim_number', q => mine(q).not('claim_number', 'is', null)),
    allIn('worklist_items', 'id,claim_number', 'worklist_id', lists, q => q.is('client_id', null).not('claim_number', 'is', null)),
    all('client_queries', 'id,question,answer', mine), all('escalations', 'id,title,details,resolution', mine), all('handover_items', 'id,what', mine),
    all('qa_audits', 'id,comment,dispute_reason,resolution_note', mine), all('medicare_adrs', 'id', mine), all('medicare_overpayments', 'id', mine), all('medicare_rtp_items', 'id', mine),
    ...CLAIM_TABLES.map(([t]) => all(t, 'id,claim_number', q => mine(q).not('claim_number', 'is', null))),
    all('authorizations', 'id,claim_number:auth_number', q => mine(q).not('auth_number', 'is', null)),
  ]);
  const ids = list => list.map(r => r.id);
  const events = (tracker, list) => allIn('medicare_events', 'id,item_id,note', 'item_id', ids(list), q => q.eq('tracker', tracker).not('note', 'is', null));
  const [qe, ee, me1, me2, me3] = await Promise.all([
    allIn('client_query_events', 'id,query_id,note', 'query_id', ids(queries), q => q.not('note', 'is', null)),
    allIn('escalation_events', 'id,escalation_id,note', 'escalation_id', ids(escalations), q => q.not('note', 'is', null)),
    events('adr', adrs), events('overpayment', ops), events('rtp', rtps),
  ]);
  const claims = [items, listItems, ...numbers].flat().map(r => r.claim_number);
  return textsWith(claims, [
    ...queries.map(r => ({ ref: ref('Q', r.id), text: `${r.question ?? ''}\n${r.answer ?? ''}` })), ...qe.map(r => ({ ref: ref('Q', r.query_id), text: r.note })),
    ...escalations.map(r => ({ ref: ref('E', r.id), text: `${r.title ?? ''}\n${r.details ?? ''}\n${r.resolution ?? ''}` })), ...ee.map(r => ({ ref: ref('E', r.escalation_id), text: r.note })),
    ...handoverItems.map(r => ({ ref: `Handover item ${r.id}`, text: r.what })), ...audits.map(r => ({ ref: `QA audit ${r.id}`, text: `${r.comment ?? ''}\n${r.dispute_reason ?? ''}\n${r.resolution_note ?? ''}` })),
    ...me1.map(r => ({ ref: ref('ADR', r.item_id), text: r.note })), ...me2.map(r => ({ ref: ref('OP', r.item_id), text: r.note })), ...me3.map(r => ({ ref: ref('RTP', r.item_id), text: r.note })),
  ]);
}

const must = ({ error, count }) => { if (error && !MISSING.includes(error.code)) throw error; return error ? 0 : count ?? 0; };

/**
 * Empties claim numbers, authorization numbers and their dates on this client's records. Rows, statuses and $ stay. Can't be undone.
 * Marked as done only after checking that nothing is left; if it stops half way it can simply be run again.
 */
export async function wipeClient(client, row, user) {
  const fresh = await loadCloseout(client.id);
  if (!fresh || fresh.error || fresh.id !== row.id || !closeoutSteps(fresh).canWipe) return { error: 'Something changed since this page was opened. Please refresh and check the steps.' };
  try {
    const worklists = (await all('worklists', 'id,client_id,cleared_at,closed_at', q => q.eq('client_id', client.id)));
    const lists = worklists.map(w => w.id);
    const refs = [...new Set([...(fresh.text_refs ?? []), ...await findTextRefs(client.id, lists)])];
    if (!await saveRow(client, fresh, { text_refs: refs }, user)) throw new Error('refs');

    const counts = { ...(fresh.wiped_counts ?? {}) };
    const tally = (label, n) => { counts[label] = (counts[label] ?? 0) + n; };
    const stamp = { cleared: true, updated_at: now() };
    const item = { claim_number: null, dos_from: null, dos_to: null, ...stamp };
    const itemQueries = () => [q => q.eq('client_id', client.id), ...(lists.length ? [q => q.is('client_id', null).in('worklist_id', lists)] : [])];
    try {
      for (const narrow of itemQueries()) tally('Worklist claims', must(await narrow(db('worklist_items').update(item, { count: 'exact' })).or(ITEM_FILLED)));
      for (const [table, label] of CLAIM_TABLES) tally(label, must(await db(table).update({ claim_number: null, ...stamp }, { count: 'exact' }).eq('client_id', client.id).not('claim_number', 'is', null)));
      tally('Authorizations', must(await db('authorizations').update({ ...AUTH_WIPE, ...stamp }, { count: 'exact' }).eq('client_id', client.id).or(AUTH_FILLED)));
    } finally {
      await saveRow(client, fresh, { wiped_counts: counts }, user);        // so a second run adds to it
    }
    let left = 0;
    for (const narrow of itemQueries()) left += must(await narrow(db('worklist_items').select('id', { count: 'exact', head: true })).or(ITEM_FILLED));
    for (const [table] of CLAIM_TABLES) left += must(await db(table).select('id', { count: 'exact', head: true }).eq('client_id', client.id).not('claim_number', 'is', null));
    left += must(await db('authorizations').select('id', { count: 'exact', head: true }).eq('client_id', client.id).or(AUTH_FILLED));
    if (left) throw new Error('left');

    // The client's own worklists are closed, unless they still hold another client's claims
    for (const w of worklists.filter(x => !x.cleared_at)) {
      const others = must(await db('worklist_items').select('id', { count: 'exact', head: true }).eq('worklist_id', w.id).not('claim_number', 'is', null));
      if (!others) must(await db('worklists').update({ status: 'closed', closed_at: w.closed_at ?? now(), cleared_at: now(), updated_by: user.emp_id, updated_at: now() }).eq('id', w.id));
    }
    const saved = await saveRow(client, fresh, { wiped_at: now(), wiped_by: user.emp_id }, user);
    if (!saved) throw new Error('mark');
    logAudit({ actor: user, action: 'client_handover_wipe', entityType: 'client', entityId: client.id, details: { counts } });
    window.dispatchEvent(new Event('helix:followups-changed'));
    return { row: saved };
  } catch {
    return { error: 'The wipe did not finish, so it isn’t marked as done. Some claim numbers may already be gone. Please run it again.' };
  }
}

/** One-page proof, made in the browser. No claim numbers. */
export async function downloadProof(client, row, user) {
  const ids = [...new Set([row.file_by, row.closed_by, row.wiped_by].filter(Boolean))];
  const { data: people } = await db('users').select('emp_id,name').in('emp_id', ids);
  const nameOf = id => people?.find(p => p.emp_id === id)?.name ?? (id === 'HELIX_OWNER' ? 'Helix Hub owner' : id ?? '');
  const day = v => new Date(v.length === 10 ? `${v}T00:00:00` : v).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
  const lines = proofLines(row, { company: getActiveCompany()?.name ?? '3Gen Consulting Services', nameOf, day });
  const { buildProofPdf } = await import('./appealPdf');
  const bytes = await buildProofPdf('Client Handover Record', lines, `Made ${day(today())} in Helix Hub`);
  const url = URL.createObjectURL(new Blob([bytes], { type: 'application/pdf' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = handoverFileName(client.name, today()).replace('client-handover-', 'handover-record-').replace(/\.xlsx$/, '.pdf');
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
  logAudit({ actor: user, action: 'client_handover_proof', entityType: 'client', entityId: client.id });
}
