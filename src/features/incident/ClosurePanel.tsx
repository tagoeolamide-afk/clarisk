// T06 Close incident (J5 / TC05), the confirm dialog, the closure decision record, and Reopen.
import { useEffect, useState } from 'react';
import { Alert, Button, Card, Modal, Panel, RadioGroup, SeverityBadge, StatusPill, Textarea, toast } from '../../components/ui';
import { Icon } from '../../components/icon/Icon';
import { actionsOf } from '../../domain/derive';
import { closeIncident, reopenIncident } from '../../domain/lifecycle';
import { person } from '../../domain/people';
import { formatTime } from '../../domain/time';
import type { Incident, Outcome } from '../../domain/types';
import { closure0042 } from '../../data/story';
import { useDb, useDemo, useNow } from '../../store/demo';
import { useCurrentPerson } from '../../store/session';
import s from './Closure.module.css';

type Form = { cause: 'confirm' | 'unconfirmed'; causeReason: string; outcome: 'Resolved' | 'Other'; otherOutcome: Exclude<Outcome, 'Resolved'>; comment: string; note: string; lessons: string };
const drafts = new Map<string, Form>();

export function ClosurePanel({ i, open, onClose, onClosed }: { i: Incident; open: boolean; onClose: () => void; onClosed: () => void }) {
  const db = useDb();
  const me = useCurrentPerson();
  const now = useNow();
  const run = useDemo((st) => st.run);
  const blank: Form = { cause: 'confirm', causeReason: '', outcome: 'Resolved', otherOutcome: 'Not an incident', comment: '', note: '', lessons: '' };
  const [f, setF] = useState<Form>(() => drafts.get(i.ref) ?? blank);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [confirming, setConfirming] = useState(false);
  const [saving, setSaving] = useState(false);
  useEffect(() => {
    drafts.set(i.ref, f);
  }, [f, i.ref]);

  const acts = actionsOf(db, i.ref);
  const approved = acts.filter((a) => a.status === 'Approved').length;
  const done = acts.filter((a) => a.status === 'Approved' || a.status === 'Rejected').length;
  const rc = i.investigation.rootCause;
  const suspected = rc?.state === 'Suspected';
  const reporter = person(i.reportedBy);
  const since = [...db.audit].reverse().find((e) => e.ref === i.ref && e.type === 'incident.ready_for_closure');
  const checks = [
    { ok: acts.length > 0 && done === acts.length, label: `All actions ${acts.length && approved === acts.length ? 'approved' : 'decided'} (${done} of ${acts.length})` },
    { ok: !!i.investigation.findings, label: 'Findings recorded' },
    { ok: !!rc, label: 'Root cause recorded' },
  ];
  const outcome: Outcome = f.outcome === 'Resolved' ? 'Resolved' : f.otherOutcome;

  const set = <K extends keyof Form>(k: K, v: Form[K]) => {
    setF((x) => ({ ...x, [k]: v }));
    setErrors((e) => ({ ...e, [k]: '', form: '' }));
  };
  const fill = () => {
    setF({ ...blank, comment: closure0042.comment, note: closure0042.reporterNote, lessons: closure0042.lessons, causeReason: closure0042.confirmRootCause.reason });
    setErrors({});
  };

  const check = () => {
    const e: Record<string, string> = {};
    if (suspected && outcome === 'Resolved' && !f.causeReason.trim()) e.causeReason = f.cause === 'confirm' ? 'Say what confirms the cause' : 'Say why the cause stays unconfirmed';
    if (!f.comment.trim()) e.comment = 'Write a closure comment';
    if (!f.note.trim()) e.note = 'Write the outcome note for the reporter';
    setErrors(e);
    if (!Object.keys(e).length) setConfirming(true);
  };
  const submit = async () => {
    setSaving(true);
    const r = await run((d, a, n) =>
      closeIncident(d, a, n, i.ref, {
        outcome,
        comment: f.comment,
        reporterNote: f.note,
        lessons: f.lessons,
        confirmRootCause: suspected && outcome === 'Resolved' && f.cause === 'confirm' ? { reason: f.causeReason.trim() } : undefined,
        unconfirmedReason: suspected && outcome === 'Resolved' && f.cause === 'unconfirmed' ? f.causeReason : undefined,
      }),
    );
    setSaving(false);
    setConfirming(false);
    if (!r.ok) {
      setErrors({ form: r.code === 'unavailable' ? 'Not closed yet. Everything you wrote is kept. Try again.' : r.message });
      return;
    }
    drafts.delete(i.ref);
    onClosed();
    toast({ status: 'success', message: `${i.ref} closed · ${outcome}. ${reporter.name} is notified.` });
  };

  const causeAfter = suspected && outcome === 'Resolved' ? (f.cause === 'confirm' ? 'Confirmed' : 'Suspected (unconfirmed)') : rc?.state ?? 'Not recorded';

  return (
    <>
      <Panel
        open={open && !confirming}
        onOpenChange={(o) => !o && onClose()}
        width={560}
        title={`Close incident · ${i.ref}`}
        subtitle={`${i.title} · ${i.status}`}
        footer={
          <div className={s.footer}>
            <p className={`t-body-small ${s.muted}`}>
              The status becomes Closed · {outcome}. {reporter.name} sees {outcome === 'Resolved' ? 'Resolved' : 'Closed'} with your outcome note, and everyone involved is notified.
            </p>
            <div className={s.buttons}>
              <Button variant="secondary" onClick={onClose}>
                Cancel
              </Button>
              <Button onClick={check}>Close incident</Button>
            </div>
          </div>
        }
      >
        <div className={s.body}>
          {i.ref === 'INC-0042' && !f.comment && (
            <div className={s.demoFill}>
              <span className="t-label-small-emphasized">DEMO</span>
              <button type="button" className="t-label-medium" onClick={fill}>
                Fill in the INC-0042 closure
              </button>
            </div>
          )}
          {errors.form && <Alert status="error" compact title={errors.form} />}
          <div className={s.summary}>
            <p className={s.summaryTop}>
              <span className="t-label-medium">{i.ref}</span>
              {i.severity && <SeverityBadge severity={i.severity} size="sm" />}
            </p>
            <p className={`t-body-small ${s.muted}`}>
              Investigator {i.investigatorId ? `${person(i.investigatorId).short}${i.investigatorId === me.id ? ' (you)' : ''}` : 'not set'} · {i.branch} · Pending closure
              {since ? ` since ${formatTime(since.at, { year: false })}` : ''}
            </p>
          </div>

          <section aria-labelledby="ready-h">
            <h3 id="ready-h" className={`t-utility-overline ${s.muted}`}>
              Ready to close?
            </h3>
            <ul className={s.checks}>
              {checks.map((c) => (
                <li key={c.label} className={`t-body-medium ${c.ok ? s.ok : s.notOk}`}>
                  <Icon name={c.ok ? 'Success' : 'Warning'} size={20} />
                  {c.label}
                </li>
              ))}
            </ul>
          </section>

          {rc && (
            <section aria-labelledby="rc-h" className={s.section}>
              <h3 id="rc-h" className={`t-utility-overline ${s.muted}`}>
                Root cause
              </h3>
              <div className={s.quote}>
                <p className="t-body-medium">{rc.text}</p>
                <p className={`t-body-small ${suspected ? s.warn : s.muted}`}>Currently: {rc.state}</p>
              </div>
              {suspected && outcome === 'Resolved' && (
                <>
                  <RadioGroup
                    legend="Root cause at closure"
                    cards
                    value={f.cause}
                    onChange={(v) => set('cause', v as Form['cause'])}
                    options={[
                      { value: 'confirm', label: 'Confirm root cause now', example: acts.length ? `Evidence from ${acts.map((a) => a.id).join(', ')} supports it.` : 'The evidence supports it.' },
                      { value: 'unconfirmed', label: 'Close with cause unconfirmed', example: 'A reason is required.' },
                    ]}
                  />
                  <Textarea
                    label={f.cause === 'confirm' ? 'What confirms it?' : 'Why does it stay unconfirmed?'}
                    required
                    rows={2}
                    value={f.causeReason}
                    onChange={(e) => set('causeReason', e.target.value)}
                    error={errors.causeReason}
                  />
                </>
              )}
            </section>
          )}

          <RadioGroup
            legend="Outcome"
            cards
            value={f.outcome}
            onChange={(v) => set('outcome', v as Form['outcome'])}
            options={[
              { value: 'Resolved', label: 'Resolved', example: 'The cause was found and fixed.' },
              { value: 'Other', label: 'Not an incident or duplicate', example: 'Close without remediation. Explain why in the closure comment.' },
            ]}
          />
          {f.outcome === 'Other' && (
            <RadioGroup
              legend="Which one?"
              columns={2}
              value={f.otherOutcome}
              onChange={(v) => set('otherOutcome', v as Form['otherOutcome'])}
              options={[
                { value: 'Not an incident', label: 'Not an incident' },
                { value: 'Duplicate', label: 'Duplicate' },
              ]}
            />
          )}

          <Textarea label="Closure comment (internal)" required rows={3} value={f.comment} onChange={(e) => set('comment', e.target.value)} error={errors.comment} />
          <Textarea label="Outcome note for the reporter" required hint="Plain language. No investigation details." rows={3} value={f.note} onChange={(e) => set('note', e.target.value)} error={errors.note} />

          <div className={s.preview} aria-label={`Preview of what ${reporter.name} will see`}>
            <p className={`t-utility-overline ${s.muted}`}>Preview · what {reporter.name} will see</p>
            <p className={s.previewTop}>
              <StatusPill status="Closed" detail={outcome} />
              <span className={`t-body-small ${s.muted}`}>{formatTime(now, { time: false })}</span>
            </p>
            <p className={`t-body-medium ${f.note.trim() ? '' : s.muted}`}>{f.note.trim() || 'Your outcome note appears here.'}</p>
          </div>

          <Textarea label="Lessons learned" optional rows={2} value={f.lessons} onChange={(e) => set('lessons', e.target.value)} />
        </div>
      </Panel>

      <Modal
        open={confirming}
        onOpenChange={(o) => !o && !saving && setConfirming(false)}
        title={`Close ${i.ref}?`}
        confirmLabel="Close incident"
        cancelLabel="Go back"
        onConfirm={submit}
        loading={saving}
      >
        <p className="t-body-medium">
          Outcome: {outcome} · Root cause: {causeAfter}. Your decision is recorded with your name and the time. Reopening later needs a reason.
        </p>
      </Modal>
    </>
  );
}

/** The closure decision, shown on a closed incident (T04 Closed · Resolved). */
export function ClosureDecision({ i }: { i: Incident }) {
  const c = i.closure;
  if (!c) return null;
  const rows: [string, string][] = [
    ['Outcome', c.outcome],
    ['Root cause', i.investigation.rootCause?.state ?? 'Not recorded'],
    ['Closed by', person(c.by).short],
    ['Closed', formatTime(c.at, { year: true })],
  ];
  return (
    <Card title="Closure decision">
      <dl className={s.grid}>
        {rows.map(([k, v]) => (
          <div key={k}>
            <dt className={`t-utility-overline ${s.muted}`}>{k}</dt>
            <dd className="t-body-medium-emphasized">{v}</dd>
          </div>
        ))}
      </dl>
      <dl className={s.texts}>
        <div>
          <dt className={`t-label-small ${s.muted}`}>Closure comment (internal)</dt>
          <dd className="t-body-medium">{c.comment}</dd>
        </div>
        <div>
          <dt className={`t-label-small ${s.muted}`}>Outcome note sent to the reporter</dt>
          <dd className="t-body-medium">{c.reporterNote}</dd>
        </div>
        {c.unconfirmedReason && (
          <div>
            <dt className={`t-label-small ${s.muted}`}>Why the cause stays unconfirmed</dt>
            <dd className="t-body-medium">{c.unconfirmedReason}</dd>
          </div>
        )}
        {c.lessons && (
          <div>
            <dt className={`t-label-small ${s.muted}`}>Lessons learned</dt>
            <dd className="t-body-medium">{c.lessons}</dd>
          </div>
        )}
      </dl>
    </Card>
  );
}

/** Reopen: Closed → Remediation, reason required. */
export function ReopenDialog({ i, open, onOpenChange }: { i: Incident; open: boolean; onOpenChange: (o: boolean) => void }) {
  const run = useDemo((st) => st.run);
  const [reason, setReason] = useState('');
  const [error, setError] = useState<string>();
  const [saving, setSaving] = useState(false);
  const submit = async () => {
    if (!reason.trim()) return setError('Say why it needs reopening');
    setSaving(true);
    const r = await run((d, a, n) => reopenIncident(d, a, n, i.ref, reason));
    setSaving(false);
    if (!r.ok) return setError(r.code === 'unavailable' ? 'Not reopened yet. Your reason is kept. Try again.' : r.message);
    onOpenChange(false);
    setReason('');
    toast({ status: 'success', message: `${i.ref} reopened. It’s back in Remediation.` });
  };
  return (
    <Modal open={open} onOpenChange={onOpenChange} title={`Reopen ${i.ref}?`} confirmLabel="Reopen incident" onConfirm={submit} loading={saving}>
      <div className={s.body}>
        <p className="t-body-medium">The incident goes back to Remediation. The closure decision stays in Activity.</p>
        <Textarea label="Why reopen it?" required rows={3} value={reason} onChange={(e) => { setReason(e.target.value); setError(undefined); }} error={error} />
      </div>
    </Modal>
  );
}
