// T10 Administration (read-only with a demo-safe save). Five sections; administrators configure the system but can't
// open incidents or investigation content (IA §4.2, AD-04). Every change is recorded with its reason (AD-05).
import { useTopSearch } from '../../components/shell/TopBarTools';
import { useEffect, useRef, useState } from 'react';
import { NavLink, Navigate, useParams, useSearchParams } from 'react-router-dom';
import { Button, Card, IconButton, Menu, Select, Switch, Table, Td, TextInput, Th, Tr, toast, useInlineFocus } from '../../components/ui';
import { Icon } from '../../components/icon/Icon';
import { cellValue, permissionGroups, roleHeadcount, roleOrder, roleColumn, roleScope, roleTitle, ruleDefs, ruleGroups, ruleText, severityDefinitions, type PermissionRow, type RuleDef } from '../../domain/config';
import { withdrawConfigChange } from '../../domain/lifecycle';
import { person, staff, type Role } from '../../domain/people';
import { formatTime } from '../../domain/time';
import { useDb, useDemo, useNow } from '../../store/demo';
import { useCurrentPerson } from '../../store/session';
import { ChangeDialog, Tag, type Draft } from './ChangeDialog';
import s from './Admin.module.css';

const sections = [
  { path: 'roles', label: 'Roles & permissions', subtitle: (n: number) => `Who can do what, by role. 6 roles · ${n} permissions` },
  { path: 'workflow', label: 'Workflow rules', subtitle: () => 'Timing, escalation and reminders' },
  { path: 'reference', label: 'Reference data', subtitle: () => 'Categories, departments and branches' },
  { path: 'users', label: 'Users', subtitle: () => 'People and their roles' },
  { path: 'history', label: 'Change history', subtitle: () => 'Every configuration change and access event, kept for audit' },
] as const;
const permissionCount = permissionGroups.reduce((n, g) => n + g.rows.length, 0);
const short = (t: string) => formatTime(t, { year: false });

export function AdminPage() {
  const { '*': rest = '' } = useParams();
  const section = sections.find((x) => x.path === rest.split('/')[0]);
  const heading = useRef<HTMLHeadingElement>(null);
  const [editing, setEditing] = useState(false);
  useInlineFocus(editing, 'permissions');
  useEffect(() => heading.current?.focus({ preventScroll: true }), [section?.path]);
  if (!section) return <Navigate to="/admin/roles" replace />;

  return (
    <div className={s.page}>
      <header className={s.head}>
        <div>
          <p className={`t-label-medium ${s.muted}`}>Administration</p>
          <h1 ref={heading} tabIndex={-1} className="t-headline-medium">
            {section.label}
          </h1>
          <p className={`t-body-medium ${s.muted}`}>{section.subtitle(permissionCount)}</p>
        </div>
        {section.path === 'roles' && !editing && (
          <span data-inline-trigger="permissions">
            <Button variant="secondary" icon="Edit" onClick={() => setEditing(true)}>
              Edit permissions
            </Button>
          </span>
        )}
      </header>

      <nav className={s.tabs} aria-label="Administration sections">
        {sections.map((x) => (
          <NavLink key={x.path} to={`/admin/${x.path}`} className={({ isActive }) => `t-label-medium ${s.tab} ${isActive ? s.tabOn : ''}`} onClick={() => setEditing(false)}>
            {x.label}
          </NavLink>
        ))}
      </nav>

      <p className={`t-body-small ${s.boundary}`}>
        <Icon name="Lock" size={16} /> Administrators configure the system but can’t open incidents or investigation content.
      </p>

      {section.path === 'roles' && <Roles editing={editing} setEditing={setEditing} />}
      {section.path === 'workflow' && <Workflow />}
      {section.path === 'reference' && <Reference />}
      {section.path === 'users' && <Users />}
      {section.path === 'history' && <History />}
    </div>
  );
}

/* ── Roles & permissions ───────────────────────────────────────────── */

const NO = 'Not allowed';

/**
 * One permission for one role: a switch (on = allowed in some way) and, when allowed within a scope, the scope
 * beside it. Turning a permission on starts at its narrowest scope; the scope menu widens it.
 */
function PermCell({ name, row, value, base, locked, pending, editable, onChange }: { name: string; row: PermissionRow; value: string; base: string; locked?: boolean; pending: boolean; editable: boolean; onChange: (v: string) => void }) {
  const on = value !== NO;
  const scopes = row.options.filter((o) => o !== NO);
  const scoped = on && value !== 'Allowed';
  const switchOn = () => onChange(base !== NO ? base : scopes[scopes.length - 1]);
  return (
    <span className={s.perm}>
      <span className={s.permRow}>
        <Switch label={name} checked={on} readOnly={!editable && !locked} disabled={locked} onChange={editable ? (v) => (v ? switchOn() : onChange(NO)) : undefined} />
        {locked && (
          <span className={s.lock} role="img" aria-label="Required by the brief; can’t be changed">
            <Icon name="Lock" size={16} />
          </span>
        )}
        {pending && <span className={s.pendingDot} aria-label="A change is waiting for approval" />}
      </span>
      {on && editable && scopes.length > 1 ? (
        <Menu
          label={`${name}: scope`}
          trigger={
            <button type="button" className={`t-body-small ${s.scopeBtn}`} aria-label={`${name}: ${value}. Change scope`}>
              {value === 'Allowed' ? 'All' : value}
              <Icon name="ChevronDown" size={16} />
            </button>
          }
          items={scopes.map((o) => ({ label: `${o === 'Allowed' ? 'All' : o}${o === value ? ' (current)' : ''}`, onSelect: () => onChange(o) }))}
        />
      ) : (
        scoped && <span className={`t-body-small ${s.scope}`}>{value}</span>
      )}
    </span>
  );
}

function Roles({ editing, setEditing }: { editing: boolean; setEditing: (v: boolean) => void }) {
  const db = useDb();
  const [open, setOpen] = useState<Record<string, boolean>>({ Incidents: true, 'Triage & investigation': true });
  const [edits, setEdits] = useState<Record<string, string>>({});
  const [reviewing, setReviewing] = useState(false);
  const pendingKeys = new Set(db.configChanges.filter((c) => c.status === 'Pending approval').map((c) => c.key));
  const rows = permissionGroups.flatMap((g) => g.rows);
  const drafts: (Draft & { role: Role; row: PermissionRow })[] = Object.entries(edits).map(([k, after]) => {
    const [perm, role] = k.split(':') as [string, Role];
    const row = rows.find((r) => r.key === perm)!;
    return { kind: 'Permission', key: `perm:${perm}:${role}`, subject: `${roleTitle[role]} · ${row.label}`, before: cellValue(db.config, row, role), after, role, row };
  });
  const n = drafts.length;
  const cancel = () => {
    setEdits({});
    setEditing(false);
  };
  // Show every group while editing so nothing is changed out of sight.
  const isOpen = (g: string) => editing || !!open[g];

  return (
    <>
      {editing && (
        <div className={s.editBar} role="status" tabIndex={-1} data-inline-form="permissions">
          <span className="t-body-medium-emphasized">Editing · {n === 0 ? 'no changes yet' : `${n} unsaved ${n === 1 ? 'change' : 'changes'}`}</span>
          <span className={`t-body-small ${s.muted}`}>Switch a permission on or off; where it has a scope, choose it beside the switch. Locked ones are required by the brief.</span>
          <span className={s.editActions}>
            <Button variant="tertiary" onClick={cancel}>
              Cancel
            </Button>
            <Button disabled={n === 0} onClick={() => setReviewing(true)}>
              Review {n || ''} {n === 1 ? 'change' : 'changes'}
            </Button>
          </span>
        </div>
      )}
      <ul className={s.legend} aria-label="Legend">
        <li className="t-body-small">
          <Switch checked readOnly /> Allowed
        </li>
        <li className="t-body-small">
          <Switch checked readOnly /> Allowed within the scope written under it
        </li>
        <li className="t-body-small">
          <Switch checked={false} readOnly /> Not allowed
        </li>
        <li className={`t-body-small ${s.muted}`}>
          <Switch checked readOnly disabled />
          <Icon name="Lock" size={16} /> Required by the brief; can’t be changed
        </li>
      </ul>
      <Table caption="Permissions by role" minWidth={980}>
        <thead>
          <tr>
            <Th>Permission</Th>
            {roleOrder.map((r) => (
              <Th key={r} width={128}>
                <span className={s.roleHead}>
                  {roleColumn[r]}
                  <IconButton icon="Info" size="sm" variant="tertiary" label={`${roleTitle[r]}: ${roleScope[r]}`} className={s.infoBtn} />
                </span>
              </Th>
            ))}
          </tr>
        </thead>
        {permissionGroups.map((g) => (
          <tbody key={g.name}>
            <tr className={s.groupRow}>
              <td colSpan={7}>
                <button type="button" className={`t-label-medium ${s.groupToggle}`} aria-expanded={isOpen(g.name)} onClick={() => setOpen({ ...open, [g.name]: !open[g.name] })} disabled={editing}>
                  <Icon name={isOpen(g.name) ? 'ChevronDown' : 'ChevronRight'} size={16} />
                  {g.name}
                  <span className={`t-body-small ${s.muted}`}>
                    {g.rows.length} {g.rows.length === 1 ? 'permission' : 'permissions'}
                    {isOpen(g.name) ? '' : ' · collapsed'}
                  </span>
                </button>
              </td>
            </tr>
            {isOpen(g.name) &&
              g.rows.map((row) => (
                <Tr key={row.key}>
                  <Td>{row.label}</Td>
                  {roleOrder.map((r) => {
                    const cell = row.cells[r];
                    const k = `${row.key}:${r}`;
                    const value = edits[k] ?? cellValue(db.config, row, r);
                    const pending = pendingKeys.has(`perm:${k}`);
                    const base = cellValue(db.config, row, r);
                    const stage = (o: string) => {
                      const next = { ...edits };
                      if (o === base) delete next[k];
                      else next[k] = o;
                      setEdits(next);
                    };
                    return (
                      <Td key={r} type="badge" className={k in edits ? s.cellChanged : undefined}>
                        <PermCell
                          name={`${roleTitle[r]} · ${row.label}`}
                          row={row}
                          value={value}
                          base={base}
                          locked={cell.locked}
                          pending={pending}
                          editable={editing && !cell.locked && !pending}
                          onChange={stage}
                        />
                      </Td>
                    );
                  })}
                </Tr>
              ))}
          </tbody>
        ))}
      </Table>
      {pendingKeys.size > 0 && (
        <p className={`t-body-small ${s.muted}`}>
          <span className={s.pendingDot} aria-hidden="true" /> Waiting for a second administrator. See Change history.
        </p>
      )}
      {reviewing && (
        <ChangeDialog
          title={n === 1 ? 'Confirm a sensitive change' : `Confirm ${n} sensitive changes`}
          changes={drafts}
          affects={
            <ul className={s.plain}>
              {drafts.map((d) => (
                <li key={d.key}>{affectText(d.role, d.row.label, d.after)}</li>
              ))}
            </ul>
          }
          onClose={() => setReviewing(false)}
          onDone={() => {
            setEdits({});
            setEditing(false);
          }}
        />
      )}
    </>
  );
}

function affectText(role: Role, label: string, after: string) {
  const who = roleHeadcount[role].who;
  const verb = label.charAt(0).toLowerCase() + label.slice(1);
  const lead = who.charAt(0).toUpperCase() + who.slice(1);
  if (after === 'Not allowed') return `${lead}. They would no longer be able to ${verb}.`;
  return `${lead}. They could ${verb}${after === 'Allowed' ? '' : ` (${after.toLowerCase()})`}${role === 'deptHead' && label === 'Close incident' ? ' without the risk & compliance team' : ''}.`;
}

/* ── Workflow rules ───────────────────────────────────────────── */

function Workflow() {
  const db = useDb();
  const [edit, setEdit] = useState<RuleDef | null>(null);
  const [defsOpen, setDefsOpen] = useState(false);
  const pending = new Set(db.configChanges.filter((c) => c.status === 'Pending approval').map((c) => c.key));
  const last = (key: string) => [...db.configChanges].reverse().find((c) => c.key === `rule:${key}` && c.status === 'Applied');

  return (
    <>
      <p className={`t-body-small ${s.placeholder}`}>
        <Icon name="Info" size={16} /> All values are fictional placeholders for this prototype, not company policy (O-003).
      </p>
      <div className={s.ruleGrid}>
        {ruleGroups.map((g) => (
          <Card
            key={g.name}
            title={
              <>
                {g.name} <span className={`t-body-small ${s.muted} ${s.titleNote}`}>{g.note}</span>
              </>
            }
          >
            <ul className={s.rules}>
              {ruleDefs
                .filter((d) => d.group === g.name)
                .map((d) => {
                  const changed = last(d.key);
                  return (
                    <li key={d.key} className={s.rule}>
                      <span className="t-body-medium">
                        {d.before} <span className={`t-label-medium ${s.value}`}>{ruleText(d, db.config.rules[d.key])}</span> {d.after}
                        {pending.has(`rule:${d.key}`) && <span className={`t-label-small ${s.pendingTag}`}>Change waiting for approval</span>}
                      </span>
                      <span className={s.ruleTools}>
                        {d.sensitive && (
                          <span className={s.shield} role="img" aria-label="Sensitive: needs a second administrator">
                            <Icon name="Shield" size={16} />
                          </span>
                        )}
                        <IconButton icon="History" size="sm" variant="tertiary" label={changed ? `Last changed ${short(changed.at)} by ${person(changed.by).short}: ${changed.before} → ${changed.after}` : 'Not changed since setup'} />
                        <IconButton icon="Edit" size="sm" variant="secondary" label={`Edit: ${d.before.replace(/:$/, '')}`} disabled={pending.has(`rule:${d.key}`)} onClick={() => setEdit(d)} />
                      </span>
                    </li>
                  );
                })}
              {g.name === 'Escalation' && (
                <li className={s.rule}>
                  <span className="t-body-medium">
                    Escalation destinations: <span className={`t-label-medium ${s.value}`}>Departmental head · Executive management · Board risk committee</span>
                  </span>
                  <span className={s.ruleTools}>
                    <span className={s.shield} role="img" aria-label="Set by the brief (D-032); can’t be changed here">
                      <Icon name="Lock" size={16} />
                    </span>
                  </span>
                </li>
              )}
            </ul>
          </Card>
        ))}
        <Card
          title={
            <>
              Severity definitions <span className={`t-body-small ${s.muted} ${s.titleNote}`}>4 levels{defsOpen ? '' : ' · collapsed'}</span>
            </>
          }
          actions={<IconButton icon={defsOpen ? 'ChevronUp' : 'ChevronDown'} size="sm" variant="secondary" label={defsOpen ? 'Collapse severity definitions' : 'Expand severity definitions'} aria-expanded={defsOpen} onClick={() => setDefsOpen(!defsOpen)} />}
        >
          {defsOpen ? (
            <dl className={s.defs}>
              {severityDefinitions.map((d) => (
                <div key={d.level}>
                  <dt className="t-label-medium">{d.level}</dt>
                  <dd className="t-body-small">
                    {d.text} <span className={s.muted}>Example: {d.example}</span>
                  </dd>
                </div>
              ))}
            </dl>
          ) : (
            <p className={`t-body-small ${s.muted}`}>Critical · High · Medium · Low, each with a placeholder definition and example.</p>
          )}
        </Card>
      </div>
      {edit && <RuleDialog def={edit} onClose={() => setEdit(null)} />}
    </>
  );
}

function RuleDialog({ def, onClose }: { def: RuleDef; onClose: () => void }) {
  const db = useDb();
  const current = db.config.rules[def.key];
  const [value, setValue] = useState(current);
  const valid = () => {
    if (def.unit === 'severity') return value === current ? 'Choose a different severity' : undefined;
    const n = Number(value);
    if (!value.trim() || !Number.isInteger(n) || n < 1) return 'Enter a whole number, 1 or more';
    if (n > 60) return 'Enter 60 or less';
    if (String(n) === current) return 'Enter a different value';
    return undefined;
  };
  const before = ruleText(def, current);
  const after = def.unit === 'severity' || !/^\d+$/.test(value) ? value : ruleText(def, String(Number(value)));
  return (
    <ChangeDialog
      title="Edit rule"
      changes={[{ kind: 'Rule', key: `rule:${def.key}`, subject: def.before.replace(/:$/, ''), before, after }]}
      validate={valid}
      editor={
        <div className={s.ruleEditor}>
          <p className="t-body-medium">
            {def.before} <strong>{after}</strong> {def.after}
          </p>
          {def.unit === 'severity' ? (
            <Select label="Severity" value={value} onChange={(v) => setValue(v)} options={['Critical', 'High'].map((v) => ({ value: v, label: v === 'High' ? 'High or Critical' : v }))} />
          ) : (
            <TextInput label={`Value (${def.unit})`} inputMode="numeric" value={value} onChange={(e) => setValue(e.target.value.replace(/[^\d]/g, ''))} hint={`Now: ${before}`} />
          )}
        </div>
      }
      onClose={onClose}
    />
  );
}

/* ── Reference data ───────────────────────────────────────────── */

function Reference() {
  const db = useDb();
  const [adding, setAdding] = useState<null | 'categories' | 'departments' | 'branches'>(null);
  const lists = [
    { key: 'categories' as const, title: 'Categories', one: 'category', items: db.config.reference.categories },
    { key: 'departments' as const, title: 'Departments', one: 'department', items: db.config.reference.departments },
    { key: 'branches' as const, title: 'Branches', one: 'branch', items: db.config.reference.branches },
  ];
  return (
    <div className={s.refGrid}>
      {lists.map((l) => (
        <Card
          key={l.key}
          title={
            <>
              {l.title} <span className={`t-body-small ${s.muted} ${s.titleNote}`}>{l.items.length}</span>
            </>
          }
          actions={
            <Button size="sm" variant="secondary" icon="Plus" onClick={() => setAdding(l.key)}>
              Add {l.one}
            </Button>
          }
        >
          <ul className={s.refList}>
            {l.items.map((x) => (
              <li key={x} className="t-body-medium">
                {x}
              </li>
            ))}
          </ul>
        </Card>
      ))}
      {adding && <AddReference list={adding} one={lists.find((l) => l.key === adding)!.one} existing={lists.find((l) => l.key === adding)!.items} onClose={() => setAdding(null)} />}
    </div>
  );
}

function AddReference({ list, one, existing, onClose }: { list: 'categories' | 'departments' | 'branches'; one: string; existing: string[]; onClose: () => void }) {
  const [name, setName] = useState('');
  return (
    <ChangeDialog
      title={`Add ${one}`}
      changes={[{ kind: 'Reference data', key: `ref:${list}`, subject: `Added ${one} “${name.trim()}”`, before: '—', after: name.trim() }]}
      validate={() => (!name.trim() ? `Enter the ${one} name` : existing.some((x) => x.toLowerCase() === name.trim().toLowerCase()) ? `${name.trim()} is already in the list` : undefined)}
      editor={<TextInput label={`${one.charAt(0).toUpperCase()}${one.slice(1)} name`} required value={name} onChange={(e) => setName(e.target.value)} hint="It appears in forms and filters from today. Existing records don’t change." />}
      onClose={onClose}
    />
  );
}

/* ── Users ───────────────────────────────────────────── */

function Users() {
  const db = useDb();
  const [params] = useSearchParams();
  const [q, setQ] = useState(() => params.get('q') ?? '');
  useTopSearch(setQ);
  const [changing, setChanging] = useState<string | null>(null);
  const pending = new Set(db.configChanges.filter((c) => c.status === 'Pending approval').map((c) => c.key));
  const list = staff.filter((p) => [p.name, p.roleLabel, p.department, p.branch ?? ''].some((x) => x.toLowerCase().includes(q.trim().toLowerCase())));
  return (
    <>
      <div className={s.usersBar}>
        <TextInput label="Search people" type="search" placeholder="Name, role, department or branch" value={q} onChange={(e) => setQ(e.target.value)} className={s.search} />
        <p className={`t-body-small ${s.muted}`}>People come from the staff directory. Roles are assigned here. Showing {list.length} of {staff.length} (the full directory has 500+).</p>
      </div>
      <Table caption="People and roles" minWidth={760}>
        <thead>
          <tr>
            <Th>Name</Th>
            <Th width={240}>Role</Th>
            <Th width={160}>Department</Th>
            <Th width={120}>Branch</Th>
            <Th width={56}>
              <span className="sr-only">Actions</span>
            </Th>
          </tr>
        </thead>
        <tbody>
          {list.map((p) => (
            <Tr key={p.id}>
              <Td type="emphasis">{p.name}</Td>
              <Td>
                {db.config.roles[p.id] ?? p.roleLabel}
                {pending.has(`role:${p.id}`) && <span className={`t-label-small ${s.pendingTag}`}>Change waiting</span>}
              </Td>
              <Td>{p.department}</Td>
              <Td>{p.branch ?? 'Head office'}</Td>
              <Td type="badge">
                <Menu
                  label={`Options for ${p.name}`}
                  trigger={<IconButton icon="More" size="sm" variant="tertiary" label={`Options for ${p.name}`} />}
                  items={
                    pending.has(`role:${p.id}`)
                      ? [{ note: 'A role change is waiting for approval. See Change history.' }]
                      : [{ label: 'Change role', onSelect: () => setChanging(p.id) }, { note: 'Sign-in and contact details come from the staff directory.' }]
                  }
                />
              </Td>
            </Tr>
          ))}
        </tbody>
      </Table>
      {changing && <RoleDialog id={changing} onClose={() => setChanging(null)} />}
    </>
  );
}

function RoleDialog({ id, onClose }: { id: string; onClose: () => void }) {
  const db = useDb();
  const p = person(id);
  const current = db.config.roles[id] ?? p.roleLabel;
  const [role, setRole] = useState('');
  const after = role ? roleTitle[role as Role] : '';
  return (
    <ChangeDialog
      title={`Change role · ${p.name}`}
      changes={[{ kind: 'User role', key: `role:${id}`, subject: p.name, before: current, after }]}
      validate={() => (!role ? 'Choose a role' : after === current ? 'Choose a different role' : undefined)}
      editor={
        <Select
          label="New role"
          required
          value={role}
          onChange={(v) => setRole(v)}
          placeholder="Choose a role"
          options={roleOrder.map((r) => ({ value: r, label: roleTitle[r] }))}
          hint={`Now: ${current}. ${role ? roleScope[role as Role] : ''}`}
        />
      }
      onClose={onClose}
    />
  );
}

/* ── Change history ───────────────────────────────────────────── */

function History() {
  const db = useDb();
  const now = useNow();
  const me = useCurrentPerson();
  const run = useDemo((st) => st.run);
  const [view, setView] = useState<'changes' | 'access'>('changes');
  const changes = [...db.configChanges].sort((a, b) => Number(b.status === 'Pending approval') - Number(a.status === 'Pending approval') || b.at.localeCompare(a.at));
  const access = db.audit.filter((e) => e.type === 'access.denied').sort((a, b) => b.at.localeCompare(a.at));
  const exportCsv = () => {
    const esc = (v: string) => `"${v.replace(/"/g, '""')}"`;
    const head = ['When', 'Changed by', 'Change', 'Before', 'After', 'Reason', 'Status', 'Approver'];
    const lines = changes.map((c) => [c.at.replace('T', ' '), person(c.by).name, `${c.kind} · ${c.subject}`, c.before, c.after, c.reason, c.status, c.approverId ? person(c.approverId).name : ''].map(esc).join(','));
    const url = URL.createObjectURL(new Blob([[head.map(esc).join(','), ...lines].join('\r\n')], { type: 'text/csv;charset=utf-8' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = `change-history-${now.slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    toast({ status: 'success', message: `Exported ${changes.length} changes to CSV.` });
  };
  const withdraw = async (id: string) => {
    const r = await run((d, a, n) => withdrawConfigChange(d, a, n, id));
    toast(r.ok ? { status: 'success', message: 'Change withdrawn. Nothing was changed.' } : { status: 'error', message: r.code === 'unavailable' ? 'Not withdrawn yet. Select Withdraw again.' : r.message });
  };
  return (
    <>
      <div className={s.historyBar}>
        <div className={s.segmented} role="tablist" aria-label="Change history views">
          <button type="button" role="tab" aria-selected={view === 'changes'} className={`t-label-medium ${s.segment}`} onClick={() => setView('changes')}>
            Configuration changes <span className={s.count}>{changes.length}</span>
          </button>
          <button type="button" role="tab" aria-selected={view === 'access'} className={`t-label-medium ${s.segment}`} onClick={() => setView('access')}>
            Access events <span className={s.count}>{access.length}</span>
          </button>
        </div>
        {view === 'changes' && (
          <Button variant="secondary" size="sm" icon="Download" onClick={exportCsv}>
            Export CSV
          </Button>
        )}
      </div>
      {view === 'changes' ? (
        <Table caption="Configuration changes" minWidth={1040}>
          <thead>
            <tr>
              <Th width={110}>When</Th>
              <Th width={110}>Changed by</Th>
              <Th>Change</Th>
              <Th width={240}>Before → after</Th>
              <Th width={190}>Reason</Th>
              <Th width={150}>Status</Th>
              <Th width={100}>Approver</Th>
            </tr>
          </thead>
          <tbody>
            {changes.map((c) => (
              <Tr key={c.id}>
                <Td>{short(c.at)}</Td>
                <Td>{person(c.by).short}</Td>
                <Td>
                  <span className={s.muted}>{c.kind} · </span>
                  {c.subject}
                </Td>
                <Td type="badge">
                  <span className={s.beforeAfter}>
                    <Tag value={c.before} /> → <Tag value={c.after} />
                  </span>
                </Td>
                <Td>{c.reason}</Td>
                <Td type="badge">
                  <span className={s.statusCell}>
                    <span className={`t-label-small ${c.status === 'Pending approval' ? s.statusPending : c.status === 'Applied' ? s.statusApplied : s.statusWithdrawn}`}>{c.status}</span>
                    {c.status === 'Pending approval' && c.by === me.id && (
                      <button type="button" className={`t-label-small ${s.linkBtn}`} onClick={() => withdraw(c.id)}>
                        Withdraw
                      </button>
                    )}
                  </span>
                </Td>
                <Td>{c.approverId ? person(c.approverId).short : '—'}</Td>
              </Tr>
            ))}
          </tbody>
        </Table>
      ) : (
        <>
          <p className={`t-body-small ${s.muted}`}>Denied attempts to open restricted records (TC06). The log records the attempt, never the content.</p>
          {access.length === 0 ? (
            <Card>
              <p className={`t-body-medium ${s.muted}`}>No access events yet. One is recorded when someone opens a link to a record they can’t see.</p>
            </Card>
          ) : (
            <Table caption="Access events" minWidth={720}>
              <thead>
                <tr>
                  <Th width={120}>When</Th>
                  <Th width={170}>Who</Th>
                  <Th width={200}>Role</Th>
                  <Th>Event</Th>
                </tr>
              </thead>
              <tbody>
                {access.map((e) => (
                  <Tr key={e.id}>
                    <Td>{short(e.at)}</Td>
                    <Td>{person(e.actorId).name}</Td>
                    <Td>{e.role}</Td>
                    <Td>
                      access.denied · {e.ref ? `${e.ref} investigation` : 'restricted page'}
                    </Td>
                  </Tr>
                ))}
              </tbody>
            </Table>
          )}
        </>
      )}
    </>
  );
}
