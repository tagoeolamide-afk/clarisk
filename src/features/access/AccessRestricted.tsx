// States / Access Restricted (TC06 part B, D-015, D-033). Shows nothing about the record: no title, severity,
// people or content, and no "request access". The attempt is written to the audit trail once.
import { useEffect, useRef, type ReactNode } from 'react';
import { Button } from '../../components/ui';
import { Icon } from '../../components/icon/Icon';
import { homeByRole, navByRole } from '../../domain/people';
import { recordDenied } from '../../domain/lifecycle';
import { useDemo } from '../../store/demo';
import { useCurrentPerson } from '../../store/session';
import s from './AccessRestricted.module.css';

export function AccessRestricted({ reference, area = 'investigation' }: { reference?: string; area?: 'investigation' | 'role' }) {
  const me = useCurrentPerson();
  const runLocal = useDemo((st) => st.runLocal);
  const logged = useRef('');
  const key = `${me.id}:${reference ?? location.pathname}`;
  useEffect(() => {
    if (logged.current === key) return;
    logged.current = key;
    runLocal((d, a, n) => recordDenied(d, a, n, reference ?? location.pathname));
  }, [key, reference, runLocal]);

  const home = homeByRole[me.role];
  const homeLabel = home === '/my-reports' ? 'My reports' : (navByRole[me.role].find((n) => n.to === home)?.label ?? 'home');
  return (
    <section className={s.wrap} aria-labelledby="restricted-title">
      <span className={s.badge} aria-hidden="true">
        <Icon name="Lock" size={24} />
      </span>
      <h1 id="restricted-title" className="t-title-large">
        This section is restricted
      </h1>
      <p className={`t-body-medium ${s.muted}`}>
        {area === 'investigation'
          ? 'It’s only available to the investigation team. Nothing from it has been shown or loaded.'
          : 'It’s only available to people whose role needs it. Nothing from it has been shown or loaded.'}
      </p>
      {reference && (
        <p className={s.chip}>
          <span className="t-label-small">Reference</span> <span className="t-label-small-emphasized">{reference}</span>
        </p>
      )}
      <Button to={home} className={s.back}>
        Back to {homeLabel}
      </Button>
      <Note>
        {me.role === 'employee' ? 'The status of your own report is in My reports. ' : ''}For security, attempts to open restricted pages are recorded.
      </Note>
    </section>
  );
}

function Note({ children }: { children: ReactNode }) {
  return <p className={`t-body-small ${s.muted} ${s.note}`}>{children}</p>;
}
