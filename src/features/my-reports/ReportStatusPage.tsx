// My Reports status (Under Investigation and Resolved). The reporter's view of one report: the four stages,
// updates, what they added, their report as submitted, and Add information. Nothing from the investigation (D-019).
import { useEffect, useId, useRef, useState } from 'react';
import { useParams } from 'react-router-dom';
import { Alert, Breadcrumb, Button, ErrorMessage, StatusPill, Textarea, fmtSize, toast, uploadProblem, type UploadedFile } from '../../components/ui';
import { Icon } from '../../components/icon/Icon';
import { addInformation } from '../../domain/lifecycle';
import { formatDate, formatTime } from '../../domain/time';
import type { Incident } from '../../domain/types';
import { useDb, useDemo } from '../../store/demo';
import { useCurrentPerson } from '../../store/session';
import { AccessRestricted } from '../access/AccessRestricted';
import { copyReference } from '../report/SubmittedPage';
import { stageCopy, stageOf, stageTimeline, updatesFor } from './reporter';
import { StageTracker } from './Stages';
import s from './MyReports.module.css';

const t = (at: string) => formatTime(at, { year: false });

export function ReportStatusPage() {
  const { ref = '' } = useParams();
  const db = useDb();
  const me = useCurrentPerson();
  const incident = db.incidents[ref];
  if (!incident || incident.reportedBy !== me.id) return <AccessRestricted reference={ref} />;
  return <Status incident={incident} />;
}

function Status({ incident: i }: { incident: Incident }) {
  const db = useDb();
  const stage = stageOf(i);
  const closed = i.status === 'Closed';
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    window.scrollTo(0, 0);
    heading.current?.focus({ preventScroll: true });
  }, [i.ref]);

  return (
    <section className={s.page} aria-labelledby="status-title">
      <header className={s.statusHead}>
        <Breadcrumb items={[{ label: 'My reports', to: '/my-reports' }, { label: i.ref }]} />
        <div className={s.titleRow}>
          <div>
            <div className={s.titleLine}>
              <h1 id="status-title" ref={heading} tabIndex={-1} className="t-headline-medium">
                {i.title}
              </h1>
              <StatusPill status={stage} />
            </div>
            <p className={`t-body-small ${s.muted}`}>
              {i.ref} · {i.branch} · reported {formatTime(i.reportedAt)}
            </p>
          </div>
          <Button variant="secondary" icon="Copy" onClick={() => copyReference(i.ref)}>
            Copy reference
          </Button>
        </div>
      </header>

      <StageTracker steps={stageTimeline(i, db)} />

      <div className={s.columns}>
        <div className={s.col}>
          {closed && i.closure && (
            <section className={s.outcome} aria-labelledby="outcome-title">
              <p id="outcome-title" className={`t-label-small-emphasized ${s.outcomeHead}`}>
                <Icon name="Success" size={16} /> Outcome · {formatDate(i.closure.at)}
              </p>
              <p className="t-body-large">{i.closure.reporterNote}</p>
            </section>
          )}

          <section className={s.card} aria-labelledby="updates-title">
            <h2 id="updates-title" className="t-title-small">
              Updates for you
            </h2>
            <ul className={s.updates}>
              {updatesFor(i, db).map((u) => (
                <li key={u.stage}>
                  <span className={`t-body-small ${s.muted} tabular`}>{t(u.at!)}</span>
                  <span>
                    <span className="t-body-medium-emphasized">{u.stage}</span>
                    <span className={`t-body-small ${s.muted}`}>{stageCopy[u.stage]}</span>
                  </span>
                </li>
              ))}
            </ul>
          </section>

          {i.addedInfo.length > 0 && (
            <section className={s.card} aria-labelledby="added-title">
              <h2 id="added-title" className="t-title-small">
                Information you added
              </h2>
              {i.addedInfo.map((a) => (
                <div key={a.at} className={s.added}>
                  <p className={`t-body-small ${s.muted}`}>{t(a.at)} · you added</p>
                  {a.note && <p className="t-body-medium">{a.note}</p>}
                  {a.files.map((f) => (
                    <p key={f.name} className={`t-body-small ${s.fileLine}`}>
                      <Icon name="File" size={16} /> {f.name} · {fmtSize(f.size)}
                    </p>
                  ))}
                </div>
              ))}
            </section>
          )}

          <section className={s.card} aria-labelledby="asis-title">
            <div className={s.cardHead}>
              <h2 id="asis-title" className="t-title-small">
                Your report (as submitted)
              </h2>
              <span className={`t-body-small ${s.muted}`}>Read only</span>
            </div>
            <dl className={s.asSubmitted}>
              <dt>Category</dt>
              <dd>{i.reporterCategory === 'Not sure' ? 'Not sure (the risk & compliance team confirms the category)' : i.reporterCategory}</dd>
              <dt>Title</dt>
              <dd>{i.title}</dd>
              <dt>What happened</dt>
              <dd>{i.description}</dd>
              <dt>When</dt>
              <dd>{formatTime(i.occurredAt)}</dd>
              <dt>Where</dt>
              <dd>{[i.branch, i.location].filter(Boolean).join(' · ')}</dd>
              <dt>Evidence</dt>
              <dd>
                {i.evidence.length
                  ? i.evidence.map((f) => (
                      <span key={f.name} className={s.fileLine}>
                        <Icon name="File" size={16} /> {f.name} · {fmtSize(f.size)}
                      </span>
                    ))
                  : 'None attached'}
              </dd>
            </dl>
          </section>
        </div>

        <aside className={s.side} aria-label="What you can do">
          {closed ? (
            <section className={s.card} aria-labelledby="closed-title">
              <h2 id="closed-title" className="t-title-small">
                This report is closed
              </h2>
              <p className={`t-body-small ${s.muted}`}>If the problem happens again, report it as a new incident so it can be tracked.</p>
              <Button variant="secondary" to="/report">
                Report a new incident
              </Button>
            </section>
          ) : (
            <AddInformation incident={i} />
          )}
          <section className={s.card} aria-labelledby="conf-title">
            <h2 id="conf-title" className={`t-label-medium ${s.conf}`}>
              <Icon name="Lock" size={16} /> Confidential
            </h2>
            <p className={`t-body-small ${s.muted}`}>Investigation details are shared only with the team handling your report.</p>
          </section>
        </aside>
      </div>
    </section>
  );
}

function AddInformation({ incident }: { incident: Incident }) {
  const run = useDemo((st) => st.run);
  const [note, setNote] = useState('');
  const [files, setFiles] = useState<UploadedFile[]>([]);
  const [error, setError] = useState<string>();
  const [fileError, setFileError] = useState<string>();
  const [failed, setFailed] = useState(false);
  const [busy, setBusy] = useState(false);
  const fileId = useId();

  async function add() {
    if (!note.trim()) {
      setError('Add a note before adding it to the report');
      document.getElementById('add-note')?.focus();
      return;
    }
    setError(undefined);
    setBusy(true);
    const r = await run((d, a, n) => addInformation(d, a, n, incident.ref, note, files.map((f) => ({ ...f, addedBy: '', addedAt: '' }))));
    setBusy(false);
    if (!r.ok) {
      setFailed(true);
      return;
    }
    setFailed(false);
    setNote('');
    setFiles([]);
    toast({ status: 'success', message: `Added to ${incident.ref}. The team handling it can see your note.` });
  }

  return (
    <section className={s.card} aria-labelledby="add-title">
      <h2 id="add-title" className="t-title-small">
        Add information
      </h2>
      <p className={`t-body-small ${s.muted}`}>Remembered something else? Your note is added to the report. It doesn’t change what you originally submitted.</p>
      {failed && (
        <Alert status="error" title="Not added yet">
          Your note is kept. Select Add to report to try again.
        </Alert>
      )}
      <Textarea id="add-note" label="Note" required placeholder="Add details you remember…" rows={4} value={note} error={error} onChange={(e) => setNote(e.target.value)} />
      <div className={s.attach}>
        <label htmlFor={fileId} className={`t-label-medium ${s.attachLink}`}>
          <Icon name="Upload" size={16} /> Attach files
        </label>
        <input
          id={fileId}
          type="file"
          multiple
          className="sr-only"
          accept=".pdf,.jpg,.jpeg,.png,.docx,.xlsx"
          aria-describedby={`${fileId}-hint`}
          onChange={(e) => {
            const picked = Array.from(e.target.files ?? []);
            const problems = picked.map((f) => uploadProblem(f.name, f.size)).filter(Boolean) as string[];
            setFileError(problems.join(' ') || undefined);
            setFiles([...files, ...picked.filter((f) => !uploadProblem(f.name, f.size)).map((f) => ({ name: f.name, size: f.size }))].slice(0, 5));
            e.target.value = '';
          }}
        />
        <p id={`${fileId}-hint`} className={`t-body-small ${s.muted}`}>
          PDF, JPG, PNG, DOCX or XLSX · up to 10 MB each
        </p>
        {fileError && <ErrorMessage>{fileError}</ErrorMessage>}
        {files.map((f, n) => (
          <p key={`${f.name}-${n}`} className={`t-body-small ${s.fileLine}`}>
            <Icon name="File" size={16} /> {f.name} · {fmtSize(f.size)}
            <button type="button" className={s.remove} onClick={() => setFiles(files.filter((_, j) => j !== n))}>
              Remove<span className="sr-only"> {f.name}</span>
            </button>
          </p>
        ))}
      </div>
      <Button onClick={add} loading={busy} disabled={busy} className={s.full}>
        Add to report
      </Button>
    </section>
  );
}
