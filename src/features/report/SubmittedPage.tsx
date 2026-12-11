// T03 Submitted (desktop and mobile): the reference straight away, the four stages, and where to go next.
import { useEffect, useRef } from 'react';
import { useParams } from 'react-router-dom';
import { Alert, Button, toast } from '../../components/ui';
import { Icon } from '../../components/icon/Icon';
import { formatTime } from '../../domain/time';
import { useDb } from '../../store/demo';
import { useCurrentPerson } from '../../store/session';
import { AccessRestricted } from '../access/AccessRestricted';
import { stageTimeline } from '../my-reports/reporter';
import { StageList } from '../my-reports/Stages';
import s from './SubmittedPage.module.css';

const nextCopy: Record<string, string> = {
  'Under review': 'The risk & compliance team classifies it and assigns an investigator',
  'Under investigation': 'You’ll see the status change here. Investigation details stay confidential.',
  Resolved: 'You’ll be notified when it’s closed',
};

export function copyReference(ref: string) {
  navigator.clipboard?.writeText(ref).catch(() => undefined);
  toast({ status: 'success', message: `Reference ${ref} copied` });
}

export function SubmittedPage() {
  const { ref = '' } = useParams();
  const db = useDb();
  const me = useCurrentPerson();
  const incident = db.incidents[ref];
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    window.scrollTo(0, 0);
    heading.current?.focus({ preventScroll: true });
  }, [ref]);
  if (!incident || incident.reportedBy !== me.id) return <AccessRestricted reference={ref} />;

  return (
    <section className={s.page} aria-labelledby="submitted-title">
      <span className={s.badge} aria-hidden="true">
        <Icon name="Check" size={24} />
      </span>
      <div>
        <h1 id="submitted-title" className="t-headline-medium" tabIndex={-1} ref={heading}>
          Report submitted
        </h1>
        <p className={`t-body-medium ${s.muted}`}>Thank you, {me.name.split(' ')[0]}. The risk &amp; compliance team has received your report.</p>
      </div>

      <div className={s.card}>
        <div className={s.refRow}>
          <div>
            <p className={`t-utility-overline ${s.muted}`}>Your reference</p>
            <p className={`t-headline-medium tabular ${s.ref}`}>{incident.ref}</p>
            <p className={`t-body-small ${s.muted}`}>
              {incident.title} · {incident.branch} · reported {formatTime(incident.reportedAt)}
            </p>
          </div>
          <Button variant="secondary" icon="Copy" onClick={() => copyReference(incident.ref)}>
            Copy reference
          </Button>
        </div>
      </div>

      <div className={s.card}>
        <h2 className="t-title-small">What happens next</h2>
        <StageList steps={stageTimeline(incident, db)} copy={nextCopy} />
      </div>

      <Alert status="info" title="Remembered something else?">
        You can add information or files to this report from My reports. Your original report is never changed.
      </Alert>

      <div className={s.actions}>
        <Button to={`/my-reports/${incident.ref}`}>Track this report</Button>
        <Button variant="secondary" to="/report">
          Report another incident
        </Button>
      </div>
    </section>
  );
}
