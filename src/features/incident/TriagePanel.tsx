// T04 Triage panel: Category → Severity → Investigator → Confirm (TC02).
// The AI suggestion sits beside each choice; choosing its value records it as accepted, choosing another records
// that the person changed it (T09, TC07). Nothing reaches the record until "Confirm triage".
import { useEffect, useRef, useState } from 'react';
import { AISuggestion, Alert, Button, RadioGroup, Textarea, toast } from '../../components/ui';
import { Icon } from '../../components/icon/Icon';
import { confirmTriage, decideSuggestion, escalate } from '../../domain/lifecycle';
import { investigators, person } from '../../domain/people';
import { formatTime } from '../../domain/time';
import type { AIField, Category, Incident, Severity } from '../../domain/types';
import { Panel } from '../../components/ui';
import { useDb, useDemo } from '../../store/demo';
import { useCurrentPerson } from '../../store/session';
import s from './Triage.module.css';

const categoryOptions: { value: Category; example: string }[] = [
  { value: 'Operational', example: 'Outages, failed transactions, process breakdowns' },
  { value: 'Cybersecurity', example: 'Phishing, malware, suspicious logins' },
  { value: 'Fraud', example: 'Deception, unauthorised payments' },
  { value: 'Internal control', example: 'Skipped or bypassed procedures' },
  { value: 'Customer complaint', example: 'A customer reports a problem' },
  { value: 'Compliance', example: 'Breach of a rule, law or policy' },
];
const severityOptions: { value: Severity; example: string }[] = [
  { value: 'Low', example: 'Minor inconvenience. No customer or financial impact.' },
  { value: 'Medium', example: 'Limited impact, contained in one branch or team, and resolved quickly.' },
  { value: 'High', example: 'Significant customer or financial impact, or more than one branch affected.' },
  { value: 'Critical', example: 'Severe loss, a possible regulatory breach, or an ongoing risk to customers. Usually escalated.' },
];

/** Escalation used when Critical is chosen (Head of Compliance, the most senior risk role in the demo). */
const criticalEscalation = { to: 'Head of Compliance', recipients: ['tunde'], urgency: 'Urgent' as const };

type Draft = { step: number; category: Category | ''; severity: Severity | ''; investigatorId: string; note: string; escalationDismissed: boolean };
/** Choices survive closing the panel ("Saved · step N of 4"), until triage is confirmed. */
const drafts = new Map<string, Draft>();

const steps = ['Category', 'Severity', 'Investigator', 'Confirm'];

export function TriagePanel({ i, open, onClose }: { i: Incident; open: boolean; onClose: () => void }) {
  const me = useCurrentPerson();
  const db = useDb();
  const run = useDemo((st) => st.run);
  const aiCat = i.ai.find((x) => x.field === 'category');
  const aiSev = i.ai.find((x) => x.field === 'severity');
  const initial = (): Draft =>
    drafts.get(i.ref) ?? {
      step: 0,
      category: (i.category ?? (aiCat && aiCat.state !== 'awaiting' && aiCat.state !== 'rejected' ? aiCat.finalValue : '') ?? '') as Category | '',
      severity: (i.severity ?? (aiSev && aiSev.state !== 'awaiting' && aiSev.state !== 'rejected' ? aiSev.finalValue : '') ?? '') as Severity | '',
      investigatorId: i.investigatorId ?? '',
      note: '',
      escalationDismissed: false,
    };
  const [d, setD] = useState<Draft>(initial);
  const [error, setError] = useState<string>();
  const [failed, setFailed] = useState(false);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (open) setD(initial());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, i.ref]);
  useEffect(() => {
    drafts.set(i.ref, d);
  }, [d, i.ref]);
  // Keyboard: moving between steps puts focus on the new step's question, not on the next "Next" button,
  // so the step's choices come first in the Tab order and screen readers announce where you are.
  const shownStep = useRef(d.step);
  useEffect(() => {
    if (shownStep.current === d.step) return;
    shownStep.current = d.step;
    requestAnimationFrame(() => document.querySelector<HTMLElement>('[data-step-heading]')?.focus());
  }, [d.step]);
  const set = (patch: Partial<Draft>) => {
    setError(undefined);
    setD((x) => ({ ...x, ...patch }));
  };

  /** Open cases = investigations still in progress (the T04 picker's 3 · 2 · 5). */
  const openCases = (id: string) => Object.values(db.incidents).filter((x) => x.investigatorId === id && x.status === 'Under investigation').length;

  /** Record the AI suggestion's outcome when the person moves on from that step. */
  const decide = async (field: AIField, chosen: string) => {
    const sug = i.ai.find((x) => x.field === field);
    if (!sug || sug.state !== 'awaiting' || !chosen) return true;
    const r = await run((db2, a, n) => decideSuggestion(db2, a, n, i.ref, sug.id, chosen === sug.value ? { decision: 'accept' } : { decision: 'edit', value: chosen }));
    if (!r.ok) {
      setFailed(true);
      return false;
    }
    return true;
  };

  const next = async () => {
    setFailed(false);
    if (d.step === 0 && !d.category) return setError('Choose a category');
    if (d.step === 1 && !d.severity) return setError('Choose a severity');
    if (d.step === 2 && !d.investigatorId) return setError('Choose who will investigate');
    setBusy(true);
    const ok = d.step === 0 ? await decide('category', d.category) : d.step === 1 ? await decide('severity', d.severity) : true;
    setBusy(false);
    if (ok) set({ step: d.step + 1 });
  };

  const confirm = async () => {
    setFailed(false);
    setBusy(true);
    const r = await run((db2, a, n) => confirmTriage(db2, a, n, i.ref, { category: d.category || null, severity: d.severity || null, investigatorId: d.investigatorId || null, note: d.note }));
    setBusy(false);
    if (!r.ok) {
      if (r.code === 'unavailable') setFailed(true);
      else setError(r.message);
      return;
    }
    drafts.delete(i.ref);
    onClose();
    toast({ status: 'success', message: `Triage confirmed. ${person(d.investigatorId).name} is investigating.` });
  };

  const escalateNow = async () => {
    setBusy(true);
    const r = await run((db2, a, n) => escalate(db2, a, n, i.ref, { ...criticalEscalation, reason: `Rated Critical at triage: ${i.title}.` }));
    setBusy(false);
    if (!r.ok) {
      if (r.code === 'unavailable') setFailed(true);
      else toast({ status: 'error', message: r.message });
      return;
    }
    toast({ status: 'success', message: 'Escalated to the Head of Compliance' });
  };

  const aiLine = (field: 'category' | 'severity', chosen: string) => {
    const sug = field === 'category' ? aiCat : aiSev;
    if (!sug) return null;
    const decided = sug.state !== 'awaiting';
    const used = chosen && chosen === (decided ? sug.finalValue : sug.value);
    if (decided && used && sug.decidedBy)
      return (
        <p className={`t-body-small ${s.used}`}>
          <Icon name="Success" size={16} /> {sug.state === 'edited' ? 'Changed' : 'Accepted'} by {person(sug.decidedBy).name} · {formatTime(sug.decidedAt!, { time: true }).split(', ').pop()}
        </p>
      );
    if (chosen && !used)
      return (
        <p className={`t-body-small ${s.notUsed}`}>
          <Icon name="Close" size={16} /> Not used · you chose {chosen}
        </p>
      );
    if (!chosen)
      return (
        <div className={s.aiAct}>
          <Button size="sm" variant="secondary" icon="Check" onClick={() => set(field === 'category' ? { category: sug.value as Category } : { severity: sug.value as Severity })}>
            Use this
          </Button>
          <span className={`t-body-small ${s.muted}`}>or choose below</span>
        </div>
      );
    return <p className={`t-body-small ${s.muted}`}>Recorded as accepted when you continue.</p>;
  };

  const usedAI = (field: 'category' | 'severity', chosen: string) => {
    const sug = field === 'category' ? aiCat : aiSev;
    return !!sug && !!chosen && chosen === (sug.state === 'awaiting' ? sug.value : sug.finalValue);
  };

  const footer = (
    <div className={s.footer}>
      <p className={`t-body-small ${s.saved}`}>
        <Icon name="Success" size={16} /> Saved · step {d.step + 1} of 4
      </p>
      {d.step > 0 && (
        <Button variant="secondary" onClick={() => set({ step: d.step - 1 })} disabled={busy}>
          Back
        </Button>
      )}
      {d.step < 3 ? (
        <Button onClick={next} loading={busy}>
          Next: {steps[d.step + 1]}
        </Button>
      ) : (
        <Button onClick={confirm} loading={busy}>
          Confirm triage
        </Button>
      )}
    </div>
  );

  return (
    <Panel open={open} onOpenChange={(o) => !o && onClose()} title={`Triage ${i.ref}`} subtitle={`${i.title} · ${i.status}`} footer={footer} width={520}>
      <ol className={s.stepper} aria-label="Triage steps">
        {steps.map((label, n) => (
          <li key={label} className={`${s.step} ${n < d.step ? s.done : n === d.step ? s.current : ''}`} aria-current={n === d.step ? 'step' : undefined}>
            <span className={s.stepNo} aria-hidden="true">
              {n < d.step ? <Icon name="Check" size={14} /> : n + 1}
            </span>
            <span className="t-label-small">{label}</span>
            {n < d.step && <span className="sr-only"> (done)</span>}
          </li>
        ))}
      </ol>

      {failed && (
        <Alert status="error" title="Not saved yet">
          Your choices are kept. Try again.
        </Alert>
      )}

      {d.step === 0 && (
        <div className={s.stepBody}>
          <h3 className={`t-title-medium ${s.stepHeading}`} tabIndex={-1} data-step-heading>What type of incident is this?</h3>
          <p className={`t-body-small ${s.chip}`}>
            Reporter chose: <strong>{i.reporterCategory}</strong>
          </p>
          {aiCat && (
            <AISuggestion field="Category" value={aiCat.value} reason={aiCat.reason} confidence={aiCat.confidence}>
              {aiLine('category', d.category)}
            </AISuggestion>
          )}
          <RadioGroup
            legend="Category"
            required
            error={error}
            cards
            value={d.category}
            onChange={(v) => set({ category: v as Category })}
            options={categoryOptions.map((o) => ({ value: o.value, label: o.value, example: o.example }))}
          />
          {d.category && (
            <p className={`t-body-medium-emphasized ${s.selected}`}>
              Selected: {d.category} {usedAI('category', d.category) && <span className={`t-label-small ${s.aiTag}`}>AI suggestion used</span>}
            </p>
          )}
        </div>
      )}

      {d.step === 1 && (
        <div className={s.stepBody}>
          <h3 className={`t-title-medium ${s.stepHeading}`} tabIndex={-1} data-step-heading>How severe is it?</h3>
          {aiSev && (
            <AISuggestion field="Severity" value={aiSev.value} reason={aiSev.reason} confidence={aiSev.confidence}>
              {aiLine('severity', d.severity)}
            </AISuggestion>
          )}
          <RadioGroup
            legend="Severity"
            required
            error={error}
            cards
            value={d.severity}
            onChange={(v) => set({ severity: v as Severity })}
            options={severityOptions.map((o) => ({ value: o.value, label: o.value, example: o.example }))}
          />
          {d.severity === 'Critical' && !i.escalation && !d.escalationDismissed ? (
            <Alert status="warning" title="Escalate this incident now?">
              Critical incidents usually go to the Head of Compliance straight away. Choose Not now to escalate later from the record.
              <span className={s.alertActions}>
                <Button size="sm" onClick={escalateNow} loading={busy}>
                  Escalate now
                </Button>
                <Button size="sm" variant="secondary" onClick={() => set({ escalationDismissed: true })}>
                  Not now
                </Button>
              </span>
            </Alert>
          ) : i.escalation ? (
            <Alert status="success" title={`Escalated to the ${i.escalation.to}`}>
              {formatTime(i.escalation.at)} · {i.escalation.urgency}
            </Alert>
          ) : (
            <Alert status="info" compact title="Choosing Critical asks whether to escalate now." />
          )}
        </div>
      )}

      {d.step === 2 && (
        <div className={s.stepBody}>
          <h3 className={`t-title-medium ${s.stepHeading}`} tabIndex={-1} data-step-heading>Who will investigate?</h3>
          <p className={`t-body-small ${s.muted}`}>Only risk &amp; compliance officers can investigate. Open cases help you balance the workload.</p>
          <RadioGroup
            legend="Investigator"
            required
            error={error}
            cards
            value={d.investigatorId}
            onChange={(v) => set({ investigatorId: v })}
            options={investigators.map((id) => {
              const n = openCases(id);
              return { value: id, label: `${person(id).name}${id === me.id ? ' (you)' : ''}`, example: `Risk & compliance · ${n} open ${n === 1 ? 'case' : 'cases'}` };
            })}
          />
        </div>
      )}

      {d.step === 3 && (
        <div className={s.stepBody}>
          <h3 className={`t-title-medium ${s.stepHeading}`} tabIndex={-1} data-step-heading>Check and confirm</h3>
          {error && <Alert status="error" compact title={error} />}
          <dl className={s.review}>
            {[
              { k: 'Category', v: d.category, sub: usedAI('category', d.category) ? 'AI suggestion used' : '', step: 0 },
              { k: 'Severity', v: d.severity, sub: usedAI('severity', d.severity) ? 'AI suggestion used' : '', step: 1 },
              { k: 'Investigator', v: d.investigatorId ? `${person(d.investigatorId).name}${d.investigatorId === me.id ? ' (you)' : ''}` : '', sub: d.investigatorId ? `${openCases(d.investigatorId)} open cases` : '', step: 2 },
            ].map((r) => (
              <div key={r.k} className={s.reviewRow}>
                <dt className={`t-body-small ${s.muted}`}>{r.k}</dt>
                {/* The Change button sits inside the <dd>: a <dl> row may only hold <dt> and <dd> (axe). */}
                <dd className={s.reviewValue}>
                  <span>
                    <span className="t-body-medium-emphasized">{r.v || 'Not chosen'}</span>
                    {r.sub && <span className={`t-body-small ${s.muted} ${s.block}`}>{r.sub}</span>}
                  </span>
                  <button type="button" className={`t-label-medium ${s.change}`} onClick={() => set({ step: r.step })} aria-label={`Change ${r.k.toLowerCase()}`}>
                    Change
                  </button>
                </dd>
              </div>
            ))}
          </dl>
          <Textarea label="Note for the record" optional placeholder="e.g. what you checked before classifying" maxLength={2000} rows={4} value={d.note} onChange={(e) => set({ note: e.target.value })} />
          <div className={s.when}>
            <p className="t-label-medium">When you confirm</p>
            <ul className="t-body-small">
              <li>The status changes to Under investigation</li>
              <li>The investigator is notified</li>
              <li>Each choice is recorded in Activity with your name and the time</li>
            </ul>
          </div>
        </div>
      )}
    </Panel>
  );
}
