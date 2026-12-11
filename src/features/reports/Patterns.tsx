// T08 Recurring patterns: clusters from the recurrence feed (T09). Confirmed ones show their incidents and shared cause;
// suggested ones stay dashed and labelled until a risk officer confirms or dismisses them with a reason (D-062).
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Button, Card, EmptyState, IconButton, SeverityBadge, StatusPill, Table, Td, Th, Tr, toast } from '../../components/ui';
import { decidePattern } from '../../domain/lifecycle';
import { person } from '../../domain/people';
import { daysBetween, formatTime } from '../../domain/time';
import type { Db, Pattern } from '../../domain/types';
import { useDb, useDemo } from '../../store/demo';
import { useCurrentPerson } from '../../store/session';
import { matches, type RScope } from './reports';
import { ReasonDialog } from './ReasonDialog';
import s from './Reports.module.css';

const short = (d: string) => formatTime(d, { year: false, time: false });

/** Patterns with at least one incident in this view, newest activity first. Incidents not created yet are left out. */
export function visiblePatterns(db: Db, scope: RScope, months: string[]) {
  return db.patterns
    .map((p) => ({ ...p, refs: p.refs.filter((r) => db.incidents[r]) }))
    .filter((p) => p.refs.length >= 2 && p.refs.some((r) => matches(db.incidents[r], scope) && months.includes(db.incidents[r].reportedAt.slice(0, 7))))
    .sort((a, b) => (b.decidedAt ?? b.at).localeCompare(a.decidedAt ?? a.at));
}

export function PatternsTab({ patterns }: { patterns: Pattern[] }) {
  const me = useCurrentPerson();
  const active = patterns.filter((p) => p.state === 'confirmed' || p.state === 'suggested');
  const closed = patterns.filter((p) => p.state === 'dismissed' || p.state === 'unlinked');
  const [open, setOpen] = useState<Record<string, boolean>>(() => (active[0] ? { [active[0].id]: true } : {}));
  const [showClosed, setShowClosed] = useState(false);
  const confirmed = active.filter((p) => p.state === 'confirmed').length;
  if (!patterns.length)
    return (
      <Card>
        <EmptyState icon="Repeat" title="No recurring patterns in this view">
          Patterns appear when similar incidents are linked or suggested. Remove a filter or choose a longer period.
        </EmptyState>
      </Card>
    );
  return (
    <Card
      title={
        <>
          Recurring patterns{' '}
          <span className={`t-body-small ${s.muted} ${s.titleNote}`}>
            {confirmed} confirmed · {active.length - confirmed} suggested · newest activity first
          </span>
        </>
      }
    >
      <div className={s.patterns}>
        {me.role !== 'riskOfficer' && active.some((p) => p.state === 'suggested') && <p className={`t-body-small ${s.muted}`}>Risk & compliance officers confirm or dismiss suggested patterns.</p>}
        {active.map((p) => (
          <PatternCard key={p.id} p={p} open={!!open[p.id]} onToggle={() => setOpen({ ...open, [p.id]: !open[p.id] })} />
        ))}
        {closed.length > 0 && (
          <>
            <button type="button" className={`t-label-medium ${s.toggle}`} aria-expanded={showClosed} onClick={() => setShowClosed(!showClosed)}>
              {showClosed ? 'Hide' : 'Show'} {closed.length} dismissed or unlinked
            </button>
            {showClosed &&
              closed.map((p) => (
                <p key={p.id} className={`t-body-small ${s.closedPattern}`}>
                  <strong>{p.title}</strong> · {p.state === 'dismissed' ? 'Dismissed' : 'Unlinked'} by {person(p.decidedBy!).short} · {short(p.decidedAt!)} · “{p.reason}”
                </p>
              ))}
          </>
        )}
      </div>
    </Card>
  );
}

function PatternCard({ p, open, onToggle }: { p: Pattern; open: boolean; onToggle: () => void }) {
  const db = useDb();
  const me = useCurrentPerson();
  const run = useDemo((st) => st.run);
  const [dialog, setDialog] = useState<'dismiss' | 'unlink' | null>(null);
  const incidents = p.refs.map((r) => db.incidents[r]).sort((a, b) => a.reportedAt.localeCompare(b.reportedAt));
  const span = daysBetween(incidents[0].reportedAt, incidents[incidents.length - 1].reportedAt);
  const places = [...new Set(incidents.map((i) => i.branch))].join(', ');
  const suggested = p.state === 'suggested';
  const officer = me.role === 'riskOfficer';
  const confirm = async () => {
    const r = await run((d, a, n) => decidePattern(d, a, n, p.id, 'confirm'));
    toast(r.ok ? { status: 'success', message: `Pattern confirmed: ${p.title}` } : { status: 'error', message: r.code === 'unavailable' ? 'Not confirmed yet. Select Confirm pattern again.' : r.message });
  };
  const bodyId = `pattern-${p.id}`;
  return (
    <section className={`${s.pattern} ${suggested ? s.patternSuggested : ''}`} aria-labelledby={`${bodyId}-t`}>
      <div className={s.patternHead}>
        <div className={s.grow}>
          <h3 id={`${bodyId}-t`} className="t-title-small">
            {p.title}
          </h3>
          <p className={`t-body-small ${s.muted}`}>
            {incidents.length} incidents · {span} days · {places}
          </p>
        </div>
        <span className={`t-label-small-emphasized ${suggested ? s.tagSuggested : s.tagConfirmed}`}>{suggested ? 'AI suggested · not confirmed' : 'Confirmed'}</span>
        <span className={`t-body-small ${s.muted} ${s.patternBy}`}>{suggested ? `Suggested ${short(p.at)} · ${p.basis}` : `Linked by ${person(p.by).short} · ${short(p.at)}`}</span>
        <IconButton icon={open ? 'ChevronUp' : 'ChevronDown'} size="sm" variant="secondary" label={open ? `Collapse ${p.title}` : `Expand ${p.title}`} aria-expanded={open} aria-controls={bodyId} onClick={onToggle} />
      </div>
      {open && (
        <div id={bodyId} className={s.patternBody}>
          <Table caption={`Incidents in ${p.title}`} minWidth={720}>
            <thead>
              <tr>
                <Th width={100}>Incident</Th>
                <Th>Title</Th>
                <Th width={120}>Branch</Th>
                <Th width={90}>Reported</Th>
                <Th width={110}>Severity</Th>
                <Th width={170}>Status</Th>
              </tr>
            </thead>
            <tbody>
              {incidents.map((i) => (
                <Tr key={i.ref}>
                  <Td type="link">
                    <Link to={`/incidents/${i.ref}`}>{i.ref}</Link>
                  </Td>
                  <Td>{i.title}</Td>
                  <Td>{i.branch}</Td>
                  <Td>{short(i.reportedAt)}</Td>
                  <Td type="badge">{i.severity ? <SeverityBadge severity={i.severity} size="sm" /> : <span className={s.muted}>Not set</span>}</Td>
                  <Td type="badge">
                    <StatusPill status={i.status} detail={i.status === 'Closed' && i.outcome ? i.outcome : undefined} />
                  </Td>
                </Tr>
              ))}
            </tbody>
          </Table>
          <div className={s.patternFoot}>
            <p className="t-body-small">{suggested ? 'Review the incidents, then confirm or dismiss with a reason.' : p.cause ?? 'No shared cause recorded yet.'}</p>
            {officer &&
              (suggested ? (
                <span className={s.insightActions}>
                  <Button size="sm" variant="tertiary" onClick={() => setDialog('dismiss')}>
                    Dismiss
                  </Button>
                  <Button size="sm" variant="secondary" onClick={confirm}>
                    Confirm pattern
                  </Button>
                </span>
              ) : (
                <Button size="sm" variant="tertiary" onClick={() => setDialog('unlink')}>
                  Unlink
                </Button>
              ))}
          </div>
        </div>
      )}
      {dialog && (
        <ReasonDialog
          title={dialog === 'dismiss' ? 'Dismiss this pattern?' : 'Unlink these incidents?'}
          subtitle={p.title}
          confirmLabel={dialog === 'dismiss' ? 'Dismiss pattern' : 'Unlink'}
          destructive={dialog === 'unlink'}
          note={dialog === 'dismiss' ? 'It stays in the history with your reason.' : 'The incidents stay as they are; only the link is removed. Your reason is recorded on each.'}
          onClose={() => setDialog(null)}
          onSubmit={(reason) => run((d, a, n) => decidePattern(d, a, n, p.id, dialog, reason))}
          done={dialog === 'dismiss' ? 'Pattern dismissed' : 'Incidents unlinked'}
        />
      )}
    </section>
  );
}
