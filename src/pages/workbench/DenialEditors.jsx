import { useState } from 'react';
import {
  CODE_TYPES, CATEGORIES, typeOf, saveCode,
  missingStarterCodes, addStarterCodes,
} from '../../lib/denials';
import { Modal, Card, Field, Check, FormActions, Button, Notice } from '../../components/ui';

/** Add / edit one denial code (roadmap 4.1). */
export function DenialCodeModal({ codes, row, presetCode, user, onClose, onSaved }) {
  const [v, setV] = useState(() => ({
    code_type: row?.code_type ?? presetCode?.type ?? 'carc',
    code: row?.code ?? presetCode?.code ?? '',
    plain_reason: row?.plain_reason ?? '',
    category: row?.category ?? '',
    official_text: row?.official_text ?? '',
    notes: row?.notes ?? '',
    stopped_on: row?.stopped_on ?? '',
  }));
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const set = patch => { setV(x => ({ ...x, ...patch })); setError(''); };

  async function save() {
    if (!v.code.trim()) return setError('Please enter the code.');
    if (!v.plain_reason.trim()) return setError('Please write the plain-English reason.');
    setSaving(true);
    const result = await saveCode(codes, row, {
      code_type: v.code_type, code: v.code, plain_reason: v.plain_reason.trim(), category: v.category || null,
      official_text: v.official_text.trim() || null, notes: v.notes.trim() || null, stopped_on: v.stopped_on || null,
    }, user);
    setSaving(false);
    if (result.error) return setError(result.error);
    onSaved(result);
  }

  return (
    <Modal title={row ? `Edit ${typeOf(row.code_type).label} ${row.code}` : 'Add denial code'} onClose={onClose} wide>
      <div>
        <div className="ui-grid2" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))' }}>
          <Field label="Type">
            <select value={v.code_type} onChange={e => set({ code_type: e.target.value })}>
              {CODE_TYPES.map(t => <option key={t.value} value={t.value}>{t.label} — {t.long}</option>)}
            </select>
          </Field>
          <Field label="Code" required>
            <input type="text" value={v.code} placeholder="e.g. 16, N290, CO" onChange={e => set({ code: e.target.value })} />
          </Field>
          <Field label="Category">
            <select value={v.category} onChange={e => set({ category: e.target.value })}>
              <option value="">— Choose —</option>
              {CATEGORIES.map(c => <option key={c} value={c}>{c}</option>)}
            </select>
          </Field>
        </div>
        <Field label="Plain-English reason" required>
          <textarea rows={3} value={v.plain_reason} onChange={e => set({ plain_reason: e.target.value })}
            placeholder="What it means for the AR caller, in simple words, and what to check first" />
        </Field>
        <Field label="Official description (X12)">
          <textarea rows={2} value={v.official_text} onChange={e => set({ official_text: e.target.value })}
            placeholder="Usually filled by importing the official list" />
        </Field>
        <div className="ui-grid2" style={{ gridTemplateColumns: 'minmax(0, 2fr) minmax(150px, 1fr)' }}>
          <Field label="Notes">
            <input type="text" value={v.notes} onChange={e => set({ notes: e.target.value })} placeholder="Optional" />
          </Field>
          <Field label="No longer used after">
            <input type="date" value={v.stopped_on} onChange={e => set({ stopped_on: e.target.value })} />
          </Field>
        </div>
        <p className="ui-muted" style={{ margin: '0 0 var(--ui-s3)' }}>🔒 No patient information here.</p>
        {error && <Notice tone="bad">{error}</Notice>}
        <FormActions>
          <Button onClick={onClose}>Cancel</Button>
          <Button variant="primary" onClick={save} disabled={saving}>{saving ? 'Saving…' : row ? 'Save Changes' : 'Add'}</Button>
        </FormActions>
      </div>
    </Modal>
  );
}

/** "Add starter codes": common denial codes with our own plain-English reasons, to be verified (roadmap 4.1). */
export function DenialStarterModal({ codes, user, onClose, onSaved }) {
  const missing = missingStarterCodes(codes);
  const [picked, setPicked] = useState(() => new Set(missing.map(s => `${s.t}|${s.c}`)));
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const toggle = key => setPicked(s => {
    const n = new Set(s);
    if (n.has(key)) n.delete(key); else n.add(key);
    return n;
  });

  async function save() {
    const chosen = missing.filter(s => picked.has(`${s.t}|${s.c}`));
    if (!chosen.length) return setError('Tick at least one.');
    setSaving(true);
    const added = await addStarterCodes(chosen, user);
    setSaving(false);
    if (!added) return setError('Could not add them. Please try again.');
    onSaved();
  }

  return (
    <Modal title="Add starter denial codes" onClose={onClose} wide>
      <div className="ui-stack">
        <p className="ui-muted" style={{ margin: 0 }}>
          Common home health, hospice and AR denial codes with plain-English reasons written for our teams.
          They show <b>“Starter – please verify”</b> until someone checks each one and clicks ✓ Verified.
        </p>
        <Card variant="soft" style={{ maxHeight: 380, overflowY: 'auto', padding: 'var(--ui-s3)' }}>
          {CODE_TYPES.map(t => {
            const list = missing.filter(s => s.t === t.value);
            if (!list.length) return null;
            return (
              <div key={t.value} style={{ marginBottom: 'var(--ui-s2)' }}>
                <div className="ui-letter" style={{ marginTop: 0 }}>{t.label} — {t.long}</div>
                {list.map(s => {
                  const key = `${s.t}|${s.c}`;
                  return (
                    <Check key={key} checked={picked.has(key)} onChange={() => { toggle(key); setError(''); }} className="ui-small" >
                      <b>{s.c}</b> · <span className="ui-text-muted">{s.cat}</span><br />{s.r}
                    </Check>
                  );
                })}
              </div>
            );
          })}
        </Card>
        {error && <Notice tone="bad">{error}</Notice>}
        <FormActions>
          <Button onClick={onClose}>Cancel</Button>
          <Button variant="primary" onClick={save} disabled={saving || !picked.size}>{saving ? 'Adding…' : `Add ${picked.size} codes`}</Button>
        </FormActions>
      </div>
    </Modal>
  );
}
