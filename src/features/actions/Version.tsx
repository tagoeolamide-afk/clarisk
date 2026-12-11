// One evidence version with its files, note and decision (T05 Evidence history, T06 panel).
import { IconButton, StatusPill, fmtSize, toast } from '../../components/ui';
import { Icon } from '../../components/icon/Icon';
import { person } from '../../domain/people';
import { formatTime } from '../../domain/time';
import type { Action, EvidenceVersion } from '../../domain/types';
import { useDb } from '../../store/demo';
import s from './Actions.module.css';

export function Version({ v, a, current, viewerIsReviewer }: { v: EvidenceVersion; a: Action; current: boolean; viewerIsReviewer?: boolean }) {
  const db = useDb();
  const d = v.decision;
  const moved = d?.type === 'approved' && db.audit.some((e) => e.type === 'incident.ready_for_closure' && e.ref === a.incidentRef && e.at === d.at);
  const label = d?.type === 'returned' ? 'Changes requested' : d?.type === 'approved' ? 'Approved' : 'Evidence submitted';
  return (
    <div className={`${s.version} ${current && !d ? s.versionCurrent : ''}`}>
      <div className={s.versionHead}>
        <p className="t-label-large">
          Version {v.v}{' '}
          <span className={`t-body-small ${s.muted}`}>
            submitted {formatTime(v.submittedAt, { year: false })}
            {!d ? (viewerIsReviewer ? ' · waiting for your review' : ' · waiting for review') : ''}
          </span>
        </p>
        <StatusPill status={label} />
      </div>
      {v.files.map((f) => (
        <div key={f.name} className={s.file}>
          <Icon name="File" size={20} />
          <span className={s.fileText}>
            <span className="t-body-medium">{f.name}</span>
            <span className={`t-body-small ${s.muted}`}>{fmtSize(f.size)}</span>
          </span>
          <IconButton icon="Download" variant="tertiary" size="sm" label={`Download ${f.name}`} onClick={() => toast({ status: 'info', message: 'Demo: files aren’t stored, so there is nothing to download.' })} />
        </div>
      ))}
      {v.note && <p className={`t-body-small ${s.muted}`}>Note: {v.note}</p>}
      {d?.type === 'returned' && (
        <p className={`t-body-small ${s.returned}`}>
          <Icon name="Warning" size={16} /> Returned by {person(d.by).short} · {formatTime(d.at, { year: false })}: “{d.reason}”
        </p>
      )}
      {d?.type === 'approved' && (
        <p className={`t-body-small ${s.approvedLine}`}>
          <Icon name="Success" size={16} /> Approved by {person(d.by).short} · {formatTime(d.at, { year: false })}.{d.reason ? ` “${d.reason}”` : ''}
          {moved ? ` ${a.incidentRef} moved to Pending closure.` : ''}
        </p>
      )}
    </div>
  );
}

