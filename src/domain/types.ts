// The objects the system is made of (IA §2). Every screen reads these; only lifecycle.ts changes them.
// Times are demo-clock strings "YYYY-MM-DDTHH:mm" (Lagos local time, no zone), dates "YYYY-MM-DD".

export type Category = 'Operational' | 'Cybersecurity' | 'Internal control' | 'Customer complaint' | 'Fraud' | 'Compliance';
export type Severity = 'Low' | 'Medium' | 'High' | 'Critical';
export type IncidentStatus = 'Reported' | 'In triage' | 'Under investigation' | 'Remediation' | 'Pending closure' | 'Closed';
export type SummaryGroup = 'Open' | 'Under investigation' | 'Closed';
export type Outcome = 'Resolved' | 'Not an incident' | 'Duplicate';
export type ActionStatus = 'Not started' | 'In progress' | 'Evidence submitted' | 'Changes requested' | 'Approved' | 'Rejected';
export type Department = 'Operations' | 'IT' | 'Cards & payments' | 'Finance' | 'Customer service' | 'Compliance' | 'HR' | 'Legal';
export type Urgency = 'Normal' | 'Urgent';

export type FileRef = { name: string; size: number; addedBy: string; addedAt: string };

export type RootCause = { text: string; state: 'Suspected' | 'Confirmed'; by: string; at: string; confirmReason?: string };

export type Investigation = {
  findings: string;
  keyEvents: { when: string; what: string; source: string }[];
  rootCause?: RootCause;
  files: FileRef[];
};

export type AIField = 'category' | 'severity' | 'summary' | 'recurrence' | 'action';
export type AIState = 'awaiting' | 'accepted' | 'edited' | 'rejected';

/** Never overwrites a field until a person confirms it (D-012). Stays in the history either way. */
export type AISuggestion = {
  id: string;
  field: AIField;
  value: string;
  reason: string;
  confidence: 'Low' | 'Medium' | 'High';
  state: AIState;
  finalValue?: string;
  rejectReason?: string;
  decidedBy?: string;
  decidedAt?: string;
  /** Recurrence only: the similar incidents. */
  links?: string[];
};

export type Escalation = {
  to: string;
  recipients: string[];
  reason: string;
  urgency: Urgency;
  by: string;
  at: string;
  acknowledgedAt?: string;
  /** Optional instruction from the recipient when acknowledging (F08 step 7). */
  ackComment?: string;
  acknowledgedBy?: string;
};

export type Closure = {
  outcome: Outcome;
  comment: string;
  reporterNote: string;
  lessons?: string;
  /** Root cause left Suspected at closure: why. */
  unconfirmedReason?: string;
  by: string;
  at: string;
};

export type Incident = {
  ref: string;
  title: string;
  description: string;
  /** What the reporter picked; the confirmed category is `category`. */
  reporterCategory: Category | 'Not sure';
  category: Category | null;
  severity: Severity | null;
  status: IncidentStatus;
  outcome?: Outcome;
  branch: string;
  location?: string;
  department: Department;
  occurredAt: string;
  reportedAt: string;
  reportedBy: string;
  investigatorId: string | null;
  triagedAt?: string;
  summary?: string;
  evidence: FileRef[];
  addedInfo: { at: string; note: string; files: FileRef[] }[];
  investigation: Investigation;
  ai: AISuggestion[];
  escalation?: Escalation;
  closure?: Closure;
  /** Linked by the recurrence suggestion. */
  related: string[];
};

export type EvidenceVersion = {
  v: number;
  files: FileRef[];
  note: string;
  submittedBy: string;
  submittedAt: string;
  /** reason: why it was returned (required) or the approval comment (optional). criteria: Met / Not met per "Evidence required" item. */
  decision?: { type: 'returned' | 'approved'; reason?: string; criteria?: boolean[]; by: string; at: string };
};

export type Action = {
  id: string;
  incidentRef: string;
  title: string;
  description: string;
  evidenceRequired: string[];
  ownerId: string;
  reviewerId: string;
  department: Department;
  dueDate: string;
  status: ActionStatus;
  createdAt: string;
  createdBy: string;
  evidence: EvidenceVersion[];
  /** kind marks entries written by a working-state change or a due-date request, so the timeline can label them. */
  notes: { at: string; by: string; text: string; kind?: 'state' | 'time' }[];
  rejectReason?: string;
  /** The owner's own view of how the work is going (D-187). Not a lifecycle status: it can be set at any open stage. */
  workState?: { state: WorkState; reason?: string; needs?: string; by: string; at: string };
  /** A request to move the due date. The date changes only when the reviewer approves it (D-187). */
  timeRequest?: TimeRequest;
  /** The first due date, kept when an extension is approved. */
  originalDueDate?: string;
};

export type WorkState = 'On track' | 'At risk' | 'Blocked';
export type TimeRequest = {
  proposedDue: string;
  reason: string;
  by: string;
  at: string;
  decision?: { approved: boolean; comment?: string; by: string; at: string };
};

export type AuditType =
  | 'incident.reported'
  | 'incident.triage_started'
  | 'incident.triaged'
  | 'incident.closed'
  | 'incident.reopened'
  | 'incident.escalated'
  | 'incident.escalation_acknowledged'
  | 'incident.ready_for_closure'
  | 'incident.info_added'
  | 'investigation.updated'
  | 'investigation.file_added'
  | 'root_cause.recorded'
  | 'root_cause.confirmed'
  | 'ai.accepted'
  | 'ai.edited'
  | 'ai.rejected'
  | 'action.created'
  | 'action.progress_updated'
  | 'action.started'
  | 'action.work_state_changed'
  | 'action.more_time_requested'
  | 'action.more_time_decided'
  | 'evidence.submitted'
  | 'evidence.returned'
  | 'action.approved'
  | 'action.rejected'
  | 'update.requested'
  | 'update.provided'
  | 'report.annotated'
  | 'pattern.confirmed'
  | 'pattern.dismissed'
  | 'pattern.unlinked'
  | 'insight.confirmed'
  | 'insight.dismissed'
  | 'config.change_requested'
  | 'config.changed'
  | 'config.change_withdrawn'
  | 'access.denied';

/** Read-only record: actor, role, what changed (from → to), why and when. */
export type AuditEvent = {
  id: string;
  at: string;
  actorId: string;
  role: string;
  type: AuditType;
  ref?: string;
  actionId?: string;
  from?: string;
  to?: string;
  summary: string;
  reason?: string;
};

export type UpdateRequest = {
  id: string;
  department: Department;
  headId: string;
  actionIds: string[];
  message: string;
  replyBy: string;
  sentBy: string;
  sentAt: string;
  reply?: UpdateReply;
};

/** The head's structured reply (T07, proposal MT-04). Changes no due dates; forecasts are estimates only. */
export type UpdateReply = {
  /** Current status, in the head's words. */
  text: string;
  reasons: string[];
  recoveryDate: string;
  help?: string;
  /** Expected done date per action (optional). */
  forecasts: Record<string, string>;
  at: string;
};

/** A note pinned to a date on the Reports chart (T08, RP-03). Visible to everyone who can see the report. */
export type Annotation = { id: string; date: string; note: string; by: string; at: string };

/** A cluster of similar incidents (T08 Recurring patterns, RP-04). Suggested ones stay labelled until an officer decides. */
export type Pattern = {
  id: string;
  title: string;
  refs: string[];
  state: 'confirmed' | 'suggested' | 'dismissed' | 'unlinked';
  /** Why they were grouped: "similar sender and wording". */
  basis: string;
  /** Who linked or suggested it, and when ('ai' for a suggestion). */
  by: string;
  at: string;
  cause?: string;
  decidedBy?: string;
  decidedAt?: string;
  reason?: string;
};

/** A person's decision on an AI-suggested insight; insights themselves are calculated from the data. */
export type InsightDecision = { state: 'confirmed' | 'dismissed'; by: string; at: string; reason?: string };

/** Every configuration change (T10, AD-05). Sensitive ones wait for a second administrator (AD-02). */
export type ConfigChange = {
  id: string;
  at: string;
  by: string;
  kind: 'Permission' | 'Rule' | 'Reference data' | 'User role';
  /** What it changes, e.g. "Departmental head · Close incident". */
  subject: string;
  /** Machine key the change applies to, e.g. "perm:incident.close:deptHead" or "rule:replyReminder". */
  key: string;
  before: string;
  after: string;
  reason: string;
  status: 'Pending approval' | 'Applied' | 'Withdrawn';
  approverId?: string;
  decidedAt?: string;
};

export type Config = {
  /** Workflow rule values by key (numbers or a label). Placeholders, not company policy (O-003). */
  rules: Record<string, string>;
  /** Permission matrix cells that differ from the brief's defaults, by "permission:role". */
  permissions: Record<string, string>;
  /** User role labels that differ from the directory, by person id. */
  roles: Record<string, string>;
  reference: { categories: string[]; departments: string[]; branches: string[] };
};

/** The report form as the person left it (D-028). Personal: no audit event, never seen by anyone else. */
export type ReportDraft = {
  reporterCategory: Category | 'Not sure' | '';
  title: string;
  description: string;
  date: string;
  time: string;
  branch: string;
  location: string;
  evidence: { name: string; size: number }[];
};

export type Db = {
  incidents: Record<string, Incident>;
  /** One unsent report per person, keyed by person id. */
  drafts: Record<string, { values: ReportDraft; savedAt: string }>;
  actions: Record<string, Action>;
  audit: AuditEvent[];
  updateRequests: UpdateRequest[];
  annotations: Annotation[];
  patterns: Pattern[];
  /** Decisions on suggested insights, by insight id. */
  insights: Record<string, InsightDecision>;
  configChanges: ConfigChange[];
  config: Config;
  /** Next incident number, and references held back for the story (INC-0042 is issued by J1). */
  nextIncident: number;
  reservedRefs: string[];
  seq: number;
};

export type Fail = { ok: false; code: 'forbidden' | 'invalid_state' | 'precondition' | 'not_found' | 'unavailable'; message: string };
export type Ok = { ok: true; db: Db; events: AuditEvent[] };
export type Result = Ok | Fail;
