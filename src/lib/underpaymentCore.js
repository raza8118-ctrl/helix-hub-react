// Underpayment check, roadmap 11.4 Stage 2. Pure (no database), so scripts/underpayment.test.mjs can test it.
// Compares what the payer allowed on each service line (era835.js → payment.service, memory only) with the contract rate.
// When something isn't certain the line is "Can't check" with the reason; it is never guessed.
import { ALL_CODE } from './payerRatesCore.js';
import { denialItems } from './era835.js';

export const RESULTS = { short: 'Short', match: 'Matches', over: 'Paid more', unknown: 'Can’t check' };
export const WHY = {
  no_payer: 'The payer isn’t matched to the directory', no_rates: 'No contract rates for this client and payer', no_rate: 'No rate for this service',
  no_rate_date: 'No rate on the date of service', no_date: 'The remit gives no date of service', no_lines: 'The remit has no service lines',
  claim_level: 'The payer adjusted the whole claim, not each line', unbalanced: 'The line’s amounts don’t add up', zero: 'Paid $0 with no denial code',
  episode: 'Medicare home health episode (PDGM)', units: 'Several units on one line: the number of visits isn’t clear',
  several: 'More than one contract rate could apply', billed_low: 'Billed less than the contract rate, and the rate has no “lower of” rule',
};
export const UNDERPAID = 'UNDERPAID';      // stands in the worklist's denial code column
const LINE_CENTS = 2;                      // rounding
const CLAIM_CENTS = 100;                   // less than $1.00 on a claim is ignored

const cents = v => Math.round(Number(v ?? 0) * 100 + 1e-6);
const money = c => c / 100;
const words = m => (m ? m.split(' ') : []);
const runs = (r, date) => r.starts_on <= date && (r.ends_on ?? '9999') >= date;

/** The rates that fit a line best: procedure code first (most matching modifiers), then revenue code, then "all other services". */
function bestRates(rates, line) {
  const fits = rates.filter(r => words(r.modifier).every(m => line.mods.includes(m)));
  for (const code of [line.proc, line.rev, ALL_CODE]) {
    const same = code ? fits.filter(r => r.code === code) : [];
    if (same.length) { const most = Math.max(...same.map(r => words(r.modifier).length)); return same.filter(r => words(r.modifier).length === most); }
  }
  return [];
}

/** What a rate pays for a line, in cents: { low, high }. They differ only when the number of visits isn't clear. */
function expected(r, line) {
  const amount = Number(r.amount), billed = cents(line.billed);
  if (r.rate_type === 'percent') { const x = Math.round((billed * amount) / 100); return { low: x, high: x, full: x }; }
  let low = 1, high = 1;
  if (r.rate_type !== 'visit') low = high = line.units;
  else if (line.units > 1 && !/^G\d{4}$/.test(line.proc ?? '')) high = line.units;     // G-codes: 15-minute units of one visit
  const cap = x => (r.lesser_of ? Math.min(x, billed) : x);
  const [a, b] = [low, high].map(n => Math.round(amount * 100 * n + 1e-6));
  return { low: cap(a), high: cap(b), full: a };
}

/** One line → { result, why, expected, short } in cents, or null when it isn't compared (denied, or a penny line). */
function checkLine(line, rates) {
  if (cents(line.billed) <= 1 && cents(line.paid) <= 0) return null;
  if (line.denied) return null;
  const no = why => ({ result: 'unknown', why, expected: null, short: 0 });
  if (!line.balanced) return no('unbalanced');
  const allowed = cents(line.allowed);
  if (allowed <= 0) return no('zero');
  if (!line.date) return no('no_date');
  if (line.units <= 0) return no('units');

  // The remit doesn't name the plan: each plan with its own rate for this service is a possibility
  const now = rates.filter(r => runs(r, line.date));
  const own = now.filter(r => r.plan_id != null);
  const found = [bestRates(now.filter(r => r.plan_id == null), line), ...[...new Set(own.map(r => r.plan_id))].map(id => bestRates(own.filter(r => r.plan_id === id), line))].flat();
  if (!found.length) return no(bestRates(rates, line).length ? 'no_rate_date' : 'no_rate');
  const pays = found.map(r => expected(r, line));
  const low = Math.min(...pays.map(x => x.low)), high = Math.max(...pays.map(x => x.high));
  const near = x => Math.abs(allowed - x) <= LINE_CENTS;

  const hit = pays.find(x => near(x.high));
  if (hit) return { result: 'match', why: null, expected: hit.high, short: 0 };
  if (allowed < low - LINE_CENTS) {
    if (allowed >= cents(line.billed) - LINE_CENTS) return no('billed_low');
    return { result: 'short', why: null, expected: low, short: low - allowed };       // the least the contract could pay
  }
  if (allowed > high + LINE_CENTS) return { result: 'over', why: null, expected: high, short: 0 };
  return no(pays.every(x => x.low === x.high) ? 'several' : 'units');
}

/**
 * Every claim of one payment against the client's rates.
 * → { hasRates, claims: [{ claim_no, result, short, rows }], counts, short, skipped } — amounts in dollars, no dates or claim numbers.
 * rows = one per code / modifier / result / reason. Skipped (not compared): secondary, reversal, information-only and denied claims.
 */
export function checkPayment(payment, allRates, clientId) {
  const live = (allRates ?? []).filter(r => r.active !== false && r.client_id === clientId);
  const rates = live.filter(r => r.payer_id === payment.payer_id);
  const claims = [], skipped = { secondary: 0, other: 0 };
  for (const s of payment.service ?? []) {
    const outcome = payment.claims[s.claim_no - 1]?.outcome;
    if (outcome === 'reversal' || outcome === 'info' || outcome === 'denied') { skipped.other++; continue; }
    if (s.secondary) { skipped.secondary++; continue; }
    const whole = !payment.payer_id ? 'no_payer' : !rates.length ? 'no_rates' : !s.lines.length ? 'no_lines' : s.claim_level ? 'claim_level'
      : s.lines.some(l => l.rev === '0023' && l.paid > 0) ? 'episode' : null;
    const checked = whole ? [] : s.lines.map(l => [l, checkLine(l, rates)]).filter(([, r]) => r);
    if (!whole && !checked.length) { skipped.other++; continue; }
    let short = checked.reduce((t, [, r]) => t + r.short, 0);
    if (short < CLAIM_CENTS) { checked.forEach(([, r]) => { if (r.result === 'short') { r.result = 'match'; r.short = 0; } }); short = 0; }
    const by = new Map();
    for (const [l, r] of checked) {
      const modifier = [...l.mods].sort().join(' ');
      const key = [l.proc, l.rev, modifier, r.result, r.why].join('|');
      const row = by.get(key) ?? { proc_code: l.proc, rev_code: l.rev, modifier, result: r.result, why: r.why, lines: 0, units: 0, billed: 0, allowed: 0, expected: 0, short: 0 };
      row.lines++; row.units += l.units; row.billed += cents(l.billed); row.allowed += cents(l.allowed); row.expected += r.expected ?? 0; row.short += r.short;
      by.set(key, row);
    }
    if (whole) by.set('claim', { proc_code: null, rev_code: null, modifier: '', result: 'unknown', why: whole, lines: s.lines.length, units: 0, billed: cents(payment.claims[s.claim_no - 1]?.billed), allowed: null, expected: 0, short: 0 });
    const rows = [...by.values()].map(r => ({ ...r, billed: money(r.billed), allowed: r.allowed == null ? null : money(r.allowed), expected: r.result === 'unknown' ? null : money(r.expected), short: money(r.short) }));
    const has = x => rows.some(r => r.result === x);
    claims.push({ claim_no: s.claim_no, result: ['short', 'unknown', 'over'].find(has) ?? 'match', short: money(short), rows });
  }
  const counts = { short: 0, match: 0, over: 0, unknown: 0 };
  claims.forEach(c => { counts[c.result]++; });
  return { hasRates: live.length > 0, claims, counts, short: money(claims.reduce((t, c) => t + cents(c.short), 0)), skipped };
}

/** Totals over several payments' rows: [{ …row, claims }], most money short first. pick = which result. */
export function groupRows(checks, pick) {
  const by = new Map();
  checks.forEach((k, i) => k.claims.forEach(c => c.rows.filter(r => r.result === pick).forEach(r => {
    const key = pick === 'unknown' ? [r.why, r.why === 'no_rate' || r.why === 'no_rate_date' ? r.proc_code ?? r.rev_code : ''].join('|') : [r.proc_code, r.rev_code, r.modifier].join('|');
    const t = by.get(key) ?? { key, ...r, lines: 0, billed: 0, allowed: 0, expected: 0, short: 0, seen: new Set() };
    t.lines += r.lines; t.seen.add(`${i}:${c.claim_no}`);
    ['billed', 'allowed', 'expected', 'short'].forEach(f => { t[f] += cents(r[f]); });
    by.set(key, t);
  })));
  return [...by.values()].map(({ seen, ...t }) => ({ ...t, claims: seen.size, billed: money(t.billed), allowed: money(t.allowed), expected: money(t.expected), short: money(t.short) }))
    .sort((a, b) => b.short - a.short || b.claims - a.claims);
}

/**
 * Smart Worklist items: the denied claims, plus the underpaid ones when withShort. A claim that is both is listed once,
 * with both amounts. checks[i] belongs to payments[i]. The appeal deadline is counted from the payment date.
 */
export function workItems(payments, checks, clientId, withShort) {
  const items = denialItems(payments, clientId);
  if (!withShort) return items;
  const keyOf = (payer, number) => `${payer}|${number}`;
  const byKey = new Map(items.filter(i => i.claim_number).map(i => [keyOf(i.payer_id ?? i.payer_name, i.claim_number), i]));
  const mine = new Map();
  payments.forEach((p, i) => (checks[i]?.claims ?? []).filter(c => c.short > 0).forEach(c => {
    const s = p.service.find(x => x.claim_no === c.claim_no);
    const claim = p.claims[c.claim_no - 1];
    const key = s.claim_number ? keyOf(p.payer_id ?? p.payer_name, s.claim_number) : null;
    const denied = key && byKey.get(key);
    if (denied && !mine.has(key)) {
      if (denied.denial_date === p.paid_on) {                    // same payment: denied part + short part
        denied.balance = money(cents(denied.balance) + cents(c.short));
        denied.denial_code = [denied.denial_code, UNDERPAID].filter(Boolean).join(' ').slice(0, 40);
      }
      return;
    }
    const item = {
      claim_number: s.claim_number, payer_name: p.payer_name, payer_id: p.payer_id ?? null, client_id: clientId ?? null, dos_from: s.dos_from, dos_to: s.dos_to,
      billed: claim.billed, balance: c.short, aging_days: null, denial_date: p.paid_on, last_billed: null, denial_code: UNDERPAID,
    };
    const before = key && mine.get(key);
    if (before) { if ((p.paid_on ?? '') >= (before.denial_date ?? '')) Object.assign(before, item); return; }
    if (key) { byKey.set(key, item); mine.set(key, item); }
    items.push(item);
  }));
  return items;
}

// ── Results (Stage 3) ───────────────────────────────────────────────────────

/**
 * Saved results → { total, byPayer, byClient, byCode, unknown, recovery }. Only saved, active remits count.
 * total / groups: claims = with something compared, short_claims, expected and allowed of the SHORT lines, short.
 * recovery = appeals whose only code is UNDERPAID (null = the appeals could not be read); mixed = denied and underpaid
 * together, left out because their dollars can't be told apart.
 */
export function underpaymentResults({ files, checks, appeals }, { from, to, clientId = null, payerId = null, payers = [], clients = [] }) {
  const mine = x => (!clientId || x.client_id === clientId) && (!payerId || x.payer_id === payerId);
  const byId = new Map(files.filter(f => f.active && f.status === 'saved' && f.paid_on >= from && f.paid_on <= to && mine(f)).map(f => [f.id, f]));
  const rows = checks.filter(r => byId.has(r.file_id)).map(r => ({ ...r, file: byId.get(r.file_id), claim: `${r.file_id}:${r.claim_no}` }));
  const compared = rows.filter(r => r.result !== 'unknown');
  const claimsOf = list => new Set(list.map(r => r.claim)).size;
  const add = (list, k) => list.reduce((s, r) => s + cents(r[k]), 0) / 100;
  const sum = (key, name, list) => {
    const short = list.filter(r => r.result === 'short');
    return { key, name, claims: claimsOf(list), short_claims: claimsOf(short), lines: short.reduce((s, r) => s + r.lines, 0), expected: add(short, 'expected'), allowed: add(short, 'allowed'), short: add(short, 'short') };
  };
  const split = (list, keyOf) => { const by = new Map(); list.forEach(r => { const k = keyOf(r); if (!by.has(k)) by.set(k, []); by.get(k).push(r); }); return [...by]; };
  const group = (keyOf, nameOf) => split(compared, keyOf).map(([k, list]) => sum(k, nameOf(list[0]), list)).sort((a, b) => b.short - a.short || b.claims - a.claims);
  const service = r => [r.proc_code ?? r.rev_code ?? 'No code', r.modifier].filter(Boolean).join(' ');
  const payerKey = x => x.payer_id ?? `n:${(x.payer_name ?? '').toUpperCase()}`;
  const payerName = x => payers.find(p => p.id === x.payer_id)?.name ?? x.payer_name ?? 'Unknown payer';

  const noRate = r => ['no_rate', 'no_rate_date'].includes(r.why);
  const unknownRows = rows.filter(r => r.result === 'unknown');
  const unknown = split(unknownRows, r => [r.why, payerKey(r.file), noRate(r) ? r.proc_code ?? r.rev_code : ''].join('|'))
    .map(([key, list]) => ({ key, why: list[0].why, payer: payerName(list[0].file), service: noRate(list[0]) ? list[0].proc_code ?? list[0].rev_code ?? '' : '', claims: claimsOf(list), billed: add(list, 'billed') }))
    .sort((a, b) => b.claims - a.claims || b.billed - a.billed);

  let recovery = null;
  if (appeals) {
    const codes = a => String(a.denial_code ?? '').split(' ').filter(Boolean);
    const about = appeals.filter(a => a.active !== false && a.status !== 'withdrawn' && mine(a) && codes(a).includes(UNDERPAID));
    const only = about.filter(a => codes(a).length === 1);
    const inRange = a => ['won', 'partial', 'lost'].includes(a.status) && a.decided_on >= from && a.decided_on <= to;
    const decided = only.filter(inRange), waiting = only.filter(a => ['sent', 'received'].includes(a.status));
    recovery = {
      recovered: add(decided, 'recovered'), appealed: add(decided, 'amount'), decided: decided.length,
      waiting: { count: waiting.length, amount: add(waiting, 'amount') }, mixed: about.filter(a => codes(a).length > 1 && (inRange(a) || ['sent', 'received'].includes(a.status))).length,
    };
  }
  return {
    total: { ...sum('total', 'Total', compared), all_claims: claimsOf(rows), unknown_claims: claimsOf(unknownRows) },
    byPayer: group(r => payerKey(r.file), r => payerName(r.file)),
    byClient: group(r => r.file.client_id, r => clients.find(c => c.id === r.file.client_id)?.name ?? 'Client'),
    byCode: group(service, service), unknown, recovery,
  };
}
