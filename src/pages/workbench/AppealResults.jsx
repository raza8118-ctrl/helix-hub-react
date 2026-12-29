import { useState, useEffect, useMemo } from 'react';
import { RANGES, logExport } from '../../lib/reports';
import { loadAppealResults } from '../../lib/appealTracker';
import { appealResults } from '../../lib/appealTrackerCore';
import { setRecord } from '../../lib/navigate';
import { addDays, today } from '../../lib/helpers';
import { Card, Table, Button, LinkButton, Notice, EmptyState } from '../../components/ui';

const usd = n => Number(n ?? 0).toLocaleString('en-US', { style: 'currency', currency: 'USD' });
const pct = r => (r == null ? '—' : `${(r * 100).toFixed(1)}%`);
const days = n => (n == null ? '—' : Math.round(n).toLocaleString());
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

function GroupCard({ title, icon, nameLabel, rows, onOpen }) {
  const [all, setAll] = useState(false);
  const shown = all ? rows : rows.slice(0, TOP);
  return (
    <Card title={title} icon={icon} style={{ flex: '1 1 460px', minWidth: 0 }}>
      <Table dense>
        <thead><tr><th>{nameLabel}</th><th className="num">Win rate</th><th className="num">Won $</th><th className="num">Appealed $</th><th className="num">Decided</th><th className="num">Days</th></tr></thead>
        <tbody>
          {shown.map(r => (
            <tr key={r.key}>
              <td style={{ minWidth: 130 }}>{onOpen && r.key ? <LinkButton onClick={() => onOpen(r.key)} title={`Open ${r.name} in the Denial Navigator`}>{r.name}</LinkButton> : r.name}</td>
              <td className="num">{pct(r.rate)}</td><td className="num">{usd(r.recovered)}</td><td className="num">{usd(r.appealed)}</td><td className="num">{r.decided}</td><td className="num">{days(r.days)}</td>
            </tr>
          ))}
        </tbody>
      </Table>
      {rows.length > TOP && <Button size="sm" onClick={() => setAll(a => !a)}>{all ? 'Show top 10' : `Show all ${rows.length}`}</Button>}
    </Card>
  );
}

/**
 * ⚖️ Appeal results (roadmap 11.2 Stage 3): win rate, dollars won and days to a decision from the Appeal Tracker, by
 * payer, client, denial code and level. Claim numbers are never loaded here; Excel has totals only.
 */
export default function AppealResults({ ctx, user }) {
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
    loadAppealResults({ from: start, to: end }, user).then(d => { if (alive) setData(d); });
    return () => { alive = false; };
  }, [start, end, user]);

  const d = useMemo(() => (Array.isArray(data) ? appealResults(data, {
    from: start, to: end, clientId: clientId ? Number(clientId) : null, payerId: payerId ? Number(payerId) : null, payers: ctx.payers, clients: ctx.allClients ?? ctx.clients,
  }) : null), [data, start, end, clientId, payerId, ctx.payers, ctx.allClients, ctx.clients]);

  function openCode(code) {
    setRecord('wb_denials', { query: code });
    window.dispatchEvent(new CustomEvent('helix:open-tab', { detail: 'wb_denials' }));
  }

  async function exportExcel() {
    const XLSX = await import('xlsx');
    const wb = XLSX.utils.book_new();
    const add = (name, rows) => XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(rows), name);
    const cols = r => ({
      'Win rate %': r.rate == null ? '' : Math.round(r.rate * 1000) / 10, Decided: r.decided, Won: r.won, 'Partly won': r.partial, Lost: r.lost,
      'Appealed $': r.appealed, 'Won $': r.recovered, 'Average days to a decision': r.days == null ? '' : Math.round(r.days),
    });
    add('Totals', [{
      From: start, To: end, Client: clientId ? ctx.clients.find(c => c.id === Number(clientId))?.name : 'All', Payer: payerId ? ctx.payers.find(p => p.id === Number(payerId))?.name : 'All',
      ...cols(d.total), Withdrawn: d.withdrawn, 'Waiting now': d.waiting.count, 'Waiting now $': d.waiting.amount,
    }]);
    add('By payer', d.byPayer.map(r => ({ Payer: r.name, ...cols(r) })));
    add('By client', d.byClient.map(r => ({ Client: r.name, ...cols(r) })));
    add('By code', d.byCode.map(r => ({ Code: r.name, ...cols(r) })));
    add('By level', d.byLevel.map(r => ({ Level: r.name, ...cols(r) })));
    XLSX.writeFile(wb, `appeal-results-${start}-to-${end}.xlsx`);
    logExport(user, 'appeal_results', { from: start, to: end, client_id: clientId || null, payer_id: payerId || null });
  }

  const payerOptions = useMemo(() => [...ctx.payers].sort((a, b) => a.name.localeCompare(b.name)), [ctx.payers]);
  const t = d?.total;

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
          <Button size="sm" onClick={exportExcel} disabled={!t?.decided}>⬇ Excel</Button>
        </div>
        <div className="text-sm text-muted" style={{ marginTop: 6 }}>Appeals in the Appeal Tracker, decided from {start} to {end}.</div>
      </div>

      {data === undefined && <p className="text-muted">Loading…</p>}
      {data === null && <Notice tone="warn" icon="⚠">The Appeal Tracker isn’t set up yet. An admin needs to run the database update <b>20261229_appeals.sql</b> in Supabase.</Notice>}
      {data?.error && <Notice tone="bad" icon="⚠">{data.error}</Notice>}

      {d && (
        <div className="row" style={{ gap: 10, flexWrap: 'wrap', alignItems: 'stretch' }}>
          <Tile label="Win rate" value={pct(t.rate)} hint={`${t.won} won + ${t.partial} partly, of ${t.decided} decided`} />
          <Tile label="Won $" value={usd(t.recovered)} hint={`${pct(t.appealed ? t.recovered / t.appealed : null)} of ${usd(t.appealed)} appealed`} />
          <Tile label="Days to a decision" value={days(t.days)} hint="Average, from sent to decided" />
          <Tile label="Waiting now" value={d.waiting.count.toLocaleString()} hint={`${usd(d.waiting.amount)} (any date)`} />
        </div>
      )}
      {d && t.decided === 0 && <EmptyState icon="⚖️" title="No decisions in this view">Record decisions in the Appeal Tracker, or choose a longer date range.</EmptyState>}
      {d && t.decided > 0 && (
        <>
          <div className="row" style={{ gap: 16, flexWrap: 'wrap', alignItems: 'flex-start' }}>
            <GroupCard title="By payer" icon="📇" nameLabel="Payer" rows={d.byPayer} />
            <GroupCard title="By client" icon="🏥" nameLabel="Client" rows={d.byClient} />
            <GroupCard title="By denial code" icon="🧩" nameLabel="Code" rows={d.byCode} onOpen={openCode} />
            <GroupCard title="By level" icon="🪜" nameLabel="Level" rows={d.byLevel} />
          </div>
          <p className="text-sm text-muted">Win rate counts appeals won fully or partly. Withdrawn appeals ({d.withdrawn}) are left out. Each level counts as its own appeal, so an unpaid amount appealed again is counted again in Appealed $. An appeal with several codes counts under its first one.</p>
        </>
      )}
    </div>
  );
}
