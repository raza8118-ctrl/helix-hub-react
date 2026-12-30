// Appeal Tracker rules, roadmap 11.2. Pure (no database), so scripts/appealTracker.test.mjs can test them.

export const DECISION_DAYS = 30;      // decision expected = sent + 30 days, unless changed
export const SOON_DAYS = 14;

// Corrected claims are not appeals, so they are not here
export const LEVELS = [
  { value: 'first',  label: 'First-level appeal',  limit: 'AFL',   n: 1 },
  { value: 'second', label: 'Second-level appeal', limit: 'AFL',   n: 2 },
  { value: 'recon',  label: 'Reconsideration',     limit: 'RECON', n: null },
];
export const levelLabel = v => LEVELS.find(l => l.value === v)?.label ?? v;

export const STATUSES = [
  { value: 'to_send',   label: 'To send',           tone: 'warn' },
  { value: 'sent',      label: 'Sent',              tone: 'info' },
  { value: 'received',  label: 'Received by payer', tone: 'info' },
  { value: 'won',       label: 'Won',               tone: 'good', done: true },
  { value: 'partial',   label: 'Partly won',        tone: 'good', done: true },
  { value: 'lost',      label: 'Lost',              tone: 'bad',  done: true },
  { value: 'withdrawn', label: 'Withdrawn',         tone: 'neutral', done: true },
];
export const statusOf = v => STATUSES.find(s => s.value === v) ?? STATUSES[0];
export const isFinished = a => !!statusOf(a.status).done;
export const OUTCOMES = STATUSES.filter(s => s.done);

export const METHODS = [
  { value: 'portal', label: 'Portal' }, { value: 'fax', label: 'Fax' }, { value: 'mail', label: 'Mail' },
  { value: 'email', label: 'Email' }, { value: 'other', label: 'Other' },
];
export const methodLabel = v => METHODS.find(m => m.value === v)?.label ?? '';
export const appealRef = id => `AP-${String(id).padStart(4, '0')}`;

// ── Dates (yyyy-mm-dd) ─────────────────────────────────────────────────────

const parts = d => d.split('-').map(Number);
const utc = d => { const [y, m, day] = parts(d); return Date.UTC(y, m - 1, day); };
export const plusDays = (d, n) => new Date(utc(d) + n * 86400000).toISOString().slice(0, 10);
export const daysTo = (from, to) => Math.round((utc(to) - utc(from)) / 86400000);
const realDate = d => /^20\d{2}-\d{2}-\d{2}$/.test(d ?? '');

/**
 * Send-by date from the payer's limits (as loadPayerInfo gives them: client contract first).
 * → { date, days, client, assumed, plan } or { problem: 'none' | 'other_start' } or null (no denial date yet).
 * assumed = the limit has no clear start date, so the denial date is used. Dates of service are never kept here, so a
 * limit that counts from one can't be worked out.
 */
export function sendBy(limits, level, denialDate) {
  const want = LEVELS.find(l => l.value === level);
  const fits = (limits ?? []).filter(l => l.limit_type === want?.limit && l.days != null
    && (want.n == null || (l.level ?? 1) === want.n));
  const limit = fits.find(l => l.plan_id == null) ?? fits[0];
  if (!limit) return { problem: 'none' };
  const from = String(limit.measured_from ?? '').trim().toLowerCase();
  if (['date of service', 'discharge date', 'paid date'].includes(from)) return { problem: 'other_start', from };
  if (!realDate(denialDate)) return null;
  return {
    date: plusDays(denialDate, Number(limit.days)), days: Number(limit.days), client: !!limit.isOverride,
    assumed: from !== 'denial / eob date', plan: limit.plan_id != null,
  };
}

/** The date this appeal is waiting for: send-by before it is sent, decision expected after. */
export const nextDate = a => (isFinished(a) ? null : a.status === 'to_send' ? a.send_by : a.decision_due) ?? null;
export const isOverdue = (a, today) => { const d = nextDate(a); return !!d && d < today; };
export const isSoon = (a, today) => { const d = nextDate(a); return !!d && d >= today && daysTo(today, d) <= SOON_DAYS; };

export const VIEWS = [
  { value: 'send',     label: 'Due to send',            has: a => a.status === 'to_send' },
  { value: 'waiting',  label: 'Waiting for a decision', has: a => ['sent', 'received'].includes(a.status) },
  { value: 'overdue',  label: 'Overdue',                has: isOverdue },
  { value: 'finished', label: 'Finished',               has: isFinished },
];
export function inView(appeals, view, today) {
  const v = VIEWS.find(x => x.value === view);
  const list = appeals.filter(a => v.has(a, today));
  return view === 'finished'
    ? list.sort((a, b) => (b.closed_at ?? '').localeCompare(a.closed_at ?? '') || b.id - a.id)
    : list.sort((a, b) => (nextDate(a) ?? '9999').localeCompare(nextDate(b) ?? '9999') || b.amount - a.amount);
}

// ── What people type ───────────────────────────────────────────────────────

const MBI = /^[1-9][A-Z][A-Z0-9]\d-?[A-Z][A-Z0-9]\d-?[A-Z]{2}\d{2}$/i;
/** '' or why this can't be a claim number (keeps names, Medicare numbers and SSNs out). */
export function claimProblem(v) {
  const s = String(v ?? '').trim();
  if (!s) return '';
  if (MBI.test(s)) return 'That looks like a Medicare number (MBI). Enter the claim number instead.';
  if (/^\d{3}-\d{2}-\d{4}$/.test(s)) return 'That looks like a Social Security number. Enter the claim number instead.';
  if (!/^[A-Za-z0-9][A-Za-z0-9./-]{0,49}$/.test(s) || !/\d/.test(s)) return 'Use only the claim number: letters, digits, dots and dashes, no spaces.';
  return '';
}

/** "co197, n290" → { text: 'CO-197 N290' } or { problem }. */
export function readCodes(v) {
  const out = [];
  for (const t of String(v ?? '').toUpperCase().split(/[\s,;]+/).filter(Boolean)) {
    const m = t.match(/^(CO|PR|OA|PI|CR)-?([A-Z]?\d{1,3})$/);
    if (m) out.push(`${m[1]}-${m[2]}`);
    else if (/^[A-Z]{0,2}\d{1,4}$/.test(t) || t === 'UNDERPAID') out.push(t);      // UNDERPAID: paid less than the contract (11.4)
    else return { problem: `“${t}” is not a denial code. Example: CO-197 N290` };
  }
  const text = [...new Set(out)].join(' ');
  return text.length > 40 ? { problem: 'Keep it to the main codes (40 characters).' } : { text: text || null };
}

const money = v => { const n = Number(v); return v === '' || v == null || !Number.isFinite(n) || n < 0 ? null : Math.round(n * 100) / 100; };

/** Checks the whole appeal as it would be saved. → '' or the first problem, in plain words. */
export function checkAppeal(a, today) {
  if (!a.client_id) return 'Choose the client.';
  if (!a.payer_id && !a.payer_name) return 'Choose the payer.';
  const claim = claimProblem(a.claim_number);
  if (claim) return claim;
  if (!a.claim_number && !a.cleared) return 'Enter the claim number.';
  const codes = readCodes(a.denial_code);
  if (codes.problem) return codes.problem;
  if (!(money(a.amount) > 0)) return 'Enter the amount appealed.';
  if (!realDate(a.denial_date)) return 'Enter the denial date.';
  if (a.denial_date > today) return 'The denial date is in the future.';
  if (a.send_by && !realDate(a.send_by)) return 'Check the send-by date.';
  if (a.send_by && a.send_by < a.denial_date) return 'The send-by date is before the denial date.';
  if (['sent', 'received', 'won', 'partial', 'lost'].includes(a.status)) {
    if (!realDate(a.sent_on)) return 'Enter the date it was sent.';
    if (a.sent_on > today) return 'The sent date is in the future.';
    if (a.sent_on < a.denial_date) return 'The sent date is before the denial date.';
    if (!a.sent_method) return 'Choose how it was sent.';
    if (!realDate(a.decision_due)) return 'Enter when a decision is expected.';
    if (a.decision_due < a.sent_on) return 'The decision can’t be expected before it was sent.';
  }
  if (['won', 'partial', 'lost'].includes(a.status)) {
    if (!realDate(a.decided_on)) return 'Enter the decision date.';
    if (a.decided_on > today) return 'The decision date is in the future.';
    if (a.decided_on < a.sent_on) return 'The decision date is before the sent date.';
  }
  if (a.status === 'won' && !(money(a.recovered) > 0)) return 'Enter the amount won.';
  if (a.status === 'partial') {
    if (!(money(a.recovered) > 0)) return 'Enter the amount won.';
    if (money(a.recovered) >= money(a.amount)) return 'Partly won means less than the amount appealed. Choose Won instead.';
  }
  return '';
}

/** Only the columns people may set, tidied for saving. */
export function cleanAppeal(a) {
  const sent = ['sent', 'received', 'won', 'partial', 'lost'].includes(a.status) || (a.status === 'withdrawn' && !!a.sent_on);
  const decided = ['won', 'partial', 'lost'].includes(a.status);
  return {
    client_id: Number(a.client_id), payer_id: a.payer_id ? Number(a.payer_id) : null, payer_name: a.payer_id ? null : a.payer_name || null,
    claim_number: String(a.claim_number ?? '').trim() || null, denial_code: readCodes(a.denial_code).text ?? null, level: a.level,
    amount: money(a.amount) ?? 0, denial_date: a.denial_date || null, send_by: a.send_by || null, status: a.status,
    sent_on: sent ? a.sent_on || null : null, sent_method: sent ? a.sent_method || null : null, decision_due: sent ? a.decision_due || null : null,
    decided_on: decided ? a.decided_on : null, recovered: a.status === 'lost' ? 0 : decided ? money(a.recovered) : null,
    owner_emp_id: a.owner_emp_id,
  };
}

/** One step back, for a wrong click: finished → sent (or to send if it never went out), sent / received → to send. */
export function undoStep(a) {
  if (isFinished(a)) return { ...a, status: a.sent_on ? 'sent' : 'to_send', decided_on: null, recovered: null };
  if (a.status !== 'to_send') return { ...a, status: 'to_send', sent_on: null, sent_method: null, decision_due: null };
  return null;
}

export const canGoNextLevel = (a, all) => a.active !== false && ['lost', 'partial'].includes(a.status)
  && !all.some(x => x.previous_id === a.id && x.active !== false);

/** A new appeal that follows this one: same claim, what is still unpaid, counted from the last decision. */
export const nextLevel = a => ({
  client_id: a.client_id, payer_id: a.payer_id, payer_name: a.payer_name, claim_number: a.claim_number ?? '', denial_code: a.denial_code ?? '',
  level: 'second', previous_id: a.id, amount: Math.round((Number(a.amount) - Number(a.recovered ?? 0)) * 100) / 100,
  denial_date: a.decided_on, send_by: '', status: 'to_send', owner_emp_id: a.owner_emp_id,
});

/** Which list an appeal is in (for opening the tracker on it). */
export const viewOf = a => (isFinished(a) ? 'finished' : a.status === 'to_send' ? 'send' : 'waiting');

// ── Appeal results (Stage 3) ───────────────────────────────────────────────

/** The person's own date for a saved time (times are saved in UTC, so an evening would otherwise land on tomorrow). */
const localDay = time => { const d = new Date(time); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const cents = n => Math.round(Number(n ?? 0) * 100);

/**
 * Totals for the report. Decided = won, partly won or lost with a decision date in the range (withdrawn and "mistake"
 * rows left out). rate = (won + partly won) ÷ decided. days = average from sent to decided. waiting = sent and not
 * decided yet, whatever the date. → { total, byPayer, byClient, byCode, byLevel, withdrawn, waiting }
 */
export function appealResults(rows, { from, to, clientId = null, payerId = null, payers = [], clients = [] }) {
  const mine = rows.filter(a => a.active !== false && (!clientId || a.client_id === clientId) && (!payerId || a.payer_id === payerId));
  const decided = mine.filter(a => ['won', 'partial', 'lost'].includes(a.status) && a.decided_on >= from && a.decided_on <= to);
  const withdrawnDay = a => (a.closed_at ? localDay(a.closed_at) : '');

  const sum = (list, key, name) => {
    const n = s => list.filter(a => a.status === s).length;
    const timed = list.filter(a => a.sent_on && a.decided_on);
    const [won, partial, lost] = [n('won'), n('partial'), n('lost')];
    return {
      key, name, decided: list.length, won, partial, lost, rate: list.length ? (won + partial) / list.length : null,
      appealed: list.reduce((s, a) => s + cents(a.amount), 0) / 100, recovered: list.reduce((s, a) => s + cents(a.recovered), 0) / 100,
      days: timed.length ? timed.reduce((s, a) => s + daysTo(a.sent_on, a.decided_on), 0) / timed.length : null,
    };
  };
  const group = (keyOf, nameOf) => {
    const by = new Map();
    decided.forEach(a => { const k = keyOf(a); by.set(k, [...(by.get(k) ?? []), a]); });
    return [...by].map(([k, list]) => sum(list, k, nameOf(list[0]))).sort((a, b) => b.appealed - a.appealed || b.decided - a.decided);
  };
  const firstCode = a => String(a.denial_code ?? '').split(' ')[0];
  const waiting = mine.filter(a => ['sent', 'received'].includes(a.status));
  return {
    total: sum(decided, 'total', 'Total'),
    byPayer: group(a => a.payer_id ?? `n:${(a.payer_name ?? '').toUpperCase()}`, a => payers.find(p => p.id === a.payer_id)?.name ?? a.payer_name ?? 'Unknown payer'),
    byClient: group(a => a.client_id, a => clients.find(c => c.id === a.client_id)?.name ?? 'Client'),
    byCode: group(firstCode, a => firstCode(a) || 'No code'),
    byLevel: LEVELS.map(l => group(a => a.level, a => levelLabel(a.level)).find(r => r.key === l.value)).filter(Boolean),
    withdrawn: mine.filter(a => a.status === 'withdrawn' && withdrawnDay(a) >= from && withdrawnDay(a) <= to).length,
    waiting: { count: waiting.length, amount: waiting.reduce((s, a) => s + cents(a.amount), 0) / 100 },
  };
}

// ── "Track this appeal" (Stage 2) ──────────────────────────────────────────

const codesOrBlank = v => readCodes(v).text ?? '';

/** A worklist claim → what is known for a new appeal. */
export const fromWorklist = i => ({
  client_id: i.client_id ?? '', payer_id: i.payer_id ?? null, payer_name: i.payer_id ? null : i.payer_name ?? null,
  claim_number: i.claim_number ?? '', denial_code: codesOrBlank(i.denial_code), amount: i.balance > 0 ? i.balance : '',
  denial_date: i.denial_date ?? '', worklist_item_id: i.id,
});

/** The Appeal Builder form → a new appeal, or null for a corrected claim. Patient fields are never read. */
export function fromBuilder(form) {
  if (!LEVELS.some(l => l.value === form.level)) return null;
  return {
    client_id: form.client_id ? Number(form.client_id) : '', payer_id: form.payer_id ? Number(form.payer_id) : null,
    claim_number: String(form.claim_number ?? '').trim(), denial_code: codesOrBlank(form.codes), level: form.level, denial_date: form.denial_date || '',
  };
}

/** What this person may see: admins and managers everything, supervisors their team, everyone their own. */
export function visibleTo(appeals, user, people, manages) {
  if (manages && user.role !== 'supervisor') return appeals;
  const mine = a => a.owner_emp_id === user.emp_id || a.created_by === user.emp_id;
  if (!manages) return appeals.filter(mine);
  const team = new Set(teamOf(user, people).map(p => p.emp_id));
  return appeals.filter(a => mine(a) || team.has(a.owner_emp_id));
}
export const teamOf = (user, people) => (user.role !== 'supervisor' ? people
  : people.filter(p => p.emp_id === user.emp_id || (user.team && p.team === user.team) || (p.supervisor_ids ?? []).includes(user.emp_id)));
