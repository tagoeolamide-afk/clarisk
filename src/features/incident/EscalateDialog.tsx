// T06 Escalate (F08): who to, why, and how urgent. The stage never changes (D-017): an Escalated flag is added,
// the recipients are notified and acknowledge it, and everything is recorded in Activity.
import { useEffect, useState } from 'react';
import { Alert, Avatar, Modal, RadioGroup, SeverityBadge, Textarea, toast } from '../../components/ui';
import { escalate } from '../../domain/lifecycle';
import { departments, person, type Person } from '../../domain/people';
import { formatTime } from '../../domain/time';
import type { Incident, Urgency } from '../../domain/types';
import { useDemo } from '../../store/demo';
import { useCurrentPerson } from '../../store/session';
import s from './Incident.module.css';

type Target = { value: string; label: string; example: string; recipients: string[] };

/** Destinations, nearest first. A head of department escalates above themselves, never to themselves. */
export function escalationTargets(i: Incident, me: Person): Target[] {
  const headId = departments.find((d) => d.name === i.department)!.headId;
  const head = person(headId);
  const all: Target[] = [
    { value: 'Head of department', label: 'Head of department', example: `${head.name}, ${head.roleLabel}.`, recipients: [headId] },
    { value: 'Executive management', label: 'Executive management', example: 'For Critical incidents, or decisions above department level.', recipients: ['samuel', 'folake'] },
    { value: 'Board risk committee', label: 'Board risk committee', example: 'Through the Chief Risk Officer. Use for regulatory exposure.', recipients: ['folake'] },
  ];
  return all.filter((t) => !t.recipients.includes(me.id));
}

export function EscalateDialog({ i, open, onOpenChange }: { i: Incident; open: boolean; onOpenChange: (o: boolean) => void }) {
  const run = useDemo((st) => st.run);
  const me = useCurrentPerson();
  const targets = escalationTargets(i, me);
  const preferred = i.severity === 'Critical' ? 'Executive management' : targets[0].value;
  const [to, setTo] = useState(preferred);
  const [urgency, setUrgency] = useState<Urgency>(i.severity === 'Critical' ? 'Urgent' : 'Normal');
  const [reason, setReason] = useState('');
  const [error, setError] = useState<string>();
  const [failed, setFailed] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (open) {
      setError(undefined);
      setFailed(false);
    }
  }, [open]);

  const target = targets.find((t) => t.value === to) ?? targets[0];

  const submit = async () => {
    if (!reason.trim()) return setError('Say why you are escalating and what you need');
    setBusy(true);
    setFailed(false);
    const r = await run((d, a, n) => escalate(d, a, n, i.ref, { to: target.value, recipients: target.recipients, urgency, reason }));
    setBusy(false);
    if (!r.ok) {
      if (r.code === 'unavailable') setFailed(true);
      else setError(r.message);
      return;
    }
    onOpenChange(false);
    setReason('');
    toast({ status: 'success', message: `Escalated to ${target.value} · ${urgency}. ${target.recipients.map((x) => person(x).name).join(' and ')} ${target.recipients.length > 1 ? 'are' : 'is'} notified.` });
  };

  const meta = [i.investigatorId ? `Investigator ${person(i.investigatorId).short}${i.investigatorId === me.id ? ' (you)' : ''}` : 'No investigator yet', i.branch, i.category, `Reported ${formatTime(i.reportedAt, { year: false, time: false })}`].filter(Boolean).join(' · ');

  return (
    <Modal
      open={open}
      onOpenChange={onOpenChange}
      title={`Escalate · ${i.ref}`}
      subtitle={`${i.title} · ${i.status}`}
      confirmLabel="Escalate"
      onConfirm={submit}
      loading={busy}
      note={`${i.ref} stays in ${i.status}. An Escalated flag is added and the escalation is recorded in Activity.`}
    >
      <div className={s.dialogBody}>
        {failed && (
          <Alert status="error" title="Not escalated yet">
            What you entered is kept. Select Escalate again.
          </Alert>
        )}
        <div className={s.escSummary}>
          <p className={s.escSummaryTop}>
            <span className="t-label-medium">{i.ref}</span>
            {i.severity && <SeverityBadge severity={i.severity} size="sm" />}
          </p>
          <p className={`t-body-small ${s.muted}`}>{meta}</p>
        </div>
        <RadioGroup legend="Escalate to" required cards value={target.value} onChange={setTo} options={targets.map((t) => ({ value: t.value, label: t.label, example: t.example }))} />
        <div className={s.escNotify}>
          <p className="t-label-medium">Who will be notified</p>
          <ul>
            {target.recipients.map((id) => {
              const p = person(id);
              return (
                <li key={id}>
                  <Avatar initials={p.initials} size="sm" />
                  <span>
                    <span className="t-body-medium-emphasized">{p.name}</span>
                    <span className={`t-body-small ${s.muted} ${s.blockLine}`}>{p.title ?? p.roleLabel}</span>
                  </span>
                </li>
              );
            })}
          </ul>
        </div>
        <Textarea
          label="Reason for escalating"
          required
          hint="Recipients see this first. Say what you need from them."
          rows={3}
          error={error}
          value={reason}
          onChange={(e) => {
            setReason(e.target.value);
            setError(undefined);
          }}
        />
        <RadioGroup
          legend="Urgency"
          required
          cards
          columns={2}
          value={urgency}
          onChange={(v) => setUrgency(v as Urgency)}
          options={[
            { value: 'Normal', label: 'Normal', example: 'Email. A reply is expected within 1 working day.' },
            { value: 'Urgent', label: 'Urgent', example: 'Email and SMS now. A reply is expected within 4 hours.' },
          ]}
        />
      </div>
    </Modal>
  );
}
