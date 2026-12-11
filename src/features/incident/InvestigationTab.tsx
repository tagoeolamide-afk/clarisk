// T04 Investigation tab (J3 / TC03): findings, key events, root cause (Suspected → Confirmed with a reason),
// the actions this investigation created, and restricted investigation evidence.
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Button, Card, DatePicker, FileUpload, IconButton, Modal, RadioGroup, StatusPill, Table, Td, TextInput, Textarea, Th, TimePicker, Tr, fmtSize, toast, useInlineFocus } from '../../components/ui';
import type { UploadedFile } from '../../components/ui';
import { Icon } from '../../components/icon/Icon';
import { can } from '../../domain/access';
import { actionsOf, isOverdue } from '../../domain/derive';
import { addInvestigationFile, recordInvestigation } from '../../domain/lifecycle';
import { person } from '../../domain/people';
import { formatTime } from '../../domain/time';
import type { Incident } from '../../domain/types';
import { useDb, useDemo, useNow } from '../../store/demo';
import { useCurrentPerson } from '../../store/session';
import s from './Investigation.module.css';

const NOT_SAVED = 'Not saved. Nothing you entered is lost. Try again.';

export function InvestigationTab({ i, onAddAction }: { i: Incident; onAddAction: () => void }) {
  const db = useDb();
  const me = useCurrentPerson();
  const now = useNow();
  const inv = i.investigation;
  const open = i.status !== 'Closed';
  const canEdit = open && can(me, 'investigation.editFindings', { incident: i });
  const canAct = open && can(me, 'action.create', { incident: i }) && (i.status === 'Under investigation' || i.status === 'Remediation');
  const investigator = i.investigatorId ? person(i.investigatorId) : null;
  const actions = actionsOf(db, i.ref);
  const lastFindings = [...db.audit].reverse().find((e) => e.ref === i.ref && e.type === 'investigation.updated' && e.summary === 'Findings updated');

  return (
    <div className={s.stack}>
      <div className={s.restricted} role="note">
        <Icon name="Lock" size={20} />
        <div>
          <p className="t-label-large">Restricted · Investigation team</p>
          <p className={`t-body-small ${s.muted}`}>
            Visible to {investigator ? `${investigator.name} (investigator) and ` : ''}the risk &amp; compliance team. The reporter and action owners can’t see this tab.
          </p>
        </div>
      </div>

      <Findings i={i} canEdit={canEdit} updated={lastFindings ? `Updated by ${person(lastFindings.actorId).short} · ${formatTime(lastFindings.at, { year: false })}` : undefined} />
      <KeyEvents i={i} canEdit={canEdit} />
      <RootCause i={i} canEdit={canEdit} />

      <Card
        title="Actions from this investigation"
        actions={
          canAct && (
            <Button variant="secondary" size="sm" onClick={onAddAction} disabled={!inv.rootCause}>
              Add action
            </Button>
          )
        }
      >
        {canAct && !inv.rootCause && <p className={`t-body-small ${s.muted}`}>Record a root cause (Suspected is fine) before adding actions.</p>}
        {actions.length === 0 ? (
          <p className={`t-body-medium ${s.muted}`}>No actions yet.</p>
        ) : (
          <ul className={s.actionList}>
            {actions.map((a) => (
              <li key={a.id} className={s.actionRow}>
                <Link to={`/actions/${a.id}`} className={`t-label-medium ${s.ref}`}>
                  {a.id}
                </Link>
                <span className={s.actionText}>
                  <span className="t-body-medium">{a.title}</span>
                  <span className={`t-body-small ${s.muted}`}>
                    Owner: {person(a.ownerId).name} ({a.department}) · Due {formatTime(a.dueDate, { time: false })}
                    {isOverdue(a, now) ? ' · Overdue' : ''}
                  </span>
                </span>
                <StatusPill status={a.status} detail={a.status === 'Evidence submitted' ? `v${a.evidence.length}` : undefined} />
              </li>
            ))}
          </ul>
        )}
      </Card>

      <InvestigationFiles i={i} canEdit={canEdit} />
    </div>
  );
}

/* ── Findings ── */
function Findings({ i, canEdit, updated }: { i: Incident; canEdit: boolean; updated?: string }) {
  const run = useDemo((st) => st.run);
  const [editing, setEditing] = useState(false);
  useInlineFocus(editing, 'findings');
  const [text, setText] = useState(i.investigation.findings);
  const [error, setError] = useState<string>();
  const [saving, setSaving] = useState(false);
  const save = async () => {
    if (!text.trim()) {
      setError('Describe what the investigation found');
      return;
    }
    setSaving(true);
    const r = await run((d, a, n) => recordInvestigation(d, a, n, i.ref, { findings: text }));
    setSaving(false);
    if (!r.ok) {
      setError(r.code === 'unavailable' ? NOT_SAVED : r.message);
      return;
    }
    setEditing(false);
    setError(undefined);
    toast({ status: 'success', message: 'Findings saved' });
  };
  const start = () => {
    setText(i.investigation.findings);
    setError(undefined);
    setEditing(true);
  };
  return (
    <Card
      title="Findings"
      actions={
        canEdit &&
        !editing &&
        i.investigation.findings && (
          <span data-inline-trigger="findings">
            <Button variant="tertiary" size="sm" onClick={start}>
              Edit
            </Button>
          </span>
        )
      }
    >
      {editing ? (
        <div className={s.form} data-inline-form="findings">
          <Textarea label="What did the investigation find?" required value={text} onChange={(e) => setText(e.target.value)} error={error} rows={5} />
          <div className={s.formButtons}>
            <Button variant="secondary" onClick={() => setEditing(false)} disabled={saving}>
              Cancel
            </Button>
            <Button onClick={save} loading={saving}>
              Save findings
            </Button>
          </div>
        </div>
      ) : i.investigation.findings ? (
        <>
          <p className="t-body-medium">{i.investigation.findings}</p>
          {updated && <p className={`t-body-small ${s.muted}`}>{updated}</p>}
        </>
      ) : (
        <div className={s.empty}>
          <p className={`t-body-medium ${s.muted}`}>No findings recorded yet.</p>
          {canEdit && (
            <span data-inline-trigger="findings">
              <Button onClick={start}>Record findings</Button>
            </span>
          )}
        </div>
      )}
    </Card>
  );
}

/* ── Key events ── */
function KeyEvents({ i, canEdit }: { i: Incident; canEdit: boolean }) {
  const run = useDemo((st) => st.run);
  const now = useNow();
  const [open, setOpen] = useState(false);
  const [f, setF] = useState({ date: '', time: '', what: '', source: '' });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const events = i.investigation.keyEvents;
  const add = async () => {
    const e: Record<string, string> = {};
    if (!f.date) e.date = 'Enter the date';
    if (!f.time) e.time = 'Enter the time';
    if (!f.what.trim()) e.what = 'Say what happened';
    if (!f.source.trim()) e.source = 'Say where this comes from';
    setErrors(e);
    if (Object.keys(e).length) return;
    setSaving(true);
    const r = await run((d, a, n) => recordInvestigation(d, a, n, i.ref, { keyEvents: [...events, { when: `${f.date}T${f.time}`, what: f.what.trim(), source: f.source.trim() }] }));
    setSaving(false);
    if (!r.ok) {
      setErrors({ form: r.code === 'unavailable' ? NOT_SAVED : r.message });
      return;
    }
    setOpen(false);
    setF({ date: '', time: '', what: '', source: '' });
    toast({ status: 'success', message: 'Key event added' });
  };
  return (
    <Card
      title="Key events"
      actions={
        canEdit && (
          <Button variant="secondary" size="sm" onClick={() => setOpen(true)}>
            Add event
          </Button>
        )
      }
    >
      {events.length === 0 ? (
        <p className={`t-body-medium ${s.muted}`}>No key events yet. Add them in the order they happened.</p>
      ) : (
        <Table caption="Key events" minWidth={520}>
          <thead>
            <tr>
              <Th width={120}>When</Th>
              <Th>What happened</Th>
              <Th width={150}>Source</Th>
            </tr>
          </thead>
          <tbody>
            {events.map((e) => (
              <Tr key={e.when + e.what}>
                <Td type="secondary">{formatTime(e.when, { year: false })}</Td>
                <Td>{e.what}</Td>
                <Td type="secondary">{e.source}</Td>
              </Tr>
            ))}
          </tbody>
        </Table>
      )}
      <Modal open={open} onOpenChange={setOpen} title="Add a key event" confirmLabel="Add event" onConfirm={add} loading={saving}>
        <div className={s.form}>
          {errors.form && <p className={`t-body-small ${s.error}`}>{errors.form}</p>}
          <div className={s.pair}>
            <DatePicker label="Date" required value={f.date} onChange={(v) => setF({ ...f, date: v })} max={now.slice(0, 10)} today={now.slice(0, 10)} error={errors.date} />
            <TimePicker label="Time" required value={f.time} onChange={(v) => setF({ ...f, time: v })} error={errors.time} />
          </div>
          <TextInput label="What happened" required value={f.what} onChange={(e) => setF({ ...f, what: e.target.value })} error={errors.what} />
          <TextInput label="Source" required hint="e.g. Change log, Transaction log, Reporter" value={f.source} onChange={(e) => setF({ ...f, source: e.target.value })} error={errors.source} />
        </div>
      </Modal>
    </Card>
  );
}

/* ── Root cause ── */
function RootCause({ i, canEdit }: { i: Incident; canEdit: boolean }) {
  const run = useDemo((st) => st.run);
  const rc = i.investigation.rootCause;
  const [text, setText] = useState('');
  const [state, setState] = useState<'Suspected' | 'Confirmed'>('Suspected');
  const [confirming, setConfirming] = useState(false);
  const [reason, setReason] = useState('');
  const [error, setError] = useState<string>();
  const [saving, setSaving] = useState(false);

  const record = async () => {
    if (!text.trim()) {
      setError('Describe the root cause');
      return;
    }
    setSaving(true);
    const r = await run((d, a, n) => recordInvestigation(d, a, n, i.ref, { rootCause: { text, state } }));
    setSaving(false);
    if (!r.ok) return setError(r.code === 'unavailable' ? NOT_SAVED : r.message);
    setError(undefined);
    toast({ status: 'success', message: `Root cause recorded · ${state}` });
  };
  const confirm = async () => {
    if (!reason.trim()) {
      setError('Say what confirms the cause');
      return;
    }
    setSaving(true);
    const r = await run((d, a, n) => recordInvestigation(d, a, n, i.ref, { rootCause: { text: rc!.text, state: 'Confirmed', reason } }));
    setSaving(false);
    if (!r.ok) return setError(r.code === 'unavailable' ? NOT_SAVED : r.message);
    setConfirming(false);
    setReason('');
    setError(undefined);
    toast({ status: 'success', message: 'Root cause confirmed' });
  };

  if (!rc)
    return (
      <Card title="Root cause">
        {canEdit ? (
          <div className={s.form}>
            <Textarea label="What caused it?" required value={text} onChange={(e) => setText(e.target.value)} error={error} rows={3} />
            <RadioGroup
              legend="How sure are you?"
              value={state}
              onChange={(v) => setState(v as 'Suspected' | 'Confirmed')}
              columns={2}
              cards
              options={[
                { value: 'Suspected', label: 'Suspected', example: 'Enough to start corrective actions' },
                { value: 'Confirmed', label: 'Confirmed', example: 'Evidence proves it' },
              ]}
            />
            <div className={s.formButtons}>
              <Button onClick={record} loading={saving}>
                Record root cause
              </Button>
            </div>
          </div>
        ) : (
          <p className={`t-body-medium ${s.muted}`}>No root cause recorded yet.</p>
        )}
      </Card>
    );

  return (
    <Card
      title="Root cause"
      actions={
        <div className={s.segment} role="group" aria-label="Root cause state">
          {(['Suspected', 'Confirmed'] as const).map((v) => (
            <button
              key={v}
              type="button"
              className={`t-label-small ${s.segBtn} ${rc.state === v ? s.segOn : ''}`}
              aria-pressed={rc.state === v}
              disabled={!canEdit || rc.state === 'Confirmed' || v === 'Suspected'}
              onClick={() => {
                setError(undefined);
                setConfirming(true);
              }}
            >
              {v}
            </button>
          ))}
        </div>
      }
    >
      <p className="t-body-medium">{rc.text}</p>
      <p className={`t-body-small ${s.muted}`}>
        Recorded by {person(rc.by).short} · {formatTime(rc.at, { year: false })} · {rc.state}
      </p>
      {rc.confirmReason && <p className={`t-body-small ${s.muted}`}>Confirmed because: “{rc.confirmReason}”</p>}
      {rc.state === 'Suspected' && (
        <p className={`t-body-small ${s.muted} ${s.note}`}>
          <Icon name="Info" size={16} /> Changing to Confirmed asks for a reason. Both states stay in Activity.
        </p>
      )}
      <Modal open={confirming} onOpenChange={setConfirming} title="Confirm the root cause?" confirmLabel="Confirm root cause" onConfirm={confirm} loading={saving}>
        <div className={s.form}>
          <p className="t-body-medium">“{rc.text}”</p>
          <Textarea label="What confirms it?" required value={reason} onChange={(e) => setReason(e.target.value)} error={error} rows={3} hint="e.g. the test results or the log that proves it" />
        </div>
      </Modal>
    </Card>
  );
}

/* ── Investigation evidence ── */
function InvestigationFiles({ i, canEdit }: { i: Incident; canEdit: boolean }) {
  const run = useDemo((st) => st.run);
  const [open, setOpen] = useState(false);
  const [files, setFiles] = useState<UploadedFile[]>([]);
  const [error, setError] = useState<string>();
  const [saving, setSaving] = useState(false);
  const list = i.investigation.files;
  const add = async () => {
    if (!files.length) return setError('Choose at least one file');
    setSaving(true);
    const r = await run((d, a, n) => addInvestigationFile(d, a, n, i.ref, files));
    setSaving(false);
    if (!r.ok) return setError(r.code === 'unavailable' ? 'Not added. Your files are still selected. Try again.' : r.message);
    setOpen(false);
    setFiles([]);
    setError(undefined);
    toast({ status: 'success', message: `${files.length === 1 ? 'File' : 'Files'} added to the investigation` });
  };
  return (
    <Card
      title={`Investigation evidence (${list.length})`}
      actions={
        canEdit && (
          <Button variant="secondary" size="sm" onClick={() => setOpen(true)}>
            Add file
          </Button>
        )
      }
    >
      {list.length === 0 ? (
        <p className={`t-body-medium ${s.muted}`}>No investigation files yet. They’re only visible to the investigation team.</p>
      ) : (
        <ul className={s.files}>
          {list.map((f) => (
            <li key={f.name + f.addedAt} className={s.file}>
              <Icon name="File" size={20} />
              <span className={s.fileText}>
                <span className="t-body-medium">{f.name}</span>
                <span className={`t-body-small ${s.muted}`}>
                  {fmtSize(f.size)} · added by {person(f.addedBy).short}, {formatTime(f.addedAt, { year: false })} · restricted
                </span>
              </span>
              <IconButton icon="Download" variant="tertiary" size="sm" label={`Download ${f.name}`} onClick={() => toast({ status: 'info', message: 'Demo: files aren’t stored, so there is nothing to download.' })} />
            </li>
          ))}
        </ul>
      )}
      <Modal open={open} onOpenChange={setOpen} title="Add investigation evidence" confirmLabel="Add file" onConfirm={add} loading={saving}>
        <div className={s.form}>
          <p className={`t-body-small ${s.muted}`}>Only the investigation team can see these files.</p>
          <FileUpload label="Files" hideLabel files={files} onChange={(v) => { setFiles(v); setError(undefined); }} />
          {error && <p className={`t-body-small ${s.error}`}>{error}</p>}
        </div>
      </Modal>
    </Card>
  );
}
