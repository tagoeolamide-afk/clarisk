// What a reporter is allowed to know about their own report (IA §4.2, D-019): four stages, their dates,
// the outcome note and what they added. Never severity, investigator, findings, cause or actions.
import type { ReporterStage } from '../../components/ui';
import type { Db, Incident } from '../../domain/types';

export type StageStep = { stage: ReporterStage; at?: string; state: 'done' | 'current' | 'todo' };

const ORDER: ReporterStage[] = ['Reported', 'Under review', 'Under investigation', 'Resolved'];

export function stageOf(i: Incident): ReporterStage {
  switch (i.status) {
    case 'Reported':
      return 'Reported';
    case 'In triage':
      return 'Under review';
    case 'Closed':
      return i.outcome === 'Resolved' ? 'Resolved' : 'Closed';
    default:
      return 'Under investigation';
  }
}

/** When each stage was reached, from the audit trail (the reporter never sees the trail itself). */
export function stageTimeline(i: Incident, db: Db): StageStep[] {
  const events = db.audit.filter((e) => e.ref === i.ref);
  const lastOf = (type: string) => events.filter((e) => e.type === type).at(-1)?.at;
  const triaged = lastOf('incident.triaged') ?? i.triagedAt;
  const reachedAt: Record<string, string | undefined> = {
    Reported: i.reportedAt,
    'Under review': lastOf('incident.triage_started') ?? (i.status === 'In triage' ? undefined : triaged),
    'Under investigation': i.status === 'Closed' && !triaged ? undefined : (lastOf('incident.reopened') ?? triaged),
    Resolved: i.closure?.at,
  };
  const current = stageOf(i);
  const last = current === 'Closed' ? 'Resolved' : current;
  const idx = ORDER.indexOf(last);
  return ORDER.map((stage, n) => ({
    stage: n === 3 && current === 'Closed' ? 'Closed' : stage,
    at: n <= idx ? reachedAt[stage] : undefined,
    // 'Reported' is an event, so it is done as soon as it happens; the final stage is done once reached.
    state: n === 0 || n < idx || (n === idx && n === 3) ? 'done' : n === idx ? 'current' : 'todo',
  }));
}

export const stageCopy: Record<ReporterStage, string> = {
  Reported: 'We received your report.',
  'Under review': 'The risk & compliance team is reviewing your report.',
  'Under investigation': 'A specialist is looking into what happened. You don’t need to do anything.',
  Resolved: 'Your report has been resolved. See the outcome above.',
  Closed: 'Your report has been closed. See the outcome above.',
};

/** "Updates for you": the stages reached, newest first. */
export const updatesFor = (i: Incident, db: Db) =>
  stageTimeline(i, db)
    .filter((s) => s.state !== 'todo' && s.at)
    .reverse();

export const isInProgress = (i: Incident) => i.status !== 'Closed';
