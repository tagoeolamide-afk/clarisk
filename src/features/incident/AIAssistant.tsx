// T09 AI assistant: every suggestion is a draft with its reason and confidence. A person accepts, edits or rejects it,
// and only then does anything reach the record, with their name and the time (D-012, TC07).
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { AISuggestion, Alert, Button, CountBadge, IconButton, Panel, RadioGroup, Textarea } from '../../components/ui';
import { Icon } from '../../components/icon/Icon';
import { decideSuggestion } from '../../domain/lifecycle';
import { person } from '../../domain/people';
import { formatTime, toMs } from '../../domain/time';
import type { AISuggestion as Suggestion, Category, Incident, Severity } from '../../domain/types';
import { useDb, useDemo } from '../../store/demo';
import s from './AI.module.css';

const fieldLabel: Record<Suggestion['field'], string> = { category: 'Category', severity: 'Severity', summary: 'Summary', recurrence: 'Recurrence', action: 'Action' };
const order: Suggestion['field'][] = ['category', 'severity', 'summary', 'recurrence', 'action'];
const rejectReasons = ['Not accurate', 'Not relevant', 'Duplicate', 'Other'];
const categories: Category[] = ['Operational', 'Cybersecurity', 'Fraud', 'Internal control', 'Customer complaint', 'Compliance'];
const severities: Severity[] = ['Low', 'Medium', 'High', 'Critical'];

export function AIAssistant({ i, open, docked, onClose: close }: { i: Incident; open: boolean; docked: boolean; onClose: () => void }) {
  // Keyboard: the docked panel takes focus when it opens (its trigger card is replaced by it), and closing it
  // returns focus to the "Open AI assistant" button, so a keyboard user never lands back at the top of the page.
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    if (docked && open) heading.current?.focus();
  }, [docked, open]);
  const onClose = () => {
    close();
    // The trigger card renders again after the URL updates; wait for it (a few frames at most).
    let tries = 0;
    const back = () => {
      const el = document.querySelector<HTMLElement>('[data-ai-trigger]');
      if (el) el.focus();
      else if (tries++ < 20) requestAnimationFrame(back);
    };
    requestAnimationFrame(back);
  };
  const waiting = i.ai.filter((x) => x.state === 'awaiting').sort((a, b) => order.indexOf(a.field) - order.indexOf(b.field));
  const reviewed = i.ai.filter((x) => x.state !== 'awaiting').sort((a, b) => (a.decidedAt ?? '').localeCompare(b.decidedAt ?? ''));

  const body = (
    <>
      <Alert status="info" compact title="Suggestions are drafts. Nothing changes until you confirm." />
      <section aria-labelledby="ai-waiting" className={s.section}>
        <h3 id="ai-waiting" className={`t-utility-overline ${s.muted}`}>
          Waiting for review · {waiting.length}
        </h3>
        {waiting.length === 0 ? (
          <p className={`t-body-small ${s.muted}`}>Nothing is waiting. Every suggestion for {i.ref} has been reviewed.</p>
        ) : (
          waiting.map((x) => <SuggestionCard key={x.id} i={i} x={x} />)
        )}
      </section>
      {reviewed.length > 0 && (
        <section aria-labelledby="ai-reviewed" className={s.section}>
          <h3 id="ai-reviewed" className={`t-utility-overline ${s.muted}`}>
            Reviewed · {reviewed.length}
          </h3>
          <ul className={s.reviewed}>
            {reviewed.map((x) => (
              <ReviewedRow key={x.id} i={i} x={x} />
            ))}
          </ul>
        </section>
      )}
    </>
  );

  const title = (
    <span className={s.title}>
      <Icon name="Sparkle" size={20} /> AI assistant
      {waiting.length > 0 && (
        <span className={s.waiting}>
          <CountBadge count={waiting.length} tone="brand" />
          <span className={`t-body-small ${s.muted}`}>waiting for review</span>
        </span>
      )}
    </span>
  );

  if (!docked)
    return (
      <Panel open={open} onOpenChange={(o) => !o && onClose()} title="AI assistant" subtitle={waiting.length ? `${waiting.length} waiting for review` : 'All reviewed'}>
        {body}
      </Panel>
    );
  if (!open) return null;
  return (
    <aside className={s.dock} aria-labelledby="ai-dock-title">
      <header className={s.dockHead}>
        <h2 id="ai-dock-title" ref={heading} tabIndex={-1} className={`t-title-medium ${s.dockTitle}`}>
          {title}
        </h2>
        <IconButton icon="Close" size="sm" label="Close AI assistant" onClick={onClose} />
      </header>
      <div className={s.dockBody}>{body}</div>
    </aside>
  );
}

type Mode = 'view' | 'edit' | 'reject' | 'link' | 'review';

function SuggestionCard({ i, x }: { i: Incident; x: Suggestion }) {
  const run = useDemo((st) => st.run);
  const db = useDb();
  const [mode, setMode] = useState<Mode>('view');
  const [value, setValue] = useState(x.value);
  const [reason, setReason] = useState('');
  const [note, setNote] = useState('');
  const [error, setError] = useState<string>();
  const [failed, setFailed] = useState(false);
  const [busy, setBusy] = useState(false);

  const decide = async (d: Parameters<typeof decideSuggestion>[5]) => {
    setBusy(true);
    setFailed(false);
    const r = await run((db2, a, n) => decideSuggestion(db2, a, n, i.ref, x.id, d));
    setBusy(false);
    if (!r.ok) {
      if (r.code === 'unavailable') setFailed(true);
      else setError(r.message);
    }
  };
  const cancel = () => {
    setMode('view');
    setError(undefined);
    setFailed(false);
    setValue(x.value);
  };
  const fail = failed && (
    <Alert status="error" title="Not saved yet">
      Nothing you chose is lost. Try again.
    </Alert>
  );

  let inner: ReactNode = undefined;
  let actions: ReactNode = undefined;

  if (x.field === 'recurrence' && mode === 'view') {
    actions = (
      <>
        <Button size="sm" variant="secondary" icon="Check" onClick={() => setMode('link')}>
          Link both
        </Button>
        <Button size="sm" variant="tertiary" onClick={() => setMode('review')}>
          Review
        </Button>
        <Button size="sm" variant="tertiary" onClick={() => setMode('reject')}>
          Dismiss
        </Button>
      </>
    );
  }

  const linked = (x.links ?? []).map((r) => db.incidents[r]).filter(Boolean);
  const linkList = (
    <ul className={s.links}>
      {linked.map((l) => (
        <li key={l.ref} className="t-body-small">
          <Icon name="Check" size={16} />
          <span>
            <Link to={`/incidents/${l.ref}`} className={s.refLink}>
              {l.ref}
            </Link>{' '}
            · {l.branch} · {l.title} · {l.status}
          </span>
        </li>
      ))}
    </ul>
  );

  if (mode === 'link' || mode === 'review') {
    inner = (
      <div className={s.work}>
        <p className="t-body-medium-emphasized">{mode === 'link' ? `Link these ${linked.length} incidents to ${i.ref}?` : `Similar incidents in the last 90 days`}</p>
        {linkList}
        <p className={`t-body-small ${s.muted}`}>Each incident gets a “Related” link and the change is recorded in Activity. You can unlink later.</p>
        {fail}
        <div className={s.row}>
          <Button size="sm" loading={busy} onClick={() => decide({ decision: 'accept' })}>
            {mode === 'link' ? 'Confirm link' : 'Link both'}
          </Button>
          <Button size="sm" variant="tertiary" onClick={cancel}>
            Back
          </Button>
        </div>
      </div>
    );
  }

  if (mode === 'edit') {
    const choice = x.field === 'category' ? categories : x.field === 'severity' ? severities : null;
    inner = (
      <form
        className={s.work}
        onSubmit={(e) => {
          e.preventDefault();
          if (!value.trim()) return setError(`Enter the ${fieldLabel[x.field].toLowerCase()} you want to keep`);
          decide({ decision: 'edit', value });
        }}
      >
        {choice ? (
          <RadioGroup legend={`Your ${fieldLabel[x.field].toLowerCase()}`} value={value} onChange={setValue} options={choice.map((c) => ({ value: c, label: c }))} error={error} />
        ) : (
          <Textarea label={`Your ${fieldLabel[x.field].toLowerCase()}`} required rows={x.field === 'summary' ? 4 : 2} value={value} error={error} onChange={(e) => setValue(e.target.value)} />
        )}
        <p className={`t-body-small ${s.muted}`}>Saved as your wording, with the AI original kept in the history.</p>
        {fail}
        <div className={s.row}>
          <Button size="sm" type="submit" loading={busy}>
            Save and confirm
          </Button>
          <Button size="sm" variant="tertiary" onClick={cancel}>
            Cancel
          </Button>
        </div>
      </form>
    );
  }

  if (mode === 'reject') {
    inner = (
      <form
        className={s.work}
        onSubmit={(e) => {
          e.preventDefault();
          if (!reason) return setError('Choose why you are rejecting it');
          decide({ decision: 'reject', reason: note.trim() ? `${reason}: ${note.trim()}` : reason });
        }}
      >
        <RadioGroup legend={x.field === 'recurrence' ? 'Why are you dismissing this?' : 'Why are you rejecting this?'} required value={reason} onChange={(v) => { setReason(v); setError(undefined); }} options={rejectReasons.map((r) => ({ value: r, label: r }))} error={error} />
        <Textarea label="Note" optional rows={3} maxLength={500} value={note} onChange={(e) => setNote(e.target.value)} />
        <p className={`t-body-small ${s.muted}`}>Recorded in Activity with your name and the time. It helps improve future suggestions.</p>
        {fail}
        <div className={s.row}>
          <Button size="sm" type="submit" loading={busy}>
            {x.field === 'recurrence' ? 'Dismiss suggestion' : 'Reject suggestion'}
          </Button>
          <Button size="sm" variant="tertiary" onClick={cancel}>
            Cancel
          </Button>
        </div>
      </form>
    );
  }

  return (
    <AISuggestion
      field={fieldLabel[x.field]}
      value={x.value}
      reason={x.reason}
      confidence={x.confidence}
      onAccept={() => decide({ decision: 'accept' })}
      onEdit={() => setMode('edit')}
      onReject={() => setMode('reject')}
      actions={actions}
    >
      {inner ?? (failed || error ? (
        <div className={s.work}>
          {fail}
          {error && <Alert status="error" compact title={error} />}
          <div className={s.row}>
            <Button size="sm" variant="secondary" icon="Check" loading={busy} onClick={() => decide({ decision: 'accept' })}>
              Accept
            </Button>
            <Button size="sm" variant="tertiary" onClick={cancel}>
              Cancel
            </Button>
          </div>
        </div>
      ) : undefined)}
    </AISuggestion>
  );
}

function ReviewedRow({ i, x }: { i: Incident; x: Suggestion }) {
  const [show, setShow] = useState(false);
  const shown = x.state === 'rejected' ? x.value : (x.finalValue ?? x.value);
  const stage = i.triagedAt && x.decidedAt && toMs(x.decidedAt) > toMs(i.triagedAt) ? 'in investigation' : 'in triage';
  const label = { accepted: 'Accepted', edited: 'Edited', rejected: x.field === 'recurrence' ? 'Dismissed' : 'Rejected', awaiting: '' }[x.state];
  const id = `orig-${x.id}`;
  return (
    <li className={s.reviewedRow}>
      <div className={s.reviewedTop}>
        <p className={`t-body-medium-emphasized ${x.state === 'rejected' ? s.struck : ''}`}>
          {fieldLabel[x.field]}: {shown}
        </p>
        <span className={`t-label-small ${s.badge} ${s[x.state]}`}>{label}</span>
      </div>
      <div className={s.reviewedMeta}>
        <span className={`t-body-small ${s.muted}`}>
          {x.decidedBy ? person(x.decidedBy).short : ''} · {x.decidedAt ? formatTime(x.decidedAt, { year: false }) : ''} · {stage}
        </span>
        <button type="button" className={`t-label-small ${s.linkBtn}`} aria-expanded={show} aria-controls={id} onClick={() => setShow(!show)}>
          {show ? 'Hide AI original' : 'Show AI original'}
        </button>
      </div>
      {show && (
        <div id={id} className={s.original}>
          <p className="t-body-small">
            <span className={s.muted}>AI suggested:</span> {x.value} <span className={s.muted}>· {x.confidence} confidence</span>
          </p>
          <p className={`t-body-small ${s.muted}`}>{x.reason}</p>
          {x.rejectReason && <p className="t-body-small">Reason given: “{x.rejectReason}”</p>}
        </div>
      )}
    </li>
  );
}
