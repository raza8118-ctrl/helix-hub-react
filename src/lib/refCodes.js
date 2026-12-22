// Code lookup (roadmap 6.3): revenue codes, HIPPS and ICD-10-CM reference lists (CARC / RARC stay in the Denial library).
// Searches run in the database (ICD-10-CM has ~74,000 codes) and are never saved or logged. Reference data only — no PHI.
import { db, S } from './supabase';
import { logAudit } from './audit';

export const CODE_SETS = [
  { value: 'revenue', label: 'Revenue', long: 'Revenue code (UB-04)' },
  { value: 'hipps',   label: 'HIPPS',   long: 'HIPPS code' },
  { value: 'icd10',   label: 'ICD-10',  long: 'ICD-10-CM diagnosis code' },
];
export const setOf = v => CODE_SETS.find(s => s.value === v) ?? CODE_SETS[0];

const now = () => new Date().toISOString();

/** Stored form: upper case, no spaces; ICD-10 without the dot; revenue codes padded to 4 digits. */
export function normRef(set, code) {
  let c = String(code ?? '').trim().toUpperCase().replace(/\s+/g, '');
  if (set === 'icd10') c = c.replace(/\./g, '');
  if (set === 'revenue' && /^\d{1,3}$/.test(c)) c = c.padStart(4, '0');
  return c;
}
/** Shown form: ICD-10 gets its dot back (I509 → I50.9). */
export const displayRef = (set, code) => (set === 'icd10' && code.length > 3 ? `${code.slice(0, 3)}.${code.slice(3)}` : code);

/** What a search looks like: { set, code } for a code-shaped query, or null for a word search. */
export function detectCode(query) {
  const q = String(query ?? '').trim().toUpperCase().replace(/\s+/g, '');
  if (!q) return null;
  if (/^\d{3,4}X?$/.test(q)) return { set: 'revenue', code: normRef('revenue', q.replace(/X$/, '')) };
  if (/^[1-4][A-L][A-C][1-3]1?$/.test(q)) return { set: 'hipps', code: q };
  if (/^[A-TV-Z]\d[0-9A-Z](\.?[0-9A-Z]{0,4})$/.test(q)) return { set: 'icd10', code: normRef('icd10', q) };
  return null;
}

// ── HIPPS decoder (home health PDGM) ────────────────────────────────────────

const HIPPS_POS1 = { 1: 'Community admission, early period', 2: 'Institutional admission, early period', 3: 'Community admission, late period', 4: 'Institutional admission, late period' };
const HIPPS_POS2 = {
  A: 'MMTA – Other', B: 'Neuro rehabilitation', C: 'Wound', D: 'Complex nursing interventions',
  E: 'Musculoskeletal rehabilitation', F: 'Behavioral health', G: 'MMTA – Surgical aftercare',
  H: 'MMTA – Cardiac and circulatory', I: 'MMTA – Endocrine', J: 'MMTA – GI/GU', K: 'MMTA – Infectious disease',
  L: 'MMTA – Respiratory',
};
const HIPPS_POS3 = { A: 'Low functional impairment', B: 'Medium functional impairment', C: 'High functional impairment' };
const HIPPS_POS4 = { 1: 'No comorbidity adjustment', 2: 'Low comorbidity adjustment', 3: 'High comorbidity adjustment' };

/** Explains a home health PDGM HIPPS code position by position, or null when it isn't one. */
export function decodeHipps(code) {
  const c = String(code ?? '').toUpperCase();
  if (!/^[1-4][A-L][A-C][1-3]1?$/.test(c)) return null;
  return [
    { pos: 1, char: c[0], meaning: HIPPS_POS1[c[0]] },
    { pos: 2, char: c[1], meaning: `Clinical group: ${HIPPS_POS2[c[1]]}` },
    { pos: 3, char: c[2], meaning: HIPPS_POS3[c[2]] },
    { pos: 4, char: c[3], meaning: HIPPS_POS4[c[3]] },
    { pos: 5, char: c[4] ?? '1', meaning: 'Fixed last character (always 1)' },
  ];
}

// ── Search ─────────────────────────────────────────────────────────────────

/** true when the 6.3 database update has been run. */
export async function refCodesReady() {
  const { error } = await db('ref_codes').select('id').limit(1);
  return !error;
}

/**
 * Database search. set = 'ALL' or a code set. A code-shaped query matches codes starting with it;
 * words match descriptions. Returns up to `limit` rows.
 */
export async function searchRefCodes(query, { set = 'ALL', limit = 50, showInactive = false, from = null } = {}) {
  const q = String(query ?? '').trim();
  if (!q) return [];
  const detected = detectCode(q);
  let req = (from ?? db('ref_codes')).select('*');   // from: another table to search (the Master Library's code lists)
  if (set !== 'ALL') req = req.eq('code_set', set);
  if (!showInactive) req = req.eq('active', true);
  if (detected && (set === 'ALL' || set === detected.set)) {
    req = req.ilike('code', `${detected.code}%`);
  } else {
    const words = q.replace(/[%_,()]/g, ' ').split(/\s+/).filter(Boolean).slice(0, 5);
    // ICD-10-CM long descriptions too (migration 55): 'unsp' short wording vs 'unspecified'
    for (const w of words) req = req.or(`description.ilike.%${w}%,long_description.ilike.%${w}%`);
  }
  const { data, error } = await req.order('code').limit(limit);
  if (error) return [];
  return data ?? [];
}

// ── Editing ────────────────────────────────────────────────────────────────

export async function saveRefCode(existing, values, user) {
  const code = normRef(values.code_set, values.code);
  const { data: clash } = await db('ref_codes').select('id,active').eq('code_set', values.code_set).eq('code', code);
  if ((clash ?? []).some(r => r.id !== existing?.id)) return { error: `${setOf(values.code_set).label} ${displayRef(values.code_set, code)} is already in the list.` };
  const payload = { ...values, code, updated_by: user.emp_id, updated_at: now() };
  const rows = existing
    ? await S.update('ref_codes', payload, { id: existing.id })
    : await S.set('ref_codes', { ...payload, source: 'manual', active: true, created_by: user.emp_id });
  if (!rows?.length) return { error: 'Could not save. Please try again.' };
  logAudit({ actor: user, action: existing ? 'ref_code_edit' : 'ref_code_add', entityType: 'ref_code', entityId: rows[0].id });
  return rows[0];
}

export async function verifyRefCode(row, user) {
  const ok = await S.update('ref_codes', { verified_at: now(), verified_by: user.emp_id }, { id: row.id });
  if (ok) logAudit({ actor: user, action: 'ref_code_verify', entityType: 'ref_code', entityId: row.id });
  return !!ok;
}

export async function setRefActive(row, active, user) {
  const ok = await S.update('ref_codes', { active, updated_by: user.emp_id, updated_at: now() }, { id: row.id });
  if (ok) logAudit({ actor: user, action: active ? 'ref_code_activate' : 'ref_code_deactivate', entityType: 'ref_code', entityId: row.id });
  return !!ok;
}

// ── Starter revenue codes (our own short wording — to be verified against the licensed UB-04 manual) ──

export const STARTER_REVENUE = [
  ['0001', 'Total charges line'],
  ['0023', 'Home health PPS rate line — carries the HIPPS code'],
  ['0270', 'Medical / surgical supplies'],
  ['0420', 'Physical therapy — general'], ['0421', 'Physical therapy — visit'], ['0424', 'Physical therapy — evaluation / re-evaluation'],
  ['0430', 'Occupational therapy — general'], ['0431', 'Occupational therapy — visit'], ['0434', 'Occupational therapy — evaluation / re-evaluation'],
  ['0440', 'Speech-language pathology — general'], ['0441', 'Speech-language pathology — visit'], ['0444', 'Speech-language pathology — evaluation / re-evaluation'],
  ['0550', 'Skilled nursing — general'], ['0551', 'Skilled nursing — visit'], ['0559', 'Skilled nursing — other'],
  ['0560', 'Medical social services — general'], ['0561', 'Medical social services — visit'],
  ['0570', 'Home health aide — general'], ['0571', 'Home health aide — visit'],
  ['0651', 'Hospice — routine home care'], ['0652', 'Hospice — continuous home care'], ['0655', 'Hospice — inpatient respite care'],
  ['0656', 'Hospice — general inpatient care'], ['0657', 'Hospice — physician services'],
];

/** Starter revenue codes not yet in the list. */
export async function missingStarterRevenue() {
  const { data } = await db('ref_codes').select('code').eq('code_set', 'revenue').in('code', STARTER_REVENUE.map(r => r[0]));
  const have = new Set((data ?? []).map(r => r.code));
  return STARTER_REVENUE.filter(([code]) => !have.has(code));
}

export async function addStarterRevenue(list, user) {
  const rows = await S.set('ref_codes', list.map(([code, description]) => ({
    code_set: 'revenue', code, description, source: 'starter', active: true, retired: false,
    created_by: user.emp_id, updated_by: user.emp_id,
  })));
  if (!rows?.length) return 0;
  logAudit({ actor: user, action: 'ref_code_starter_add', entityType: 'ref_code', details: { count: rows.length } });
  return rows.length;
}
