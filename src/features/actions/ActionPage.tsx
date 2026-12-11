// T05 Action detail (J4 / TC04). The owner submits evidence versions and progress notes; the reviewer opens the
// T06 review panel. Every version stays in the history with its decision. The incident shows as a summary only
// unless the person is on the investigation team.
import { useEffect, useRef, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { Alert, Breadcrumb, Button, Card, Checkbox, FileUpload, SeverityBadge, StatusPill, Textarea, toast, useInlineFocus } from '../../components/ui';
import type { UploadedFile } from '../../components/ui';
import { Icon } from '../../components/icon/Icon';
import { can, canSeeInvestigation } from '../../domain/access';
import { isOpenAction } from '../../domain/derive';
import { submitEvidence, updateProgress } from '../../domain/lifecycle';
import { person } from '../../domain/people';
import { formatTime } from '../../domain/time';
import type { Action } from '../../domain/types';
import { useDb, useDemo, useNow } from '../../store/demo';
import { useCurrentPerson } from '../../store/session';
import { dueRelative, dueText } from './actions';
import { ReviewPanel } from './ReviewPanel';
import { Version } from './Version';
import { MoreTimeDecision, MoreTimeModal, MoreTimeOutcome, WorkFlag, WorkStatusCard, workable } from './WorkStatus';
import s from './Actions.module.css';

/** The owner's personal tick list: "this list is just for you" (kept for the session, never shared). */
const ticks = new Map<string, boolean[]>();
/** Evidence the owner chose but hasn't submitted yet, so a failed submit or a page switch loses nothing. */
const pending = new Map<string, { files: UploadedFile[]; note: string }>();

export function ActionPage() {
  const { id = '' } = useParams();
  const [params, setParams] = useSearchParams();
  const db = useDb();
  const now = useNow();
  const me = useCurrentPerson();
  const heading = useRef<HTMLHeadingElement>(null);
  const [askTime, setAskTime] = useState(false);
  const a = db.actions[id];
  // ?do=submit or ?do=progress (from My tasks' next-step buttons) opens the page at that section.
  const goTo = params.get('do');
  useEffect(() => {
    window.scrollTo(0, 0);
    heading.current?.focus({ preventScroll: true });
    if (goTo) requestAnimationFrame(() => document.getElementById(`do-${goTo}`)?.scrollIntoView({ block: 'start' }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);
  if (!a) return null;

  const inc = db.incidents[a.incidentRef];
  const owner = person(a.ownerId);
  const reviewer = person(a.reviewerId);
  const isOwner = a.ownerId === me.id;
  const canDecide = can(me, 'action.approve', { action: a });
  const reviewerRole = me.role === 'riskOfficer' || me.role === 'deptHead';
  const reviewOpen = params.get('review') === '1' && a.status === 'Evidence submitted' && (canDecide || (isOwner && reviewerRole));
  const due = dueText(a, now);
  const last = a.evidence[a.evidence.length - 1];
  const crumb = isOwner ? { label: 'My tasks', to: '/tasks' } : canDecide ? { label: 'Review queue', to: '/review' } : { label: 'Actions', to: '/actions' };
  const setReview = (on: boolean) => {
    const next = new URLSearchParams(params);
    if (on) next.set('review', '1');
    else next.delete('review');
    setParams(next, { replace: true });
  };

  return (
    <div className={s.page}>
      <Breadcrumb items={[crumb, { label: a.id }]} />
      <header className={s.detailHead}>
        <div>
          <div className={s.titleRow}>
            <h1 ref={heading} tabIndex={-1} className="t-headline-medium">
              {a.title}
            </h1>
            <StatusPill status={a.status} detail={a.status === 'Evidence submitted' ? `v${a.evidence.length}` : undefined} />
            <WorkFlag a={a} />
            <span className={`t-label-small ${s.chip} ${due.tone === 'overdue' ? s.chipLate : ''}`}>
              <Icon name="Clock" size={14} /> {due.text}
            </span>
          </div>
          <p className={`t-body-small ${s.muted} ${s.metaLine}`}>
            {a.id} · From{' '}
            <Link to={`/incidents/${a.incidentRef}`} className={s.ref}>
              {a.incidentRef}
            </Link>{' '}
            · Due {formatTime(a.dueDate, { time: false })} · Reviewer {reviewer.short}
          </p>
        </div>
        {a.status === 'Evidence submitted' && (canDecide || (isOwner && reviewerRole)) && (
          <Button onClick={() => setReview(true)}>Review evidence</Button>
        )}
      </header>

      {a.status === 'Changes requested' && last?.decision?.type === 'returned' && (
        <Alert status="warning" title={`Changes requested by ${person(last.decision.by).short} · ${formatTime(last.decision.at, { year: false })}`}>
          “{last.decision.reason}” {isOwner ? `Submit a new version below. Version ${last.v} stays in the history.` : `Waiting for ${owner.short} to submit version ${last.v + 1}.`}
        </Alert>
      )}
      {canDecide && <MoreTimeDecision a={a} />}
      {isOwner && <MoreTimeOutcome a={a} />}
      {a.status === 'Approved' && last?.decision?.type === 'approved' && (
        <Alert status="success" title={`Approved by ${person(last.decision.by).short} · ${formatTime(last.decision.at, { year: false })}`}>
          {last.decision.reason ? `“${last.decision.reason}” ` : ''}Nothing more to do on this action.
        </Alert>
      )}
      {a.status === 'Rejected' && <Alert status="info" title="This action was cancelled">{a.rejectReason ? `Reason: “${a.rejectReason}”` : ''}</Alert>}
      {a.status === 'Evidence submitted' && isOwner && (
        <Alert status="info" compact title={`Version ${last.v} is with ${reviewer.short} for review. You’re notified when they decide.`} />
      )}

      <div className={s.body}>
        <div className={s.main}>
          {workable(a) && <WorkStatusCard a={a} isOwner={isOwner} />}
          <Card title="What to do">
            <p className="t-body-medium">{a.description || a.title}</p>
            <p className={`t-body-small ${s.muted} ${s.small}`}>
              Set by {person(a.createdBy).short}
              {inc?.investigatorId === a.createdBy ? ' (investigator)' : ''} · {formatTime(a.createdAt, { year: false })}
            </p>
          </Card>

          {a.evidenceRequired.length > 0 && <Criteria a={a} interactive={isOwner && isOpenAction(a) && a.status !== 'Evidence submitted'} />}

          {isOwner && ['Not started', 'In progress', 'Changes requested'].includes(a.status) && (
            <div id="do-submit" className={s.anchor}>
              <SubmitEvidence a={a} />
            </div>
          )}

          <Card title="Evidence history">
            {a.evidence.length === 0 ? (
              <p className={`t-body-medium ${s.muted}`}>No evidence submitted yet.</p>
            ) : (
              <div className={s.versions}>
                {[...a.evidence].reverse().map((v) => (
                  <Version key={v.v} v={v} a={a} current={v.v === last.v} viewerIsReviewer={canDecide} />
                ))}
              </div>
            )}
          </Card>

          <div id="do-progress" className={s.anchor}>
            <Progress a={a} canAdd={isOwner && ['Not started', 'In progress', 'Changes requested'].includes(a.status)} autoOpen={goTo === 'progress'} />
          </div>
        </div>

        <aside className={s.rail} aria-label="Action details">
          <Card title="Details">
            <dl className={s.details}>
              <div>
                <dt className={`t-utility-overline ${s.muted}`}>Owner</dt>
                <dd className="t-body-medium">
                  {owner.name}
                  {isOwner ? ' (you)' : ''}
                  <span className={`t-body-small ${s.muted} ${s.meta}`}>{a.department}</span>
                </dd>
              </div>
              <div>
                <dt className={`t-utility-overline ${s.muted}`}>Reviewer</dt>
                <dd className="t-body-medium">
                  {reviewer.name}
                  {a.reviewerId === me.id ? ' (you)' : ''}
                  <span className={`t-body-small ${s.muted} ${s.meta}`}>{reviewer.role === 'riskOfficer' ? 'Risk & compliance' : reviewer.roleLabel}</span>
                </dd>
              </div>
              <div>
                <dt className={`t-utility-overline ${s.muted}`}>Due</dt>
                <dd className="t-body-medium">
                  {formatTime(a.dueDate, { time: false })}
                  <span className={`t-body-small ${due.tone === 'overdue' ? s.late : s.muted} ${s.meta}`}>{isOpenAction(a) ? dueRelative(a, now) : due.text}</span>
                </dd>
              </div>
              <div>
                <dt className={`t-utility-overline ${s.muted}`}>Created</dt>
                <dd className="t-body-medium">{formatTime(a.createdAt, { year: true })}</dd>
              </div>
            </dl>
            {/* Outside the <dl>: it holds only term and value pairs. */}
            {isOwner && workable(a) && (
              <div className={s.divider}>
                {a.timeRequest && !a.timeRequest.decision ? (
                  <p className={`t-body-small ${s.muted}`}>
                    More time requested ({formatTime(a.timeRequest.proposedDue, { time: false })}). Waiting for {reviewer.short}.
                  </p>
                ) : (
                  <>
                    <button type="button" className={`t-label-medium ${s.linkBtn}`} onClick={() => setAskTime(true)}>
                      Request more time
                    </button>
                    <p className={`t-body-small ${s.muted}`}>The reviewer decides on a new due date.</p>
                  </>
                )}
                <MoreTimeModal a={a} open={askTime} onOpenChange={setAskTime} />
              </div>
            )}
          </Card>
          {inc && (
            <Card title="Incident">
              <p className={`t-body-medium-emphasized ${s.incTitle}`}>
                <Link to={`/incidents/${inc.ref}`} className={s.ref}>
                  {inc.ref}
                </Link>{' '}
                · {inc.title}
              </p>
              {inc.severity && <SeverityBadge severity={inc.severity} size="sm" />}
              <p className={`t-body-small ${s.small}`}>{inc.summary ?? inc.description}</p>
              {!canSeeInvestigation(me, inc) && (
                <p className={`t-body-small ${s.lockNote}`}>
                  <Icon name="Lock" size={14} /> You see the summary only. Investigation details are restricted.
                </p>
              )}
            </Card>
          )}
        </aside>
      </div>

      <ReviewPanel a={a} open={reviewOpen} own={isOwner} onClose={() => setReview(false)} />
    </div>
  );
}

function Criteria({ a, interactive }: { a: Action; interactive: boolean }) {
  const [state, setState] = useState<boolean[]>(() => ticks.get(a.id) ?? a.evidenceRequired.map(() => false));
  const approved = a.status === 'Approved';
  return (
    <Card title="Evidence required">
      {approved ? (
        <>
          <ul className={s.checklist}>
            {a.evidenceRequired.map((c) => (
              <li key={c} className={`t-body-medium ${s.checkDone}`}>
                <Icon name="Success" size={16} /> {c}
              </li>
            ))}
          </ul>
          <p className={`t-body-small ${s.muted} ${s.small}`}>All {a.evidenceRequired.length === 3 ? 'three' : a.evidenceRequired.length} items were in the approved version.</p>
        </>
      ) : (
        <>
          <div className={s.checklist}>
            {a.evidenceRequired.map((c, k) => (
              <Checkbox
                key={c}
                label={c}
                checked={state[k]}
                disabled={!interactive}
                onChange={(v) => {
                  const next = state.map((x, j) => (j === k ? v : x));
                  ticks.set(a.id, next);
                  setState(next);
                }}
              />
            ))}
          </div>
          <p className={`t-body-small ${s.muted} ${s.small}`}>
            {interactive ? 'Tick items as you gather them; this list is just for you. ' : ''}The reviewer checks the evidence against this list.
          </p>
        </>
      )}
    </Card>
  );
}

function SubmitEvidence({ a }: { a: Action }) {
  const run = useDemo((st) => st.run);
  const saved = pending.get(a.id);
  const [files, setFiles] = useState<UploadedFile[]>(saved?.files ?? []);
  const [note, setNote] = useState(saved?.note ?? '');
  const [error, setError] = useState<string>();
  const [failed, setFailed] = useState(false);
  const [sending, setSending] = useState(false);
  const busy = useRef(false);
  const v = a.evidence.length + 1;
  const reviewer = person(a.reviewerId);
  useEffect(() => {
    pending.set(a.id, { files, note });
  }, [a.id, files, note]);

  const submit = async () => {
    if (busy.current) return;
    if (!files.length) {
      setError('Attach at least one file');
      return;
    }
    busy.current = true;
    setSending(true);
    const r = await run((d, x, n) => submitEvidence(d, x, n, a.id, { files, note }));
    busy.current = false;
    setSending(false);
    if (!r.ok) {
      if (r.code === 'unavailable') setFailed(true);
      else setError(r.message);
      return;
    }
    pending.delete(a.id);
    setFailed(false);
    toast({ status: 'success', message: `Version ${v} submitted. ${reviewer.name} is notified.` });
  };

  return (
    <Card title={v > 1 ? `Submit evidence · version ${v}` : 'Submit evidence'}>
      <div className={s.form}>
        {failed && <Alert status="error" title="Not submitted yet">Your files and note are kept. Select Submit again.</Alert>}
        <FileUpload
          label="Evidence files"
          hideLabel
          files={files}
          onChange={(f) => {
            setFiles(f);
            setError(undefined);
          }}
        />
        {error && <p className={`t-body-small ${s.error}`} role="alert">{error}</p>}
        <Textarea label="Note for the reviewer" optional placeholder="What does this evidence show?" rows={3} value={note} onChange={(e) => setNote(e.target.value)} />
        <div className={s.formFoot}>
          <p className={`t-body-small ${s.muted}`}>{reviewer.short} is notified when you submit.</p>
          <Button onClick={submit} loading={sending}>
            {v > 1 ? `Submit version ${v}` : 'Submit evidence'}
          </Button>
        </div>
      </div>
    </Card>
  );
}

function Progress({ a, canAdd, autoOpen }: { a: Action; canAdd: boolean; autoOpen?: boolean }) {
  const run = useDemo((st) => st.run);
  const [open, setOpen] = useState(!!autoOpen && canAdd);
  useInlineFocus(open, 'progress');
  const [text, setText] = useState('');
  const [error, setError] = useState<string>();
  const [saving, setSaving] = useState(false);
  const save = async () => {
    if (!text.trim()) return setError('Write a progress note');
    setSaving(true);
    const r = await run((d, x, n) => updateProgress(d, x, n, a.id, text));
    setSaving(false);
    if (!r.ok) return setError(r.code === 'unavailable' ? 'Not saved. Your note is kept. Try again.' : r.message);
    setText('');
    setOpen(false);
    setError(undefined);
    toast({ status: 'success', message: 'Progress note added' });
  };
  return (
    <Card
      title="Progress notes"
      actions={
        canAdd &&
        !open && (
          <span data-inline-trigger="progress">
            <Button variant="secondary" size="sm" onClick={() => setOpen(true)}>
              Add note
            </Button>
          </span>
        )
      }
    >
      {open && (
        <div className={`${s.form} ${s.small}`} data-inline-form="progress">
          <Textarea label="Progress note" required rows={2} value={text} onChange={(e) => { setText(e.target.value); setError(undefined); }} error={error} />
          <div className={s.panelButtons}>
            <Button variant="secondary" onClick={() => setOpen(false)} disabled={saving}>
              Cancel
            </Button>
            <Button onClick={save} loading={saving}>
              Add note
            </Button>
          </div>
        </div>
      )}
      {a.notes.length === 0 ? (
        !open && <p className={`t-body-medium ${s.muted}`}>No progress notes yet.</p>
      ) : (
        <ul className={`${s.notes} ${open ? s.small : ''}`}>
          {a.notes.map((n) => (
            <li key={n.at + n.text} className={s.note}>
              <span className={`t-body-small ${s.muted}`}>{formatTime(n.at, { year: false })}</span>
              <span className="t-body-medium">{n.text}</span>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}
