// 📤 Client Handover, roadmap 11.3 Stage 1: everything held for one client, read for the handover file.
// Read only: nothing is changed or wiped here. The rules for the sheets are in clientHandoverCore.js.
// The file holds claim numbers, so it is made in the browser and saved on the admin's own computer, never uploaded.
import { db } from './supabase';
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
import { LIMIT_LABELS } from './deadlines';
import { sopSteps } from './sops';
import { handoverSheets, summaryRows, handoverFileName, removedCount } from './clientHandoverCore';
import { today } from './helpers';

export const canHandover = user => hasAccess(user, 'client_handover');

const LABELS = {
  item: ITEM_STATUSES, action: REMINDER_ACTIONS, query: QUERY_STATUSES, escalation: ESC_STATUSES, escalationType: ESC_TYPES, handover: HANDOVER_STATUSES,
  medicare: { adr: TRACKERS.adr.statuses, overpayment: TRACKERS.overpayment.statuses, rtp: TRACKERS.rtp.statuses },
  enrollment: ENROLL_STATUSES, expirable: ITEM_TYPES, providerType: PROVIDER_TYPES, level: LEVELS, method: METHODS, appeal: STATUSES,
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
    const [worklists, itemsOwn, followups, queries, handoverItems, escalations, appeals, adrs, overpayments, rtps, remits, remitCodes, providers, sops, denialSteps, limits, portals, templates, formats, payers, codes, software] = await Promise.all([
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
      sops: sops.map(s => ({ ...s, steps: sopSteps(s).map(x => [x.text, x.tip && `Tip: ${x.tip}`].filter(Boolean).join('\n')) })), sopMedia, sopDocuments, denialSteps, limits, portals,
    }, { payers: byId(payers, p => p.name), codes: byId(codes, c => c.code), software: byId(software, s => ({ name: s.name, url: s.portal_url })) }, LABELS);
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
