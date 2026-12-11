// The INC-0042 story, word for word from the approved hi-fi frames (T03, T04, T05, T06, T09), and the
// deterministic mock AI. AI output here is labelled as mocked in the AI usage summary (D-157).
import type { AISuggestion, Category } from '../domain/types';
import type { ActionInput, ReportInput } from '../domain/lifecycle';

export const STORY_REF = 'INC-0042';
export const STORY_ACTION = 'ACT-0042-1';

/** Samuel's update request to Operations on 9 Dec (T07 Update Request Reply). */
export const requestOps = 'Operations has 5 overdue actions, the oldest more than a week late. Please send a status and a recovery plan.';

export const report0042: ReportInput = {
  title: 'Payment processing failure',
  description:
    'Around 10:15 customer transfers started failing at the counter. The screen showed “Transaction declined – switch error”. Six customers were debited but the transfers did not complete. I informed my supervisor and stopped processing transfers.',
  reporterCategory: 'Not sure',
  occurredAt: '2026-12-02T10:15',
  branch: 'Branch 04',
  location: 'Teller counter 3',
  evidence: [{ name: 'failed-transaction-screen.png', size: 1_258_291, addedBy: '', addedAt: '' }],
};

export const findings0042 =
  'Counter transfers failed between 10:05 and 11:20 with a switch error. Six customers were debited without the transfer completing. The payment switch configuration was changed on 1 Dec at 18:30 during a routine update, and no rollback test was run. Other branches on the same switch route saw two failures.';

export const keyEvents0042 = [
  { when: '2026-12-01T18:30', what: 'Switch configuration change deployed', source: 'Change log' },
  { when: '2026-12-02T10:05', what: 'First failed transfer', source: 'Transaction log' },
  { when: '2026-12-02T10:15', what: 'Teller notices repeated failures', source: 'Reporter' },
  { when: '2026-12-02T10:42', what: 'Incident reported', source: 'System' },
  { when: '2026-12-02T11:20', what: 'Configuration rolled back by IT', source: 'D. Mensah, IT' },
];

export const rootCause0042 = 'Payment switch configuration changed on 1 Dec without a rollback test.';

export const action0042: ActionInput = {
  title: 'Restore the switch configuration and add a rollback test to the change process',
  description: 'Restore the payment switch configuration to its settings from before 1 Dec, and add a rollback test step to the switch change process.',
  evidenceRequired: [
    'The restored configuration',
    'Results of test transactions showing transfers complete',
    'The updated change checklist with a rollback test',
  ],
  ownerId: 'david',
  reviewerId: 'amaka',
  dueDate: '2026-12-09',
};

/** Chidi, 3 Dec 09:12 (My Reports status frames). */
export const addedInfo0042 = 'Two more customers called about transfers that failed from about 10:05, earlier than I first noticed.';

/** Chidi's unfinished report, last saved 4 Dec 09:40 (My Reports list frame). */
export const draftAtm = {
  reporterCategory: 'Operational' as const,
  title: 'ATM retained a customer’s card',
  description: '',
  date: '2026-12-04',
  time: '09:20',
  branch: 'Branch 04',
  location: 'ATM 2',
  evidence: [],
};

/** Approval comment on v2 (T06 Approve). */
export const approveComment0042 = 'Test results confirm transfers complete. Rollback test added to the change checklist.';

export const returnReason0042 = 'The screenshot doesn’t show the fix working. Attach results from test transactions.';

export const closure0042 = {
  comment: 'Switch configuration restored and a rollback test added to the change process (ACT-0042-1). Six affected customers were refunded on 3 Dec.',
  reporterNote:
    'The payment system setting that caused the failure has been corrected, and the affected customers were refunded. Thank you for reporting it quickly.',
  lessons: 'Every switch change needs a rollback test before it is deployed.',
  confirmRootCause: { reason: 'Test transactions on 8 Dec confirmed the rollback fixed the failure.' },
};

export const escalation0036 = {
  to: 'Executive management',
  recipients: ['samuel', 'folake'],
  reason: 'Card data may have been exposed for customers at Head office. Replacing cards and notifying the regulator need executive sign-off today.',
  urgency: 'Urgent' as const,
};

type Draft = Omit<AISuggestion, 'id' | 'state'>;

/** INC-0042's suggestions (T09). The summary is deliberately wrong ("network outage") so TC07 can edit or reject it. */
const ai0042: Draft[] = [
  {
    field: 'category',
    value: 'Operational',
    confidence: 'High',
    reason: 'Counter transfers failing with a payment switch error. Similar to INC-0031 and INC-0038, both Operational.',
  },
  {
    field: 'severity',
    value: 'High',
    confidence: 'Medium',
    reason: 'Six customers were debited without the transfer completing. One branch affected so far.',
  },
  {
    field: 'summary',
    value: 'A network outage stopped counter transfers at Branch 04 for about an hour; six customers were debited.',
    confidence: 'High',
    reason: 'Drafted from the reporter’s account and the transaction log (INC-0042).',
  },
  {
    field: 'recurrence',
    value: '2 similar incidents in 90 days',
    confidence: 'High',
    reason: 'Payment switch failures: INC-0031 (Branch 02) and INC-0038 (Head office).',
    links: ['INC-0031', 'INC-0038'],
  },
  {
    field: 'action',
    value: 'Retrain tellers on handling switch errors',
    confidence: 'Low',
    reason: 'Tellers retried failed transfers several times before reporting.',
  },
];

const keywords: [RegExp, Category][] = [
  [/phish|malware|password|login|hack|virus|data (breach|exposure)|email/i, 'Cybersecurity'],
  [/fraud|skim|impersonat|forged|unauthori[sz]ed|suspicious transfer/i, 'Fraud'],
  [/complain|customer (queue|service)|wait|rude/i, 'Customer complaint'],
  [/regulat|breach of|policy|reporting duty|aml|kyc/i, 'Compliance'],
  [/cash|vault|variance|shortage|reconcil|approval/i, 'Internal control'],
];

/** Mock AI for any new report: a category guess from keywords, with its reason. Story reports get the designed set. */
export function suggestFor(input: ReportInput): Draft[] {
  if (input.title.trim().toLowerCase() === report0042.title.toLowerCase() && input.branch === report0042.branch) return ai0042;
  const hit = keywords.find(([re]) => re.test(`${input.title} ${input.description}`));
  const category: Category = hit?.[1] ?? 'Operational';
  return [
    {
      field: 'category',
      value: category,
      confidence: hit ? 'Medium' : 'Low',
      reason: hit ? `The report mentions terms usually filed under ${category}.` : 'No strong signal in the report; Operational is the most common category.',
    },
  ];
}
