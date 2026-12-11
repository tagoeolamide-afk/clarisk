// T05 Actions: every action the person may see, by tab (All · Overdue · Awaiting review · Changes requested · Approved)
// and grouped by urgency. Reviewers get "Review" where evidence is waiting for them; everyone else "Open".
import { useTopSearch } from '../../components/shell/TopBarTools';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Button, CountBadge, EmptyState, FilterMenu, Flag, StatusPill, Table, Td, TextInput, Th, Tr } from '../../components/ui';
import { can, canViewAction } from '../../domain/access';
import { person } from '../../domain/people';
import { formatTime } from '../../domain/time';
import type { Action } from '../../domain/types';
import { useDb, useNow } from '../../store/demo';
import { useCurrentPerson } from '../../store/session';
import { dueText, groupActions, tabs, type ActionTab } from './actions';
import s from './Actions.module.css';
import { WorkFlag } from './WorkStatus';

const statuses = ['Not started', 'In progress', 'Evidence submitted', 'Changes requested', 'Approved', 'Rejected'];
const LATER_SHOWN = 5;

export function ActionsPage() {
  const db = useDb();
  const now = useNow();
  const me = useCurrentPerson();
  const [params, setParams] = useSearchParams();
  const heading = useRef<HTMLHeadingElement>(null);
  const [q, setQ] = useState(() => params.get('q') ?? '');
  useTopSearch(setQ);
  const [f, setF] = useState({ owner: '', department: '', status: '', incident: '' });
  const [showAll, setShowAll] = useState<Record<string, boolean>>({});
  const tab = (params.get('tab') as ActionTab) ?? 'all';

  useEffect(() => heading.current?.focus({ preventScroll: true }), []);

  const visible = useMemo(() => Object.values(db.actions).filter((a) => canViewAction(me, a)), [db, me]);
  const filtered = useMemo(() => {
    const text = q.trim().toLowerCase();
    return visible.filter((a) => {
      const owner = person(a.ownerId);
      const inc = db.incidents[a.incidentRef];
      if (f.owner && owner.name !== f.owner) return false;
      if (f.department && a.department !== f.department) return false;
      if (f.status && a.status !== f.status) return false;
      if (f.incident && a.incidentRef !== f.incident) return false;
      if (text && ![a.id, a.title, owner.name, a.incidentRef, inc?.title ?? ''].some((x) => x.toLowerCase().includes(text))) return false;
      return true;
    });
  }, [visible, q, f, db]);
  const counts = Object.fromEntries(tabs.map((t) => [t.value, filtered.filter((a) => t.test(a, now)).length]));
  const current = tabs.find((t) => t.value === tab) ?? tabs[0];
  const groups = groupActions(
    filtered.filter((a) => current.test(a, now)),
    now,
  );
  const isOwnerOnly = me.role === 'actionOwner';
  const anyFilter = !!(q || f.owner || f.department || f.status || f.incident);
  const uniq = (xs: string[]) => [...new Set(xs)].sort();

  return (
    <div className={s.page}>
      <header className={s.head}>
        <h1 ref={heading} tabIndex={-1} className="t-headline-medium">
          {isOwnerOnly ? 'My actions' : 'Actions'}
        </h1>
        <p className={`t-body-medium ${s.muted}`}>
          {isOwnerOnly ? 'Corrective actions assigned to you' : me.role === 'deptHead' ? `Corrective actions for ${me.department} and the incidents you can see` : 'Corrective actions across all incidents'} · as of{' '}
          {formatTime(now)}
        </p>
      </header>

      <div className={s.filters} role="search" aria-label="Filter actions">
        <TextInput label="Search actions" className={s.search} placeholder="Search actions, owners or incidents" type="search" value={q} onChange={(e) => setQ(e.target.value)} />
        <div className={s.filterButtons} role="group" aria-label="Filters">
          {!isOwnerOnly && <FilterMenu label="Owner" value={f.owner} options={uniq(visible.map((a) => person(a.ownerId).name))} onChange={(v) => setF({ ...f, owner: v })} />}
          {!isOwnerOnly && <FilterMenu label="Department" value={f.department} options={uniq(visible.map((a) => a.department))} onChange={(v) => setF({ ...f, department: v })} />}
          <FilterMenu label="Status" value={f.status} options={statuses} onChange={(v) => setF({ ...f, status: v })} />
          <FilterMenu label="Incident" value={f.incident} options={uniq(visible.map((a) => a.incidentRef))} onChange={(v) => setF({ ...f, incident: v })} />
          {anyFilter && (
            <Button
              variant="tertiary"
              size="sm"
              onClick={() => {
                setQ('');
                setF({ owner: '', department: '', status: '', incident: '' });
              }}
            >
              Clear filters
            </Button>
          )}
        </div>
      </div>

      <nav className={s.tabs} aria-label="Action views">
        {tabs.map((t) => (
          <button
            key={t.value}
            type="button"
            className={`t-label-medium ${s.tab} ${t.value === current.value ? s.tabOn : ''}`}
            aria-current={t.value === current.value ? 'page' : undefined}
            onClick={() => {
              const next = new URLSearchParams(params);
              if (t.value === 'all') next.delete('tab');
              else next.set('tab', t.value);
              setParams(next, { replace: true });
            }}
          >
            {t.label} <span className={`t-label-small-emphasized ${s.count}`}>{counts[t.value]}</span>
          </button>
        ))}
      </nav>

      {groups.length === 0 ? (
        <EmptyState icon="Actions" title={anyFilter ? 'No actions match' : 'Nothing here'}>
          {anyFilter ? 'Try fewer filters or a different search.' : current.value === 'all' ? 'No corrective actions yet.' : `No actions are ${current.label.toLowerCase()} right now.`}
        </EmptyState>
      ) : (
        groups.map((g) => {
          const cap = g.key === 'later' || g.key === 'done';
          const items = cap && !showAll[g.key] ? g.items.slice(0, LATER_SHOWN) : g.items;
          return (
            <section key={g.key} className={s.group} aria-labelledby={`g-${g.key}`}>
              <div className={s.groupHead}>
                <h2 id={`g-${g.key}`} className="t-title-medium">
                  {g.title}
                </h2>
                <CountBadge count={g.items.length} tone={g.key === 'overdue' ? 'attention' : 'neutral'} />
                <span className={`t-body-small ${s.muted}`}>{g.sortNote}</span>
                {cap && g.items.length > LATER_SHOWN && (
                  <Button variant="tertiary" size="sm" className={s.showAll} onClick={() => setShowAll({ ...showAll, [g.key]: !showAll[g.key] })}>
                    {showAll[g.key] ? 'Show fewer' : `Show all (${g.items.length})`}
                  </Button>
                )}
              </div>
              <Table caption={g.title} minWidth={760}>
                <thead>
                  <tr>
                    <Th>Action</Th>
                    <Th width={160}>Owner</Th>
                    <Th width={100}>Due</Th>
                    <Th width={210}>Status</Th>
                    <Th width={110}>
                      <span className="sr-only">Next step</span>
                    </Th>
                  </tr>
                </thead>
                <tbody>
                  {items.map((a) => (
                    <Row key={a.id} a={a} now={now} canReview={a.status === 'Evidence submitted' && can(me, 'action.approve', { action: a })} />
                  ))}
                </tbody>
              </Table>
            </section>
          );
        })
      )}
    </div>
  );
}

function Row({ a, now, canReview }: { a: Action; now: string; canReview: boolean }) {
  const db = useDb();
  const owner = person(a.ownerId);
  const inc = db.incidents[a.incidentRef];
  const due = dueText(a, now);
  const created = a.createdAt.slice(0, 10) === now.slice(0, 10) ? ` · created today, ${a.createdAt.slice(11)}` : '';
  return (
    <Tr>
      <Td>
        <span className={s.title}>
          <Link to={`/actions/${a.id}`} className={`t-label-medium ${s.ref}`}>
            {a.id}
          </Link>{' '}
          <span className="t-body-medium-emphasized">{a.title}</span>
        </span>
        <span className={`t-body-small ${s.muted} ${s.meta}`}>
          {a.incidentRef}
          {inc ? ` · ${inc.title}` : ''}
          {created}
        </span>
      </Td>
      <Td type="badge">
        <span className="t-body-medium">{owner.short}</span>
        <span className={`t-body-small ${s.muted} ${s.meta}`}>{a.department}</span>
      </Td>
      <Td type="badge">
        <span className={`t-body-medium ${due.tone === 'overdue' ? s.late : ''}`}>{formatTime(a.dueDate, { year: false, time: false })}</span>
      </Td>
      <Td type="badge">
        <span className={s.statusCell}>
          <StatusPill status={a.status} detail={a.status === 'Evidence submitted' ? `v${a.evidence.length}` : undefined} />
          <WorkFlag a={a} />
          {due.tone === 'overdue' ? <Flag flag="Overdue" label={due.text} /> : due.tone === 'ok' ? <span className={`t-label-small ${s.onTime}`}>On time</span> : null}
        </span>
      </Td>
      <Td type="badge" className={s.next}>
        {canReview ? (
          <Button size="sm" variant="secondary" to={`/actions/${a.id}?review=1`}>
            Review
          </Button>
        ) : (
          <Button size="sm" variant="tertiary" to={`/actions/${a.id}`}>
            Open
          </Button>
        )}
      </Td>
    </Tr>
  );
}
