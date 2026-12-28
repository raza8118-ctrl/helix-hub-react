import { useState, useMemo, useRef } from 'react';
import { readEraFiles, markSaved, missingCodes, saveEra, PLB_LABELS } from '../../lib/era';
import { totalsByCode } from '../../lib/era835';
import { findCode } from '../../lib/denials';
import { Modal, Field, Table, Badge, Notice, Button, FormActions } from '../../components/ui';

const usd = n => Number(n ?? 0).toLocaleString('en-US', { style: 'currency', currency: 'USD' });
const day = iso => iso ? new Date(`${iso}T00:00:00`).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' }) : '—';

/**
 * ⬆ Upload remits (roadmap 11.1): client → 835 file(s) → preview → save. The files are read in this browser; only amounts
 * and codes are saved. A remit that is already saved is skipped.
 */
export default function EraUpload({ ctx, codes, saved, user, onClose, onDone }) {
  const [clientId, setClientId] = useState('');
  const [read, setRead] = useState(null);        // { payments, errors } — memory only
  const [busy, setBusy] = useState('');          // '' | 'reading' | '42%'
  const [error, setError] = useState('');
  const pickNo = useRef(0);

  async function pick(list) {
    const files = [...(list ?? [])];
    const no = ++pickNo.current;
    setError(''); setRead(null);
    if (!files.length) return setBusy('');
    setBusy('reading');
    const r = await readEraFiles(files, ctx.payers);
    if (no !== pickNo.current) return;           // other files were picked meanwhile
    setRead(r); setBusy('');
  }

  const cid = clientId ? Number(clientId) : null;
  const payments = useMemo(() => (read ? markSaved(read.payments, saved, cid) : []), [read, saved, cid]);
  const fresh = payments.filter(p => !p.saved && !p.repeat);
  const byCode = useMemo(() => totalsByCode(fresh).filter(t => t.is_denial), [fresh]);
  const missing = useMemo(() => missingCodes(fresh, codes), [fresh, codes]);
  const sum = k => fresh.reduce((s, p) => s + p[k], 0);
  const activePayers = ctx.payers.filter(p => p.active !== false);
  const payees = [...new Set(payments.map(p => p.payee_name).filter(Boolean))];
  const saving = !!busy && busy !== 'reading';

  const setPayer = (p, id) => setRead(r => ({
    ...r,
    // the same payer name on other payments in these files gets the same answer
    payments: r.payments.map(x => (x.fingerprint === p.fingerprint || (p.payer_name && x.payer_name === p.payer_name) ? { ...x, payer_id: id ? Number(id) : null } : x)),
  }));

  async function save() {
    if (!cid) return setError('Choose the client these remits are for.');
    setError(''); setBusy('0%');
    const r = await saveEra(fresh, cid, user, pct => setBusy(`${pct}%`));
    setBusy('');
    if (r.failed.length) {
      // keep only what still has to be saved, so pressing Save again never repeats a payment
      const left = new Set(r.failed.map(f => f.fingerprint));
      setRead(x => ({ ...x, payments: x.payments.filter(p => left.has(p.fingerprint)) }));
      setError(`${r.saved} saved, ${r.failed.length} not saved. ${r.failed[0].error}`);
      if (r.saved) onDone(null);
      return;
    }
    setRead(null);                               // drop the contents from memory
    onDone(r.saved);
  }

  return (
    <Modal title="⬆ Upload remits (835)" onClose={saving ? () => {} : onClose} wide>
      <div style={{ display: 'grid', gap: 12, gridTemplateColumns: 'minmax(0, 1fr)' }}>
      <div className="row" style={{ gap: 12, flexWrap: 'wrap', alignItems: 'flex-start' }}>
        <Field label="Client" required style={{ flex: '1 1 220px' }}>
          <select value={clientId} onChange={e => setClientId(e.target.value)} disabled={saving}>
            <option value="">— Choose —</option>
            {ctx.clients.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
        </Field>
        <Field label="835 file(s)" required hint="From Waystar, Availity or the payer. One or more." style={{ flex: '1 1 260px' }}>
          <input type="file" multiple accept=".835,.txt,.edi,.era,.x12,.dat,.rmt" onChange={e => pick(e.target.files)} disabled={saving} />
        </Field>
      </div>
      <Notice icon="🔒">The files are read on this computer. Patient names, IDs, claim numbers and dates of service are never saved.</Notice>

      {busy === 'reading' && <p className="text-muted">Reading…</p>}
      {read?.errors.map(e => <Notice key={e.name} tone="bad" icon="⚠"><b>{e.name}:</b> {e.message}</Notice>)}

      {payments.length > 0 && (
        <>
          {payees.length > 0 && <p className="text-sm">Paid to: <b>{payees.join(', ')}</b>. Check this is the client you chose.</p>}
          <Table dense maxHeight={300}>
            <thead><tr><th>Payer</th><th>Check</th><th>Date</th><th>Check / EFT</th><th className="num">Payment</th><th className="num">Claims</th><th className="num">Denied</th><th className="num">Partly</th><th className="num">Denied $</th></tr></thead>
            <tbody>
              {payments.map((p, i) => (
                <tr key={`${p.fingerprint}${i}`}>
                  <td style={{ minWidth: 210 }}>
                    <div>{p.payer_name ?? 'No payer name'}</div>
                    {!p.saved && !p.repeat && (
                      <select aria-label={`Payer in the directory for ${p.payer_name ?? 'this payment'}`} value={p.payer_id ?? ''} onChange={e => setPayer(p, e.target.value)} disabled={saving}>
                        <option value="">⚠ Not in the directory</option>
                        {activePayers.map(x => <option key={x.id} value={x.id}>{x.name}</option>)}
                      </select>
                    )}
                  </td>
                  <td style={{ whiteSpace: 'nowrap' }}>
                    {p.saved ? <Badge>Already saved</Badge> : p.repeat ? <Badge>Twice in these files</Badge>
                      : p.balanced ? <Badge tone="good">Balanced</Badge>
                        : <Badge tone="bad" title={p.difference ? `Off by ${usd(p.difference)}` : `${p.unbalanced_claims} claim(s) don’t add up`}>{p.difference ? `Off by ${usd(p.difference)}` : `${p.unbalanced_claims} claim(s) off`}</Badge>}
                    {p.similar && <div><Badge tone="warn" title="This client already has a payment with the same date and amount">Looks already saved</Badge></div>}
                  </td>
                  <td style={{ whiteSpace: 'nowrap' }}>{day(p.paid_on)}</td>
                  <td className="muted">{p.trace ?? '—'}</td>
                  <td className="num">{usd(p.payment_total)}</td>
                  <td className="num">{p.claim_count}</td>
                  <td className="num">{p.denied_count}</td>
                  <td className="num">{p.partial_count}</td>
                  <td className="num">{usd(p.denied)}</td>
                </tr>
              ))}
            </tbody>
          </Table>

          {fresh.length === 0 ? <Notice tone="info">Everything in {read.payments.length === 1 ? 'this file' : 'these files'} is already saved.</Notice> : (
            <>
              <p className="text-sm">
                <b>{fresh.length}</b> payment{fresh.length === 1 ? '' : 's'} to save · billed <b>{usd(sum('billed'))}</b> · paid <b>{usd(sum('paid'))}</b> · denied <b>{usd(sum('denied'))}</b>
              </p>
              {fresh.some(p => p.provider_codes.length) && (
                <p className="text-sm text-muted">Payer adjustments to the check: {fresh.flatMap(p => p.provider_codes).map(x => `${PLB_LABELS[x.code] ?? x.code} ${usd(x.amount)}`).join(' · ')}</p>
              )}
              {fresh.some(p => !p.balanced) && <Notice tone="warn" icon="⚠">Some payments don’t add up. You can still save them, but check them against the check or EFT first.</Notice>}
              {byCode.length > 0 && (
                <Table dense maxHeight={220}>
                  <thead><tr><th>Denial code</th><th>Reason</th><th className="num">Claims</th><th className="num">Amount</th></tr></thead>
                  <tbody>
                    {byCode.map(t => (
                      <tr key={t.code}>
                        <td><b>{t.code}</b></td>
                        <td className="muted">{findCode(codes, { type: 'carc', code: t.reason })?.plain_reason ?? 'Not in the Denial library yet'}</td>
                        <td className="num">{t.claims}</td><td className="num">{usd(t.amount)}</td>
                      </tr>
                    ))}
                  </tbody>
                </Table>
              )}
              {missing.length > 0 && <Notice tone="info">Not in your Denial library yet: <b>{missing.join(', ')}</b>. You can add them in Denial Navigator; saving works either way.</Notice>}
            </>
          )}
        </>
      )}

      {error && <Notice tone="bad" icon="⚠">{error}</Notice>}
      </div>
      <FormActions>
        <Button onClick={onClose} disabled={saving}>Cancel</Button>
        <Button variant="primary" onClick={save} disabled={!!busy || !fresh.length}>{saving ? `Saving… ${busy}` : `Save ${fresh.length || ''} payment${fresh.length === 1 ? '' : 's'}`}</Button>
      </FormActions>
    </Modal>
  );
}
