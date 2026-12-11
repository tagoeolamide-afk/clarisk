// The owner's control over an action between hand-overs (D-187). The lifecycle statuses still change only at a
// hand-over (evidence submitted, returned, approved); here the owner says how the work is going and can ask for
// more time. Everyone who can see the action sees the same card; only the owner can change it.
import { useState } from 'react';
import { Alert, Button, Card, DatePicker, Flag, Modal, RadioGroup, Textarea, toast } from '../../components/ui';
import { Icon } from '../../components/icon/Icon';
import { decideMoreTime, requestMoreTime, setWorkState, startWork } from '../../domain/lifecycle';
import { person } from '../../domain/people';
import { formatTime } from '../../domain/time';
import type { Action, WorkState } from '../../domain/types';
import { useDemo, useNow } from '../../store/demo';
import s from './Actions.module.css';

export const workable = (a: Action) => a.status === 'Not started' || a.status === 'In progress' || a.status === 'Changes requested';
const kept = 'Not saved. What you wrote is kept. Try again.';

/** Blocked or At risk as a Flag, for lists and headers. Nothing when on track. */
export function WorkFlag({ a }: { a: Action }) {
  if (!a.workState || !workable(a)) return null;
  return <Flag flag={a.workState.state === 'Blocked' ? 'Blocked' : 'At risk'} />;
}

export function WorkStatusCard({ a, isOwner }: { a: Action; isOwner: boolean }) {
  const run = useDemo((st) => st.run);
  const [editing, setEditing] = useState(false);
  const [starting, setStarting] = useState(false);
  const w = a.workState;
  const state: WorkState = w?.state ?? 'On track';
  const req = a.timeRequest;
  const reviewer = person(a.reviewerId);
  const start = async () => {
    setStarting(true);
    const r = await run((d, x, n) => startWork(d, x, n, a.id));
    setStarting(false);
    if (!r.ok) return toast({ status: 'error', message: r.code === 'unavailable' ? 'Not started yet. Try again.' : r.message });
    toast({ status: 'success', message: `${a.id} is in progress. ${reviewer.short} can see it.` });
  };
  return (
    <Card
      title="Work status"
      actions={
        isOwner &&
        workable(a) && (
          <span className={s.panelButtons}>
            {a.status === 'Not started' && (
              <Button variant="secondary" size="sm" onClick={start} loading={starting}>
                Start work
              </Button>
            )}
            <Button variant="secondary" size="sm" icon="Edit" onClick={() => setEditing(true)}>
              Update status
            </Button>
          </span>
        )
      }
    >
      <div className={s.workState}>
        {state === 'On track' ? (
          <p className={`t-body-medium-emphasized ${s.onTrack}`}>
            <Icon name="Success" size={16} /> {a.status === 'Not started' ? 'Not started yet' : 'On track'}
          </p>
        ) : (
          <WorkFlag a={a} />
        )}
        {w && (
          <dl className={s.workLines}>
            <div>
              <dt className={`t-utility-overline ${s.muted}`}>{state === 'Blocked' ? 'What’s blocking it' : 'Why'}</dt>
              <dd className="t-body-medium">{w.reason}</dd>
            </div>
            {w.needs && (
              <div>
                <dt className={`t-utility-overline ${s.muted}`}>Needs</dt>
                <dd className="t-body-medium">{w.needs}</dd>
              </div>
            )}
          </dl>
        )}
        <p className={`t-body-small ${s.muted}`}>
          {w ? `Set by ${person(w.by).short} · ${formatTime(w.at, { year: false })}. ` : ''}
          {isOwner ? `${reviewer.short} and your department head see this status.` : `Set by the owner, ${person(a.ownerId).short}.`}
        </p>
        {req && !req.decision && (
          <p className={`t-body-small ${s.pendingTime}`}>
            <Icon name="Hourglass" size={14} /> More time requested: due {formatTime(req.proposedDue, { time: false })} instead of {formatTime(a.dueDate, { time: false })}. Waiting for{' '}
            {reviewer.short}.
          </p>
        )}
      </div>
      {isOwner && <WorkStateModal a={a} open={editing} onOpenChange={setEditing} />}
    </Card>
  );
}

const choices = [
  { value: 'On track', label: 'On track', example: 'The work is going to plan for the due date.' },
  { value: 'At risk', label: 'At risk', example: 'It may miss the due date. Say why.' },
  { value: 'Blocked', label: 'Blocked', example: 'You can’t carry on until something changes. Say what you need.' },
];

function WorkStateModal({ a, open, onOpenChange }: { a: Action; open: boolean; onOpenChange: (o: boolean) => void }) {
  const run = useDemo((st) => st.run);
  const [state, setState] = useState<WorkState>(a.workState?.state ?? 'On track');
  const [reason, setReason] = useState(a.workState?.reason ?? '');
  const [needs, setNeeds] = useState(a.workState?.needs ?? '');
  const [errors, setErrors] = useState<{ reason?: string; needs?: string; form?: string }>({});
  const [saving, setSaving] = useState(false);
  const reset = (o: boolean) => {
    if (o) {
      setState(a.workState?.state ?? 'On track');
      setReason(a.workState?.reason ?? '');
      setNeeds(a.workState?.needs ?? '');
      setErrors({});
    }
    onOpenChange(o);
  };
  const save = async () => {
    const e: typeof errors = {};
    if (state !== 'On track' && !reason.trim()) e.reason = state === 'Blocked' ? 'Say what is blocking the work' : 'Say why the due date is at risk';
    if (state === 'Blocked' && !needs.trim()) e.needs = 'Say what you need to carry on';
    setErrors(e);
    if (e.reason || e.needs) return;
    setSaving(true);
    const r = await run((d, x, n) => setWorkState(d, x, n, a.id, { state, reason: state === 'On track' ? '' : reason, needs: state === 'Blocked' ? needs : '' }));
    setSaving(false);
    if (!r.ok) return setErrors({ form: r.code === 'unavailable' ? kept : r.message });
    onOpenChange(false);
    toast({ status: 'success', message: state === 'On track' ? `${a.id} is back on track` : `${a.id} marked ${state}. ${person(a.reviewerId).short} is notified.` });
  };
  return (
    <Modal
      open={open}
      onOpenChange={reset}
      title={`Update status · ${a.id}`}
      subtitle="Tell the team how the work is going. The status of the action itself changes when you submit evidence."
      confirmLabel="Update status"
      onConfirm={save}
      loading={saving}
      width={560}
    >
      <div className={s.form}>
        {errors.form && <Alert status="error" compact title={errors.form} />}
        <RadioGroup legend="How is the work going?" cards value={state} onChange={(v) => setState(v as WorkState)} options={choices} />
        {state !== 'On track' && (
          <Textarea
            label={state === 'Blocked' ? 'What’s blocking it?' : 'Why may it miss the due date?'}
            required
            rows={2}
            value={reason}
            onChange={(e) => {
              setReason(e.target.value);
              setErrors({ ...errors, reason: undefined });
            }}
            error={errors.reason}
          />
        )}
        {state === 'Blocked' && (
          <Textarea
            label="What do you need to carry on?"
            required
            rows={2}
            hint="e.g. vendor access to the switch, or a decision from your head of department"
            value={needs}
            onChange={(e) => {
              setNeeds(e.target.value);
              setErrors({ ...errors, needs: undefined });
            }}
            error={errors.needs}
          />
        )}
        {state === 'At risk' && <p className={`t-body-small ${s.muted}`}>If you know the date you need, use Request more time as well.</p>}
      </div>
    </Modal>
  );
}

/** The owner's request for a later due date. */
export function MoreTimeModal({ a, open, onOpenChange }: { a: Action; open: boolean; onOpenChange: (o: boolean) => void }) {
  const run = useDemo((st) => st.run);
  const now = useNow();
  const [due, setDue] = useState('');
  const [reason, setReason] = useState('');
  const [errors, setErrors] = useState<{ due?: string; reason?: string; form?: string }>({});
  const [saving, setSaving] = useState(false);
  const save = async () => {
    const e: typeof errors = {};
    if (!due) e.due = 'Choose the new due date';
    else if (due <= a.dueDate) e.due = `Choose a date after ${formatTime(a.dueDate, { time: false })}`;
    if (!reason.trim()) e.reason = 'Say why you need more time';
    setErrors(e);
    if (e.due || e.reason) return;
    setSaving(true);
    const r = await run((d, x, n) => requestMoreTime(d, x, n, a.id, { proposedDue: due, reason }));
    setSaving(false);
    if (!r.ok) return setErrors({ form: r.code === 'unavailable' ? kept : r.message });
    onOpenChange(false);
    setDue('');
    setReason('');
    toast({ status: 'success', message: `Request sent to ${person(a.reviewerId).short}. The due date changes only if they approve.` });
  };
  return (
    <Modal
      open={open}
      onOpenChange={onOpenChange}
      title={`Request more time · ${a.id}`}
      subtitle={`Due ${formatTime(a.dueDate, { time: false })}. ${person(a.reviewerId).short} decides.`}
      confirmLabel="Send request"
      onConfirm={save}
      loading={saving}
      width={520}
    >
      <div className={s.form}>
        {errors.form && <Alert status="error" compact title={errors.form} />}
        <DatePicker label="New due date" required value={due} onChange={(v) => { setDue(v); setErrors({ ...errors, due: undefined }); }} min={a.dueDate} today={now.slice(0, 10)} error={errors.due} />
        <Textarea label="Why do you need more time?" required rows={3} value={reason} onChange={(e) => { setReason(e.target.value); setErrors({ ...errors, reason: undefined }); }} error={errors.reason} />
      </div>
    </Modal>
  );
}

/** The reviewer's view of a waiting request: an alert with one button that opens the decision. */
export function MoreTimeDecision({ a }: { a: Action }) {
  const run = useDemo((st) => st.run);
  const [open, setOpen] = useState(false);
  const [choice, setChoice] = useState<'approve' | 'decline' | ''>('');
  const [comment, setComment] = useState('');
  const [errors, setErrors] = useState<{ choice?: string; comment?: string; form?: string }>({});
  const [saving, setSaving] = useState(false);
  const req = a.timeRequest;
  if (!req || req.decision) return null;
  const owner = person(a.ownerId);
  const save = async () => {
    const e: typeof errors = {};
    if (!choice) e.choice = 'Choose whether to move the date';
    if (choice === 'decline' && !comment.trim()) e.comment = 'Say why the date stays';
    setErrors(e);
    if (e.choice || e.comment) return;
    setSaving(true);
    const r = await run((d, x, n) => decideMoreTime(d, x, n, a.id, { approve: choice === 'approve', comment }));
    setSaving(false);
    if (!r.ok) return setErrors({ form: r.code === 'unavailable' ? kept : r.message });
    setOpen(false);
    toast({ status: 'success', message: choice === 'approve' ? `Due date moved to ${formatTime(req.proposedDue, { time: false })}. ${owner.short} is notified.` : `Due date kept. ${owner.short} is notified.` });
  };
  return (
    <>
      <Alert status="info" title={`${owner.short} asks to move the due date to ${formatTime(req.proposedDue, { time: false })}`}>
        <span className={s.blockLine}>“{req.reason}”</span>
        <span className={s.alertActions}>
          <Button size="sm" onClick={() => setOpen(true)}>
            Decide on the request
          </Button>
        </span>
      </Alert>
      <Modal open={open} onOpenChange={setOpen} title={`More time for ${a.id}?`} subtitle={`Due ${formatTime(a.dueDate, { time: false })} · requested ${formatTime(req.proposedDue, { time: false })}`} confirmLabel="Save decision" onConfirm={save} loading={saving} width={520}>
        <div className={s.form}>
          {errors.form && <Alert status="error" compact title={errors.form} />}
          <p className="t-body-medium">“{req.reason}” · {owner.short}, {formatTime(req.at, { year: false })}</p>
          <RadioGroup
            legend="Your decision"
            required
            value={choice}
            onChange={(v) => {
              setChoice(v as 'approve' | 'decline');
              setErrors({});
            }}
            error={errors.choice}
            options={[
              { value: 'approve', label: `Move the due date to ${formatTime(req.proposedDue, { time: false })}` },
              { value: 'decline', label: `Keep ${formatTime(a.dueDate, { time: false })}` },
            ]}
          />
          <Textarea
            label="Comment for the owner"
            required={choice === 'decline'}
            optional={choice !== 'decline'}
            rows={2}
            value={comment}
            onChange={(e) => {
              setComment(e.target.value);
              setErrors({ ...errors, comment: undefined });
            }}
            error={errors.comment}
          />
        </div>
      </Modal>
    </>
  );
}

/** The owner sees the outcome of their last request until they act again. */
export function MoreTimeOutcome({ a }: { a: Action }) {
  const d = a.timeRequest?.decision;
  if (!d || !workable(a)) return null;
  return d.approved ? (
    <Alert status="success" compact title={`More time approved by ${person(d.by).short}: now due ${formatTime(a.dueDate, { time: false })}${d.comment ? `. “${d.comment}”` : ''}`} />
  ) : (
    <Alert status="warning" compact title={`More time declined by ${person(d.by).short}: still due ${formatTime(a.dueDate, { time: false })}. “${d.comment}”`} />
  );
}
