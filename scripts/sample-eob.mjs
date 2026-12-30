// MADE-UP PDF EOBs for tests (roadmap 11.5): the clearinghouse layout as positioned text. Every name, ID and amount is invented.
// samplePages(options) → pages of [{ x, y, w, str }], the same shape the app gets from a PDF.

const W = 4.17;                                     // width of one character
const at = { npi: 33, from: 98, to: 119, pos: 156, nos: 179, proc: 203, mods: 234, billed: 328, allowed: 368, deduct: 404, coins: 436, code: 446, adj: 522, pd: 562 };
const left = (x, str) => ({ x, str: String(str) });
const right = (end, n) => { const str = typeof n === 'number' ? n.toFixed(2) : n; return { x: end - str.length * W, str }; };

/** claims: [{ icn, status, moa, lines: [{ proc, mods, units, from, to, billed, allowed, deduct, coins, adj: [['CO-45', 10]], paid, rem }], totals }] */
export function samplePages({ payer = 'SAMPLE HEALTH PLAN, INC', number = '900001', eft = false, date = '12/15/2026', total, claims, plb = [], perPage = 80, breakTotals = 0, count }) {
  const rows = [];
  const sum = (list, f) => Math.round(list.reduce((s, x) => s + f(x), 0) * 100) / 100;
  const rcOf = l => sum(l.adj ?? [], a => a[1]);
  const heading = [left(33, 'PROV'), left(98, 'SERV'), left(119, 'DATE'), left(156, 'POS'), left(179, 'NOS'), left(203, 'PROC'), left(234, 'MODS'), left(302, 'BILLED'), left(339, 'ALLOWED'), left(379, 'DEDUCT'), left(415, 'COINS'), left(465, 'GRP/RC-AMT'), left(533, 'PROV'), left(554, 'PD')];
  const all = { billed: 0, allowed: 0, deduct: 0, coins: 0, rc: 0, paid: 0 };
  for (const c of claims) {
    rows.push([left(33, 'NAME:ZZFAKE,'), left(92, 'NAMEY'), left(146, 'MBR:FAKEID777'), left(253, 'ACNT:FAKEACCT'), left(372, `ICN:${c.icn}`), ...(c.moa ? [left(473, `MOA:${c.moa}`)] : [])]);
    rows.push([left(33, 'CORRECTED:'), left(79, 'ZZOTHER'), left(144, 'HICN:FAKEID888')]);
    rows.push([left(33, 'CLM'), left(50, `Status:${c.status ?? 1}`), left(98, 'MRN:')]);
    for (const l of c.lines) {
      const [first, ...more] = l.adj ?? [];
      rows.push([left(at.npi, '1999999984'), left(at.from, l.from ?? '1110'), left(at.to, l.to ?? '111026'), left(at.pos, '32'), left(at.nos, l.units ?? 1), left(at.proc, l.proc), ...(l.mods ? [left(at.mods, l.mods)] : []),
        right(at.billed, l.billed), right(at.allowed, l.allowed), right(at.deduct, l.deduct ?? 0), right(at.coins, l.coins ?? 0), ...(first ? [left(at.code, first[0]), right(at.adj, first[1])] : []), right(at.pd, l.paid)]);
      more.forEach(a => rows.push([left(at.code, a[0]), right(at.adj, a[1])]));
      if (l.rem) rows.push([left(33, `REM: ${l.rem}`)]);
    }
    const s = { billed: sum(c.lines, l => l.billed), allowed: sum(c.lines, l => l.allowed), deduct: sum(c.lines, l => l.deduct ?? 0), coins: sum(c.lines, l => l.coins ?? 0), rc: sum(c.lines, rcOf), paid: sum(c.lines, l => l.paid) };
    Object.keys(all).forEach(k => { all[k] = Math.round((all[k] + s[k]) * 100) / 100; });
    rows.push([left(33, 'PT RESP'), left(67, (s.deduct + s.coins).toFixed(2)), left(234, 'CLM TOTALS'), right(at.billed, s.billed), right(at.allowed, s.allowed), right(at.deduct, s.deduct), right(at.coins, s.coins), right(at.adj, s.rc), right(at.pd, s.paid + breakTotals)]);
    rows.push([left(33, 'ADJ TO TOTALS:'), left(156, 'PREV PD 0.00'), left(234, 'INTEREST 0.00'), left(328, 'LATE FILING CHARGE')], [left(328, '0.00')], [left(529, 'NET'), right(at.pd, s.paid)]);
  }
  const provider = sum(plb, p => p[1]);
  const check = total ?? Math.round((all.paid - provider) * 100) / 100;
  rows.push([left(46, 'TOTALS: # OF CLAIMS'), left(146, 'BILLED AMT'), left(200, 'ALLOWED AMT'), left(255, 'DEDUCT AMT'), left(307, 'COINS AMT'), left(364, 'RC-AMT'), left(413, 'PROV PAID'), left(467, 'PROV ADJ'), left(516, 'CHECK AMT')]);
  rows.push([left(112, count ?? claims.length), right(182, all.billed), right(238, all.allowed), right(285, all.deduct), right(334, all.coins), right(391, all.rc), right(447, all.paid), right(494, provider), right(549, check)]);
  if (plb.length) rows.push([left(33, 'PROVIDER ADJ DETAILS:'), left(219, 'PLB REASON CODE'), left(314, 'FCN / Other Identifier'), left(472, 'AMOUNT')], ...plb.map(p => [left(246, p[0]), left(314, 'FAKEREF 5555'), right(497, p[1])]));
  rows.push([left(33, 'GLOSSARY:'), left(83, 'Adjustment, Group, Reason, MOA, and Remark codes')], [left(33, 'CO-'), left(83, 'Contractual obligations')]);

  const top = [
    [left(33, payer)], [left(33, '1 SAMPLE STREET')], [left(33, 'SAMPLETOWN, TX 70000')],
    [left(33, 'SAMPLE INDEPENDENT HH'), left(324, 'EIN:'), left(443, '999999999')], [left(33, '2 SAMPLE ROAD'), left(324, eft ? 'EFT:' : 'CHECK NUM:'), left(443, number)],
    [left(324, 'CHECK DATE:'), left(443, date)], [left(324, 'CHECK AMT:'), left(443, check.toLocaleString('en-US', { minimumFractionDigits: 2 }))],
  ];
  const pages = [];
  for (let i = 0; i < rows.length; i += perPage) {
    const body = [...top, ...(i === 0 || rows[i][0].str !== 'PROVIDER ADJ DETAILS:' ? [heading] : []), ...rows.slice(i, i + perPage)];
    pages.push(body.flatMap((row, n) => row.map(p => ({ ...p, y: 796.5 - n * 7.5, w: p.str.length * W }))));
  }
  return pages;
}
