// T06 Review evidence (J4 / TC04): mark each criterion Met / Not met, then Approve, Return for changes (reason
// required, pre-filled from the Not met items) or Reject. Owners can open it on their own action but every
// decision is off (D-018).
import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Alert, Button, Panel, RadioGroup, SeverityBadge, Textarea, toast } from '../../components/ui';
import { Icon } from '../../components/icon/Icon';
import { actionsOf, isOpenAction } from '../../domain/derive';
import { approveAction, rejectAction, returnEvidence } from '../../domain/lifecycle';
import { person, staff } from '../../domain/people';
import { formatTime } from '../../domain/time';
import type { Action } from '../../domain/types';
import { useDb, useDemo } from '../../store/demo';
import { useCurrentPerson } from '../../store/session';
import { Version } from './Version';
import s from './Actions.module.css';

type Decision = 'approve' | 'return' | 'reject';
type Draft = { marks: (boolean | null)[]; decision: Decision | ''; picked?: boolean; text: string; edited: boolean };
const drafts = new Map<string, Draft>();

const prefill = (a: Action, marks: (boolean | null)[]) => {
  const missing = a.evidenceRequired.filter((_, k) => marks[k] === false);
  return missing.length ? `Not met: ${missing.join('; ')}. Please add evidence for ${missing.length === 1 ? 'it' : 'these'} and submit a new version.` : '';
};

export function ReviewPanel({ a, open, own, onClose }: { a: Action; open: boolean; own: boolean; onClose: () => void }) {
  const db = useDb();
  const me = useCurrentPerson();
  const run = useDemo((st) => st.run);
  const navigate = useNavigate();
  const v = a.evidence[a.evidence.length - 1];
  const key = `${a.id}-v${v?.v ?? 0}`;
  const fresh = (): Draft => ({ marks: a.evidenceRequired.map(() => null), decision: '', text: '', edited: false });
  const [d, setD] = useState<Draft>(() => drafts.get(key) ?? fresh());
  const [error, setError] = useState<string>();
  const [compare, setCompare] = useState(false);
  const [saving, setSaving] = useState(false);
  useEffect(() => {
    setD(drafts.get(key) ?? fresh());
    setError(undefined);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  useEffect(() => {
    drafts.set(key, d);
  }, [key, d]);
  if (!v) return null;

  const inc = db.incidents[a.incidentRef];
  const owner = person(a.ownerId);
  const prev = a.evidence.length > 1 ? a.evidence[a.evidence.length - 2] : undefined;
  const lastOpen = isOpenAction(a) && actionsOf(db, a.incidentRef).filter((x) => x.id !== a.id).every((x) => !isOpenAction(x));
  const others = staff.filter((p) => p.role === 'riskOfficer' && p.id !== me.id).map((p) => p.name);

  const mark = (k: number, met: boolean) => {
    setD((x) => {
      const marks = x.marks.map((m, j) => (j === k ? met : m));
      const allMet = marks.every((m) => m === true);
      const anyNot = marks.some((m) => m === false);
      // Suggest the decision the marks point to, until the reviewer picks one themselves.
      const decision: Draft['decision'] = x.picked ? x.decision : allMet ? 'approve' : anyNot ? 'return' : '';
      return { ...x, marks, decision, text: x.edited || decision !== 'return' ? x.text : prefill(a, marks) };
    });
    setError(undefined);
  };
  const choose = (decision: Decision) => {
    setD((x) => ({ ...x, decision, picked: true, text: x.edited ? x.text : decision === 'return' ? prefill(a, x.marks) : '' }));
    setError(undefined);
  };

  const submit = async () => {
    if (!d.decision) return setError('Choose a decision');
    if (d.decision === 'approve' && a.evidenceRequired.length && d.marks.some((m) => m === null)) return setError('Mark every item Met or Not met');
    if (d.decision === 'approve' && d.marks.some((m) => m === false)) return setError('An item is Not met. Return it for changes instead, or change the mark.');
    if (d.decision !== 'approve' && !d.text.trim()) return setError(d.decision === 'return' ? 'Tell the owner what to change' : 'Give a reason for rejecting the action');
    setSaving(true);
    const marks = d.marks.map((m) => m === true);
    const r = await run((db2, x, n) =>
      d.decision === 'approve'
        ? approveAction(db2, x, n, a.id, { comment: d.text, criteria: a.evidenceRequired.length ? marks : undefined })
        : d.decision === 'return'
          ? returnEvidence(db2, x, n, a.id, d.text, a.evidenceRequired.length ? d.marks.map((m) => m !== false) : undefined)
          : rejectAction(db2, x, n, a.id, d.text),
    );
    setSaving(false);
    if (!r.ok) return setError(r.code === 'unavailable' ? 'Not saved. Your marks and note are kept. Try again.' : r.message);
    drafts.delete(key);
    onClose();
    const moved = r.events.some((e) => e.type === 'incident.ready_for_closure');
    if (d.decision === 'approve')
      toast({
        status: 'success',
        message: moved ? `${a.id} approved. ${a.incidentRef} is ready for closure.` : `${a.id} approved. ${owner.name} is notified.`,
        action: moved ? { label: 'Open incident', onClick: () => navigate(`/incidents/${a.incidentRef}`) } : undefined,
      });
    else if (d.decision === 'return') toast({ status: 'success', message: `Returned to ${owner.name}. Version ${v.v} stays in the history.` });
    else toast({ status: 'success', message: `${a.id} rejected. ${owner.name} is notified.` });
  };

  const confirmLabel = d.decision === 'return' ? 'Return to owner' : d.decision === 'reject' ? 'Reject action' : 'Approve';
  const footNote = own
    ? 'Decisions are turned off when you own the action (D-018).'
    : d.decision === 'return'
      ? `${owner.short} is notified and sees your reason at the top of the action. Version ${v.v} is kept in the history.`
      : d.decision === 'reject'
        ? `The action is cancelled and stays in the history. Add a replacement from ${a.incidentRef} if needed.`
        : lastOpen
          ? `This is the last open action on ${a.incidentRef}. The incident moves to Pending closure and appears in Ready for closure.`
          : `${owner.short} is notified. Other actions on ${a.incidentRef} are still open.`;

  return (
    <Panel
      open={open}
      onOpenChange={(o) => !o && onClose()}
      width={560}
      title={`Review evidence · ${a.id}`}
      subtitle={a.title}
      footer={
        <div className={s.panelFoot}>
          {error && <Alert status="error" compact title={error} />}
          <p className={`t-body-small ${s.muted}`}>{footNote}</p>
          <div className={s.panelButtons}>
            {own ? (
              <Button variant="secondary" onClick={onClose}>
                Close
              </Button>
            ) : (
              <>
                <Button variant="secondary" onClick={onClose} disabled={saving}>
                  Cancel
                </Button>
                <Button variant={d.decision === 'reject' ? 'destructive' : 'primary'} onClick={submit} loading={saving}>
                  {confirmLabel}
                </Button>
              </>
            )}
          </div>
        </div>
      }
    >
      <div className={s.panelBody}>
        <div className={s.summaryBox}>
          <p className={s.summaryTop}>
            <span className="t-label-medium">{a.incidentRef}</span>
            {inc?.severity && <SeverityBadge severity={inc.severity} size="sm" />}
          </p>
          <p className={`t-body-small ${s.muted}`}>
            Owner {owner.short} ({a.department}){own ? ' (you)' : ''} · Due {formatTime(a.dueDate, { year: false, time: false })} · Version {v.v} · submitted {formatTime(v.submittedAt, { year: false })}
          </p>
        </div>

        {own && (
          <Alert status="warning" title="You can’t review your own evidence">
            You own this action. {others.slice(0, 1).join('')} or another risk &amp; compliance officer must decide. It’s already in their review queue.
          </Alert>
        )}

        {!own && prev?.decision?.type === 'returned' && (
          <Alert status="warning" title={`${prev.decision.by === me.id ? 'You' : person(prev.decision.by).short} returned version ${prev.v} on ${formatTime(prev.decision.at, { year: false, time: false })}`}>
            “{prev.decision.reason}”
          </Alert>
        )}

        {!own && (
          <section>
            <div className={s.sectionHead}>
              <h3 className={`t-utility-overline ${s.muted}`}>
                Evidence · version {v.v}
                {prev ? ' (current)' : ''}
              </h3>
              {prev && (
                <button type="button" className={`t-label-medium ${s.linkBtn}`} aria-expanded={compare} onClick={() => setCompare(!compare)}>
                  {compare ? 'Hide earlier versions' : `Compare with v${prev.v}`}
                </button>
              )}
            </div>
            <div className={s.versions}>
              <Version v={v} a={a} current viewerIsReviewer />
              {compare && [...a.evidence].slice(0, -1).reverse().map((x) => <Version key={x.v} v={x} a={a} current={false} />)}
            </div>
          </section>
        )}

        {!own && a.evidenceRequired.length > 0 && (
          <section>
            <h3 className={`t-utility-overline ${s.muted} ${s.sectionHead}`}>Evidence required · mark each one</h3>
            <div className={s.criteria}>
              {a.evidenceRequired.map((c, k) => (
                <div key={c} className={s.criterion} role="group" aria-label={c}>
                  <span className="t-body-medium">{c}</span>
                  <span className={s.metToggle}>
                    <button type="button" className={`t-label-small ${s.metBtn} ${d.marks[k] === true ? s.met : ''}`} aria-pressed={d.marks[k] === true} onClick={() => mark(k, true)}>
                      {d.marks[k] === true && <Icon name="Check" size={14} />} Met
                    </button>
                    <button type="button" className={`t-label-small ${s.metBtn} ${d.marks[k] === false ? s.notMet : ''}`} aria-pressed={d.marks[k] === false} onClick={() => mark(k, false)}>
                      {d.marks[k] === false && <Icon name="Close" size={14} />} Not met
                    </button>
                  </span>
                </div>
              ))}
            </div>
          </section>
        )}

        <RadioGroup
          legend="Your decision"
          cards
          value={own ? '' : d.decision}
          onChange={(x) => choose(x as Decision)}
          options={[
            { value: 'approve', label: 'Approve', example: own ? 'Not available on your own action' : 'Evidence meets every criterion. The action is complete.', disabled: own },
            { value: 'return', label: 'Return for changes', example: own ? 'Not available on your own action' : 'The owner submits a new version. A reason is required.', disabled: own },
            ...(own ? [] : [{ value: 'reject', label: 'Reject action', example: 'Cancel or replace this action. A reason is required.' }]),
          ]}
        />

        {!own && d.decision && (
          <Textarea
            label={d.decision === 'approve' ? 'Comment' : d.decision === 'return' ? 'Reason for the owner' : 'Reason for rejecting'}
            required={d.decision !== 'approve'}
            optional={d.decision === 'approve'}
            hint={d.decision === 'return' ? 'Pre-filled from the items marked Not met. Edit as needed.' : undefined}
            rows={3}
            value={d.text}
            onChange={(e) => {
              const text = e.target.value;
              setD((x) => ({ ...x, text, edited: true }));
              setError(undefined);
            }}
          />
        )}
      </div>
    </Panel>
  );
}
