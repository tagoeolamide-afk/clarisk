// P1 check: every component and variant, labelled with its Figma name, so code and the Design System page
// can be compared side by side. Interactive: everything here works (focus, keyboard, open, close, upload).
import { useState, type ReactNode } from 'react';
import {
  DatePicker,
  TimePicker,
  AISuggestion,
  Alert,
  Avatar,
  Breadcrumb,
  Button,
  ButtonWithBadge,
  Card,
  Checkbox,
  CountBadge,
  EmptyState,
  FileUpload,
  FilterChip,
  Flag,
  IconButton,
  KeyFigure,
  Menu,
  Modal,
  Pagination,
  Panel,
  RadioGroup,
  Select,
  SeverityBadge,
  Skeleton,
  Spinner,
  StatusPill,
  Table,
  Tabs,
  Td,
  TextInput,
  TextLink,
  Textarea,
  Th,
  Toggle,
  Switch,
  Tooltip,
  Tr,
  toast,
  type ActionStatus,
  type FlagKind,
  type IncidentStatus,
  type SortDir,
  type UploadedFile,
} from '../../components/ui';
import s from './ComponentsPage.module.css';

function Spec({ name, children, note }: { name: string; children: ReactNode; note?: string }) {
  return (
    <section className={s.spec}>
      <header className={s.specHead}>
        <h2 className="t-title-medium">{name}</h2>
        {note && <p className={`t-body-small ${s.sub}`}>{note}</p>}
      </header>
      <div className={s.specBody}>{children}</div>
    </section>
  );
}

const Row = ({ children, label }: { children: ReactNode; label?: string }) => (
  <div className={s.rowWrap}>
    {label && <span className={`t-utility-overline ${s.sub}`}>{label}</span>}
    <div className={s.row}>{children}</div>
  </div>
);

const incidentStatuses: IncidentStatus[] = ['Draft', 'Reported', 'In triage', 'Under investigation', 'Remediation', 'Pending closure', 'Closed'];
const actionStatuses: ActionStatus[] = ['Not started', 'In progress', 'Evidence submitted', 'Changes requested', 'Approved'];
const flags: [FlagKind, string?][] = [['Overdue', 'Overdue 8 days'], ['Waiting long', 'Waiting 6 days'], ['Escalated'], ['Replied'], ['Recurring', 'Recurring · 3rd'], ['Own work'], ['None']];

const rows = [
  { ref: 'INC-0042', title: 'Payment processing failure', branch: 'Branch 04', sev: 'High' as const, status: 'Under investigation' as const, days: 8 },
  { ref: 'INC-0041', title: 'Card skimmer found on ATM', branch: 'Branch 11', sev: 'Critical' as const, status: 'In triage' as const, days: 2 },
  { ref: 'INC-0036', title: 'Branch alarm fault', branch: 'Branch 07', sev: 'Medium' as const, status: 'Remediation' as const, days: 15 },
  { ref: 'INC-0035', title: 'Customer complaint escalated', branch: 'Head office', sev: 'Low' as const, status: 'Closed' as const, days: 21 },
];

export function ComponentsPage() {
  const [category, setCategory] = useState('');
  const [day, setDay] = useState('2026-12-02');
  const [time, setTime] = useState('10:15');
  const [where, setWhere] = useState('');
  const [what, setWhat] = useState('A customer reported a card being retained by the ATM after a failed withdrawal.');
  const [money, setMoney] = useState('no');
  const [type, setType] = useState('operational');
  const [checks, setChecks] = useState({ customers: true, data: false });
  const [notify, setNotify] = useState(true);
  const [files, setFiles] = useState<UploadedFile[]>([{ name: 'atm-skimmer-photo.jpg', size: 2.1 * 1024 * 1024 }]);
  const [branchApplied, setBranchApplied] = useState(false);
  const [sort, setSort] = useState<SortDir>('descending');
  const [selected, setSelected] = useState('INC-0042');
  const [page, setPage] = useState(1);
  const [tab, setTab] = useState('overview');
  const [ai, setAi] = useState<'suggested' | 'accepted' | 'rejected'>('suggested');
  const [modal, setModal] = useState<'none' | 'default' | 'destructive'>('none');
  const [panel, setPanel] = useState(false);
  const [busy, setBusy] = useState(false);

  const sorted = [...rows].sort((a, b) => (sort === 'ascending' ? a.days - b.days : sort === 'descending' ? b.days - a.days : 0));
  const submit = () => {
    setBusy(true);
    window.setTimeout(() => {
      setBusy(false);
      toast({ status: 'success', message: 'Report INC-0042 submitted' });
    }, 1200);
  };

  return (
    <div className={s.page}>
      <header className={s.intro}>
        <Breadcrumb items={[{ label: 'Design reference', to: '/dev/tokens' }, { label: 'Components' }]} />
        <h1 className="t-headline-medium">Components</h1>
        <p className={`t-body-medium ${s.sub}`}>
          Every component from the Figma Design System page, built from the same tokens. Section titles use the Figma component names. All controls work
          with mouse, touch and keyboard. Sample data only.
        </p>
      </header>

      <Spec name="Button" note="4 types × 2 sizes. Hover, pressed, focus and disabled are live states: hover, click or Tab to see them.">
        {(['md', 'sm'] as const).map((size) => (
          <Row key={size} label={size === 'md' ? 'md · 40 px' : 'sm · 32 px'}>
            <Button size={size}>Submit report</Button>
            <Button size={size} variant="secondary">
              Save draft
            </Button>
            <Button size={size} variant="tertiary">
              Cancel
            </Button>
            <Button size={size} variant="destructive">
              Reject report
            </Button>
            <Button size={size} icon="Plus" variant="secondary">
              Add action
            </Button>
            <Button size={size} disabled>
              Disabled
            </Button>
          </Row>
        ))}
        <Row label="Loading · blocks a second click">
          <Button loading={busy} onClick={submit}>
            {busy ? 'Submitting…' : 'Submit report'}
          </Button>
        </Row>
      </Spec>

      <Spec name="Icon button · Link · Button with badge · Tooltip">
        <Row label="Icon button">
          <IconButton icon="More" label="More actions" variant="secondary" />
          <IconButton icon="Filter" label="Filter" variant="secondary" size="sm" />
          <IconButton icon="Download" label="Download" />
          <IconButton icon="Close" label="Close" size="sm" />
          <IconButton icon="Edit" label="Edit" disabled />
        </Row>
        <Row label="Link">
          <TextLink to="/dev/components">View incident</TextLink>
          <TextLink href="https://www.w3.org/WAI/standards-guidelines/wcag/" external>
            WCAG 2.2
          </TextLink>
        </Row>
        <Row label="Button with badge">
          <ButtonWithBadge count={5} onClick={() => toast({ status: 'info', message: '5 outstanding actions' })}>
            View outstanding actions
          </ButtonWithBadge>
          <ButtonWithBadge count={0}>View outstanding actions</ButtonWithBadge>
        </Row>
        <Row label="Tooltip">
          <Tooltip content="More actions">
            <IconButton icon="More" label="More actions" variant="secondary" />
          </Tooltip>
          <Tooltip content="Export as CSV" side="bottom">
            <Button variant="secondary" size="sm" icon="Download">
              Export
            </Button>
          </Tooltip>
        </Row>
      </Spec>

      <Spec name="Status pill" note="Tinted by workflow group (D-145): grey not started, blue open, amber in progress, green done.">
        <Row label="Incident">
          {incidentStatuses.map((st) => (
            <StatusPill key={st} status={st} />
          ))}
        </Row>
        <Row label="Action">
          {actionStatuses.map((st) => (
            <StatusPill key={st} status={st} />
          ))}
        </Row>
      </Spec>

      <Spec name="Severity badge · Flag · Count badge · Avatar">
        <Row label="Severity · md">
          {(['Low', 'Medium', 'High', 'Critical'] as const).map((v) => (
            <SeverityBadge key={v} severity={v} />
          ))}
        </Row>
        <Row label="Severity · sm">
          {(['Low', 'Medium', 'High', 'Critical'] as const).map((v) => (
            <SeverityBadge key={v} severity={v} size="sm" />
          ))}
        </Row>
        <Row label="Flag">
          {flags.map(([f, l]) => (
            <Flag key={f} flag={f} label={l} />
          ))}
        </Row>
        <Row label="Count badge · Avatar">
          <CountBadge count={5} />
          <CountBadge count={12} tone="neutral" />
          <CountBadge count={3} tone="brand" />
          <Avatar initials="GE" />
          <Avatar initials="AB" tone="brand" />
          <Avatar initials="DM" size="sm" />
        </Row>
      </Spec>

      <Spec name="Date picker · Time picker" note="Our own pickers, not the browser's. Type the value or pick it. The calendar works with arrow keys, Page Up and Page Down; later dates than allowed can't be chosen. Times come in 15-minute steps, but any time can be typed.">
        <div className={s.grid2}>
          <DatePicker label="Date it happened" required hint="Defaults to today" value={day} max="2026-12-10" today="2026-12-10" onChange={setDay} />
          <TimePicker label="Time" optional hint="Roughly is fine" value={time} onChange={setTime} />
          <DatePicker label="Date it happened" required error="The date it happened can’t be in the future" value="" today="2026-12-10" onChange={() => {}} />
          <TimePicker label="Time" optional value="" onChange={() => {}} />
        </div>
      </Spec>

      <Spec name="Text input · Select · Textarea" note="Errors appear above the field and are read out with it. Required fields are marked * and announced.">
        <div className={s.grid2}>
          <TextInput label="Where did it happen?" required hint="Branch, department or system" value={where} onChange={(e) => setWhere(e.target.value)} />
          <TextInput label="Where did it happen?" required hint="Branch, department or system" error="Enter where the incident happened" value="" onChange={() => {}} />
          <TextInput label="Search" type="search" placeholder="Search incidents" />
          <Select
            label="Category"
            required
            hint="Your best guess; the risk team can change it"
            placeholder="Select a category"
            value={category}
            onChange={(v) => setCategory(v)}
            options={[
              { value: 'operational', label: 'Operational' },
              { value: 'fraud', label: 'Fraud' },
              { value: 'it', label: 'IT and systems' },
              { value: 'customer', label: 'Customer complaint' },
            ]}
          />
          <TextInput label="Reference" disabled value="INC-0042" onChange={() => {}} />
        </div>
        <Textarea label="What happened?" required hint="Describe what you saw, when, and who was involved." value={what} onChange={(e) => setWhat(e.target.value)} />
      </Spec>

      <Spec name="Radio · Choice card · Checkbox · Toggle" note="Arrow keys move within a radio group. Choice cards stack on mobile (D-151).">
        <RadioGroup
          legend="Was money lost?"
          required
          value={money}
          onChange={setMoney}
          options={[
            { value: 'yes', label: 'Yes, money was lost' },
            { value: 'no', label: 'No' },
            { value: 'unsure', label: 'Not sure' },
          ]}
        />
        <RadioGroup
          legend="What kind of incident is it?"
          required
          cards
          columns={2}
          value={type}
          onChange={setType}
          options={[
            { value: 'operational', label: 'Operational', example: 'System outages, processing errors, failed transactions' },
            { value: 'fraud', label: 'Fraud', example: 'Skimming, impersonation, suspicious transfers' },
            { value: 'security', label: 'Security or data', example: 'Lost device, data sent to the wrong person' },
            { value: 'customer', label: 'Customer complaint', example: 'Service failure a customer has raised' },
          ]}
        />
        <Row label="Checkbox">
          <Checkbox label="Customers were affected" checked={checks.customers} onChange={(v) => setChecks({ ...checks, customers: v })} />
          <Checkbox label="Customer data was involved" checked={checks.data} onChange={(v) => setChecks({ ...checks, data: v })} />
          <Checkbox label="Select all" checked={false} mixed={checks.customers !== checks.data} onChange={(v) => setChecks({ customers: v, data: v })} />
          <Checkbox label="Disabled" checked={false} disabled onChange={() => {}} />
        </Row>
        <Row label="Toggle">
          <Toggle label="Email me when an action is assigned to me" checked={notify} onChange={setNotify} />
        </Row>
        <Row label="Switch (table)">
          <Switch label="Demo switch" checked={notify} onChange={setNotify} />
          <Switch label="Read-only on" checked readOnly />
          <Switch label="Read-only off" checked={false} readOnly />
          <Switch label="Locked" checked readOnly disabled />
        </Row>
      </Spec>

      <Spec name="File upload · Filter chip" note="Try a file over 10 MB or a .mov: it is refused with a reason, other files still attach.">
        <FileUpload files={files} onChange={setFiles} />
        <Row label="Filter chip">
          <FilterChip label="Branch" value={branchApplied ? 'Branch 04' : undefined} onClick={() => setBranchApplied(!branchApplied)} />
          <FilterChip label="Severity" />
          <FilterChip label="Status" />
        </Row>
      </Spec>

      <Spec name="Alert · Toast">
        <Alert status="info" title="Data is up to date as of 10:05">
          The dashboard refreshes every 15 minutes.
        </Alert>
        <Alert status="success" title="Report submitted">
          Your reference is INC-0042. You can follow its progress in My reports.
        </Alert>
        <Alert status="warning" title="3 actions are due this week">
          Owners have been reminded by email.
        </Alert>
        <Alert status="error" title="Two answers need your attention">
          Fix the fields marked below, then submit again.
        </Alert>
        <Alert status="info" compact title="Triage and closure are done by the risk team" />
        <Row label="Toast">
          <Button variant="secondary" size="sm" onClick={() => toast({ status: 'success', message: 'Update requested from Grace Eze', action: { label: 'Undo', onClick: () => toast({ status: 'info', message: 'Request withdrawn' }) } })}>
            Show success toast
          </Button>
          <Button variant="secondary" size="sm" onClick={() => toast({ status: 'error', message: 'Not saved. Nothing you entered is lost. Try again.' })}>
            Show error toast
          </Button>
        </Row>
      </Spec>

      <Spec name="Table header cell · Table cell · Pagination" note="Vertical gridlines on every table (D-086). Sort by Age; click a row to select it.">
        <Table caption="Sample incident register" minWidth={720}>
          <thead>
            <tr>
              <Th width={120}>Reference</Th>
              <Th>Title</Th>
              <Th>Branch</Th>
              <Th>Severity</Th>
              <Th>Status</Th>
              <Th align="right" sort={sort} onSort={() => setSort(sort === 'descending' ? 'ascending' : sort === 'ascending' ? 'none' : 'descending')}>
                Age (days)
              </Th>
            </tr>
          </thead>
          <tbody>
            {sorted.map((r) => (
              <Tr key={r.ref} selected={selected === r.ref} onClick={() => setSelected(r.ref)}>
                <Td type="link">
                  <TextLink to="/dev/components">{r.ref}</TextLink>
                </Td>
                <Td type="emphasis">{r.title}</Td>
                <Td type="secondary">{r.branch}</Td>
                <Td type="badge">
                  <SeverityBadge severity={r.sev} size="sm" />
                </Td>
                <Td type="badge">
                  <StatusPill status={r.status} />
                </Td>
                <Td type="number">{r.days}</Td>
              </Tr>
            ))}
          </tbody>
        </Table>
        <Pagination page={page} pageSize={25} total={150} onPage={setPage} />
      </Spec>

      <Spec name="Tab · Card · Key figure">
        <Tabs
          label="Incident sections"
          value={tab}
          onValueChange={setTab}
          tabs={[
            { value: 'overview', label: 'Overview', content: <p className="t-body-medium">Summary, the reporter's account and evidence.</p> },
            { value: 'investigation', label: 'Investigation', content: <p className="t-body-medium">Findings and root cause.</p> },
            { value: 'actions', label: 'Actions', count: 3, content: <p className="t-body-medium">Three corrective actions.</p> },
            { value: 'activity', label: 'Activity', count: 12, content: <p className="t-body-medium">The full audit trail.</p> },
          ]}
        />
        <div className={s.grid3}>
          <KeyFigure label="Open incidents" value={40} context="of 150 this half-year" to="/dev/components" />
          <KeyFigure label="Overdue actions" value={18} attention attentionLabel="Overdue" context="Across 7 departments · Operations has 5" />
          <KeyFigure label="Closed this month" value={25} context="Median 9 days to close" />
        </div>
        <Card
          title="Overdue actions by department"
          actions={
            <>
              <IconButton icon="Download" label="Download" size="sm" />
              <Menu
                label="Card options"
                trigger={<IconButton icon="More" label="More options" size="sm" />}
                items={[
                  { label: 'Open summary', onSelect: () => toast({ status: 'info', message: 'Opening summary' }) },
                  { label: 'Export as CSV', onSelect: () => toast({ status: 'success', message: 'Export started' }) },
                  'divider',
                  { note: 'Triage and closure are done by the risk team.' },
                ]}
              />
            </>
          }
        >
          <div className={s.skeletons}>
            <Skeleton height={20} width="70%" />
            <Skeleton height={20} width="55%" />
            <Skeleton height={20} width="40%" />
            <Spinner label="Loading chart" />
          </div>
        </Card>
      </Spec>

      <Spec name="AI suggestion" note="Always labelled, with reason and confidence, and waits for a person. Rejecting needs a reason (D-064, D-065).">
        <div className={s.grid2}>
          <AISuggestion
            field="Category"
            value="Fraud"
            reason="The report mentions a skimming device and two customers with unexplained withdrawals."
            state={ai}
            outcome={ai === 'accepted' ? 'Accepted by Amaka Bello, 10:12' : 'Rejected by Amaka Bello: "It was a card error, not fraud"'}
            onAccept={() => setAi('accepted')}
            onEdit={() => toast({ status: 'info', message: 'Edit opens the category picker in P4' })}
            onReject={() => setAi('rejected')}
          />
          <div className={s.col}>
            <Button variant="tertiary" size="sm" icon="Refresh" onClick={() => setAi('suggested')}>
              Reset suggestion
            </Button>
          </div>
        </div>
      </Spec>

      <Spec name="Modal · Panel · Menu" note="Focus is trapped while open, Escape closes, and focus returns to the button that opened it.">
        <Row>
          <Button variant="secondary" onClick={() => setModal('default')}>
            Open modal
          </Button>
          <Button variant="destructive" onClick={() => setModal('destructive')}>
            Open destructive modal
          </Button>
          <Button variant="secondary" icon="Sparkle" onClick={() => setPanel(true)}>
            Open side panel
          </Button>
        </Row>
        <Modal
          open={modal === 'default'}
          onOpenChange={(o) => !o && setModal('none')}
          title="Request an update"
          confirmLabel="Send request"
          onConfirm={() => {
            setModal('none');
            toast({ status: 'success', message: 'Update requested from Grace Eze' });
          }}
        >
          <p>Grace Eze, Head of Operations, will get an email and a task asking for an update on 5 overdue actions.</p>
        </Modal>
        <Modal
          open={modal === 'destructive'}
          onOpenChange={(o) => !o && setModal('none')}
          title="Reject this report?"
          confirmLabel="Reject report"
          destructive
          onConfirm={() => {
            setModal('none');
            toast({ status: 'info', message: 'Report rejected. The reporter has been told why.' });
          }}
        >
          <p>The reporter will see your reason. This can't be undone, but they can submit a new report.</p>
        </Modal>
        <Panel
          open={panel}
          onOpenChange={setPanel}
          title="AI assistant"
          subtitle="INC-0042 · Payment processing failure"
          footer={
            <Button variant="secondary" onClick={() => setPanel(false)}>
              Close
            </Button>
          }
        >
          <AISuggestion field="Severity" value="High" reason="Customer funds were affected at more than one branch." confidence="Medium" />
          <EmptyState icon="Sparkle" title="No more suggestions">
            New suggestions appear when the report changes.
          </EmptyState>
        </Panel>
      </Spec>

      <Spec name="Empty state · Breadcrumb" note="Empty-state icons stand alone: 32 px, no circle (D-156).">
        <Card>
          <EmptyState
            title="No incidents match these filters"
            action={
              <Button variant="secondary" onClick={() => setBranchApplied(false)}>
                Clear all filters
              </Button>
            }
          >
            Try a wider date range or remove a filter.
          </EmptyState>
        </Card>
        <Breadcrumb items={[{ label: 'Incident register', to: '/dev/components' }, { label: 'INC-0042' }]} />
      </Spec>
    </div>
  );
}
