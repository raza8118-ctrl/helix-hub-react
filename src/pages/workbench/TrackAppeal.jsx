import { useState, useEffect, useMemo } from 'react';
import { loadPeople } from '../../lib/qa';
import { canManageAppeals } from '../../lib/appealTracker';
import { teamOf } from '../../lib/appealTrackerCore';
import AppealEditor from './AppealEditor';

/**
 * “Track this appeal” from a worklist claim or the Appeal Builder (roadmap 11.2 Stage 2): the Appeal Tracker's own form,
 * filled in with what is known. Nothing is saved until the person checks it and presses Add appeal.
 */
export default function TrackAppeal({ start, ctx, user, onClose, onSaved }) {
  const [people, setPeople] = useState([]);
  useEffect(() => {
    let alive = true;
    loadPeople().then(p => { if (alive) setPeople(p); });
    return () => { alive = false; };
  }, []);
  const names = useMemo(() => Object.fromEntries(people.map(p => [p.emp_id, p.name ?? p.emp_id])), [people]);
  const team = useMemo(() => teamOf(user, people), [user, people]);
  return <AppealEditor start={start} ctx={ctx} people={canManageAppeals(user) ? team : null} names={names} user={user} onClose={onClose} onSaved={onSaved} />;
}
