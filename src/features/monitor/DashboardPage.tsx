// T01 Dashboard (F06 part A, F08 step 6, F09): the essentials first (what needs you, three key figures, who is late),
// detail behind a click (Show all, Columns, info icons, chart views). Filters live in the URL and every figure,
// chart and list uses them; the register opens with the same scope. Summaries only: nothing here changes a record.
import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import * as Popover from '@radix-ui/react-popover';
import { Icon } from '../../components/icon/Icon';
import { Button, Card, CountBadge, EmptyState, FilterMenu, Flag, IconButton, Menu, Modal, SeverityBadge, StatusPill, Table, Td, Th, Tr, toast, type SortDir } from '../../components/ui';
import { visibleIncidents } from '../../domain/access';
import { daysOverdue, isOverdue } from '../../domain/derive';
import { branches, departments, person } from '../../domain/people';
import { addDays, formatTime } from '../../domain/time';
import type { Action, Department, Incident, UpdateRequest } from '../../domain/types';
import { useDb, useNow } from '../../store/demo';
import { useCurrentPerson } from '../../store/session';
import {
  activeFilters,
  byUrgency,
  categories,
  countBy,
  departmentRows,
  escalatedTo,
  groups,
  inScope,
  overdueWeekAgo,
  periods,
  readScope,
  requestState,
  scopeKeys,
  scopeNames,
  scopeQuery,
  scoped,
  severities,
  weekly,
  type DeptRow,
  type Scope,
} from './metrics';
import { RequestUpdateDialog } from './RequestUpdateDialog';
import s from './Monitor.module.css';
import { WorkFlag } from '../actions/WorkStatus';

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
const TOP = 4;

export function DashboardPage() {
  const db = useDb();
  const now = useNow();
  const me = useCurrentPerson();
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const heading = useRef<HTMLHeadingElement>(null);
  const scope = readScope(params);
  const filters = activeFilters(scope);
  const filtered = filters.length > 0;
  const [more, setMore] = useState(!!(scope.category || scope.department));
  const [request, setRequest] = useState<{ department: Department; actions: Action[] } | null>(null);
  const [viewing, setViewing] = useState<UpdateRequest | null>(null);
  const isHead = me.role === 'deptHead';
  const canRequest = me.role === 'executive' || me.role === 'riskOfficer';

  useEffect(() => heading.current?.focus({ preventScroll: true }), []);

  const sc = useMemo(() => scoped(db, me, scope, now), [db, me, now, params]); // eslint-disable-line react-hooks/exhaustive-deps
  const setScope = (k: keyof Scope, v: string) => {
    const next = new URLSearchParams(params);
    if (v) next.set(k, v);
    else next.delete(k);
    setParams(next, { replace: true });
  };
  const clearAll = () => {
    const next = new URLSearchParams(params);
    scopeKeys.filter((k) => k !== 'period').forEach((k) => next.delete(k));
    setParams(next, { replace: true });
  };
  const pending = (d: Department) => db.updateRequests.find((r) => r.department === d && !r.reply);
  const openRequest = (department: Department, actions: Action[]) => {
    const p = pending(department);
    if (p) setViewing(p);
    else setRequest({ department, actions });
  };
  const copyLink = () => {
    void navigator.clipboard?.writeText(`${location.origin}/dashboard${scopeQuery(scope)}`).catch(() => undefined);
    toast({ status: 'success', message: 'Link copied. It opens the dashboard with these filters.' });
  };

  const scopeText = filters.length ? filters.map((f) => scope[f.key]).join(' · ') : isHead ? `${me.department} incidents` : 'All incidents';

  return (
    <div className={s.page}>
      <header className={s.head}>
        <div>
          <h1 ref={heading} tabIndex={-1} className="t-headline-medium">
            Dashboard
          </h1>
          <p className={`t-body-small ${s.muted}`}>
            {scopeText}
            {scope.period ? ` · ${scope.period}` : ''} · as of {formatTime(now)}
          </p>
        </div>
        <div className={s.headFilters} role="group" aria-label="Dashboard filters">
          <FilterMenu label="Period" allLabel="All time" value={scope.period} options={periods} onChange={(v) => setScope('period', v)} />
          <FilterMenu label="Severity" clearable value={scope.severity} options={severities} onChange={(v) => setScope('severity', v)} />
          <FilterMenu label="Branch" clearable value={scope.branch} options={branches} onChange={(v) => setScope('branch', v)} />
          {more && <FilterMenu label="Category" clearable value={scope.category} options={categories} onChange={(v) => setScope('category', v)} />}
          {more && !isHead && <FilterMenu label="Department" clearable value={scope.department} options={departments.map((d) => d.name)} onChange={(v) => setScope('department', v)} />}
          <IconButton icon="Filter" variant="secondary" label={more ? 'Fewer filters' : 'More filters'} aria-pressed={more} onClick={() => setMore(!more)} />
          <Menu
            label="Dashboard options"
            trigger={<IconButton icon="More" variant="secondary" label="More options" />}
            items={[
              { label: 'Open the register with these filters', onSelect: () => navigate(`/incidents${scopeQuery(scope)}`) },
              { label: 'Copy link to this view', onSelect: copyLink },
            ]}
          />
        </div>
      </header>

      {filtered && (
        <div className={s.scopeBar} role="status">
          <Icon name="Info" size={16} />
          <p className="t-body-small">
            <span className="t-label-medium">Showing {filters.map((f) => f.label).join(' · ')}</span> <span className={s.muted}>Every figure below uses these filters.</span>
          </p>
          <button type="button" className={`t-label-medium ${s.linkBtn}`} onClick={clearAll}>
            Clear all filters
          </button>
        </div>
      )}

      {sc.incidents.length === 0 && filtered ? (
        <NoMatch scope={scope} setScope={setScope} clearAll={clearAll} />
      ) : (
        <>
          {(me.role === 'executive' || escalatedTo(db, me).length > 0 || db.updateRequests.some((r) => r.sentBy === me.id)) && <NeedsYou onView={setViewing} />}
          <KeyFigures sc={sc} scope={scope} />
          {filtered ? (
            <>
              <Outstanding sc={sc} scope={scope} canRequest={canRequest} onRequest={openRequest} />
              <Collapsible title="Trends and breakdown" note={`Status, category and weekly trend for these ${sc.incidents.length}`}>
                <Trends incidents={sc.incidents} bare />
              </Collapsible>
            </>
          ) : (
            <div className={s.twoCol}>
              <Departments rows={departmentRows(sc, now)} canRequest={canRequest} pending={pending} onRequest={openRequest} />
              <Trends incidents={sc.incidents} />
            </div>
          )}
        </>
      )}

      {request && <RequestUpdateDialog department={request.department} actions={request.actions} open onOpenChange={(o) => !o && setRequest(null)} />}
      {viewing && <RequestView r={viewing} onClose={() => setViewing(null)} />}
    </div>
  );
}

/* ── Needs you ─────────────────────────────────────────── */
function NeedsYou({ onView }: { onView: (r: UpdateRequest) => void }) {
  const db = useDb();
  const now = useNow();
  const me = useCurrentPerson();
  const [open, setOpen] = useState(false);
  const esc = escalatedTo(db, me);
  const mine = db.updateRequests.filter((r) => r.sentBy === me.id).sort((a, b) => b.sentAt.localeCompare(a.sentAt));
  const waiting = mine.filter((r) => !r.reply);
  const attention = mine.filter((r) => requestState(r, now) !== 'Awaiting reply');
  const count = esc.length + attention.length;
  const first = esc[0];
  return (
    <section className={s.needs} aria-labelledby="needs-you">
      <div className={s.needsRow}>
        <h2 id="needs-you" className="t-title-small">
          Needs you
        </h2>
        {count > 0 && <CountBadge count={count} />}
        <span className={s.needsSep} aria-hidden="true" />
        {first ? (
          <span className={s.needsFirst}>
            {first.severity && <SeverityBadge severity={first.severity} size="sm" />}
            <span className="t-label-medium">
              {first.ref} · {first.title}
            </span>
            <span className={`t-body-small ${s.muted}`}>
              Escalated to you by {person(first.escalation!.by).short}, {formatTime(first.escalation!.at, { year: false, time: false })} · {first.escalation!.acknowledgedAt ? 'acknowledged' : 'not acknowledged yet'}
            </span>
          </span>
        ) : (
          <span className={`t-body-small ${s.muted} ${s.needsFirst}`}>Nothing escalated to you</span>
        )}
        <span className={`t-body-small ${s.muted} ${s.needsCount}`}>{plural(waiting.length, 'update request')} waiting</span>
        <IconButton icon={open ? 'ChevronUp' : 'ChevronDown'} variant="secondary" size="sm" label={open ? 'Hide what needs you' : 'Show what needs you'} aria-expanded={open} onClick={() => setOpen(!open)} />
      </div>
      {open && (
        <div className={s.needsBody}>
          <h3 className={`t-label-small-emphasized ${s.overline}`}>Escalated to you</h3>
          {esc.length === 0 ? (
            <p className={`t-body-small ${s.muted}`}>Nothing is escalated to you.</p>
          ) : (
            <ul className={s.list}>
              {esc.map((i) => (
                <li key={i.ref} className={s.listItem}>
                  {i.severity && <SeverityBadge severity={i.severity} size="sm" />}
                  <span className={s.grow}>
                    <span className="t-label-medium">
                      {i.ref} · {i.title}
                    </span>
                    <span className={`t-body-small ${s.muted} ${s.block}`}>
                      {person(i.escalation!.by).short} · {formatTime(i.escalation!.at, { year: false })} · {i.escalation!.urgency}
                      {i.escalation!.acknowledgedAt ? ` · acknowledged ${formatTime(i.escalation!.acknowledgedAt, { year: false })}` : ' · not acknowledged yet'}
                    </span>
                  </span>
                  <Button size="sm" variant="secondary" to={`/incidents/${i.ref}`}>
                    {i.escalation!.acknowledgedAt ? 'Open summary' : 'Review and acknowledge'}
                  </Button>
                </li>
              ))}
            </ul>
          )}
          <h3 className={`t-label-small-emphasized ${s.overline}`}>Your update requests</h3>
          {mine.length === 0 ? (
            <div className={s.emptyBox}>
              <p className="t-label-medium">No open requests</p>
              <p className={`t-body-small ${s.muted}`}>Use Request update on a department row. Requests and replies appear here.</p>
            </div>
          ) : (
            <ul className={s.list}>
              {mine.map((r) => (
                <RequestItem key={r.id} r={r} onView={() => onView(r)} />
              ))}
            </ul>
          )}
        </div>
      )}
    </section>
  );
}

function RequestItem({ r, onView }: { r: UpdateRequest; onView: () => void }) {
  const now = useNow();
  const st = requestState(r, now);
  const head = person(r.headId);
  return (
    <li className={`${s.listItem} ${st === 'Reply overdue' ? s.itemLate : ''}`}>
      <span className={s.grow}>
        <span className="t-label-medium">
          {r.department} · {head.name}
        </span>
        <span className={`t-body-small ${s.muted} ${s.block}`}>
          {r.reply
            ? `Replied ${formatTime(r.reply.at, { year: false })} · “${r.reply.text.length > 70 ? `${r.reply.text.slice(0, 70)}…` : r.reply.text}”`
            : st === 'Reply overdue'
              ? `Sent ${formatTime(r.sentAt, { year: false, time: false })} · reply was due ${formatTime(r.replyBy, { year: false, time: false })}`
              : `Sent ${formatTime(r.sentAt, { year: false })} · reply by ${formatTime(r.replyBy, { year: false, time: false })} · ${plural(r.actionIds.length, 'action')}`}
        </span>
      </span>
      <Flag flag={st === 'Reply received' ? 'Replied' : st === 'Reply overdue' ? 'Overdue' : 'Waiting long'} label={st} />
      <Button size="sm" variant="secondary" onClick={onView}>
        {r.reply ? 'Read reply' : 'View'}
      </Button>
    </li>
  );
}

function RequestView({ r, onClose }: { r: UpdateRequest; onClose: () => void }) {
  const db = useDb();
  const now = useNow();
  const st = requestState(r, now);
  const head = person(r.headId);
  return (
    <Modal
      open
      onOpenChange={(o) => !o && onClose()}
      title={`Update request · ${r.department}`}
      subtitle={`To ${head.name} · sent ${formatTime(r.sentAt, { year: false })} · reply by ${formatTime(r.replyBy, { year: false, time: false })}`}
      width={640}
      note="View only. Records are changed by reviewers."
      footer={
        <>
          <Button variant="secondary" to={`/tasks/requests/${r.id}`}>
            Open full request
          </Button>
          <Button variant="primary" onClick={onClose}>
            Close
          </Button>
        </>
      }
    >
      <div className={s.dialogBody}>
        <Flag flag={st === 'Reply received' ? 'Replied' : st === 'Reply overdue' ? 'Overdue' : 'Waiting long'} label={st} />
        <div className={s.quote}>
          <p className="t-label-small-emphasized">Your message</p>
          <p className="t-body-medium">{r.message}</p>
        </div>
        {r.reply ? (
          <div className={s.quote}>
            <p className="t-label-small-emphasized">
              {head.name}’s reply · {formatTime(r.reply.at, { year: false })}
            </p>
            <p className="t-body-medium">{r.reply.text}</p>
            <p className="t-body-small">
              {r.reply.reasons.join(' · ')} · recovery by {formatTime(r.reply.recoveryDate, { year: false, time: false })}
              {r.reply.help ? ` · help needed: ${r.reply.help}` : ''}
            </p>
          </div>
        ) : (
          <p className={`t-body-small ${s.muted}`}>
            {st === 'Reply overdue' ? `The reply was due ${formatTime(r.replyBy, { year: false, time: false })}. ${head.name.split(' ')[0]} has been sent a reminder.` : `${head.name.split(' ')[0]} sees this in My tasks. You’ll be notified when they reply.`}
          </p>
        )}
        <ul className={s.plainList}>
          {r.actionIds.map((id) => {
            const a = db.actions[id];
            if (!a) return null;
            return (
              <li key={id} className="t-body-small">
                <span className="t-label-medium">{id}</span> {a.title} · {person(a.ownerId).short} · <StatusPill status={a.status} /> {isOverdue(a, now) && <Flag flag="Overdue" label={plural(daysOverdue(a, now), 'day')} />}
              </li>
            );
          })}
        </ul>
      </div>
    </Modal>
  );
}

/* ── Key figures ───────────────────────────────────────── */
function KeyFigures({ sc, scope }: { sc: ReturnType<typeof scoped>; scope: Scope }) {
  const db = useDb();
  const now = useNow();
  const g = groups(sc.incidents);
  const total = sc.incidents.length;
  const critical = sc.incidents.filter((i) => i.severity === 'Critical');
  const critOpen = critical.filter((i) => i.status !== 'Closed').length;
  const overdue = sc.overdue.slice().sort(byUrgency(now));
  const delta = overdue.length - overdueWeekAgo(sc.actions, now);
  const depts = new Set(overdue.map((a) => a.department)).size;
  const oldest = overdue[0];
  const one = overdue.length === 1 ? overdue[0] : undefined;
  const q = (extra: Record<string, string>) => `/incidents${scopeQuery({ ...scope, ...Object.fromEntries(Object.keys(extra).map((k) => [k, ''])) } as Scope, extra)}`;
  const weekAgoDay = addDays(now.slice(0, 10), -7);
  const bar = [
    { key: 'Open', n: g.Open, cls: s.segOpen },
    { key: 'Under investigation', n: g['Under investigation'], cls: s.segInv },
    { key: 'Closed', n: g.Closed, cls: s.segClosed },
  ] as const;
  return (
    <section className={s.kpis} aria-label="Key figures">
      <div className={s.kpi}>
        <span className={`t-label-medium ${s.kpiLabel}`}>
          Critical
          <InfoPopover title="Critical" label="About Critical">
            <p className="t-body-small">Incidents rated Critical in this view, open or closed.</p>
          </InfoPopover>
        </span>
        <span className="t-data-large tabular">{critical.length}</span>
        <span className={`t-body-small ${s.muted}`}>{critical.length ? `${critOpen} still open` : scope.severity && scope.severity !== 'Critical' ? `None at ${scope.severity}` : 'None in this view'}</span>
        {critical.length > 0 && (
          <Link className={`t-label-medium ${s.kpiLink}`} to={q({ severity: 'Critical' })}>
            View the {critical.length}
          </Link>
        )}
      </div>
      <div className={s.kpi}>
        <span className={`t-label-medium ${s.kpiLabel}`}>
          Overdue actions
          <InfoPopover title="Overdue actions" label="About overdue actions">
            <p className="t-body-small">Actions past their due date that are not yet approved. Counted per action, not per incident.</p>
            <dl className={s.infoRows}>
              <dt>Change</dt>
              <dd>
                {delta >= 0 ? '+' : ''}
                {delta} vs last week ({overdue.length - delta} on {formatTime(weekAgoDay, { year: false, time: false })})
              </dd>
              <dt>Oldest</dt>
              <dd>{oldest ? `${plural(daysOverdue(oldest, now), 'day')} · ${oldest.id}, ${oldest.department}` : '—'}</dd>
              <dt>Departments</dt>
              <dd>
                {depts} of {departments.length} have at least one
              </dd>
            </dl>
          </InfoPopover>
        </span>
        <span className={s.valueRow}>
          <span className="t-data-large tabular">{overdue.length}</span>
          {one ? <Flag flag="Overdue" label={`${plural(daysOverdue(one, now), 'day')} late`} /> : delta > 0 && <Flag flag="Overdue" label={`+${delta} this week`} />}
        </span>
        <span className={`t-body-small ${s.muted}`}>
          {one ? `${one.id} · ${db.incidents[one.incidentRef]?.branch ?? one.department}` : overdue.length ? `Across ${plural(depts, 'department')}` : 'Nothing overdue'}
        </span>
        {overdue.length > 0 && (
          <Link className={`t-label-medium ${s.kpiLink}`} to={q({ overdue: '1', sort: 'overdue' })}>
            {one ? 'View it' : `View the ${overdue.length}`}
          </Link>
        )}
      </div>
      <div className={`${s.kpi} ${s.kpiWide}`}>
        <span className={s.totalRow}>
          <span className="t-data-large tabular">{total}</span>
          <span className={`t-body-medium ${s.muted}`}>{total === 1 ? 'incident' : 'incidents'}</span>
          <span className={s.pushRight}>
            <InfoPopover title="Incidents" label="About the incident total">
              <p className="t-body-small">Every incident in this view, by stage. Open + Under investigation + Closed = total. Select a stage to open those incidents in the register.</p>
            </InfoPopover>
          </span>
        </span>
        <div className={s.stack} role="img" aria-label={bar.map((b) => `${b.key} ${b.n}`).join(', ')}>
          {bar.map((b) => (b.n ? <span key={b.key} className={b.cls} style={{ flexGrow: b.n }} /> : null))}
        </div>
        <ul className={s.legend}>
          {bar.map((b) => (
            <li key={b.key} className="t-body-small">
              <span className={`${s.dot} ${b.cls}`} aria-hidden="true" />
              <Link to={`/incidents${scopeQuery(scope, { group: b.key })}`} className={s.legendLink}>
                {b.key} <span className="t-label-medium tabular">{b.n}</span>
              </Link>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}

/* ── Overdue actions by department ─────────────────────── */
function Departments({ rows, canRequest, pending, onRequest }: { rows: DeptRow[]; canRequest: boolean; pending: (d: Department) => UpdateRequest | undefined; onRequest: (d: Department, a: Action[]) => void }) {
  const [all, setAll] = useState(false);
  const [extra, setExtra] = useState(false);
  const shown = all ? rows : rows.slice(0, TOP);
  return (
    <Card
      title={
        <>
          Overdue actions by department{' '}
          <span className={`t-body-small ${s.muted} ${s.titleNote}`}>
            {all ? `All ${rows.length}` : `Top ${Math.min(TOP, rows.length)} of ${rows.length}`}
            {extra ? ' · 2 extra columns on: Open, Oldest overdue' : ''}
          </span>
        </>
      }
      actions={<IconButton icon="Columns" size="sm" label={extra ? 'Hide Open and Oldest overdue columns' : 'Show Open and Oldest overdue columns'} aria-pressed={extra} onClick={() => setExtra(!extra)} />}
    >
      <Table caption="Overdue actions by department" minWidth={extra ? 640 : 440}>
        <thead>
          <tr>
            <Th>Department</Th>
            <Th>Head</Th>
            {extra && (
              <Th align="right" width={70}>
                Open
              </Th>
            )}
            {extra && <Th width={120}>Oldest overdue</Th>}
            <Th width={116}>Overdue</Th>
            {canRequest && <Th width={136}>Action</Th>}
          </tr>
        </thead>
        <tbody>
          {shown.map((r) => {
            const p = pending(r.department);
            return (
              <Tr key={r.department}>
                <Td className={s.fit}>{r.department}</Td>
                <Td className={s.fit}>{person(r.headId).name}</Td>
                {extra && <Td type="number">{r.open}</Td>}
                {extra && <Td type="badge">{r.oldest ? plural(r.oldest, 'day') : '—'}</Td>}
                <Td type="badge">
                  <Flag flag={r.overdue.length ? 'Overdue' : 'None'} label={`Overdue · ${r.overdue.length}`} />
                </Td>
                {canRequest && (
                  <Td type="badge">
                    {p ? (
                      <Button size="sm" variant="tertiary" onClick={() => onRequest(r.department, r.overdue)}>
                        View request
                      </Button>
                    ) : (
                      <Button size="sm" variant="secondary" disabled={!r.overdue.length} onClick={() => onRequest(r.department, r.overdue)}>
                        Request update
                      </Button>
                    )}
                  </Td>
                )}
              </Tr>
            );
          })}
        </tbody>
      </Table>
      {rows.length > TOP && (
        <button type="button" className={`t-label-medium ${s.linkBtn} ${s.below}`} onClick={() => setAll(!all)}>
          {all ? `Show top ${TOP}` : `Show all ${rows.length} departments`}
        </button>
      )}
    </Card>
  );
}

/* ── Outstanding actions (filtered view) ───────────────── */
type SortKey = 'id' | 'title' | 'incident' | 'owner' | 'due' | 'status' | 'overdue';
const OUT_SHOWN = 8;

function Outstanding({ sc, scope, canRequest, onRequest }: { sc: ReturnType<typeof scoped>; scope: Scope; canRequest: boolean; onRequest: (d: Department, a: Action[]) => void }) {
  const now = useNow();
  const [sort, setSort] = useState<{ key: SortKey; dir: SortDir }>({ key: 'overdue', dir: 'descending' });
  const [all, setAll] = useState(false);
  const value = (a: Action, k: SortKey): string | number =>
    k === 'id' ? a.id : k === 'title' ? a.title : k === 'incident' ? a.incidentRef : k === 'owner' ? person(a.ownerId).short : k === 'due' ? a.dueDate : k === 'status' ? a.status : daysOverdue(a, now);
  const rows = sc.open.slice().sort((a, b) => {
    if (sort.key === 'overdue') return (sort.dir === 'descending' ? 1 : -1) * byUrgency(now)(a, b);
    const x = value(a, sort.key);
    const y = value(b, sort.key);
    const c = typeof x === 'number' && typeof y === 'number' ? x - y : String(x).localeCompare(String(y), undefined, { numeric: true });
    return sort.dir === 'ascending' ? c : -c;
  });
  const shown = all ? rows : rows.slice(0, OUT_SHOWN);
  const th = (k: SortKey, label: string, width?: number) => (
    <Th
      width={width}
      sort={sort.key === k ? sort.dir : 'none'}
      onSort={() => setSort({ key: k, dir: sort.key === k && sort.dir === 'descending' ? 'ascending' : 'descending' })}
    >
      {label}
    </Th>
  );
  // Request update goes to the head of the department with the most overdue actions in this view.
  const byDept = new Map<Department, Action[]>();
  for (const a of sc.overdue.slice().sort(byUrgency(now))) byDept.set(a.department, [...(byDept.get(a.department) ?? []), a]);
  const target = [...byDept.entries()].sort((a, b) => b[1].length - a[1].length)[0];
  const sortNote = sort.key === 'overdue' && sort.dir === 'descending' ? 'overdue first' : `sorted by ${sort.key}`;
  return (
    <Card
      title={
        <>
          Outstanding actions{' '}
          <span className={`t-body-small ${s.muted} ${s.titleNote}`}>
            {sc.open.length} open · {sc.overdue.length} overdue · {sortNote}
          </span>
        </>
      }
    >
      {rows.length === 0 ? (
        <p className={`t-body-medium ${s.muted}`}>No open actions for these incidents.</p>
      ) : (
        <Table caption="Outstanding actions" minWidth={820}>
          <thead>
            <tr>
              {th('id', 'Action', 110)}
              {th('title', 'Title')}
              {th('incident', 'Incident', 100)}
              {th('owner', 'Owner', 100)}
              {th('due', 'Due', 80)}
              {th('status', 'Status', 170)}
              {th('overdue', 'Overdue', 150)}
            </tr>
          </thead>
          <tbody>
            {shown.map((a) => (
              <Tr key={a.id}>
                <Td type="badge" className="t-label-medium">
                  {a.id}
                </Td>
                <Td>{a.title}</Td>
                <Td type="link">
                  <Link to={`/incidents/${a.incidentRef}`}>{a.incidentRef}</Link>
                </Td>
                <Td type="badge">{person(a.ownerId).short}</Td>
                <Td type="badge">{formatTime(a.dueDate, { year: false, time: false })}</Td>
                <Td type="badge">
                  <span className={s.statusStack}>
                    <StatusPill status={a.status} />
                    <WorkFlag a={a} />
                  </span>
                </Td>
                <Td type="badge">{isOverdue(a, now) ? <Flag flag="Overdue" label={`Overdue · ${plural(daysOverdue(a, now), 'day')}`} /> : <span className={`t-label-small ${s.onTime}`}>On time</span>}</Td>
              </Tr>
            ))}
          </tbody>
        </Table>
      )}
      {rows.length > OUT_SHOWN && (
        <button type="button" className={`t-label-medium ${s.linkBtn} ${s.below}`} onClick={() => setAll(!all)}>
          {all ? 'Show fewer' : `Show all ${rows.length}`}
        </button>
      )}
      <div className={s.cardFoot}>
        <p className={`t-body-small ${s.muted}`}>Summaries only. Records are changed by reviewers (D-018, D-019).</p>
        {canRequest && (
          <Button variant="secondary" disabled={!target} onClick={() => target && onRequest(target[0], target[1])}>
            Request update
          </Button>
        )}
        <Button variant="primary" to={`/incidents${scopeQuery(scope, { sort: 'overdue' })}`}>
          Open {sc.incidents.length === 1 ? 'it' : `these ${sc.incidents.length}`} in the register
        </Button>
      </div>
    </Card>
  );
}

/* ── Trends ────────────────────────────────────────────── */
type View = 'weekly' | 'severity' | 'category';

function Trends({ incidents, bare }: { incidents: Incident[]; bare?: boolean }) {
  const now = useNow();
  const [view, setView] = useState<View>('weekly');
  const weeks = weekly(incidents, now);
  const max = Math.max(1, ...weeks.map((w) => w.count));
  const sev = countBy(incidents, severities, (i) => i.severity);
  const cat = countBy(incidents, categories, (i) => i.category);
  const title = view === 'weekly' ? 'Incidents per week' : view === 'severity' ? 'Incidents by severity' : 'Incidents by category';
  const note = view === 'weekly' ? 'Last 12 weeks' : `All ${incidents.length}`;
  const sevClass: Record<string, string> = { Critical: s.barCritical, High: s.barHigh, Medium: s.barMedium, Low: s.barLow };

  const body = (
    <>
      <div className={s.viewTabs} role="tablist" aria-label="Chart view">
        {(
          [
            ['weekly', 'Weekly'],
            ['severity', 'By severity'],
            ['category', 'By category'],
          ] as const
        ).map(([v, label]) => (
          <button key={v} type="button" role="tab" aria-selected={view === v} className={`t-label-medium ${s.viewTab} ${view === v ? s.viewTabOn : ''}`} onClick={() => setView(v)}>
            {label}
          </button>
        ))}
      </div>
      {view === 'weekly' ? (
        <figure className={s.chart} aria-label={`${title}, ${note}: ${weeks.map((w) => `${formatTime(w.start, { year: false, time: false })} ${w.count}`).join(', ')}`} role="img">
          <div className={s.columns}>
            {weeks.map((w, k) => (
              <div key={w.start} className={s.column}>
                <span className={`t-label-small tabular ${k === weeks.length - 1 ? s.colValueNow : s.colValue}`}>{w.count}</span>
                <span className={`${s.colBar} ${k === weeks.length - 1 ? s.colBarNow : ''}`} style={{ height: `${(w.count / max) * 100}%` }} />
              </div>
            ))}
          </div>
          <figcaption className={`t-body-small ${s.muted} ${s.axis}`}>
            <span>{formatTime(weeks[0].start, { year: false, time: false })}</span>
            <span>Last 7 days</span>
          </figcaption>
        </figure>
      ) : (
        <ul className={s.hbars} aria-label={`${title}, ${note}`}>
          {(view === 'severity' ? sev : cat).map((r) => (
            <li key={r.key} className={s.hbar}>
              <span className="t-body-small">{r.key}</span>
              <span className={s.hbarTrack}>
                <span className={`${s.hbarFill} ${view === 'severity' ? sevClass[r.key] : ''}`} style={{ width: `${(r.count / Math.max(1, ...(view === 'severity' ? sev : cat).map((x) => x.count))) * 100}%` }} />
              </span>
              <span className="t-label-medium tabular">{r.count}</span>
            </li>
          ))}
        </ul>
      )}
    </>
  );
  if (bare) return body;
  return (
    <Card
      title={
        <>
          {title} <span className={`t-body-small ${s.muted} ${s.titleNote}`}>{note}</span>
        </>
      }
    >
      {body}
    </Card>
  );
}

function Collapsible({ title, note, children }: { title: string; note: string; children: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  return (
    <section className={s.collapsible} aria-labelledby="trends-title">
      <div className={s.collapsibleHead}>
        <h2 id="trends-title" className="t-title-small">
          {title} <span className={`t-body-small ${s.muted} ${s.titleNote}`}>{note}</span>
        </h2>
        <IconButton icon={open ? 'ChevronUp' : 'ChevronDown'} variant="secondary" size="sm" label={open ? `Hide ${title.toLowerCase()}` : `Show ${title.toLowerCase()}`} aria-expanded={open} onClick={() => setOpen(!open)} />
      </div>
      {open && <div className={s.collapsibleBody}>{children}</div>}
    </section>
  );
}

/* ── No match ──────────────────────────────────────────── */
function NoMatch({ scope, setScope, clearAll }: { scope: Scope; setScope: (k: keyof Scope, v: string) => void; clearAll: () => void }) {
  const db = useDb();
  const now = useNow();
  const me = useCurrentPerson();
  // The narrowest filter is the one whose removal brings back the most incidents.
  const visible = useMemo(() => visibleIncidents(me, db), [db, me]);
  const options = scopeKeys
    .filter((k) => scope[k])
    .map((k) => {
      const without = { ...scope, [k]: '' };
      return { key: k, without, n: visible.filter((i) => inScope(i, without, now)).length };
    })
    .filter((o) => o.n > 0)
    .sort((a, b) => b.n - a.n);
  const best = options[0];
  const describe = (n: number, sc: Scope) =>
    `${n} ${[sc.severity, sc.category].filter(Boolean).join(' ')}${sc.severity || sc.category ? ' ' : ''}${n === 1 ? 'incident' : 'incidents'}${sc.branch ? ` at ${sc.branch}` : ''}${sc.department ? ` in ${sc.department}` : ''}${sc.period ? ` (${sc.period.toLowerCase()})` : ''}`;
  return (
    <Card>
      <EmptyState
        title="No incidents match these filters"
        action={
          <div className={s.emptyActions}>
            {best && (
              <Button variant="secondary" onClick={() => setScope(best.key, '')}>
                Remove “{scopeNames[best.key]}: {scope[best.key]}”
              </Button>
            )}
            <button type="button" className={`t-label-medium ${s.linkBtn}`} onClick={clearAll}>
              Clear all filters
            </button>
          </div>
        }
      >
        Figures and charts are hidden rather than showing a page of zeros.
        {best ? ` ${scope[best.key]} is the narrowest filter: removing it shows ${describe(best.n, best.without)}.` : ''}
      </EmptyState>
    </Card>
  );
}

/**
 * The ⓘ next to a key figure: what it counts. Opens on hover or keyboard focus (like a tooltip, but it holds
 * a few lines), stays while the pointer is over it, and toggles on click or tap. Escape closes it.
 */
function InfoPopover({ title, label, children }: { title: string; label: string; children: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  const timer = useRef<number | undefined>(undefined);
  const show = () => {
    window.clearTimeout(timer.current);
    setOpen(true);
  };
  const hide = () => {
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setOpen(false), 150);
  };
  useEffect(() => () => window.clearTimeout(timer.current), []);
  return (
    <Popover.Root open={open} onOpenChange={setOpen}>
      <Popover.Trigger asChild>
        <button type="button" className={s.info} aria-label={label} onPointerEnter={(e) => e.pointerType === 'mouse' && show()} onPointerLeave={(e) => e.pointerType === 'mouse' && hide()} onFocus={show} onBlur={hide}>
          <Icon name="Info" size={16} />
        </button>
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Content
          className={s.infoPop}
          side="bottom"
          align="start"
          sideOffset={6}
          collisionPadding={16}
          onOpenAutoFocus={(e) => e.preventDefault()}
          onPointerEnter={show}
          onPointerLeave={hide}
        >
          <p className="t-title-small">{title}</p>
          {children}
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}
