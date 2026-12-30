import { useState } from 'react';
import { fmtUS } from '../../lib/deadlines';
import { today } from '../../lib/helpers';
import { AUTH_SERVICES, AUTH_METHODS } from '../../lib/payerOptions';
import { saveAuth } from '../../lib/authTracker';
import {
  KINDS, END_REASONS, DECISION_WORKDAYS, RENEW_DAYS, SPARE_DAYS, authRef, ruleFor, decisionDue, usualEnd, renewBy, isActive, statusOf,
} from '../../lib/authTrackerCore';
import PayerSearch from '../../components/shared/PayerSearch';
import { Modal, Field, Notice, Button, LinkButton, FormActions } from '../../components/ui';

const row = { gap: 12, flexWrap: 'wrap', alignItems: 'flex-start' };
const grid = { display: 'grid', gap: 12, gridTemplateColumns: 'minmax(0, 1fr)' };
const wide = { flex: '1 1 170px' };

function DateField({ label, value, onChange, max, hint, required, disabled }) {
  return (
    <Field label={label} required={required} hint={hint} style={wide}>
      <input type="date" value={value ?? ''} max={max} disabled={disabled} onChange={e => onChange(e.target.value)} />
    </Field>
  );
}
function CountField({ label, value, onChange, hint, min = 1, required }) {
  return (
    <Field label={label} required={required} hint={hint} style={wide}>
      <input type="number" min={min} max="9999" step="1" value={value ?? ''} onChange={e => onChange(e.target.value)} />
    </Field>
  );
}

function SentFields({ v, set, rule, optional }) {
  const [touched, setTouched] = useState(!!v.decision_due && v.decision_due !== decisionDue(rule, v.sent_on));   // the person's own date
  const days = rule?.turnaround_days > 0 ? rule.turnaround_days : null;
  return (
    <div className="row" style={row}>
      <DateField label="Sent on" required={!optional} hint={optional ? 'Leave empty if you don’t know' : null} max={today()} value={v.sent_on} onChange={d => set({ sent_on: d, ...(touched ? {} : { decision_due: decisionDue(rule, d) }) })} />
      <Field label="Sent by" required={!optional || !!v.sent_on} style={wide}>
        <select value={v.sent_method ?? ''} onChange={e => set({ sent_method: e.target.value })}>
          <option value="">— Choose —</option>
          {AUTH_METHODS.map(m => <option key={m.value} value={m.value}>{m.label}</option>)}
        </select>
      </Field>
      <DateField label="Decision expected" required={!optional || !!v.sent_on} value={v.decision_due} onChange={d => { setTouched(true); set({ decision_due: d }); }}
        hint={days ? `Payer rule: ${days} working day${days === 1 ? '' : 's'}` : `No payer rule, so ${DECISION_WORKDAYS} working days. Change it if you know better.`} />
    </div>
  );
}

/** What the payer approved. The usual end date and the renewal date follow the payer's rule until someone types their own. */
function ApprovedFields({ v, set, rule }) {
  const [ownEnd, setOwnEnd] = useState(!!v.ends_on && v.ends_on !== usualEnd(rule, v.starts_on));
  const [ownRenew, setOwnRenew] = useState(!!v.renew_by && v.renew_by !== renewBy(rule, v.starts_on, v.ends_on));
  const dates = (starts, ends) => set({ starts_on: starts, ends_on: ends, ...(ownRenew ? {} : { renew_by: renewBy(rule, starts, ends) }) });
  return (
    <>
      <div className="row" style={row}>
        <Field label="Authorization number" required={!v.cleared} hint={v.cleared ? 'Wiped 90 days after it finished' : 'Or the payer’s reference number'} style={wide}>
          <input type="text" value={v.auth_number ?? ''} maxLength={50} autoComplete="off" disabled={!!v.cleared} onChange={e => set({ auth_number: e.target.value })} />
        </Field>
        <CountField label="Visits approved" value={v.visits_approved} onChange={n => set({ visits_approved: n })} hint={`${v.visits_requested ? `Asked for: ${v.visits_requested}. ` : ''}Empty = no visit limit`} />
      </div>
      {!v.cleared && (
        <div className="row" style={row}>
          <DateField label="Starts on" required value={v.starts_on} onChange={d => dates(d, ownEnd ? v.ends_on : usualEnd(rule, d))} />
          <DateField label="Ends on" required value={v.ends_on} onChange={d => { setOwnEnd(true); dates(v.starts_on, d); }}
            hint={rule?.valid_days > 0 ? `Payer rule: valid for ${rule.valid_days} days. Check the approval.` : 'From the approval'} />
          <DateField label="Renew by" value={v.renew_by} onChange={d => { setOwnRenew(true); set({ renew_by: d }); }}
            hint={rule?.turnaround_days > 0 ? `The payer’s decision time (${rule.turnaround_days} working days) plus ${SPARE_DAYS} spare days before the end` : `${RENEW_DAYS} days before the end`} />
        </div>
      )}
    </>
  );
}

/** Add or edit an authorization, or start a renewal (start = renewalFrom(...)). people = who it can be given to (null = can't assign). */
export default function AuthEditor({ item, start, ctx, rules, people, names, user, onClose, onSaved }) {
  const [v, setV] = useState(() => ({
    client_id: '', payer_id: null, service: '', kind: 'new', auth_number: '', visits_requested: '', visits_approved: '', visits_used: 0, starts_on: '', ends_on: '', renew_by: '',
    status: 'to_send', owner_emp_id: user.emp_id, ...start, ...item,
  }));
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const set = patch => { setError(''); setV(x => ({ ...x, ...patch })); };
  const rule = ruleFor(rules, v.payer_id, v.service);
  const payer = ctx.payers.find(p => p.id === v.payer_id);
  const approved = isActive(v) || v.status === 'ended';
  const clients = ctx.clients.some(c => c.id === v.client_id) || !v.client_id ? ctx.clients : [...ctx.clients, ...(ctx.allClients ?? []).filter(c => c.id === v.client_id)];

  // Where a new one is now, and which payer / service it is for, decide the dates that are filled in
  function stage(to) {
    if (to === 'to_send') return set({ status: to, sent_on: '', sent_method: '', decision_due: '', decided_on: '' });
    if (to === 'sent') return set({ status: to, decided_on: '' });
    const ends = v.ends_on || usualEnd(rule, v.starts_on);
    set({ status: to, ends_on: ends, renew_by: v.renew_by || renewBy(rule, v.starts_on, ends) });
  }
  function about(patch) {
    const next = { ...v, ...patch };
    if (item || !next.payer_id || !next.service) return set(patch);
    const r = ruleFor(rules, next.payer_id, next.service);
    set({ ...patch, ...(v.sent_on ? { decision_due: decisionDue(r, v.sent_on) } : {}), ...(approved && v.ends_on ? { renew_by: renewBy(r, v.starts_on, v.ends_on) } : {}) });
  }

  async function save() {
    setSaving(true);
    const r = await saveAuth(v, item ?? null, user);
    setSaving(false);
    if (r.error) return setError(r.error);
    onSaved(r.row);
  }

  return (
    <Modal title={item ? `Edit ${authRef(item.id)}` : start?.previous_id ? `Renew ${authRef(start.previous_id)}` : start ? 'Track this authorization' : 'Add an authorization'} onClose={saving ? () => {} : onClose} wide>
      <div style={grid}>
        <div className="row" style={row}>
          <Field label="Client" required style={{ flex: '1 1 220px' }}>
            <select value={v.client_id ?? ''} onChange={e => set({ client_id: e.target.value ? Number(e.target.value) : '' })}>
              <option value="">— Choose —</option>
              {clients.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
          </Field>
          <Field label="Payer" required hint={v.payer_id ? null : 'Not listed? It needs to be added to the Payer Directory first.'} style={{ flex: '1 1 260px' }}>
            {v.payer_id
              ? <div className="row" style={{ gap: 8, alignItems: 'center', minHeight: 40 }}><b>{payer?.name ?? 'Payer'}</b><LinkButton onClick={() => set({ payer_id: null })}>Change</LinkButton></div>
              : <PayerSearch payers={ctx.payers} onSelect={p => about({ payer_id: p.id })} />}
          </Field>
        </div>
        <div className="row" style={row}>
          <Field label="Service" required style={{ flex: '1 1 220px' }}>
            <select value={v.service} onChange={e => about({ service: e.target.value })}>
              <option value="">— Choose —</option>
              {AUTH_SERVICES.map(s => <option key={s.value} value={s.value}>{s.label}</option>)}
            </select>
          </Field>
          <Field label="New or renewal" required style={wide}>
            <select value={v.kind} onChange={e => set({ kind: e.target.value })}>
              {KINDS.map(k => <option key={k.value} value={k.value}>{k.label}</option>)}
            </select>
          </Field>
          <CountField label="Visits asked for" value={v.visits_requested} onChange={n => set({ visits_requested: n })} hint="Leave empty if not by visit" />
        </div>
        {rule?.auth_required === 'no' && <Notice tone="info">The Payer Directory says this payer needs no authorization for this service. Please check before you send it.</Notice>}
        {rule?.auth_required === 'after_visits' && rule.visits_threshold > 0 && <Notice tone="info">The Payer Directory says an authorization is needed after {rule.visits_threshold} visits.</Notice>}
        {rule?.plan && <Notice tone="warn" icon="⚠">The payer’s rule used here is recorded for one of its plans only. Check that it fits this patient.</Notice>}

        {!approved && !v.cleared && (
          <div className="row" style={row}>
            <DateField label="Start date asked for" required value={v.starts_on} onChange={d => set({ starts_on: d })} />
            <DateField label="End date asked for" value={v.ends_on} onChange={d => set({ ends_on: d })} hint="If you asked for one" />
            <Field label="Payer reference number" hint="If the payer gave you one" style={wide}>
              <input type="text" value={v.auth_number ?? ''} maxLength={50} autoComplete="off" onChange={e => set({ auth_number: e.target.value })} />
            </Field>
          </div>
        )}

        {!item && (
          <Field label="Where is it now?" required>
            <div className="row" style={{ gap: 8, flexWrap: 'wrap' }} role="group" aria-label="Where is it now?">
              {[['to_send', 'Not sent yet'], ['sent', 'Sent, waiting'], ['approved', 'Already approved'], ['partial', 'Partly approved']].map(([s, label]) => (
                <Button key={s} size="sm" active={v.status === s} aria-pressed={v.status === s} onClick={() => stage(s)}>{label}</Button>
              ))}
            </div>
          </Field>
        )}
        {(v.status !== 'to_send' && (!item || item.sent_on)) && <SentFields v={v} set={set} rule={rule} optional={!item && approved} />}
        {(approved || v.status === 'denied') && (
          <div className="row" style={row}>
            <DateField label="Decision date" required={!!v.sent_on} max={today()} value={v.decided_on} onChange={d => set({ decided_on: d })} />
            {approved && item && <CountField label="Visits used" min={0} value={v.visits_used} onChange={n => set({ visits_used: n, used_on: today() })} />}
          </div>
        )}
        {approved && <ApprovedFields v={v} set={set} rule={rule} />}
        {approved && !item && <CountField label="Visits used so far" min={0} value={v.visits_used} onChange={n => set({ visits_used: n, used_on: today() })} />}
        {item?.status === 'ended' && <EndReasons value={v.end_reason} onPick={r => set({ end_reason: r })} />}

        {people && (
          <Field label="Owner" required style={{ maxWidth: 320 }}>
            <select value={v.owner_emp_id} onChange={e => set({ owner_emp_id: e.target.value })}>
              {!people.some(p => p.emp_id === v.owner_emp_id) && <option value={v.owner_emp_id}>{names[v.owner_emp_id] ?? v.owner_emp_id}</option>}
              {people.map(p => <option key={p.emp_id} value={p.emp_id}>{p.name ?? p.emp_id}</option>)}
            </select>
          </Field>
        )}
        <Notice icon="🔒">Never enter a patient’s name, date of birth, member ID or chart number. After saving, note the AU number in the client’s system so you can find the patient. The authorization number and its dates are wiped 90 days after it is finished.</Notice>
        {error && <Notice tone="bad" icon="⚠">{error}</Notice>}
      </div>
      <FormActions>
        <Button onClick={onClose} disabled={saving}>Cancel</Button>
        <Button variant="primary" onClick={save} disabled={saving}>{saving ? 'Saving…' : item ? 'Save' : start?.previous_id ? 'Add renewal' : 'Add authorization'}</Button>
      </FormActions>
    </Modal>
  );
}

function EndReasons({ value, onPick }) {
  return (
    <div className="row" style={{ gap: 8, flexWrap: 'wrap' }} role="group" aria-label="How did it end?">
      {END_REASONS.map(r => <Button key={r.value} size="sm" active={value === r.value} aria-pressed={value === r.value} onClick={() => onPick(r.value)}>{r.label}</Button>)}
    </div>
  );
}

const TITLES = { send: 'Mark as sent', decide: 'What did the payer decide?', visits: 'Visits used', finish: 'How did it end?' };

/** One step: mark sent, record the decision (or withdraw), update visits used, or finish it. renewed = it has a live renewal. */
export function AuthStep({ item, step, rules, renewed, user, onClose, onSaved }) {
  const rule = ruleFor(rules, item.payer_id, item.service);
  const [v, setV] = useState(() => (step === 'send' ? { ...item, status: 'sent', sent_on: today(), sent_method: '', decision_due: decisionDue(rule, today()) }
    : step === 'decide' ? { ...item, status: item.sent_on ? '' : 'withdrawn', decided_on: today() }
      : step === 'finish' ? { ...item, status: 'ended', end_reason: renewed ? 'renewed' : item.no_renewal ? 'care_finished' : '' } : { ...item }));
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const set = patch => { setError(''); setV(x => ({ ...x, ...patch })); };
  const outcomes = item.sent_on ? ['approved', 'partial', 'denied', 'withdrawn'] : ['withdrawn'];

  // Approved: start from what was asked for, and the payer's usual end date
  function pick(status) {
    if (!['approved', 'partial'].includes(status)) return set({ status });
    const ends = v.ends_on || usualEnd(rule, v.starts_on);
    set({ status, ends_on: ends, renew_by: v.renew_by || renewBy(rule, v.starts_on, ends), visits_approved: status === 'partial' ? '' : v.visits_approved || item.visits_requested || '' });
  }

  async function save() {
    if (!v.status) return setError('Choose what the payer decided.');
    setSaving(true);
    const r = await saveAuth(v, item, user);
    setSaving(false);
    if (r.error) return setError(r.error);
    onSaved(r.row);
  }

  return (
    <Modal title={`${step === 'decide' && !item.sent_on ? 'Withdraw' : TITLES[step]} · ${authRef(item.id)}`} onClose={saving ? () => {} : onClose} wide={step === 'decide'}>
      <div style={grid}>
        {step === 'send' && <SentFields v={v} set={set} rule={rule} />}
        {step === 'decide' && (
          <>
            {item.sent_on && (
              <div className="row" style={{ gap: 8, flexWrap: 'wrap' }} role="group" aria-label="Decision">
                {outcomes.map(o => <Button key={o} size="sm" active={v.status === o} aria-pressed={v.status === o} onClick={() => pick(o)}>{statusOf(o).label}</Button>)}
              </div>
            )}
            {['approved', 'partial', 'denied'].includes(v.status) && <div className="row" style={row}><DateField label="Decision date" required max={today()} value={v.decided_on} onChange={d => set({ decided_on: d })} /></div>}
            {isActive(v) && <ApprovedFields key={v.status} v={v} set={set} rule={rule} />}
            {v.status === 'withdrawn' && <p className="text-sm text-muted">Withdrawn authorizations don’t count as approved or denied.</p>}
          </>
        )}
        {step === 'visits' && (
          <CountField label="Visits used so far" required min={0} value={v.visits_used} onChange={n => set({ visits_used: n, used_on: today() })}
            hint={`${item.visits_approved ? `Approved: ${item.visits_approved}. ` : 'No visit limit. '}The total so far, not only the new ones.${item.used_on ? ` Last updated ${fmtUS(item.used_on)}.` : ''}`} />
        )}
        {step === 'finish' && (
          <>
            <EndReasons value={v.end_reason} onPick={r => set({ end_reason: r })} />
            {item.ends_on > today() && <Notice tone="info">It is still valid until {fmtUS(item.ends_on)}. Finish it only when no more visits will be made on it.</Notice>}
          </>
        )}
        {error && <Notice tone="bad" icon="⚠">{error}</Notice>}
      </div>
      <FormActions>
        <Button onClick={onClose} disabled={saving}>Cancel</Button>
        <Button variant="primary" onClick={save} disabled={saving}>{saving ? 'Saving…' : step === 'decide' && !item.sent_on ? 'Withdraw' : 'Save'}</Button>
      </FormActions>
    </Modal>
  );
}
