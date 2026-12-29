import { useState, useEffect } from 'react';
import ClientCloseout from './ClientCloseout';
import { canHandover, loadHandoverClients, loadHandover, loadCloseout, noteFileMade, downloadHandover } from '../../lib/clientHandover';
import { removedCount } from '../../lib/clientHandoverCore';
import { confirmDialog, alertDialog } from '../../components/shared/Dialog';
import { Card, Table, Button, Notice, EmptyState } from '../../components/ui';

const ABOUT = {
  'Open work': 'Worklist claims, follow-ups, client queries, handover items and escalations still to be finished',
  'Finished work': 'The same kinds of work, already finished',
  Appeals: 'Dates, decisions and dollars won',
  Medicare: 'ADRs, overpayments and RTP claims',
  'Remit totals': 'One line per payment, with its denial codes',
  Credentialing: 'Providers, payer enrollments, licenses and expiry dates',
  'SOPs and rules': 'Only what was written for this client: SOPs, denial steps, payer limits, portal links',
};

/**
 * 📤 Client Handover (roadmap 11.3 Stage 1): one Excel file with everything Helix Hub holds for a client who is leaving.
 * Admins only by default. The steps to close the client out are in ClientCloseout.jsx (Stage 2).
 */
export default function ClientHandover({ user }) {
  const allowed = canHandover(user);
  const [clients, setClients] = useState(undefined);     // undefined = loading, null = failed
  const [clientId, setClientId] = useState('');
  const [data, setData] = useState(null);
  const [attempt, setAttempt] = useState(0);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(null);              // client id the file was made for

  const client = clients?.find(c => c.id === Number(clientId));
  useEffect(() => {
    let alive = true;
    if (allowed) loadHandoverClients().then(c => { if (alive) setClients(c); });
    return () => { alive = false; };
  }, [allowed, attempt]);
  useEffect(() => {
    let alive = true;
    if (client) Promise.all([loadHandover(client, user), loadCloseout(client.id)]).then(([d, closeout]) => { if (alive) setData({ ...d, closeout, attempt }); });
    return () => { alive = false; };
  }, [client, user, attempt]);

  if (!allowed) return <div className="card text-muted">Client Handover is available to admins, or anyone an admin gives “Client Handover”.</div>;

  const ready = client && data?.clientId === client.id && data.attempt === attempt ? data : null;
  const total = ready?.sheets?.reduce((n, s) => n + s.rows.length, 0) ?? 0;
  const removed = ready?.sheets ? removedCount(ready.sheets) : 0;

  async function download() {
    if (!await confirmDialog({
      title: `Download the file for ${client.name}?`, tone: 'warning', confirmText: 'Download',
      message: 'The file holds claim numbers and service dates, and it isn’t password protected. Read it before you send it, send it only through a secure way (never ordinary email), and delete your copy afterwards.',
    })) return;
    setSaving(true);
    try {
      await downloadHandover(client, ready, user);
      setSaved(client.id);
      if (!await noteFileMade(client, ready.sheets, user)) await alertDialog({ title: 'File made, but not noted', tone: 'warning', message: 'The file was saved on this computer, but step 1 below could not be marked. Please download it again.' });
      setAttempt(a => a + 1);
    } catch {
      await alertDialog({ title: 'File not made', tone: 'warning', message: 'The Excel file could not be made. Please try again.' });
    }
    setSaving(false);
  }

  return (
    <div className="ui-page" style={{ display: 'grid', gap: 16, gridTemplateColumns: 'minmax(0, 1fr)' }}>
      <div className="card" style={{ margin: 0 }}>
        <div className="text-muted" style={{ marginBottom: 10 }}>One Excel file with everything Helix Hub holds for a client who is leaving. Making the file changes nothing.</div>
        <div className="row" style={{ gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
          <select value={clientId} onChange={e => { setClientId(e.target.value); setSaved(null); }} aria-label="Client" disabled={!clients}>
            <option value="">Choose a client…</option>
            {(clients ?? []).map(c => <option key={c.id} value={c.id}>{c.name}{c.active === false ? ' (inactive)' : ''}</option>)}
          </select>
          {client && <Button size="sm" onClick={() => setAttempt(a => a + 1)} disabled={!ready}>↻ Refresh</Button>}
        </div>
      </div>

      {clients === null && <Notice tone="bad" icon="⚠">The clients could not be loaded. Please reload the page.</Notice>}
      {client && !ready && <p className="text-muted">Reading the records…</p>}
      {ready?.error && <Notice tone="bad" icon="⚠">{ready.error}</Notice>}
      {!client && clients && <EmptyState icon="📤" title="Choose a client">You’ll see what is held for them before any file is made.</EmptyState>}

      {ready?.sheets && (
        <>
          <Card title="What’s in the file" icon="📤">
            <Table dense>
              <thead><tr><th>Sheet</th><th className="num">Records</th><th className="num">Still open</th><th>What it holds</th></tr></thead>
              <tbody>
                {ready.sheets.map(s => (
                  <tr key={s.name}>
                    <td className="bold" style={{ whiteSpace: 'nowrap' }}>{s.name}</td><td className="num">{s.rows.length.toLocaleString()}</td>
                    <td className="num">{s.open == null ? '—' : s.open.toLocaleString()}</td><td className="muted" style={{ minWidth: 220 }}>{ABOUT[s.name]}</td>
                  </tr>
                ))}
              </tbody>
            </Table>
            <div className="row" style={{ marginTop: 12, gap: 10, flexWrap: 'wrap', alignItems: 'center' }}>
              <Button variant="primary" onClick={download} disabled={saving || !total}>{saving ? 'Making the file…' : '⬇ Download Excel'}</Button>
              {!total && <span className="text-muted">Nothing is held for this client.</span>}
            </div>
          </Card>

          {saved === client.id && <Notice tone="good" icon="✓">The file was saved on this computer. Read it before you send it, and send it securely.</Notice>}
          {removed > 0 && <Notice tone="warn" icon="⚠">{removed.toLocaleString()} record{removed === 1 ? ' has' : 's have'} no claim number any more, because it was wiped after the work was finished. They are in the file, marked “claim number removed”.</Notice>}

          <Card title="Check these by hand" icon="🔎" subtitle="Helix Hub can’t tell which client they belong to, so they are not in the file.">
            <ul style={{ margin: 0, paddingLeft: 20, display: 'grid', gap: 4 }}>
              <li>Work Allocation lists: they have no client saved with them.</li>
              {ready.unlinked.map(u => <li key={u.label}>{u.label} with no client chosen: {u.count.toLocaleString()}</li>)}
            </ul>
          </Card>
          {ready.closeout === undefined && <Notice tone="warn" icon="⚠">Closing a client out isn’t set up yet. An admin needs to run the database update <b>20261230_client_handovers.sql</b> in Supabase.</Notice>}
          {ready.closeout?.error && <Notice tone="bad" icon="⚠">The close-out steps could not be loaded. Please refresh.</Notice>}
          {ready.closeout !== undefined && !ready.closeout?.error && <ClientCloseout key={`${client.id}-${attempt}`} client={client} row={ready.closeout} sheets={ready.sheets} user={user} onChanged={() => setAttempt(a => a + 1)} />}
          <p className="text-sm text-muted">Left out on purpose: staff names, QA scores, the audit log, internal escalation notes, and anything shared by all clients. SOP pictures and documents are listed by name only. The 835 files and patient details were never saved.</p>
        </>
      )}
    </div>
  );
}
