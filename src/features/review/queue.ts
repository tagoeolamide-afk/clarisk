// The review queue (wireframe 04): what needs a decision from this person, in three groups.
// Derived from the records only, so it is always in step with what other roles have done.
import { person, type Person } from '../../domain/people';
import { can } from '../../domain/access';
import { daysOverdue, isOverdue } from '../../domain/derive';
import type { Action, Db, Incident, Severity } from '../../domain/types';
import { toMs } from '../../domain/time';

export type QueueGroup = 'triage' | 'evidence' | 'closure';

export type QueueItem = {
  group: QueueGroup;
  key: string;
  /** Incident or action reference shown in the first column. */
  ref: string;
  incident: Incident;
  action?: Action;
  title: string;
  meta: string;
  severity: Severity | null;
  since: string;
  waitingMins: number;
  waitingLong: boolean;
  overdueDays: number;
  /** Your own evidence: there is no button, another reviewer decides (D-018). */
  ownWork: boolean;
};

/** "Waiting long" thresholds (O-003 placeholder): 4 hours for a new report, 2 days for evidence or closure. */
export const LONG_WAIT: Record<QueueGroup, number> = { triage: 4 * 60, evidence: 2 * 24 * 60, closure: 2 * 24 * 60 };

const mins = (from: string, to: string) => Math.max(0, Math.round((toMs(to) - toMs(from)) / 60_000));

/** "20 min", "5 h", "1 day", "3 days". */
export function waited(m: number) {
  if (m < 60) return `${m} min`;
  if (m < 24 * 60) return `${Math.floor(m / 60)} h`;
  const d = Math.floor(m / (24 * 60));
  return `${d} ${d === 1 ? 'day' : 'days'}`;
}

const ownerName = (id: string, me: Person) => (id === me.id ? `you (${me.short})` : person(id).short);

export type Filters = { place: string; category: string; severity: string };
export const noFilters: Filters = { place: '', category: '', severity: '' };

function matches(i: Incident, f: Filters) {
  if (f.place && i.branch !== f.place && i.department !== f.place) return false;
  if (f.category && (i.category ?? i.reporterCategory) !== f.category) return false;
  if (f.severity && i.severity !== f.severity) return false;
  return true;
}

/** Which groups this person sees at all. A head only reviews evidence; triage and closure are absent, not locked (R-03). */
export function groupsFor(me: Person): QueueGroup[] {
  if (me.role === 'riskOfficer') return ['triage', 'evidence', 'closure'];
  if (me.role === 'deptHead') return ['evidence'];
  return [];
}

export function buildQueue(db: Db, me: Person, now: string, f: Filters = noFilters): Record<QueueGroup, QueueItem[]> {
  const groups = groupsFor(me);
  const out: Record<QueueGroup, QueueItem[]> = { triage: [], evidence: [], closure: [] };
  const incidents = Object.values(db.incidents);

  if (groups.includes('triage')) {
    for (const i of incidents) {
      if ((i.status !== 'Reported' && i.status !== 'In triage') || !matches(i, f)) continue;
      const w = mins(i.reportedAt, now);
      out.triage.push({
        group: 'triage',
        key: i.ref,
        ref: i.ref,
        incident: i,
        title: i.title,
        meta: `${i.branch} · Reporter’s view: ${i.reporterCategory}${i.status === 'In triage' ? ' · In triage' : ''}`,
        severity: null,
        since: i.reportedAt,
        waitingMins: w,
        waitingLong: w > LONG_WAIT.triage,
        overdueDays: 0,
        ownWork: false,
      });
    }
    out.triage.sort((a, b) => b.waitingMins - a.waitingMins);
  }

  if (groups.includes('evidence')) {
    for (const a of Object.values(db.actions)) {
      if (a.status !== 'Evidence submitted') continue;
      const i = db.incidents[a.incidentRef];
      if (!i || !matches(i, f)) continue;
      if (me.role === 'deptHead' && a.department !== me.department) continue;
      const v = a.evidence[a.evidence.length - 1];
      const since = v?.submittedAt ?? a.createdAt;
      const w = mins(since, now);
      const own = a.ownerId === me.id;
      out.evidence.push({
        group: 'evidence',
        key: a.id,
        ref: a.id,
        incident: i,
        action: a,
        title: a.title,
        meta: `${i.ref} · ${i.category ?? i.department} · Owner: ${ownerName(a.ownerId, me)}${v ? ` · v${v.v}` : ''}`,
        severity: i.severity,
        since,
        waitingMins: w,
        waitingLong: w > LONG_WAIT.evidence,
        overdueDays: isOverdue(a, now) ? daysOverdue(a, now) : 0,
        ownWork: own || !can(me, 'action.approve', { action: a }),
      });
    }
    // Critical first, then oldest (R-05).
    const crit = (x: QueueItem) => (x.severity === 'Critical' ? 0 : 1);
    out.evidence.sort((a, b) => crit(a) - crit(b) || b.waitingMins - a.waitingMins);
  }

  if (groups.includes('closure')) {
    for (const i of incidents) {
      if (i.status !== 'Pending closure' || !matches(i, f)) continue;
      const acts = Object.values(db.actions).filter((a) => a.incidentRef === i.ref);
      const ready = [...db.audit].reverse().find((e) => e.ref === i.ref && e.type === 'incident.ready_for_closure');
      const since = ready?.at ?? i.triagedAt ?? i.reportedAt;
      const w = mins(since, now);
      const approved = acts.filter((a) => a.status === 'Approved').length;
      out.closure.push({
        group: 'closure',
        key: i.ref,
        ref: i.ref,
        incident: i,
        title: i.title,
        meta: `${i.branch === 'Head office' ? i.department : i.branch} · ${i.category ?? '—'} · ${approved} of ${acts.length} ${acts.length === 1 ? 'action' : 'actions'} approved`,
        severity: i.severity,
        since,
        waitingMins: w,
        waitingLong: w > LONG_WAIT.closure,
        overdueDays: 0,
        ownWork: false,
      });
    }
    out.closure.sort((a, b) => b.waitingMins - a.waitingMins);
  }
  return out;
}

export const queueTotal = (q: Record<QueueGroup, QueueItem[]>) => q.triage.length + q.evidence.length + q.closure.length;
