import { useState, useEffect } from 'react';
import { loadPayerInfo } from '../../lib/denialSteps';
import { fmtDue } from '../../lib/deadlines';
import { today } from '../../lib/helpers';
import { saveAppeal, openAppealsFor } from '../../lib/appealTracker';
import { LEVELS, METHODS, OUTCOMES, DECISION_DAYS, appealRef, isFinished, plusDays, sendBy, statusOf } from '../../lib/appealTrackerCore';
import PayerSearch from '../../components/shared/PayerSearch';
import { Modal, Field, Check, Notice, Button, LinkButton, FormActions } from '../../components/ui';

const row = { gap: 12, flexWrap: 'wrap', alignItems: 'flex-start' };
const usd = n => Number(n ?? 0).toLocaleString('en-US', { style: 'currency', currency: 'USD' });

function SentFields({ v, set }) {
  const [touched, setTouched] = useState(!!v.decision_due);
  return (
    <div className="row" style={row}>
      <Field label="Sent on" required style={{ flex: '1 1 150px' }}>
        <input type="date" value={v.sent_on ?? ''} max={today()}
          onChange={e => set({ sent_on: e.target.value, ...(touched || !e.target.value ? {} : { decision_due: plusDays(e.target.value, DECISION_DAYS) }) })} />
      </Field>
      <Field label="Sent by" required style={{ flex: '1 1 150px' }}>
        <select value={v.sent_method ?? ''} onChange={e => set({ sent_method: e.target.value })}>
          <option value="">— Choose —</option>
          {METHODS.map(m => <option key={m.value} value={m.value}>{m.label}</option>)}
        </select>
      </Field>
      <Field label="Decision expected" required hint={`${DECISION_DAYS} days after sending unless you change it`} style={{ flex: '1 1 170px' }}>
        <input type="date" value={v.decision_due ?? ''} onChange={e => { setTouched(true); set({ decision_due: e.target.value }); }} />
      </Field>
    </div>
  );
}

function DecisionFields({ v, set }) {
  return (
    <div className="row" style={row}>
      <Field label="Decision date" required style={{ flex: '1 1 150px' }}>
        <input type="date" value={v.decided_on ?? ''} max={today()} onChange={e => set({ decided_on: e.target.value })} />
      </Field>
      {v.status !== 'lost' && (
        <Field label="Amount won $" required hint={`Appealed: ${usd(v.amount)}`} style={{ flex: '1 1 150px' }}>
          <input type="number" min="0" step="0.01" value={v.recovered ?? ''} onChange={e => set({ recovered: e.target.value })} />
        </Field>
      )}
    </div>
  );
}

/**
 * Add or edit an appeal, or start the next level (start = nextLevel(...)), or one from the worklist / Appeal
 * Builder (start = what is known). Send-by comes from the Payer Directory until
 * someone types their own date. people = who it can be given to (null = the person can't assign).
 */
export default function AppealEditor({ item, start, ctx, people, names, user, onClose, onSaved }) {
  const [v, setV] = useState(() => ({
    client_id: '', payer_id: null, payer_name: null, claim_number: '', denial_code: '', level: 'first', amount: '', denial_date: '',
    send_by: '', status: 'to_send', owner_emp_id: user.emp_id, ...start, ...item,
  }));
  const [typed, setTyped] = useState(!!item);            // the send-by date is the person's own (or already saved)
  const [info, setInfo] = useState(null);                // { key, limits }
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const set = patch => { setError(''); setV(x => ({ ...x, ...patch })); };

  const key = v.payer_id ? `${v.payer_id}|${v.client_id || ''}` : '';
  useEffect(() => {
    let alive = true;
    if (!key) return undefined;
    const [payerId, clientId] = key.split('|');
    loadPayerInfo(Number(payerId), clientId ? Number(clientId) : null).then(d => { if (alive) setInfo({ key, limits: d.limits }); });
    return () => { alive = false; };
  }, [key]);

  const limit = info?.key === key && key ? sendBy(info.limits, v.level, v.denial_date) : null;
  const by = typed ? v.send_by ?? '' : limit?.date ?? '';
  const payer = ctx.payers.find(p => p.id === v.payer_id);
  const clients = ctx.clients;

  // The same claim already has an open appeal → warn (it can still be added)
  const [twice, setTwice] = useState({ claim: '', list: [] });
  const claim = String(v.claim_number ?? '').trim();
  const itemId = item?.id ?? null;
  useEffect(() => {
    let alive = true;
    if (!claim) return undefined;
    const t = setTimeout(() => openAppealsFor(claim, itemId).then(list => { if (alive) setTwice({ claim, list }); }), 400);
    return () => { alive = false; clearTimeout(t); };
  }, [claim, itemId]);
  const already = twice.claim === claim ? twice.list : [];

  const hint = !v.payer_id ? 'Worked out from the payer’s limits'
    : limit?.problem === 'none' ? 'No limit on file for this level. Type the date from the denial letter.'
      : limit?.problem === 'other_start' ? `This payer’s limit counts from the ${limit.from}, which isn’t kept here. Type the date.`
        : limit?.date ? `Payer limit: ${limit.days} days from the denial${limit.client ? ' (client contract)' : ''} = ${fmtDue(limit.date)}`
          : 'Fills in when the denial date is set';

  async function save() {
    setSaving(true);
    if (!item && !already.length) {
      const list = await openAppealsFor(claim);            // saved quickly, or someone just added it
      if (list.length) { setTwice({ claim, list }); setSaving(false); return; }
    }
    const r = await saveAppeal({ ...v, send_by: by }, item ?? null, user);
    setSaving(false);
    if (r.error) return setError(r.error);
    onSaved(r.row);
  }

  return (
    <Modal title={item ? `Edit ${appealRef(item.id)}` : start?.previous_id ? `Next level after ${appealRef(start.previous_id)}` : start ? 'Track this appeal' : 'Add an appeal'} onClose={saving ? () => {} : onClose} wide>
      <div style={{ display: 'grid', gap: 12, gridTemplateColumns: 'minmax(0, 1fr)' }}>
        <div className="row" style={row}>
          <Field label="Client" required style={{ flex: '1 1 220px' }}>
            <select value={v.client_id ?? ''} onChange={e => set({ client_id: e.target.value ? Number(e.target.value) : '' })}>
              <option value="">— Choose —</option>
              {clients.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
          </Field>
          <Field label="Payer" required hint={v.payer_id ? null : v.payer_name ? `From the worklist: ${v.payer_name}. It isn’t in the Payer Directory; pick a match if there is one.` : 'Not listed? It needs to be added to the Payer Directory first.'} style={{ flex: '1 1 260px' }}>
            {v.payer_id
              ? <div className="row" style={{ gap: 8, alignItems: 'center', minHeight: 40 }}><b>{payer?.name ?? 'Payer'}</b><LinkButton onClick={() => set({ payer_id: null })}>Change</LinkButton></div>
              : <PayerSearch payers={ctx.payers} onSelect={p => set({ payer_id: p.id, payer_name: null })} />}
          </Field>
        </div>
        <div className="row" style={row}>
          <Field label="Claim number" required={!v.cleared} hint={v.cleared ? 'Wiped 90 days after the appeal finished' : null} style={{ flex: '1 1 180px' }}>
            <input type="text" value={v.claim_number ?? ''} maxLength={50} autoComplete="off" disabled={!!v.cleared} onChange={e => set({ claim_number: e.target.value })} />
          </Field>
          <Field label="Denial code" hint="Example: CO-197 N290" style={{ flex: '1 1 160px' }}>
            <input type="text" value={v.denial_code ?? ''} maxLength={60} autoComplete="off" onChange={e => set({ denial_code: e.target.value })} />
          </Field>
          <Field label="Amount appealed $" required style={{ flex: '1 1 150px' }}>
            <input type="number" min="0" step="0.01" value={v.amount ?? ''} onChange={e => set({ amount: e.target.value })} />
          </Field>
        </div>
        <div className="row" style={row}>
          <Field label="Level" required style={{ flex: '1 1 180px' }}>
            <select value={v.level} onChange={e => set({ level: e.target.value })}>
              {LEVELS.map(l => <option key={l.value} value={l.value}>{l.label}</option>)}
            </select>
          </Field>
          <Field label={v.previous_id ? 'Last decision date' : 'Denial date'} required style={{ flex: '1 1 150px' }}>
            <input type="date" value={v.denial_date ?? ''} max={today()} onChange={e => set({ denial_date: e.target.value })} />
          </Field>
          <Field label="Send by" hint={hint} style={{ flex: '1 1 220px' }}>
            <input type="date" value={by} onChange={e => { setTyped(true); set({ send_by: e.target.value }); }} />
            {typed && limit?.date && limit.date !== by && <LinkButton onClick={() => { setError(''); setTyped(false); }}>Use the payer limit</LinkButton>}
          </Field>
        </div>
        {limit?.assumed && <Notice tone="warn" icon="⚠">The Payer Directory doesn’t say what this limit counts from, so the denial date is used. Please check it with the payer.</Notice>}
        {limit?.plan && <Notice tone="warn" icon="⚠">This limit is recorded for one of the payer’s plans only. Check that it fits this claim.</Notice>}

        {!item && (
          <Check checked={v.status === 'sent'} onChange={e => set(e.target.checked ? { status: 'sent' } : { status: 'to_send', sent_on: '', sent_method: '', decision_due: '' })}>It has already been sent</Check>
        )}
        {(item?.sent_on || (!item && v.status === 'sent')) && <SentFields v={v} set={set} />}
        {item && ['won', 'partial', 'lost'].includes(item.status) && <DecisionFields v={v} set={set} />}

        {people && (
          <Field label="Owner" required style={{ maxWidth: 320 }}>
            <select value={v.owner_emp_id} onChange={e => set({ owner_emp_id: e.target.value })}>
              {!people.some(p => p.emp_id === v.owner_emp_id) && <option value={v.owner_emp_id}>{names[v.owner_emp_id] ?? v.owner_emp_id}</option>}
              {people.map(p => <option key={p.emp_id} value={p.emp_id}>{p.name ?? p.emp_id}</option>)}
            </select>
          </Field>
        )}
        <Notice icon="🔒">Never enter a patient’s name, date of birth or member ID. The claim number is wiped 90 days after the appeal is finished.</Notice>
        {already.length > 0 && (
          <Notice tone="warn" icon="⚠">
            This claim already has an open appeal: {already.map(a => `${appealRef(a.id)} (${statusOf(a.status).label.toLowerCase()}, ${names[a.owner_emp_id] ?? a.owner_emp_id})`).join(', ')}.
          </Notice>
        )}
        {error && <Notice tone="bad" icon="⚠">{error}</Notice>}
      </div>
      <FormActions>
        <Button onClick={onClose} disabled={saving}>Cancel</Button>
        <Button variant="primary" onClick={save} disabled={saving}>{saving ? 'Saving…' : item ? 'Save' : already.length ? 'Add anyway' : 'Add appeal'}</Button>
      </FormActions>
    </Modal>
  );
}

/** Mark as sent, or record how it ended. step = 'send' | 'decide'. */
export function AppealStep({ item, step, user, onClose, onSaved }) {
  const [v, setV] = useState(() => (step === 'send'
    ? { ...item, status: 'sent', sent_on: today(), sent_method: '', decision_due: '' }
    : { ...item, status: '', decided_on: today(), recovered: '' }));
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const set = patch => { setError(''); setV(x => ({ ...x, ...patch })); };
  const outcomes = item.sent_on ? OUTCOMES : OUTCOMES.filter(o => o.value === 'withdrawn');
  const pick = status => set({ status, recovered: status === 'won' ? item.amount : '' });

  async function save() {
    if (!v.status) return setError('Choose how it ended.');
    setSaving(true);
    const filled = step === 'send' && !v.decision_due && v.sent_on ? { ...v, decision_due: plusDays(v.sent_on, DECISION_DAYS) } : v;
    const r = await saveAppeal(filled, item, user);
    setSaving(false);
    if (r.error) return setError(r.error);
    onSaved(r.row);
  }

  return (
    <Modal title={`${step === 'send' ? 'Mark as sent' : 'How did it end?'} · ${appealRef(item.id)}`} onClose={saving ? () => {} : onClose}>
      <div style={{ display: 'grid', gap: 12, gridTemplateColumns: 'minmax(0, 1fr)' }}>
        {step === 'send' ? <SentFields v={v.decision_due ? v : { ...v, decision_due: '' }} set={set} /> : (
          <>
            <div className="row" style={{ gap: 8, flexWrap: 'wrap' }} role="group" aria-label="Outcome">
              {outcomes.map(o => <Button key={o.value} size="sm" active={v.status === o.value} aria-pressed={v.status === o.value} onClick={() => pick(o.value)}>{o.label}</Button>)}
            </div>
            {v.status && v.status !== 'withdrawn' && <DecisionFields v={v} set={set} />}
            {v.status === 'withdrawn' && <p className="text-sm text-muted">Withdrawn appeals don’t count as won or lost.</p>}
          </>
        )}
        {error && <Notice tone="bad" icon="⚠">{error}</Notice>}
      </div>
      <FormActions>
        <Button onClick={onClose} disabled={saving}>Cancel</Button>
        <Button variant="primary" onClick={save} disabled={saving || (step === 'decide' && isFinished(item))}>{saving ? 'Saving…' : 'Save'}</Button>
      </FormActions>
    </Modal>
  );
}
