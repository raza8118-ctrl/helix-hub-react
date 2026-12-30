import { useState, useEffect, useMemo } from 'react';
import { loadStepContext } from '../../lib/denialSteps';
import { loadPeople } from '../../lib/qa';
import { fmtUS } from '../../lib/deadlines';
import { today } from '../../lib/helpers';
import { AUTH_SERVICES, AUTH_METHODS, labelOf } from '../../lib/payerOptions';
import { canManageAuths, loadAuths, loadAuthRules, clearOldAuths, saveAuth, setAuthActive } from '../../lib/authTracker';
import {
  VIEWS, inView, viewOf, statusOf, authRef, isFinished, isActive, isWaiting, attention, nextDate, renewalOf, canRenew, renewalFrom, undoStep, endReasonLabel,
} from '../../lib/authTrackerCore';
import { daysTo, teamOf, visibleTo } from '../../lib/appealTrackerCore';
import { peekRecord, clearRecord } from '../../lib/navigate';
import AuthEditor, { AuthStep } from './AuthEditor';
import AuthVisits from './AuthVisits';
import SmartImport from '../../components/shared/SmartImport';
import CopyButton from '../../components/shared/CopyButton';
import { confirmDialog, alertDialog } from '../../components/shared/Dialog';
import { Card, Table, Badge, Notice, Button, LinkButton, Check, EmptyState } from '../../components/ui';

const SHOW = 100;

/**
 * 🔐 Authorizations, roadmap 11.6 Stage 1: every authorization from "to send" to finished, with renewals and visits used.
 * Everyone works their own; “Manage authorizations” holders see and assign others' (supervisors: their team). No patient
 * details; see lib/authTracker.js.
 */
export default function AuthTracker({ user }) {
  const manages = canManageAuths(user);
  const [rows, setRows] = useState(undefined);            // undefined = loading, null = not set up, { error }
  const [ctx, setCtx] = useState({ clients: [], payers: [] });
  const [rules, setRules] = useState([]);
  const [people, setPeople] = useState([]);
  const [wanted] = useState(() => peekRecord('wb_authtrack')?.id ?? null);
  const [chosenView, setView] = useState(null);
  const [query, setQuery] = useState(() => (wanted ? authRef(wanted) : ''));
  const [clientId, setClientId] = useState('');
  const [owner, setOwner] = useState('');
  const [showInactive, setShowInactive] = useState(false);
  const [limit, setLimit] = useState(SHOW);
  const [modal, setModal] = useState(null);               // { kind: 'add' | 'import' | 'counts' | 'edit' | 'renew' | 'send' | 'decide' | 'visits' | 'finish', item }
  const [busy, setBusy] = useState(null);
  const [done, setDone] = useState('');
  const [reloadKey, setReloadKey] = useState(0);
  const day = today();

  useEffect(() => {
    let alive = true;
    clearRecord('wb_authtrack');
    loadStepContext().then(c => { if (alive) setCtx(c); });
    loadAuthRules().then(r => { if (alive) setRules(r); });
    loadPeople().then(p => { if (alive) setPeople(p); });
    return () => { alive = false; };
  }, []);
  useEffect(() => {
    let alive = true;
    (async () => {
      let list = await loadAuths(user);
      if (Array.isArray(list) && await clearOldAuths(user)) list = await loadAuths(user);
      if (alive) setRows(list);
    })();
    return () => { alive = false; };
  }, [user, reloadKey]);

  const names = useMemo(() => Object.fromEntries(people.map(p => [p.emp_id, p.name ?? p.emp_id])), [people]);
  const team = useMemo(() => teamOf(user, people), [user, people]);
  const all = useMemo(() => (Array.isArray(rows) ? rows : []), [rows]);
  const seen = useMemo(() => visibleTo(all, user, people, manages), [all, user, people, manages]);
  const opened = wanted ? seen.find(a => a.id === wanted) : null;
  const view = chosenView ?? (opened ? viewOf(opened) : 'action');
  const clientName = id => (ctx.allClients ?? ctx.clients).find(c => c.id === id)?.name ?? 'Client';
  const payerName = a => ctx.payers.find(p => p.id === a.payer_id)?.name ?? 'Payer';

  const q = query.trim().toLowerCase();
  const picked = seen.filter(a => (!clientId || a.client_id === Number(clientId)) && (!owner || a.owner_emp_id === owner)
    && (!q || [authRef(a.id), a.auth_number, payerName(a), labelOf(AUTH_SERVICES, a.service)].some(x => (x ?? '').toLowerCase().includes(q))));
  // A closed client has nothing left to work on (the open ones are in its handover file)
  const closed = new Set((ctx.allClients ?? []).filter(c => c.active === false).map(c => c.id));
  const live = picked.filter(a => a.active !== false && (!closed.has(a.client_id) || isFinished(a)));
  const shown = showInactive ? picked.filter(a => a.active === false) : inView(live, all, view, day);
  const count = key => live.filter(a => attention(a, all, day).some(x => key.includes(x.key))).length;
  const owners = [...new Set(seen.map(a => a.owner_emp_id))];

  const activeShown = live.filter(a => isActive(a) && !a.cleared).sort((a, b) => clientName(a.client_id).localeCompare(clientName(b.client_id)) || a.id - b.id);
  const reload = () => setReloadKey(k => k + 1);
  const saved = (row, text) => { setModal(null); setDone(text ?? `${authRef(row.id)} saved.`); reload(); };

  async function change(a, next, text) {
    setBusy(a.id); setDone('');
    const r = await saveAuth(next, a, user);
    setBusy(null);
    if (r.error) await alertDialog({ title: 'Not changed', tone: 'warning', message: r.error });
    else setDone(text);
    reload();
  }
  async function undo(a) {
    const back = undoStep(a);
    if (!await confirmDialog({
      title: `Undo “${statusOf(a.status).label}”?`, tone: 'warning', confirmText: 'Undo',
      message: `${authRef(a.id)} goes back to “${statusOf(back.status).label}”.${isActive(a) ? ' The decision, visits approved and visits used are removed.' : back.status === 'to_send' && a.sent_on ? ' The sent details are removed.' : ''}`,
    })) return;
    change(a, back, `${authRef(a.id)} is back to “${statusOf(back.status).label}”.`);
  }
  async function toggle(a) {
    if (a.active !== false && !await confirmDialog({
      title: 'Added by mistake?', tone: 'warning', confirmText: 'Mark inactive',
      message: `${authRef(a.id)} leaves the lists and stops counting. Nothing is deleted, and you can bring it back.`,
    })) return;
    if (await setAuthActive(a, a.active === false, user)) setDone(`${authRef(a.id)} ${a.active === false ? 'is back' : 'is inactive'}.`);
    else await alertDialog({ title: 'Not changed', tone: 'warning', message: 'It may have changed meanwhile, or its renewal was started again. Check it, then try again.' });
    reload();
  }

  const dateCell = a => {
    if (isFinished(a)) return a.status === 'ended' ? endReasonLabel(a.end_reason) : a.decided_on ? <>Decided {fmtUS(a.decided_on)}</> : '—';
    const d = nextDate(a);
    if (!d) return '—';
    const n = daysTo(day, d);
    const text = n < 0 ? `${-n} day${n === -1 ? '' : 's'} ago` : n === 0 ? 'Today' : `in ${n} day${n === 1 ? '' : 's'}`;
    return (
      <>
        {a.status === 'to_send' ? 'Starts' : isWaiting(a) ? 'Decision' : 'Ends'} {fmtUS(d)} <Badge tone={n < 0 ? 'bad' : 'neutral'}>{text}</Badge>
        {isActive(a) && a.no_renewal ? <div className="text-sm text-muted">No renewal needed</div>
          : isActive(a) && a.renew_by && !renewalOf(a, all) && <div className="text-sm text-muted">Renew by {fmtUS(a.renew_by)}</div>}
      </>
    );
  };
  const visitsCell = a => (isActive(a) || a.status === 'ended'
    ? <>{a.visits_used} of {a.visits_approved ?? 'no limit'}{a.used_on && <div className="text-sm text-muted">as of {fmtUS(a.used_on)}</div>}</>
    : a.visits_requested ? <span className="text-muted">Asked {a.visits_requested}</span> : '—');

  const actions = a => {
    if (a.active === false) return <LinkButton onClick={() => toggle(a)}>Bring back</LinkButton>;
    const child = renewalOf(a, all);
    const open = kind => () => { setDone(''); setModal({ kind, item: a }); };
    const wait = busy === a.id;
    return (
      <div className="row" style={{ gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
        {a.status === 'to_send' && <Button size="xs" variant="primary" disabled={wait} onClick={open('send')}>Mark sent</Button>}
        {isWaiting(a) && <Button size="xs" variant="primary" disabled={wait} onClick={open('decide')}>Record decision</Button>}
        {a.status === 'sent' && <Button size="xs" disabled={wait} onClick={() => change(a, { ...a, status: 'more_info' }, `${authRef(a.id)}: the payer needs more information.`)}>More info needed</Button>}
        {a.status === 'more_info' && <Button size="xs" disabled={wait} onClick={() => change(a, { ...a, status: 'sent' }, `${authRef(a.id)}: information sent, waiting again.`)}>Info sent</Button>}
        {canRenew(a, all) && !a.no_renewal && !(a.status === 'ended' && a.end_reason !== 'missed') && <Button size="xs" variant="primary" disabled={wait} onClick={open('renew')}>Renew</Button>}
        {isActive(a) && <Button size="xs" disabled={wait} onClick={open('visits')}>Visits used</Button>}
        {isActive(a) && <Button size="xs" disabled={wait} onClick={open('finish')}>Finish</Button>}
        {child && <span className="text-sm text-muted">Renewal: {authRef(child.id)}</span>}
        {isActive(a) && !child && <LinkButton onClick={() => change(a, { ...a, no_renewal: !a.no_renewal }, a.no_renewal ? `${authRef(a.id)}: renewal reminders are on again.` : `${authRef(a.id)}: no renewal needed.`)}>{a.no_renewal ? 'Renewal needed after all' : 'No renewal needed'}</LinkButton>}
        <LinkButton onClick={open('edit')}>Edit</LinkButton>
        {a.status === 'to_send' && <LinkButton onClick={open('decide')}>Withdraw</LinkButton>}
        {a.status !== 'to_send' && !(child && isActive(a)) && !a.cleared && <LinkButton onClick={() => undo(a)}>Undo</LinkButton>}
        {!child && <LinkButton onClick={() => toggle(a)}>Mistake</LinkButton>}
      </div>
    );
  };

  return (
    <div className="fg-page wl-page">
      <div className="fg-bar">
        <span className="fg-date">Every authorization from “to send” to finished, with its renewal date and visits used.</span>
        {Array.isArray(rows) && (
          <div className="row" style={{ gap: 8, flexWrap: 'wrap' }}>
            <Button size="sm" disabled={!activeShown.length} title="For the active ones that match the search and filters" onClick={() => { setDone(''); setModal({ kind: 'counts' }); }}>Update visits used</Button>
            {manages && <Button size="sm" disabled={!people.length} onClick={() => { setDone(''); setModal({ kind: 'import' }); }}>⬆ Import from Excel</Button>}
            <Button variant="primary" size="sm" onClick={() => { setDone(''); setModal({ kind: 'add' }); }}>+ Add an authorization</Button>
          </div>
        )}
      </div>
      {done && <Notice tone="good" icon="✓">{done}</Notice>}

      {rows === undefined ? <p className="text-muted">Loading…</p>
        : rows === null ? <Notice tone="warn" icon="⚠">The Authorization Tracker isn’t set up yet. An admin needs to run the database update <b>20270103_authorizations.sql</b> in Supabase.</Notice>
          : rows.error ? <Notice tone="bad" icon="⚠">The authorizations could not be loaded. <LinkButton onClick={reload}>Try again</LinkButton></Notice>
            : (
              <>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: 12, marginBottom: 12 }}>
                  {[['Active', live.filter(isActive).length], ['Waiting for a decision', live.filter(isWaiting).length], ['Renewal due or ended', count(['renew', 'ended'])],
                    ['Visits running out', count(['visits', 'used', 'over'])]].map(([label, n]) => (
                    <div key={label} className="stat-card"><div className="stat-label">{label}</div><div className="stat-value">{n}</div></div>
                  ))}
                </div>
                <div className="fg-choices wl-tabs" role="group" aria-label="Authorizations">
                  {VIEWS.map(x => (
                    <Button key={x.value} size="sm" active={!showInactive && view === x.value} aria-pressed={!showInactive && view === x.value}
                      onClick={() => { setView(x.value); setShowInactive(false); setLimit(SHOW); }}>{x.label} ({live.filter(a => x.has(a, all, day)).length})</Button>
                  ))}
                </div>
                <Card title={showInactive ? 'Added by mistake' : VIEWS.find(x => x.value === view).label} icon="🔐" subtitle={`${shown.length} authorization${shown.length === 1 ? '' : 's'}`}
                  actions={(
                    <>
                      <input type="search" aria-label="Search" placeholder="AU or auth number, payer, service" value={query} onChange={e => { setQuery(e.target.value); setLimit(SHOW); }} />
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
                  {shown.length === 0 ? (
                    <EmptyState icon="🔐" title={view === 'action' && !showInactive && seen.length ? 'Nothing needs action' : 'Nothing here'}>{seen.length ? 'Try another list or clear the filters.' : 'Add your first authorization to start.'}</EmptyState>
                  ) : (
                    <Table dense>
                      <thead><tr><th>Authorization</th><th>Client / payer</th><th>Service</th><th>Status</th><th>Next date</th><th>Visits used</th><th>Owner</th><th /></tr></thead>
                      <tbody>
                        {shown.slice(0, limit).map(a => (
                          <tr key={a.id} style={a.active === false ? { opacity: 0.6 } : undefined}>
                            <td style={{ whiteSpace: 'nowrap' }}>
                              <b>{authRef(a.id)}</b> <CopyButton value={authRef(a.id)} />
                              <div className="text-sm">{a.auth_number ? <>{a.auth_number} <CopyButton value={a.auth_number} /></> : <span className="text-muted">{a.cleared ? 'Wiped' : 'No number yet'}</span>}</div>
                              {a.previous_id && <div className="text-sm text-muted">Renews {authRef(a.previous_id)}</div>}
                            </td>
                            <td style={{ minWidth: 150 }}>{clientName(a.client_id)}<div className="text-sm text-muted">{payerName(a)}</div></td>
                            <td style={{ minWidth: 130 }}>{labelOf(AUTH_SERVICES, a.service)}{a.kind === 'renewal' && <div className="text-sm text-muted">Renewal</div>}</td>
                            <td style={{ minWidth: 140 }}>
                              <Badge tone={statusOf(a.status).tone}>{statusOf(a.status).label}</Badge>
                              {attention(a, all, day).map(x => <div key={x.key} style={{ marginTop: 4 }}><Badge tone={x.tone}>{x.text}</Badge></div>)}
                              {a.sent_on && !isFinished(a) && !isActive(a) && <div className="text-sm text-muted">{labelOf(AUTH_METHODS, a.sent_method)} {fmtUS(a.sent_on)}</div>}
                            </td>
                            <td style={{ whiteSpace: 'nowrap' }}>{dateCell(a)}</td>
                            <td style={{ whiteSpace: 'nowrap' }}>{visitsCell(a)}</td>
                            <td>{names[a.owner_emp_id] ?? a.owner_emp_id}</td>
                            <td style={{ minWidth: 220 }}>{actions(a)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </Table>
                  )}
                  {shown.length > limit && <Button size="sm" onClick={() => setLimit(l => l + SHOW)}>Show more ({shown.length - limit})</Button>}
                </Card>
              </>
            )}

      {modal?.kind === 'import' && (
        <SmartImport typeId="authorizations" user={user} context={{ user, people: team, mayChange: a => visibleTo([a], user, people, manages).length > 0 }} onClose={() => setModal(null)} onDone={reload} />
      )}
      {modal?.kind === 'counts' && (
        <AuthVisits items={activeShown} clientName={clientName} payerName={payerName} user={user} onClose={() => setModal(null)}
          onSaved={n => { setModal(null); setDone(`Visits used updated on ${n} authorization${n === 1 ? '' : 's'}.`); reload(); }} />
      )}
      {['add', 'edit', 'renew'].includes(modal?.kind) && (
        <AuthEditor item={modal.kind === 'edit' ? modal.item : null} start={modal.kind === 'renew' ? renewalFrom(modal.item) : null}
          ctx={ctx} rules={rules} people={manages ? team : null} names={names} user={user} onClose={() => setModal(null)}
          onSaved={r => saved(r, modal.kind === 'edit' ? undefined : `${authRef(r.id)} added to “${VIEWS.find(x => x.value === viewOf(r)).label}”. Note ${authRef(r.id)} in the client’s system so you can find the patient.`)} />
      )}
      {['send', 'decide', 'visits', 'finish'].includes(modal?.kind) && (
        <AuthStep item={modal.item} step={modal.kind} rules={rules} renewed={!!renewalOf(modal.item, all)} user={user} onClose={() => setModal(null)}
          onSaved={r => saved(r, modal.kind === 'visits' ? `${authRef(r.id)}: ${r.visits_used} visits used.` : `${authRef(r.id)}: ${statusOf(r.status).label.toLowerCase()}.`)} />
      )}
    </div>
  );
}
