// Review queue (wireframe 04, hi-fi components): everything waiting for this person's decision, in three groups.
// Risk officer: Needs triage · Evidence awaiting review · Ready for closure. Head: their department's evidence only.
import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Button, CountBadge, EmptyState, FilterMenu, Flag, SeverityBadge, Table, Td, Th, Tr, toast } from '../../components/ui';
import { Icon } from '../../components/icon/Icon';
import { branches } from '../../domain/people';
import { startTriage } from '../../domain/lifecycle';
import type { Category, Department, Severity } from '../../domain/types';
import { useDb, useDemo, useNow } from '../../store/demo';
import { useCurrentPerson } from '../../store/session';
import { buildQueue, groupsFor, noFilters, queueTotal, waited, type Filters, type QueueGroup, type QueueItem } from './queue';
import s from './ReviewQueue.module.css';

const groupCopy: Record<QueueGroup, { title: string; text: string; head?: string }> = {
  triage: { title: 'Needs triage', text: 'New reports to classify, assess and assign. Oldest first.' },
  evidence: { title: 'Evidence awaiting review', text: 'Submitted evidence to approve or return. Critical first, then oldest.', head: 'Evidence for {dept} actions. Critical first, then oldest.' },
  closure: { title: 'Ready for closure', text: 'All actions approved. Confirm the outcome and close.' },
};

const categories: Category[] = ['Operational', 'Cybersecurity', 'Internal control', 'Customer complaint', 'Fraud', 'Compliance'];
const severities: Severity[] = ['Critical', 'High', 'Medium', 'Low'];
const departments: Department[] = ['Operations', 'IT', 'Cards & payments', 'Finance', 'Customer service', 'Compliance', 'HR', 'Legal'];

export function ReviewQueuePage() {
  const me = useCurrentPerson();
  const db = useDb();
  const now = useNow();
  const run = useDemo((st) => st.run);
  const navigate = useNavigate();
  const [filters, setFilters] = useState<Filters>(noFilters);
  const [busy, setBusy] = useState<string>();
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => heading.current?.focus({ preventScroll: true }), []);

  const groups = groupsFor(me);
  const q = useMemo(() => buildQueue(db, me, now, filters), [db, me, now, filters]);
  const total = queueTotal(q);
  const all = groups.flatMap((g) => q[g]);
  const oldest = all.reduce((m, x) => Math.max(m, x.waitingMins), 0);
  const filtered = filters.place || filters.category || filters.severity;
  const isHead = me.role === 'deptHead';

  const startOrContinue = async (item: QueueItem) => {
    if (item.incident.status === 'Reported') {
      setBusy(item.key);
      const r = await run((d, a, n) => startTriage(d, a, n, item.ref));
      setBusy(undefined);
      if (!r.ok) {
        toast({ status: 'error', message: r.message });
        return;
      }
    }
    navigate(`/incidents/${item.ref}?triage=1`);
  };

  const summary = total
    ? `${total} ${total === 1 ? 'item needs' : 'items need'} a decision${isHead ? ` · ${me.department}` : ''} · oldest waiting ${waited(oldest)}`
    : filtered
      ? 'No items match these filters.'
      : 'Nothing needs a decision right now.';

  return (
    <div className={s.page}>
      <header className={s.head}>
        <div>
          <h1 ref={heading} tabIndex={-1} className="t-headline-medium">
            Review queue
          </h1>
          <p className={`t-body-medium ${s.muted}`} aria-live="polite">
            {summary}
          </p>
        </div>
        <div className={s.filters} role="group" aria-label="Filter the queue">
          <FilterMenu
            label="Branch / Department"
            value={filters.place}
            options={isHead ? [] : [...departments, ...branches]}
            onChange={(v) => setFilters({ ...filters, place: v })}
            disabled={isHead}
          />
          <FilterMenu label="Category" value={filters.category} options={categories} onChange={(v) => setFilters({ ...filters, category: v })} />
          <FilterMenu label="Severity" value={filters.severity} options={severities} onChange={(v) => setFilters({ ...filters, severity: v })} />
          {filtered && (
            <Button variant="tertiary" size="sm" onClick={() => setFilters(noFilters)}>
              Clear filters
            </Button>
          )}
        </div>
      </header>

      {total === 0 && !filtered ? (
        <div className={s.emptyWrap}>
          <EmptyState
            icon="Success"
            title="You’re all caught up"
            action={
              <div className={s.emptyActions}>
                <Button variant="secondary" to="/incidents">
                  View incidents
                </Button>
                <Button variant="tertiary" to="/actions?status=overdue">
                  View overdue actions
                </Button>
              </div>
            }
          >
            New reports, submitted evidence and incidents ready to close will appear here.
          </EmptyState>
        </div>
      ) : (
        <>
          {groups.length > 1 && (
            <nav className={s.tiles} aria-label="Queue groups">
              {groups.map((g) => {
                const items = q[g];
                const old = items.reduce((m, x) => Math.max(m, x.waitingMins), 0);
                return (
                  <a key={g} href={`#group-${g}`} className={s.tile} onClick={(e) => jump(e, g)}>
                    <span className="t-label-medium">{groupCopy[g].title}</span>
                    <span className="t-data-large tabular">{items.length}</span>
                    <span className={`t-body-small ${s.muted}`}>{items.length ? `Oldest ${waited(old)}` : 'None waiting'}</span>
                  </a>
                );
              })}
            </nav>
          )}

          {groups.map((g) => (
            <Group key={g} group={g} items={q[g]} dept={me.department} isHead={isHead} busy={busy} onTriage={startOrContinue} />
          ))}

          {isHead && (
            <div className={s.note}>
              <Icon name="Info" size={20} />
              <p className="t-body-medium">Triage and closure are handled by the risk &amp; compliance team. Follow your department’s incidents in Incidents.</p>
              <Button variant="secondary" size="sm" to="/incidents">
                Open Incidents
              </Button>
            </div>
          )}
        </>
      )}
    </div>
  );
}

function jump(e: React.MouseEvent, g: QueueGroup) {
  e.preventDefault();
  const el = document.getElementById(`group-${g}`);
  el?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  el?.querySelector<HTMLElement>('h2')?.focus({ preventScroll: true });
}

function Group({ group, items, dept, isHead, busy, onTriage }: { group: QueueGroup; items: QueueItem[]; dept: string; isHead: boolean; busy?: string; onTriage: (i: QueueItem) => void }) {
  const copy = groupCopy[group];
  return (
    <section id={`group-${group}`} className={s.group} aria-labelledby={`h-${group}`}>
      <div className={s.groupHead}>
        <h2 id={`h-${group}`} tabIndex={-1} className="t-title-medium">
          {copy.title}
        </h2>
        <CountBadge count={items.length} tone="neutral" label={`${items.length} items`} />
      </div>
      <p className={`t-body-small ${s.muted}`}>{isHead && copy.head ? copy.head.replace('{dept}', dept) : copy.text}</p>
      {items.length === 0 ? (
        <p className={`t-body-medium ${s.none}`}>Nothing waiting here.</p>
      ) : (
        <Table caption={copy.title} minWidth={820}>
          <thead>
            <tr>
              <Th width={120}>Reference</Th>
              <Th>Item</Th>
              <Th width={120}>Severity</Th>
              <Th width={180}>Flags</Th>
              <Th width={96}>Waiting</Th>
              <Th width={190}>
                <span className="sr-only">Next step</span>
              </Th>
            </tr>
          </thead>
          <tbody>
            {items.map((it) => (
              <Tr key={it.key} className={it.ownWork ? s.own : undefined}>
                <Td type="link">
                  <Link className={`t-label-medium ${s.ref}`} to={it.action ? `/actions/${it.ref}` : `/incidents/${it.ref}`}>
                    {it.ref}
                  </Link>
                </Td>
                <Td>
                  <span className="t-body-medium-emphasized">{it.title}</span>
                  <span className={`t-body-small ${s.muted} ${s.meta}`}>{it.meta}</span>
                </Td>
                <Td type="badge">{it.severity ? <SeverityBadge severity={it.severity} size="sm" /> : <span className={`t-body-small ${s.faint}`}>Not set</span>}</Td>
                <Td type="badge">
                  <span className={s.flags}>
                    {it.overdueDays > 0 && <Flag flag="Overdue" label={`Overdue · ${it.overdueDays} ${it.overdueDays === 1 ? 'day' : 'days'}`} />}
                    {it.waitingLong && <Flag flag="Waiting long" label="Waiting long" />}
                    {it.ownWork && <Flag flag="Own work" label="Your own evidence" />}
                    {!it.overdueDays && !it.waitingLong && !it.ownWork && <span className={s.faint}>—</span>}
                  </span>
                </Td>
                <Td type="secondary">
                  <span className={`t-body-medium tabular ${it.waitingLong ? s.long : ''}`}>{waited(it.waitingMins)}</span>
                </Td>
                <Td type="badge" className={s.next}>
                  {group === 'triage' && (
                    <Button size="sm" loading={busy === it.key} onClick={() => onTriage(it)} aria-label={`${it.incident.status === 'In triage' ? 'Continue' : 'Start'} triage, ${it.ref}`}>
                      {it.incident.status === 'In triage' ? 'Continue triage' : 'Start triage'}
                    </Button>
                  )}
                  {group === 'evidence' &&
                    (it.ownWork ? (
                      <span className={`t-body-small ${s.muted}`}>Another reviewer must decide</span>
                    ) : (
                      <Button size="sm" variant="secondary" to={`/actions/${it.ref}?review=1`}>
                        Review evidence
                      </Button>
                    ))}
                  {group === 'closure' && (
                    <Button size="sm" variant="secondary" to={`/incidents/${it.ref}?decision=close`}>
                      Review for closure
                    </Button>
                  )}
                </Td>
              </Tr>
            ))}
          </tbody>
        </Table>
      )}
    </section>
  );
}

