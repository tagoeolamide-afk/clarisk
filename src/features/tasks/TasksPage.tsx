// T07 My tasks: work assigned to the person, most urgent first (MT-01). Each row names its type (MT-03), carries a
// return reason with it (D-071) and says the next step in words (MT-02). Reviews stay in the Review queue (MT-05).
import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { Button, CountBadge, EmptyState, Flag, SeverityBadge, StatusPill } from '../../components/ui';
import { Icon } from '../../components/icon/Icon';
import { person } from '../../domain/people';
import { daysBetween, formatTime } from '../../domain/time';
import { daysOverdue, isOverdue } from '../../domain/derive';
import type { Action, Incident, UpdateRequest } from '../../domain/types';
import { useDb, useNow } from '../../store/demo';
import { useCurrentPerson } from '../../store/session';
import { buildQueue, queueTotal } from '../review/queue';
import { buildTasks, nextStep, type Task } from './tasks';
import s from './Tasks.module.css';
import { WorkFlag } from '../actions/WorkStatus';

const short = (d: string) => formatTime(d, { year: false, time: false });
const plural = (n: number, w: string) => `${n} ${w}${n === 1 ? '' : 's'}`;

export function TasksPage() {
  const db = useDb();
  const now = useNow();
  const me = useCurrentPerson();
  const heading = useRef<HTMLHeadingElement>(null);
  const [showDone, setShowDone] = useState(false);
  useEffect(() => heading.current?.focus({ preventScroll: true }), []);

  const groups = buildTasks(db, me, now);
  const reviews = me.role === 'riskOfficer' || me.role === 'deptHead' ? queueTotal(buildQueue(db, me, now)) : 0;
  const active = groups.filter((g) => g.key !== 'done');
  const done = groups.find((g) => g.key === 'done');

  return (
    <div className={s.page}>
      <header className={s.head}>
        <h1 ref={heading} tabIndex={-1} className="t-headline-medium">
          My tasks
        </h1>
        <p className={`t-body-medium ${s.muted}`}>Work assigned to you · {formatTime(now)}</p>
      </header>

      {reviews > 0 && (
        <Link to="/review" className={s.queueCard}>
          <Icon name="Eye" size={20} />
          <span className="t-body-medium-emphasized">{plural(reviews, 'item')} waiting in your Review queue</span>
          <span className={`t-label-medium ${s.queueLink}`}>
            Open Review queue <Icon name="ArrowRight" size={16} />
          </span>
        </Link>
      )}

      {active.length === 0 ? (
        <EmptyState
          icon="Check"
          title="Nothing needs you right now"
          action={
            done ? (
              <Button variant="secondary" onClick={() => setShowDone(true)}>
                Show done ({done.items.length})
              </Button>
            ) : undefined
          }
        >
          When someone assigns you an action or asks you for an update, it appears here and you’ll get a notification.
        </EmptyState>
      ) : (
        active.map((g) => (
          <section key={g.key} className={s.group} aria-labelledby={`tg-${g.key}`}>
            <div className={s.groupHead}>
              <h2 id={`tg-${g.key}`} className="t-title-medium">
                {g.title}
              </h2>
              <CountBadge count={g.items.length} tone={g.key === 'attention' ? 'attention' : 'neutral'} />
              {g.note && <span className={`t-body-small ${s.muted}`}>{g.note}</span>}
            </div>
            <ul className={s.list}>
              {g.items.map((t, k) => (
                <TaskRow key={t.id} t={t} primary={g.key === 'attention' && k === 0} waiting={g.key === 'waiting'} />
              ))}
            </ul>
          </section>
        ))
      )}

      {done && (
        <section className={s.group} aria-labelledby="tg-done">
          <div className={s.groupHead}>
            <h2 id="tg-done" className="t-title-medium">
              Done
            </h2>
            <CountBadge count={done.items.length} tone="neutral" />
            <button type="button" className={`t-label-medium ${s.toggle}`} aria-expanded={showDone} aria-controls="tg-done-list" onClick={() => setShowDone(!showDone)}>
              {showDone ? 'Hide' : 'Show'} <Icon name={showDone ? 'ChevronUp' : 'ChevronDown'} size={16} />
            </button>
          </div>
          {showDone && (
            <ul id="tg-done-list" className={s.list}>
              {done.items.map((t) => (
                <TaskRow key={t.id} t={t} done />
              ))}
            </ul>
          )}
        </section>
      )}
    </div>
  );
}

function TaskRow({ t, primary, waiting, done }: { t: Task; primary?: boolean; waiting?: boolean; done?: boolean }) {
  if (t.kind === 'update') return <UpdateRow u={t.request} done={done} />;
  if (t.kind === 'investigation') return <InvestigationRow i={t.incident} />;
  return <ActionRow a={t.action} primary={primary} waiting={waiting} done={done} />;
}

function ActionRow({ a, primary, waiting, done }: { a: Action; primary?: boolean; waiting?: boolean; done?: boolean }) {
  const db = useDb();
  const now = useNow();
  const inc = db.incidents[a.incidentRef];
  const last = a.evidence[a.evidence.length - 1];
  const returned = a.status === 'Changes requested' && last?.decision?.type === 'returned';
  const late = isOverdue(a, now);
  const step = nextStep(a);
  const to = `/actions/${a.id}${a.status === 'Changes requested' ? '?do=submit' : a.status === 'In progress' ? '?do=progress' : ''}`;
  return (
    <li className={s.row}>
      <div className={s.main}>
        <p className={s.titleLine}>
          <span className={`t-label-small-emphasized ${s.type}`}>Action</span>
          <Link to={`/actions/${a.id}`} className={`t-label-medium ${s.ref}`}>
            {a.id}
          </Link>
          <span className="t-body-medium-emphasized">{a.title}</span>
        </p>
        <p className={`t-body-small ${s.muted}`}>
          {a.incidentRef}
          {inc ? ` · ${inc.title}` : ''} · {waiting ? `Submitted v${last?.v} ${short(last?.submittedAt ?? a.createdAt)}` : `Reviewer ${person(a.reviewerId).short}`}
        </p>
        {returned && !done && (
          <p className={`t-body-small ${s.reason}`}>
            Returned {formatTime(last.decision!.at, { year: false })} — “{last.decision!.reason}”
          </p>
        )}
      </div>
      <div className={s.status}>
        <StatusPill status={a.status} detail={a.status === 'Evidence submitted' ? `v${a.evidence.length}` : undefined} />
        <WorkFlag a={a} />
        {late && <Flag flag="Overdue" label={`Overdue · ${plural(daysOverdue(a, now), 'day')}`} />}
      </div>
      <p className={`t-body-medium ${s.due} ${late ? s.late : ''}`}>Due {short(a.dueDate)}</p>
      <div className={s.next}>
        {done ? (
          <Button size="sm" variant="tertiary" to={`/actions/${a.id}`}>
            Open
          </Button>
        ) : waiting ? (
          <span className={`t-body-small ${s.muted}`}>Waiting for {person(a.reviewerId).short}</span>
        ) : (
          <Button size="sm" variant={primary ? 'primary' : 'secondary'} to={step === 'Open' ? `/actions/${a.id}` : to}>
            {step}
          </Button>
        )}
      </div>
    </li>
  );
}

function UpdateRow({ u, done }: { u: UpdateRequest; done?: boolean }) {
  const now = useNow();
  const from = person(u.sentBy);
  const late = !u.reply && u.replyBy < now.slice(0, 10);
  const left = daysBetween(now, u.replyBy);
  return (
    <li className={s.row}>
      <div className={s.main}>
        <p className={s.titleLine}>
          <span className={`t-label-small-emphasized ${s.type}`}>Update request</span>
          <Link to={`/tasks/requests/${u.id}`} className={`t-label-medium ${s.ref}`}>
            {u.id}
          </Link>
          <span className="t-body-medium-emphasized">Update requested by {from.name}</span>
        </p>
        <p className={`t-body-small ${s.muted}`}>
          {plural(u.actionIds.length, `overdue ${u.department} action`)} · Received {formatTime(u.sentAt, { year: false })}
        </p>
        {!done && <p className={`t-body-small ${s.quote}`}>“{u.message}”</p>}
      </div>
      <div className={s.status}>
        {u.reply ? <span className={`t-label-small ${s.tag}`}>Replied {short(u.reply.at)}</span> : late ? <Flag flag="Overdue" label="Reply overdue" /> : <span className={`t-label-small ${s.tag}`}>{left <= 1 ? `Reply due ${left === 0 ? 'today' : 'tomorrow'}` : 'Awaiting your reply'}</span>}
      </div>
      <p className={`t-body-medium ${s.due} ${late ? s.late : ''}`}>Reply by {short(u.replyBy)}</p>
      <div className={s.next}>
        <Button size="sm" variant={done ? 'tertiary' : 'primary'} to={`/tasks/requests/${u.id}`}>
          {done ? 'View reply' : 'Reply'}
        </Button>
      </div>
    </li>
  );
}

function InvestigationRow({ i }: { i: Incident }) {
  return (
    <li className={s.row}>
      <div className={s.main}>
        <p className={s.titleLine}>
          <span className={`t-label-small-emphasized ${s.type}`}>Investigation</span>
          <Link to={`/incidents/${i.ref}`} className={`t-label-medium ${s.ref}`}>
            {i.ref}
          </Link>
          <span className="t-body-medium-emphasized">{i.title}</span>
        </p>
        <p className={`t-body-small ${s.muted}`}>
          {i.branch} · reported {short(i.reportedAt)}
          {i.investigation.rootCause ? ` · root cause ${i.investigation.rootCause.state.toLowerCase()}` : ' · no root cause yet'}
        </p>
      </div>
      <div className={s.status}>
        <StatusPill status={i.status} />
        {i.severity && <SeverityBadge severity={i.severity} size="sm" />}
      </div>
      <p className={`t-body-medium ${s.due} ${s.muted}`}>No due date</p>
      <div className={s.next}>
        <Button size="sm" variant="secondary" to={`/incidents/${i.ref}?tab=investigation`}>
          Continue
        </Button>
      </div>
    </li>
  );
}
