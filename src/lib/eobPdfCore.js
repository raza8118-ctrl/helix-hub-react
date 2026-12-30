// PDF EOB reader, roadmap 11.5. Pure (positioned text → 835 text), so scripts/eobPdf.test.mjs can test it.
// The layout clearinghouses print from an 835 (columns PROV · SERV DATE · POS · NOS · PROC · MODS · BILLED …). The codes and
// amounts are written back as 835 text in memory and read by era835.js, so a PDF follows exactly the same rules as an 835.
// PHI: names, member IDs, patient account numbers and references are never picked out. The payer's claim number and the
// dates of service go the same way as in an 835: memory only, and to the Smart Worklist if the user sends them.
// Nothing is guessed: every line, claim and the check must add up to the EOB's own totals, otherwise the PDF is refused.

const HEADINGS = ['SERV', 'POS', 'NOS', 'PROC', 'MODS', 'BILLED', 'ALLOWED', 'DEDUCT', 'COINS', 'GRP/RC-AMT', 'PD'];
const AMOUNT = /^-?\d[\d,]*\.\d{2}$|^-?\.\d{2}$/;
const CODE = /^(CO|PR|OA|PI|CR)-([A-Z]?\d{1,3})$/;
const HEADER_LABEL = /^(EIN|NPI|EFT|PAYEE ID|CHECK NUM|CHECK DATE|CHECK AMT|PRODUCTION DATE):/;
const HIPPS = /^[1-4][A-L][ABC][1-3]1$/;                       // home health episode code
const cents = v => Math.round(Number(String(v).replace(/,/g, '')) * 100);
const dollars = c => (c / 100).toFixed(2);
const plain = v => String(v ?? '').replace(/[*:~^|\r\n]+/g, ' ').replace(/\s+/g, ' ').trim();

class Refused extends Error {}
const refuse = message => { throw new Refused(message); };

/** Positioned text of a page → rows from top to bottom, each a list of words { x, end, t } from left to right. */
export function toRows(pieces) {
  const words = pieces.flatMap(p => {
    const width = p.w / Math.max(p.str.length, 1);
    return [...p.str.matchAll(/\S+/g)].map(m => ({ x: p.x + m.index * width, end: p.x + (m.index + m[0].length) * width, y: p.y, t: m[0] }));
  }).sort((a, b) => b.y - a.y || a.x - b.x);
  const rows = [];
  for (const w of words) {
    const last = rows.at(-1);
    if (last && Math.abs(last.y - w.y) <= 2) last.words.push(w); else rows.push({ y: w.y, words: [w] });
  }
  return rows.map(r => r.words.sort((a, b) => a.x - b.x));
}
const text = row => row.map(w => w.t).join(' ');

/** Column positions when this row is the heading row, else null. */
function headingsOf(row) {
  const at = {};
  let from = 0;
  for (const h of HEADINGS) {
    const i = row.findIndex((w, k) => k >= from && w.t === h);
    if (i < 0) return null;
    at[h] = row[i].x; from = i + 1;
  }
  return at;
}

/** The block at the top of every page: payer, payee, check number, date and amount. rest = the rows below it. */
function readTop(rows) {
  let last = -1;
  const top = { payer: null, payee: null, number: null, eft: false, date: null, total: null };
  rows.slice(0, 16).forEach((row, i) => {
    const k = row.findIndex((w, n) => HEADER_LABEL.test(text(row.slice(n))));
    if (k < 0 || /^NAME:/.test(row[0].t)) return;
    last = i;
    const [, label, value] = text(row.slice(k)).match(/^([A-Z ]+):\s*(.*)$/) ?? [];
    if (label === 'EIN') top.payee = plain(text(row.slice(0, k)));
    if (label === 'CHECK NUM' || label === 'EFT') { top.number = value.match(/^[A-Za-z0-9-]+$/)?.[0] ?? null; top.eft = label === 'EFT'; }
    const d = label === 'CHECK DATE' && value.match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
    if (d) top.date = `${d[3]}${d[1]}${d[2]}`;
    if (label === 'CHECK AMT' && AMOUNT.test(value)) top.total = cents(value);
  });
  if (last < 0) return { top: null, rest: rows };
  top.payer = plain(text(rows[0]));
  return { top, rest: rows.slice(last + 1) };
}

/** "1123" "112326" → { from, to } as YYYYMMDD. The first one has no year: it is never after the second. */
function serviceDates(a, b) {
  const to = `20${b.slice(4)}${b.slice(0, 4)}`;
  const from = `${Number(b.slice(4)) + 2000 - (a > b.slice(0, 4) ? 1 : 0)}${a}`;
  const real = d => { const t = new Date(`${d.slice(0, 4)}-${d.slice(4, 6)}-${d.slice(6)}T00:00:00Z`); return !Number.isNaN(t.getTime()) && t.toISOString().slice(0, 10).replace(/-/g, '') === d; };
  return real(from) && real(to) ? { from, to } : null;
}

/** [code, amount, code, amount …] → adjustments, or null when it is anything else. */
function readAdjustments(words) {
  if (!words.length || words.length % 2) return null;
  const out = [];
  for (let i = 0; i < words.length; i += 2) {
    const m = words[i].t.match(CODE);
    if (!m || !AMOUNT.test(words[i + 1].t)) return null;
    out.push({ group: m[1], reason: m[2], amount: cents(words[i + 1].t) });
  }
  return out;
}

/** A service line, or null when the row isn't one. */
function readLine(row, at, no, claimNo) {
  const inDates = row.filter(w => w.x >= at.SERV - 6 && w.x < at.POS - 3).map(w => w.t);
  if (inDates.length !== 2 || !/^\d{4}$/.test(inDates[0]) || !/^\d{6}$/.test(inDates[1])) return null;
  const bad = () => refuse(`Line ${no} of claim ${claimNo} could not be read.`);
  const dates = serviceDates(...inDates);
  if (!dates) bad();
  const right = row.filter(w => w.end > at.BILLED);
  const between = (a, b) => row.filter(w => w.end <= at.BILLED && w.x >= at[a] - 4 && (!b || w.x < at[b] - 4)).map(w => w.t);
  const [units] = between('NOS', 'PROC'), [proc, ...extra] = between('PROC', 'MODS'), mods = between('MODS');
  const amounts = right.filter(w => AMOUNT.test(w.t)), code = right.find(w => CODE.test(w.t));
  if (extra.length || !/^[A-Z0-9]{4,5}$/.test(proc ?? '') || !/^-?\d+(\.\d+)?$/.test(units ?? '') || !mods.every(m => /^[A-Z0-9]{2}$/.test(m))) bad();
  if (amounts.length !== (code ? 6 : 5) || right.length !== amounts.length + (code ? 1 : 0)) bad();
  const [billed, allowed, deduct, coins] = amounts.map(w => cents(w.t));
  return { ...dates, units, proc, mods, billed, allowed, deduct, coins, paid: cents(amounts.at(-1).t), adj: code ? [{ ...readAdjustments([code, amounts[4]])[0] }] : [], remarks: [] };
}

const sum = (list, k) => list.reduce((s, x) => s + x[k], 0);

/** Checks a claim against its own totals row and adds the deductible / coinsurance when they aren't among the codes. */
function finishClaim(c, no) {
  const name = `Claim ${no}`;
  if (!c.status) refuse(`${name} has no status.`);
  if (!c.totals) refuse(`${name} has no totals. The PDF may be cut off.`);
  const [billed, allowed, deduct, coins, rc, paid] = c.totals;
  const listed = [...c.adj, ...c.lines.flatMap(l => l.adj)];
  if (sum(listed, 'amount') !== rc) refuse(`${name}: the adjustments don’t add up to the claim total.`);
  for (const [k, t] of [['billed', billed], ['allowed', allowed], ['deduct', deduct], ['coins', coins], ['paid', paid]]) {
    if (c.lines.length && sum(c.lines, k) !== t && !(k === 'paid' && c.adj.length)) refuse(`${name}: the service lines don’t add up to the claim total.`);
  }
  const patient = (x, b, p) => {
    const rest = b - p - sum(x.adj, 'amount');
    if (!rest) return;
    // Some print PR-1 / PR-2 only in their own columns
    const has = r => x.adj.some(a => a.group === 'PR' && a.reason === r);
    if (rest !== x.deduct + x.coins || (x.deduct && has('1')) || (x.coins && has('2'))) refuse(`${name}: billed, adjustments and paid don’t add up.`);
    if (x.deduct) x.adj.push({ group: 'PR', reason: '1', amount: x.deduct });
    if (x.coins) x.adj.push({ group: 'PR', reason: '2', amount: x.coins });
  };
  c.lines.forEach(l => patient(l, l.billed, l.paid));
  if (!c.lines.length) patient(Object.assign(c, { deduct, coins }), billed, paid);
  else if (sum(c.lines, 'paid') - sum(c.adj, 'amount') !== paid) refuse(`${name}: billed, adjustments and paid don’t add up.`);
  return { ...c, billed, paid };
}

/** One payment (its pages' rows) → claims, provider adjustments and the EOB's own totals. */
function readPayment(top, pages) {
  const claims = [], plb = [];
  let at = null, claim = null, part = 'claims', totals = null, wantTotals = false;
  const close = () => { if (claim) claims.push(finishClaim(claim, claims.length + 1)); claim = null; };
  for (const row of pages.flat()) {
    const t = text(row), first = row[0].t;
    if (part === 'glossary') break;
    if (/^GLOSSARY:/.test(t)) { part = 'glossary'; continue; }
    if (/^PROVIDER ADJ DETAILS:/.test(t)) { close(); part = 'plb'; continue; }
    if (/^TOTALS: # OF CLAIMS/.test(t)) { close(); part = 'totals'; wantTotals = true; continue; }
    if (part === 'totals') {
      if (wantTotals && /^\d+$/.test(first)) { totals = row.slice(1).map(w => w.t); if (totals.length !== 8 || !totals.every(x => AMOUNT.test(x))) refuse('The totals of the check could not be read.'); totals = [Number(first), ...totals.map(cents)]; wantTotals = false; }
      continue;
    }
    if (part === 'plb') {
      if (/^[A-Z0-9]{2}$/.test(first) && AMOUNT.test(row.at(-1).t)) plb.push({ code: first, amount: cents(row.at(-1).t) });
      continue;
    }
    const h = headingsOf(row);
    if (h) { at = h; continue; }
    if (/^NAME:/.test(first)) {
      close();
      const moa = t.match(/ MOA:\s*(.*)$/)?.[1] ?? '';
      claim = { number: t.match(/ ICN:\s*([A-Za-z0-9][A-Za-z0-9./-]*)(?= |$)/)?.[1] ?? '', status: null, moa: moa.split(/[\s,]+/).filter(x => /^[A-Z]{1,2}\d{1,3}$/.test(x)).slice(0, 5), adj: [], lines: [], totals: null, patient: 0 };
      continue;
    }
    if (!claim || !at) continue;
    const status = t.match(/(?:^| )Status:\s*(\d{1,2})(?= |$)/i);
    if (status && !claim.lines.length) { claim.status = status[1]; continue; }
    if (/^PT RESP /.test(t) && / TOTALS /.test(t)) {
      const amounts = t.split(' TOTALS ')[1].split(' ');
      if (amounts.length !== 6 || !amounts.every(x => AMOUNT.test(x))) refuse(`The totals of claim ${claims.length + 1} could not be read.`);
      claim.totals = amounts.map(cents);
      claim.patient = cents(row[2].t) || 0;
      continue;
    }
    if (claim.totals) continue;                                  // "ADJ TO TOTALS", "NET"
    const line = readLine(row, at, claim.lines.length + 1, claims.length + 1);
    if (line) { claim.lines.push(line); continue; }
    const adj = readAdjustments(row);
    if (adj) { (claim.lines.at(-1) ?? claim).adj.push(...adj); continue; }
    if (/^REM:/.test(t)) (claim.lines.at(-1) ?? claim).remarks?.push(...t.slice(4).split(/[\s,]+/).filter(x => /^[A-Z]{1,2}\d{1,4}$/.test(x)));
  }
  close();
  if (!claims.length) refuse('No claims were found in this PDF.');
  if (!totals) refuse('The totals of the check are missing. The PDF may be cut off.');
  const [count, billed, , , , rc, paid, provider, check] = totals;
  const listedRc = claims.reduce((s, c) => s + c.totals[4], 0);
  if (count !== claims.length) refuse(`The EOB lists ${count} claims, but ${claims.length} could be read.`);
  if (sum(claims, 'billed') !== billed || sum(claims, 'paid') !== paid || listedRc !== rc) refuse('The claims don’t add up to the totals of the check.');
  if (sum(plb, 'amount') !== provider) refuse('The provider adjustments don’t add up.');
  if (check !== top.total || paid - provider !== check) refuse('The claims and adjustments don’t add up to the check amount.');
  return { claims, plb };
}

/** Everything read, written as one 835 payment. Only codes, amounts, dates of service and the payer's claim number. */
function to835({ top, claims, plb }) {
  const out = [`BPR*I*${dollars(top.total)}*C*${top.total === 0 ? 'NON' : top.eft ? 'ACH' : 'CHK'}************${top.date}`, `TRN*1*${top.number ?? ''}`, `N1*PR*${top.payer}`, `N1*PE*${top.payee ?? ''}`];
  const cas = list => list.forEach(a => out.push(`CAS*${a.group}*${a.reason}*${dollars(a.amount)}`));
  for (const c of claims) {
    out.push(`CLP**${c.status}*${dollars(c.billed)}*${dollars(c.paid)}*${dollars(c.patient)}**${c.number}`);
    cas(c.adj);
    if (c.moa.length) out.push(`MOA***${c.moa.join('*')}`);
    for (const l of c.lines) {
      const code = /^\d{4}$/.test(l.proc) ? `NU:${l.proc}` : HIPPS.test(l.proc) ? `HP:${l.proc}` : ['HC', l.proc, ...l.mods].join(':');
      out.push(`SVC*${code}*${dollars(l.billed)}*${dollars(l.paid)}*${HIPPS.test(l.proc) ? '0023' : ''}*${l.units}`);
      if (l.from === l.to) out.push(`DTM*472*${l.from}`); else out.push(`DTM*150*${l.from}`, `DTM*151*${l.to}`);
      cas(l.adj);
      out.push(`AMT*B6*${dollars(l.allowed)}`);
      l.remarks.forEach(r => out.push(`LQ*HE*${r}`));
    }
  }
  if (plb.length) out.push(`PLB*0*0*${plb.map(x => `${x.code}*${dollars(x.amount)}`).join('*')}`);
  return `ST*835*1~${out.join('~')}~SE*1*1~`;
}

/**
 * Pages of positioned text ([{ x, y, w, str }] each) → { text } (835 text, one payment per check in the PDF) or { error }.
 */
export function eobTo835(pages) {
  if (!pages.some(p => p.length)) return { error: 'This PDF is a scan or a photo, so its text can’t be read. Use the 835 file, or a PDF downloaded from the clearinghouse.' };
  try {
    const payments = [];
    for (const page of pages) {
      const { top, rest } = readTop(toRows(page));
      const same = top && payments.at(-1) && ['number', 'date', 'total'].every(k => payments.at(-1).top[k] === top[k]);
      if (top && !same) payments.push({ top, pages: [rest] });
      else if (payments.length) payments.at(-1).pages.push(rest);
    }
    if (!payments.length || !payments[0].pages.flat().some(headingsOf)) return { error: 'This PDF’s layout isn’t supported yet. Use the 835 file for this payment.' };
    const sets = payments.map(p => {
      if (!p.top.date || p.top.total == null) refuse('The check date or check amount could not be read.');
      return to835({ top: p.top, ...readPayment(p.top, p.pages) });
    });
    const isa = ['ISA', '00', ' '.repeat(10), '00', ' '.repeat(10), 'ZZ', 'EOBPDF'.padEnd(15), 'ZZ', 'EOBPDF'.padEnd(15), '000000', '0000', '^', '00501', '000000001', '0', 'P', ':'].join('*');
    return { text: `${isa}~${sets.join('')}IEA*1*000000001~` };
  } catch (e) {
    if (e instanceof Refused) return { error: `${e.message} Nothing was taken from this PDF; use the 835 file for it.` };
    throw e;
  }
}
