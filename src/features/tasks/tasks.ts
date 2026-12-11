// T07 My tasks: everything assigned to the person, in one list ordered by what needs doing now (MT-01).
// Pure, so it is unit-tested. Reviews stay in the Review queue; this list links there instead (MT-05).
import { daysBetween } from '../../domain/time';
import { daysOverdue, isOpenAction, isOverdue } from '../../domain/derive';
import type { Person } from '../../domain/people';
import type { Action, Db, Incident, UpdateRequest } from '../../domain/types';

export type Task =
  | { kind: 'action'; id: string; action: Action }
  | { kind: 'update'; id: string; request: UpdateRequest }
  | { kind: 'investigation'; id: string; incident: Incident };

export type TaskGroupKey = 'attention' | 'week' | 'investigations' | 'waiting' | 'later' | 'done';
export type TaskGroup = { key: TaskGroupKey; title: string; note?: string; items: Task[] };

const titles: Record<TaskGroupKey, [string, string?]> = {
  attention: ['Needs your attention', 'Returned or overdue'],
  week: ['Due this week'],
  investigations: ['Your investigations', 'Assigned to you'],
  waiting: ['Waiting on review', 'Nothing needed from you'],
  later: ['Later'],
  done: ['Done'],
};

export function buildTasks(db: Db, me: Person, now: string): TaskGroup[] {
  const today = now.slice(0, 10);
  const mine = Object.values(db.actions).filter((a) => a.ownerId === me.id);
  const open = mine.filter(isOpenAction);
  const returned = (a: Action) => a.status === 'Changes requested';
  const waiting = (a: Action) => a.status === 'Evidence submitted';

  const attentionActions = open
    .filter((a) => !waiting(a) && (returned(a) || isOverdue(a, now)))
    .sort((a, b) => Number(returned(b)) - Number(returned(a)) || daysOverdue(b, now) - daysOverdue(a, now) || a.id.localeCompare(b.id));
  const requests = db.updateRequests.filter((u) => u.headId === me.id);
  const rest = open.filter((a) => !waiting(a) && !attentionActions.includes(a)).sort((a, b) => a.dueDate.localeCompare(b.dueDate));
  const investigations = Object.values(db.incidents)
    .filter((i) => i.investigatorId === me.id && i.status === 'Under investigation')
    .sort((a, b) => a.reportedAt.localeCompare(b.reportedAt));
  const lastDecision = (a: Action) => a.evidence[a.evidence.length - 1]?.decision?.at ?? a.createdAt;

  const groups: Record<TaskGroupKey, Task[]> = {
    attention: [
      ...requests.filter((u) => !u.reply).sort((a, b) => a.replyBy.localeCompare(b.replyBy)).map((u) => ({ kind: 'update' as const, id: u.id, request: u })),
      ...attentionActions.map((a) => ({ kind: 'action' as const, id: a.id, action: a })),
    ],
    week: rest.filter((a) => daysBetween(today, a.dueDate) <= 7).map((a) => ({ kind: 'action' as const, id: a.id, action: a })),
    investigations: investigations.map((i) => ({ kind: 'investigation' as const, id: i.ref, incident: i })),
    waiting: open.filter(waiting).sort((a, b) => a.dueDate.localeCompare(b.dueDate)).map((a) => ({ kind: 'action' as const, id: a.id, action: a })),
    later: rest.filter((a) => daysBetween(today, a.dueDate) > 7).map((a) => ({ kind: 'action' as const, id: a.id, action: a })),
    done: [
      ...requests.filter((u) => u.reply).map((u) => ({ kind: 'update' as const, id: u.id, request: u, at: u.reply!.at })),
      ...mine.filter((a) => !isOpenAction(a)).map((a) => ({ kind: 'action' as const, id: a.id, action: a, at: lastDecision(a) })),
    ]
      .sort((a, b) => b.at.localeCompare(a.at))
      .map(({ at: _at, ...t }) => t as Task),
  };
  return (Object.keys(groups) as TaskGroupKey[])
    .map((key) => ({ key, title: titles[key][0], note: titles[key][1], items: groups[key] }))
    .filter((g) => g.items.length);
}

/** The button says what to do next (MT-02). */
export function nextStep(a: Action): string {
  if (a.status === 'Changes requested') return `Submit version ${a.evidence.length + 1}`;
  if (a.status === 'In progress') return 'Update progress';
  if (a.status === 'Not started') return 'Start work';
  return 'Open';
}

/** Open work only; Done doesn't count. Used for the page subtitle and the nav. */
export const openTaskCount = (groups: TaskGroup[]) => groups.filter((g) => g.key !== 'done' && g.key !== 'waiting').reduce((n, g) => n + g.items.length, 0);
