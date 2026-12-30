// 835 (ERA) reader, roadmap 11.1. Pure text → numbers and codes; runs in the browser only.
// PHI: names (NM1), member IDs, patient account numbers (CLP01) and free text are never picked out of the file, so they
// can't reach the preview, the database or the logs. The payer's claim number (CLP07) and dates of service are picked out
// ONLY for denied claims, ONLY into payment.denied_claims (memory), for "Send to the Smart Worklist" (Stage 3), which keeps
// them under its own 90-day rule. They are never saved with the remit. The same goes for payment.service (roadmap 11.4):
// every claim's service lines with their dates, in memory only, to compare them with the contract rates.

/** Everyday adjustments that are not denials (PO 2026-12-28). OA-23 = what an earlier payer already paid or adjusted. */
export const ROUTINE = new Set(['CO-45', 'PR-1', 'PR-2', 'PR-3', 'CO-253', 'OA-23']);
/**
 * CO-279 (not a preferred network provider) on something that was paid = the payer's price cut, not a denial (PO 2026-12-30).
 * On an unpaid line it stays a denial, except on a penny line (billed $0.01 for information) of a claim that was paid.
 */
const isPriceCut = (code, line, claim) => code === 'CO-279' && claim.paid > 0 && (!line || line.paid > 0 || line.billed <= 1);
const PATIENT_SHARE = new Set(['PR-1', 'PR-2', 'PR-3']);

export const OUTCOME_LABELS = {
  paid: 'Paid', partial: 'Partly denied', denied: 'Denied', zero: 'Paid $0 (no denial)', reversal: 'Reversal', info: 'Information only',
};

// Money is added up in whole cents, so long remits don't drift
const cents = v => { const n = Number(String(v ?? '').trim() || 0); return Number.isFinite(n) ? Math.round(n * 100) : 0; };
const money = c => c / 100;
const isoDate = v => (/^\d{8}$/.test(v ?? '') ? `${v.slice(0, 4)}-${v.slice(4, 6)}-${v.slice(6, 8)}` : null);
/** A code as the standard allows it; anything else (e.g. text in the wrong place) is not kept. */
const cleanCode = (v, max) => { const s = String(v ?? '').trim().toUpperCase(); return s.length <= max && /^[A-Z0-9]+$/.test(s) ? s : null; };

/** Splits the text into interchanges with their own separators (each ISA header defines them). */
function interchanges(text) {
  const out = [];
  let at = text.search(/ISA[^A-Za-z0-9\s]/);
  while (at >= 0) {
    const sep = text[at + 3];
    let p = at + 3;
    for (let i = 1; i < 16 && p >= 0; i++) p = text.indexOf(sep, p + 1);
    if (p < 0) break;
    const sub = text[p + 1];
    const end = text[p + 2];
    if (!sub || !end) break;
    const rest = text.slice(p + 3).search(new RegExp(`ISA\\${sep}`));
    const stop = rest < 0 ? text.length : p + 3 + rest;
    const segments = text.slice(at, stop).split(end).map(s => s.trim()).filter(Boolean).map(s => s.split(sep));
    out.push({ sub, segments });
    at = rest < 0 ? -1 : stop;
  }
  return out;
}

/** The payer's claim number as written, or null when it isn't one. */
const claimNumber = v => { const s = String(v ?? '').trim(); return /^[A-Za-z0-9][A-Za-z0-9 ./-]{0,49}$/.test(s) ? s : null; };

const newClaim = f => ({ number: claimNumber(f[7]), from: null, to: null, lineFrom: null, lineTo: null, status: cleanCode(f[2], 2), billed: cents(f[3]), paid: cents(f[4]), patient: cents(f[5]), allowed: null, remarks: new Set(), adj: [], lines: [] });

/** CAS: group code, then up to six reason / amount / quantity sets. */
function readCas(f) {
  const out = [];
  for (let i = 2; i < f.length; i += 3) {
    if (!f[i]) continue;
    out.push({ group: cleanCode(f[1], 2) ?? '??', reason: cleanCode(f[i], 5) ?? '?', amount: cents(f[i + 1]) });
  }
  return out;
}

function finishClaim(c, no) {
  const all = [...c.adj.map(a => ({ ...a, line: null })), ...c.lines.flatMap(l => l.adj.map(a => ({ ...a, line: l })))];
  const adjTotal = all.reduce((s, a) => s + a.amount, 0);
  const noDenials = c.status === '22' || c.status === '25';     // reversal / pricing only
  const byKey = new Map();
  let denied = 0, share = 0;
  for (const a of all) {
    const code = `${a.group}-${a.reason}`;
    // A negative amount adds money back (e.g. paid above charges on home health episodes) — never a denial
    const isDenial = !noDenials && a.amount > 0 && !ROUTINE.has(code) && !isPriceCut(code, a.line, c);
    if (isDenial) denied += a.amount;
    if (PATIENT_SHARE.has(code)) share += a.amount;
    const remarks = [...(a.line ? a.line.remarks : c.remarks)].sort();
    const key = [code, isDenial, a.line?.proc, a.line?.rev, remarks].join('|');
    const row = byKey.get(key) ?? { group_code: a.group, reason_code: a.reason, remarks, cents: 0, is_denial: isDenial, proc_code: a.line?.proc ?? null, rev_code: a.line?.rev ?? null };
    row.cents += a.amount;
    byKey.set(key, row);
  }
  let outcome;
  if (c.status === '22') outcome = 'reversal';
  else if (c.status === '25') outcome = 'info';
  else if (c.status === '4' || (denied > 0 && c.paid <= 0 && share <= 0)) outcome = 'denied';
  else if (denied > 0) outcome = 'partial';
  else outcome = c.paid > 0 ? 'paid' : 'zero';
  const lineAllowed = c.lines.some(l => l.allowed != null) ? c.lines.reduce((s, l) => s + (l.allowed ?? 0), 0) : null;
  const allowed = lineAllowed ?? c.allowed;      // the lines first: some payers put the billed amount in the claim's AU field
  return {
    claim_no: no, outcome, status_code: c.status, billed: money(c.billed), paid: money(c.paid), patient_resp: money(c.patient),
    allowed: allowed == null ? null : money(allowed), denied: money(denied), balanced: c.billed - adjTotal === c.paid,
    adjustments: [...byKey.values()].map(({ cents: x, ...r }) => ({ ...r, amount: money(x) })),
  };
}

/** A claim's service lines for the contract rate check (lib/underpaymentCore.js). Memory only: it has dates and the claim number. */
function serviceOf(c, no) {
  const from = c.from ?? c.lineFrom;
  const code = a => `${a.group}-${a.reason}`;
  return {
    claim_no: no, claim_number: c.number, dos_from: from, dos_to: c.to ?? c.lineTo ?? from, status: c.status, paid: money(c.paid),
    secondary: ['2', '3', '20', '21'].includes(c.status) || [...c.adj, ...c.lines.flatMap(l => l.adj)].some(a => code(a) === 'OA-23'),
    // An adjustment on the whole claim (not the patient's share or sequestration) can't be put on a line
    claim_level: c.adj.some(a => a.amount !== 0 && !PATIENT_SHARE.has(code(a)) && code(a) !== 'CO-253'),
    lines: c.lines.map(l => ({
      proc: l.proc, rev: l.rev, mods: l.mods, units: l.units, date: l.date ?? c.from, billed: money(l.billed), paid: money(l.paid),
      // What the payer allowed = paid + the patient's share + sequestration. The remit's own "allowed" amount differs per payer.
      allowed: money(l.paid + l.adj.filter(a => PATIENT_SHARE.has(code(a)) || code(a) === 'CO-253').reduce((s, a) => s + a.amount, 0)),
      denied: l.adj.some(a => a.amount > 0 && !ROUTINE.has(code(a)) && !isPriceCut(code(a), l, c)),
      balanced: l.billed - l.adj.reduce((s, a) => s + a.amount, 0) === l.paid,
    })),
  };
}

/** One ST…SE set → one payment. */
function readPayment(segments, sub) {
  const p = { payer_name: null, payee_name: null, trace: null, method: null, paid_on: null, total: 0, plb: [], claims: [], denied_claims: [], service: [] };
  let claim = null, line = null;
  const addRemark = v => { const r = cleanCode(v, 6); if (r) (line ?? claim)?.remarks.add(r); };
  const close = () => {
    if (claim) {
      const c = finishClaim(claim, p.claims.length + 1);
      p.claims.push(c);
      p.service.push(serviceOf(claim, c.claim_no));
      if (c.outcome === 'denied' || c.outcome === 'partial') {
        const from = claim.from ?? claim.lineFrom;
        p.denied_claims.push({ claim_no: c.claim_no, claim_number: claim.number, dos_from: from, dos_to: claim.to ?? claim.lineTo ?? from });
      }
    }
    claim = null; line = null;
  };
  // 232 / 233 = the claim's dates; 472 (or 150 / 151) = a service line's dates → earliest and latest
  const readDate = (kind, iso) => {
    if (!iso) return;
    if (kind === '232') claim.from = iso;
    else if (kind === '233') claim.to = iso;
    else if (['472', '150', '151'].includes(kind)) {
      if (!claim.lineFrom || iso < claim.lineFrom) claim.lineFrom = iso;
      if (!claim.lineTo || iso > claim.lineTo) claim.lineTo = iso;
      if (line && kind !== '151') line.date ??= iso;
    }
  };
  for (const f of segments) {
    switch (f[0]) {
      case 'BPR':
        p.total = cents(f[2]); p.method = cleanCode(f[4], 3); p.paid_on = isoDate(f[16]);
        break;
      case 'TRN': if (!claim) p.trace ??= f[2] || null; break;
      case 'DTM':
        if (claim) readDate(f[1], isoDate(f[2]));
        else if (f[1] === '405') p.paid_on ??= isoDate(f[2]);          // production date
        break;
      case 'N1':
        if (claim) break;
        if (f[1] === 'PR') p.payer_name = (f[2] ?? '').trim() || null;
        if (f[1] === 'PE') p.payee_name = (f[2] ?? '').trim() || null;
        break;
      case 'CLP': close(); claim = newClaim(f); break;
      case 'CAS': if (claim) (line ?? claim).adj.push(...readCas(f)); break;
      case 'SVC': {
        if (!claim) break;
        const [kind, code, ...mods] = (f[1] ?? '').split(sub);
        const units = Number(f[5]);
        line = { proc: kind === 'NU' ? null : cleanCode(code, 11), rev: cleanCode(kind === 'NU' ? code : f[4], 4), allowed: null, remarks: new Set(), adj: [],
          mods: kind === 'NU' ? [] : mods.slice(0, 4).map(m => cleanCode(m, 2)).filter(Boolean), units: f[5] && Number.isFinite(units) ? units : 1, billed: cents(f[2]), paid: cents(f[3]), date: null };
        claim.lines.push(line);
        break;
      }
      case 'AMT':
        if (line && f[1] === 'B6') line.allowed = cents(f[2]);
        else if (claim && !line && f[1] === 'AU') claim.allowed = cents(f[2]);
        break;
      case 'LQ': if (f[1] === 'HE') addRemark(f[2]); break;
      case 'MOA': [3, 4, 5, 6, 7].forEach(i => addRemark(f[i])); break;
      case 'MIA': [5, 20, 21, 22, 23].forEach(i => addRemark(f[i])); break;
      case 'PLB':
        close();
        // PLB03-2 is a reference that can hold a claim number — only the reason code and amount are kept
        for (let i = 3; i < f.length; i += 2) {
          if (f[i]) p.plb.push({ code: cleanCode(f[i].split(sub)[0], 2) ?? '?', cents: cents(f[i + 1]) });
        }
        break;
      default:
    }
  }
  close();

  const sum = k => money(p.claims.reduce((s, c) => s + cents(c[k]), 0));
  const plbTotal = p.plb.reduce((s, x) => s + x.cents, 0);
  const difference = money(p.total - (cents(sum('paid')) - plbTotal));
  const byCode = {};
  p.plb.forEach(x => { byCode[x.code] = (byCode[x.code] ?? 0) + x.cents; });
  return {
    payer_name: p.payer_name, payee_name: p.payee_name, trace: p.trace, method: p.method, paid_on: p.paid_on,
    payment_total: money(p.total), provider_adj: money(plbTotal),
    provider_codes: Object.entries(byCode).map(([code, c]) => ({ code, amount: money(c) })),
    claims: p.claims, denied_claims: p.denied_claims, service: p.service, claim_count: p.claims.length,
    denied_count: p.claims.filter(c => c.outcome === 'denied').length,
    partial_count: p.claims.filter(c => c.outcome === 'partial').length,
    billed: sum('billed'), paid: sum('paid'), denied: sum('denied'),
    difference, unbalanced_claims: p.claims.filter(c => !c.balanced).length,
    balanced: difference === 0 && p.claims.every(c => c.balanced),
  };
}

/**
 * Reads 835 text. → { payments: [{ …payment, canonical }] } or { error }.
 * canonical = the payment's own segments, only for the one-way fingerprint; drop it right after hashing.
 */
export function parse835(text) {
  const sets = interchanges(String(text ?? ''));
  if (!sets.length) return { error: 'This isn’t an 835 remit file (it has no ISA header). PDF and Excel EOBs aren’t supported here.' };
  const payments = [];
  const others = new Set();
  let cutOff = false;
  for (const { sub, segments } of sets) {
    let set = null;
    for (const f of segments) {
      if (f[0] === 'ST') {
        if (set) cutOff = true;
        if (f[1] === '835') set = []; else { set = null; others.add(f[1]); }
      } else if (f[0] === 'SE') {
        if (set) payments.push({ ...readPayment(set, sub), canonical: set.map(x => x.join('*')).join('~') });
        set = null;
      } else if (set) set.push(f);
    }
    if (set) cutOff = true;
  }
  if (cutOff) return { error: 'This remit file is cut off (a payment has no end marker). Download it again.' };
  if (!payments.length) {
    const kind = { 837: 'a claim file (837)', 277: 'a claim status file (277)', 999: 'an acknowledgement (999)', 271: 'an eligibility file (271)' }[[...others][0]];
    return { error: kind ? `This is ${kind}, not an 835 remit.` : 'No 835 payments found in this file.' };
  }
  return { payments };
}

/** Adjustment totals by code for a list of payments: [{ code, group, reason, amount, claims, is_denial }], largest first. */
export function totalsByCode(payments) {
  const out = {};
  payments.forEach((p, i) => p.claims.forEach(c => c.adjustments.forEach(a => {
    const code = `${a.group_code}-${a.reason_code}`;
    const r = (out[`${code}|${a.is_denial}`] ??= { code, group: a.group_code, reason: a.reason_code, is_denial: a.is_denial, cents: 0, seen: new Set() });
    r.cents += cents(a.amount);
    r.seen.add(`${i}:${c.claim_no}`);
  })));
  return Object.values(out).map(({ cents: x, seen, ...r }) => ({ ...r, amount: money(x), claims: seen.size })).sort((a, b) => b.amount - a.amount);
}

// ── Denied claims for the Smart Worklist (Stage 3) ─────────────────────────

/** "CO-197 CO-16 N290": denial codes (largest first), then remark codes, whole codes only, up to 40 characters. */
function codeText(adjustments) {
  const denials = adjustments.filter(a => a.is_denial).sort((a, b) => b.amount - a.amount);
  const all = [...new Set([...denials.map(a => `${a.group_code}-${a.reason_code}`), ...denials.flatMap(a => a.remarks)])];
  let out = '';
  for (const c of all) { const next = out ? `${out} ${c}` : c; if (next.length > 40) break; out = next; }
  return out || null;
}

/**
 * Fully and partly denied claims as Smart Worklist items. balance = the denied amount; denial date = the payment date.
 * A claim number denied more than once in these payments (same payer) is listed once, with its latest denial.
 */
export function denialItems(payments, clientId) {
  const out = new Map();
  payments.forEach((p, i) => p.denied_claims.forEach(d => {
    const c = p.claims[d.claim_no - 1];
    const item = {
      claim_number: d.claim_number, payer_name: p.payer_name, payer_id: p.payer_id ?? null, client_id: clientId ?? null,
      dos_from: d.dos_from, dos_to: d.dos_to, billed: c.billed, balance: c.denied || money(cents(c.billed) - cents(c.paid)),
      aging_days: null, denial_date: p.paid_on, last_billed: null, denial_code: codeText(c.adjustments),
    };
    const key = d.claim_number ? `${p.payer_id ?? p.payer_name}|${d.claim_number}` : `${i}:${d.claim_no}`;
    const before = out.get(key);
    if (!before || (item.denial_date ?? '') >= (before.denial_date ?? '')) out.set(key, item);
  }));
  return [...out.values()];
}

// ── Denial Dashboard totals (Stage 2) ──────────────────────────────────────

/** Monday of the week a date (YYYY-MM-DD) falls in. */
function weekOf(iso) {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7));
  return d.toISOString().slice(0, 10);
}
const nextWeek = iso => { const d = new Date(`${iso}T00:00:00Z`); d.setUTCDate(d.getUTCDate() + 7); return d.toISOString().slice(0, 10); };

/**
 * Saved remit rows → { total, byCode, byPayer, byClient, weeks, undated }.
 * files = era_files · adjustments = denial rows of era_adjustments · notCounted = [{ file_id }], one per reversal /
 * information-only claim. Only active, fully saved payments count. rate = claims denied fully or partly ÷ claims.
 */
export function eraDashboard({ files, adjustments, notCounted }, { from, to, clientId = null, payerId = null, payers = [], clients = [] }) {
  const usable = files.filter(f => f.active && f.status === 'saved' && (!clientId || f.client_id === clientId) && (!payerId || f.payer_id === payerId));
  const counted = usable.filter(f => f.paid_on && f.paid_on >= from && f.paid_on <= to);
  const skip = {};
  notCounted.forEach(c => { skip[c.file_id] = (skip[c.file_id] ?? 0) + 1; });

  const blank = (key, name) => ({ key, name, claims: 0, denied_count: 0, partial_count: 0, billed: 0, paid: 0, denied: 0 });
  const add = (r, f) => {
    r.claims += f.claim_count - (skip[f.id] ?? 0); r.denied_count += f.denied_count; r.partial_count += f.partial_count;
    r.billed += cents(f.billed); r.paid += cents(f.paid); r.denied += cents(f.denied);
  };
  const finish = r => ({ ...r, billed: money(r.billed), paid: money(r.paid), denied: money(r.denied), rate: r.claims > 0 ? (r.denied_count + r.partial_count) / r.claims : null });
  const group = (keyOf, nameOf) => {
    const by = new Map();
    counted.forEach(f => { const k = keyOf(f); if (!by.has(k)) by.set(k, blank(k, nameOf(f))); add(by.get(k), f); });
    return by;
  };
  const largest = by => [...by.values()].map(finish).sort((a, b) => b.denied - a.denied || b.claims - a.claims);

  const total = blank('total', 'Total');
  counted.forEach(f => add(total, f));
  const byWeek = group(f => weekOf(f.paid_on), f => weekOf(f.paid_on));
  const keys = [...byWeek.keys()].sort();
  const weeks = [];
  for (let k = keys[0]; k && k <= keys.at(-1); k = nextWeek(k)) weeks.push(finish(byWeek.get(k) ?? blank(k, k)));   // quiet weeks show as 0

  const ids = new Set(counted.map(f => f.id));
  const codes = new Map();
  adjustments.filter(a => a.is_denial && ids.has(a.file_id)).forEach(a => {
    const code = `${a.group_code}-${a.reason_code}`;
    if (!codes.has(code)) codes.set(code, { code, group: a.group_code, reason: a.reason_code, cents: 0, seen: new Set(), remarks: {} });
    const r = codes.get(code);
    r.cents += cents(a.amount);
    r.seen.add(`${a.file_id}:${a.claim_no}`);
    (a.remarks ?? []).forEach(x => { r.remarks[x] = (r.remarks[x] ?? 0) + 1; });
  });
  const byCode = [...codes.values()].map(({ cents: x, seen, remarks, ...r }) => ({
    ...r, amount: money(x), claims: seen.size, remarks: Object.keys(remarks).sort((a, b) => remarks[b] - remarks[a]),   // most common first
  })).sort((a, b) => b.amount - a.amount);

  return {
    total: finish(total), byCode, weeks,
    byPayer: largest(group(f => f.payer_id ?? `n:${(f.payer_name ?? '').toUpperCase()}`, f => payers.find(p => p.id === f.payer_id)?.name ?? f.payer_name ?? 'Unknown payer')),
    byClient: largest(group(f => f.client_id, f => clients.find(c => c.id === f.client_id)?.name ?? 'Client')),
    undated: usable.filter(f => !f.paid_on).length,
  };
}
