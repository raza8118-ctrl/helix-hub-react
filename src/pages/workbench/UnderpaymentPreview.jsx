import { groupRows, RESULTS, WHY } from '../../lib/underpaymentCore';
import { Table, Badge, Notice } from '../../components/ui';

const usd = n => Number(n ?? 0).toLocaleString('en-US', { style: 'currency', currency: 'USD' });
const TONES = { short: 'bad', match: 'good', over: 'info', unknown: 'warn' };
const service = r => [r.proc_code ?? r.rev_code ?? '—', r.modifier].filter(Boolean).join(' ');

/** The contract rate check inside “Upload remits” (roadmap 11.4 Stage 2). checks = checkPayment() of each payment. */
export default function UnderpaymentPreview({ checks }) {
  if (!checks.length) return null;
  if (!checks[0].hasRates) return <Notice icon="📑">This client has no contract rates yet, so underpayments weren’t checked. Rates are added in Contract Rates.</Notice>;
  const counts = k => checks.reduce((s, c) => s + c.counts[k], 0);
  const skipped = k => checks.reduce((s, c) => s + c.skipped[k], 0);
  const total = checks.reduce((s, c) => s + c.short, 0);
  const short = groupRows(checks, 'short'), unknown = groupRows(checks, 'unknown');
  const left = [skipped('secondary') && `${skipped('secondary')} where another payer paid first`, skipped('other') && `${skipped('other')} denied, reversed or with nothing to compare`].filter(Boolean);
  return (
    <div>
      <p className="text-sm" style={{ marginBottom: 8 }}><b>Underpayments</b>: allowed amounts against the contract rates. {total > 0 ? <>Short by <b>{usd(total)}</b>.</> : counts('match') + counts('over') > 0 ? 'Nothing short.' : 'Nothing could be compared.'}</p>
      <div className="row" style={{ gap: 6, flexWrap: 'wrap', marginBottom: 8 }}>
        {Object.keys(RESULTS).filter(counts).map(k => <Badge key={k} tone={TONES[k]}>{RESULTS[k]}: {counts(k)} claim{counts(k) === 1 ? '' : 's'}</Badge>)}
      </div>
      {short.length > 0 && (
        <Table dense maxHeight={220}>
          <thead><tr><th>Service</th><th className="num">Claims</th><th className="num">Lines</th><th className="num">Contract</th><th className="num">Allowed</th><th className="num">Short</th></tr></thead>
          <tbody>
            {short.map(r => (
              <tr key={r.key}><td><b>{service(r)}</b></td><td className="num">{r.claims}</td><td className="num">{r.lines}</td><td className="num">{usd(r.expected)}</td><td className="num">{usd(r.allowed)}</td><td className="num"><b>{usd(r.short)}</b></td></tr>
            ))}
          </tbody>
        </Table>
      )}
      {unknown.length > 0 && (
        <Table dense maxHeight={180}>
          <thead><tr><th>Can’t check</th><th>Service</th><th className="num">Claims</th></tr></thead>
          <tbody>{unknown.map(r => <tr key={r.key}><td>{WHY[r.why] ?? r.why}</td><td>{['no_rate', 'no_rate_date'].includes(r.why) ? service({ ...r, modifier: '' }) : '—'}</td><td className="num">{r.claims}</td></tr>)}</tbody>
        </Table>
      )}
      {left.length > 0 && <p className="text-sm text-muted" style={{ marginTop: 6 }}>Not compared: {left.join(', ')}.</p>}
    </div>
  );
}
