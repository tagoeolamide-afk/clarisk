// The top bar's search and notifications. Search goes to the list each role can search (the register, actions,
// people); "/" focuses it from anywhere. Notifications list what needs the person, newest first; each opens its record.
import { useEffect, useMemo, useRef, useState, type FormEvent, type KeyboardEvent as ReactKeyboardEvent } from 'react';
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
import { highlight, MIN_CHARS, suggest } from './searchSuggestions';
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
  const db = useDb();
  const navigate = useNavigate();
  const input = useRef<HTMLInputElement>(null);
  const [q, setQ] = useState('');
  // Suggestions follow the typing after a short pause, so they don't flicker on every key (D-186).
  const [typed, setTyped] = useState('');
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  useEffect(() => {
    const t = window.setTimeout(() => setTyped(q), 150);
    return () => window.clearTimeout(t);
  }, [q]);
  const items = useMemo(() => suggest(db, me, typed), [db, me, typed]);
  const shown = open && q.trim().length >= MIN_CHARS && typed === q;
  useEffect(() => setActive(-1), [typed]);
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
  const done = () => {
    setQ('');
    setTyped('');
    setOpen(false);
    input.current?.blur();
  };
  const go = (to: string) => {
    navigate(to);
    done();
  };
  /** Enter with nothing highlighted: the full results, in the list this role searches. */
  const searchAll = () => {
    const text = q.trim();
    if (!text) return input.current?.focus();
    const to = searchTarget[me.role];
    if (!to) {
      toast({ status: 'info', message: 'Search covers your own reports. They’re listed in My reports.' });
      go('/my-reports');
      return;
    }
    // The state marks a new search, so a list that is already open takes the new words.
    navigate(`${to}?q=${encodeURIComponent(text)}`, { state: { topSearch: Date.now() } });
    done();
  };
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (shown && active >= 0 && items[active]) go(items[active].to);
    else searchAll();
  };
  const onKeyDown = (e: ReactKeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Escape') {
      // First Escape closes the list; a second clears the box.
      if (open && q) setOpen(false);
      else setQ('');
      e.preventDefault();
      return;
    }
    if (!shown || !items.length) {
      if (e.key === 'ArrowDown' && q.trim().length >= MIN_CHARS) setOpen(true);
      return;
    }
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActive((a) => (a + 1) % items.length);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActive((a) => (a <= 0 ? items.length - 1 : a - 1));
    } else if (e.key === 'Home' && active >= 0) {
      e.preventDefault();
      setActive(0);
    } else if (e.key === 'End' && active >= 0) {
      e.preventDefault();
      setActive(items.length - 1);
    }
  };
  const placeholder = me.role === 'admin' ? 'Search people' : me.role === 'actionOwner' ? 'Search your actions' : me.role === 'employee' ? 'Search your reports' : 'Search incidents, actions and people';
  const groups = [...new Set(items.map((i) => i.group))];
  const optionId = (i: number) => `top-search-option-${i}`;
  return (
    <form role="search" className={styles.search} onSubmit={submit} onBlur={(e) => !e.currentTarget.contains(e.relatedTarget as Node) && setOpen(false)}>
      <Icon name="Search" size={16} />
      <label className="sr-only" htmlFor="top-search">
        Search
      </label>
      <input
        id="top-search"
        ref={input}
        type="search"
        role="combobox"
        aria-autocomplete="list"
        aria-expanded={shown}
        aria-controls="top-search-list"
        aria-activedescendant={shown && active >= 0 ? optionId(active) : undefined}
        aria-describedby="top-search-help"
        autoComplete="off"
        placeholder={placeholder}
        value={q}
        onChange={(e) => {
          setQ(e.target.value);
          setOpen(true);
        }}
        onFocus={() => setOpen(true)}
        onKeyDown={onKeyDown}
      />
      <span id="top-search-help" className="sr-only">
        Suggestions appear as you type. Use the up and down arrows to choose one, or press Enter to see all results.
      </span>
      <kbd className={styles.kbd} aria-hidden="true">
        /
      </kbd>
      {shown && (
        <div className={styles.suggest}>
          <ul id="top-search-list" role="listbox" aria-label="Suggestions" className={styles.suggestList}>
            {groups.map((g) => (
              <li key={g} role="presentation">
                <p className={`t-utility-overline ${styles.suggestGroup}`} aria-hidden="true">
                  {g}
                </p>
                <ul role="group" aria-label={g} className={styles.suggestList}>
                  {items.map((it, n) =>
                    it.group !== g ? null : (
                      <li
                        key={it.id}
                        id={optionId(n)}
                        role="option"
                        aria-selected={n === active}
                        className={`${styles.suggestItem} ${n === active ? styles.suggestActive : ''}`}
                        onMouseDown={(e) => e.preventDefault()}
                        onMouseEnter={() => setActive(n)}
                        onClick={() => go(it.to)}
                      >
                        <span className={`t-body-medium ${styles.suggestTitle}`}>
                          <Marked text={it.ref} q={q} />
                          {it.ref !== it.title && (
                            <>
                              {' · '}
                              <Marked text={it.title} q={q} />
                            </>
                          )}
                        </span>
                        <span className={`t-body-small ${styles.suggestMeta}`}>{it.meta}</span>
                      </li>
                    ),
                  )}
                </ul>
              </li>
            ))}
          </ul>
          {items.length === 0 && <p className={`t-body-small ${styles.suggestEmpty}`}>No close matches. Press Enter to search everything.</p>}
          <p className={`t-body-small ${styles.suggestFoot}`} aria-hidden="true">
            Press Enter to see all results for “{q.trim()}”
          </p>
        </div>
      )}
    </form>
  );
}

function Marked({ text, q }: { text: string; q: string }) {
  const [a, b, c] = highlight(text, q);
  return (
    <>
      {a}
      {b && <strong>{b}</strong>}
      {c}
    </>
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
    // The owner's working state and time requests reach the reviewer and the department head (D-187).
    const open = a.status === 'Not started' || a.status === 'In progress' || a.status === 'Changes requested';
    const watches = a.reviewerId === me.id || (me.role === 'deptHead' && me.department === a.department);
    if (open && watches && a.ownerId !== me.id) {
      const w = a.workState;
      if (w?.state === 'Blocked') out.push({ id: `bl-${a.id}`, at: w.at, text: `${a.id} is blocked (${person(w.by).short}): needs ${w.needs}`, to: `/actions/${a.id}` });
      else if (w?.state === 'At risk') out.push({ id: `ar-${a.id}`, at: w.at, text: `${a.id} may miss its due date (${person(w.by).short})`, to: `/actions/${a.id}` });
      const t = a.timeRequest;
      if (t && !t.decision && a.reviewerId === me.id) out.push({ id: `tr-${a.id}`, at: t.at, text: `${person(t.by).short} asks for more time on ${a.id}: due ${formatTime(t.proposedDue, { year: false, time: false })}`, to: `/actions/${a.id}` });
    }
    if (a.ownerId !== me.id) continue;
    const t = a.timeRequest;
    if (t?.decision && open) out.push({ id: `td-${a.id}`, at: t.decision.at, text: `More time on ${a.id} ${t.decision.approved ? 'approved' : 'declined'} by ${person(t.decision.by).short}`, to: `/actions/${a.id}` });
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
