// T07 Update Request Reply: the executive's message as sent, the actions in question with facts, and a structured
// reply (status, reasons, recovery date, help) that is comparable across departments (MT-04). No records change:
// it is recorded as update.provided on each action and the sender is notified (D-024).
import { useEffect, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { Alert, Breadcrumb, Button, Card, DatePicker, Flag, StatusPill, Table, Td, Textarea, Th, Tr, toast } from '../../components/ui';
import { Icon } from '../../components/icon/Icon';
import { replyToUpdateRequest } from '../../domain/lifecycle';
import { person } from '../../domain/people';
import { addDays, formatTime } from '../../domain/time';
import { daysOverdue, isOverdue } from '../../domain/derive';
import { useDb, useDemo, useNow } from '../../store/demo';
import { useCurrentPerson } from '../../store/session';
import { AccessRestricted } from '../access/AccessRestricted';
import s from './Tasks.module.css';
import { WorkFlag } from '../actions/WorkStatus';

export const delayReasons = ['Waiting on a supplier', 'Staff capacity', 'Waiting on another team', 'Scope changed', 'Other'];
const words = ['none', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten'];
const count = (n: number) => words[n] ?? String(n);
const short = (d: string) => formatTime(d, { year: false, time: false });

export function UpdateReplyPage() {
  const { id = '' } = useParams();
  const db = useDb();
  const me = useCurrentPerson();
  const u = db.updateRequests.find((x) => x.id === id);
  if (!u || (u.headId !== me.id && u.sentBy !== me.id)) return <AccessRestricted reference={id} />;
  return <Reply key={u.id} id={u.id} />;
}

function Reply({ id }: { id: string }) {
  const db = useDb();
  const now = useNow();
  const me = useCurrentPerson();
  const run = useDemo((st) => st.run);
  const heading = useRef<HTMLHeadingElement>(null);
  const u = db.updateRequests.find((x) => x.id === id)!;
  const from = person(u.sentBy);
  const head = person(u.headId);
  const answering = u.headId === me.id && !u.reply;
  const actions = u.actionIds.map((a) => db.actions[a]).filter(Boolean);
  const today = now.slice(0, 10);

  const [text, setText] = useState('');
  const [reasons, setReasons] = useState<string[]>([]);
  const [recovery, setRecovery] = useState('');
  const [help, setHelp] = useState('');
  const [forecasts, setForecasts] = useState<Record<string, string>>({});
  const [errors, setErrors] = useState<{ text?: string; reasons?: string; recovery?: string }>({});
  const [failed, setFailed] = useState(false);
  const [sending, setSending] = useState(false);
  useEffect(() => heading.current?.focus({ preventScroll: true }), []);

  const send = async () => {
    const e: typeof errors = {};
    if (!text.trim()) e.text = 'Write the current status';
    if (!reasons.length) e.reasons = 'Choose at least one reason';
    if (!recovery) e.recovery = 'Choose a recovery date';
    else if (recovery <= today) e.recovery = 'Choose a date after today';
    setErrors(e);
    if (Object.keys(e).length) {
      document.getElementById(e.text ? 'reply-status' : e.reasons ? 'reply-reasons' : 'reply-recovery')?.focus();
      return;
    }
    setSending(true);
    const r = await run((d, a, n) => replyToUpdateRequest(d, a, n, u.id, { text, reasons, recoveryDate: recovery, help, forecasts }));
    setSending(false);
    if (!r.ok) {
      if (r.code === 'unavailable') return setFailed(true);
      return setErrors({ text: r.message });
    }
    setFailed(false);
    toast({ status: 'success', message: `Update sent to ${from.name}` });
    window.scrollTo(0, 0);
  };

  return (
    <div className={s.page}>
      <Breadcrumb items={[me.id === u.headId ? { label: 'My tasks', to: '/tasks' } : { label: 'Dashboard', to: '/dashboard' }, { label: u.id }]} />
      <header className={s.head}>
        <h1 ref={heading} tabIndex={-1} className="t-headline-medium">
          {me.id === u.headId ? `Update requested by ${from.name}` : `Update request to ${head.name}`}
        </h1>
        <p className={`t-body-medium ${s.muted}`}>
          {me.id === u.headId ? from.title ?? from.roleLabel : head.roleLabel} · {me.id === u.headId ? 'received' : 'sent'} {formatTime(u.sentAt, { year: false })} · reply by{' '}
          {short(u.replyBy)}
        </p>
      </header>

      {u.reply && (
        <Alert status="success" title={me.id === u.headId ? `You replied ${formatTime(u.reply.at, { year: false })}` : `${head.name} replied ${formatTime(u.reply.at, { year: false })}`}>
          {me.id === u.headId ? `${from.name} has been notified. ` : ''}No due dates changed: only reviewers can change them.
        </Alert>
      )}

      <div className={s.message}>
        <p className={`t-label-small-emphasized ${s.overline}`}>Message</p>
        <p className="t-body-medium">“{u.message}”</p>
      </div>

      <section className={s.group} aria-labelledby="ur-actions">
        <h2 id="ur-actions" className="t-title-medium">
          The {count(actions.length)} overdue {actions.length === 1 ? 'action' : 'actions'}
        </h2>
        <Table caption="Actions in this request" minWidth={answering ? 860 : 760}>
          <thead>
            <tr>
              <Th>Action</Th>
              <Th width={130}>Owner</Th>
              <Th width={90}>Due</Th>
              <Th width={170}>Status</Th>
              <Th width={answering ? 190 : 150}>Expected done {answering ? '(optional)' : ''}</Th>
            </tr>
          </thead>
          <tbody>
            {actions.map((a) => (
              <Tr key={a.id}>
                <Td>
                  <Link to={`/actions/${a.id}`} className={`t-label-small ${s.ref}`}>
                    {a.id}
                  </Link>
                  <span className="t-body-medium" style={{ display: 'block' }}>
                    {a.title}
                  </span>
                </Td>
                <Td>{person(a.ownerId).short}</Td>
                <Td>{short(a.dueDate)}</Td>
                <Td type="badge">
                  <span className={s.statusCell}>
                    <StatusPill status={a.status} />
                    <WorkFlag a={a} />
                    {isOverdue(a, now) && <Flag flag="Overdue" label={`Overdue · ${daysOverdue(a, now)} days`} />}
                  </span>
                </Td>
                <Td type={answering ? 'badge' : 'text'}>
                  {answering ? (
                    <DatePicker
                      className={s.cellPicker}
                      label={`Expected done for ${a.id}`}
                      value={forecasts[a.id] ?? ''}
                      onChange={(v) => setForecasts((cur) => ({ ...cur, [a.id]: v }))}
                      min={addDays(today, 1)}
                      today={today}
                      placeholder="dd mmm"
                    />
                  ) : u.reply?.forecasts[a.id] ? (
                    short(u.reply.forecasts[a.id])
                  ) : (
                    <span className={s.muted}>—</span>
                  )}
                </Td>
              </Tr>
            ))}
          </tbody>
        </Table>
      </section>

      {u.reply ? (
        <Card title={me.id === u.headId ? 'Your update' : `${head.name.split(' ')[0]}’s update`}>
          <dl className={`t-body-medium ${s.replyGrid}`}>
            <dt>Current status</dt>
            <dd>{u.reply.text}</dd>
            <dt>Reason for delay</dt>
            <dd>{u.reply.reasons.join(' · ')}</dd>
            <dt>Recovery date</dt>
            <dd>{formatTime(u.reply.recoveryDate, { time: false })}</dd>
            <dt>Help needed</dt>
            <dd>{u.reply.help ?? <span className={s.muted}>None</span>}</dd>
          </dl>
          {me.id === u.headId && (
            <p className={s.below}>
              <Button variant="secondary" to="/tasks">
                Back to My tasks
              </Button>
            </p>
          )}
        </Card>
      ) : answering ? (
        <Card title="Your update">
          <div className={s.form}>
            {failed && (
              <Alert status="error" title="Not sent yet">
                Your update is kept. Select Send update again.
              </Alert>
            )}
            <Textarea id="reply-status" label="Current status" required value={text} onChange={(e) => setText(e.target.value)} error={errors.text} rows={3} placeholder="Where each action stands and what finishes first." />
            <fieldset className={s.fieldset} aria-describedby={errors.reasons ? 'reply-reasons-error' : undefined}>
              <legend className={`t-body-medium-emphasized ${s.legend}`}>
                Reason for delay<span className={s.req} aria-hidden="true">*</span>
                <span className="sr-only"> (required)</span>
                <span className={`t-body-small ${s.muted}`}> Choose all that apply</span>
              </legend>
              {errors.reasons && (
                <p id="reply-reasons-error" className={`t-body-small ${s.late}`}>
                  <Icon name="Error" size={16} /> {errors.reasons}
                </p>
              )}
              <div className={s.chips} id="reply-reasons" tabIndex={-1}>
                {delayReasons.map((r) => {
                  const on = reasons.includes(r);
                  return (
                    <button key={r} type="button" className={`t-label-medium ${s.chip}`} aria-pressed={on} onClick={() => setReasons((cur) => (cur.includes(r) ? cur.filter((x) => x !== r) : [...cur, r]))}>
                      {on && <Icon name="Check" size={16} />}
                      {r}
                    </button>
                  );
                })}
              </div>
            </fieldset>
            <DatePicker id="reply-recovery" label={`Recovery date for all ${count(actions.length)}`} required value={recovery} onChange={setRecovery} min={addDays(today, 1)} today={today} error={errors.recovery} />
            <Textarea label="Help needed" optional value={help} onChange={(e) => setHelp(e.target.value)} rows={2} placeholder="A decision, budget or another team’s time." />
            <div className={s.formFoot}>
              <p className={`t-body-small ${s.muted}`}>Your reply goes to {from.name}. It doesn’t change any due dates — only reviewers can do that.</p>
              <Button onClick={send} loading={sending}>
                Send update
              </Button>
            </div>
          </div>
        </Card>
      ) : (
        <Card title={`${head.name.split(' ')[0]}’s update`}>
          <p className={`t-body-medium ${s.muted}`}>
            No reply yet. {head.name.split(' ')[0]} sees this in My tasks{u.replyBy < today ? ` and has been reminded: the reply was due ${short(u.replyBy)}.` : '.'}
          </p>
        </Card>
      )}
    </div>
  );
}
