// Clarisk-specific tags: Status pill (D-145), Severity badge, Flag (D-088, D-132), Count badge, Avatar.
import { Icon } from '../icon/Icon';
import type { IconName } from '../icon/icons';
import s from './Badges.module.css';

export type IncidentStatus = 'Draft' | 'Reported' | 'In triage' | 'Under investigation' | 'Remediation' | 'Pending closure' | 'Closed';
/** The four stages a reporter sees (D-019): never the internal workflow. */
export type ReporterStage = 'Reported' | 'Under review' | 'Under investigation' | 'Resolved' | 'Closed';
export type ActionStatus = 'Not started' | 'In progress' | 'Evidence submitted' | 'Changes requested' | 'Approved' | 'Rejected';
export type Severity = 'Low' | 'Medium' | 'High' | 'Critical';
type Tone = 'neutral' | 'info' | 'warning' | 'success' | 'error';

/** D-145: pills are tinted by workflow group, so the colour says "where in the process", never "how bad". */
const statusTone: Record<IncidentStatus | ActionStatus | ReporterStage, Tone> = {
  'Under review': 'info',
  Resolved: 'success',
  Draft: 'neutral',
  'Not started': 'neutral',
  Reported: 'info',
  'In triage': 'info',
  'In progress': 'info',
  'Under investigation': 'warning',
  Remediation: 'warning',
  'Pending closure': 'warning',
  'Evidence submitted': 'warning',
  'Changes requested': 'warning',
  Closed: 'success',
  Approved: 'success',
  Rejected: 'neutral',
};

/** `detail` adds a qualifier in the same pill: "Closed · Resolved", "Evidence submitted · v1". */
export function StatusPill({ status, detail }: { status: IncidentStatus | ActionStatus | ReporterStage; detail?: string }) {
  const tone = statusTone[status];
  return (
    <span className={`${s.pill} ${s[tone]}`}>
      <span className={tone === 'neutral' ? s.dotOpen : s.dot} aria-hidden="true" />
      <span className="t-label-small">
        {status}
        {detail ? ` · ${detail}` : ''}
      </span>
    </span>
  );
}

const sevLevel: Record<Severity, number> = { Low: 1, Medium: 2, High: 3, Critical: 4 };

/** Four rising bars plus the word, so severity never relies on colour alone. */
export function SeverityBadge({ severity, size = 'md' }: { severity: Severity; size?: 'md' | 'sm' }) {
  const level = sevLevel[severity];
  const key = severity.toLowerCase();
  return (
    <span
      className={`${s.sev} ${size === 'sm' ? s.sevSm : ''}`}
      style={{ background: `var(--severity-${key}-bg)`, color: `var(--severity-${key}-text)` }}
    >
      <span className={s.bars} aria-hidden="true">
        {[6, 8, 10, 12].map((h, i) => (
          <span key={h} style={{ height: h, background: `var(--severity-${key}-bar)`, opacity: i < level ? 1 : 0.3 }} />
        ))}
      </span>
      <span className={size === 'sm' ? 't-label-x-small' : 't-label-small-emphasized'}>
        {severity}
        <span className="sr-only"> severity</span>
      </span>
    </span>
  );
}

export type FlagKind = 'Overdue' | 'Waiting long' | 'Escalated' | 'Replied' | 'Recurring' | 'Own work' | 'Blocked' | 'At risk' | 'None';

const flagSpec: Record<FlagKind, { icon: IconName; tone: Tone; label: string }> = {
  Overdue: { icon: 'Clock', tone: 'error', label: 'Overdue' },
  'Waiting long': { icon: 'Hourglass', tone: 'warning', label: 'Waiting' },
  Escalated: { icon: 'Flag', tone: 'warning', label: 'Escalated' },
  Replied: { icon: 'Check', tone: 'success', label: 'Reply received' },
  Recurring: { icon: 'Repeat', tone: 'info', label: 'Recurring' },
  'Own work': { icon: 'User', tone: 'info', label: 'Your report' },
  // The owner's working state on an action (D-187): set at any open stage, so a Flag, not a status.
  Blocked: { icon: 'Ban', tone: 'error', label: 'Blocked' },
  'At risk': { icon: 'Warning', tone: 'warning', label: 'At risk' },
  None: { icon: 'Clock', tone: 'neutral', label: 'Overdue · 0' },
};

/** A Flag is a condition on top of a status (Escalated is a Flag, never a status). Pass `label` for counts such as "Overdue 8 days". */
export function Flag({ flag, label }: { flag: FlagKind; label?: string }) {
  const spec = flagSpec[flag];
  return (
    <span className={`${s.flag} ${s[spec.tone]}`}>
      <Icon name={spec.icon} size={14} />
      <span className="t-label-small">{label ?? spec.label}</span>
    </span>
  );
}

export function CountBadge({ count, tone = 'attention', label }: { count: number; tone?: 'attention' | 'neutral' | 'brand'; label?: string }) {
  return (
    <span className={`${s.count} ${s[`c_${tone}`]}`}>
      <span aria-hidden={label ? true : undefined}>{count > 99 ? '99+' : count}</span>
      {label && <span className="sr-only">{label}</span>}
    </span>
  );
}

export function Avatar({ initials, size = 'md', tone = 'neutral' }: { initials: string; size?: 'md' | 'sm'; tone?: 'neutral' | 'brand' }) {
  return (
    <span className={`${s.avatar} ${size === 'sm' ? s.avatarSm : ''} ${tone === 'brand' ? s.brand : ''}`} aria-hidden="true">
      {initials}
    </span>
  );
}
