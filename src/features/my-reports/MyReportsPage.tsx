// My Reports list (Default and Empty): the reporter's own reports only, with their four-stage pill,
// and the unfinished draft if there is one (D-028).
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Button, EmptyState, StatusPill, Table, Tabs, Td, Th, Tr, toast } from '../../components/ui';
import { Icon } from '../../components/icon/Icon';
import { ownReports } from '../../domain/access';
import { discardDraft, saveDraft } from '../../domain/lifecycle';
import { formatDate, formatTime } from '../../domain/time';
import type { Incident } from '../../domain/types';
import { useDb, useDemo } from '../../store/demo';
import { useCurrentPerson } from '../../store/session';
import { isInProgress, stageOf, stageTimeline } from './reporter';
import s from './MyReports.module.css';

function lastUpdate(i: Incident, db: ReturnType<typeof useDb>) {
  const reached = stageTimeline(i, db).filter((x) => x.state !== 'todo' && x.at);
  const last = reached.at(-1)!;
  const day = formatDate(last.at!, false);
  if (last.stage === 'Resolved' || last.stage === 'Closed') return `${last.stage} · ${day}`;
  if (last.stage === 'Reported') return `Submitted · ${day}`;
  return `Stage changed · ${day}`;
}

export function MyReportsPage() {
  const me = useCurrentPerson();
  const db = useDb();
  const runLocal = useDemo((st) => st.runLocal);
  const navigate = useNavigate();
  const [tab, setTab] = useState('all');
  const mine = ownReports(me, db).sort((a, b) => b.reportedAt.localeCompare(a.reportedAt));
  const draft = db.drafts[me.id];

  const lists = {
    all: mine,
    progress: mine.filter(isInProgress),
    resolved: mine.filter((i) => !isInProgress(i)),
  };

  const discard = () => {
    const kept = draft;
    runLocal((d, a) => discardDraft(d, a));
    toast({
      status: 'info',
      message: 'Draft discarded',
      action: { label: 'Undo', onClick: () => runLocal((d, a) => saveDraft(d, a, kept.savedAt, kept.values)) },
    });
  };

  const table = (rows: Incident[], label: string) => (
    <>
      <Table caption={`${label} reports`} minWidth={600}>
        <thead>
          <tr>
            <Th width={112}>Reference</Th>
            <Th>Title</Th>
            <Th width={120}>Reported</Th>
            <Th width={176}>Stage</Th>
            <Th width={168}>Last update</Th>
            <Th width={44}>
              <span className="sr-only">Open</span>
            </Th>
          </tr>
        </thead>
        <tbody>
          {rows.map((i) => (
            <Tr key={i.ref} className={s.row} onClick={() => navigate(`/my-reports/${i.ref}`)}>
              <Td type="link">
                <a href={`/my-reports/${i.ref}`} onClick={(e) => { e.preventDefault(); e.stopPropagation(); navigate(`/my-reports/${i.ref}`); }}>
                  {i.ref}
                </a>
              </Td>
              <Td>{i.title}</Td>
              <Td type="secondary">{formatDate(i.reportedAt)}</Td>
              <Td type="badge">
                <StatusPill status={stageOf(i)} />
              </Td>
              <Td type="secondary">{lastUpdate(i, db)}</Td>
              <Td className={s.chev} aria-hidden="true">
                <Icon name="ChevronRight" size={16} />
              </Td>
            </Tr>
          ))}
        </tbody>
      </Table>
      <p className={`t-body-small ${s.muted}`}>
        Showing {rows.length} of {rows.length} report{rows.length === 1 ? '' : 's'}
      </p>
    </>
  );

  return (
    <section className={s.page} aria-labelledby="mr-title">
      <header>
        <h1 id="mr-title" className="t-headline-medium">
          My reports
        </h1>
        <p className={`t-body-medium ${s.muted}`}>Reports you’ve submitted and how they’re progressing.</p>
      </header>

      {draft && (
        <div className={s.draft} role="status">
          <Icon name="File" size={20} className={s.draftIcon} />
          <div className={s.draftText}>
            <p className="t-body-medium-emphasized">You have an unfinished report</p>
            <p className="t-body-small">
              “{draft.values.title || 'Untitled report'}” · last saved {formatTime(draft.savedAt, { year: false })} · not submitted yet
            </p>
          </div>
          <div className={s.draftActions}>
            <Button variant="tertiary" onClick={discard}>
              Discard
            </Button>
            <Button to="/report">Continue</Button>
          </div>
        </div>
      )}

      {mine.length === 0 ? (
        <div className={s.empty}>
          <EmptyState icon="File" title="No reports yet" action={<Button to="/report" icon="Plus">Report an incident</Button>}>
            When you report an incident, its reference and progress will appear here.
          </EmptyState>
          <p className={`t-body-small ${s.muted}`}>Not sure whether something counts? Report it anyway. The risk &amp; compliance team will decide.</p>
        </div>
      ) : (
        <Tabs
          label="Filter your reports"
          value={tab}
          onValueChange={setTab}
          tabs={[
            { value: 'all', label: 'All', count: lists.all.length, content: table(lists.all, 'All') },
            { value: 'progress', label: 'In progress', count: lists.progress.length, content: table(lists.progress, 'In progress') },
            { value: 'resolved', label: 'Resolved', count: lists.resolved.length, content: table(lists.resolved, 'Resolved') },
          ]}
        />
      )}
    </section>
  );
}
