import { useState } from 'react';
import { CODE_SETS, setOf, displayRef, saveRefCode } from '../../lib/refCodes';
import Modal from '../../components/shared/Modal';

/** Add / edit one reference code (roadmap 6.3). */
export function RefCodeModal({ row, user, onClose, onSaved }) {
  const [v, setV] = useState({
    code_set: row?.code_set ?? 'revenue', code: row ? displayRef(row.code_set, row.code) : '', description: row?.description ?? '',
    notes: row?.notes ?? '', list_year: row?.list_year ? String(row.list_year) : '',
  });
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const set = patch => { setV(x => ({ ...x, ...patch })); setError(''); };

  async function save() {
    if (!v.code.trim()) return setError('Please enter the code.');
    if (!v.description.trim()) return setError('Please enter the description.');
    setSaving(true);
    const result = await saveRefCode(row, {
      code_set: v.code_set, code: v.code, description: v.description.trim(), notes: v.notes.trim() || null,
      list_year: parseInt(v.list_year, 10) || null,
    }, user);
    setSaving(false);
    if (result.error) return setError(result.error);
    onSaved();
  }

  return (
    <Modal title={row ? `Edit ${setOf(row.code_set).label} ${displayRef(row.code_set, row.code)}` : 'Add a code'} onClose={onClose}>
      <div style={{ display: 'flex', flexDirection: 'column' }}>
        <div className="row" style={{ gap: 8, flexWrap: 'wrap' }}>
          <div className="field" style={{ flex: '1 1 160px' }}><label>List</label>
            <select value={v.code_set} disabled={!!row} onChange={e => set({ code_set: e.target.value })}>
              {CODE_SETS.map(s => <option key={s.value} value={s.value}>{s.long}</option>)}
            </select>
          </div>
          <div className="field" style={{ flex: '1 1 120px' }}><label>Code *</label>
            <input type="text" value={v.code} onChange={e => set({ code: e.target.value })} placeholder="e.g. 0551, I50.9" />
          </div>
          <div className="field" style={{ flex: '0 1 100px' }}><label>List year</label>
            <input type="number" value={v.list_year} onChange={e => set({ list_year: e.target.value })} placeholder="2027" />
          </div>
        </div>
        <div className="field"><label>Description *</label>
          <textarea rows={2} value={v.description} onChange={e => set({ description: e.target.value })} />
        </div>
        <div className="field"><label>Notes</label>
          <input type="text" value={v.notes} onChange={e => set({ notes: e.target.value })} placeholder="Optional, e.g. how our clients use it" />
        </div>
        {error && <p className="text-sm" style={{ color: 'var(--danger)' }}>{error}</p>}
        <div className="form-actions">
          <button className="btn-sm" onClick={onClose}>Cancel</button>
          <button className="btn-primary" onClick={save} disabled={saving}>{saving ? 'Saving…' : row ? 'Save Changes' : 'Add'}</button>
        </div>
      </div>
    </Modal>
  );
}
