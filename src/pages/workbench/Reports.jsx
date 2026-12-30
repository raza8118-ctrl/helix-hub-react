import { useState, useEffect } from 'react';
import { loadStepContext } from '../../lib/denialSteps';
import { loadDenialCodes } from '../../lib/denials';
import { canViewReports } from '../../lib/reports';
import DenialTrends from './DenialTrends';
import DenialDashboard from './DenialDashboard';
import AppealResults from './AppealResults';
import AuthResults from './AuthResults';
import UnderpaymentResults from './UnderpaymentResults';
import WeeklyClientReport from './WeeklyClientReport';
import { Button } from '../../components/ui';

/**
 * 📈 Reports (roadmap 10.2): 🧩 Denial trends, 💵 Denial Dashboard (11.1, from remits), ⚖️ Appeal results (11.2), 📉 Underpayments (11.4), 🔐 Authorization results (11.6) and 🗓 Weekly client report. Read-only, for “View reports” holders
 * (admin / manager / supervisor by default). Exports carry counts and names only.
 */
export default function Reports({ user }) {
  const allowed = canViewReports(user);
  const [ctx, setCtx] = useState({ clients: [], payers: [], sops: [] });
  const [codes, setCodes] = useState([]);
  const [tab, setTab] = useState('denials');

  useEffect(() => {
    let alive = true;
    if (!allowed) return undefined;
    loadStepContext().then(c => { if (alive) setCtx(c); });
    loadDenialCodes().then(c => { if (alive) setCodes(c ?? []); });
    return () => { alive = false; };
  }, [allowed]);

  return (
    <div className="fg-page wl-page">
      {/* Intro (the page title is in the top bar) */}
      <div className="fg-bar">
        <span className="fg-date">Denial trends, denials from remits, appeal results, underpayments, authorization results, and a weekly report for each client.</span>
      </div>
      {!allowed ? (
        <div className="card text-muted">Reports are available to managers and supervisors, or anyone an admin gives “View reports”.</div>
      ) : (
        <>
          <div className="fg-choices wl-tabs" role="group" aria-label="Reports">
            {[['denials', '🧩 Denial trends'], ['remits', '💵 Denial Dashboard'], ['appeals', '⚖️ Appeal results'], ['underpaid', '📉 Underpayments'], ['auths', '🔐 Authorization results'], ['weekly', '🗓 Weekly client report']].map(([id, label]) => (
              <Button key={id} size="sm" active={tab === id} aria-pressed={tab === id} onClick={() => setTab(id)}>{label}</Button>
            ))}
          </div>
          {tab === 'denials' && <DenialTrends ctx={ctx} codes={codes} user={user} />}
          {tab === 'remits' && <DenialDashboard ctx={ctx} codes={codes} user={user} />}
          {tab === 'appeals' && <AppealResults ctx={ctx} user={user} />}
          {tab === 'underpaid' && <UnderpaymentResults ctx={ctx} user={user} />}
          {tab === 'auths' && <AuthResults ctx={ctx} user={user} />}
          {tab === 'weekly' && <WeeklyClientReport ctx={ctx} user={user} />}
        </>
      )}
    </div>
  );
}
