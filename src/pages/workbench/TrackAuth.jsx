import { useState, useEffect, useMemo } from 'react';
import { loadPeople } from '../../lib/qa';
import { canManageAuths, loadAuthRules } from '../../lib/authTracker';
import { teamOf } from '../../lib/appealTrackerCore';
import AuthEditor from './AuthEditor';

/**
 * “Track this authorization” from the Auth checklist (roadmap 11.6 Stage 2): the Authorizations page's own form, filled in with
 * what is known. Nothing is saved until the person checks it and presses Add authorization.
 */
export default function TrackAuth({ start, ctx, user, onClose, onSaved }) {
  const [people, setPeople] = useState([]);
  const [rules, setRules] = useState([]);
  useEffect(() => {
    let alive = true;
    loadPeople().then(p => { if (alive) setPeople(p); });
    loadAuthRules().then(r => { if (alive) setRules(r); });
    return () => { alive = false; };
  }, []);
  const names = useMemo(() => Object.fromEntries(people.map(p => [p.emp_id, p.name ?? p.emp_id])), [people]);
  const team = useMemo(() => teamOf(user, people), [user, people]);
  return <AuthEditor start={start} ctx={ctx} rules={rules} people={canManageAuths(user) ? team : null} names={names} user={user} onClose={onClose} onSaved={onSaved} />;
}
