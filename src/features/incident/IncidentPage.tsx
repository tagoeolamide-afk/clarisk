// T04 Incident detail: header with the next step, Overview · Investigation · Actions · Activity, and the Properties rail.
// Triage runs in a side panel (T04 Triage Panel); AI suggestions in the docked AI assistant (T09).
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { Alert, Breadcrumb, Button, Card, EmptyState, Flag, IconButton, Menu, SeverityBadge, StatusPill, Table, Tabs, Td, Th, Tr, fmtSize, toast } from '../../components/ui';
import { Icon } from '../../components/icon/Icon';
import { can, viewLevel } from '../../domain/access';
import { actionsOf } from '../../domain/derive';
import { startTriage } from '../../domain/lifecycle';
import { person } from '../../domain/people';
import { formatTime, toMs } from '../../domain/time';
import type { AuditEvent, Incident } from '../../domain/types';
import { useDb, useDemo } from '../../store/demo';
import { useCurrentPerson } from '../../store/session';
import { AddActionPanel } from './AddActionPanel';
import { AIAssistant } from './AIAssistant';
import { ClosureDecision, ClosurePanel, ReopenDialog } from './ClosurePanel';
import { InvestigationTab } from './InvestigationTab';
import { EscalateDialog } from './EscalateDialog';
import { EscalationNotice } from './EscalationNotice';
import { TriagePanel } from './TriagePanel';
import { useWide } from './useWide';
import s from './Incident.module.css';

export function IncidentPage() {
  const { ref = '' } = useParams();
  const [params, setParams] = useSearchParams();
  const db = useDb();
  const me = useCurrentPerson();
  const run = useDemo((st) => st.run);
  const wide = useWide();
  const [escalating, setEscalating] = useState(false);
  const [reopening, setReopening] = useState(false);
  const [starting, setStarting] = useState(false);
  const heading = useRef<HTMLHeadingElement>(null);
  const i = db.incidents[ref];

  useEffect(() => {
    window.scrollTo(0, 0);
    heading.current?.focus({ preventScroll: true });
  }, [ref]);

  if (!i) return null; // the route gate shows Access restricted / not found first

  const level = viewLevel(me, i, db);
  const full = level === 'full';
  const canTriage = can(me, 'incident.triage', { incident: i });
  const canAI = full && can(me, 'ai.review', { incident: i });
  const canInvestigation = can(me, 'investigation.view', { incident: i });
  const canEscalate = can(me, 'incident.escalate', { incident: i }) && i.status !== 'Closed' && !i.escalation;
  const tab = params.get('tab') ?? 'overview';
  const triageOpen = params.get('triage') === '1' && i.status === 'In triage' && canTriage;
  const aiOpen = params.get('ai') === '1' && canAI;
  const canClose = can(me, 'incident.close', { incident: i });
  const canAddAction = can(me, 'action.create', { incident: i }) && (i.status === 'Under investigation' || i.status === 'Remediation') && !!i.investigation.rootCause;
  const addOpen = params.get('add') === '1' && canAddAction;
  const closeOpen = params.get('decision') === 'close' && canClose && i.status === 'Pending closure';
  const justClosed = params.get('closed') === '1' && i.status === 'Closed';
  const isInvestigator = canInvestigation && i.investigatorId === me.id;
  const waiting = i.ai.filter((x) => x.state === 'awaiting').length;
  const actions = actionsOf(db, ref);

  const setParam = (k: string, v: string | null) => {
    const next = new URLSearchParams(params);
    if (v === null) next.delete(k);
    else next.set(k, v);
    setParams(next, { replace: k !== 'tab' });
  };

  const beginTriage = async () => {
    if (i.status === 'Reported') {
      setStarting(true);
      const r = await run((d, a, n) => startTriage(d, a, n, ref));
      setStarting(false);
      if (!r.ok) {
        toast({ status: 'error', message: r.message });
        return;
      }
    }
    setParam('triage', '1');
  };

  const meta = [i.ref, i.category, i.severity, i.branch, i.department].filter(Boolean).join(' · ');
  const reporter = person(i.reportedBy);

  const primary =
    canTriage && i.status === 'Reported' ? (
      <Button loading={starting} onClick={beginTriage}>
        Start triage
      </Button>
    ) : canTriage && i.status === 'In triage' ? (
      <Button onClick={beginTriage}>Continue triage</Button>
    ) : canClose && i.status === 'Pending closure' ? (
      <Button onClick={() => setParam('decision', 'close')}>Close incident</Button>
    ) : canClose && i.status === 'Closed' ? (
      <Button variant="secondary" onClick={() => setReopening(true)}>
        Reopen
      </Button>
    ) : isInvestigator && !i.investigation.findings && (i.status === 'Under investigation' || i.status === 'Remediation') ? (
      <Button onClick={() => setParam('tab', 'investigation')}>Record findings</Button>
    ) : canAddAction ? (
      <Button onClick={() => setParam('add', '1')}>Add action</Button>
    ) : null;

  const more = full ? (
    <Menu
      label="More actions"
      trigger={<IconButton icon="More" label="More actions" variant="tertiary" />}
      items={[
        { label: 'Copy reference', onSelect: () => navigator.clipboard?.writeText(i.ref).then(() => toast({ status: 'success', message: `${i.ref} copied` }), () => toast({ status: 'success', message: `${i.ref} copied` })) },
        ...(canAI ? [{ label: 'Open AI assistant', onSelect: () => setParam('ai', '1') }] : []),
        { label: 'Back to the review queue', onSelect: () => history.back() },
      ]}
    />
  ) : null;

  const tabs = [
    { value: 'overview', label: 'Overview', content: <Overview i={i} full={full} canAI={canAI} onOpenAI={() => setParam('ai', '1')} /> },
    ...(canInvestigation ? [{ value: 'investigation', label: 'Investigation', icon: 'Lock' as const, content: <InvestigationTab i={i} onAddAction={() => setParam('add', '1')} /> }] : []),
    { value: 'actions', label: 'Actions', count: actions.length, content: <ActionsTab i={i} /> },
    ...(full
      ? [
          {
            value: 'activity',
            label: 'Activity',
            content: (
              <div className={s.stack}>
                {i.closure && <ClosureDecision i={i} />}
                <ActivityTab events={db.audit.filter((e) => e.ref === ref)} />
              </div>
            ),
          },
        ]
      : []),
  ];
  const tabValue = tabs.some((t) => t.value === tab) ? tab : 'overview';

  const rail = (
    <aside className={s.rail} aria-label="Incident properties">
      <Properties i={i} />
      {canAI && !aiOpen && (
        <div className={s.aiCard}>
          <p className={`t-label-large ${s.aiTitle}`}>
            <Icon name="Sparkle" size={16} /> AI assistant
          </p>
          <p className="t-body-small">
            {waiting
              ? `${waiting} ${waiting === 1 ? 'suggestion is' : 'suggestions are'} waiting for your review. Nothing is applied until you confirm it.`
              : 'Every suggestion has been reviewed. Open the assistant to see what was decided.'}
          </p>
          <button type="button" data-ai-trigger className={`t-label-medium ${s.linkBtn}`} onClick={() => setParam('ai', '1')}>
            Open AI assistant
          </button>
        </div>
      )}
    </aside>
  );

  return (
    <div className={`${s.layout} ${aiOpen && wide ? s.withAI : ''}`}>
      <div className={s.page}>
        <Breadcrumb items={[{ label: 'Incidents', to: '/incidents' }, { label: i.ref }]} />
        <header className={s.head}>
          <div className={s.titleBlock}>
            <div className={s.titleRow}>
              <h1 ref={heading} tabIndex={-1} className="t-headline-medium">
                {i.title}
              </h1>
              <StatusPill status={i.status} detail={i.status === 'Closed' ? i.outcome : undefined} />
              {i.escalation && <Flag flag="Escalated" />}
            </div>
            <p className={`t-body-small ${s.muted}`}>
              {meta} · reported {formatTime(i.reportedAt, { year: true })} by {reporter.name}
            </p>
          </div>
          <div className={`${s.headActions} ${aiOpen && wide ? s.headActionsStart : ''}`}>
            {aiOpen && wide ? (
              <>
                {primary}
                {canEscalate && (
                  <Button variant="secondary" onClick={() => setEscalating(true)}>
                    Escalate
                  </Button>
                )}
                {more}
              </>
            ) : (
              <>
                {more}
                {canEscalate && (
                  <Button variant="secondary" onClick={() => setEscalating(true)}>
                    Escalate
                  </Button>
                )}
                {primary}
              </>
            )}
          </div>
        </header>

        <EscalationNotice i={i} />
        {justClosed && i.closure && (
          <Alert status="success" title={`${i.ref} is closed · ${i.closure.outcome}`}>
            Your decision is recorded below. {reporter.name} has been notified and now sees {i.closure.outcome === 'Resolved' ? 'Resolved' : 'Closed'} with your outcome note.
          </Alert>
        )}
        <div className={aiOpen && wide ? s.bodySolo : s.body}>
          <div className={s.main}>
            <Tabs label="Incident sections" value={tabValue} onValueChange={(v) => setParam('tab', v === 'overview' ? null : v)} tabs={tabs} />
          </div>
          {!(aiOpen && wide) && rail}
        </div>
      </div>

      {canAI && <AIAssistant i={i} open={aiOpen} docked={wide} onClose={() => setParam('ai', null)} />}
      {canTriage && <TriagePanel i={i} open={triageOpen} onClose={() => setParam('triage', null)} />}
      {canEscalate && <EscalateDialog i={i} open={escalating} onOpenChange={setEscalating} />}
      {can(me, 'action.create', { incident: i }) && <AddActionPanel i={i} open={addOpen} onClose={() => setParam('add', null)} />}
      {canClose && i.status === 'Pending closure' && (
        <ClosurePanel
          i={i}
          open={closeOpen}
          onClose={() => setParam('decision', null)}
          onClosed={() => {
            const next = new URLSearchParams(params);
            next.delete('decision');
            next.set('tab', 'activity');
            next.set('closed', '1');
            setParams(next, { replace: true });
          }}
        />
      )}
      {canClose && i.status === 'Closed' && <ReopenDialog i={i} open={reopening} onOpenChange={setReopening} />}
    </div>
  );
}

/* ── Overview ── */
function Overview({ i, full, canAI, onOpenAI }: { i: Incident; full: boolean; canAI: boolean; onOpenAI: () => void }) {
  const db = useDb();
  const reporter = person(i.reportedBy);
  const summaryAI = i.ai.find((x) => x.field === 'summary');
  const showSummary = !!i.summary || (canAI && summaryAI && i.status !== 'Reported' && i.status !== 'In triage');
  return (
    <div className={s.stack}>
      {full && i.closure && <ClosureDecision i={i} />}
      {showSummary && (
        <Card title="Summary">
          {i.summary ? (
            <>
              <p className="t-body-medium">{i.summary}</p>
              {summaryAI?.decidedBy && (summaryAI.state === 'accepted' || summaryAI.state === 'edited') && (
                <p className={`t-body-small ${s.muted} ${s.provenance}`}>
                  <Icon name="Sparkle" size={14} /> AI draft{summaryAI.state === 'edited' ? ', edited and' : ','} confirmed by {person(summaryAI.decidedBy).name} · {formatTime(summaryAI.decidedAt!)}
                </p>
              )}
            </>
          ) : (
            <p className={`t-body-medium ${s.muted} ${s.provenance}`}>
              <Icon name="Sparkle" size={16} />
              {summaryAI?.state === 'awaiting' ? (
                <>
                  No summary yet. An AI draft is waiting in the{' '}
                  <button type="button" className={s.inlineLink} onClick={onOpenAI}>
                    assistant
                  </button>
                  .
                </>
              ) : (
                'No summary yet.'
              )}
            </p>
          )}
        </Card>
      )}

      {i.related.length > 0 && (
        <Card title="Related incidents">
          <ul className={s.related}>
            {i.related.map((r) => {
              const x = db.incidents[r];
              return (
                <li key={r} className="t-body-medium">
                  <Link to={`/incidents/${r}`} className={s.refLink}>
                    {r}
                  </Link>{' '}
                  {x ? `· ${x.branch} · ${x.title} · ${x.status}` : ''}
                </li>
              );
            })}
          </ul>
        </Card>
      )}

      <Card title="Reporter’s account">
        <p className="t-body-medium">{i.description}</p>
        <dl className={s.facts}>
          <div>
            <dt className={`t-label-small ${s.muted}`}>Category (reporter’s view)</dt>
            <dd className="t-body-medium">{i.reporterCategory}</dd>
          </div>
          <div>
            <dt className={`t-label-small ${s.muted}`}>Where</dt>
            <dd className="t-body-medium">{[i.branch, i.location].filter(Boolean).join(' · ')}</dd>
          </div>
          <div>
            <dt className={`t-label-small ${s.muted}`}>Reported by</dt>
            <dd className="t-body-medium">
              {reporter.name}, {reporter.role === 'employee' ? 'Employee' : reporter.roleLabel}
            </dd>
          </div>
        </dl>
      </Card>

      {i.addedInfo.length > 0 && (
        <Card title="Information added by the reporter">
          <ul className={s.added}>
            {i.addedInfo.map((a) => (
              <li key={a.at}>
                <p className={`t-label-small ${s.muted}`}>{formatTime(a.at)}</p>
                <p className="t-body-medium">{a.note}</p>
              </li>
            ))}
          </ul>
        </Card>
      )}

      <Card title={`Evidence (${i.evidence.length})`}>
        {i.evidence.length === 0 ? (
          <p className={`t-body-medium ${s.muted}`}>No files were attached.</p>
        ) : (
          <ul className={s.files}>
            {i.evidence.map((f) => (
              <li key={f.name} className={s.file}>
                <Icon name="File" size={20} />
                <span className={s.fileText}>
                  <span className="t-body-medium">{f.name}</span>
                  <span className={`t-body-small ${s.muted}`}>
                    {fmtSize(f.size)} · added by {f.addedBy === i.reportedBy ? 'the reporter' : person(f.addedBy).name}, {formatTime(f.addedAt)}
                  </span>
                </span>
                <IconButton icon="Download" variant="tertiary" size="sm" label={`Download ${f.name}`} onClick={() => toast({ status: 'info', message: 'Demo: files aren’t stored, so there is nothing to download.' })} />
              </li>
            ))}
          </ul>
        )}
      </Card>
      {!full && <p className={`t-body-small ${s.muted}`}>You’re seeing the summary of this incident. Investigation details are only shown to the investigation team.</p>}
    </div>
  );
}

/* ── Properties rail ── */
function Properties({ i }: { i: Incident }) {
  const db = useDb();
  const triaged = [...db.audit].reverse().find((e) => e.ref === i.ref && e.type === 'incident.triaged');
  const aiUsed = (f: 'category' | 'severity') => i.ai.some((x) => x.field === f && x.state === 'accepted');
  const confirmed = (f: 'category' | 'severity') =>
    triaged ? (
      <span className={`t-body-small ${s.muted} ${s.sub}`}>
        Confirmed by {person(triaged.actorId).short} · {formatTime(triaged.at).split(', ')[1]}
        {aiUsed(f) ? ' · AI suggestion used' : ''}
      </span>
    ) : null;
  const delay = Math.max(0, Math.round((toMs(i.reportedAt) - toMs(i.occurredAt)) / 60_000));
  const delayText = delay < 60 ? `${delay} min` : delay < 1440 ? `${Math.floor(delay / 60)} h ${delay % 60} min` : `${Math.floor(delay / 1440)} days`;
  const notSet = <span className={s.faint}>Not set</span>;
  const rows: [string, ReactNode][] = [
    [
      'Status',
      <>
        <StatusPill status={i.status} detail={i.status === 'Closed' ? i.outcome : undefined} />
        {i.closure && (
          <span className={`t-body-small ${s.muted} ${s.sub}`}>
            Closed by {person(i.closure.by).short} · {formatTime(i.closure.at, { year: false })}
          </span>
        )}
      </>,
    ],
    [
      'Category',
      <>
        {i.category ?? notSet}
        {i.category ? confirmed('category') : <span className={`t-body-small ${s.muted} ${s.sub}`}>Reporter’s view: {i.reporterCategory}</span>}
      </>,
    ],
    [
      'Severity',
      i.severity ? (
        <>
          <SeverityBadge severity={i.severity} size="sm" />
          {confirmed('severity')}
        </>
      ) : (
        notSet
      ),
    ],
    [
      'Investigator',
      i.investigatorId ? (
        <>
          {person(i.investigatorId).name}
          {i.triagedAt && <span className={`t-body-small ${s.muted} ${s.sub}`}>Assigned {formatTime(i.triagedAt, { year: false })}</span>}
        </>
      ) : (
        notSet
      ),
    ],
    ['Branch', i.branch],
    ['Department', i.department],
    ['Occurred', formatTime(i.occurredAt, { year: true })],
    [
      'Reported',
      <>
        {formatTime(i.reportedAt, { year: true })}
        <span className={`t-body-small ${s.muted} ${s.sub}`}>Reporting delay: {delayText}</span>
      </>,
    ],
    ['Escalated', i.escalation ? `Yes · ${i.escalation.to}, ${formatTime(i.escalation.at)}` : 'No'],
  ];
  return (
    <section className={s.props} aria-labelledby="props-h">
      <h2 id="props-h" className="t-title-small">
        Properties
      </h2>
      <dl>
        {rows.map(([k, v]) => (
          <div key={k} className={s.prop}>
            <dt className={`t-utility-overline ${s.muted}`}>{k}</dt>
            <dd className="t-body-medium">{v}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

/* ── Actions ── */
function ActionsTab({ i }: { i: Incident }) {
  const db = useDb();
  const list = actionsOf(db, i.ref);
  if (!list.length)
    return (
      <EmptyState icon="Actions" title="No actions yet">
        Corrective actions are added once a root cause is recorded.
      </EmptyState>
    );
  return (
    <Table caption={`Actions for ${i.ref}`} minWidth={640}>
      <thead>
        <tr>
          <Th width={120}>Action</Th>
          <Th>Title</Th>
          <Th width={140}>Owner</Th>
          <Th width={120}>Due</Th>
          <Th width={180}>Status</Th>
        </tr>
      </thead>
      <tbody>
        {list.map((a) => (
          <Tr key={a.id}>
            <Td>
              <Link to={`/actions/${a.id}`} className={s.refLink}>
                {a.id}
              </Link>
            </Td>
            <Td>{a.title}</Td>
            <Td>{person(a.ownerId).short}</Td>
            <Td>{formatTime(a.dueDate, { time: false })}</Td>
            <Td>
              <StatusPill status={a.status} detail={a.status === 'Evidence submitted' ? `v${a.evidence.length}` : undefined} />
            </Td>
          </Tr>
        ))}
      </tbody>
    </Table>
  );
}

/* ── Activity: straight from the audit trail (T04 Closed frame layout) ── */
const fixedTitle: Partial<Record<AuditEvent['type'], string>> = {
  'incident.reported': 'Incident reported',
  'incident.triage_started': 'Triage started',
  'incident.triaged': 'Triage confirmed',
  'incident.reopened': 'Incident reopened',
  'incident.ready_for_closure': 'Moved to Pending closure',
  'incident.info_added': 'Reporter added information',
  'access.denied': 'Restricted link opened',
};
/** Title = the event's first sentence (or a fixed name); detail = the rest. */
function describe(e: AuditEvent) {
  const fixed = fixedTitle[e.type];
  if (fixed) return { title: fixed, detail: e.summary === fixed ? '' : e.summary };
  if (e.type === 'action.progress_updated') return { title: `${e.actionId} progress note`, detail: e.summary };
  if (e.type === 'action.started') return { title: `${e.actionId} started`, detail: e.summary === `${e.actionId} started` ? '' : e.summary };
  if (e.type === 'action.work_state_changed') return { title: `${e.actionId} marked ${e.to}`, detail: e.summary };
  if (e.type === 'action.more_time_requested') return { title: `${e.actionId}: more time requested`, detail: e.summary.replace(`${e.actionId}: `, '') + (e.reason ? `. ${e.reason}` : '') };
  if (e.type === 'action.more_time_decided') return { title: e.summary.replace(`${e.actionId}: `, `${e.actionId}: `), detail: e.reason ?? '' };
  if (e.type === 'root_cause.recorded') return { title: `Root cause recorded · ${e.to}`, detail: e.summary };
  if (e.type === 'root_cause.confirmed') return { title: 'Root cause confirmed', detail: e.summary };
  const cut = e.summary.indexOf('. ');
  return cut < 0 ? { title: e.summary.replace(/\.$/, ''), detail: '' } : { title: e.summary.slice(0, cut), detail: e.summary.slice(cut + 2) };
}

function ActivityTab({ events }: { events: AuditEvent[] }) {
  const list = useMemo(() => [...events].reverse(), [events]);
  if (!list.length) return <p className={`t-body-medium ${s.muted}`}>No activity yet.</p>;
  return (
    <Card title="Activity" actions={<span className={`t-body-small ${s.muted}`}>Every decision, with who, when and why. Entries can’t be edited.</span>}>
      <ol className={s.activity} aria-label="Activity, newest first">
        {list.map((e) => {
          const { title, detail } = describe(e);
          const closed = e.type === 'incident.closed';
          const by = e.actorId === 'system' ? 'the system' : person(e.actorId).short;
          return (
            <li key={e.id} className={s.event}>
              <time className={`t-body-small ${s.muted} ${s.when}`} dateTime={e.at}>
                {formatTime(e.at, { year: false })}
              </time>
              <span className={closed ? s.doneIcon : s.dot} aria-hidden="true">
                {closed && <Icon name="Success" size={20} />}
              </span>
              <div className={s.eventBody}>
                <p className={`t-body-medium-emphasized ${closed ? s.doneText : ''}`}>{title}</p>
                {detail && <p className={`t-body-small ${s.muted}`}>{detail}</p>}
                {e.from && e.to && e.from !== e.to && !closed && (
                  <p className={`t-body-small ${s.muted}`}>
                    {e.from} → {e.to}
                  </p>
                )}
                {e.reason && <p className={`t-body-small ${s.reason}`}>Reason: “{e.reason}”</p>}
                <p className={`t-body-small ${s.muted}`}>
                  by {by}
                  {e.actorId !== 'system' ? ` · ${e.role}` : ''}
                </p>
              </div>
            </li>
          );
        })}
      </ol>
    </Card>
  );
}
