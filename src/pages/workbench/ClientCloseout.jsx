import { useState } from 'react';
import { saveSent, closeClient, reopenClient, wipeClient, downloadProof } from '../../lib/clientHandover';
import { SENT_METHODS, closeoutSteps, recordProblem, sameName, addedSince } from '../../lib/clientHandoverCore';
import { today } from '../../lib/helpers';
import { confirmDialog, alertDialog } from '../../components/shared/Dialog';
import { Card, Button, Field, Notice } from '../../components/ui';

const day = v => new Date(v.length === 10 ? `${v}T00:00:00` : v).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });

function Step({ n, title, done, children }) {
  return (
    <div style={{ display: 'grid', gridTemplateColumns: '28px minmax(0, 1fr)', gap: 10, padding: '12px 0', borderTop: n > 1 ? '1px solid var(--border)' : undefined }}>
      <div className="bold" aria-hidden="true">{done ? '✅' : `${n}.`}</div>
      <div style={{ display: 'grid', gap: 8 }}><div className="bold">{title}{done && <span className="text-sm text-muted"> · done</span>}</div>{children}</div>
    </div>
  );
}

/** Closing a client out, step by step (roadmap 11.3 Stage 2). row = client_handovers row or null. onChanged reloads everything. */
export default function ClientCloseout({ client, row, sheets, user, onChanged }) {
  const [form, setForm] = useState({ sent_on: row?.sent_on ?? '', sent_method: row?.sent_method ?? '', received_by: row?.received_by ?? '', confirmed_on: row?.confirmed_on ?? '' });
  const [typed, setTyped] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState('');
  const s = closeoutSteps(row);
  const put = key => e => { setForm(f => ({ ...f, [key]: e.target.value })); setError(''); };
  const added = row?.file_on && !s.wiped ? addedSince(row.file_counts, sheets) : [];
  const open = sheets.reduce((n, x) => n + (x.open ?? 0), 0);

  async function run(name, job) {
    setBusy(name);
    const ok = await job();
    setBusy('');
    if (ok === false) await alertDialog({ title: 'Not saved', tone: 'warning', message: 'Nothing was changed. Please try again.' });
    else onChanged();
  }
  function record() {
    const problem = recordProblem(form, today());
    if (problem) return setError(problem);
    return run('record', async () => !!await saveSent(client, row, form, user));
  }
  async function close() {
    if (await confirmDialog({
      title: `Close ${client.name}?`, tone: 'warning', confirmText: 'Close client',
      message: `They disappear from the lists used for new work, and from everyone’s Follow-ups.${open ? ` ${open} record${open === 1 ? ' is' : 's are'} still open.` : ''} Nothing is removed, and you can bring them back.`,
    })) run('close', () => closeClient(client, row, user));
  }
  async function reopen() {
    if (await confirmDialog({
      title: `Bring ${client.name} back?`, tone: 'warning', confirmText: 'Bring back',
      message: s.wiped ? 'The client can be used again. Claim numbers and service dates that were wiped stay wiped. Download the proof (step 5) first if you haven’t: it can’t be made afterwards.' : 'The client can be used again. A new handover starts from step 1.',
    })) run('reopen', () => reopenClient(client, row, user));
  }
  async function wipe() {
    setBusy('wipe');
    const r = await wipeClient(client, row, user);
    setBusy('');
    setTyped('');
    if (r.error) await alertDialog({ title: 'Not finished', tone: 'warning', message: r.error });
    onChanged();
  }
  async function proof() {
    setBusy('proof');
    try { await downloadProof(client, row, user); } catch { await alertDialog({ title: 'PDF not made', tone: 'warning', message: 'Please try again.' }); }
    setBusy('');
  }

  return (
    <Card title="Close the client out" icon="🔒" subtitle="Follow the steps in order. Only step 4 can’t be undone.">
      <Step n={1} title="Make the handover file" done={s.file}>
        <div className="text-sm text-muted">{s.file ? `Made ${day(row.file_on)}.` : 'Use “Download Excel” above first.'}</div>
        {added.length > 0 && <Notice tone="warn" icon="⚠">Added since that file was made: {added.map(a => `${a.name} ${a.more}`).join(', ')}. {s.sent ? 'The client doesn’t have these. Download the file again, send it, and fill in step 2 again.' : 'Download the file again before you send it.'}</Notice>}
      </Step>

      <Step n={2} title="Record that it was sent and received" done={s.confirmed}>
        <div style={{ display: 'grid', gap: 10, gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))' }}>
          <Field label="Sent on" required><input type="date" max={today()} value={form.sent_on} onChange={put('sent_on')} disabled={!s.file || s.wiped} aria-label="Sent on" /></Field>
          <Field label="Sent by" required>
            <select value={form.sent_method} onChange={put('sent_method')} disabled={!s.file || s.wiped} aria-label="Sent by">
              <option value="">Choose…</option>
              {SENT_METHODS.map(m => <option key={m.value} value={m.value}>{m.label}</option>)}
            </select>
          </Field>
          <Field label="Confirmed by (at the client)"><input value={form.received_by} maxLength={80} onChange={put('received_by')} disabled={!s.file || s.wiped} aria-label="Confirmed by" /></Field>
          <Field label="Confirmed on"><input type="date" max={today()} value={form.confirmed_on} onChange={put('confirmed_on')} disabled={!s.file || s.wiped} aria-label="Confirmed on" /></Field>
        </div>
        {error && <div className="ui-field-err" role="alert">{error}</div>}
        {!s.wiped && <div><Button size="sm" onClick={record} disabled={!s.file || !!busy}>{busy === 'record' ? 'Saving…' : 'Save'}</Button></div>}
      </Step>

      <Step n={3} title="Close the client" done={s.closed}>
        <div className="text-sm text-muted">{s.closed ? `Closed ${day(row.closed_at)}. Hidden from new work and Follow-ups; reports still show the name.` : 'Hides the client from new work and Follow-ups. Reports still show their name.'}</div>
        <div>{s.closed ? <Button size="sm" onClick={reopen} disabled={!!busy}>↩ Bring the client back</Button> : <Button size="sm" onClick={close} disabled={!s.canClose || !!busy}>Close client</Button>}</div>
      </Step>

      <Step n={4} title="Wipe claim and authorization numbers and their dates" done={s.wiped}>
        {s.wiped ? <div className="text-sm text-muted">Wiped {day(row.wiped_at)}: {Object.entries(row.wiped_counts ?? {}).filter(([, n]) => n > 0).map(([k, n]) => `${k} ${n}`).join(', ') || 'there was nothing to wipe'}.</div> : (
          <>
            <div className="text-sm text-muted">Empties them on every record of this client. Statuses, amounts and totals stay. {!s.canWipe ? 'Finish steps 2 and 3 first, including who confirmed it.' : added.length ? 'Some records were added after the file was made. Send the client a new file first (step 1).' : ''}</div>
            {s.canWipe && !added.length && (
              <>
                <Notice tone="bad" icon="⚠"><b>This can’t be undone.</b> {open ? `${open} record${open === 1 ? ' is' : 's are'} still open. ` : ''}Type the client’s name to go on: <b>{client.name}</b></Notice>
                <div className="row" style={{ gap: 8, flexWrap: 'wrap' }}>
                  <input value={typed} onChange={e => setTyped(e.target.value)} aria-label="Type the client’s name" autoComplete="off" style={{ flex: '1 1 220px', maxWidth: 340 }} />
                  <Button size="sm" variant="danger" onClick={wipe} disabled={!sameName(typed, client.name) || !!busy}>{busy === 'wipe' ? 'Wiping…' : 'Wipe claim details'}</Button>
                </div>
              </>
            )}
          </>
        )}
        {row?.text_refs?.length > 0 && <Notice tone="warn" icon="⚠">Text typed by staff still mentions a claim or authorization number in: {row.text_refs.join(', ')}. The wipe doesn’t change typed text, so correct these by hand.</Notice>}
      </Step>

      <Step n={5} title="Keep the proof" done={false}>
        <div className="text-sm text-muted">One page: what was handed over, when, by whom, and what was wiped. No claim numbers.</div>
        <div><Button size="sm" onClick={proof} disabled={!s.sent || !!busy}>{busy === 'proof' ? 'Making it…' : '⬇ Proof (PDF)'}</Button></div>
      </Step>
    </Card>
  );
}
