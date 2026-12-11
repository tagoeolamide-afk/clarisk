// T10 Administration: what an administrator can configure. The permission matrix shown here mirrors access.ts
// (IA §4.3); a change is recorded and, when sensitive, waits for a second administrator (AD-02). In the
// prototype an approved change is logged but doesn't rewire access.ts: the brief's rules stay in force.
import type { Role } from './people';
import type { Config, Department } from './types';
import { branches, departments } from './people';

export const roleOrder: Role[] = ['employee', 'deptHead', 'riskOfficer', 'actionOwner', 'executive', 'admin'];
export const roleColumn: Record<Role, string> = {
  employee: 'Employee',
  deptHead: 'Dept head',
  riskOfficer: 'Risk officer',
  actionOwner: 'Action owner',
  executive: 'Executive',
  admin: 'Admin',
};
export const roleTitle: Record<Role, string> = {
  employee: 'Employee',
  deptHead: 'Departmental head',
  riskOfficer: 'Risk & compliance officer',
  actionOwner: 'Action owner',
  executive: 'Executive',
  admin: 'Administrator',
};
/** Each role's data scope (IA §4.2), shown from the column header. */
export const roleScope: Record<Role, string> = {
  employee: 'Their own reports, as a status track.',
  deptHead: 'Incidents and actions in their department or branch; investigation only if assigned.',
  riskOfficer: 'Every incident, investigation and action.',
  actionOwner: 'Their own actions and a summary of the incidents behind them.',
  executive: 'Every incident as a summary, and analytics. No investigation content.',
  admin: 'Configuration only. No incidents or investigation content.',
};
/** People each role covers in the organisation (500 staff, 15 branches; fictional). */
export const roleHeadcount: Record<Role, { count: number; who: string }> = {
  employee: { count: 500, who: 'all 500 staff' },
  deptHead: { count: 23, who: '23 departmental heads: 8 department heads and 15 branch managers scoped to their branch (D-036)' },
  riskOfficer: { count: 6, who: '6 risk & compliance officers' },
  actionOwner: { count: 120, who: 'about 120 staff who currently own an action' },
  executive: { count: 6, who: '6 executives' },
  admin: { count: 2, who: '2 administrators' },
};

/** Allowed · Scoped (the scope is written in) · Not allowed. `locked`: required by the brief, can't be changed. */
export type Cell = { value: string; locked?: boolean };
export type PermissionRow = { key: string; label: string; cells: Record<Role, Cell>; options: string[] };
export type PermissionGroup = { name: string; rows: PermissionRow[] };

const A = 'Allowed';
const N = 'Not allowed';
const row = (key: string, label: string, options: string[], ...v: (string | [string, true])[]): PermissionRow => ({
  key,
  label,
  options,
  cells: Object.fromEntries(roleOrder.map((r, i) => [r, Array.isArray(v[i]) ? { value: v[i][0], locked: true } : { value: v[i] as string }])) as Record<Role, Cell>,
});
const L = (x: string): [string, true] => [x, true];
const own = [A, 'Own department', N];

export const permissionGroups: PermissionGroup[] = [
  {
    name: 'Incidents',
    rows: [
      row('incident.create', 'Create incident', [A, N], L(A), A, A, A, A, A),
      row('incident.viewOthers', 'View others’ records', [A, 'Department', 'Summary', N], N, 'Department', L(A), 'Linked, summary', 'Summary', N),
      row('investigation.view', 'View investigation content', [A, 'If assigned', N], L(N), 'If assigned', L(A), N, N, L(N)),
    ],
  },
  {
    name: 'Triage & investigation',
    rows: [
      row('incident.classify', 'Classify and set severity', [A, N], N, N, L(A), N, N, N),
      row('incident.assignInvestigator', 'Assign investigator', [A, N], N, N, A, N, N, N),
      row('investigation.editFindings', 'Edit findings and root cause', [A, 'If assigned', N], N, N, 'If assigned', N, N, N),
      row('ai.review', 'Review AI suggestions', [A, N], N, N, L(A), N, N, N),
    ],
  },
  {
    name: 'Actions',
    rows: [
      row('action.create', 'Create action', own, N, 'Own department', A, N, N, N),
      row('action.updateOwn', 'Update own action and submit evidence', ['Own actions', N], L('Own actions'), L('Own actions'), L('Own actions'), L('Own actions'), L('Own actions'), L('Own actions')),
      row('action.approve', 'Return or approve evidence', [A, 'Own department', 'Not their own', N], N, L('Department, not own'), L('Not their own'), N, N, N),
      row('action.reject', 'Reject action', [A, 'Own department', 'Not their own', N], N, 'Own department', 'Not their own', N, N, N),
    ],
  },
  {
    name: 'Oversight',
    rows: [
      row('incident.escalate', 'Escalate', own, N, 'Own department', A, N, N, N),
      row('incident.close', 'Close incident', own, N, N, L(A), N, N, N),
      row('analytics.view', 'View analytics', [A, 'Department', N], N, 'Department', A, N, A, N),
    ],
  },
  {
    name: 'Administration',
    rows: [row('admin.configure', 'Configure the system', [A, N], N, N, N, N, N, L(A))],
  },
];

export const cellValue = (c: Config, row: PermissionRow, role: Role) => c.permissions[`${row.key}:${role}`] ?? row.cells[role].value;

/* ── Workflow rules (all values fictional placeholders, O-003) ─────────────────── */

export type Unit = 'working hours' | 'working days' | 'days' | 'severity';
export type RuleDef = { key: string; group: RuleGroup; before: string; after?: string; unit: Unit; sensitive?: boolean; initial: string };
export type RuleGroup = 'Review timing' | 'Escalation' | 'Reminders';

export const ruleGroups: { name: RuleGroup; note: string; sensitive?: boolean }[] = [
  { name: 'Review timing', note: '“Waiting long” flags in the Review queue' },
  { name: 'Escalation', note: 'Prompts and reminders · sensitive', sensitive: true },
  { name: 'Reminders', note: 'For action owners and heads' },
];

export const ruleDefs: RuleDef[] = [
  { key: 'triageWait', group: 'Review timing', before: 'Flag triage as waiting long after', unit: 'working hours', initial: '4' },
  { key: 'evidenceWait', group: 'Review timing', before: 'Flag evidence review after', unit: 'working days', initial: '2' },
  { key: 'closureWait', group: 'Review timing', before: 'Flag ready-for-closure after', unit: 'working days', initial: '2' },
  { key: 'escalateSeverity', group: 'Escalation', before: 'Prompt to escalate when severity is', unit: 'severity', sensitive: true, initial: 'Critical' },
  { key: 'escalateOverdue', group: 'Escalation', before: 'Prompt when an action is overdue by more than', unit: 'days', sensitive: true, initial: '5' },
  { key: 'ackReminder', group: 'Escalation', before: 'Remind the recipient if not acknowledged within', unit: 'working hours', sensitive: true, initial: '4' },
  { key: 'ownerReminder', group: 'Reminders', before: 'Remind the owner', after: 'before the due date', unit: 'working days', initial: '2' },
  { key: 'replyBy', group: 'Reminders', before: 'Default reply-by for update requests:', unit: 'working days', initial: '3' },
  { key: 'replyReminder', group: 'Reminders', before: 'Remind about an overdue reply after', unit: 'working days', initial: '1' },
];

/** "4 working hours", "1 working day", "Critical". */
export function ruleText(def: RuleDef, value: string) {
  if (def.unit === 'severity') return value;
  const n = Number(value);
  const unit = n === 1 ? def.unit.replace(/s$/, '').replace('hours', 'hour').replace('days', 'day') : def.unit;
  return `${n} ${unit}`;
}

export const severityDefinitions = [
  { level: 'Critical', text: 'Placeholder: stops a core service or exposes customer data; regulator may need to be told.', example: 'Card data readable by a third party.' },
  { level: 'High', text: 'Placeholder: affects many customers or a branch for hours, or a material loss.', example: 'Payment transfers failing across branches.' },
  { level: 'Medium', text: 'Placeholder: limited impact with a workaround.', example: 'One ATM out of service.' },
  { level: 'Low', text: 'Placeholder: minor, no customer impact.', example: 'Branch printers offline.' },
];

export function initialConfig(): Config {
  return {
    rules: Object.fromEntries(ruleDefs.map((d) => [d.key, d.initial])),
    permissions: {},
    roles: {},
    reference: {
      categories: ['Operational', 'Cybersecurity', 'Fraud', 'Internal control', 'Compliance', 'Customer complaint'],
      departments: departments.map((d) => d.name as Department),
      branches: [...branches],
    },
  };
}

/** Which changes need a second administrator (AD-02). */
export const isSensitive = (key: string) =>
  key.startsWith('perm:') || key.startsWith('role:') || (key.startsWith('rule:') && !!ruleDefs.find((d) => `rule:${d.key}` === key)?.sensitive);
