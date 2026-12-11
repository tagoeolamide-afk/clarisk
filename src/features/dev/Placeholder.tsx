import { Link } from 'react-router-dom';
import { useDb, useNow } from '../../store/demo';
import { useCurrentPerson } from '../../store/session';
import { ownReports, visibleIncidents } from '../../domain/access';
import { groupCounts, isOpenAction, isOverdue } from '../../domain/derive';
import { formatTime } from '../../domain/time';

/** Stand-in until the screen's milestone. Shows what the signed-in person's data scope contains, so P2 can be checked. */
export function Placeholder({ title, screen, milestone }: { title: string; screen: string; milestone: string }) {
  const db = useDb();
  const now = useNow();
  const me = useCurrentPerson();
  const seen = visibleIncidents(me, db);
  const c = groupCounts(seen);
  const myActions = Object.values(db.actions).filter((a) => a.ownerId === me.id && isOpenAction(a));
  return (
    <section style={{ display: 'grid', gap: 8 }}>
      <h1 className="t-headline-medium">{title}</h1>
      <p className="t-body-medium" style={{ color: 'var(--text-secondary)' }}>
        {screen} is built in milestone {milestone}. See the <Link to="/dev/components">components</Link> and <Link to="/dev/tokens">design tokens</Link>.
      </p>
      <p className="t-body-small" style={{ color: 'var(--text-secondary)' }} data-testid="scope">
        Data as {me.name} at {formatTime(now)}: {c.total} incidents visible (Open {c.Open} · Under investigation {c['Under investigation']} · Closed {c.Closed}),{' '}
        {ownReports(me, db).length} own reports, {myActions.length} open actions ({myActions.filter((a) => isOverdue(a, now)).length} overdue).
      </p>
    </section>
  );
}
