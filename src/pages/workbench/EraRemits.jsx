import { useState, useEffect } from 'react';
import { loadStepContext } from '../../lib/denialSteps';
import { loadDenialCodes } from '../../lib/denials';
import { canManageEra, loadEraFiles, setEraActive } from '../../lib/era';
import EraUpload from './EraUpload';
import { confirmDialog, alertDialog } from '../../components/shared/Dialog';
import { Card, Table, Badge, Notice, Button, LinkButton, Check, EmptyState } from '../../components/ui';

const usd = n => Number(n ?? 0).toLocaleString('en-US', { style: 'currency', currency: 'USD' });
const day = iso => iso ? new Date(iso.length === 10 ? `${iso}T00:00:00` : iso).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' }) : '—';
const SHOW = 100;

/**
 * 💵 Remits (ERA), roadmap 11.1 Stage 1: upload 835 files and see what was paid and denied, payment by payment.
 * For “Upload remits” holders (admin, manager, supervisor and the Billing/Posting team by default).
 */
export default function EraRemits({ user }) {
  const allowed = canManageEra(user);
  const [files, setFiles] = useState(undefined);         // undefined = loading, null = not set up
  const [ctx, setCtx] = useState({ clients: [], payers: [], sops: [] });
  const [codes, setCodes] = useState([]);
  const [clientId, setClientId] = useState('');
  const [showInactive, setShowInactive] = useState(false);
  const [limit, setLimit] = useState(SHOW);
  const [uploading, setUploading] = useState(false);
  const [done, setDone] = useState(null);                 // { saved, sent, expected, worklist }
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    let alive = true;
    if (!allowed) return undefined;
    loadEraFiles().then(f => { if (alive) setFiles(f); });
    return () => { alive = false; };
  }, [allowed, reloadKey]);
  useEffect(() => {
    let alive = true;
    if (!allowed) return undefined;
    loadStepContext().then(c => { if (alive) setCtx(c); });
    loadDenialCodes().then(c => { if (alive) setCodes(c ?? []); });
    return () => { alive = false; };
  }, [allowed]);

  if (!allowed) return <div className="card text-muted">Remits are available to managers, supervisors and the Billing/Posting team, or anyone an admin gives “Upload remits”.</div>;

  const clientName = id => (ctx.allClients ?? ctx.clients).find(c => c.id === id)?.name ?? 'Client';
  const payerName = f => ctx.payers.find(p => p.id === f.payer_id)?.name ?? f.payer_name ?? 'Unknown payer';
  const rows = (files ?? []).filter(f => (f.status === 'saved' || showInactive) && (f.active || showInactive) && (!clientId || f.client_id === Number(clientId)));
  const counted = rows.filter(f => f.active && f.status === 'saved');
  const sum = k => counted.reduce((s, f) => s + Number(f[k] ?? 0), 0);

  async function toggle(f) {
    if (f.active && !await confirmDialog({
      title: 'Mark as wrong upload?', tone: 'warning', confirmText: 'Mark inactive',
      message: `${payerName(f)}, ${day(f.paid_on)}, ${usd(f.payment_total)}. It stops counting in the totals. Nothing is deleted, and you can bring it back.`,
    })) return;
    if (await setEraActive(f, !f.active, user)) setReloadKey(k => k + 1);
    else await alertDialog({ title: 'Not changed', tone: 'warning', message: f.active ? 'Please try again.' : 'The same remit may already be saved again. Check the list, then try again.' });
  }

  return (
    <div className="fg-page">
      <div className="fg-bar">
        <span className="fg-date">Upload 835 remits or PDF EOBs to see what was paid, what was denied and why.</span>
        {files && <Button variant="primary" size="sm" onClick={() => { setDone(null); setUploading(true); }}>⬆ Upload remits</Button>}
      </div>
      {done && (
        <Notice tone={done.sent < done.expected ? 'warn' : 'good'} icon={done.sent < done.expected ? '⚠' : '✓'}>
          {done.saved} payment{done.saved === 1 ? '' : 's'} saved.
          {done.sent != null && (
            <>
              {' '}{done.sent < done.expected ? `Only ${done.sent} of ${done.expected}` : done.sent} claim{done.sent === 1 ? '' : 's'} went to the worklist “{done.worklist}”.{' '}
              <LinkButton onClick={() => window.dispatchEvent(new CustomEvent('helix:open-tab', { detail: 'wb_worklist' }))}>Open the Smart Worklist</LinkButton> and choose Manage worklists to assign them.
            </>
          )}
        </Notice>
      )}

      {files === undefined ? <p className="text-muted">Loading…</p>
        : files === null ? <Notice tone="warn" icon="⚠">Remits aren’t set up yet. An admin needs to run the database update <b>20261228_era_remits.sql</b> in Supabase.</Notice>
          : (
            <Card title="Saved payments" icon="💵" subtitle={`${counted.length} payment${counted.length === 1 ? '' : 's'} · paid ${usd(sum('paid'))} · denied ${usd(sum('denied'))}`}
              actions={(
                <>
                  <select aria-label="Client" value={clientId} onChange={e => { setClientId(e.target.value); setLimit(SHOW); }}>
                    <option value="">All clients</option>
                    {ctx.clients.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
                  </select>
                  <Check inline checked={showInactive} onChange={e => setShowInactive(e.target.checked)}>Show inactive</Check>
                </>
              )}>
              {rows.length === 0 ? <EmptyState icon="💵" title="No remits yet">Upload an 835 file or a PDF EOB to start.</EmptyState> : (
                <Table dense>
                  <thead><tr><th>Date</th><th>Client</th><th>Payer</th><th className="num">Payment</th><th className="num">Claims</th><th className="num">Denied</th><th className="num">Partly</th><th className="num">Denied $</th><th>Check</th><th>Uploaded</th><th /></tr></thead>
                  <tbody>
                    {rows.slice(0, limit).map(f => (
                      <tr key={f.id} style={f.active ? undefined : { opacity: 0.6 }}>
                        <td style={{ whiteSpace: 'nowrap' }}>{day(f.paid_on)}</td>
                        <td>{clientName(f.client_id)}</td>
                        <td>{payerName(f)}{!f.payer_id && <> <Badge tone="warn" title="Not matched to the Payer Directory">Not in directory</Badge></>}</td>
                        <td className="num">{usd(f.payment_total)}</td>
                        <td className="num">{f.claim_count}</td>
                        <td className="num">{f.denied_count}</td>
                        <td className="num">{f.partial_count}</td>
                        <td className="num">{usd(f.denied)}</td>
                        <td>{f.status !== 'saved' ? <Badge tone="bad">Upload not finished</Badge> : !f.active ? <Badge>Inactive</Badge>
                          : f.balanced ? <Badge tone="good">Balanced</Badge> : <Badge tone="bad">{Number(f.difference) ? `Off by ${usd(f.difference)}` : 'Claims don’t add up'}</Badge>}</td>
                        <td className="muted">{f.uploaded_by} · {day(f.uploaded_at)}</td>
                        <td style={{ whiteSpace: 'nowrap' }}>{f.status === 'saved' && <LinkButton onClick={() => toggle(f)}>{f.active ? 'Wrong upload' : 'Bring back'}</LinkButton>}</td>
                      </tr>
                    ))}
                  </tbody>
                </Table>
              )}
              {rows.length > limit && <Button size="sm" onClick={() => setLimit(l => l + SHOW)}>Show more ({rows.length - limit})</Button>}
            </Card>
          )}

      {uploading && (
        <EraUpload ctx={ctx} codes={codes} saved={files ?? []} user={user} onClose={() => setUploading(false)}
          onDone={r => {
            setReloadKey(k => k + 1);
            setDone(r);
            if (!r.stay) setUploading(false);            // some failed: the window stays open
          }} />
      )}
    </div>
  );
}
