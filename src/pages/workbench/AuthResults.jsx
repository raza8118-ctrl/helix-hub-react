import { useState, useEffect, useMemo } from 'react';
import { RANGES, logExport } from '../../lib/reports';
import { canManageAuths, loadAuthResults } from '../../lib/authTracker';
import { authResults } from '../../lib/authResultsCore';
import { authRef } from '../../lib/authTrackerCore';
import { teamOf, visibleTo } from '../../lib/appealTrackerCore';
import { loadPeople } from '../../lib/qa';
import { AUTH_SERVICES, labelOf } from '../../lib/payerOptions';
import { fmtUS } from '../../lib/deadlines';
import { setRecord } from '../../lib/navigate';
import { addDays, today } from '../../lib/helpers';
import { Card, Table, Button, LinkButton, Notice, EmptyState } from '../../components/ui';

const pct = r => (r == null ? '—' : `${(r * 100).toFixed(1)}%`);
const days = n => (n == null ? '—' : n.toFixed(1));
const visits = r => (r.asked ? `${r.got.toLocaleString()} of ${r.asked.toLocaleString()}` : '—');
const TOP = 10;
const openAuth = id => { setRecord('wb_authtrack', { id }); window.dispatchEvent(new CustomEvent('helix:open-tab', { detail: 'wb_authtrack' })); };

function Tile({ label, value, hint }) {
  return (
    <div className="card" style={{ flex: '1 1 150px', margin: 0 }}>
      <div className="text-sm text-muted">{label}</div>
      <div className="bold" style={{ fontSize: 22 }}>{value}</div>
      {hint && <div className="text-sm text-muted">{hint}</div>}
    </div>
  );
}

function GroupCard({ title, icon, nameLabel, rows }) {
  const [all, setAll] = useState(false);
  return (
    <Card title={title} icon={icon} style={{ flex: '1 1 460px', minWidth: 0 }}>
      <Table dense>
        <thead><tr><th>{nameLabel}</th><th className="num">Approval rate</th><th className="num">Decided</th><th className="num">Working days</th><th className="num">Visits approved</th><th className="num">No renewal</th></tr></thead>
        <tbody>
          {(all ? rows : rows.slice(0, TOP)).map(r => (
            <tr key={r.key}>
              <td style={{ minWidth: 130 }}>{r.name}</td>
              <td className="num">{pct(r.rate)}</td><td className="num">{r.decided}</td><td className="num">{days(r.days)}</td>
              <td className="num" style={{ whiteSpace: 'nowrap' }}>{visits(r)}</td><td className="num">{r.missed || '—'}</td>
            </tr>
          ))}
        </tbody>
      </Table>
      {rows.length > TOP && <Button size="sm" onClick={() => setAll(a => !a)}>{all ? 'Show top 10' : `Show all ${rows.length}`}</Button>}
    </Card>
  );
}

/**
 * 🔐 Authorization results (roadmap 11.6 Stage 3): approval rate, decision time, visits approved vs asked and authorizations that
 * ended without a renewal, by payer and client. Authorization numbers are never loaded here; Excel has totals only. Single
 * authorizations are listed only for people who may see them on the Authorizations page.
 */
export default function AuthResults({ ctx, user }) {
  const [range, setRange] = useState(90);
  const [from, setFrom] = useState(addDays(today(), -90));
  const [to, setTo] = useState(today());
  const [clientId, setClientId] = useState('');
  const [payerId, setPayerId] = useState('');
  const [data, setData] = useState(undefined);           // undefined = loading, null = not set up, { error } = failed
  const [people, setPeople] = useState([]);
  const [allMissed, setAllMissed] = useState(false);

  const day = today();
  const start = range ? addDays(day, -range) : from;
  const end = range ? day : to;
  const manages = canManageAuths(user);
  useEffect(() => {
    let alive = true;
    loadAuthResults({ from: start, to: end }, user).then(d => { if (alive) setData(d); });
    return () => { alive = false; };
  }, [start, end, user]);
  useEffect(() => {
    let alive = true;
    loadPeople().then(p => { if (alive) setPeople(p); });
    return () => { alive = false; };
  }, []);

  const clients = ctx.allClients ?? ctx.clients;
  const d = useMemo(() => (Array.isArray(data) ? authResults(data, {
    from: start, to: end, today: day, clientId: clientId ? Number(clientId) : null, payerId: payerId ? Number(payerId) : null, payers: ctx.payers, clients,
  }) : null), [data, start, end, day, clientId, payerId, ctx.payers, clients]);
  const listed = useMemo(() => {
    if (!d) return [];
    const mine = new Set(visibleTo(d.missed.map(m => m.row), user, people, manages).map(a => a.id));
    return d.missed.filter(m => mine.has(m.row.id));
  }, [d, user, people, manages]);
  const nameOf = (list, id, none) => list.find(x => x.id === id)?.name ?? none;
  const team = teamOf(user, people);
  const ownerName = id => (team.find(p => p.emp_id === id) ?? people.find(p => p.emp_id === id))?.name ?? id;

  async function exportExcel() {
    const XLSX = await import('xlsx');
    const wb = XLSX.utils.book_new();
    const add = (name, rows) => XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(rows), name);
    const round = n => (n == null ? '' : Math.round(n * 10) / 10);
    const cols = r => ({
      'Approval rate %': round(r.rate == null ? null : r.rate * 100), Decided: r.decided, Approved: r.approved, 'Partly approved': r.partial, Denied: r.denied,
      'Average working days to a decision': round(r.days), 'Visits asked for': r.asked, 'Visits approved': r.got, 'Visits approved %': round(r.share == null ? null : r.share * 100),
      'Ended without a renewal': r.missed,
    });
    add('Totals', [{
      From: start, To: end, Client: clientId ? nameOf(clients, Number(clientId), 'Client') : 'All', Payer: payerId ? nameOf(ctx.payers, Number(payerId), 'Payer') : 'All',
      ...cols(d.total), 'Waiting now': d.waiting, 'Approved, no decision date (not counted)': d.noDate,
    }]);
    add('By payer', d.byPayer.map(r => ({ Payer: r.name, ...cols(r) })));
    add('By client', d.byClient.map(r => ({ Client: r.name, ...cols(r) })));
    XLSX.writeFile(wb, `authorization-results-${start}-to-${end}.xlsx`);
    logExport(user, 'authorization_results', { from: start, to: end, client_id: clientId || null, payer_id: payerId || null });
  }

  const payerOptions = useMemo(() => [...ctx.payers].sort((a, b) => a.name.localeCompare(b.name)), [ctx.payers]);
  const t = d?.total;
  const any = !!t && (t.decided > 0 || t.missed > 0);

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
          <Button size="sm" onClick={exportExcel} disabled={!any}>⬇ Excel</Button>
        </div>
        <div className="text-sm text-muted" style={{ marginTop: 6 }}>Authorizations decided, or ended without a renewal, from {fmtUS(start)} to {fmtUS(end)}.</div>
      </div>

      {data === undefined && <p className="text-muted">Loading…</p>}
      {data === null && <Notice tone="warn" icon="⚠">The Authorization Tracker isn’t set up yet. An admin needs to run the database update <b>20270103_authorizations.sql</b> in Supabase.</Notice>}
      {data?.error && <Notice tone="bad" icon="⚠">{data.error}</Notice>}

      {d && (
        <div className="row" style={{ gap: 10, flexWrap: 'wrap', alignItems: 'stretch' }}>
          <Tile label="Approval rate" value={pct(t.rate)} hint={`${t.approved} approved + ${t.partial} partly, of ${t.decided} decided`} />
          <Tile label="Working days to a decision" value={days(t.days)} hint="Average, from sent to decided" />
          <Tile label="Visits approved" value={pct(t.share)} hint={t.asked ? `${visits(t)} asked for` : 'No visits asked for'} />
          <Tile label="Ended without a renewal" value={t.missed.toLocaleString()} hint="Care may have gone on without one" />
          <Tile label="Waiting now" value={d.waiting.toLocaleString()} hint="Any date" />
        </div>
      )}
      {d && !any && <EmptyState icon="🔐" title="No decisions in this view">Record decisions on the Authorizations page, or choose a longer date range.</EmptyState>}
      {any && (
        <div className="row" style={{ gap: 16, flexWrap: 'wrap', alignItems: 'flex-start' }}>
          <GroupCard title="By payer" icon="📇" nameLabel="Payer" rows={d.byPayer} />
          <GroupCard title="By client" icon="🏥" nameLabel="Client" rows={d.byClient} />
        </div>
      )}
      {listed.length > 0 && (
        <Card title="Ended without a renewal" icon="⏰">
          <Table dense>
            <thead><tr><th>Authorization</th><th>Ended</th><th>Client</th><th>Payer</th><th>Service</th><th>Owner</th></tr></thead>
            <tbody>
              {(allMissed ? listed : listed.slice(0, TOP)).map(({ row: a, on }) => (
                <tr key={a.id}>
                  <td><LinkButton onClick={() => openAuth(a.id)} title="Open it on the Authorizations page">{authRef(a.id)}</LinkButton></td>
                  <td style={{ whiteSpace: 'nowrap' }}>{fmtUS(on)}</td><td>{nameOf(clients, a.client_id, 'Client')}</td><td>{nameOf(ctx.payers, a.payer_id, 'Payer')}</td>
                  <td>{labelOf(AUTH_SERVICES, a.service)}</td><td>{ownerName(a.owner_emp_id)}</td>
                </tr>
              ))}
            </tbody>
          </Table>
          {listed.length > TOP && <Button size="sm" onClick={() => setAllMissed(x => !x)}>{allMissed ? 'Show the last 10' : `Show all ${listed.length}`}</Button>}
        </Card>
      )}
      {d && listed.length < t.missed && (
        <p className="text-sm text-muted">{t.missed - listed.length} of the {t.missed} that ended without a renewal {t.missed - listed.length === 1 ? 'belongs' : 'belong'} to people whose authorizations you can’t open, so {t.missed - listed.length === 1 ? 'it isn’t' : 'they aren’t'} listed. The totals count everyone’s.</p>
      )}
      {d && (any || d.noDate > 0) && (
        <p className="text-sm text-muted">
          Approval rate counts full and partial approvals. Withdrawn requests are left out. Visits count only where a number was asked for and a number was approved; a denial counts as 0 approved.
          {d.noDate > 0 && ` ${d.noDate} approved without a decision date ${d.noDate === 1 ? 'is' : 'are'} not in the approval rate, days or visits.`}
        </p>
      )}
    </div>
  );
}
