// Profile menu in the top bar (D-174): who is signed in, Sign out, and the prototype-testing tools that replaced
// the demo bar: Switch user, Try a restricted page, failure simulation, demo time and Reset demo.
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import * as Popover from '@radix-ui/react-popover';
import { homeByRole, person, staff } from '../../domain/people';
import { formatTime } from '../../domain/time';
import { emailOf, useCurrentPerson, useSession } from '../../store/session';
import { useDemo } from '../../store/demo';
import { flowTasks, restrictedFor, roleName, roleOrder } from '../../features/flow/flow';
import { Icon } from '../icon/Icon';
import type { IconName } from '../icon/icons';
import { Button, Modal, Select, Switch, toast } from '../ui';
import styles from './ProfileMenu.module.css';

function Item({ icon, label, sub, onClick }: { icon: IconName; label: string; sub?: string; onClick: () => void }) {
  return (
    <button type="button" className={styles.item} onClick={onClick}>
      <Icon name={icon} size={20} />
      <span className={styles.itemText}>
        <span className="t-label-medium">{label}</span>
        {sub && <span className={`t-body-small ${styles.muted}`}>{sub}</span>}
      </span>
    </button>
  );
}

function SimRow({ label, sub, checked, onChange }: { label: string; sub: string; checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <div className={styles.simRow}>
      <span className={styles.itemText}>
        <span className="t-body-medium">{label}</span>
        <span className={`t-body-small ${styles.muted}`}>{sub}</span>
      </span>
      <Switch label={label} checked={checked} onChange={onChange} />
    </div>
  );
}

export function ProfileMenu() {
  const me = useCurrentPerson();
  const signOut = useSession((s) => s.signOut);
  const { now, simulate, setSimulate, reset } = useDemo();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const [switching, setSwitching] = useState(false);
  const restricted = restrictedFor[me.role];
  const go = (fn: () => void) => () => {
    setOpen(false);
    fn();
  };

  return (
    <>
      <Popover.Root open={open} onOpenChange={setOpen}>
        <Popover.Trigger asChild>
          <button type="button" className={styles.trigger}>
            <span className={styles.avatar} aria-hidden="true">
              {me.initials}
            </span>
            {/* The visible name and role are the button's name; on a phone they're hidden visually but still read. */}
            <span className={styles.userText}>
              <span className="t-label-medium">{me.name} </span>
              <span className={`t-body-small ${styles.muted}`}>{me.roleLabel}</span>
              <span className="sr-only">, profile menu</span>
            </span>
            <Icon name="ChevronDown" size={16} className={styles.chevron} />
          </button>
        </Popover.Trigger>
        <Popover.Portal>
          <Popover.Content className={styles.menu} align="end" sideOffset={8} collisionPadding={8} aria-label="Profile">
            <div className={styles.who}>
              <span className={`${styles.avatar} ${styles.avatarLg}`} aria-hidden="true">
                {me.initials}
              </span>
              <span className={styles.itemText}>
                <span className="t-title-small">{me.name}</span>
                <span className={`t-body-small ${styles.muted}`}>{me.roleLabel}</span>
                <span className={`t-body-small ${styles.muted}`}>{emailOf(me)}</span>
              </span>
            </div>

            <section className={styles.testing} aria-labelledby="testing-title">
              <p id="testing-title" className={styles.tag}>
                Prototype testing
              </p>
              <Item icon="Users" label="Switch user" sub="Sign in as the next person in the flow" onClick={go(() => setSwitching(true))} />
              <Item
                icon="Lock"
                label="Try a restricted page"
                sub={restricted.label}
                onClick={go(() => navigate(restricted.path))}
              />
              <div className={styles.sims} role="group" aria-label="Simulate">
                <SimRow label="Fail the next save" sub="Once, on whatever you save next" checked={simulate.failNext} onChange={(v) => setSimulate({ failNext: v })} />
                <SimRow
                  label="Fail at each key step"
                  sub="Report, triage, evidence and closure each fail once"
                  checked={simulate.scripted}
                  onChange={(v) => setSimulate({ scripted: v, scriptedDone: [] })}
                />
                <SimRow label="Slow connection" sub="Saves take a moment" checked={simulate.slow} onChange={(v) => setSimulate({ slow: v })} />
                <SimRow label="Offline" sub="Nothing can be saved" checked={simulate.offline} onChange={(v) => setSimulate({ offline: v })} />
              </div>
              <p className={`t-body-small ${styles.clock}`}>
                <Icon name="Clock" size={16} />
                Demo time <strong className="tabular">{formatTime(now)}</strong>
              </p>
              <Item
                icon="Refresh"
                label="Reset demo"
                sub="Clear everything and start the flow again"
                onClick={go(() => {
                  reset();
                  navigate('/sign-in');
                  toast({ status: 'info', message: 'Demo reset. Everything is cleared and the flow starts again.' });
                })}
              />
            </section>

            <Item
              icon="LogOut"
              label="Sign out"
              onClick={go(() => {
                signOut();
                navigate('/sign-in');
                toast({ status: 'info', message: 'You’re signed out.' });
              })}
            />
          </Popover.Content>
        </Popover.Portal>
      </Popover.Root>
      <SwitchUser open={switching} onOpenChange={setSwitching} />
    </>
  );
}

const everyone = roleOrder.flatMap((r) => staff.filter((p) => p.role === r).map((p) => ({ value: p.id, label: `${p.name} · ${p.roleLabel}`, group: roleName[r] })));

/** Switch user: the people in the flow, in order, with the next one marked; then anyone else. */
function SwitchUser({ open, onOpenChange }: { open: boolean; onOpenChange: (v: boolean) => void }) {
  const me = useCurrentPerson();
  const db = useDemo((s) => s.db);
  const setPerson = useSession((s) => s.setPerson);
  const navigate = useNavigate();
  const [other, setOther] = useState('');
  const tasks = flowTasks(db);

  const switchTo = (id: string, path?: string) => {
    const p = person(id);
    setPerson(id);
    onOpenChange(false);
    setOther('');
    navigate(path ?? tasks.find((t) => t.personId === id)?.path ?? homeByRole[p.role]);
    toast({ status: 'success', message: `Signed in as ${p.name} · ${p.roleLabel}.` });
  };

  return (
    <Modal
      open={open}
      onOpenChange={onOpenChange}
      title="Switch user"
      subtitle="Prototype testing: sign in as someone else without a password."
      width={560}
      footer={
        <Button variant="secondary" onClick={() => onOpenChange(false)}>
          Close
        </Button>
      }
    >
      <h3 className={`t-label-large ${styles.sectionTitle}`}>In this flow</h3>
      <ol className={styles.flow}>
        {tasks.map((t) => {
          const p = person(t.personId);
          const current = p.id === me.id;
          return (
            <li key={t.personId}>
              <button type="button" className={`${styles.person} ${t.next ? styles.personNext : ''}`} onClick={() => switchTo(p.id, t.path)} disabled={current}>
                <span className={styles.step}>{t.step}</span>
                <span className={styles.avatar} aria-hidden="true">
                  {p.initials}
                </span>
                <span className={styles.itemText}>
                  <span className="t-label-medium">
                    {p.name} <span className={styles.muted}>· {p.roleLabel}</span>
                  </span>
                  <span className={`t-body-small ${styles.muted}`}>{t.task}</span>
                </span>
                {current ? <span className={`t-label-small ${styles.badgeQuiet}`}>Signed in</span> : t.next ? <span className={`t-label-small ${styles.badgeNext}`}>Next</span> : null}
              </button>
            </li>
          );
        })}
      </ol>
      <div className={styles.other}>
        <Select label="Someone else" placeholder="Choose a person" options={everyone.filter((o) => o.value !== me.id)} value={other} onChange={setOther} />
        <Button variant="secondary" disabled={!other} onClick={() => switchTo(other)}>
          Switch
        </Button>
      </div>
    </Modal>
  );
}
