// The escalation on the record (F08 steps 5–8): the sender sees where it went and whether it was acknowledged;
// a recipient reads the reason and acknowledges it, optionally with an instruction. Both are recorded in Activity.
import { useState } from 'react';
import { Alert, Button, Modal, Textarea, toast } from '../../components/ui';
import { acknowledgeEscalation } from '../../domain/lifecycle';
import { person } from '../../domain/people';
import { formatTime } from '../../domain/time';
import type { Incident } from '../../domain/types';
import { useDemo } from '../../store/demo';
import { useCurrentPerson } from '../../store/session';
import s from './Incident.module.css';

export function EscalationNotice({ i }: { i: Incident }) {
  const me = useCurrentPerson();
  const run = useDemo((st) => st.run);
  const [open, setOpen] = useState(false);
  const [comment, setComment] = useState('');
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const e = i.escalation;
  if (!e || i.status === 'Closed') return null;
  const by = person(e.by);
  const recipient = e.recipients.includes(me.id);
  const when = formatTime(e.at, { year: false });
  const ack = e.acknowledgedAt ? `Acknowledged by ${person(e.acknowledgedBy ?? e.recipients[0]).short} · ${formatTime(e.acknowledgedAt, { year: false })}` : 'Not acknowledged yet';

  const acknowledge = async () => {
    setBusy(true);
    setFailed(false);
    const r = await run((d, a, n) => acknowledgeEscalation(d, a, n, i.ref, comment));
    setBusy(false);
    if (!r.ok) {
      if (r.code === 'unavailable') setFailed(true);
      else toast({ status: 'error', message: r.message });
      return;
    }
    setOpen(false);
    toast({ status: 'success', message: `Acknowledged. ${by.name} is notified.` });
  };

  if (recipient) {
    return (
      <>
        <Alert status={e.acknowledgedAt ? 'info' : 'warning'} title={`Escalated to you by ${by.short} · ${when} · ${e.urgency}`}>
          “{e.reason}”
          {e.acknowledgedAt ? (
            <span className={s.blockLine}>
              {ack}
              {e.ackComment ? `: “${e.ackComment}”` : '.'}
            </span>
          ) : (
            <span className={s.escAlertActions}>
              <Button size="sm" onClick={() => setOpen(true)}>
                Acknowledge
              </Button>
            </span>
          )}
        </Alert>
        <Modal
          open={open}
          onOpenChange={setOpen}
          title={`Acknowledge the escalation · ${i.ref}`}
          subtitle={`From ${by.name} · ${when} · ${e.urgency}`}
          confirmLabel="Acknowledge"
          onConfirm={acknowledge}
          loading={busy}
          note={`${by.short} is notified. Nothing else on the record changes.`}
        >
          <div className={s.dialogBody}>
            {failed && (
              <Alert status="error" title="Not acknowledged yet">
                Your comment is kept. Select Acknowledge again.
              </Alert>
            )}
            <p className="t-body-medium">“{e.reason}”</p>
            <Textarea label="Comment or instruction" optional rows={3} hint={`For example, what ${by.name.split(' ')[0]} should do next.`} value={comment} onChange={(ev) => setComment(ev.target.value)} />
          </div>
        </Modal>
      </>
    );
  }
  return (
    <Alert status="info" title={`Escalated to ${e.to} · ${e.urgency} · ${when}`}>
      By {by.id === me.id ? 'you' : by.short}: “{e.reason}”
      <span className={s.blockLine}>
        {ack}
        {e.ackComment ? `: “${e.ackComment}”` : '.'}
      </span>
    </Alert>
  );
}
