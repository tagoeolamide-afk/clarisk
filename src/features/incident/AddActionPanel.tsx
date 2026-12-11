// Add action (J3 / TC03): built in code only (plan §5). Owner, reviewer and due date are required;
// the reviewer can never be the owner (D-018). Creating the first action moves the incident to Remediation.
import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Alert, Button, DatePicker, IconButton, Panel, Select, TextInput, Textarea, toast } from '../../components/ui';
import { createAction } from '../../domain/lifecycle';
import { person, staff } from '../../domain/people';
import { addDays } from '../../domain/time';
import type { Incident } from '../../domain/types';
import { action0042 } from '../../data/story';
import { useDemo, useNow } from '../../store/demo';
import { useCurrentPerson } from '../../store/session';
import s from './Investigation.module.css';

type Form = { title: string; description: string; criteria: string[]; ownerId: string; reviewerId: string; dueDate: string };

const owners = staff.filter((p) => p.role === 'actionOwner' || p.role === 'deptHead' || p.role === 'riskOfficer');
/** The incident's department first, labelled "Same department"; everyone else below (D-174). */
const ownerOptions = (department: string) => {
  const same = owners.filter((p) => p.department === department);
  const rest = owners.filter((p) => p.department !== department);
  return [
    ...same.map((p) => ({ value: p.id, label: label(p.id), group: `Same department · ${department}` })),
    ...rest.map((p) => ({ value: p.id, label: label(p.id), group: 'Other departments' })),
  ];
};
const reviewers = staff.filter((p) => p.role === 'riskOfficer' || p.role === 'deptHead');
const label = (id: string) => {
  const p = person(id);
  return `${p.name} · ${p.role === 'deptHead' ? p.roleLabel : p.department}`;
};

export function AddActionPanel({ i, open, onClose }: { i: Incident; open: boolean; onClose: () => void }) {
  const run = useDemo((st) => st.run);
  const now = useNow();
  const me = useCurrentPerson();
  const navigate = useNavigate();
  const blank = (): Form => ({ title: '', description: '', criteria: [''], ownerId: '', reviewerId: i.investigatorId ?? me.id, dueDate: '' });
  const [f, setF] = useState<Form>(blank);
  const [errors, setErrors] = useState<Partial<Record<keyof Form | 'form', string>>>({});
  const [saving, setSaving] = useState(false);
  const today = now.slice(0, 10);

  useEffect(() => {
    if (open) {
      setF(blank());
      setErrors({});
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const set = <K extends keyof Form>(k: K, v: Form[K]) => {
    setF((x) => ({ ...x, [k]: v }));
    setErrors((e) => ({ ...e, [k]: undefined, form: undefined }));
  };
  const fillExample = () => {
    setF({ ...action0042, criteria: [...action0042.evidenceRequired], dueDate: action0042.dueDate < today ? addDays(today, 7) : action0042.dueDate });
    setErrors({});
  };

  const submit = async () => {
    const e: typeof errors = {};
    if (!f.title.trim()) e.title = 'Say what needs to be done';
    if (!f.ownerId) e.ownerId = 'Choose an owner';
    if (!f.reviewerId) e.reviewerId = 'Choose a reviewer';
    else if (f.reviewerId === f.ownerId) e.reviewerId = 'The owner can’t review their own action. Choose someone else.';
    if (!f.dueDate) e.dueDate = 'Choose a due date';
    setErrors(e);
    if (Object.keys(e).length) return;
    setSaving(true);
    const r = await run((d, a, n) =>
      createAction(d, a, n, i.ref, {
        title: f.title,
        description: f.description,
        evidenceRequired: f.criteria.map((c) => c.trim()).filter(Boolean),
        ownerId: f.ownerId,
        reviewerId: f.reviewerId,
        dueDate: f.dueDate,
      }),
    );
    setSaving(false);
    if (!r.ok) {
      setErrors({ form: r.code === 'unavailable' ? 'Not created yet. Everything you entered is kept. Try again.' : r.message });
      return;
    }
    const id = r.events.find((x) => x.type === 'action.created')?.actionId;
    onClose();
    toast({
      status: 'success',
      message: `${id} created. ${person(f.ownerId).name} is notified.`,
      action: id ? { label: 'Open', onClick: () => navigate(`/actions/${id}`) } : undefined,
    });
  };

  return (
    <Panel
      open={open}
      onOpenChange={(o) => !o && onClose()}
      width={520}
      title={`Add action · ${i.ref}`}
      subtitle={`${i.title} · ${i.status}`}
      footer={
        <div className={s.footer}>
          <p className={`t-body-small ${s.muted}`}>The owner is notified and the action appears in their tasks.{i.status === 'Under investigation' ? ' The incident moves to Remediation.' : ''}</p>
          <div className={s.footerButtons}>
            <Button variant="secondary" onClick={onClose} disabled={saving}>
              Cancel
            </Button>
            <Button onClick={submit} loading={saving}>
              Create action
            </Button>
          </div>
        </div>
      }
    >
      <div className={s.form}>
        {i.ref === 'INC-0042' && !f.title && (
          <div className={s.demoFill}>
            <span className="t-label-small-emphasized">DEMO</span>
            <button type="button" className="t-label-medium" onClick={fillExample}>
              Fill in ACT-0042-1 from the story
            </button>
          </div>
        )}
        {errors.form && <Alert status="error" compact title={errors.form} />}
        {i.investigation.rootCause && (
          <p className={`t-body-small ${s.muted}`}>
            Root cause ({i.investigation.rootCause.state}): {i.investigation.rootCause.text}
          </p>
        )}
        <TextInput label="What needs to be done" required value={f.title} onChange={(e) => set('title', e.target.value)} error={errors.title} maxLength={200} />
        <Textarea label="Details for the owner" optional value={f.description} onChange={(e) => set('description', e.target.value)} rows={3} />
        <fieldset className={s.criteria}>
          <legend className="t-body-medium-emphasized">
            Evidence required <span className={`t-body-small ${s.muted}`}>(optional)</span>
          </legend>
          <p className={`t-body-small ${s.muted}`}>The reviewer marks each item Met or Not met.</p>
          {f.criteria.map((c, k) => (
            <div key={k} className={s.criterion}>
              <TextInput
                label={`Evidence item ${k + 1}`}
                value={c}
                onChange={(e) =>
                  set(
                    'criteria',
                    f.criteria.map((x, j) => (j === k ? e.target.value : x)),
                  )
                }
              />
              <IconButton icon="Close" variant="tertiary" label={`Remove evidence item ${k + 1}`} disabled={f.criteria.length === 1} onClick={() => set('criteria', f.criteria.filter((_, j) => j !== k))} />
            </div>
          ))}
          {f.criteria.length < 6 && (
            <div>
              <Button variant="tertiary" size="sm" icon="Plus" onClick={() => set('criteria', [...f.criteria, ''])}>
                Add evidence item
              </Button>
            </div>
          )}
        </fieldset>
        <Select
          label="Owner"
          required
          placeholder="Choose an owner"
          hint={`People in ${i.department}, where the incident happened, are listed first.`}
          value={f.ownerId}
          onChange={(v) => set('ownerId', v)}
          error={errors.ownerId}
          options={ownerOptions(i.department)}
        />
        <Select
          label="Reviewer"
          required
          hint="Checks the evidence and approves the action."
          value={f.reviewerId}
          onChange={(v) => set('reviewerId', v)}
          error={errors.reviewerId}
          options={reviewers.map((p) => ({ value: p.id, label: `${label(p.id)}${p.id === me.id ? ' (you)' : ''}` }))}
        />
        <DatePicker label="Due date" required value={f.dueDate} onChange={(v) => set('dueDate', v)} min={today} today={today} error={errors.dueDate} />
      </div>
    </Panel>
  );
}
