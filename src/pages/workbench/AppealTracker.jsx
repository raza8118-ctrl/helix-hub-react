import { useState, useEffect, useMemo } from 'react';
import { loadStepContext } from '../../lib/denialSteps';
import { loadPeople } from '../../lib/qa';
import { fmtUS } from '../../lib/deadlines';
import { today } from '../../lib/helpers';
import { canManageAppeals, loadAppeals, clearOldAppeals, saveAppeal, setAppealActive } from '../../lib/appealTracker';
import {
  VIEWS, inView, statusOf, levelLabel, methodLabel, appealRef, isFinished, isOverdue, isSoon, nextDate, daysTo, undoStep, canGoNextLevel, nextLevel, visibleTo, teamOf, viewOf,
} from '../../lib/appealTrackerCore';
import { peekRecord, clearRecord } from '../../lib/navigate';
import AppealEditor, { AppealStep } from './AppealEditor';
import CopyButton from '../../components/shared/CopyButton';
import { confirmDialog, alertDialog } from '../../components/shared/Dialog';
import { Card, Table, Badge, Notice, Button, LinkButton, Check, EmptyState } from '../../components/ui';

const usd = n => Number(n ?? 0).toLocaleString('en-US', { style: 'currency', currency: 'USD' });
const SHOW = 100;

/**
 * ⚖️ Appeal Tracker, roadmap 11.2 Stage 1: every appeal from "to send" to won or lost. Everyone works their own; “Manage
 * appeals” holders see and assign others' (supervisors: their team). No patient details; see lib/appealTracker.js.
 */
export default function AppealTracker({ user }) {
  const manages = canManageAppeals(user);
  const [rows, setRows] = useState(undefined);            // undefined = loading, null = not set up
  const [ctx, setCtx] = useState({ clients: [], payers: [], sops: [] });
  const [people, setPeople] = useState([]);
  // Opened from a worklist claim, a follow-up or the Appeal Builder: show that appeal, in the list it is in
  const [wanted] = useState(() => peekRecord('wb_appealtrack')?.id ?? null);
  const [chosenView, setView] = useState(null);
  const [query, setQuery] = useState(() => (wanted ? appealRef(wanted) : ''));
  const [clientId, setClientId] = useState('');
  const [owner, setOwner] = useState('');
  const [showInactive, setShowInactive] = useState(false);
  const [limit, setLimit] = useState(SHOW);
  const [modal, setModal] = useState(null);               // { kind: 'add' | 'edit' | 'next' | 'send' | 'decide', item }
  const [busy, setBusy] = useState(null);
  const [done, setDone] = useState('');
  const [reloadKey, setReloadKey] = useState(0);
  const day = today();

  useEffect(() => {
    let alive = true;
    clearRecord('wb_appealtrack');
    loadStepContext().then(c => { if (alive) setCtx(c); });
    loadPeople().then(p => { if (alive) setPeople(p); });
    return () => { alive = false; };
  }, []);
  useEffect(() => {
    let alive = true;
    (async () => {
      let list = await loadAppeals(user);
      if (list && await clearOldAppeals(user)) list = await loadAppeals(user);
      if (alive) setRows(list);
    })();
    return () => { alive = false; };
  }, [user, reloadKey]);

  const names = useMemo(() => Object.fromEntries(people.map(p => [p.emp_id, p.name ?? p.emp_id])), [people]);
  const team = useMemo(() => teamOf(user, people), [user, people]);
  const seen = useMemo(() => visibleTo(rows ?? [], user, people, manages), [rows, user, people, manages]);
  const opened = wanted ? seen.find(a => a.id === wanted) : null;
  const view = chosenView ?? (opened ? viewOf(opened) : 'send');
  const clientName = id => (ctx.allClients ?? ctx.clients).find(c => c.id === id)?.name ?? 'Client';
  const payerName = a => ctx.payers.find(p => p.id === a.payer_id)?.name ?? a.payer_name ?? 'Payer';

  const q = query.trim().toLowerCase();
  const picked = seen.filter(a => (!clientId || a.client_id === Number(clientId)) && (!owner || a.owner_emp_id === owner)
    && (!q || [appealRef(a.id), a.claim_number, a.denial_code, payerName(a)].some(x => (x ?? '').toLowerCase().includes(q))));
  const live = picked.filter(a => a.active !== false);
  const inactive = picked.filter(a => a.active === false);
  const list = inView(live, view, day);
  const shown = showInactive ? inactive : list;
  const waiting = live.filter(a => ['sent', 'received'].includes(a.status));
  const owners = [...new Set(seen.map(a => a.owner_emp_id))];

  const reload = () => setReloadKey(k => k + 1);
  const saved = (row, text) => { setModal(null); setDone(text ?? `${appealRef(row.id)} saved.`); reload(); };

  async function change(a, next, text) {
    setBusy(a.id); setDone('');
    const r = await saveAppeal(next, a, user);
    setBusy(null);
    if (r.error) await alertDialog({ title: 'Not changed', tone: 'warning', message: r.error });
    else setDone(text);
    reload();
  }
  async function undo(a) {
    const back = undoStep(a);
    if (!await confirmDialog({
      title: `Undo “${statusOf(a.status).label}”?`, tone: 'warning', confirmText: 'Undo',
      message: `${appealRef(a.id)} goes back to “${statusOf(back.status).label}”.${isFinished(a) ? ' The decision date and amount won are removed.' : ' The sent details are removed.'}`,
    })) return;
    change(a, back, `${appealRef(a.id)} is back to “${statusOf(back.status).label}”.`);
  }
  async function toggle(a) {
    if (a.active !== false && !await confirmDialog({
      title: 'Added by mistake?', tone: 'warning', confirmText: 'Mark inactive',
      message: `${appealRef(a.id)} leaves the lists and stops counting. Nothing is deleted, and you can bring it back.`,
    })) return;
    if (await setAppealActive(a, a.active === false, user)) setDone(`${appealRef(a.id)} ${a.active === false ? 'is back' : 'is inactive'}.`);
    else await alertDialog({ title: 'Not changed', tone: 'warning', message: 'The appeal may have changed meanwhile, or its next level was started again. Check it, then try again.' });
    reload();
  }

  const dateCell = a => {
    if (isFinished(a)) return a.decided_on ? <>Decided {fmtUS(a.decided_on)}</> : '—';
    const d = nextDate(a);
    if (!d) return <Badge tone="warn">No send-by date</Badge>;
    const n = daysTo(day, d);
    const text = n < 0 ? `${-n} day${n === -1 ? '' : 's'} late` : n === 0 ? 'Today' : `${n} day${n === 1 ? '' : 's'} left`;
    return <>{a.status === 'to_send' ? 'Send by' : 'Decision'} {fmtUS(d)} <Badge tone={isOverdue(a, day) ? 'bad' : isSoon(a, day) ? 'warn' : 'neutral'}>{text}</Badge></>;
  };
  const child = a => seen.find(x => x.previous_id === a.id && x.active !== false);

  const actions = a => {
    if (a.active === false) return <LinkButton onClick={() => toggle(a)}>Bring back</LinkButton>;
    const next = child(a);
    return (
      <div className="row" style={{ gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
        {a.status === 'to_send' && <Button size="xs" variant="primary" disabled={busy === a.id} onClick={() => setModal({ kind: 'send', item: a })}>Mark sent</Button>}
        {a.status === 'sent' && <Button size="xs" disabled={busy === a.id} onClick={() => change(a, { ...a, status: 'received' }, `${appealRef(a.id)}: received by the payer.`)}>Payer received it</Button>}
        {['sent', 'received'].includes(a.status) && <Button size="xs" variant="primary" disabled={busy === a.id} onClick={() => setModal({ kind: 'decide', item: a })}>Record decision</Button>}
        {canGoNextLevel(a, seen) && <Button size="xs" variant="primary" onClick={() => setModal({ kind: 'next', item: a })}>Start next level</Button>}
        {next && <span className="text-sm text-muted">Next level: {appealRef(next.id)}</span>}
        <LinkButton onClick={() => setModal({ kind: 'edit', item: a })}>Edit</LinkButton>
        {a.status === 'to_send' && <LinkButton onClick={() => setModal({ kind: 'decide', item: a })}>Withdraw</LinkButton>}
        {a.status !== 'to_send' && !next && <LinkButton onClick={() => undo(a)}>Undo</LinkButton>}
        {!next && <LinkButton onClick={() => toggle(a)}>Mistake</LinkButton>}
      </div>
    );
  };

  return (
    <div className="fg-page wl-page">
      <div className="fg-bar">
        <span className="fg-date">Every appeal from “to send” to won or lost, with its deadline.</span>
        {rows && <Button variant="primary" size="sm" onClick={() => { setDone(''); setModal({ kind: 'add' }); }}>+ Add an appeal</Button>}
      </div>
      {done && <Notice tone="good" icon="✓">{done}</Notice>}

      {rows === undefined ? <p className="text-muted">Loading…</p>
        : rows === null ? <Notice tone="warn" icon="⚠">The Appeal Tracker isn’t set up yet. An admin needs to run the database update <b>20261229_appeals.sql</b> in Supabase.</Notice>
          : (
            <>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: 12, marginBottom: 12 }}>
                {[['To send', live.filter(a => a.status === 'to_send').length], ['Waiting for a decision', waiting.length],
                  ['$ waiting', usd(waiting.reduce((s, a) => s + Number(a.amount), 0))], ['Overdue', live.filter(a => isOverdue(a, day)).length]].map(([label, n]) => (
                  <div key={label} className="stat-card"><div className="stat-label">{label}</div><div className="stat-value">{n}</div></div>
                ))}
              </div>
              <div className="fg-choices wl-tabs" role="group" aria-label="Appeals">
                {VIEWS.map(x => (
                  <Button key={x.value} size="sm" active={!showInactive && view === x.value} aria-pressed={!showInactive && view === x.value}
                    onClick={() => { setView(x.value); setShowInactive(false); setLimit(SHOW); }}>{x.label} ({live.filter(a => x.has(a, day)).length})</Button>
                ))}
              </div>
              <Card title={showInactive ? 'Added by mistake' : VIEWS.find(x => x.value === view).label} icon="⚖️" subtitle={`${shown.length} appeal${shown.length === 1 ? '' : 's'} · ${usd(shown.reduce((s, a) => s + Number(a.amount), 0))} appealed`}
                actions={(
                  <>
                    <input type="search" aria-label="Search" placeholder="AP number, claim, code, payer" value={query} onChange={e => { setQuery(e.target.value); setLimit(SHOW); }} />
                    <select aria-label="Client" value={clientId} onChange={e => { setClientId(e.target.value); setLimit(SHOW); }}>
                      <option value="">All clients</option>
                      {ctx.clients.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
                    </select>
                    {manages && (
                      <select aria-label="Owner" value={owner} onChange={e => { setOwner(e.target.value); setLimit(SHOW); }}>
                        <option value="">Everyone</option>
                        {owners.map(o => <option key={o} value={o}>{names[o] ?? o}</option>)}
                      </select>
                    )}
                    <Check inline checked={showInactive} onChange={e => setShowInactive(e.target.checked)}>Show inactive</Check>
                  </>
                )}>
                {shown.length === 0 ? <EmptyState icon="⚖️" title="Nothing here">{seen.length ? 'Try another list or clear the filters.' : 'Add your first appeal to start.'}</EmptyState> : (
                  <Table dense>
                    <thead><tr><th>Appeal</th><th>Claim</th><th>Client / payer</th><th className="num">Appealed</th><th>Status</th><th>Next date</th><th>Owner</th><th /></tr></thead>
                    <tbody>
                      {shown.slice(0, limit).map(a => (
                        <tr key={a.id} style={a.active === false ? { opacity: 0.6 } : undefined}>
                          <td style={{ whiteSpace: 'nowrap' }}><b>{appealRef(a.id)}</b><div className="text-sm text-muted">{levelLabel(a.level)}</div>{a.previous_id && <div className="text-sm text-muted">After {appealRef(a.previous_id)}</div>}</td>
                          <td style={{ whiteSpace: 'nowrap' }}>{a.claim_number ? <>{a.claim_number} <CopyButton value={a.claim_number} /></> : <span className="text-muted">Wiped</span>}{a.denial_code && <div className="text-sm text-muted">{a.denial_code}</div>}</td>
                          <td style={{ minWidth: 150 }}>{clientName(a.client_id)}<div className="text-sm text-muted">{payerName(a)}</div></td>
                          <td className="num">{usd(a.amount)}{a.recovered > 0 && <div className="text-sm">Won {usd(a.recovered)}</div>}</td>
                          <td style={{ whiteSpace: 'nowrap' }}><Badge tone={statusOf(a.status).tone}>{statusOf(a.status).label}</Badge>{a.sent_on && <div className="text-sm text-muted">{methodLabel(a.sent_method)} {fmtUS(a.sent_on)}</div>}</td>
                          <td style={{ whiteSpace: 'nowrap' }}>{dateCell(a)}</td>
                          <td>{names[a.owner_emp_id] ?? a.owner_emp_id}</td>
                          <td style={{ minWidth: 210 }}>{actions(a)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </Table>
                )}
                {shown.length > limit && <Button size="sm" onClick={() => setLimit(l => l + SHOW)}>Show more ({shown.length - limit})</Button>}
              </Card>
            </>
          )}

      {['add', 'edit', 'next'].includes(modal?.kind) && (
        <AppealEditor item={modal.kind === 'edit' ? modal.item : null} start={modal.kind === 'next' ? nextLevel(modal.item) : null}
          ctx={ctx} people={manages ? team : null} names={names} user={user} onClose={() => setModal(null)}
          onSaved={r => saved(r, modal.kind === 'edit' ? undefined : `${appealRef(r.id)} added to “${VIEWS.find(x => x.value === viewOf(r)).label}”.`)} />
      )}
      {['send', 'decide'].includes(modal?.kind) && (
        <AppealStep item={modal.item} step={modal.kind} user={user} onClose={() => setModal(null)}
          onSaved={r => saved(r, `${appealRef(r.id)}: ${statusOf(r.status).label.toLowerCase()}.`)} />
      )}
    </div>
  );
}
