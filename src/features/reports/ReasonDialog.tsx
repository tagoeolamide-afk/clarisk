import { useState } from 'react';
import { Alert, Modal, Textarea, toast } from '../../components/ui';
import s from './Reports.module.css';

/** A required reason, then the command. Used to dismiss insights and patterns and to unlink a pattern. */
export function ReasonDialog({
  title,
  subtitle,
  confirmLabel,
  note,
  onClose,
  onSubmit,
  done,
  destructive,
}: {
  title: string;
  subtitle?: string;
  confirmLabel: string;
  note?: string;
  onClose: () => void;
  onSubmit: (reason: string) => Promise<{ ok: boolean; code?: string; message?: string }>;
  done: string;
  destructive?: boolean;
}) {
  const [reason, setReason] = useState('');
  const [error, setError] = useState<string>();
  const [failed, setFailed] = useState(false);
  const [saving, setSaving] = useState(false);
  const go = async () => {
    if (!reason.trim()) return setError('Give a reason');
    setSaving(true);
    const r = (await onSubmit(reason)) as { ok: boolean; code?: string; message?: string };
    setSaving(false);
    if (!r.ok) return r.code === 'unavailable' ? setFailed(true) : setError(r.message);
    toast({ status: 'success', message: done });
    onClose();
  };
  return (
    <Modal open onOpenChange={(o) => !o && onClose()} title={title} subtitle={subtitle} width={520} confirmLabel={confirmLabel} onConfirm={go} loading={saving} destructive={destructive} note={note}>
      <div className={s.dialogBody}>
        {failed && (
          <Alert status="error" title="Not saved yet">
            Your reason is kept. Select {confirmLabel} again.
          </Alert>
        )}
        <Textarea label="Reason" required value={reason} onChange={(e) => setReason(e.target.value)} error={error} rows={3} />
      </div>
    </Modal>
  );
}
