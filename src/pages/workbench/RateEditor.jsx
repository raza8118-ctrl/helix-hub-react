import { useState } from 'react';
import { RATE_TYPES, ALL_CODE, cleanRate, rateProblem, planRate, editProblem } from '../../lib/payerRatesCore';
import { saveRate } from '../../lib/payerRates';
import PayerSearch from '../../components/shared/PayerSearch';
import { Modal, Field, Check, Notice, Button, LinkButton, FormActions } from '../../components/ui';

const row = { gap: 12, flexWrap: 'wrap', alignItems: 'flex-start' };

/** Add a contract rate, or change one (roadmap 11.4). start = values to begin with (e.g. a new rate for the same service). */
export default function RateEditor({ item, start, rates, plans, ctx, user, onClose, onSaved }) {
  const [v, setV] = useState(() => {
    const b = { client_id: '', payer_id: null, plan_id: '', code: '', modifier: '', rate_type: 'visit', amount: '', lesser_of: false, starts_on: '', ends_on: '', notes: '', ...start, ...item };
    return { ...b, plan_id: b.plan_id ?? '', ends_on: b.ends_on ?? '', notes: b.notes ?? '', amount: b.amount === '' ? '' : String(Number(b.amount)) };
  });
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const set = patch => { setError(''); setV(x => ({ ...x, ...patch })); };
  const all = v.code === ALL_CODE;
  const payer = ctx.payers.find(p => p.id === v.payer_id);
  const payerPlans = plans.filter(p => p.payer_id === v.payer_id && (p.active !== false || p.id === v.plan_id));
  const clients = item && !ctx.clients.some(c => c.id === item.client_id) ? [...ctx.clients, ...ctx.allClients.filter(c => c.id === item.client_id)] : ctx.clients;

  // What saving will do, shown before it is saved
  const clean = cleanRate(v);
  const ready = !rateProblem(clean);
  const plan = ready && !item ? planRate(rates, clean) : null;
  const warn = plan?.problem ?? (ready && item ? editProblem(rates, clean, item.id) : '');

  async function save() {
    const problem = rateProblem(clean);
    if (problem) return setError(problem);
    setSaving(true);
    const r = await saveRate(v, item ?? null, user);
    setSaving(false);
    if (r.error) return setError(r.error);
    onSaved(r.row);
  }

  return (
    <Modal title={item ? 'Edit rate' : 'Add a rate'} onClose={saving ? () => {} : onClose} wide>
      <div style={{ display: 'grid', gap: 12, gridTemplateColumns: 'minmax(0, 1fr)' }}>
        <div className="row" style={row}>
          <Field label="Client" required style={{ flex: '1 1 220px' }}>
            <select value={v.client_id ?? ''} onChange={e => set({ client_id: e.target.value ? Number(e.target.value) : '' })}>
              <option value="">— Choose —</option>
              {clients.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
          </Field>
          <Field label="Payer" required hint={v.payer_id ? null : 'Not listed? It needs to be added to the Payer Directory first.'} style={{ flex: '1 1 260px' }}>
            {v.payer_id
              ? <div className="row" style={{ gap: 8, alignItems: 'center', minHeight: 40 }}><b>{payer?.name ?? 'Payer'}</b><LinkButton onClick={() => set({ payer_id: null, plan_id: '' })}>Change</LinkButton></div>
              : <PayerSearch payers={ctx.payers} onSelect={p => set({ payer_id: p.id, plan_id: '' })} />}
          </Field>
          {payerPlans.length > 0 && (
            <Field label="Plan" style={{ flex: '1 1 200px' }}>
              <select value={v.plan_id ?? ''} onChange={e => set({ plan_id: e.target.value ? Number(e.target.value) : '' })}>
                <option value="">All plans</option>
                {payerPlans.map(p => <option key={p.id} value={p.id}>{p.plan_name}</option>)}
              </select>
            </Field>
          )}
        </div>
        <div className="row" style={row}>
          <Field label="Service code" required hint={all ? 'Every service without its own rate' : 'Procedure code (G0299) or revenue code (0421)'} style={{ flex: '1 1 180px' }}>
            <input type="text" value={all ? 'All other services' : v.code} maxLength={10} disabled={all} autoComplete="off" onChange={e => set({ code: e.target.value })} />
          </Field>
          <Field label="Modifier" hint="Leave empty for any" style={{ flex: '1 1 130px' }}>
            <input type="text" value={v.modifier} maxLength={12} disabled={all} autoComplete="off" onChange={e => set({ modifier: e.target.value })} />
          </Field>
          <Field label="How it is paid" required style={{ flex: '1 1 150px' }}>
            <select value={v.rate_type} disabled={all} onChange={e => set({ rate_type: e.target.value })}>
              {RATE_TYPES.map(t => <option key={t.value} value={t.value}>{t.label}</option>)}
            </select>
          </Field>
          <Field label={v.rate_type === 'percent' ? 'Percent' : 'Rate $'} required style={{ flex: '1 1 130px' }}>
            <input type="text" inputMode="decimal" value={v.amount} autoComplete="off" onChange={e => set({ amount: e.target.value })} />
          </Field>
        </div>
        <Check checked={all} onChange={e => set(e.target.checked ? { code: ALL_CODE, modifier: '', rate_type: 'percent' } : { code: '' })}>For all other services (a contract that pays a percent of everything billed)</Check>
        {v.rate_type !== 'percent' && <Check checked={!!v.lesser_of} onChange={e => set({ lesser_of: e.target.checked })}>The payer pays the billed amount if it is lower than this rate</Check>}
        <div className="row" style={row}>
          <Field label="Starts on" required style={{ flex: '1 1 150px' }}><input type="date" value={v.starts_on} onChange={e => set({ starts_on: e.target.value })} /></Field>
          <Field label="Ends on" hint="Leave empty if it is still running" style={{ flex: '1 1 150px' }}><input type="date" value={v.ends_on} onChange={e => set({ ends_on: e.target.value })} /></Field>
        </div>
        <Field label="Notes" hint="Contract details only. Never enter patient details.">
          <textarea rows={2} maxLength={500} value={v.notes} onChange={e => set({ notes: e.target.value })} />
        </Field>
        {plan?.notes?.length > 0 && <Notice icon="ℹ">{plan.notes.join(' ')}</Notice>}
        {(error || warn) && <Notice tone="bad" icon="⚠">{error || warn}</Notice>}
      </div>
      <FormActions>
        <Button onClick={onClose} disabled={saving}>Cancel</Button>
        <Button variant="primary" onClick={save} disabled={saving || !!warn}>{saving ? 'Saving…' : item ? 'Save' : 'Add rate'}</Button>
      </FormActions>
    </Modal>
  );
}
