// T02 Incident register: every incident the viewer may see, searchable and filterable, in the role's columns.
// Risk & compliance see who investigates; executives and heads see overdue and outstanding actions, with a view-only
// drill-down. Filters live in the URL, so the dashboard and a copied link open the same list.
import { useTopSearch } from '../../components/shell/TopBarTools';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { Icon } from '../../components/icon/Icon';
import { Alert, Button, CountBadge, EmptyState, FilterMenu, Flag, IconButton, Menu, Modal, Pagination, SeverityBadge, StatusPill, Table, TextInput, Td, Th, Tr, toast, type MenuEntry, type SortDir } from '../../components/ui';
import { can, visibleIncidents } from '../../domain/access';
import { actionsOf, daysOverdue, isOpenAction, isOverdue, summaryGroup } from '../../domain/derive';
import { branches, departments, investigators, person } from '../../domain/people';
import { formatTime } from '../../domain/time';
import type { Action, Department, Incident } from '../../domain/types';
import { useDb, useNow } from '../../store/demo';
import { useCurrentPerson } from '../../store/session';
import { dueText } from '../actions/actions';
import { EscalateDialog } from '../incident/EscalateDialog';
import { activeFilters, byUrgency, categories, inScope, periods, readScope, scopeKeys, severities } from './metrics';
import { RequestUpdateDialog } from './RequestUpdateDialog';
import s from './Monitor.module.css';
import { WorkFlag } from '../actions/WorkStatus';

const PAGE = 25;
const statuses = ['Reported', 'In triage', 'Under investigation', 'Remediation', 'Pending closure', 'Closed'];
const groupTabs = ['Open', 'Under investigation', 'Closed'] as const;
const extraKeys = ['status', 'investigator', 'overdue', 'escalated'] as const;
const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

type Col = 'ref' | 'title' | 'category' | 'severity' | 'status' | 'branch' | 'investigator' | 'overdue' | 'outstanding' | 'reported';
const sevRank = { Critical: 4, High: 3, Medium: 2, Low: 1 } as const;

export function RegisterPage() {
  const db = useDb();
  const now = useNow();
  const me = useCurrentPerson();
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const heading = useRef<HTMLHeadingElement>(null);
  const [q, setQ] = useState(params.get('q') ?? '');
  useTopSearch(setQ);
  const [more, setMore] = useState(!!(params.get('investigator') || params.get('overdue') || params.get('escalated')));
  const [drill, setDrill] = useState<Incident | null>(null);
  const [escalating, setEscalating] = useState<Incident | null>(null);
  const [request, setRequest] = useState<{ department: Department; actions: Action[] } | null>(null);

  useEffect(() => heading.current?.focus({ preventScroll: true }), []);

  const risk = me.role === 'riskOfficer';
  const head = me.role === 'deptHead';
  const cols: Col[] = risk
    ? ['ref', 'title', 'category', 'severity', 'status', 'branch', 'investigator', 'reported']
    : head
      ? ['ref', 'title', 'category', 'severity', 'status', 'branch', 'overdue', 'outstanding']
      : ['ref', 'title', 'category', 'severity', 'status', 'overdue', 'outstanding', 'reported'];

  const scope = readScope(params);
  const get = (k: string) => params.get(k) ?? '';
  const group = get('group');
  const sortParam = get('sort') || 'reported';
  const [sortKey, sortDir] = sortParam.startsWith('-') ? [sortParam.slice(1) as Col, 'ascending' as SortDir] : [sortParam as Col, 'descending' as SortDir];
  const page = Math.max(1, Number(get('page')) || 1);

  const set = (changes: Record<string, string>, keepPage = false) => {
    const next = new URLSearchParams(params);
    for (const [k, v] of Object.entries(changes)) {
      if (v) next.set(k, v);
      else next.delete(k);
    }
    if (!keepPage) next.delete('page');
    setParams(next, { replace: true });
  };
  // Search is typed into a box; the URL follows a moment later so a copied link keeps it.
  useEffect(() => {
    const t = setTimeout(() => {
      if ((params.get('q') ?? '') !== q.trim()) set({ q: q.trim() });
    }, 250);
    return () => clearTimeout(t);
  }, [q]); // eslint-disable-line react-hooks/exhaustive-deps

  const open = (i: Incident) => actionsOf(db, i.ref).filter(isOpenAction);
  const overdueOf = (i: Incident) => open(i).filter((a) => isOverdue(a, now));

  const visible = useMemo(() => visibleIncidents(me, db), [db, me]);
  const filtered = useMemo(() => {
    const text = get('q').toLowerCase();
    return visible.filter((i) => {
      if (!inScope(i, scope, now)) return false;
      if (get('status') && i.status !== get('status')) return false;
      if (get('investigator') && (i.investigatorId ? person(i.investigatorId).name : 'Unassigned') !== get('investigator')) return false;
      if (get('overdue') && !overdueOf(i).length) return false;
      if (get('escalated') && !i.escalation) return false;
      if (text && ![i.ref, i.title, person(i.reportedBy).name].some((x) => x.toLowerCase().includes(text))) return false;
      return true;
    });
  }, [visible, params, now, db]); // eslint-disable-line react-hooks/exhaustive-deps

  const counts = { all: filtered.length, ...Object.fromEntries(groupTabs.map((g) => [g, filtered.filter((i) => summaryGroup(i.status) === g).length])) } as Record<string, number>;
  const inTab = group ? filtered.filter((i) => summaryGroup(i.status) === group) : filtered;
  const value = (i: Incident, k: Col): string | number => {
    switch (k) {
      case 'ref':
        return i.ref;
      case 'title':
        return i.title;
      case 'category':
        return i.category ?? '';
      case 'severity':
        return i.severity ? sevRank[i.severity] : 0;
      case 'status':
        return statuses.indexOf(i.status);
      case 'branch':
        return i.branch;
      case 'investigator':
        return i.investigatorId ? person(i.investigatorId).short : '';
      case 'overdue':
        return overdueOf(i).length;
      case 'outstanding':
        return open(i).length;
      default:
        return i.reportedAt;
    }
  };
  const rows = inTab.slice().sort((a, b) => {
    const x = value(a, sortKey);
    const y = value(b, sortKey);
    const c = typeof x === 'number' && typeof y === 'number' ? x - y : String(x).localeCompare(String(y), undefined, { numeric: true });
    return (sortDir === 'ascending' ? c : -c) || b.reportedAt.localeCompare(a.reportedAt);
  });
  const pageRows = rows.slice((page - 1) * PAGE, page * PAGE);

  const filters = [...activeFilters(scope), ...(get('status') ? [{ key: 'status', label: get('status') }] : []), ...(get('investigator') ? [{ key: 'investigator', label: get('investigator') }] : []), ...(get('overdue') ? [{ key: 'overdue', label: 'Has overdue actions' }] : []), ...(get('escalated') ? [{ key: 'escalated', label: 'Escalated' }] : [])];
  const anyFilter = filters.length > 0 || !!get('q') || !!scope.period;
  const openActions = filtered.flatMap(open);
  const overdueActions = openActions.filter((a) => isOverdue(a, now));
  const clearAll = () => {
    setQ('');
    set(Object.fromEntries([...scopeKeys, ...extraKeys, 'q', 'group'].map((k) => [k, ''])));
  };
  const sortBy = (k: Col) => set({ sort: sortKey === k && sortDir === 'descending' ? `-${k}` : k }, false);
  const copyLink = () => {
    void navigator.clipboard?.writeText(location.href).catch(() => undefined);
    toast({ status: 'success', message: 'Link copied. It opens the register with these filters.' });
  };
  const exportCsv = () => {
    const header = ['Reference', 'Title', 'Category', 'Severity', 'Status', 'Branch', 'Department', ...(risk ? ['Investigator'] : ['Open actions', 'Overdue actions']), 'Reported'];
    const esc = (v: string | number) => `"${String(v).replace(/"/g, '""')}"`;
    const lines = rows.map((i) =>
      [i.ref, i.title, i.category ?? 'Not set', i.severity ?? 'Not set', i.status === 'Closed' && i.outcome ? `Closed · ${i.outcome}` : i.status, i.branch, i.department, ...(risk ? [i.investigatorId ? person(i.investigatorId).name : 'Unassigned'] : [open(i).length, overdueOf(i).length]), i.reportedAt.replace('T', ' ')].map(esc).join(','),
    );
    const blob = new Blob([[header.map(esc).join(','), ...lines].join('\r\n')], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `incident-register-${now.slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    toast({ status: 'success', message: `Exported ${plural(rows.length, 'incident')} to CSV.` });
  };

  const th = (k: Col, label: string, width?: number) => (
    <Th key={k} width={width} sort={sortKey === k ? sortDir : 'none'} onSort={() => sortBy(k)}>
      {label}
    </Th>
  );
  const headers: Record<Col, React.ReactNode> = {
    ref: th('ref', 'Reference', 104),
    title: th('title', 'Title'),
    category: th('category', 'Category', 120),
    severity: th('severity', 'Severity', 110),
    status: th('status', 'Status', 150),
    branch: th('branch', 'Branch', 110),
    investigator: th('investigator', 'Investigator', 120),
    overdue: th('overdue', 'Overdue', 110),
    outstanding: th('outstanding', 'Outstanding actions', 150),
    reported: th('reported', 'Reported', 120),
  };

  const menuFor = (i: Incident): MenuEntry[] => {
    const items: MenuEntry[] = [{ label: risk ? 'Open' : 'Open summary', onSelect: () => navigate(`/incidents/${i.ref}`) }];
    if (can(me, 'incident.escalate', { incident: i }) && i.status !== 'Closed' && !i.escalation) items.push({ label: 'Escalate', onSelect: () => setEscalating(i) });
    if (!risk) items.push('divider', { note: 'Triage and closure are done by the risk & compliance team.' });
    return items;
  };

  return (
    <div className={s.page}>
      {head && (
        <div className={s.scopeBar} role="note">
          <Icon name="Info" size={16} />
          <p className="t-body-small">
            <span className="t-label-medium">Showing {me.department} incidents only</span> <span className={s.muted}>Your department. Other departments are not listed.</span>
          </p>
        </div>
      )}
      <header className={s.head}>
        <div>
          <h1 ref={heading} tabIndex={-1} className="t-headline-medium">
            Incidents
          </h1>
          <p className={`t-body-small ${s.muted}`}>The incident register · as of {formatTime(now)}</p>
        </div>
        <Button variant="secondary" icon="Download" onClick={exportCsv} disabled={!rows.length}>
          Export CSV
        </Button>
      </header>

      <div className={s.filters} role="search" aria-label="Filter incidents">
        <TextInput label="Search incidents" className={s.search} placeholder="Search reference, title or reporter" type="search" value={q} onChange={(e) => setQ(e.target.value)} />
        <div className={s.filterButtons} role="group" aria-label="Filters">
          <FilterMenu label="Status" clearable value={get('status')} options={statuses} onChange={(v) => set({ status: v })} />
          <FilterMenu label="Severity" clearable value={scope.severity} options={severities} onChange={(v) => set({ severity: v })} />
          <FilterMenu label="Category" clearable value={scope.category} options={categories} onChange={(v) => set({ category: v })} />
          <FilterMenu label="Branch" clearable value={scope.branch} options={branches} onChange={(v) => set({ branch: v })} />
          {!head && <FilterMenu label="Department" clearable value={scope.department} options={departments.map((d) => d.name)} onChange={(v) => set({ department: v })} />}
          <button type="button" className={`t-label-medium ${s.moreBtn}`} aria-expanded={more} onClick={() => setMore(!more)}>
            <Icon name="Filter" size={16} />
            {more ? 'Fewer filters' : 'More filters'}
          </button>
        </div>
        {more && (
          <div className={s.filterButtons} role="group" aria-label="More filters">
            <FilterMenu label="Period" allLabel="All time" value={scope.period} options={periods} onChange={(v) => set({ period: v })} />
            {risk && <FilterMenu label="Investigator" clearable value={get('investigator')} options={[...investigators.map((x) => person(x).name), 'Unassigned']} onChange={(v) => set({ investigator: v })} />}
            <FilterMenu label="Actions" clearable value={get('overdue') ? 'Has overdue actions' : ''} options={['Has overdue actions']} onChange={(v) => set({ overdue: v ? '1' : '' })} />
            <FilterMenu label="Escalation" clearable value={get('escalated') ? 'Escalated' : ''} options={['Escalated']} onChange={(v) => set({ escalated: v ? '1' : '' })} />
          </div>
        )}
      </div>

      {anyFilter && (
        <div className={s.resultLine}>
          <p className="t-body-medium">
            <span className="t-label-large">
              {plural(filtered.length, 'incident')}
              {filters.length ? ` · ${filters.map((f) => f.label.replace(/^[A-Za-z]+: /, '')).join(' · ')}` : ''}
            </span>
            {!risk && (
              <span className={s.muted}>
                {' '}
                · {plural(openActions.length, 'open action')}, {overdueActions.length} overdue
              </span>
            )}
          </p>
          <button type="button" className={`t-label-medium ${s.linkBtn}`} onClick={clearAll}>
            Clear all filters
          </button>
          <Button size="sm" variant="secondary" icon="Copy" onClick={copyLink}>
            Copy link
          </Button>
        </div>
      )}

      <nav className={s.tabs} aria-label="Incident views">
        {[['', 'All'], ...groupTabs.map((g) => [g, g])].map(([v, label]) => (
          <button key={label} type="button" className={`t-label-medium ${s.tab} ${group === v ? s.tabOn : ''}`} aria-current={group === v ? 'page' : undefined} onClick={() => set({ group: v })}>
            {label} <span className={`t-label-small-emphasized ${s.count}`}>{v ? counts[v] : counts.all}</span>
          </button>
        ))}
      </nav>

      {rows.length === 0 ? (
        <EmptyState
          title={anyFilter ? 'No incidents match' : 'No incidents yet'}
          action={
            anyFilter ? (
              <Button variant="secondary" onClick={clearAll}>
                Clear all filters
              </Button>
            ) : undefined
          }
        >
          {anyFilter ? 'Try fewer filters or a different search.' : 'Reported incidents appear here.'}
        </EmptyState>
      ) : (
        <div className={s.tableCard}>
          <Table caption="Incident register" minWidth={risk ? 1000 : 980}>
            <thead>
              <tr>
                {cols.map((c) => headers[c])}
                <Th width={40} className={s.moreCell}>
                  <span className="sr-only">More</span>
                </Th>
              </tr>
            </thead>
            <tbody>
              {pageRows.map((i) => {
                const od = overdueOf(i);
                const op = open(i);
                return (
                  <Tr key={i.ref}>
                    {cols.map((c) => {
                      switch (c) {
                        case 'ref':
                          return (
                            <Td key={c} type="link">
                              <Link to={`/incidents/${i.ref}`}>{i.ref}</Link>
                            </Td>
                          );
                        case 'title':
                          return (
                            <Td key={c} className={s.fit}>
                              {i.title}
                              {i.escalation && (
                                <span className={s.block}>
                                  <Flag flag="Escalated" />
                                </span>
                              )}
                            </Td>
                          );
                        case 'category':
                          return (
                            <Td key={c} type={i.category ? 'text' : 'secondary'} className={s.fit}>
                              {i.category ?? 'Not set'}
                            </Td>
                          );
                        case 'severity':
                          return <Td key={c} type={i.severity ? 'badge' : 'secondary'}>{i.severity ? <SeverityBadge severity={i.severity} size="sm" /> : 'Not set'}</Td>;
                        case 'status':
                          return (
                            <Td key={c} type="badge">
                              <StatusPill status={i.status} detail={i.status === 'Closed' ? i.outcome : undefined} />
                            </Td>
                          );
                        case 'branch':
                          return (
                            <Td key={c} className={s.fit}>
                              {i.branch}
                            </Td>
                          );
                        case 'investigator':
                          return (
                            <Td key={c} type={i.investigatorId ? 'text' : 'secondary'} className={s.fit}>
                              {i.investigatorId ? person(i.investigatorId).short : 'Unassigned'}
                            </Td>
                          );
                        case 'overdue':
                          return (
                            <Td key={c} type="badge">
                              <Flag flag={od.length ? 'Overdue' : 'None'} label={`Overdue · ${od.length}`} />
                            </Td>
                          );
                        case 'outstanding':
                          return (
                            <Td key={c} type="badge">
                              <button type="button" className={`t-label-medium ${s.outBtn}`} onClick={() => setDrill(i)} aria-label={`View outstanding actions for ${i.ref}: ${op.length}`}>
                                View actions <CountBadge count={op.length} tone={op.length ? 'attention' : 'neutral'} />
                              </button>
                            </Td>
                          );
                        default:
                          return (
                            <Td key={c} type="secondary">
                              {formatTime(i.reportedAt, { year: false, time: i.reportedAt.slice(0, 10) === now.slice(0, 10) })}
                            </Td>
                          );
                      }
                    })}
                    <Td type="badge" className={s.moreCell}>
                      <Menu label={`${i.ref} options`} trigger={<IconButton icon="More" size="sm" label={`More for ${i.ref}`} />} items={menuFor(i)} />
                    </Td>
                  </Tr>
                );
              })}
            </tbody>
          </Table>
          <div className={s.tableFoot}>
            <Pagination page={page} pageSize={PAGE} total={rows.length} onPage={(p) => set({ page: String(p) }, true)} />
          </div>
        </div>
      )}
      {me.role === 'executive' && <p className={`t-body-small ${s.muted}`}>Executive view: summaries and metrics only. Investigation details are not shown (D-019).</p>}

      {drill && (
        <OutstandingDialog
          i={drill}
          onClose={() => setDrill(null)}
          onRequest={
            me.role === 'executive' || risk
              ? (d, a) => {
                  setDrill(null);
                  setRequest({ department: d, actions: a });
                }
              : undefined
          }
        />
      )}
      {escalating && <EscalateDialog i={escalating} open onOpenChange={(o) => !o && setEscalating(null)} />}
      {request && <RequestUpdateDialog department={request.department} actions={request.actions} open onOpenChange={(o) => !o && setRequest(null)} />}
    </div>
  );
}

/** T02 drill-down: the incident's open actions, most urgent first. View only. */
function OutstandingDialog({ i, onClose, onRequest }: { i: Incident; onClose: () => void; onRequest?: (d: Department, a: Action[]) => void }) {
  const db = useDb();
  const now = useNow();
  const acts = actionsOf(db, i.ref).filter(isOpenAction).sort(byUrgency(now));
  const overdue = acts.filter((a) => isOverdue(a, now));
  const pendingFor = (d: Department) => db.updateRequests.some((r) => r.department === d && !r.reply);
  const target = overdue[0]?.department;
  const nextStep = (a: Action) => {
    const last = a.notes[a.notes.length - 1];
    const v = a.evidence[a.evidence.length - 1];
    if (a.status === 'Evidence submitted')
      return { step: `Waiting for the reviewer, ${person(a.reviewerId).short}, to approve or return the evidence.`, detail: `Submitted ${formatTime(v.submittedAt, { year: false, time: false })}. Nothing is needed from the owner right now.` };
    if (a.status === 'Changes requested')
      return { step: 'Owner to submit a new version of the evidence.', detail: v?.decision?.reason ? `Returned ${formatTime(v.decision.at, { year: false, time: false })}: “${v.decision.reason}”` : '' };
    // The owner's working state comes first: it is what the team needs to act on (D-187).
    if (a.workState?.state === 'Blocked')
      return { step: `Blocked. The owner needs: ${a.workState.needs}`, detail: `${person(a.workState.by).short}, ${formatTime(a.workState.at, { year: false, time: false })}: “${a.workState.reason}”` };
    if (a.workState?.state === 'At risk')
      return { step: 'At risk of missing the due date. Owner to finish the work and submit evidence.', detail: `${person(a.workState.by).short}, ${formatTime(a.workState.at, { year: false, time: false })}: “${a.workState.reason}”` };
    return {
      step: a.status === 'Not started' ? 'Owner to start the work and submit evidence.' : 'Owner to finish the work and submit evidence.',
      detail: [isOverdue(a, now) ? 'The owner and their head of department were notified when it became overdue.' : '', last ? `Last progress note, ${formatTime(last.at, { year: false, time: false })}: “${last.text}”` : 'No progress notes yet.'].filter(Boolean).join(' '),
    };
  };
  return (
    <Modal
      open
      onOpenChange={(o) => !o && onClose()}
      title={`Outstanding actions · ${i.ref}`}
      width={640}
      subtitle={
        <span className={s.subtitleRow}>
          {i.title} · {i.branch} {i.severity && <SeverityBadge severity={i.severity} size="sm" />} <StatusPill status={i.status} />
        </span>
      }
      note="View only. Dates, owners and decisions are changed by reviewers."
      footer={
        <>
          <Link to={`/incidents/${i.ref}`} className={`t-label-medium ${s.footLink}`}>
            Open incident summary
          </Link>
          {onRequest && (
            <Button variant="secondary" disabled={!target || pendingFor(target)} onClick={() => target && onRequest(target, Object.values(db.actions).filter((a) => a.department === target && isOverdue(a, now)).sort(byUrgency(now)))}>
              Request update
            </Button>
          )}
          <Button variant="primary" onClick={onClose}>
            Close
          </Button>
        </>
      }
    >
      <div className={s.dialogBody}>
        <p className={`t-body-small ${s.muted}`}>
          {acts.length ? `${acts.length} outstanding · ${overdue.length} overdue · most urgent first` : 'Nothing outstanding on this incident.'}
        </p>
        {target && pendingFor(target) && (
          <Alert status="info" title={`An update request to ${target} is waiting for a reply`}>
            You can see it on the dashboard under Needs you.
          </Alert>
        )}
        {acts.map((a) => {
          const due = dueText(a, now);
          const n = nextStep(a);
          const late = isOverdue(a, now);
          return (
            <article key={a.id} className={`${s.actionCard} ${late ? s.actionLate : ''}`}>
              <h3 className="t-title-small">
                <span className={`t-label-medium ${s.muted}`}>{a.id}</span> {a.title}
              </h3>
              <dl className={s.actionGrid}>
                <div>
                  <dt className={`t-label-small-emphasized ${s.overline}`}>Owner</dt>
                  <dd className="t-body-medium">
                    {person(a.ownerId).short} · {a.department}
                  </dd>
                </div>
                <div>
                  <dt className={`t-label-small-emphasized ${s.overline}`}>Reviewer</dt>
                  <dd className="t-body-medium">{person(a.reviewerId).short}</dd>
                </div>
                <div>
                  <dt className={`t-label-small-emphasized ${s.overline}`}>Due</dt>
                  <dd className="t-body-medium">{formatTime(a.dueDate, { time: false })}</dd>
                </div>
                <div>
                  <dt className={`t-label-small-emphasized ${s.overline}`}>Status</dt>
                  <dd className={s.statusStack}>
                    <StatusPill status={a.status} detail={a.status === 'Evidence submitted' ? `v${a.evidence.length}` : undefined} />
                    <WorkFlag a={a} />
                    {late ? <Flag flag="Overdue" label={`Overdue · ${plural(daysOverdue(a, now), 'day')}`} /> : due.tone === 'ok' && <span className={`t-label-small ${s.onTime}`}>On time</span>}
                  </dd>
                </div>
              </dl>
              <div className={s.nextStep}>
                <p className={`t-label-small-emphasized ${s.overline}`}>Next step</p>
                <p className="t-body-medium-emphasized">{n.step}</p>
                {n.detail && <p className={`t-body-small ${s.muted}`}>{n.detail}</p>}
              </div>
            </article>
          );
        })}
      </div>
    </Modal>
  );
}
