import { useState, useEffect, useMemo } from 'react';
import { RANGES, logExport } from '../../lib/reports';
import { loadEraDashboard } from '../../lib/era';
import { eraDashboard } from '../../lib/era835';
import { findCode } from '../../lib/denials';
import { setRecord } from '../../lib/navigate';
import { addDays, today } from '../../lib/helpers';
import BarChart from '../../components/shared/BarChart';
import { Card, Table, Button, LinkButton, Notice, EmptyState } from '../../components/ui';

const usd = n => Number(n ?? 0).toLocaleString('en-US', { style: 'currency', currency: 'USD' });
const pct = r => (r == null ? '—' : `${(r * 100).toFixed(1)}%`);
const week = d => new Date(`${d}T00:00:00`).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
const TOP = 10;

function Tile({ label, value, hint }) {
  return (
    <div className="card" style={{ flex: '1 1 150px', margin: 0 }} title={hint}>
      <div className="text-sm text-muted">{label}</div>
      <div className="bold" style={{ fontSize: 22 }}>{value}</div>
      {hint && <div className="text-sm text-muted">{hint}</div>}
    </div>
  );
}

/** Payers or clients: claims, denied claims, denial rate and denied $, largest denied $ first. */
function GroupCard({ title, icon, nameLabel, rows }) {
  const [all, setAll] = useState(false);
  const shown = all ? rows : rows.slice(0, TOP);
  return (
    <Card title={title} icon={icon} style={{ flex: '1 1 420px', minWidth: 0 }}>
      <Table dense>
        <thead><tr><th>{nameLabel}</th><th className="num">Denied $</th><th className="num">Denial rate</th><th className="num">Denied</th><th className="num">Partly</th><th className="num">Claims</th></tr></thead>
        <tbody>
          {shown.map(r => (
            <tr key={r.key}><td>{r.name}</td><td className="num">{usd(r.denied)}</td><td className="num">{pct(r.rate)}</td><td className="num">{r.denied_count}</td><td className="num">{r.partial_count}</td><td className="num">{r.claims}</td></tr>
          ))}
        </tbody>
      </Table>
      {rows.length > TOP && <Button size="sm" onClick={() => setAll(a => !a)}>{all ? 'Show top 10' : `Show all ${rows.length}`}</Button>}
    </Card>
  );
}

/**
 * 💵 Denial Dashboard (roadmap 11.1 Stage 2): denied $, denial rate, top codes, payers, clients and the weekly trend from
 * the uploaded remits (835). Click a code to open it in the Denial Navigator. Excel has totals only.
 */
export default function DenialDashboard({ ctx, codes, user }) {
  const [range, setRange] = useState(90);
  const [from, setFrom] = useState(addDays(today(), -90));
  const [to, setTo] = useState(today());
  const [clientId, setClientId] = useState('');
  const [payerId, setPayerId] = useState('');
  const [data, setData] = useState(undefined);           // undefined = loading, null = not set up, { error } = failed
  const [showAll, setShowAll] = useState(false);

  const start = range ? addDays(today(), -range) : from;
  const end = range ? today() : to;
  useEffect(() => {
    let alive = true;
    loadEraDashboard({ from: start, to: end }, user).then(d => { if (alive) setData(d); });
    return () => { alive = false; };
  }, [start, end, user]);

  const d = useMemo(() => (data && !data.error ? eraDashboard(data, {
    from: start, to: end, clientId: clientId ? Number(clientId) : null, payerId: payerId ? Number(payerId) : null, payers: ctx.payers, clients: ctx.allClients ?? ctx.clients,
  }) : null), [data, start, end, clientId, payerId, ctx.payers, ctx.allClients, ctx.clients]);
  const reasonOf = r => findCode(codes, { type: 'carc', code: r.reason })?.plain_reason ?? '';

  function openCode(code) {
    setRecord('wb_denials', { query: code });
    window.dispatchEvent(new CustomEvent('helix:open-tab', { detail: 'wb_denials' }));
  }

  async function exportExcel() {
    const XLSX = await import('xlsx');
    const wb = XLSX.utils.book_new();
    const add = (name, rows) => XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(rows), name);
    const cols = r => ({ 'Denied $': r.denied, 'Denial rate %': r.rate == null ? '' : Math.round(r.rate * 1000) / 10, 'Denied claims': r.denied_count, 'Partly denied claims': r.partial_count, Claims: r.claims, 'Billed $': r.billed, 'Paid $': r.paid });
    add('Totals', [{ From: start, To: end, Client: clientId ? ctx.clients.find(c => c.id === Number(clientId))?.name : 'All', Payer: payerId ? ctx.payers.find(p => p.id === Number(payerId))?.name : 'All', ...cols(d.total) }]);
    add('By code', d.byCode.map(r => ({ Code: r.code, Reason: reasonOf(r), 'Denied $': r.amount, Claims: r.claims, 'Remark codes': r.remarks.join(', ') })));
    add('By payer', d.byPayer.map(r => ({ Payer: r.name, ...cols(r) })));
    add('By client', d.byClient.map(r => ({ Client: r.name, ...cols(r) })));
    add('By week', d.weeks.map(r => ({ 'Week of': r.key, ...cols(r) })));
    XLSX.writeFile(wb, `denial-dashboard-${start}-to-${end}.xlsx`);
    logExport(user, 'denial_dashboard', { from: start, to: end, client_id: clientId || null, payer_id: payerId || null });
  }

  const payerOptions = useMemo(() => [...ctx.payers].sort((a, b) => a.name.localeCompare(b.name)), [ctx.payers]);
  const codeRows = d ? (showAll ? d.byCode : d.byCode.slice(0, TOP)) : [];

  return (
    <div style={{ display: 'grid', gap: 16, gridTemplateColumns: 'minmax(0, 1fr)' }}>
      <div className="card" style={{ margin: 0 }}>
        <div className="row" style={{ gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
          <select value={range} onChange={e => setRange(Number(e.target.value))} aria-label="Date range">
            {RANGES.map(r => <option key={r.value} value={r.value}>{r.label}</option>)}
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
          <Button size="sm" onClick={exportExcel} disabled={!d?.total.claims}>⬇ Excel</Button>
        </div>
        <div className="text-sm text-muted" style={{ marginTop: 6 }}>Remits uploaded in Remits (ERA), paid from {start} to {end}.</div>
      </div>

      {data === undefined && <p className="text-muted">Loading…</p>}
      {data === null && <Notice tone="warn" icon="⚠">Remits aren’t set up yet. An admin needs to run the database update <b>20261228_era_remits.sql</b> in Supabase.</Notice>}
      {data?.error && <Notice tone="bad" icon="⚠">{data.error}</Notice>}

      {d && d.undated > 0 && <Notice tone="warn" icon="⚠">{d.undated} saved payment{d.undated === 1 ? ' has' : 's have'} no payment date and can’t be shown here.</Notice>}
      {d && d.total.claims === 0 && <EmptyState icon="💵" title="No remits in this view">Upload 835 files in Remits (ERA), or choose a longer date range.</EmptyState>}
      {d && d.total.claims > 0 && (
        <>
          <div className="row" style={{ gap: 10, flexWrap: 'wrap', alignItems: 'stretch' }}>
            <Tile label="Denied $" value={usd(d.total.denied)} hint={`${pct(d.total.billed ? d.total.denied / d.total.billed : null)} of billed`} />
            <Tile label="Denial rate" value={pct(d.total.rate)} hint="Claims denied fully or partly" />
            <Tile label="Denied claims" value={d.total.denied_count.toLocaleString()} hint={`+ ${d.total.partial_count.toLocaleString()} partly denied`} />
            <Tile label="Paid $" value={usd(d.total.paid)} hint={`${d.total.claims.toLocaleString()} claims`} />
          </div>

          <Card title="Top denial codes" icon="🧩" subtitle="Click a code to see what to do in the Denial Navigator.">
            {d.byCode.length === 0 ? <EmptyState compact title="No denials in this view." /> : (
              <Table dense>
                <thead><tr><th>Code</th><th>Reason</th><th className="num">Denied $</th><th className="num">Claims</th><th>Remark codes</th></tr></thead>
                <tbody>
                  {codeRows.map(r => (
                    <tr key={r.code}>
                      <td style={{ whiteSpace: 'nowrap' }}><LinkButton onClick={() => openCode(r.code)} title={`Open ${r.code} in the Denial Navigator`}>{r.code}</LinkButton></td>
                      <td style={{ minWidth: 220 }}>{reasonOf(r) || <span className="text-muted">Not in the Denial library yet</span>}</td>
                      <td className="num">{usd(r.amount)}</td><td className="num">{r.claims}</td>
                      <td className="muted">{r.remarks.slice(0, 4).join(', ')}{r.remarks.length > 4 ? ` +${r.remarks.length - 4}` : ''}</td>
                    </tr>
                  ))}
                </tbody>
              </Table>
            )}
            {d.byCode.length > TOP && <Button size="sm" onClick={() => setShowAll(a => !a)}>{showAll ? 'Show top 10' : `Show all ${d.byCode.length}`}</Button>}
          </Card>

          <Card title="Denied $ by week" icon="📈" subtitle="By payment date, weeks starting Monday.">
            <BarChart mode="value" data={d.weeks.map(r => ({ label: week(r.key), value: Math.round(r.denied) }))} title="Denied $ by week" />
          </Card>

          <div className="row" style={{ gap: 16, flexWrap: 'wrap', alignItems: 'flex-start' }}>
            <GroupCard title="By payer" icon="📇" nameLabel="Payer" rows={d.byPayer} />
            <GroupCard title="By client" icon="🏥" nameLabel="Client" rows={d.byClient} />
          </div>
          <p className="text-sm text-muted">Contractual (CO-45), patient share (PR-1, PR-2, PR-3), sequestration (CO-253) and amounts the primary payer already handled (OA-23) are not counted as denials. Reversals are left out. A claim denied and later paid on another remit counts once on each.</p>
        </>
      )}
    </div>
  );
}
