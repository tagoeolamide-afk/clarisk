// The top bar's search and notifications. Search goes to the list each role can search (the register, actions,
// people); "/" focuses it from anywhere. Notifications list what needs the person, newest first; each opens its record.
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import * as Popover from '@radix-ui/react-popover';
import { Icon } from '../icon/Icon';
import { Tooltip, toast } from '../ui';
import { person, type Person } from '../../domain/people';
import { formatTime } from '../../domain/time';
import { isOverdue } from '../../domain/derive';
import type { Db } from '../../domain/types';
import { useDb, useNow } from '../../store/demo';
import { useCurrentPerson } from '../../store/session';
import styles from './AppShell.module.css';

const searchTarget: Record<Person['role'], string | null> = {
  riskOfficer: '/incidents',
  deptHead: '/incidents',
  executive: '/incidents',
  actionOwner: '/actions',
  admin: '/admin/users',
  employee: null,
};

export function TopSearch() {
  const me = useCurrentPerson();
  const navigate = useNavigate();
  const input = useRef<HTMLInputElement>(null);
  const [q, setQ] = useState('');
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement;
      if (e.key !== '/' || e.ctrlKey || e.metaKey || t.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(t.tagName)) return;
      e.preventDefault();
      input.current?.focus();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);
  const submit = (e: FormEvent) => {
    e.preventDefault();
    const text = q.trim();
    if (!text) return input.current?.focus();
    const to = searchTarget[me.role];
    if (!to) {
      toast({ status: 'info', message: 'Search covers your own reports. They’re listed in My reports.' });
      navigate('/my-reports');
      return;
    }
    // The state marks a new search, so a list that is already open takes the new words.
    navigate(`${to}?q=${encodeURIComponent(text)}`, { state: { topSearch: Date.now() } });
    setQ('');
    input.current?.blur();
  };
  const placeholder = me.role === 'admin' ? 'Search people' : me.role === 'actionOwner' ? 'Search your actions' : me.role === 'employee' ? 'Search your reports' : 'Search incidents, actions and people';
  return (
    <form role="search" className={styles.search} onSubmit={submit}>
      <Icon name="Search" size={16} />
      <label className="sr-only" htmlFor="top-search">
        Search
      </label>
      <input id="top-search" ref={input} type="search" placeholder={placeholder} value={q} onChange={(e) => setQ(e.target.value)} />
      <kbd className={styles.kbd} aria-hidden="true">
        /
      </kbd>
    </form>
  );
}

/** For a list page with its own search box: take the words when a top-bar search lands here. */
export function useTopSearch(setQ: (q: string) => void) {
  const location = useLocation();
  const stamp = (location.state as { topSearch?: number } | null)?.topSearch;
  useEffect(() => {
    if (stamp) setQ(new URLSearchParams(location.search).get('q') ?? '');
  }, [stamp]); // eslint-disable-line react-hooks/exhaustive-deps
}

type Note = { id: string; at: string; text: string; to: string };

/** What needs this person, from the records themselves (no separate inbox to keep in step). */
export function notesFor(db: Db, me: Person, now: string): Note[] {
  const out: Note[] = [];
  for (const u of db.updateRequests) {
    if (u.headId === me.id && !u.reply) out.push({ id: `ur-${u.id}`, at: u.sentAt, text: `${person(u.sentBy).name} asked for an update on ${u.actionIds.length} ${u.department} actions · reply by ${formatTime(u.replyBy, { year: false, time: false })}`, to: `/tasks/requests/${u.id}` });
    if (u.sentBy === me.id && u.reply) out.push({ id: `rp-${u.id}`, at: u.reply.at, text: `${person(u.headId).name} replied to your update request`, to: `/tasks/requests/${u.id}` });
  }
  for (const i of Object.values(db.incidents)) {
    const e = i.escalation;
    if (e && e.recipients.includes(me.id)) out.push({ id: `es-${i.ref}`, at: e.at, text: `${i.ref} escalated to you by ${person(e.by).short}${e.acknowledgedAt ? ' · acknowledged' : ''}`, to: `/incidents/${i.ref}` });
    if (e && e.by === me.id && e.acknowledgedAt) out.push({ id: `ea-${i.ref}`, at: e.acknowledgedAt, text: `${person(e.acknowledgedBy ?? e.recipients[0]).short} acknowledged your escalation of ${i.ref}`, to: `/incidents/${i.ref}` });
  }
  for (const a of Object.values(db.actions)) {
    if (a.ownerId !== me.id) continue;
    const last = a.evidence[a.evidence.length - 1];
    if (a.status === 'Changes requested' && last?.decision) out.push({ id: `rt-${a.id}`, at: last.decision.at, text: `${a.id} returned by ${person(last.decision.by).short}: changes requested`, to: `/actions/${a.id}` });
    else if (a.status === 'Approved' && last?.decision) out.push({ id: `ap-${a.id}`, at: last.decision.at, text: `${a.id} approved by ${person(last.decision.by).short}`, to: `/actions/${a.id}` });
    else if (isOverdue(a, now)) out.push({ id: `od-${a.id}`, at: `${a.dueDate}T23:59`, text: `${a.id} is overdue (due ${formatTime(a.dueDate, { year: false, time: false })})`, to: `/actions/${a.id}` });
  }
  return out.filter((n) => n.at <= now || n.id.startsWith('od-')).sort((a, b) => b.at.localeCompare(a.at)).slice(0, 8);
}

export function Notifications() {
  const db = useDb();
  const now = useNow();
  const me = useCurrentPerson();
  const notes = notesFor(db, me, now);
  return (
    <Popover.Root>
      <Tooltip content="Notifications" side="bottom">
        <Popover.Trigger asChild>
          <button type="button" className={styles.iconBtn} aria-label={`Notifications${notes.length ? `, ${notes.length}` : ''}`}>
            <Icon name="Bell" size={20} />
            {notes.length > 0 && <span className={styles.bellDot} aria-hidden="true" />}
          </button>
        </Popover.Trigger>
      </Tooltip>
      <Popover.Portal>
        <Popover.Content className={styles.notes} align="end" sideOffset={8} collisionPadding={16} aria-label="Notifications">
          <p className={`t-title-small ${styles.notesHead}`}>Notifications</p>
          {notes.length === 0 ? (
            <p className={`t-body-small ${styles.muted} ${styles.notesEmpty}`}>Nothing new. You’ll be told here when something needs you.</p>
          ) : (
            <ul className={styles.notesList}>
              {notes.map((n) => (
                <li key={n.id}>
                  <Popover.Close asChild>
                    <Link to={n.to} className={styles.note}>
                      <span className="t-body-small">{n.text}</span>
                      <span className={`t-body-small ${styles.muted}`}>{n.id.startsWith('od-') ? 'Overdue' : formatTime(n.at, { year: false })}</span>
                    </Link>
                  </Popover.Close>
                </li>
              ))}
            </ul>
          )}
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}
