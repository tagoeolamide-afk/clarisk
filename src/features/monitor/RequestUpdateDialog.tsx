// T01 "Request an update" (F09): asks a head of department for a written status on their overdue actions.
// Nothing on the records changes; the request is recorded on each action and lands in the head's My tasks.
import { useEffect, useState } from 'react';
import { Alert, Avatar, DatePicker, Flag, Modal, Table, Td, Textarea, Th, Tr, toast } from '../../components/ui';
import { daysOverdue } from '../../domain/derive';
import { requestUpdate } from '../../domain/lifecycle';
import { person } from '../../domain/people';
import { addDays, formatTime } from '../../domain/time';
import type { Action, Department } from '../../domain/types';
import { useDemo, useNow } from '../../store/demo';
import { headOf, workingDaysFrom } from './metrics';
import s from './Monitor.module.css';

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

function draftMessage(dept: Department, actions: Action[], now: string) {
  const late = actions.filter((a) => daysOverdue(a, now) > 7).length;
  const lateText = late === 0 ? '' : late === actions.length ? `, all more than a week late` : `, ${late === 1 ? 'one' : late === 2 ? 'two' : late} of them more than a week late`;
  return `${dept} has ${plural(actions.length, 'overdue action')}${lateText}. Please send a status and a recovery plan for ${actions.length === 1 ? 'it' : 'each'}.`;
}

export function RequestUpdateDialog({
  department,
  actions,
  open,
  onOpenChange,
}: {
  department: Department;
  /** The overdue actions this request is about, most overdue first. */
  actions: Action[];
  open: boolean;
  onOpenChange: (o: boolean) => void;
}) {
  const run = useDemo((st) => st.run);
  const now = useNow();
  const head = headOf(department);
  const [message, setMessage] = useState('');
  const [replyBy, setReplyBy] = useState('');
  const [errors, setErrors] = useState<{ message?: string; replyBy?: string }>({});
  const [failed, setFailed] = useState(false);
  const [busy, setBusy] = useState(false);

  // Fresh draft each time the dialog opens for a department.
  useEffect(() => {
    if (!open) return;
    setMessage(draftMessage(department, actions, now));
    setReplyBy(workingDaysFrom(now, 3));
    setErrors({});
    setFailed(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, department]);

  const send = async () => {
    const e: typeof errors = {};
    if (!message.trim()) e.message = 'Write what you need from them';
    if (!replyBy) e.replyBy = 'Choose a reply-by date';
    else if (replyBy <= now.slice(0, 10)) e.replyBy = 'Choose a date after today';
    setErrors(e);
    if (Object.keys(e).length) return;
    setBusy(true);
    setFailed(false);
    const r = await run((d, a, n) => requestUpdate(d, a, n, { department, headId: head.id, actionIds: actions.map((x) => x.id), message, replyBy }));
    setBusy(false);
    if (!r.ok) {
      if (r.code === 'unavailable') setFailed(true);
      else setErrors({ message: r.message });
      return;
    }
    onOpenChange(false);
    toast({ status: 'success', message: `Request sent to ${head.name}. Reply by ${formatTime(replyBy, { year: false, time: false })}.` });
  };

  return (
    <Modal
      open={open}
      onOpenChange={onOpenChange}
      title={`Request an update · ${department}`}
      subtitle="Asks the head of department for a written status. Nothing on the records changes."
      confirmLabel="Send request"
      onConfirm={send}
      loading={busy}
      width={720}
      note={`${head.name.split(' ')[0]} will see this in My tasks. It is recorded on ${actions.length === 1 ? 'the action' : `each of the ${actions.length} actions`}.`}
    >
      <div className={s.dialogBody}>
        {failed && (
          <Alert status="error" title="Not sent yet">
            Your message and date are kept. Select Send request again.
          </Alert>
        )}
        <div className={s.field}>
          <p className="t-label-medium">To</p>
          <div className={s.recipient}>
            <Avatar initials={head.initials} />
            <span>
              <span className="t-body-medium-emphasized">{head.name}</span>
              <span className={`t-body-small ${s.muted} ${s.block}`}>{head.roleLabel} · filled in from the department</span>
            </span>
          </div>
        </div>
        <div className={s.field}>
          <p className="t-label-medium">About {actions.length === 1 ? 'this overdue action' : `these ${actions.length} overdue actions`}</p>
          <Table caption={`Overdue actions in ${department}`} minWidth={560}>
            <thead>
              <tr>
                <Th width={110}>Action</Th>
                <Th>Title</Th>
                <Th width={110}>Owner</Th>
                <Th width={80}>Due</Th>
                <Th width={100}>Overdue</Th>
              </tr>
            </thead>
            <tbody>
              {actions.map((a) => (
                <Tr key={a.id}>
                  <Td type="badge" className="t-label-medium">
                    {a.id}
                  </Td>
                  <Td>{a.title}</Td>
                  <Td type="badge">{person(a.ownerId).short}</Td>
                  <Td type="badge">{formatTime(a.dueDate, { year: false, time: false })}</Td>
                  <Td type="badge">
                    <Flag flag="Overdue" label={plural(daysOverdue(a, now), 'day')} />
                  </Td>
                </Tr>
              ))}
            </tbody>
          </Table>
        </div>
        <Textarea
          label="Message"
          required
          rows={3}
          value={message}
          error={errors.message}
          onChange={(e) => {
            setMessage(e.target.value);
            setErrors({ ...errors, message: undefined });
          }}
        />
        <DatePicker
          label="Reply by"
          required
          hint={`3 working days. ${head.name.split(' ')[0]} gets a reminder if it passes.`}
          value={replyBy}
          today={now.slice(0, 10)}
          min={addDays(now.slice(0, 10), 1)}
          error={errors.replyBy}
          onChange={(v) => {
            setReplyBy(v);
            setErrors({ ...errors, replyBy: undefined });
          }}
        />
      </div>
    </Modal>
  );
}
