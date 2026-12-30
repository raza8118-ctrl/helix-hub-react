import { useState, useEffect, useMemo } from 'react';
import { RANGES, logExport } from '../../lib/reports';
import { loadUnderpayments } from '../../lib/era';
import { canManageRates } from '../../lib/payerRates';
import { underpaymentResults, WHY } from '../../lib/underpaymentCore';
import { addDays, today } from '../../lib/helpers';
import { Card, Table, Button, LinkButton, Notice, EmptyState } from '../../components/ui';

const usd = n => Number(n ?? 0).toLocaleString('en-US', { style: 'currency', currency: 'USD' });
const claims = n => `${n.toLocaleString()} claim${n === 1 ? '' : 's'}`;
const TOP = 10;

function Tile({ label, value, hint }) {
  return (
    <div className="card" style={{ flex: '1 1 150px', margin: 0 }}>
      <div className="text-sm text-muted">{label}</div>
      <div className="bold" style={{ fontSize: 22 }}>{value}</div>
      {hint && <div className="text-sm text-muted">{hint}</div>}
    </div>
  );
}

/** A table that starts with its first 10 rows. */
function ListCard({ title, icon, head, rows, row, children }) {
  const [all, setAll] = useState(false);
  return (
    <Card title={title} icon={icon} style={{ flex: '1 1 460px', minWidth: 0 }}>
      <Table dense><thead><tr>{head}</tr></thead><tbody>{(all ? rows : rows.slice(0, TOP)).map(row)}</tbody></Table>
      {rows.length > TOP && <Button size="sm" onClick={() => setAll(a => !a)}>{all ? 'Show top 10' : `Show all ${rows.length}`}</Button>}
      {children}
    </Card>
  );
}
const GroupCard = ({ nameLabel, ...rest }) => (
  <ListCard {...rest}
    head={<><th>{nameLabel}</th><th className="num">Short $</th><th className="num">Claims short</th><th className="num">Contract $</th><th className="num">Allowed $</th></>}
    row={r => <tr key={r.key}><td style={{ minWidth: 130 }}>{r.name}</td><td className="num"><b>{usd(r.short)}</b></td><td className="num">{r.short_claims} of {r.claims}</td><td className="num">{usd(r.expected)}</td><td className="num">{usd(r.allowed)}</td></tr>} />
);

/**
 * 📉 Underpayments (roadmap 11.4 Stage 3): what payers allowed below the contract, from the check made when remits are
 * uploaded, and what appeals won back. No claim numbers or dates of service; Excel has totals only.
 */
export default function UnderpaymentResults({ ctx, user }) {
  const [range, setRange] = useState(90);
  const [from, setFrom] = useState(addDays(today(), -90));
  const [to, setTo] = useState(today());
  const [clientId, setClientId] = useState('');
  const [payerId, setPayerId] = useState('');
  const [data, setData] = useState(undefined);           // undefined = loading, null = not set up, { error } = failed

  const start = range ? addDays(today(), -range) : from;
  const end = range ? today() : to;
  useEffect(() => {
    let alive = true;
    loadUnderpayments({ from: start, to: end }, user).then(d => { if (alive) setData(d); });
    return () => { alive = false; };
  }, [start, end, user]);

  const people = ctx.allClients ?? ctx.clients;
  const d = useMemo(() => (data?.files ? underpaymentResults(data, {
    from: start, to: end, clientId: clientId ? Number(clientId) : null, payerId: payerId ? Number(payerId) : null, payers: ctx.payers, clients: people,
  }) : null), [data, start, end, clientId, payerId, ctx.payers, people]);

  async function exportExcel() {
    const XLSX = await import('xlsx');
    const wb = XLSX.utils.book_new();
    const add = (name, rows) => XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(rows), name);
    const cols = r => ({ 'Short $': r.short, 'Claims short': r.short_claims, 'Claims compared': r.claims, 'Lines short': r.lines, 'Contract $ (short lines)': r.expected, 'Allowed $ (short lines)': r.allowed });
    add('Totals', [{
      From: start, To: end, Client: clientId ? people.find(c => c.id === Number(clientId))?.name : 'All', Payer: payerId ? ctx.payers.find(p => p.id === Number(payerId))?.name : 'All',
      ...cols(d.total), 'Claims with something not checked': d.total.unknown_claims,
      ...(d.recovery ? { 'Won back $': d.recovery.recovered, 'Appeals decided': d.recovery.decided, 'Appeals waiting': d.recovery.waiting.count, 'Appeals waiting $': d.recovery.waiting.amount } : {}),
    }]);
    add('By payer', d.byPayer.map(r => ({ Payer: r.name, ...cols(r) })));
    add('By client', d.byClient.map(r => ({ Client: r.name, ...cols(r) })));
    add('By service', d.byCode.map(r => ({ Service: r.name, ...cols(r) })));
    add('Not checked', d.unknown.map(r => ({ Why: WHY[r.why] ?? r.why, Payer: r.payer, Service: r.service, Claims: r.claims, 'Billed $': r.billed })));
    XLSX.writeFile(wb, `underpayments-${start}-to-${end}.xlsx`);
    logExport(user, 'underpayments', { from: start, to: end, client_id: clientId || null, payer_id: payerId || null });
  }

  const payerOptions = useMemo(() => [...ctx.payers].sort((a, b) => a.name.localeCompare(b.name)), [ctx.payers]);
  const t = d?.total, r = d?.recovery;

  return (
    <div style={{ display: 'grid', gap: 16, gridTemplateColumns: 'minmax(0, 1fr)' }}>
      <div className="card" style={{ margin: 0 }}>
        <div className="row" style={{ gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
          <select value={range} onChange={e => setRange(Number(e.target.value))} aria-label="Date range">
            {RANGES.map(x => <option key={x.value} value={x.value}>{x.label}</option>)}
          </select>
          {!range && (
            <>
              <input type="date" value={from} max={to} onChange={e => e.target.value && setFrom(e.target.value)} aria-label="From" />
              <input type="date" value={to} min={from} onChange={e => e.target.value && setTo(e.target.value)} aria-label="To" />
            </>
          )}
          <select value={clientId} onChange={e => setClientId(e.target.value)} aria-label="Client">
            <option value="">All clients</option>
            {ctx.clients.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
          <select value={payerId} onChange={e => setPayerId(e.target.value)} aria-label="Payer">
            <option value="">All payers</option>
            {payerOptions.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
          </select>
          <Button size="sm" onClick={exportExcel} disabled={!t?.all_claims}>⬇ Excel</Button>
        </div>
        <div className="text-sm text-muted" style={{ marginTop: 6 }}>Remits paid from {start} to {end}, checked against the contract rates when they were uploaded.</div>
      </div>

      {data === undefined && <p className="text-muted">Loading…</p>}
      {data === null && <Notice tone="warn" icon="⚠">Underpayment results aren’t set up yet. An admin needs to run the database update <b>20270102_era_rate_checks.sql</b> in Supabase.</Notice>}
      {data?.error && <Notice tone="bad" icon="⚠">{data.error}</Notice>}

      {d && (
        <div className="row" style={{ gap: 10, flexWrap: 'wrap', alignItems: 'stretch' }}>
          <Tile label="Short $" value={usd(t.short)} hint={`${claims(t.short_claims)} of ${t.claims.toLocaleString()} compared`} />
          <Tile label="Won back $" value={r ? usd(r.recovered) : '—'} hint={r ? `${r.decided} appeal${r.decided === 1 ? '' : 's'} decided in this period` : 'The appeals could not be read'} />
          <Tile label="Appeals waiting" value={r ? r.waiting.count.toLocaleString() : '—'} hint={r && `${usd(r.waiting.amount)} (any date)`} />
          <Tile label="Not fully checked" value={t.unknown_claims.toLocaleString()} hint={`of ${claims(t.all_claims)}`} />
        </div>
      )}
      {d && t.all_claims === 0 && <EmptyState icon="📉" title="Nothing checked in this view">Remits are checked when they are uploaded for a client with contract rates. Earlier uploads aren’t included.</EmptyState>}
      {d && t.all_claims > 0 && (
        <>
          <div className="row" style={{ gap: 16, flexWrap: 'wrap', alignItems: 'flex-start' }}>
            {t.claims > 0 && (
              <>
                <GroupCard title="By payer" icon="📇" nameLabel="Payer" rows={d.byPayer} />
                <GroupCard title="By client" icon="🏥" nameLabel="Client" rows={d.byClient} />
                <GroupCard title="By service" icon="🩺" nameLabel="Service" rows={d.byCode} />
              </>
            )}
            {d.unknown.length > 0 && (
              <ListCard title="Not checked, and why" icon="❔" rows={d.unknown}
                head={<><th>Why</th><th>Payer</th><th>Service</th><th className="num">Claims</th><th className="num">Billed $</th></>}
                row={x => <tr key={x.key}><td style={{ minWidth: 150 }}>{WHY[x.why] ?? x.why}</td><td>{x.payer}</td><td>{x.service || '—'}</td><td className="num">{x.claims}</td><td className="num">{usd(x.billed)}</td></tr>}>
                {canManageRates(user) && <p className="text-sm" style={{ marginTop: 8 }}><LinkButton onClick={() => window.dispatchEvent(new CustomEvent('helix:open-tab', { detail: 'wb_rates' }))}>Open Contract Rates</LinkButton> to add missing rates. They count for remits uploaded from then on.</p>}
              </ListCard>
            )}
          </div>
          <p className="text-sm text-muted">Contract $ and Allowed $ are for the short lines only. Won back $ comes from the Appeal Tracker: appeals with the code UNDERPAID, which is filled in when an appeal is started from the Smart Worklist.{r?.mixed > 0 && ` ${r.mixed} appeal${r.mixed === 1 ? ' is' : 's are'} for a claim that was also denied and ${r.mixed === 1 ? 'is' : 'are'} left out here; see Appeal results.`}</p>
        </>
      )}
    </div>
  );
}
