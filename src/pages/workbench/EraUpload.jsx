import { useState, useEffect, useMemo, useRef } from 'react';
import { db } from '../../lib/supabase';
import { DEFAULT_TASKS, TEAMS } from '../../lib/constants';
import { today } from '../../lib/helpers';
import { readEraFiles, markSaved, missingCodes, saveEra, canSendDenials, sendDenials, PLB_LABELS } from '../../lib/era';
import { totalsByCode } from '../../lib/era835';
import { checkPayment, workItems } from '../../lib/underpaymentCore';
import { forClient } from '../../lib/payerRates';
import { findCode } from '../../lib/denials';
import UnderpaymentPreview from './UnderpaymentPreview';
import { Modal, Field, Check, Table, Badge, Notice, Button, FormActions } from '../../components/ui';

const usd = n => Number(n ?? 0).toLocaleString('en-US', { style: 'currency', currency: 'USD' });
const day = iso => iso ? new Date(`${iso}T00:00:00`).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' }) : '—';

/**
 * ⬆ Upload remits (roadmap 11.1): client → 835 file(s) → preview → save. The files are read in this browser; only amounts
 * and codes are saved. A remit that is already saved is skipped. Stage 3: “Save + send” also makes a Smart Worklist from the
 * denied claims; it has to happen here, because claim numbers aren’t kept with the remit. 11.4: each service line is
 * compared with the client’s contract rates, and underpaid claims can go to the same worklist. 11.5: PDF EOBs too, refused
 * when they don’t add up; a payment that looks already saved is left out until the user says it is a different one.
 */
export default function EraUpload({ ctx, codes, saved, user, onClose, onDone }) {
  const [clientId, setClientId] = useState('');
  const [read, setRead] = useState(null);        // { payments, errors } — memory only
  const [busy, setBusy] = useState('');          // '' | 'reading' | what is happening
  const [error, setError] = useState('');
  const [wlName, setWlName] = useState('');       // '' = the suggested name
  const isSupervisor = user.role === 'supervisor';
  const [team, setTeam] = useState(isSupervisor ? (user.team ?? '') : '');
  const [countTask, setCountTask] = useState('');
  const [tasks, setTasks] = useState([]);
  const [unsent, setUnsent] = useState(null);     // remits saved, but their worklist failed: { payments, saved }
  const [rates, setRates] = useState(null);       // { client, rows } — rows null = could not be read
  const [withShort, setWithShort] = useState(true);
  const [different, setDifferent] = useState([]); // look-alikes the user says are other payments: client|fingerprint
  const pickNo = useRef(0);
  const canSend = canSendDenials(user);

  useEffect(() => {
    let alive = true;
    if (!canSend) return undefined;
    db('task_configs').select('name').then(({ data }) => {
      if (alive) setTasks([...new Set([...Object.values(DEFAULT_TASKS).flat().map(t => t.name), ...(data ?? []).map(r => r.name)])].sort());
    });
    return () => { alive = false; };
  }, [canSend]);

  async function pick(list) {
    const files = [...(list ?? [])];
    const no = ++pickNo.current;
    setError(''); setRead(null); setDifferent([]);
    if (!files.length) return setBusy('');
    setBusy('reading');
    const r = await readEraFiles(files, ctx.payers);
    if (no !== pickNo.current) return;           // other files were picked meanwhile
    setRead(r); setBusy('');
  }

  const cid = clientId ? Number(clientId) : null;
  useEffect(() => {
    let alive = true;
    if (!cid) return undefined;
    forClient(cid).then(rows => { if (alive) setRates({ client: cid, rows }); });
    return () => { alive = false; };
  }, [cid]);
  const ratesReady = !cid || rates?.client === cid;
  const rateRows = ratesReady && cid ? rates.rows : null;
  const payments = useMemo(() => (read ? markSaved(read.payments, saved, cid) : []), [read, saved, cid]);
  const alikeKey = p => `${cid}|${p.fingerprint}`;
  const alike = payments.filter(p => !p.saved && !p.repeat && p.similar);
  const fresh = useMemo(() => payments.filter(p => !p.saved && !p.repeat && (!p.similar || different.includes(`${cid}|${p.fingerprint}`))), [payments, different, cid]);
  const leftOut = alike.filter(p => !different.includes(alikeKey(p))).length;
  const byCode = useMemo(() => totalsByCode(fresh).filter(t => t.is_denial), [fresh]);
  const missing = useMemo(() => missingCodes(fresh, codes), [fresh, codes]);
  const checks = useMemo(() => (rateRows ? fresh.map(p => checkPayment(p, rateRows, cid)) : []), [fresh, rateRows, cid]);
  const toSend = useMemo(() => workItems(fresh, checks, cid, withShort), [fresh, checks, cid, withShort]);
  const shortClaims = checks.reduce((s, c) => s + c.counts.short, 0);
  const deniedClaims = fresh.reduce((s, p) => s + p.denied_claims.length, 0);
  const suggested = `${!withShort || !shortClaims ? 'Denials' : deniedClaims ? 'Denials and underpayments' : 'Underpayments'} – ${ctx.clients.find(c => c.id === cid)?.name ?? 'client'} – ${day(today())}`;
  const sum = k => fresh.reduce((s, p) => s + p[k], 0);
  const activePayers = ctx.payers.filter(p => p.active !== false);
  const payees = [...new Set(payments.map(p => p.payee_name).filter(Boolean))];
  const saving = !!busy && busy !== 'reading';

  const setPayer = (p, id) => setRead(r => ({
    ...r,
    // the same payer name on other payments in these files gets the same answer
    payments: r.payments.map(x => (x.fingerprint === p.fingerprint || (p.payer_name && x.payer_name === p.payer_name) ? { ...x, payer_id: id ? Number(id) : null } : x)),
  }));

  /** Makes the worklist from payments that are saved. → true when done (or partly done, with a message). */
  async function send(items, saved, stay) {
    setBusy('Sending the claims…');
    const r = await sendDenials(items, cid, { name: wlName.trim() || suggested, team, countTask }, user);
    setBusy('');
    if (r.error) { setUnsent({ items, saved }); return false; }
    setUnsent(null);
    onDone({ saved, ...r, worklist: wlName.trim() || suggested, stay });
    return true;
  }

  async function save(withWorklist) {
    if (!cid) return setError('Choose the client these remits are for.');
    if (!rateRows) return setError('The contract rates could not be read. Close this window and try again.');
    setError(''); setBusy('Saving… 0%');
    const list = fresh, listChecks = checks;
    const r = await saveEra(list, listChecks, cid, user, pct => setBusy(`Saving… ${pct}%`));
    setBusy('');
    const failed = new Set(r.failed.map(x => x.fingerprint));
    // keep only what still has to be saved, so pressing Save again never repeats a payment (the rest leaves the memory)
    setRead(x => (failed.size ? { ...x, payments: x.payments.filter(p => failed.has(p.fingerprint)) } : null));
    if (failed.size) setError(`${r.saved} saved, ${failed.size} not saved. ${r.failed[0].error}`);
    const ok = p => !failed.has(p.fingerprint);
    const items = withWorklist ? workItems(list.filter(ok), listChecks.filter((_, i) => ok(list[i])), cid, withShort) : [];
    if (items.length) return send(items, r.saved, failed.size > 0);
    if (r.saved) onDone({ saved: r.saved, stay: failed.size > 0 });
  }

  /** Closing after the remits were saved but the worklist failed still has to refresh the list behind this window. */
  const close = () => { if (unsent) onDone({ saved: unsent.saved }); else onClose(); };

  if (unsent) {
    return (
      <Modal title="⬆ Upload remits" onClose={saving ? () => {} : close} wide>
        <Notice tone="warn" icon="⚠">
          {unsent.saved} payment{unsent.saved === 1 ? ' is' : 's are'} saved, but the worklist could not be made. Try again now: the claim numbers are lost when this window closes.
        </Notice>
        <FormActions>
          <Button onClick={close} disabled={saving}>Close without a worklist</Button>
          <Button variant="primary" onClick={() => send(unsent.items, unsent.saved, !!read)} disabled={saving}>{saving ? busy : 'Try again'}</Button>
        </FormActions>
      </Modal>
    );
  }

  return (
    <Modal title="⬆ Upload remits" onClose={saving ? () => {} : onClose} wide>
      <div style={{ display: 'grid', gap: 12, gridTemplateColumns: 'minmax(0, 1fr)' }}>
      <div className="row" style={{ gap: 12, flexWrap: 'wrap', alignItems: 'flex-start' }}>
        <Field label="Client" required style={{ flex: '1 1 220px' }}>
          <select value={clientId} onChange={e => setClientId(e.target.value)} disabled={saving}>
            <option value="">— Choose —</option>
            {ctx.clients.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
        </Field>
        <Field label="835 or PDF EOB file(s)" required hint="Use the 835 when you have it. PDF EOBs from the clearinghouse work too, but not scans." style={{ flex: '1 1 260px' }}>
          <input type="file" multiple accept=".835,.txt,.edi,.era,.x12,.dat,.rmt,.pdf" onChange={e => pick(e.target.files)} disabled={saving} />
        </Field>
      </div>
      <Notice icon="🔒">The files are read on this computer. Patient names and IDs are never saved. Claim numbers and dates of service are only kept if you send claims to the Smart Worklist, which wipes them after 90 days.</Notice>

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
                    <div>{p.payer_name ?? 'No payer name'} {p.from_pdf && <Badge>PDF</Badge>}</div>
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
                    {p.similar && !p.saved && !p.repeat && (
                      <div>
                        <Badge tone="warn" title={p.similar === 'saved' ? 'This client already has a payment with the same date and amount' : 'Another payment in these files has the same date and amount'}>
                          {p.similar === 'saved' ? 'Looks already saved' : 'Looks like the same payment twice'}
                        </Badge>
                        <Check checked={different.includes(alikeKey(p))} disabled={saving}
                          onChange={e => setDifferent(d => (e.target.checked ? [...d, alikeKey(p)] : d.filter(k => k !== alikeKey(p))))}>It’s a different payment</Check>
                      </div>
                    )}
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

          {leftOut > 0 && <Notice tone="warn" icon="⚠">{leftOut === 1 ? '1 payment has' : `${leftOut} payments have`} the same date and amount as another one, so {leftOut === 1 ? 'it is' : 'they are'} left out to avoid counting it twice. Tick “It’s a different payment” if it really is another check.</Notice>}
          {fresh.length === 0 ? leftOut === 0 && <Notice tone="info">Everything in {read.payments.length === 1 ? 'this file' : 'these files'} is already saved.</Notice> : (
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

      {fresh.length > 0 && cid && (!ratesReady ? <p className="text-muted">Checking the contract rates…</p>
        : !rateRows ? <Notice tone="bad" icon="⚠">The contract rates could not be read. Close this window and try again.</Notice>
          : <UnderpaymentPreview checks={checks} />)}

      {fresh.length > 0 && shortClaims > 0 && canSend && (
        <Check checked={withShort} disabled={saving} onChange={e => setWithShort(e.target.checked)}>Also send the {shortClaims} underpaid claim{shortClaims === 1 ? '' : 's'} to the Smart Worklist</Check>
      )}
      {fresh.length > 0 && toSend.length > 0 && (canSend ? (
        <div>
          <p className="text-sm" style={{ marginBottom: 8 }}>
            <b>{toSend.length} claim{toSend.length === 1 ? '' : 's'}</b> can go to the Smart Worklist, {usd(toSend.reduce((s, i) => s + i.balance, 0))} in total. Priorities and appeal deadlines are worked out for you.
            {toSend.some(i => !i.payer_id) && ' Claims from payers not in the directory get no deadline.'}
          </p>
          <div className="row" style={{ gap: 12, flexWrap: 'wrap', alignItems: 'flex-start' }}>
            <Field label="Worklist name" style={{ flex: '2 1 240px' }}>
              <input type="text" value={wlName} onChange={e => setWlName(e.target.value)} placeholder={suggested} maxLength={120} disabled={saving} />
            </Field>
            <Field label="Team" style={{ flex: '1 1 140px' }}>
              <select value={team} onChange={e => setTeam(e.target.value)} disabled={saving || isSupervisor}>
                <option value="">Any team</option>
                {TEAMS.map(t => <option key={t} value={t}>{t}</option>)}
              </select>
            </Field>
            <Field label="Counts in the Daily Report as" style={{ flex: '1 1 200px' }}>
              <select value={countTask} onChange={e => setCountTask(e.target.value)} disabled={saving}>
                <option value="">— Don’t link to a task —</option>
                {tasks.map(t => <option key={t} value={t}>{t}</option>)}
              </select>
            </Field>
          </div>
        </div>
      ) : (
        <p className="text-sm text-muted">{toSend.length} claim{toSend.length === 1 ? '' : 's'} (denied or underpaid) could go to the Smart Worklist. That needs “Manage worklists” access, so ask your supervisor to upload this file if you want them sent.</p>
      ))}

      {error && <Notice tone="bad" icon="⚠">{error}</Notice>}
      </div>
      <FormActions>
        <Button onClick={onClose} disabled={saving}>Cancel</Button>
        {canSend && toSend.length > 0 && <Button onClick={() => save(false)} disabled={!!busy || !ratesReady}>Save only</Button>}
        <Button variant="primary" onClick={() => save(canSend && toSend.length > 0)} disabled={!!busy || !fresh.length || !ratesReady}>
          {saving ? busy : canSend && toSend.length > 0 ? `Save + send ${toSend.length} to the worklist` : `Save ${fresh.length || ''} payment${fresh.length === 1 ? '' : 's'}`}
        </Button>
      </FormActions>
    </Modal>
  );
}
