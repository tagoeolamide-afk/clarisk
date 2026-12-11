// T10 Protected change: before → after in the same tag language, who it affects in words, a required reason (AD-05)
// and, for sensitive changes, a second administrator. Nothing takes effect until they approve; no self-approval (AD-02).
import { useState, type ReactNode } from 'react';
import { Alert, Modal, Select, Textarea, toast } from '../../components/ui';
import { Icon } from '../../components/icon/Icon';
import { isSensitive } from '../../domain/config';
import { requestConfigChange } from '../../domain/lifecycle';
import { staff } from '../../domain/people';
import type { ConfigChange } from '../../domain/types';
import { useDemo } from '../../store/demo';
import { useCurrentPerson } from '../../store/session';
import s from './Admin.module.css';

export type Draft = Pick<ConfigChange, 'kind' | 'key' | 'subject' | 'before' | 'after'>;

export function ChangeDialog({
  title,
  changes,
  affects,
  editor,
  validate,
  onClose,
  onDone,
}: {
  title: string;
  changes: Draft[];
  affects?: ReactNode;
  /** The value field, when the dialog is also where the value is edited. */
  editor?: ReactNode;
  /** Returns an error for the editor, if any. */
  validate?: () => string | undefined;
  onClose: () => void;
  onDone?: () => void;
}) {
  const me = useCurrentPerson();
  const run = useDemo((st) => st.run);
  const sensitive = changes.some((c) => isSensitive(c.key));
  const admins = staff.filter((p) => p.role === 'admin' && p.id !== me.id);
  const [reason, setReason] = useState('');
  const [approver, setApprover] = useState(admins.length === 1 ? admins[0].id : '');
  const [errors, setErrors] = useState<{ reason?: string; approver?: string; value?: string }>({});
  const [failed, setFailed] = useState(false);
  const [saving, setSaving] = useState(false);

  const submit = async () => {
    const e: typeof errors = {};
    const v = validate?.();
    if (v) e.value = v;
    if (!reason.trim()) e.reason = 'Give a reason';
    if (sensitive && !approver) e.approver = 'Choose a second administrator';
    setErrors(e);
    if (Object.keys(e).length) return;
    setSaving(true);
    for (const c of changes) {
      // Only the change itself is stored, never the screen's working data.
      const { kind, key, subject, before, after } = c;
      const r = await run((d, a, n) => requestConfigChange(d, a, n, { kind, key, subject, before, after, reason, approverId: sensitive ? approver : undefined }));
      if (!r.ok) {
        setSaving(false);
        if (r.code === 'unavailable') return setFailed(true);
        return setErrors({ value: r.message });
      }
    }
    setSaving(false);
    const who = staff.find((p) => p.id === approver)?.name;
    toast({
      status: 'success',
      message: sensitive
        ? `${changes.length === 1 ? 'Change' : `${changes.length} changes`} sent to ${who} for approval. Nothing changes until they approve.`
        : `${changes.length === 1 ? 'Change' : `${changes.length} changes`} saved and recorded in the change history.`,
    });
    onDone?.();
    onClose();
  };

  return (
    <Modal
      open
      onOpenChange={(o) => !o && onClose()}
      title={title}
      subtitle={sensitive ? 'Sensitive changes need a reason and a second administrator’s approval.' : 'Every change needs a reason. It is recorded in the change history.'}
      width={600}
      confirmLabel={sensitive ? 'Send for approval' : 'Save change'}
      onConfirm={submit}
      loading={saving}
      note={sensitive ? 'A product safeguard: nothing takes effect until another administrator approves.' : undefined}
    >
      <div className={s.dialogBody}>
        {failed && (
          <Alert status="error" title="Not sent yet">
            Your reason and choices are kept. Select {sensitive ? 'Send for approval' : 'Save change'} again.
          </Alert>
        )}
        {editor}
        {errors.value && !editor && (
          <Alert status="error" title="Not sent">
            {errors.value}
          </Alert>
        )}
        {editor && errors.value && <p className={`t-body-small ${s.error}`}>{errors.value}</p>}
        {!editor && (
          <ul className={s.changeList}>
            {changes.map((c) => (
              <li key={c.key} className={s.changeItem}>
                <span className="t-body-medium-emphasized">{c.subject}</span>
                <span className={s.beforeAfter}>
                  <Tag value={c.before} /> <span aria-label="changes to">→</span> <Tag value={c.after} />
                </span>
              </li>
            ))}
          </ul>
        )}
        {affects && (
          <div className={s.affects}>
            <p className="t-label-medium">Who it affects</p>
            <div className="t-body-medium">{affects}</div>
          </div>
        )}
        <Textarea label="Reason" required value={reason} onChange={(e) => setReason(e.target.value)} error={errors.reason} rows={3} hint="Recorded in the change history." />
        {sensitive && (
          <Select
            label="Second approval"
            required
            value={approver}
            onChange={(v) => setApprover(v)}
            options={admins.map((p) => ({ value: p.id, label: `${p.name} · ${p.roleLabel}` }))}
            placeholder="Choose an administrator"
            error={errors.approver}
            hint="You can’t approve your own change."
          />
        )}
      </div>
    </Modal>
  );
}

/** One tag language for the matrix and its changes (AD-01): Allowed · Scoped (scope written in) · Not allowed. */
export function Tag({ value, locked, dashed, pending }: { value: string; locked?: boolean; dashed?: boolean; pending?: boolean }) {
  const kind = value === 'Allowed' ? s.tagAllowed : value === 'Not allowed' ? s.tagNo : s.tagScoped;
  return (
    <span className={`t-label-small ${s.tag} ${kind} ${dashed ? s.tagDashed : ''}`}>
      {value === 'Allowed' && <Icon name="Check" size={16} />}
      {value}
      {locked && (
        <span className={s.lock} role="img" aria-label="Required by the brief; can’t be changed">
          <Icon name="Lock" size={16} />
        </span>
      )}
      {pending && <span className={s.pendingDot} aria-label="A change is waiting for approval" />}
    </span>
  );
}
