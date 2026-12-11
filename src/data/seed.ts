// The organisation's incident log as the demo opens (D-157), built deterministically so it is identical every run.
//
// Two parts:
// 1. NAMED records, copied from the approved hi-fi frames (T01, T02, T05, T06, My Reports): INC-0011…INC-0043.
// 2. GENERATED records that make the approved figures add up (tested in seed.test.ts):
//    150 incidents = Open 40 · Under investigation 25 · Closed 85; Critical 12 (2 open);
//    18 overdue actions on 9 Dec across 7 of 8 departments (5·4·3·2·2·1·1·0); Operations 34 incidents;
//    High + Branch 04 = exactly 5 incidents with 3 open actions, 1 overdue, on 5 Dec.
// INC-0042 itself is not here: the story creates it through the real rules (scenarios.ts).
//
// References: INC-0001…INC-0043 is the current series (Aug–Dec 2026). The approved screens show INC-0043 as the newest
// record while the total is 150, so the 107 older records keep the reference they had in the log the module replaced:
// INC-L001…INC-L107 (Jan–Jul 2026, "Imported"). Logged as D-162.
import type { Action, Category, Db, Department, Incident, IncidentStatus, Outcome, Severity } from '../domain/types';
import { addDays, addMinutes } from '../domain/time';
import { person } from '../domain/people';
import { initialConfig } from '../domain/config';

type Named = Partial<Incident> & Pick<Incident, 'ref' | 'title' | 'status' | 'branch' | 'department' | 'reportedAt' | 'reportedBy'>;

const blankInvestigation = () => ({ findings: '', keyEvents: [], files: [] });

function incident(n: Named): Incident {
  return {
    description: n.description ?? `${n.title}. Reported at ${n.branch}.`,
    reporterCategory: n.reporterCategory ?? n.category ?? 'Not sure',
    category: null,
    severity: null,
    investigatorId: null,
    occurredAt: n.occurredAt ?? addMinutes(n.reportedAt, -45),
    evidence: [],
    addedInfo: [],
    investigation: blankInvestigation(),
    ai: [],
    related: [],
    ...n,
  } as Incident;
}

function action(a: Partial<Action> & Pick<Action, 'id' | 'incidentRef' | 'title' | 'ownerId' | 'reviewerId' | 'dueDate' | 'status' | 'createdAt'>): Action {
  return {
    description: a.title,
    evidenceRequired: [],
    department: person(a.ownerId).department,
    createdBy: a.reviewerId,
    evidence: [],
    notes: [],
    ...a,
  } as Action;
}

/** "USB device policy breach" stays "USB …"; "Till cash variance" becomes "till cash variance". */
const latest = (a: string, b: string) => (a > b ? a : b);
const lowerFirst = (t: string) => (/^[A-Z]{2}/.test(t) ? t : t.charAt(0).toLowerCase() + t.slice(1));
const rc = (text: string, state: 'Suspected' | 'Confirmed', by: string, at: string) => ({ text, state, by, at });
const closed = (outcome: Outcome, by: string, at: string, comment = 'Actions completed and verified.') => ({
  outcome,
  closure: { outcome, comment, reporterNote: outcome === 'Resolved' ? 'The issue has been fixed. Thank you for reporting it.' : comment, by, at },
});

/* ── 1. Named records (hi-fi) ───────────────────────────────────────────── */

const named: Incident[] = [
  // D-173: a realistic queue. Reports made after the story's day; a journey before them doesn't see them (asOf).
  incident({ ref: 'INC-0047', title: 'Customer charged twice for one card payment', status: 'Reported', branch: 'Branch 02', department: 'Cards & payments', reportedAt: '2026-12-10T11:20', reportedBy: 'joy', reporterCategory: 'Customer complaint' }),
  incident({ ref: 'INC-0046', title: 'Vault log not signed at close of day', status: 'Reported', branch: 'Branch 07', department: 'Operations', reportedAt: '2026-12-09T14:30', reportedBy: 'tobi', reporterCategory: 'Internal control' }),
  incident({ ref: 'INC-0045', title: 'Repeated failed logins on a staff account', status: 'In triage', branch: 'Head office', department: 'Customer service', reportedAt: '2026-12-05T08:40', reportedBy: 'ibrahim', reporterCategory: 'Cybersecurity' }),
  incident({ ref: 'INC-0044', title: 'ATM dispensed less cash than recorded', status: 'Reported', branch: 'Branch 11', department: 'Cards & payments', reportedAt: '2026-12-04T16:10', reportedBy: 'mary', reporterCategory: 'Not sure' }),
  incident({ ref: 'INC-0043', title: 'Phishing email reported', status: 'Reported', branch: 'Branch 07', department: 'Operations', reportedAt: '2026-12-02T12:25', reportedBy: 'tobi', reporterCategory: 'Cybersecurity' }),
  incident({ ref: 'INC-0041', title: 'Branch 06 printers offline', status: 'Remediation', branch: 'Branch 06', department: 'IT', reportedAt: '2026-12-01T10:05', reportedBy: 'joy', category: 'Operational', severity: 'Low', investigatorId: 'ngozi', triagedAt: '2026-12-01T11:30', investigation: { ...blankInvestigation(), rootCause: rc('Print server certificate expired.', 'Confirmed', 'ngozi', '2026-12-01T14:00') } }),
  incident({ ref: 'INC-0040', title: 'Customer data emailed to wrong recipient', status: 'Reported', branch: 'Head office', department: 'Customer service', reportedAt: '2026-12-02T09:45', reportedBy: 'ibrahim', reporterCategory: 'Cybersecurity' }),
  incident({ ref: 'INC-0039', title: 'Card skimming device found on ATM', status: 'In triage', branch: 'Branch 11', department: 'Cards & payments', reportedAt: '2026-12-02T07:45', reportedBy: 'mary', reporterCategory: 'Fraud' }),
  incident({ ref: 'INC-0038', title: 'Switch timeout', status: 'Remediation', branch: 'Head office', department: 'IT', reportedAt: '2026-11-18T09:20', reportedBy: 'musa', category: 'Operational', severity: 'Medium', investigatorId: 'tunde', triagedAt: '2026-11-18T13:00', investigation: { ...blankInvestigation(), rootCause: rc('Switch connection pool too small for month-end volume.', 'Suspected', 'tunde', '2026-11-20T10:00') } }),
  incident({ ref: 'INC-0037', title: 'Cash deposit machine jam', status: 'Closed', branch: 'Branch 03', department: 'Operations', reportedAt: '2026-11-16T14:10', reportedBy: 'segun', category: 'Operational', severity: 'Low', investigatorId: 'ngozi', triagedAt: '2026-11-17T09:00', investigation: { ...blankInvestigation(), rootCause: rc('Worn feed roller.', 'Confirmed', 'ngozi', '2026-11-18T10:00') }, ...closed('Resolved', 'ngozi', '2026-11-25T16:00') }),
  incident({ ref: 'INC-0036', title: 'Card data exposure', status: 'Remediation', branch: 'Head office', department: 'IT', reportedAt: '2026-11-14T16:40', reportedBy: 'musa', category: 'Cybersecurity', severity: 'Critical', investigatorId: 'amaka', triagedAt: '2026-11-14T17:30', investigation: { ...blankInvestigation(), findings: 'A misconfigured reporting export made masked card data readable to a vendor account.', rootCause: rc('Vendor account given read access to an unmasked export.', 'Suspected', 'amaka', '2026-11-17T12:00') } }), // escalated by the story at 2 Dec 11:20 (J8)
  incident({ ref: 'INC-0035', title: 'Unauthorised account access', status: 'Under investigation', branch: 'Branch 04', department: 'Cards & payments', reportedAt: '2026-11-10T11:05', reportedBy: 'halima', category: 'Fraud', severity: 'High', investigatorId: 'tunde', triagedAt: '2026-11-10T15:00' }),
  incident({ ref: 'INC-0034', title: 'Vault cash variance', status: 'Remediation', branch: 'Branch 08', department: 'Finance', reportedAt: '2026-11-08T17:30', reportedBy: 'emeka', category: 'Internal control', severity: 'High', investigatorId: 'ngozi', triagedAt: '2026-11-09T10:00', investigation: { ...blankInvestigation(), rootCause: rc('Dual control skipped at end-of-day count.', 'Suspected', 'ngozi', '2026-11-12T11:00') } }),
  incident({ ref: 'INC-0031', title: 'Payment switch failure', status: 'Closed', branch: 'Branch 02', department: 'IT', reportedAt: '2026-10-28T09:50', reportedBy: 'joy', category: 'Operational', severity: 'Medium', investigatorId: 'tunde', triagedAt: '2026-10-28T12:00', investigation: { ...blankInvestigation(), rootCause: rc('Switch patch applied without a restart window.', 'Confirmed', 'tunde', '2026-10-30T10:00') }, ...closed('Resolved', 'tunde', '2026-11-06T15:00') }),
  incident({ ref: 'INC-0027', title: 'Customer queue system down', status: 'Closed', branch: 'Branch 04', department: 'Operations', reportedAt: '2026-10-14T09:30', reportedBy: 'chidi', reporterCategory: 'Operational', category: 'Operational', severity: 'Medium', investigatorId: 'ngozi', triagedAt: '2026-10-14T12:00', investigation: { ...blankInvestigation(), rootCause: rc('Queue display controller failed after a power cut.', 'Confirmed', 'ngozi', '2026-10-16T10:00') }, ...closed('Resolved', 'ngozi', '2026-10-20T15:10') }),
  incident({ ref: 'INC-0025', title: 'Branch 04 network outage', status: 'Closed', branch: 'Branch 04', department: 'IT', reportedAt: '2026-10-21T08:40', reportedBy: 'segun', category: 'Operational', severity: 'High', investigatorId: 'amaka', triagedAt: '2026-10-21T10:00', investigation: { ...blankInvestigation(), rootCause: rc('Fibre cut by road works outside the branch.', 'Confirmed', 'amaka', '2026-10-22T09:00') }, ...closed('Resolved', 'amaka', '2026-10-30T16:00') }),
  incident({ ref: 'INC-0021', title: 'ATM card capture fault', status: 'Remediation', branch: 'Branch 04', department: 'Operations', reportedAt: '2026-10-08T13:15', reportedBy: 'segun', category: 'Operational', severity: 'High', investigatorId: 'amaka', triagedAt: '2026-10-08T16:00', investigation: { ...blankInvestigation(), rootCause: rc('Card reader firmware fault on ATM 2.', 'Confirmed', 'amaka', '2026-10-12T10:00') } }),
  incident({ ref: 'INC-0017', title: 'Teller cash shortage', status: 'Closed', branch: 'Branch 04', department: 'Operations', reportedAt: '2026-09-22T17:05', reportedBy: 'segun', category: 'Internal control', severity: 'High', investigatorId: 'tunde', triagedAt: '2026-09-23T09:00', investigation: { ...blankInvestigation(), rootCause: rc('Counting error at shift handover.', 'Confirmed', 'tunde', '2026-09-25T10:00') }, ...closed('Resolved', 'tunde', '2026-10-02T15:00') }),
  incident({ ref: 'INC-0011', title: 'Suspicious email received', status: 'Closed', branch: 'Branch 04', department: 'Operations', reportedAt: '2026-08-05T11:20', reportedBy: 'chidi', reporterCategory: 'Cybersecurity', category: 'Cybersecurity', severity: 'Low', investigatorId: 'ngozi', triagedAt: '2026-08-05T14:00', investigation: { ...blankInvestigation(), rootCause: rc('Phishing attempt; no link was clicked.', 'Confirmed', 'ngozi', '2026-08-06T09:00') }, ...closed('Resolved', 'ngozi', '2026-08-06T15:00') }),
];

const namedActions: Action[] = [
  action({ id: 'ACT-0041-1', incidentRef: 'INC-0041', title: 'Renew the print server certificate and add an expiry alert', ownerId: 'musa', reviewerId: 'ngozi', dueDate: '2026-12-12', status: 'In progress', createdAt: '2026-12-01T14:10' }),
  action({ id: 'ACT-0038-1', incidentRef: 'INC-0038', title: 'Resize the switch connection pool for month-end volume', ownerId: 'amaka', reviewerId: 'tunde', dueDate: '2026-12-10', status: 'Evidence submitted', createdAt: '2026-11-20T11:00', evidence: [{ v: 1, files: [{ name: 'pool-config-change.pdf', size: 214_000, addedBy: 'amaka', addedAt: '2026-12-01T15:00' }], note: 'Pool resized; month-end load test attached.', submittedBy: 'amaka', submittedAt: '2026-12-01T15:00' }] }),
  action({ id: 'ACT-0036-1', incidentRef: 'INC-0036', title: 'Revoke the vendor account’s access to card exports', ownerId: 'musa', reviewerId: 'amaka', dueDate: '2026-12-11', status: 'In progress', createdAt: '2026-11-17T12:30' }),
  action({ id: 'ACT-0036-2', incidentRef: 'INC-0036', title: 'Mask card numbers in every reporting export', ownerId: 'musa', reviewerId: 'amaka', dueDate: '2026-12-15', status: 'Not started', createdAt: '2026-11-17T12:40' }),
  action({ id: 'ACT-0034-1', incidentRef: 'INC-0034', title: 'Enforce dual control at the end-of-day vault count', ownerId: 'emeka', reviewerId: 'ngozi', dueDate: '2026-12-18', status: 'In progress', createdAt: '2026-11-12T11:30' }),
  action({ id: 'ACT-0021-1', incidentRef: 'INC-0021', title: 'Take ATM 2 out of service until the reader is fixed', ownerId: 'fatima', reviewerId: 'amaka', dueDate: '2026-10-10', status: 'Approved', createdAt: '2026-10-08T16:30', evidence: [{ v: 1, files: [{ name: 'atm2-out-of-service.jpg', size: 640_000, addedBy: 'fatima', addedAt: '2026-10-09T10:00' }], note: 'ATM 2 switched off and signed.', submittedBy: 'fatima', submittedAt: '2026-10-09T10:00', decision: { type: 'approved', by: 'amaka', at: '2026-10-09T15:00' } }] }),
  action({ id: 'ACT-0021-2', incidentRef: 'INC-0021', title: 'Replace the card reader on Branch 04 ATM 2', description: 'Owner to finish the replacement and submit evidence.', ownerId: 'musa', reviewerId: 'amaka', dueDate: '2026-11-30', status: 'In progress', createdAt: '2026-10-12T10:30', notes: [
      { at: '2026-11-28T16:00', by: 'musa', text: 'Part on order from supplier.' },
      { at: '2026-12-01T09:15', by: 'musa', kind: 'state', text: 'Marked Blocked: The supplier has not delivered the replacement reader. Needs: Procurement to chase the supplier, or approval to use the spare reader from Branch 07.' },
    ],
    // D-187: shows a blocked action in the register, Actions list and dashboard.
    workState: { state: 'Blocked', reason: 'The supplier has not delivered the replacement reader.', needs: 'Procurement to chase the supplier, or approval to use the spare reader from Branch 07.', by: 'musa', at: '2026-12-01T09:15' } }),
  action({ id: 'ACT-0021-3', incidentRef: 'INC-0021', title: 'Update the ATM fault escalation guide', ownerId: 'fatima', reviewerId: 'amaka', dueDate: '2026-12-12', status: 'Not started', createdAt: '2026-10-12T10:40' }),
];

/* ── 2. Generated records ───────────────────────────────────────────────── */

/** Deal n items so each key appears exactly counts[key] times, spread evenly (largest remainder). */
function deal<K extends string>(counts: Record<K, number>): K[] {
  const keys = Object.keys(counts) as K[];
  const total = keys.reduce((s, k) => s + counts[k], 0);
  const used = Object.fromEntries(keys.map((k) => [k, 0])) as Record<K, number>;
  const out: K[] = [];
  for (let i = 0; i < total; i++) {
    let best = keys[0];
    let bestGap = -Infinity;
    for (const k of keys) {
      const gap = (counts[k] * (i + 1)) / total - used[k];
      if (used[k] < counts[k] && gap > bestGap) {
        best = k;
        bestGap = gap;
      }
    }
    used[best]++;
    out.push(best);
  }
  return out;
}

const deptCategories: Record<Department, Category[]> = {
  Operations: ['Operational', 'Internal control', 'Operational'],
  IT: ['Operational', 'Cybersecurity'],
  'Cards & payments': ['Fraud', 'Operational'],
  Finance: ['Internal control', 'Compliance'],
  'Customer service': ['Customer complaint', 'Customer complaint', 'Operational'],
  Compliance: ['Compliance'],
  HR: ['Internal control', 'Compliance'],
  Legal: ['Compliance'],
};
const titles: Record<Category, string[]> = {
  Operational: ['ATM out of service', 'Core banking slowdown', 'Cheque scanner failure', 'Branch generator failure', 'Mobile app login errors', 'Statement batch delayed', 'Cash recycler error', 'Teller system freeze', 'Interbank transfer delay', 'POS terminals offline'],
  Cybersecurity: ['Phishing email clicked', 'Malware alert on a workstation', 'Lost staff laptop', 'Shared password found', 'Suspicious login attempts', 'USB device policy breach'],
  'Internal control': ['Till cash variance', 'Approval limit exceeded', 'Reconciliation break', 'Dual control skipped', 'Unsigned cash transfer', 'Duplicate payment issued'],
  'Customer complaint': ['Long queue complaint', 'Wrong charge on account', 'Card delivery delay', 'Complaint about staff conduct', 'Refund not received', 'Statement error reported'],
  Fraud: ['Forged cheque presented', 'Impersonation call to customer', 'Suspicious transfer pattern', 'Account takeover attempt', 'Counterfeit notes deposited', 'SIM swap fraud attempt'],
  Compliance: ['KYC documents missing', 'Late regulatory return', 'AML alert not reviewed', 'Record retention breach', 'Unlicensed product promotion', 'Consent form not signed'],
};
const reportersByDept: Record<Department, string[]> = {
  Operations: ['tobi', 'segun', 'joy', 'fatima'],
  IT: ['musa', 'joy'],
  'Cards & payments': ['mary', 'halima'],
  Finance: ['emeka'],
  'Customer service': ['ibrahim', 'blessing'],
  Compliance: ['ngozi'],
  HR: ['yusuf'],
  Legal: ['ada'],
};
const ownersByDept: Record<Department, string[]> = {
  Operations: ['fatima', 'segun'],
  IT: ['musa', 'david'],
  'Cards & payments': ['halima'],
  Finance: ['emeka'],
  'Customer service': ['blessing'],
  Compliance: ['ngozi'],
  HR: ['yusuf'],
  Legal: ['ada'],
};
const BRANCHES = [...Array.from({ length: 15 }, (_, i) => `Branch ${String(i + 1).padStart(2, '0')}`), 'Head office'];
const investigatorsCycle = ['amaka', 'ngozi', 'tunde'];

/** Reference and reported time for the 134 generated incidents, newest first. */
function fillerSlots(): { ref: string; reportedAt: string; imported: boolean }[] {
  const namedNumbers = new Set([11, 17, 21, 25, 27, 31, 34, 35, 36, 37, 38, 39, 40, 41, 42, 43]);
  // Anchor dates from the named records; generated ones sit between them.
  const anchors: [number, string][] = [[0, '2026-07-31'], [11, '2026-08-05'], [17, '2026-09-22'], [21, '2026-10-08'], [31, '2026-10-28'], [34, '2026-11-08']];
  const current: { ref: string; reportedAt: string; imported: boolean }[] = [];
  for (let n = 33; n >= 1; n--) {
    if (namedNumbers.has(n)) continue;
    const hi = anchors.find(([a]) => a >= n) ?? anchors[anchors.length - 1];
    const lo = [...anchors].reverse().find(([a]) => a <= n) ?? anchors[0];
    const span = hi[0] - lo[0] || 1;
    const days = Math.round(((n - lo[0]) / span) * ((Date.parse(hi[1]) - Date.parse(lo[1])) / 86_400_000));
    current.push({ ref: `INC-${String(n).padStart(4, '0')}`, reportedAt: `${addDays(lo[1], days)}T${String(8 + (n % 9)).padStart(2, '0')}:${String((n * 7) % 60).padStart(2, '0')}`, imported: false });
  }
  const imported: { ref: string; reportedAt: string; imported: boolean }[] = [];
  for (let k = 107; k >= 1; k--) {
    // L001 = 5 Jan 2026 … L107 = 28 Jul 2026, roughly every 2 days.
    const day = addDays('2026-01-05', Math.round(((k - 1) * 204) / 106));
    imported.push({ ref: `INC-L${String(k).padStart(3, '0')}`, reportedAt: `${day}T${String(8 + (k % 9)).padStart(2, '0')}:${String((k * 11) % 60).padStart(2, '0')}`, imported: true });
  }
  return [...current, ...imported];
}

/** Open actions per department on 9 Dec, from T01 "Overdue actions by department" (Open · Overdue · Oldest overdue). */
export const departmentTargets: Record<Department, { open: number; overdue: number; oldestDays: number }> = {
  Operations: { open: 12, overdue: 5, oldestDays: 8 },
  IT: { open: 10, overdue: 4, oldestDays: 9 },
  'Cards & payments': { open: 7, overdue: 3, oldestDays: 6 },
  Finance: { open: 5, overdue: 2, oldestDays: 4 },
  'Customer service': { open: 6, overdue: 2, oldestDays: 3 },
  Compliance: { open: 3, overdue: 1, oldestDays: 2 },
  HR: { open: 2, overdue: 1, oldestDays: 1 },
  Legal: { open: 1, overdue: 0, oldestDays: 0 },
};
export const SNAPSHOT_DAY = '2026-12-09';

function generate(): { incidents: Incident[]; actions: Action[] } {
  const slots = fillerSlots(); // 134, newest first
  // Status: of the newest 55, every third is Under investigation (18); the rest are Closed. Untriaged reports are only
  // the recent named ones (D-173): a risk team triages within hours, so months-old Open reports would be wrong.
  const statuses: IncidentStatus[] = slots.map((_, i) => {
    if (i >= 55) return 'Closed';
    const g = i % 3 === 2 ? 'U' : 'O';
    if (g === 'O') return 'Closed';
    const u = Math.floor(i / 3); // 18 U-slots → 9 Under investigation, 6 Remediation, 3 Pending closure
    return u < 9 ? 'Under investigation' : u >= 15 ? 'Pending closure' : 'Remediation';
  });
  // T02 investigator picker: open investigations Amaka 3 · Ngozi 2 · Tunde 5 (INC-0035 is Tunde's 5th).
  const uiInvestigators = ['amaka', 'amaka', 'amaka', 'ngozi', 'ngozi', 'tunde', 'tunde', 'tunde', 'tunde'];
  let uiSeen = 0;
  const depts = deal<Department>({ Operations: 27, IT: 25, 'Cards & payments': 21, 'Customer service': 20, Finance: 15, Compliance: 13, HR: 8, Legal: 5 });
  const sevCycle: Severity[] = ['Medium', 'Low', 'High', 'Medium', 'Low', 'Medium', 'High', 'Low'];
  let closedSeen = 0;
  let remSeen = 0;
  const incidents = slots.map((s, i): Incident => {
    const status = statuses[i];
    const department = depts[i];
    const cats = deptCategories[department];
    const category = cats[i % cats.length];
    const pool = titles[category];
    const branch = BRANCHES[(i * 7) % BRANCHES.length];
    const reporters = reportersByDept[department];
    const reportedBy = reporters[i % reporters.length];
    const triaged = status !== 'Reported' && status !== 'In triage';
    let severity: Severity | null = null;
    if (triaged) {
      severity = sevCycle[i % sevCycle.length];
      if (status === 'Closed' && closedSeen++ % 8 === 3 && closedSeen <= 80) severity = 'Critical';
      if (status === 'Remediation' && remSeen++ === 4) severity = 'Critical';
      if (branch === 'Branch 04' && severity === 'High') severity = 'Medium';
    }
    const investigatorId = !triaged ? null : status === 'Under investigation' ? uiInvestigators[uiSeen++] : investigatorsCycle[i % 3];
    const triagedAt = triaged ? addMinutes(s.reportedAt, 26 * 60) : undefined;
    const base = incident({
      ref: s.ref,
      title: `${pool[i % pool.length]}${branch === 'Head office' ? '' : ` at ${branch}`}`,
      description: `${pool[i % pool.length]}. ${s.imported ? 'Imported from the previous incident log.' : 'Reported through the web form.'}`,
      status,
      branch,
      department,
      reportedAt: s.reportedAt,
      reportedBy,
      reporterCategory: i % 4 === 0 ? 'Not sure' : category,
      category: triaged ? category : null,
      severity,
      investigatorId,
      triagedAt,
    });
    if (status === 'Remediation' || status === 'Pending closure' || status === 'Closed') {
      base.investigation.rootCause = rc('Process gap identified during the investigation.', status === 'Closed' ? 'Confirmed' : 'Suspected', investigatorId!, addMinutes(triagedAt!, 48 * 60));
    }
    if (status === 'Closed') {
      const outcome: Outcome = i % 13 === 5 ? 'Duplicate' : i % 9 === 4 ? 'Not an incident' : 'Resolved';
      const at = addMinutes(s.reportedAt, (10 + (i % 12)) * 24 * 60);
      Object.assign(base, closed(outcome, investigatorId!, at < '2026-12-08T16:00' ? at : '2026-12-08T16:00'));
    }
    return base;
  });

  // Actions. Open ones go on generated Remediation incidents; Pending closure and half of Closed get one Approved action.
  const namedOpen = namedActions.filter((a) => a.status !== 'Approved' && a.status !== 'Rejected');
  const actions: Action[] = [];
  const remediation = incidents.filter((x) => x.status === 'Remediation');
  const counters = new Map<string, number>();
  const nextId = (ref: string) => {
    const n = (counters.get(ref) ?? 0) + 1;
    counters.set(ref, n);
    return `ACT-${ref.slice(4)}-${n}`;
  };
  let slot = 0;
  for (const dept of Object.keys(departmentTargets) as Department[]) {
    const t = departmentTargets[dept];
    const mine = namedOpen.filter((a) => a.department === dept);
    const namedOverdue = mine.filter((a) => a.dueDate < SNAPSHOT_DAY);
    const needOpen = t.open - mine.length;
    let needOverdue = t.overdue - namedOverdue.length;
    const oldestCovered = namedOverdue.some((a) => Math.round((Date.parse(SNAPSHOT_DAY) - Date.parse(a.dueDate)) / 86_400_000) === t.oldestDays);
    for (let k = 0; k < needOpen; k++) {
      const inc = remediation[slot++ % remediation.length];
      const owners = ownersByDept[dept];
      let due: string;
      if (needOverdue > 0) {
        // First overdue one sets the department's oldest; the rest are 1…oldest−1 days overdue.
        const days = !oldestCovered && needOverdue === t.overdue - namedOverdue.length ? t.oldestDays : Math.max(1, t.oldestDays - 1 - (k % Math.max(1, t.oldestDays - 1)));
        due = addDays(SNAPSHOT_DAY, -days);
        needOverdue--;
      } else {
        due = addDays(SNAPSHOT_DAY, 2 + ((k * 5) % 20));
      }
      const status: Action['status'] = (['In progress', 'Not started', 'In progress', 'Evidence submitted', 'Changes requested'] as const)[k % 5];
      const createdAt = addMinutes(inc.triagedAt!, 72 * 60);
      const ownerId = owners[k % owners.length];
      const a = action({
        id: nextId(inc.ref),
        incidentRef: inc.ref,
        title: `${['Fix', 'Review', 'Retrain staff on', 'Document', 'Test'][k % 5]} ${lowerFirst(inc.title).replace(/ at Branch \d+$/, '')}`,
        ownerId,
        // Nobody reviews their own work (§4.1).
        reviewerId: inc.investigatorId === ownerId ? 'tunde' : inc.investigatorId!,
        dueDate: due,
        status,
        createdAt,
      });
      if (status === 'Evidence submitted' || status === 'Changes requested') {
        // D-173: evidence arrives in the last week of November, so on the story's days it has waited days, not months.
        const sentAt = latest(createdAt, `2026-11-${24 + (k % 4) + (status === 'Evidence submitted' ? 3 : 0)}T10:00`);
        a.evidence.push({
          v: 1,
          files: [{ name: 'evidence.pdf', size: 180_000, addedBy: a.ownerId, addedAt: sentAt }],
          note: 'Work completed; evidence attached.',
          submittedBy: a.ownerId,
          submittedAt: sentAt,
          decision: status === 'Changes requested' ? { type: 'returned', reason: 'The evidence doesn’t show the change in place.', by: a.reviewerId, at: addMinutes(sentAt, 24 * 60) } : undefined,
        });
      }
      actions.push(a);
    }
  }
  for (const inc of incidents.filter((x) => x.status === 'Pending closure' || (x.status === 'Closed' && x.outcome === 'Resolved' && parseInt(x.ref.slice(-3), 10) % 2 === 0))) {
    const owners = ownersByDept[inc.department].filter((o) => o !== inc.investigatorId);
    if (!owners.length) owners.push('segun');
    const createdAt = addMinutes(inc.triagedAt!, 72 * 60);
    // Pending closure: the last action was approved in late November (D-173), not months ago.
    const pendingSeen = incidents.filter((x) => x.status === 'Pending closure').indexOf(inc);
    const doneAt = inc.closure ? addMinutes(inc.closure.at, -24 * 60) : latest(createdAt, `2026-11-${27 + pendingSeen}T13:00`);
    actions.push(
      action({
        id: nextId(inc.ref),
        incidentRef: inc.ref,
        title: `Fix ${lowerFirst(inc.title)}`,
        ownerId: owners[0],
        reviewerId: inc.investigatorId!,
        dueDate: inc.closure ? addDays(createdAt.slice(0, 10), 10) : addDays(doneAt.slice(0, 10), 3),
        status: 'Approved',
        createdAt,
        evidence: [{ v: 1, files: [{ name: 'completion-evidence.pdf', size: 150_000, addedBy: owners[0], addedAt: doneAt }], note: 'Completed.', submittedBy: owners[0], submittedAt: doneAt, decision: { type: 'approved', by: inc.investigatorId!, at: addMinutes(doneAt, 120) } }],
      }),
    );
  }
  return { incidents, actions };
}

/** Audit history for seeded records: reported, triaged, actions created, closed. Story records get theirs from the rules. */
function seedAudit(incidents: Incident[], actions: Action[]): Db['audit'] {
  const events: Db['audit'] = [];
  let id = 0;
  const push = (e: Omit<Db['audit'][number], 'id'>) => events.push({ id: `S${++id}`, ...e });
  for (const i of incidents) {
    const rep = person(i.reportedBy);
    push({ at: i.reportedAt, actorId: rep.id, role: rep.roleLabel, type: 'incident.reported', ref: i.ref, to: 'Reported', summary: `${i.branch} · ${i.ref.startsWith('INC-L') ? 'imported from the previous log' : 'via the web form'}` });
    if (i.status === 'In triage') push({ at: addMinutes(i.reportedAt, 60), actorId: 'amaka', role: 'Risk & compliance officer', type: 'incident.triage_started', ref: i.ref, from: 'Reported', to: 'In triage', summary: 'Triage started' });
    if (i.triagedAt && i.investigatorId) {
      const inv = person(i.investigatorId);
      push({ at: i.triagedAt, actorId: inv.id, role: inv.roleLabel, type: 'incident.triaged', ref: i.ref, from: 'In triage', to: 'Under investigation', summary: `Category ${i.category} · Severity ${i.severity} · Investigator ${inv.short}` });
    }
    if (i.investigation.rootCause) {
      const r = i.investigation.rootCause;
      push({ at: r.at, actorId: r.by, role: person(r.by).roleLabel, type: 'root_cause.recorded', ref: i.ref, to: r.state, summary: r.text });
    }
    if (i.escalation) push({ at: i.escalation.at, actorId: i.escalation.by, role: person(i.escalation.by).roleLabel, type: 'incident.escalated', ref: i.ref, from: i.status, to: i.status, summary: `Escalated to ${i.escalation.to} · ${i.escalation.urgency}`, reason: i.escalation.reason });
    if (i.closure) push({ at: i.closure.at, actorId: i.closure.by, role: person(i.closure.by).roleLabel, type: 'incident.closed', ref: i.ref, from: 'Pending closure', to: 'Closed', summary: `Incident closed · ${i.closure.outcome}` });
  }
  for (const a of actions) {
    const by = person(a.createdBy);
    push({ at: a.createdAt, actorId: by.id, role: by.roleLabel, type: 'action.created', ref: a.incidentRef, actionId: a.id, to: 'Not started', summary: `Corrective action created · ${a.id}. Owner ${person(a.ownerId).short} (${a.department}) · due ${a.dueDate}` });
    for (const v of a.evidence) {
      push({ at: v.submittedAt, actorId: v.submittedBy, role: person(v.submittedBy).roleLabel, type: 'evidence.submitted', ref: a.incidentRef, actionId: a.id, to: 'Evidence submitted', summary: `${a.id} evidence submitted (v${v.v})` });
      if (v.decision) push({ at: v.decision.at, actorId: v.decision.by, role: person(v.decision.by).roleLabel, type: v.decision.type === 'approved' ? 'action.approved' : 'evidence.returned', ref: a.incidentRef, actionId: a.id, to: v.decision.type === 'approved' ? 'Approved' : 'Changes requested', summary: `${a.id} evidence ${v.decision.type} (v${v.v})`, reason: v.decision.reason });
    }
  }
  // An incident moves to Pending closure when its last action is approved (D-173): the queue counts the wait from here.
  for (const i of incidents.filter((x) => x.status === 'Pending closure')) {
    const at = actions.filter((a) => a.incidentRef === i.ref).flatMap((a) => a.evidence.map((v) => v.decision?.at ?? '')).sort().at(-1);
    if (at) push({ at, actorId: 'system', role: 'System', type: 'incident.ready_for_closure', ref: i.ref, from: 'Remediation', to: 'Pending closure', summary: 'Last open action approved. The incident moved to Pending closure.' });
  }
  return events.sort((a, b) => a.at.localeCompare(b.at));
}

/**
 * Recurring patterns (T08, RP-04): two confirmed, two suggested by the recurrence feed (T09). INC-0042 is listed in
 * the first; it shows once the story has created it. The others are named records plus generated look-alikes.
 */
function seedPatterns(all: Incident[]): Db['patterns'] {
  const like = (title: string, n: number, not: string[] = []) =>
    all.filter((i) => i.title.startsWith(title) && !not.includes(i.ref)).sort((a, b) => b.reportedAt.localeCompare(a.reportedAt)).slice(0, n).map((i) => i.ref);
  return [
    { id: 'PT-1', title: 'Payment switch failures', refs: ['INC-0031', 'INC-0038', 'INC-0042'], state: 'confirmed', basis: 'switch faults', by: 'amaka', at: '2026-12-02T16:00', cause: 'Shared cause under review: switch configuration changes without a rollback test (ACT-0042-1).' },
    { id: 'PT-2', title: 'Cash variances at branches', refs: ['INC-0034', 'INC-0017', ...like('Till cash variance', 1)], state: 'confirmed', basis: 'cash counts', by: 'ngozi', at: '2026-11-12T10:00', cause: 'Dual control skipped at cash counts (ACT-0034-1).' },
    { id: 'PT-3', title: 'Phishing emails to branch staff', refs: ['INC-0043', 'INC-0011', ...like('Phishing email clicked', 2)], state: 'suggested', basis: 'similar sender and wording', by: 'ai', at: '2026-12-02T12:30' },
    { id: 'PT-4', title: 'ATM card reader faults', refs: ['INC-0021', ...like('ATM out of service', 1)], state: 'suggested', basis: 'same ATM model', by: 'ai', at: '2026-10-08T17:00' },
  ];
}

/** The starting log, without INC-0042 (the story creates it). */
export function buildSeed(): Db {
  const { incidents, actions } = generate();
  const all = [...named, ...incidents];
  const allActions = [...namedActions, ...actions];
  return {
    incidents: Object.fromEntries(all.map((i) => [i.ref, i])),
    actions: Object.fromEntries(allActions.map((a) => [a.id, a])),
    drafts: {},
    audit: seedAudit(all, allActions),
    updateRequests: [],
    annotations: [{ id: 'AN-0', date: '2026-11-18', note: 'Switch configuration change at the processor; see INC-0038.', by: 'amaka', at: '2026-11-19T09:30' }],
    patterns: seedPatterns(all),
    insights: {},
    configChanges: [
      { id: 'CH-S1', at: '2026-11-14T09:05', by: 'lawal', kind: 'Rule', key: 'rule:escalateOverdue', subject: 'Prompt when an action is overdue by more than', before: '7 days', after: '5 days', reason: 'Overdue Critical actions were escalated too late.', status: 'Applied', approverId: 'kemi', decidedAt: '2026-11-14T11:20' },
      { id: 'CH-S2', at: '2026-11-25T16:40', by: 'kemi', kind: 'Reference data', key: 'ref:departments', subject: 'Added department “Legal”', before: '—', after: 'Legal', reason: 'New department from 1 Dec.', status: 'Applied', approverId: 'lawal', decidedAt: '2026-11-26T09:00' },
      { id: 'CH-S3', at: '2026-12-03T10:12', by: 'lawal', kind: 'Rule', key: 'rule:replyReminder', subject: 'Remind about an overdue reply after', before: '2 working days', after: '1 working day', reason: 'Replies were arriving after the reply-by date.', status: 'Applied', approverId: 'kemi', decidedAt: '2026-12-03T14:00' },
    ],
    config: initialConfig(),
    nextIncident: 48,
    reservedRefs: ['INC-0042'],
    seq: 0,
  };
}
