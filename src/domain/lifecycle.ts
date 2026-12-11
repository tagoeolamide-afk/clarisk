// Every state change in the prototype goes through these functions (IA §3). Each one:
// 1) checks the actor may do it (access.ts), 2) checks the current state and preconditions,
// 3) returns a NEW Db (input untouched) plus the audit events it wrote. Screens never edit data directly.
import { can, type Permission } from './access';
import { person, type Person } from './people';
import { actionsOf, isOpenAction } from './derive';
import { formatDate } from './time';
import { isSensitive } from './config';
import type {
  Action,
  AISuggestion,
  Category,
  Db,
  Department,
  EvidenceVersion,
  Fail,
  FileRef,
  Incident,
  IncidentStatus,
  Outcome,
  ReportDraft,
  Result,
  AuditEvent,
  AuditType,
  Severity,
  WorkState,
  Urgency,
} from './types';

const fail = (code: Fail['code'], message: string): Fail => ({ ok: false, code, message });
const forbidden = (what: string) => fail('forbidden', `You don't have permission to ${what}.`);

const roleName: Record<Person['role'], string> = {
  employee: 'Employee',
  actionOwner: 'Action owner',
  deptHead: 'Departmental head',
  riskOfficer: 'Risk & compliance officer',
  executive: 'Executive',
  admin: 'Administrator',
};

/** Work on a copy, collect events, return both. */
function tx(db: Db, actor: Person, now: string) {
  const next: Db = structuredClone(db);
  const events: AuditEvent[] = [];
  const log = (type: AuditType, summary: string, extra: Partial<AuditEvent> = {}) => {
    next.seq += 1;
    const e: AuditEvent = { id: `E${next.seq}`, at: now, actorId: actor.id, role: actor.roleLabel || roleName[actor.role], type, summary, ...extra };
    next.audit.push(e);
    events.push(e);
    return e;
  };
  const done = (): Result => ({ ok: true, db: next, events });
  return { next, log, done };
}

function getIncident(db: Db, ref: string): Incident | Fail {
  return db.incidents[ref] ?? fail('not_found', `${ref} doesn't exist.`);
}
function getAction(db: Db, id: string): Action | Fail {
  return db.actions[id] ?? fail('not_found', `${id} doesn't exist.`);
}
const isFail = (x: unknown): x is Fail => typeof x === 'object' && x !== null && (x as Fail).ok === false;

function guard(actor: Person, perm: Permission, ctx: Parameters<typeof can>[2], what: string): Fail | null {
  return can(actor, perm, ctx) ? null : forbidden(what);
}
function inStatus(i: Incident, allowed: IncidentStatus[], verb: string): Fail | null {
  return allowed.includes(i.status) ? null : fail('invalid_state', `${i.ref} is ${i.status}; it can't ${verb} now.`);
}

/* ─────────────────────────── Incident ─────────────────────────── */

export type ReportInput = {
  title: string;
  description: string;
  reporterCategory: Category | 'Not sure';
  occurredAt: string;
  branch: string;
  location?: string;
  evidence?: FileRef[];
};

/** Field errors in the words of T03. `now` adds the "not in the future" check. */
export function validateReport(r: Partial<ReportInput>, now?: string): Record<string, string> {
  const e: Record<string, string> = {};
  if (!r.reporterCategory) e.category = 'Choose the closest category, or Not sure';
  if (!r.title?.trim()) e.title = 'Give your report a title';
  else if (r.title.trim().length > 80) e.title = `Keep the title to 80 characters or fewer (${r.title.trim().length} now)`;
  const len = r.description?.trim().length ?? 0;
  if (len < 20) e.description = len ? `Describe what happened in at least 20 characters (${len} so far)` : 'Describe what happened in at least 20 characters';
  if (!r.occurredAt) e.occurredAt = 'Enter the date it happened';
  else if (now && r.occurredAt.slice(0, 10) > now.slice(0, 10)) e.occurredAt = 'The date it happened can’t be in the future';
  if (!r.branch) e.branch = 'Choose the branch';
  return e;
}

/** Submit report → Reported. Any employee. AI suggestions are attached as drafts, never applied. */
export function submitReport(db: Db, actor: Person, now: string, input: ReportInput, ai: Omit<AISuggestion, 'id' | 'state'>[] = []): Result {
  if (!can(actor, 'incident.create')) return forbidden('report an incident');
  const errors = validateReport(input, now);
  if (Object.keys(errors).length) return fail('precondition', Object.values(errors)[0]);
  const { next, log, done } = tx(db, actor, now);
  const ref = next.reservedRefs.shift() ?? `INC-${String(next.nextIncident++).padStart(4, '0')}`;
  const incident: Incident = {
    ref,
    title: input.title.trim(),
    description: input.description.trim(),
    reporterCategory: input.reporterCategory,
    category: null,
    severity: null,
    status: 'Reported',
    branch: input.branch,
    location: input.location,
    department: actor.department,
    occurredAt: input.occurredAt,
    reportedAt: now,
    reportedBy: actor.id,
    investigatorId: null,
    evidence: (input.evidence ?? []).map((f) => ({ ...f, addedBy: actor.id, addedAt: now })),
    addedInfo: [],
    investigation: { findings: '', keyEvents: [], files: [] },
    ai: ai.map((s, i) => ({ ...s, id: `${ref}-AI${i + 1}`, state: 'awaiting' })),
    related: [],
  };
  next.incidents[ref] = incident;
  delete next.drafts[actor.id];
  log('incident.reported', `${input.branch} · via the web form`, { ref, to: 'Reported' });
  return done();
}

/** Auto-save and Save draft (D-028). Personal to the reporter, so nothing is written to the audit trail. */
export function saveDraft(db: Db, actor: Person, now: string, values: ReportDraft): Result {
  const next: Db = structuredClone(db);
  next.drafts[actor.id] = { values: structuredClone(values), savedAt: now };
  return { ok: true, db: next, events: [] };
}

export function discardDraft(db: Db, actor: Person): Result {
  const next: Db = structuredClone(db);
  delete next.drafts[actor.id];
  return { ok: true, db: next, events: [] };
}

/** Reporter adds information after submitting (My reports). Never changes status. */
export function addInformation(db: Db, actor: Person, now: string, ref: string, note: string, files: FileRef[] = []): Result {
  const i = getIncident(db, ref);
  if (isFail(i)) return i;
  if (i.reportedBy !== actor.id) return forbidden('add information to this report');
  if (i.status === 'Closed') return fail('invalid_state', `${ref} is closed; contact the risk team to reopen it.`);
  if (!note.trim() && !files.length) return fail('precondition', 'Add a note or a file');
  const { next, log, done } = tx(db, actor, now);
  next.incidents[ref].addedInfo.push({ at: now, note: note.trim(), files: files.map((f) => ({ ...f, addedBy: actor.id, addedAt: now })) });
  log('incident.info_added', 'Reporter added information', { ref });
  return done();
}

export function startTriage(db: Db, actor: Person, now: string, ref: string): Result {
  const i = getIncident(db, ref);
  if (isFail(i)) return i;
  const g = guard(actor, 'incident.triage', { incident: i }, 'triage incidents') ?? inStatus(i, ['Reported'], 'start triage');
  if (g) return g;
  const { next, log, done } = tx(db, actor, now);
  next.incidents[ref].status = 'In triage';
  log('incident.triage_started', 'Triage started', { ref, from: 'Reported', to: 'In triage' });
  return done();
}

/** In triage → Under investigation. Category, severity and investigator are all required (TC02). */
export function confirmTriage(
  db: Db,
  actor: Person,
  now: string,
  ref: string,
  t: { category: Category | null; severity: Severity | null; investigatorId: string | null; note?: string },
): Result {
  const i = getIncident(db, ref);
  if (isFail(i)) return i;
  const g =
    guard(actor, 'incident.classify', { incident: i }, 'classify incidents') ??
    guard(actor, 'incident.changeSeverity', { incident: i }, 'set severity') ??
    guard(actor, 'incident.assignInvestigator', { incident: i }, 'assign an investigator') ??
    inStatus(i, ['In triage'], 'be triaged');
  if (g) return g;
  if (!t.category) return fail('precondition', 'Choose a category');
  if (!t.severity) return fail('precondition', 'Choose a severity');
  if (!t.investigatorId) return fail('precondition', 'Assign an investigator');
  const inv = person(t.investigatorId);
  if (inv.role !== 'riskOfficer') return fail('precondition', 'Only risk & compliance officers can investigate');
  const { next, log, done } = tx(db, actor, now);
  const n = next.incidents[ref];
  const usedAI = n.ai.filter((s) => (s.field === 'category' || s.field === 'severity') && (s.state === 'accepted' || s.state === 'edited'));
  Object.assign(n, { category: t.category, severity: t.severity, investigatorId: t.investigatorId, triagedAt: now, status: 'Under investigation' });
  log(
    'incident.triaged',
    `Category ${t.category} · Severity ${t.severity} · Investigator ${inv.short}.${usedAI.length ? ` AI suggestions used for ${usedAI.map((s) => s.field).join(' and ')}.` : ''}`,
    { ref, from: 'In triage', to: 'Under investigation', ...(t.note?.trim() ? { reason: t.note.trim() } : {}) },
  );
  return done();
}

/** In triage → Closed as Not an incident / Duplicate. Reason required. */
export function closeAtTriage(db: Db, actor: Person, now: string, ref: string, outcome: Exclude<Outcome, 'Resolved'>, reason: string): Result {
  const i = getIncident(db, ref);
  if (isFail(i)) return i;
  const g = guard(actor, 'incident.close', { incident: i }, 'close incidents') ?? inStatus(i, ['In triage'], 'be closed at triage');
  if (g) return g;
  if (!reason.trim()) return fail('precondition', 'Give a reason');
  const { next, log, done } = tx(db, actor, now);
  Object.assign(next.incidents[ref], {
    status: 'Closed',
    outcome,
    closure: { outcome, comment: reason.trim(), reporterNote: reason.trim(), by: actor.id, at: now },
  });
  log('incident.closed', `Incident closed · ${outcome}`, { ref, from: 'In triage', to: 'Closed', reason: reason.trim() });
  return done();
}

/** Investigator records findings and/or the root cause (Suspected or Confirmed). Status is unchanged. */
export function recordInvestigation(
  db: Db,
  actor: Person,
  now: string,
  ref: string,
  u: { findings?: string; rootCause?: { text: string; state: 'Suspected' | 'Confirmed'; reason?: string }; keyEvents?: Incident['investigation']['keyEvents'] },
): Result {
  const i = getIncident(db, ref);
  if (isFail(i)) return i;
  const g = guard(actor, 'investigation.editFindings', { incident: i }, 'edit this investigation') ?? inStatus(i, ['Under investigation', 'Remediation', 'Pending closure'], 'be investigated');
  if (g) return g;
  const { next, log, done } = tx(db, actor, now);
  const inv = next.incidents[ref].investigation;
  if (u.findings !== undefined) {
    inv.findings = u.findings.trim();
    log('investigation.updated', 'Findings updated', { ref });
  }
  if (u.keyEvents) {
    const added = u.keyEvents.length - inv.keyEvents.length;
    inv.keyEvents = [...u.keyEvents].sort((a, b) => a.when.localeCompare(b.when));
    if (added === 1 && u.findings === undefined) log('investigation.updated', `Key event added: ${u.keyEvents[u.keyEvents.length - 1].what}`, { ref });
  }
  if (u.rootCause) {
    if (!u.rootCause.text.trim()) return fail('precondition', 'Describe the root cause');
    const prev = inv.rootCause;
    if (prev?.state === 'Suspected' && u.rootCause.state === 'Confirmed' && !u.rootCause.reason?.trim())
      return fail('precondition', 'Changing to Confirmed needs a reason');
    inv.rootCause = { text: u.rootCause.text.trim(), state: u.rootCause.state, by: actor.id, at: now, confirmReason: u.rootCause.reason?.trim() };
    log(prev?.state === 'Suspected' && u.rootCause.state === 'Confirmed' ? 'root_cause.confirmed' : 'root_cause.recorded', u.rootCause.text.trim(), {
      ref,
      from: prev?.state,
      to: u.rootCause.state,
      reason: u.rootCause.reason?.trim(),
    });
  }
  return done();
}

/** Investigation evidence: restricted to the investigation team, like the tab itself. */
export function addInvestigationFile(db: Db, actor: Person, now: string, ref: string, files: { name: string; size: number }[]): Result {
  const i = getIncident(db, ref);
  if (isFail(i)) return i;
  const g = guard(actor, 'investigation.editFindings', { incident: i }, 'add files to this investigation') ?? inStatus(i, ['Under investigation', 'Remediation', 'Pending closure'], 'take new files');
  if (g) return g;
  if (!files.length) return fail('precondition', 'Choose a file');
  const { next, log, done } = tx(db, actor, now);
  next.incidents[ref].investigation.files.push(...files.map((f) => ({ ...f, addedBy: actor.id, addedAt: now })));
  log('investigation.file_added', `Investigation evidence added · ${files.map((f) => f.name).join(', ')}`, { ref });
  return done();
}

/** Escalate: adds the Escalated flag; the stage never changes. Destination, reason and urgency required. */
export function escalate(db: Db, actor: Person, now: string, ref: string, e: { to: string; recipients: string[]; reason: string; urgency: Urgency }): Result {
  const i = getIncident(db, ref);
  if (isFail(i)) return i;
  const g = guard(actor, 'incident.escalate', { incident: i }, 'escalate this incident');
  if (g) return g;
  if (i.status === 'Closed') return fail('invalid_state', `${ref} is closed; reopen it before escalating.`);
  if (i.escalation) return fail('invalid_state', `${ref} is already escalated.`);
  if (!e.to || !e.recipients.length) return fail('precondition', 'Choose who to escalate to');
  if (!e.reason.trim()) return fail('precondition', 'Give a reason for escalating');
  const { next, log, done } = tx(db, actor, now);
  next.incidents[ref].escalation = { ...e, reason: e.reason.trim(), by: actor.id, at: now };
  log('incident.escalated', `Escalated to ${e.to} · ${e.urgency}`, { ref, from: i.status, to: i.status, reason: e.reason.trim() });
  return done();
}

/** A recipient acknowledges, optionally with an instruction. The escalating officer is notified (F08 steps 7–8). */
export function acknowledgeEscalation(db: Db, actor: Person, now: string, ref: string, comment = ''): Result {
  const i = getIncident(db, ref);
  if (isFail(i)) return i;
  if (!i.escalation || !i.escalation.recipients.includes(actor.id)) return forbidden('acknowledge this escalation');
  if (i.escalation.acknowledgedAt) return fail('invalid_state', `${ref} was already acknowledged.`);
  const { next, log, done } = tx(db, actor, now);
  const e = next.incidents[ref].escalation!;
  e.acknowledgedAt = now;
  e.acknowledgedBy = actor.id;
  if (comment.trim()) e.ackComment = comment.trim();
  log('incident.escalation_acknowledged', `Escalation acknowledged by ${actor.name}`, { ref, reason: comment.trim() || undefined });
  return done();
}

/** Pending closure → Closed · Resolved. Closure comment and the reporter's outcome note are required (TC05). */
export function closeIncident(
  db: Db,
  actor: Person,
  now: string,
  ref: string,
  c: { comment: string; reporterNote: string; lessons?: string; confirmRootCause?: { reason: string }; unconfirmedReason?: string; outcome?: Outcome },
): Result {
  const i = getIncident(db, ref);
  if (isFail(i)) return i;
  const g = guard(actor, 'incident.close', { incident: i }, 'close incidents') ?? inStatus(i, ['Pending closure'], 'be closed until every action is approved');
  if (g) return g;
  if (!c.comment.trim()) return fail('precondition', 'Write a closure comment');
  if (!c.reporterNote.trim()) return fail('precondition', 'Write the outcome note for the reporter');
  const outcome: Outcome = c.outcome ?? 'Resolved';
  const suspected = i.investigation.rootCause?.state === 'Suspected';
  if (outcome === 'Resolved' && suspected && !c.confirmRootCause && !c.unconfirmedReason?.trim())
    return fail('precondition', 'Say why the root cause stays unconfirmed');
  const { next, log, done } = tx(db, actor, now);
  const n = next.incidents[ref];
  const rc = n.investigation.rootCause;
  let rcNote = '';
  if (c.confirmRootCause && rc && rc.state === 'Suspected') {
    n.investigation.rootCause = { ...rc, state: 'Confirmed', by: actor.id, at: now, confirmReason: c.confirmRootCause.reason };
    rcNote = 'Root cause changed from Suspected to Confirmed. ';
  }
  Object.assign(n, {
    status: 'Closed',
    outcome,
    closure: {
      outcome,
      comment: c.comment.trim(),
      reporterNote: c.reporterNote.trim(),
      lessons: c.lessons?.trim() || undefined,
      unconfirmedReason: !c.confirmRootCause && suspected ? c.unconfirmedReason?.trim() || undefined : undefined,
      by: actor.id,
      at: now,
    },
  });
  if (!c.confirmRootCause && suspected && c.unconfirmedReason?.trim()) rcNote = 'Root cause left Suspected. ';
  log('incident.closed', `Incident closed · ${outcome}. ${rcNote}Outcome note sent to the reporter.`, {
    ref,
    from: 'Pending closure',
    to: 'Closed',
    reason: c.confirmRootCause?.reason ?? (suspected ? c.unconfirmedReason?.trim() || undefined : undefined),
  });
  return done();
}

/** Pending closure or Closed → Remediation. Reason required. */
export function reopenIncident(db: Db, actor: Person, now: string, ref: string, reason: string): Result {
  const i = getIncident(db, ref);
  if (isFail(i)) return i;
  const g = guard(actor, 'incident.close', { incident: i }, 'reopen incidents') ?? inStatus(i, ['Pending closure', 'Closed'], 'be reopened');
  if (g) return g;
  if (!reason.trim()) return fail('precondition', 'Give a reason for reopening');
  const { next, log, done } = tx(db, actor, now);
  const n = next.incidents[ref];
  n.status = 'Remediation';
  n.outcome = undefined;
  n.closure = undefined;
  log('incident.reopened', 'Incident reopened', { ref, from: i.status, to: 'Remediation', reason: reason.trim() });
  return done();
}

/* ─────────────────────────── AI suggestions ─────────────────────────── */

/** Accept, edit or reject an AI suggestion (TC07). Only a person's confirmed value reaches the record. */
export function decideSuggestion(
  db: Db,
  actor: Person,
  now: string,
  ref: string,
  id: string,
  d: { decision: 'accept' } | { decision: 'edit'; value: string } | { decision: 'reject'; reason: string },
): Result {
  const i = getIncident(db, ref);
  if (isFail(i)) return i;
  const g = guard(actor, 'ai.review', { incident: i }, 'review AI suggestions');
  if (g) return g;
  const s = i.ai.find((x) => x.id === id);
  if (!s) return fail('not_found', 'That suggestion no longer exists.');
  if (s.state !== 'awaiting') return fail('invalid_state', 'This suggestion has already been decided.');
  if (d.decision === 'edit' && !d.value.trim()) return fail('precondition', 'Enter the value you want to keep');
  if (d.decision === 'reject' && !d.reason.trim()) return fail('precondition', 'Say why you are rejecting it');
  const { next, log, done } = tx(db, actor, now);
  const n = next.incidents[ref];
  const ns = n.ai.find((x) => x.id === id)!;
  ns.decidedBy = actor.id;
  ns.decidedAt = now;
  if (d.decision === 'reject') {
    ns.state = 'rejected';
    ns.rejectReason = d.reason.trim();
    log('ai.rejected', `AI ${s.field} suggestion rejected`, { ref, reason: d.reason.trim() });
    return done();
  }
  const value = d.decision === 'edit' ? d.value.trim() : s.value;
  ns.state = d.decision === 'edit' ? 'edited' : 'accepted';
  ns.finalValue = value;
  // Category and severity are applied when triage is confirmed; summary and recurrence apply now.
  if (s.field === 'summary') n.summary = value;
  if (s.field === 'recurrence') {
    // Two-way: each linked incident gets a "Related" link back to this one.
    n.related = Array.from(new Set([...n.related, ...(s.links ?? [])]));
    for (const r of s.links ?? []) if (next.incidents[r]) next.incidents[r].related = Array.from(new Set([...next.incidents[r].related, ref]));
  }
  if ((s.field === 'category' || s.field === 'severity') && n.status !== 'Reported' && n.status !== 'In triage') {
    if (s.field === 'category') n.category = value as Category;
    else n.severity = value as Severity;
  }
  const what = s.field === 'recurrence' && s.links?.length ? `linked ${s.links.join(' and ')} as related` : value;
  log(d.decision === 'edit' ? 'ai.edited' : 'ai.accepted', `AI ${s.field} suggestion ${d.decision === 'edit' ? 'edited and confirmed' : 'accepted'}: ${what}`, { ref });
  return done();
}

/* ─────────────────────────── Corrective actions ─────────────────────────── */

export type ActionInput = {
  title: string;
  description: string;
  evidenceRequired: string[];
  ownerId: string;
  reviewerId: string;
  dueDate: string;
};

/**
 * Create action → Not started. Needs a recorded root cause (Suspected is enough).
 * The first action moves Under investigation → Remediation.
 */
export function createAction(db: Db, actor: Person, now: string, ref: string, a: ActionInput): Result {
  const i = getIncident(db, ref);
  if (isFail(i)) return i;
  const g = guard(actor, 'action.create', { incident: i }, 'create actions on this incident') ?? inStatus(i, ['Under investigation', 'Remediation'], 'take new actions');
  if (g) return g;
  if (!i.investigation.rootCause) return fail('precondition', 'Record a root cause (Suspected is fine) before creating actions');
  if (!a.title.trim()) return fail('precondition', 'Say what needs to be done');
  if (!a.ownerId) return fail('precondition', 'Choose an owner');
  if (!a.dueDate) return fail('precondition', 'Choose a due date');
  if (a.dueDate < now.slice(0, 10)) return fail('precondition', "The due date can't be in the past");
  if (a.reviewerId === a.ownerId) return fail('precondition', "The owner can't review their own action");
  const owner = person(a.ownerId);
  const { next, log, done } = tx(db, actor, now);
  const n = next.incidents[ref];
  const number = actionsOf(next, ref).length + 1;
  const id = `ACT-${ref.slice(4)}-${number}`;
  next.actions[id] = {
    id,
    incidentRef: ref,
    title: a.title.trim(),
    description: a.description.trim(),
    evidenceRequired: a.evidenceRequired,
    ownerId: a.ownerId,
    reviewerId: a.reviewerId,
    department: owner.department as Department,
    dueDate: a.dueDate,
    status: 'Not started',
    createdAt: now,
    createdBy: actor.id,
    evidence: [],
    notes: [],
  };
  const from = n.status;
  if (n.status === 'Under investigation') n.status = 'Remediation';
  log('action.created', `Corrective action created · ${id}. Owner ${owner.short} (${owner.department}) · due ${a.dueDate}`, {
    ref,
    actionId: id,
    from,
    to: n.status,
  });
  return done();
}

/** Owner adds a progress note. Not started → In progress on the first one. */
export function updateProgress(db: Db, actor: Person, now: string, id: string, text: string): Result {
  const a = getAction(db, id);
  if (isFail(a)) return a;
  const g = guard(actor, 'action.updateOwn', { action: a }, 'update this action');
  if (g) return g;
  if (!['Not started', 'In progress', 'Changes requested'].includes(a.status)) return fail('invalid_state', `${id} is ${a.status}; progress can't be updated now.`);
  if (!text.trim()) return fail('precondition', 'Write a progress note');
  const { next, log, done } = tx(db, actor, now);
  const n = next.actions[id];
  n.notes.push({ at: now, by: actor.id, text: text.trim() });
  const from = n.status;
  if (n.status === 'Not started') n.status = 'In progress';
  log('action.progress_updated', text.trim(), { ref: a.incidentRef, actionId: id, from, to: n.status });
  return done();
}

const workable = (a: Action) => ['Not started', 'In progress', 'Changes requested'].includes(a.status);

/** Owner starts the work: Not started → In progress, with an optional note (D-187). */
export function startWork(db: Db, actor: Person, now: string, id: string, note = ''): Result {
  const a = getAction(db, id);
  if (isFail(a)) return a;
  const g = guard(actor, 'action.updateOwn', { action: a }, 'start this action');
  if (g) return g;
  if (a.status !== 'Not started') return fail('invalid_state', `${id} is already ${a.status}.`);
  const { next, log, done } = tx(db, actor, now);
  const n = next.actions[id];
  n.status = 'In progress';
  n.notes.push({ at: now, by: actor.id, text: note.trim() ? `Started work. ${note.trim()}` : 'Started work.', kind: 'state' });
  log('action.started', note.trim() || `${id} started`, { ref: a.incidentRef, actionId: id, from: 'Not started', to: 'In progress' });
  return done();
}

/**
 * Owner sets how the work is going (D-187): On track, At risk (may miss the due date) or Blocked (and what is
 * needed). A reason is required for At risk and Blocked; Blocked also says what would unblock it. Status is unchanged.
 */
export function setWorkState(db: Db, actor: Person, now: string, id: string, w: { state: WorkState; reason?: string; needs?: string }): Result {
  const a = getAction(db, id);
  if (isFail(a)) return a;
  const g = guard(actor, 'action.updateOwn', { action: a }, 'update this action');
  if (g) return g;
  if (!workable(a)) return fail('invalid_state', `${id} is ${a.status}; its working state can't change now.`);
  const reason = w.reason?.trim() ?? '';
  const needs = w.needs?.trim() ?? '';
  if (w.state !== 'On track' && !reason) return fail('precondition', w.state === 'Blocked' ? 'Say what is blocking the work' : 'Say why the due date is at risk');
  if (w.state === 'Blocked' && !needs) return fail('precondition', 'Say what you need to carry on');
  const before = a.workState?.state ?? 'On track';
  if (before === w.state && w.state === 'On track') return fail('precondition', `${id} is already on track.`);
  const { next, log, done } = tx(db, actor, now);
  const n = next.actions[id];
  n.workState = w.state === 'On track' ? undefined : { state: w.state, reason, needs: needs || undefined, by: actor.id, at: now };
  const text =
    w.state === 'Blocked' ? `Marked Blocked: ${reason} Needs: ${needs}` : w.state === 'At risk' ? `Marked At risk: ${reason}` : `Back on track${reason ? `: ${reason}` : '.'}`;
  n.notes.push({ at: now, by: actor.id, text, kind: 'state' });
  log('action.work_state_changed', text, { ref: a.incidentRef, actionId: id, from: before, to: w.state, reason: reason || undefined });
  return done();
}

/** Owner asks for a later due date, with a reason. One open request at a time (D-187). */
export function requestMoreTime(db: Db, actor: Person, now: string, id: string, r: { proposedDue: string; reason: string }): Result {
  const a = getAction(db, id);
  if (isFail(a)) return a;
  const g = guard(actor, 'action.updateOwn', { action: a }, 'ask for more time on this action');
  if (g) return g;
  if (!workable(a)) return fail('invalid_state', `${id} is ${a.status}; its due date can't change now.`);
  if (a.timeRequest && !a.timeRequest.decision) return fail('precondition', 'A request for more time is already waiting for a decision');
  if (!r.proposedDue) return fail('precondition', 'Choose the new due date');
  if (r.proposedDue <= a.dueDate) return fail('precondition', 'Choose a date after the current due date');
  if (!r.reason.trim()) return fail('precondition', 'Say why you need more time');
  const { next, log, done } = tx(db, actor, now);
  const n = next.actions[id];
  n.timeRequest = { proposedDue: r.proposedDue, reason: r.reason.trim(), by: actor.id, at: now };
  n.notes.push({ at: now, by: actor.id, text: `Asked to move the due date from ${formatDate(a.dueDate)} to ${formatDate(r.proposedDue)}: ${r.reason.trim()}`, kind: 'time' });
  log('action.more_time_requested', `${id}: due date ${a.dueDate} → ${r.proposedDue} requested`, { ref: a.incidentRef, actionId: id, reason: r.reason.trim() });
  return done();
}

/** The reviewer approves (the due date moves) or declines (a reason is required) a request for more time. */
export function decideMoreTime(db: Db, actor: Person, now: string, id: string, d: { approve: boolean; comment?: string }): Result {
  const a = getAction(db, id);
  if (isFail(a)) return a;
  const g = guard(actor, 'action.approve', { action: a }, 'decide on this request');
  if (g) return g;
  const req = a.timeRequest;
  if (!req || req.decision) return fail('invalid_state', `${id} has no request for more time waiting.`);
  const comment = d.comment?.trim() ?? '';
  if (!d.approve && !comment) return fail('precondition', 'Say why the date stays');
  const { next, log, done } = tx(db, actor, now);
  const n = next.actions[id];
  n.timeRequest = { ...req, decision: { approved: d.approve, comment: comment || undefined, by: actor.id, at: now } };
  const from = n.dueDate;
  if (d.approve) {
    n.originalDueDate ??= n.dueDate;
    n.dueDate = req.proposedDue;
  }
  n.notes.push({
    at: now,
    by: actor.id,
    text: d.approve ? `Due date moved from ${formatDate(from)} to ${formatDate(req.proposedDue)}${comment ? `: ${comment}` : '.'}` : `Due date stays ${formatDate(from)}: ${comment}`,
    kind: 'time',
  });
  log('action.more_time_decided', `${id}: more time ${d.approve ? 'approved' : 'declined'}`, { ref: a.incidentRef, actionId: id, from, to: n.dueDate, reason: comment || undefined });
  return done();
}

/** In progress / Changes requested → Evidence submitted (vN). At least one file. */
export function submitEvidence(db: Db, actor: Person, now: string, id: string, ev: { files: Omit<FileRef, 'addedBy' | 'addedAt'>[]; note: string }): Result {
  const a = getAction(db, id);
  if (isFail(a)) return a;
  const g = guard(actor, 'evidence.submit', { action: a }, 'submit evidence for this action');
  if (g) return g;
  if (!['Not started', 'In progress', 'Changes requested'].includes(a.status)) return fail('invalid_state', `${id} is ${a.status}; evidence can't be submitted now.`);
  if (!ev.files.length) return fail('precondition', 'Attach at least one file');
  const { next, log, done } = tx(db, actor, now);
  const n = next.actions[id];
  const v: EvidenceVersion = {
    v: n.evidence.length + 1,
    files: ev.files.map((f) => ({ ...f, addedBy: actor.id, addedAt: now })),
    note: ev.note.trim(),
    submittedBy: actor.id,
    submittedAt: now,
  };
  n.evidence.push(v);
  const from = n.status;
  n.status = 'Evidence submitted';
  // Handed over: the owner's working state no longer applies (D-187).
  n.workState = undefined;
  log('evidence.submitted', `${id} evidence submitted (v${v.v}). ${ev.files.map((f) => f.name).join(', ')}`, { ref: a.incidentRef, actionId: id, from, to: n.status });
  return done();
}

/** Evidence submitted → Changes requested. Reason required and pinned to the version (TC04). */
export function returnEvidence(db: Db, actor: Person, now: string, id: string, reason: string, criteria?: boolean[]): Result {
  const a = getAction(db, id);
  if (isFail(a)) return a;
  const g = guard(actor, 'evidence.return', { action: a }, a.ownerId === actor.id ? 'review your own evidence' : 'review this evidence');
  if (g) return g;
  if (a.status !== 'Evidence submitted') return fail('invalid_state', `${id} has no evidence waiting for review.`);
  if (!reason.trim()) return fail('precondition', 'Say what needs to change');
  const { next, log, done } = tx(db, actor, now);
  const n = next.actions[id];
  const v = n.evidence[n.evidence.length - 1];
  v.decision = { type: 'returned', reason: reason.trim(), criteria, by: actor.id, at: now };
  n.status = 'Changes requested';
  log('evidence.returned', `${id} evidence returned (v${v.v})`, { ref: a.incidentRef, actionId: id, from: 'Evidence submitted', to: 'Changes requested', reason: reason.trim() });
  return done();
}

/** When the last open action closes, the incident moves Remediation → Pending closure (system event). */
function checkReadyForClosure(next: Db, ref: string, log: (type: AuditType, summary: string, extra?: Partial<AuditEvent>) => AuditEvent) {
  const inc = next.incidents[ref];
  const acts = actionsOf(next, ref);
  if (inc.status === 'Remediation' && acts.length && !acts.some(isOpenAction) && acts.some((x) => x.status === 'Approved')) {
    inc.status = 'Pending closure';
    const e = log('incident.ready_for_closure', 'Last open action approved. The incident moved to Pending closure.', { ref, from: 'Remediation', to: 'Pending closure' });
    e.actorId = 'system';
    e.role = 'System';
  }
}

/** Evidence submitted → Approved. Never by the owner (segregation of duties, D-018). */
export function approveAction(db: Db, actor: Person, now: string, id: string, d: { comment?: string; criteria?: boolean[] } = {}): Result {
  const a = getAction(db, id);
  if (isFail(a)) return a;
  const g = guard(actor, 'action.approve', { action: a }, a.ownerId === actor.id ? 'approve your own evidence' : 'approve this action');
  if (g) return g;
  if (a.status !== 'Evidence submitted') return fail('invalid_state', `${id} has no evidence waiting for review.`);
  const { next, log, done } = tx(db, actor, now);
  const n = next.actions[id];
  const v = n.evidence[n.evidence.length - 1];
  if (d.criteria && d.criteria.some((m) => !m)) return fail('precondition', 'Every criterion must be Met to approve. Return it instead');
  v.decision = { type: 'approved', reason: d.comment?.trim() || undefined, criteria: d.criteria, by: actor.id, at: now };
  n.status = 'Approved';
  log('action.approved', `${id} evidence approved (v${v.v})`, { ref: a.incidentRef, actionId: id, from: 'Evidence submitted', to: 'Approved', reason: d.comment?.trim() || undefined });
  checkReadyForClosure(next, a.incidentRef, log);
  return done();
}

/** Any non-terminal → Rejected (cancelled or replaced). Reason required. */
export function rejectAction(db: Db, actor: Person, now: string, id: string, reason: string): Result {
  const a = getAction(db, id);
  if (isFail(a)) return a;
  const g = guard(actor, 'action.reject', { action: a }, 'reject this action');
  if (g) return g;
  if (!isOpenAction(a)) return fail('invalid_state', `${id} is already ${a.status}.`);
  if (!reason.trim()) return fail('precondition', 'Give a reason');
  const { next, log, done } = tx(db, actor, now);
  next.actions[id].status = 'Rejected';
  next.actions[id].rejectReason = reason.trim();
  log('action.rejected', `${id} rejected`, { ref: a.incidentRef, actionId: id, from: a.status, to: 'Rejected', reason: reason.trim() });
  checkReadyForClosure(next, a.incidentRef, log);
  return done();
}

/* ─────────────────────────── Monitoring ─────────────────────────── */

/** Dashboard "Request update" to a department head about their overdue actions (F09). */
export function requestUpdate(db: Db, actor: Person, now: string, r: { department: Department; headId: string; actionIds: string[]; message: string; replyBy: string }): Result {
  // Executives and risk officers ask; a head of department is the one who answers (F09).
  if (!can(actor, 'analytics.view') || actor.role === 'deptHead') return forbidden('request updates');
  if (!r.actionIds.length) return fail('precondition', 'There are no overdue actions to ask about');
  if (!r.message.trim()) return fail('precondition', 'Write a message');
  if (!r.replyBy || r.replyBy <= now.slice(0, 10)) return fail('precondition', 'Choose a reply-by date after today');
  if (db.updateRequests.some((u) => u.department === r.department && !u.reply)) return fail('invalid_state', `An update request to ${r.department} is already waiting for a reply.`);
  const { next, log, done } = tx(db, actor, now);
  next.updateRequests.push({ id: `UR-${next.updateRequests.length + 1}`, ...r, message: r.message.trim(), sentBy: actor.id, sentAt: now });
  // Recorded on each action, so the request shows in that action's history.
  for (const id of r.actionIds)
    log('update.requested', `Update requested from ${person(r.headId).name} by ${actor.name} · reply by ${formatDate(r.replyBy, false)}`, { actionId: id, ref: db.actions[id]?.incidentRef, reason: r.message.trim() });
  return done();
}

/** The head's reply to an update request (T07, F09 step 6). Records `update.provided` on each action; changes no due dates. */
export function replyToUpdateRequest(
  db: Db,
  actor: Person,
  now: string,
  id: string,
  r: { text: string; reasons: string[]; recoveryDate: string; help?: string; forecasts?: Record<string, string> },
): Result {
  const u = db.updateRequests.find((x) => x.id === id);
  if (!u) return fail('not_found', `${id} doesn't exist.`);
  if (u.headId !== actor.id) return forbidden('reply to this request');
  if (u.reply) return fail('invalid_state', 'You have already replied to this request.');
  if (!r.text.trim()) return fail('precondition', 'Write the current status');
  if (!r.reasons.length) return fail('precondition', 'Choose at least one reason for the delay');
  if (!r.recoveryDate || r.recoveryDate <= now.slice(0, 10)) return fail('precondition', 'Choose a recovery date after today');
  const { next, log, done } = tx(db, actor, now);
  const forecasts = Object.fromEntries(Object.entries(r.forecasts ?? {}).filter(([k, v]) => v && u.actionIds.includes(k)));
  next.updateRequests = next.updateRequests.map((x) =>
    x.id === id ? { ...x, reply: { text: r.text.trim(), reasons: r.reasons, recoveryDate: r.recoveryDate, help: r.help?.trim() || undefined, forecasts, at: now } } : x,
  );
  for (const a of u.actionIds)
    log('update.provided', `Update sent to ${person(u.sentBy).name} by ${actor.name} · recovery by ${formatDate(r.recoveryDate, false)}`, {
      actionId: a,
      ref: db.actions[a]?.incidentRef,
      reason: r.text.trim(),
    });
  return done();
}

/* ─────────────────────────── Reports ─────────────────────────── */

/** Pin a note to a date on the Reports chart (RP-03). Risk officers annotate; everyone who sees the report reads it. */
export function addAnnotation(db: Db, actor: Person, now: string, a: { date: string; note: string }): Result {
  if (actor.role !== 'riskOfficer') return forbidden('annotate reports');
  if (!a.date) return fail('precondition', 'Choose a date');
  if (a.date > now.slice(0, 10)) return fail('precondition', 'Choose today or an earlier date');
  if (!a.note.trim()) return fail('precondition', 'Write a note');
  const { next, log, done } = tx(db, actor, now);
  next.annotations.push({ id: `AN-${next.annotations.length + 1}`, date: a.date, note: a.note.trim(), by: actor.id, at: now });
  log('report.annotated', `Note pinned to ${formatDate(a.date, false)} on Reports`, { reason: a.note.trim() });
  return done();
}

/** Confirm or dismiss a suggested pattern, or unlink a confirmed one (D-062, TC07 rules: a reason unless confirming). */
export function decidePattern(db: Db, actor: Person, now: string, id: string, decision: 'confirm' | 'dismiss' | 'unlink', reason = ''): Result {
  if (!can(actor, 'ai.review')) return forbidden('decide on patterns');
  const p = db.patterns.find((x) => x.id === id);
  if (!p) return fail('not_found', `${id} doesn't exist.`);
  if (decision === 'unlink' ? p.state !== 'confirmed' : p.state !== 'suggested') return fail('invalid_state', 'This pattern has already been decided.');
  if (decision !== 'confirm' && !reason.trim()) return fail('precondition', 'Give a reason');
  const { next, log, done } = tx(db, actor, now);
  const state = decision === 'confirm' ? 'confirmed' : decision === 'dismiss' ? 'dismissed' : 'unlinked';
  next.patterns = next.patterns.map((x) =>
    x.id === id ? { ...x, state, decidedBy: actor.id, decidedAt: now, reason: reason.trim() || undefined, ...(decision === 'confirm' ? { by: actor.id, at: now } : {}) } : x,
  );
  const type = decision === 'confirm' ? 'pattern.confirmed' : decision === 'dismiss' ? 'pattern.dismissed' : 'pattern.unlinked';
  const verb = decision === 'confirm' ? 'confirmed' : decision === 'dismiss' ? 'dismissed' : 'unlinked';
  for (const ref of p.refs.filter((r) => db.incidents[r])) log(type, `Pattern “${p.title}” ${verb}`, { ref, reason: reason.trim() || undefined });
  return done();
}

/** Confirm or dismiss an AI-suggested insight on Reports (D-062). */
export function decideInsight(db: Db, actor: Person, now: string, id: string, decision: 'confirm' | 'dismiss', text: string, reason = ''): Result {
  if (!can(actor, 'ai.review')) return forbidden('decide on insights');
  if (db.insights[id]) return fail('invalid_state', 'This insight has already been decided.');
  if (decision === 'dismiss' && !reason.trim()) return fail('precondition', 'Give a reason');
  const { next, log, done } = tx(db, actor, now);
  next.insights[id] = { state: decision === 'confirm' ? 'confirmed' : 'dismissed', by: actor.id, at: now, reason: reason.trim() || undefined };
  log(decision === 'confirm' ? 'insight.confirmed' : 'insight.dismissed', `Insight ${decision === 'confirm' ? 'confirmed' : 'dismissed'}: ${text}`, { reason: reason.trim() || undefined });
  return done();
}

/* ─────────────────────────── Administration ─────────────────────────── */

/**
 * A configuration change (T10). Every change needs a reason (AD-05). Sensitive ones (permissions, user roles,
 * escalation rules) wait for a second administrator, with no self-approval (AD-02); the rest apply at once.
 * Admins configure but never open incidents: nothing here reads incident content.
 */
export function requestConfigChange(
  db: Db,
  actor: Person,
  now: string,
  c: { kind: 'Permission' | 'Rule' | 'Reference data' | 'User role'; key: string; subject: string; before: string; after: string; reason: string; approverId?: string },
): Result {
  if (!can(actor, 'admin.configure')) return forbidden('change the configuration');
  if (c.before === c.after) return fail('precondition', 'Nothing has changed');
  if (!c.after.trim()) return fail('precondition', 'Enter a value');
  if (!c.reason.trim()) return fail('precondition', 'Give a reason');
  const sensitive = isSensitive(c.key);
  if (sensitive && !c.approverId) return fail('precondition', 'Choose a second administrator');
  if (sensitive && c.approverId === actor.id) return fail('precondition', 'Choose another administrator. You can’t approve your own change.');
  if (db.configChanges.some((x) => x.key === c.key && x.status === 'Pending approval')) return fail('invalid_state', 'A change to this is already waiting for approval.');
  const { next, log, done } = tx(db, actor, now);
  const id = `CH-${next.configChanges.length + 1}`;
  next.configChanges.push({ id, at: now, by: actor.id, kind: c.kind, key: c.key, subject: c.subject, before: c.before, after: c.after, reason: c.reason.trim(), status: sensitive ? 'Pending approval' : 'Applied', approverId: c.approverId });
  if (sensitive) log('config.change_requested', `${c.kind} · ${c.subject}: ${c.before} → ${c.after} · waiting for ${person(c.approverId!).name}`, { from: c.before, to: c.after, reason: c.reason.trim() });
  else {
    applyChange(next, c.key, c.after);
    log('config.changed', `${c.kind} · ${c.subject}: ${c.before} → ${c.after}`, { from: c.before, to: c.after, reason: c.reason.trim() });
  }
  return done();
}

function applyChange(next: Db, key: string, after: string) {
  const [kind, ...rest] = key.split(':');
  // Rules are stored as the number ("5 days" → "5") or the label ("Critical").
  if (kind === 'rule') next.config.rules[rest[0]] = after.match(/^\d+/)?.[0] ?? after;
  if (kind === 'perm') next.config.permissions[`${rest[0]}:${rest[1]}`] = after;
  if (kind === 'role') next.config.roles[rest[0]] = after;
  if (kind === 'ref') {
    const list = rest[0] as keyof Db['config']['reference'];
    if (!next.config.reference[list].includes(after)) next.config.reference[list].push(after);
  }
}

/** The second administrator approves a pending change; it takes effect now. */
export function approveConfigChange(db: Db, actor: Person, now: string, id: string): Result {
  if (!can(actor, 'admin.configure')) return forbidden('approve changes');
  const c = db.configChanges.find((x) => x.id === id);
  if (!c) return fail('not_found', `${id} doesn't exist.`);
  if (c.status !== 'Pending approval') return fail('invalid_state', 'This change isn’t waiting for approval.');
  if (c.by === actor.id) return fail('forbidden', 'You can’t approve your own change.');
  const { next, log, done } = tx(db, actor, now);
  next.configChanges = next.configChanges.map((x) => (x.id === id ? { ...x, status: 'Applied', approverId: actor.id, decidedAt: now } : x));
  applyChange(next, c.key, c.after);
  log('config.changed', `${c.kind} · ${c.subject}: ${c.before} → ${c.after} · approved`, { from: c.before, to: c.after, reason: c.reason });
  return done();
}

/** The person who asked for a pending change takes it back. */
export function withdrawConfigChange(db: Db, actor: Person, now: string, id: string): Result {
  const c = db.configChanges.find((x) => x.id === id);
  if (!c) return fail('not_found', `${id} doesn't exist.`);
  if (c.by !== actor.id) return forbidden('withdraw this change');
  if (c.status !== 'Pending approval') return fail('invalid_state', 'Only a pending change can be withdrawn.');
  const { next, log, done } = tx(db, actor, now);
  next.configChanges = next.configChanges.map((x) => (x.id === id ? { ...x, status: 'Withdrawn', decidedAt: now } : x));
  log('config.change_withdrawn', `${c.kind} · ${c.subject}: change withdrawn`, { from: c.before, to: c.after });
  return done();
}

/** Records a denied attempt to open a restricted record (D-033: "the attempt is recorded"). Nothing about the record is returned. */
export function recordDenied(db: Db, actor: Person, now: string, ref: string): Result {
  const { log, done } = tx(db, actor, now);
  log('access.denied', 'Opened a restricted link', { ref });
  return done();
}
