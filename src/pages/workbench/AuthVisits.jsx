import { useState } from 'react';
import { fmtUS } from '../../lib/deadlines';
import { today } from '../../lib/helpers';
import { saveAuth } from '../../lib/authTracker';
import { VISITS_WARN, authRef } from '../../lib/authTrackerCore';
import CopyButton from '../../components/shared/CopyButton';
import { Modal, Table, Badge, Notice, Button, FormActions } from '../../components/ui';

/** Update “visits used” on many active authorizations at once (roadmap 11.6 Stage 2). Only the changed ones are saved. */
export default function AuthVisits({ items, clientName, payerName, user, onClose, onSaved }) {
  const [typed, setTyped] = useState({});                // id → what was typed
  const [failed, setFailed] = useState({});              // id → why it wasn't saved
  const [saved, setSaved] = useState([]);
  const [busy, setBusy] = useState(false);
  const good = v => /^\d{1,4}$/.test(v);
  const left = items.filter(a => !saved.includes(a.id));
  const changed = left.filter(a => typed[a.id] != null && typed[a.id] !== '' && typed[a.id] !== String(a.visits_used));
  const wrong = changed.some(a => !good(typed[a.id]));

  async function save() {
    setBusy(true);
    const bad = {}, ok = [];
    for (let i = 0; i < changed.length; i += 5) {
      await Promise.all(changed.slice(i, i + 5).map(async a => {
        const r = await saveAuth({ ...a, visits_used: Number(typed[a.id]), used_on: today() }, a, user);
        if (r.error) bad[a.id] = r.error; else ok.push(a.id);
      }));
    }
    setBusy(false);
    if (!ok.length || Object.keys(bad).length) { setSaved(s => [...s, ...ok]); setFailed(bad); return; }
    onSaved(saved.length + ok.length);
  }
  const close = () => (saved.length ? onSaved(saved.length) : onClose());

  const warning = a => {
    const v = typed[a.id];
    if (v == null || v === '') return null;
    if (!good(v)) return <Badge tone="bad">Whole number</Badge>;
    if (a.visits_approved && Number(v) > a.visits_approved) return <Badge tone="bad">More than approved</Badge>;
    if (a.visits_approved && Number(v) >= a.visits_approved * VISITS_WARN) return <Badge tone="warn">{Number(v) === a.visits_approved ? 'All used' : 'Almost used up'}</Badge>;
    return Number(v) < a.visits_used ? <Badge tone="warn">Lower than before</Badge> : null;
  };

  return (
    <Modal title="Update visits used" onClose={busy ? () => {} : close} wide>
      <p className="text-sm" style={{ marginTop: 0 }}>Type the total used so far, not only the new visits. Rows you leave empty stay as they are.</p>
      {Object.keys(failed).length > 0 && <Notice tone="bad" icon="⚠">{saved.length} saved. {Object.keys(failed).length} not saved: {Object.entries(failed).map(([id, why]) => `${authRef(id)}: ${why}`).join(' ')}</Notice>}
      <Table dense maxHeight={420}>
        <thead><tr><th>Authorization</th><th>Client / payer</th><th>Used now</th><th>New total</th></tr></thead>
        <tbody>
          {left.map(a => (
            <tr key={a.id}>
              <td style={{ whiteSpace: 'nowrap' }}><b>{authRef(a.id)}</b> <CopyButton value={authRef(a.id)} />{a.auth_number && <div className="text-sm text-muted">{a.auth_number}</div>}</td>
              <td style={{ minWidth: 140 }}>{clientName(a.client_id)}<div className="text-sm text-muted">{payerName(a)}</div></td>
              <td style={{ whiteSpace: 'nowrap' }}>{a.visits_used} of {a.visits_approved ?? 'no limit'}{a.used_on && <div className="text-sm text-muted">as of {fmtUS(a.used_on)}</div>}</td>
              <td>
                <input type="text" inputMode="numeric" maxLength={4} aria-label={`Visits used for ${authRef(a.id)}`} value={typed[a.id] ?? ''} disabled={busy} style={{ width: 80 }}
                  onChange={e => { const v = e.target.value.trim(); setTyped(t => ({ ...t, [a.id]: v })); }} /> {warning(a)}
              </td>
            </tr>
          ))}
        </tbody>
      </Table>
      <FormActions>
        <Button onClick={close} disabled={busy}>{saved.length ? 'Close' : 'Cancel'}</Button>
        <Button variant="primary" onClick={save} disabled={busy || !changed.length || wrong}>{busy ? 'Saving…' : `Save ${changed.length || ''} change${changed.length === 1 ? '' : 's'}`}</Button>
      </FormActions>
    </Modal>
  );
}
