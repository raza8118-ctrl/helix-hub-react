import { useState, useEffect, useMemo } from 'react';
import { loadStepContext } from '../../lib/denialSteps';
import { canManageRates, loadRates, loadPlans, setRateActive } from '../../lib/payerRates';
import { RATE_STATES, rateState, rateText, codeLabel, endedBy } from '../../lib/payerRatesCore';
import { today } from '../../lib/helpers';
import SmartImport from '../../components/shared/SmartImport';
import { confirmDialog, alertDialog } from '../../components/shared/Dialog';
import { Card, Table, Badge, Notice, Button, LinkButton, EmptyState } from '../../components/ui';
import RateEditor from './RateEditor';

const day = iso => (iso ? new Date(`${iso}T00:00:00`).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' }) : '');
const TONES = { current: 'good', future: 'info', ended: 'neutral', off: 'warn' };
const SHOW = 100;

/**
 * 📑 Contract Rates (roadmap 11.4 Stage 1): what each client's contract with a payer pays per service, and from when.
 * For “Contract rates” holders (admin and manager by default). No patient data.
 */
export default function ContractRates({ user }) {
  const allowed = canManageRates(user);
  const [rates, setRates] = useState(undefined);         // undefined = loading, null = not set up, { error }
  const [plans, setPlans] = useState([]);
  const [ctx, setCtx] = useState({ clients: [], allClients: [], payers: [] });
  const [f, setF] = useState({ client: '', payer: '', state: 'live', q: '' });
  const [limit, setLimit] = useState(SHOW);
  const [editor, setEditor] = useState(null);            // { item } or { start }
  const [importing, setImporting] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);
  const reload = () => setReloadKey(k => k + 1);
  const filter = patch => { setF(x => ({ ...x, ...patch })); setLimit(SHOW); };

  useEffect(() => {
    let alive = true;
    if (!allowed) return undefined;
    Promise.all([loadRates(), loadPlans(), loadStepContext()]).then(([r, p, c]) => { if (alive) { setRates(r); setPlans(p); setCtx(c); } });
    return () => { alive = false; };
  }, [allowed, reloadKey]);

  const names = useMemo(() => {
    const map = (list, k) => Object.fromEntries(list.map(x => [x.id, x[k]]));
    return { client: map(ctx.allClients, 'name'), payer: map(ctx.payers, 'name'), plan: map(plans, 'plan_name') };
  }, [ctx, plans]);

  if (!allowed) return <div className="card text-muted">Contract rates are available to admins and managers, or anyone an admin gives “Contract rates”.</div>;

  const ready = Array.isArray(rates);
  const now = today();
  const q = f.q.trim().toUpperCase();
  const rows = (ready ? rates : []).map(r => ({ ...r, state: rateState(r, now) }))
    .filter(r => (!f.client || r.client_id === Number(f.client)) && (!f.payer || r.payer_id === Number(f.payer))
      && (f.state === 'all' || (f.state === 'live' ? ['current', 'future'].includes(r.state) : r.state === f.state))
      && (!q || r.code.includes(q) || r.modifier.includes(q) || codeLabel(r.code).toUpperCase().includes(q)))
    .sort((a, b) => (names.client[a.client_id] ?? '').localeCompare(names.client[b.client_id] ?? '') || (names.payer[a.payer_id] ?? '').localeCompare(names.payer[b.payer_id] ?? '')
      || a.code.localeCompare(b.code) || a.modifier.localeCompare(b.modifier) || b.starts_on.localeCompare(a.starts_on));
  const used = key => [...new Set((ready ? rates : []).map(r => r[key]))];
  const options = (key, map) => used(key).map(id => ({ id, name: map[id] ?? '—' })).sort((a, b) => a.name.localeCompare(b.name));

  async function toggle(r) {
    const active = r.active === false;
    const older = active ? null : endedBy(rates, r);
    if (!active && !await confirmDialog({
      title: 'Turn this rate off?', tone: 'warning', confirmText: 'Turn off',
      message: `${codeLabel(r.code)}, ${rateText(r)}, from ${day(r.starts_on)}. Use this only for a rate entered by mistake: it won’t be used for any claim. If the contract ended, edit the rate and set its end date instead.${older ? ` The rate before it (${rateText(older)}) ends on ${day(older.ends_on)}, and turning this one off doesn’t change that: if it should keep running, edit it and clear its end date.` : ''}`,
    })) return;
    const res = await setRateActive(r, active, user);
    if (res.error) await alertDialog({ title: 'Not changed', tone: 'warning', message: res.error });
    reload();
  }

  return (
    <div className="fg-page">
      <div className="fg-bar">
        <span className="fg-date">What each client’s contract pays per service. Remits will be checked against these rates.</span>
        {ready && (
          <>
            <Button size="sm" onClick={() => setImporting(true)}>⬆ Import from Excel</Button>
            <Button variant="primary" size="sm" onClick={() => setEditor({ start: { client_id: f.client ? Number(f.client) : '', payer_id: f.payer ? Number(f.payer) : null } })}>+ Add rate</Button>
          </>
        )}
      </div>

      {rates === undefined ? <p className="text-muted">Loading…</p>
        : rates === null ? <Notice tone="warn" icon="⚠">Contract rates aren’t set up yet. An admin needs to run the database update <b>20270101_payer_rates.sql</b> in Supabase.</Notice>
          : rates.error ? <Notice tone="bad" icon="⚠">The rates could not be loaded. <LinkButton onClick={reload}>Try again</LinkButton></Notice>
            : (
              <Card title="Rates" icon="📑" subtitle={`${rows.length} rate${rows.length === 1 ? '' : 's'} shown`}>
                <div className="row" style={{ gap: 8, flexWrap: 'wrap', marginBottom: 12 }}>
                  <select aria-label="Client" value={f.client} onChange={e => filter({ client: e.target.value })} style={{ flex: '1 1 170px' }}>
                    <option value="">All clients</option>
                    {options('client_id', names.client).map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
                  </select>
                  <select aria-label="Payer" value={f.payer} onChange={e => filter({ payer: e.target.value })} style={{ flex: '1 1 170px' }}>
                    <option value="">All payers</option>
                    {options('payer_id', names.payer).map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
                  </select>
                  <select aria-label="Show" value={f.state} onChange={e => filter({ state: e.target.value })} style={{ flex: '1 1 150px' }}>
                    <option value="live">Current and later</option>
                    <option value="ended">Ended</option>
                    <option value="off">Turned off</option>
                    <option value="all">Everything</option>
                  </select>
                  <input type="search" aria-label="Service code" placeholder="Service code…" value={f.q} onChange={e => filter({ q: e.target.value })} style={{ flex: '1 1 140px' }} />
                </div>
                {rows.length === 0 ? <EmptyState icon="📑" title={rates.length ? 'No rates match' : 'No rates yet'}>{rates.length ? 'Change the filters to see more.' : 'Add a rate, or import your fee schedule from Excel.'}</EmptyState> : (
                  <Table dense>
                    <thead><tr><th>Client</th><th>Payer</th><th>Service</th><th>Modifier</th><th className="num">Rate</th><th>Starts</th><th>Ends</th><th>Status</th><th /></tr></thead>
                    <tbody>
                      {rows.slice(0, limit).map(r => (
                        <tr key={r.id} style={r.state === 'off' ? { opacity: 0.6 } : undefined}>
                          <td>{names.client[r.client_id] ?? 'Client'}</td>
                          <td>{names.payer[r.payer_id] ?? 'Payer'}{r.plan_id && <div className="muted">{names.plan[r.plan_id] ?? 'Plan'}</div>}</td>
                          <td title={r.notes ?? undefined}><b>{codeLabel(r.code)}</b>{r.notes && ' 📝'}</td>
                          <td>{r.modifier || <span className="muted">Any</span>}</td>
                          <td className="num">{rateText(r)}{r.lesser_of && <div className="muted">or billed, if lower</div>}</td>
                          <td style={{ whiteSpace: 'nowrap' }}>{day(r.starts_on)}</td>
                          <td style={{ whiteSpace: 'nowrap' }}>{day(r.ends_on) || <span className="muted">Still running</span>}</td>
                          <td><Badge tone={TONES[r.state]}>{RATE_STATES[r.state]}</Badge></td>
                          <td style={{ whiteSpace: 'nowrap' }}>
                            {r.state !== 'off' && <><LinkButton onClick={() => setEditor({ item: r })}>Edit</LinkButton>{' · '}<LinkButton onClick={() => setEditor({ start: { client_id: r.client_id, payer_id: r.payer_id, plan_id: r.plan_id, code: r.code, modifier: r.modifier, rate_type: r.rate_type, lesser_of: r.lesser_of } })}>New rate</LinkButton>{' · '}</>}
                            <LinkButton onClick={() => toggle(r)}>{r.state === 'off' ? 'Turn on' : 'Turn off'}</LinkButton>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </Table>
                )}
                {rows.length > limit && <Button size="sm" onClick={() => setLimit(l => l + SHOW)}>Show more ({rows.length - limit})</Button>}
              </Card>
            )}

      {editor && <RateEditor {...editor} rates={rates} plans={plans} ctx={ctx} user={user} onClose={() => setEditor(null)} onSaved={() => { setEditor(null); reload(); }} />}
      {importing && <SmartImport typeId="payer_rates" user={user} onClose={() => setImporting(false)} onDone={reload} />}
    </div>
  );
}
