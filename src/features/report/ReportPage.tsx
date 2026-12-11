// T03 Report incident (desktop + mobile), with every state from the hi-fi: Default, Validation Error,
// Submission Failed, Draft Resume, Upload Error and Submitting (J1, TC01).
import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { Alert, Breadcrumb, Button, DatePicker, FileUpload, IconButton, RadioGroup, Select, TextInput, Textarea, TimePicker, toast } from '../../components/ui';
import { Icon } from '../../components/icon/Icon';
import { branches } from '../../domain/people';
import { discardDraft, saveDraft, submitReport, validateReport, type ReportInput } from '../../domain/lifecycle';
import { formatTime } from '../../domain/time';
import type { Category, ReportDraft } from '../../domain/types';
import { suggestFor, report0042 } from '../../data/story';
import { useDemo, useDb, useNow } from '../../store/demo';
import { useCurrentPerson } from '../../store/session';
import s from './ReportPage.module.css';

const CATEGORIES: { value: Category | 'Not sure'; label: string; example: string }[] = [
  { value: 'Operational', label: 'Operational', example: 'System outages, processing errors, failed transactions' },
  { value: 'Cybersecurity', label: 'Cybersecurity', example: 'Phishing, malware, suspicious logins, data exposure' },
  { value: 'Internal control', label: 'Internal control', example: 'Procedures skipped, approvals bypassed, reconciliation gaps' },
  { value: 'Customer complaint', label: 'Customer complaint', example: 'A customer reports a problem with our service' },
  { value: 'Fraud', label: 'Fraud', example: 'Suspected deception: forged documents, unauthorised transactions' },
  { value: 'Compliance', label: 'Compliance', example: 'Breach of a regulation, policy or reporting duty' },
  { value: 'Not sure', label: 'Not sure', example: 'Describe it below and the risk team will classify it' },
];

/** Field order for the error summary, with the id each link moves focus to. */
const FIELDS: { key: string; id: string }[] = [
  { key: 'category', id: 'report-category' },
  { key: 'title', id: 'report-title' },
  { key: 'description', id: 'report-description' },
  { key: 'occurredAt', id: 'report-date' },
  { key: 'branch', id: 'report-branch' },
];

const toInput = (v: ReportDraft): ReportInput => ({
  title: v.title,
  description: v.description,
  reporterCategory: v.reporterCategory as ReportInput['reporterCategory'],
  occurredAt: v.date ? (v.time ? `${v.date}T${v.time}` : v.date) : '',
  branch: v.branch,
  location: v.location.trim() || undefined,
  evidence: v.evidence.map((f) => ({ ...f, addedBy: '', addedAt: '' })),
});

/** Moves focus to a field from an error-summary link; a radio group focuses its chosen or first option. */
function focusField(id: string) {
  const el = document.getElementById(id);
  if (!el) return;
  const target = el.matches('input, textarea, select, button') ? el : (el.querySelector<HTMLElement>('[aria-checked="true"]') ?? el.querySelector<HTMLElement>('[role="radio"]'));
  target?.focus();
  target?.scrollIntoView({ block: 'center', behavior: 'smooth' });
}

type Phase = 'editing' | 'submitting' | 'failed';

export function ReportPage() {
  const me = useCurrentPerson();
  const db = useDb();
  const now = useNow();
  const { run, runLocal } = useDemo();
  const navigate = useNavigate();

  const blank = useMemo<ReportDraft>(
    () => ({ reporterCategory: '', title: '', description: '', date: now.slice(0, 10), time: '', branch: me.branch ?? '', location: '', evidence: [] }),
    [me.branch, now],
  );
  const existing = db.drafts[me.id];
  const [values, setValues] = useState<ReportDraft>(() => existing?.values ?? blank);
  const [resumedFrom, setResumedFrom] = useState<string | undefined>(existing?.savedAt);
  const [savedAt, setSavedAt] = useState<string | undefined>(existing?.savedAt);
  const [dirty, setDirty] = useState(false);
  const [showErrors, setShowErrors] = useState(false);
  const [phase, setPhase] = useState<Phase>('editing');
  const [nextOpen, setNextOpen] = useState(true);
  const summaryRef = useRef<HTMLDivElement>(null);
  /** Set before the first await, so a second click in the same frame can't send a second report. */
  const sending = useRef(false);
  const failRef = useRef<HTMLDivElement>(null);

  const errors = validateReport(toInput(values), now);
  const errorList = FIELDS.filter((f) => errors[f.key]);
  const shown = (key: string) => (showErrors ? errors[key] : undefined);
  const left = errorList.length;

  const set = <K extends keyof ReportDraft>(key: K, v: ReportDraft[K]) => {
    setValues((x) => ({ ...x, [key]: v }));
    setDirty(true);
  };

  // Auto-save to this device a second after the last change (D-028).
  useEffect(() => {
    if (!dirty) return;
    const t = setTimeout(() => {
      runLocal((d, a, n) => saveDraft(d, a, n, values));
      setSavedAt(useDemo.getState().now);
    }, 1000);
    return () => clearTimeout(t);
  }, [values, dirty, runLocal]);

  const keepDraft = () => {
    runLocal((d, a, n) => saveDraft(d, a, n, values));
    setSavedAt(useDemo.getState().now);
  };

  async function submit(e?: FormEvent) {
    e?.preventDefault();
    if (sending.current) return;
    if (left) {
      setShowErrors(true);
      setNextOpen(false);
      requestAnimationFrame(() => summaryRef.current?.focus());
      return;
    }
    sending.current = true;
    setPhase('submitting');
    const input = toInput(values);
    const result = await run((d, a, n) => submitReport(d, a, n, input, suggestFor(input)));
    sending.current = false;
    if (!result.ok) {
      keepDraft();
      setPhase('failed');
      requestAnimationFrame(() => failRef.current?.focus());
      return;
    }
    const ref = result.events.find((ev) => ev.type === 'incident.reported')!.ref!;
    navigate(`/report/submitted/${ref}`);
  }

  const startAgain = () => {
    runLocal((d, a) => discardDraft(d, a));
    setValues(blank);
    setResumedFrom(undefined);
    setSavedAt(undefined);
    setDirty(false);
    setShowErrors(false);
  };

  const fillExample = () => {
    setValues({
      reporterCategory: 'Not sure',
      title: report0042.title,
      description: report0042.description,
      date: '2026-12-02',
      time: '10:15',
      branch: 'Branch 04',
      location: 'Teller counter 3',
      evidence: [{ name: 'failed-transaction-screen.png', size: 1_258_291 }],
    });
    setDirty(true);
  };

  const sendingText = 'Sending your report… Don’t close this page.';
  const progress = [
    { label: 'What happened', bad: ['category', 'title', 'description'].filter((k) => errors[k]).length },
    { label: 'When and where', bad: ['occurredAt', 'branch'].filter((k) => errors[k]).length },
    { label: 'Evidence (optional)', bad: 0 },
  ];
  const savedLabel = savedAt ? `Draft saved ${savedAt.slice(11, 16)}` : undefined;
  const isEmpty = !values.title && !values.description && !values.reporterCategory;

  return (
    <form className={s.page} onSubmit={submit} noValidate>
      {/* Mobile top bar (T03 Mobile): ✕ keeps the draft. */}
      <div className={s.mobileBar}>
        <IconButton
          icon="Close"
          label="Close and keep your draft"
          variant="tertiary"
          onClick={() => {
            if (dirty) keepDraft();
            navigate('/my-reports');
          }}
        />
        <p className="t-title-small" aria-hidden="true">
          Report an incident
        </p>
        <span className={`t-body-small ${s.saved}`}>{savedAt && <><Icon name="Check" size={16} /> Saved</>}</span>
      </div>

      <header className={s.header}>
        <Breadcrumb items={[{ label: 'My reports', to: '/my-reports' }, { label: 'Report incident' }]} />
        <div className={s.titleRow}>
          <div>
            <h1 className="t-headline-medium">Report an incident</h1>
            <p className={`t-body-medium ${s.muted}`}>Tell us what happened. You don’t need to know the cause: the risk &amp; compliance team will investigate.</p>
          </div>
          {savedLabel && (
            <p className={`t-body-small ${s.saved}`} aria-live="polite">
              <Icon name="Check" size={16} /> {savedLabel}
            </p>
          )}
        </div>
      </header>

      <div className={s.layout}>
        <div className={s.alerts}>
          {isEmpty && !resumedFrom && (
            <div className={s.demoFill}>
              <span className="t-label-small-emphasized">DEMO</span>
              <button type="button" className="t-label-medium" onClick={fillExample}>
                Fill in the Branch 04 example
              </button>
            </div>
          )}

          {resumedFrom && (
            <Alert
              status="info"
              title={`You have an unsent draft from ${formatTime(resumedFrom, { year: false })}`}
              action={
                <Button variant="secondary" size="sm" onClick={startAgain}>
                  Start again
                </Button>
              }
            >
              We’ve filled in what you entered{values.title ? `: ${values.title}` : ''}. Carry on below, or start again with an empty form.
            </Alert>
          )}

          {phase === 'failed' && (
            <div ref={failRef} tabIndex={-1} className={s.focusTarget}>
              <Alert status="error" title="Your report wasn’t sent">
                Your draft is saved, so nothing is lost. Select Try again. If it still isn’t sent, tell your branch manager.
              </Alert>
            </div>
          )}

          {showErrors && left > 0 && (
            <div ref={summaryRef} tabIndex={-1} className={`${s.summary} ${s.focusTarget}`} role="alert" aria-labelledby="error-summary-title">
              <Icon name="Error" size={20} className={s.summaryIcon} />
              <div>
                <h2 id="error-summary-title" className="t-body-large-emphasized">
                  {left === 1 ? '1 thing needs' : `${left} things need`} fixing before you can submit
                </h2>
                <ul>
                  {errorList.map((f) => (
                    <li key={f.key}>
                      <a
                        href={`#${f.id}`}
                        className="t-body-medium"
                        onClick={(e) => {
                          e.preventDefault();
                          focusField(f.id);
                        }}
                      >
                        {errors[f.key].replace(/ \(\d+ (so far|now)\)$/, '')}
                      </a>
                    </li>
                  ))}
                </ul>
                <p className="t-body-small">Everything else you entered is kept.</p>
              </div>
            </div>
          )}

        </div>

        <div className={s.main}>
          <section className={s.section} aria-labelledby="sec-1">
            <SectionHead n={1} id="sec-1" title="What happened" text="Describe what you saw. The risk & compliance team will confirm the category." />
            <RadioGroup
              id="report-category"
              legend="Category"
              required
              hint="Pick the closest match. If you’re not sure, choose Not sure."
              error={shown('category')}
              options={CATEGORIES}
              value={values.reporterCategory}
              onChange={(v) => set('reporterCategory', v as ReportDraft['reporterCategory'])}
              cards
              columns={3}
            />
            <TextInput
              id="report-title"
              label="Title"
              required
              hint="A short name, e.g. “Payment processing failure”. Up to 80 characters."
              placeholder="Short name for the incident"
              error={shown('title')}
              value={values.title}
              maxLength={120}
              onChange={(e) => set('title', e.target.value)}
            />
            <Textarea
              id="report-description"
              label="What happened"
              required
              hint="What did you see? Who was affected? What have you done so far? At least 20 characters."
              error={shown('description')}
              value={values.description}
              rows={5}
              onChange={(e) => set('description', e.target.value)}
            />
          </section>

          <section className={s.section} aria-labelledby="sec-2">
            <SectionHead n={2} id="sec-2" title="When and where" text="When it happened, not when you are reporting it." />
            <div className={s.pair}>
              <DatePicker
                id="report-date"
                label="Date it happened"
                required
                hint="Defaults to today"
                error={shown('occurredAt')}
                value={values.date}
                max={now.slice(0, 10)}
                today={now.slice(0, 10)}
                onChange={(v) => set('date', v)}
              />
              <TimePicker id="report-time" label="Time" optional hint="Roughly is fine" value={values.time} onChange={(v) => set('time', v)} />
            </div>
            <div className={s.pair}>
              <Select
                id="report-branch"
                label="Branch"
                required
                hint="Pre-filled from your profile"
                placeholder="Choose the branch"
                error={shown('branch')}
                options={branches.map((b) => ({ value: b, label: b }))}
                value={values.branch}
                onChange={(v) => set('branch', v)}
              />
              <TextInput
                id="report-location"
                label="Specific location"
                optional
                hint="e.g. teller counter, ATM, back office"
                value={values.location}
                onChange={(e) => set('location', e.target.value)}
              />
            </div>
            <p className={`t-body-small ${s.note}`}>
              <Icon name="Clock" size={16} /> The time you submit is recorded automatically as “Reported at”.
            </p>
          </section>

          <section className={s.section} aria-labelledby="sec-3">
            <SectionHead n={3} id="sec-3" title="Evidence (optional)" text="Screenshots, photos, receipts or documents that show what happened." />
            <FileUpload label="Evidence" hideLabel files={values.evidence} onChange={(f) => set('evidence', f)} />
          </section>
        </div>

        <aside className={s.rail} aria-label="About your report">
          <section className={`${s.card} ${s.next}`} aria-labelledby="next-title">
            <div className={s.cardHead}>
              <h2 id="next-title" className="t-title-small">
                What happens next
              </h2>
              <button type="button" className={`t-label-medium ${s.toggle}`} aria-expanded={nextOpen} aria-controls="next-list" onClick={() => setNextOpen(!nextOpen)}>
                {nextOpen ? 'Hide' : 'Show'}
              </button>
            </div>
            <ol id="next-list" className={`${s.steps} ${nextOpen ? '' : s.collapsed}`}>
              <li>The risk &amp; compliance team reviews your report</li>
              <li>You get a reference number straight away</li>
              <li>Track progress any time in My reports</li>
            </ol>
          </section>

          <section className={`${s.card} ${s.progress}`} aria-labelledby="progress-title">
            <h2 id="progress-title" className="t-title-small">
              Your progress
            </h2>
            <ul>
              {progress.map((p) => (
                <li key={p.label} className={p.bad ? (showErrors ? s.bad : s.todo) : s.good}>
                  {p.bad && !showErrors ? <span className={s.dot} aria-hidden="true" /> : <Icon name={p.bad ? 'Error' : 'Success'} size={16} />}
                  <span className="sr-only">{p.bad ? (showErrors ? 'Needs fixing: ' : 'Not finished: ') : 'Complete: '}</span>
                  <span className="t-body-medium">
                    {p.label}
                    {showErrors && p.bad > 0 && <span className="t-body-small"> · {p.bad} to fix</span>}
                  </span>
                </li>
              ))}
            </ul>
          </section>

          <section className={`${s.card} ${s.confidential}`} aria-labelledby="conf-title">
            <h2 id="conf-title" className="t-title-small">
              <Icon name="Lock" size={16} /> Confidential
            </h2>
            <p className={`t-body-small ${s.muted}`}>Only the people handling your report can see its details.</p>
          </section>

          <section className={`${s.card} ${s.urgent}`} aria-labelledby="urgent-title">
            <h2 id="urgent-title" className="t-title-small">
              <Icon name="Warning" size={16} /> Urgent?
            </h2>
            <p className="t-body-small">If money or customers are at risk right now, also tell your branch manager immediately. This form doesn’t replace urgent escalation.</p>
          </section>
        </aside>
      </div>

      <div className={s.bar}>
        <p className={`t-body-medium ${s.status} ${phase === 'failed' || (showErrors && left) ? s.statusBad : left ? '' : s.statusGood}`} aria-live="polite">
          {phase === 'submitting' ? (
            <span>{sendingText}</span>
          ) : phase === 'failed' ? (
            <>
              <Icon name="Error" size={16} /> Not sent · draft saved {savedAt?.slice(11, 16)}
            </>
          ) : left ? (
            <>
              <Icon name={showErrors ? 'Error' : 'Info'} size={16} /> {left} required field{left === 1 ? '' : 's'} left
            </>
          ) : (
            <>
              <Icon name="Success" size={16} /> All required fields complete
            </>
          )}
        </p>
        <div className={s.buttons}>
          <Button
            variant="secondary"
            disabled={phase === 'submitting'}
            onClick={() => {
              keepDraft();
              toast({ status: 'success', message: 'Draft saved. You can finish it later from My reports.' });
            }}
          >
            Save draft
          </Button>
          <Button type="submit" loading={phase === 'submitting'} disabled={phase === 'submitting'}>
            {phase === 'submitting' ? 'Submitting…' : phase === 'failed' ? 'Try again' : 'Submit report'}
          </Button>
        </div>
      </div>
    </form>
  );
}

function SectionHead({ n, id, title, text }: { n: number; id: string; title: string; text: string }) {
  return (
    <div className={s.sectionHead}>
      <span className={s.num} aria-hidden="true">
        {n}
      </span>
      <div>
        <h2 id={id} className="t-title-medium">
          {title}
        </h2>
        <p className={`t-body-small ${s.muted}`}>{text}</p>
      </div>
    </div>
  );
}
