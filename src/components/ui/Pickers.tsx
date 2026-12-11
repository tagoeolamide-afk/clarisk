// Date picker and Time picker (D-164): our own, in place of the browser's native pickers, so they look the
// same on every device. Built from the design system: the Text input field, the Menu surface and Menu items.
// You can always type the value; the picker is a shortcut. Keyboard follows the ARIA date-picker dialog and
// combobox patterns.
import { useEffect, useId, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import * as Popover from '@radix-ui/react-popover';
import { Icon } from '../icon/Icon';
import { Field, useFieldIds, type FieldShell } from './Form';
import f from './Form.module.css';
import s from './Pickers.module.css';

/* ── Date helpers (UTC, so no time zone can shift a day) ── */
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const SHORT = MONTHS.map((m) => m.slice(0, 3));
const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
const pad = (n: number) => String(n).padStart(2, '0');
const iso = (d: Date) => `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;
const fromIso = (v: string) => new Date(`${v}T00:00:00Z`);
const addDays = (d: Date, n: number) => new Date(d.getTime() + n * 86_400_000);
const addMonths = (d: Date, n: number) => {
  const day = d.getUTCDate();
  const first = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + n, 1));
  const last = new Date(Date.UTC(first.getUTCFullYear(), first.getUTCMonth() + 1, 0)).getUTCDate();
  return new Date(Date.UTC(first.getUTCFullYear(), first.getUTCMonth(), Math.min(day, last)));
};
const weekday = (d: Date) => (d.getUTCDay() + 6) % 7; // Monday = 0
/** "2 Dec 2026" */
export const displayDate = (v: string) => {
  if (!v) return '';
  const d = fromIso(v);
  return `${d.getUTCDate()} ${SHORT[d.getUTCMonth()]} ${d.getUTCFullYear()}`;
};
const longDate = (d: Date) => `${DAYS[weekday(d)]} ${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]} ${d.getUTCFullYear()}`;

/** Reads what people type: "2 Dec 2026", "2 December 2026", "02/12/2026" (day first) or "2026-12-02". */
export function parseDate(text: string): string | null {
  const t = text.trim().toLowerCase();
  if (!t) return '';
  let y: number, m: number, d: number;
  let r: RegExpMatchArray | null;
  if ((r = t.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/))) [y, m, d] = [+r[1], +r[2], +r[3]];
  else if ((r = t.match(/^(\d{1,2})[/.\-](\d{1,2})[/.\-](\d{4})$/))) [d, m, y] = [+r[1], +r[2], +r[3]];
  else if ((r = t.match(/^(\d{1,2})\s+([a-z]+)\.?,?\s+(\d{4})$/))) {
    const i = SHORT.findIndex((x) => r![2].startsWith(x.toLowerCase()));
    if (i < 0) return null;
    [d, m, y] = [+r[1], i + 1, +r[3]];
  } else return null;
  const date = new Date(Date.UTC(y, m - 1, d));
  return date.getUTCMonth() === m - 1 && date.getUTCDate() === d ? iso(date) : null;
}

type DateProps = FieldShell & {
  value: string;
  onChange: (v: string) => void;
  /** Latest selectable date (ISO). Later days are shown but can't be chosen. */
  max?: string;
  /** Earliest selectable date (ISO), e.g. a due date can't be in the past. */
  min?: string;
  /** "Today" for the calendar ring and the Today button: the demo clock, not the computer's. */
  today: string;
  placeholder?: string;
};

export function DatePicker({ id, label, required, optional, hint, error, className, value, onChange, max, min, today, placeholder = 'e.g. 2 Dec 2026' }: DateProps) {
  const [typed, setTyped] = useState(displayDate(value));
  const [ownError, setOwnError] = useState<string>();
  const [open, setOpen] = useState(false);
  // The picker's own message is more specific than the form's, so it wins.
  const shownError = ownError ?? error;
  const ids = useFieldIds(shownError, hint, id);
  // Sync only when the value changes from outside, so a mistyped date stays in the box to be corrected.
  const emitted = useRef(value);
  const emit = (v: string) => {
    emitted.current = v;
    onChange(v);
  };
  useEffect(() => {
    if (value !== emitted.current) setTyped(displayDate(value));
    emitted.current = value;
  }, [value]);

  const commit = (text: string) => {
    const v = parseDate(text);
    if (v === null) {
      setOwnError('Enter a date like 2 Dec 2026');
      emit('');
      return;
    }
    if (v && min && v < min) {
      setOwnError(`Enter a date on or after ${displayDate(min)}`);
      emit('');
      return;
    }
    if (v && max && v > max) {
      setOwnError(`Enter a date on or before ${displayDate(max)}`);
      emit('');
      return;
    }
    setOwnError(undefined);
    emit(v);
    setTyped(displayDate(v));
  };

  return (
    <Field id={ids.id} label={label} required={required} optional={optional} hint={hint} hintId={ids.hintId} error={shownError} errorId={ids.errorId} className={className}>
      <Popover.Root open={open} onOpenChange={setOpen}>
        <Popover.Anchor asChild>
          <span className={`${f.box} ${shownError ? f.invalid : ''}`}>
            <input
              id={ids.id}
              className={`t-body-medium ${f.input}`}
              value={typed}
              placeholder={placeholder}
              autoComplete="off"
              aria-invalid={shownError ? true : undefined}
              aria-describedby={ids.describedBy}
              aria-required={required || undefined}
              onChange={(e) => setTyped(e.target.value)}
              onBlur={(e) => commit(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  commit(typed);
                }
                if (e.key === 'ArrowDown' && e.altKey) setOpen(true);
              }}
            />
            <Popover.Trigger asChild>
              <button type="button" className={s.fieldButton} aria-label={value ? `Choose date, ${longDate(fromIso(value))} selected` : 'Choose date'}>
                <Icon name="Calendar" size={20} />
              </button>
            </Popover.Trigger>
          </span>
        </Popover.Anchor>
        <Popover.Portal>
          <Popover.Content
            className={s.panel}
            align="start"
            sideOffset={4}
            collisionPadding={8}
            onOpenAutoFocus={(e) => {
              e.preventDefault();
              requestAnimationFrame(() => document.querySelector<HTMLButtonElement>(`[data-cal="${ids.id}"] [tabindex="0"]`)?.focus());
            }}
          >
            <Calendar
              gridId={ids.id}
              label={label}
              value={value}
              max={max}
              min={min}
              today={today}
              onPick={(v) => {
                setOwnError(undefined);
                emit(v);
                setTyped(displayDate(v));
                setOpen(false);
              }}
              onClose={() => setOpen(false)}
            />
          </Popover.Content>
        </Popover.Portal>
      </Popover.Root>
    </Field>
  );
}

function Calendar({ gridId, label, value, max, min, today, onPick, onClose }: { gridId: string; label: string; value: string; max?: string; min?: string; today: string; onPick: (v: string) => void; onClose: () => void }) {
  const start = value || (max && today > max ? max : today);
  const [focus, setFocus] = useState(() => fromIso(start));
  const gridRef = useRef<HTMLTableElement>(null);
  const titleId = useId();
  const allowed = (d: Date) => (!max || iso(d) <= max) && (!min || iso(d) >= min);
  const month = focus.getUTCMonth();
  const year = focus.getUTCFullYear();

  const weeks = useMemo(() => {
    const first = new Date(Date.UTC(year, month, 1));
    const startDay = addDays(first, -weekday(first));
    return Array.from({ length: 6 }, (_, w) => Array.from({ length: 7 }, (_, d) => addDays(startDay, w * 7 + d)));
  }, [year, month]);

  const move = (d: Date) => {
    setFocus(d);
    requestAnimationFrame(() => gridRef.current?.querySelector<HTMLButtonElement>('[tabindex="0"]')?.focus());
  };

  const onKey = (e: KeyboardEvent) => {
    const map: Record<string, () => Date> = {
      ArrowLeft: () => addDays(focus, -1),
      ArrowRight: () => addDays(focus, 1),
      ArrowUp: () => addDays(focus, -7),
      ArrowDown: () => addDays(focus, 7),
      Home: () => addDays(focus, -weekday(focus)),
      End: () => addDays(focus, 6 - weekday(focus)),
      PageUp: () => addMonths(focus, e.shiftKey ? -12 : -1),
      PageDown: () => addMonths(focus, e.shiftKey ? 12 : 1),
    };
    if (map[e.key]) {
      e.preventDefault();
      move(map[e.key]());
    } else if (e.key === 'Escape') {
      e.preventDefault();
      onClose();
    }
  };

  const nextDisabled = !!max && iso(new Date(Date.UTC(year, month + 1, 1))) > max;
  const todayDate = fromIso(today);

  return (
    <div role="dialog" aria-modal="false" aria-labelledby={titleId} className={s.calendar} data-cal={gridId}>
      <p className="sr-only">{label}: choose a date. Use the arrow keys to move between days, Page Up and Page Down to change month.</p>
      <div className={s.calHead}>
        <button type="button" className={s.navBtn} aria-label="Previous month" onClick={() => setFocus(addMonths(focus, -1))}>
          <Icon name="ChevronLeft" size={20} />
        </button>
        <h2 id={titleId} className="t-label-large" aria-live="polite">
          {MONTHS[month]} {year}
        </h2>
        <button type="button" className={s.navBtn} aria-label="Next month" disabled={nextDisabled} onClick={() => setFocus(addMonths(focus, 1))}>
          <Icon name="ChevronRight" size={20} />
        </button>
      </div>
      <table ref={gridRef} role="grid" aria-labelledby={titleId} className={s.grid} onKeyDown={onKey}>
        <thead>
          <tr>
            {DAYS.map((d) => (
              <th key={d} scope="col" abbr={d} className="t-label-small">
                {d.slice(0, 2)}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {weeks.map((week, w) => (
            <tr key={w}>
              {week.map((d) => {
                const v = iso(d);
                const inMonth = d.getUTCMonth() === month;
                const selected = v === value;
                const isToday = v === today;
                const ok = allowed(d);
                return (
                  <td key={v} role="gridcell" aria-selected={selected || undefined}>
                    <button
                      type="button"
                      tabIndex={v === iso(focus) ? 0 : -1}
                      className={[s.day, !inMonth && s.outside, selected && s.selected, isToday && s.today].filter(Boolean).join(' ')}
                      aria-label={`${longDate(d)}${isToday ? ', today' : ''}`}
                      aria-current={isToday ? 'date' : undefined}
                      aria-disabled={!ok || undefined}
                      onClick={() => (ok ? onPick(v) : undefined)}
                      onFocus={() => v !== iso(focus) && setFocus(d)}
                    >
                      <span className="t-body-medium">{d.getUTCDate()}</span>
                    </button>
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
      <div className={s.calFoot}>
        <button type="button" className={`t-label-medium ${s.linkBtn}`} disabled={!allowed(todayDate)} onClick={() => onPick(today)}>
          Today
        </button>
        <button type="button" className={`t-label-medium ${s.linkBtn}`} onClick={onClose}>
          Cancel
        </button>
      </div>
    </div>
  );
}

/* ── Time picker ── */
const STEP = 15;
const TIMES = Array.from({ length: (24 * 60) / STEP }, (_, i) => `${pad(Math.floor((i * STEP) / 60))}:${pad((i * STEP) % 60)}`);

/** Reads "10:15", "10.15", "1015", "9:5" or "9" (24-hour). */
export function parseTime(text: string): string | null {
  const t = text.trim().replace('.', ':');
  if (!t) return '';
  let r: RegExpMatchArray | null;
  let h: number, m: number;
  if ((r = t.match(/^(\d{1,2}):(\d{1,2})$/))) [h, m] = [+r[1], +r[2]];
  else if ((r = t.match(/^(\d{1,2})(\d{2})$/))) [h, m] = [+r[1], +r[2]];
  else if ((r = t.match(/^(\d{1,2})$/))) [h, m] = [+r[1], 0];
  else return null;
  return h < 24 && m < 60 ? `${pad(h)}:${pad(m)}` : null;
}

type TimeProps = FieldShell & { value: string; onChange: (v: string) => void; placeholder?: string };

/** Combobox: type any time, or pick from 15-minute steps. */
export function TimePicker({ id, label, required, optional, hint, error, className, value, onChange, placeholder = 'e.g. 10:15' }: TimeProps) {
  const [typed, setTyped] = useState(value);
  const [ownError, setOwnError] = useState<string>();
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const shownError = ownError ?? error;
  const ids = useFieldIds(shownError, hint, id);
  const listId = `${ids.id}-list`;
  const listRef = useRef<HTMLUListElement>(null);
  const emitted = useRef(value);
  const emit = (v: string) => {
    emitted.current = v;
    onChange(v);
  };
  useEffect(() => {
    if (value !== emitted.current) setTyped(value);
    emitted.current = value;
  }, [value]);

  const nearest = (v: string) => {
    const p = parseTime(v);
    if (!p) return TIMES.indexOf('09:00');
    const mins = +p.slice(0, 2) * 60 + +p.slice(3);
    return Math.min(TIMES.length - 1, Math.round(mins / STEP));
  };
  const show = (index: number) => {
    setOpen(true);
    setActive(index);
    requestAnimationFrame(() => listRef.current?.querySelector(`#${CSS.escape(`${listId}-${index}`)}`)?.scrollIntoView({ block: 'nearest' }));
  };
  const commit = (text: string) => {
    const v = parseTime(text);
    if (v === null) {
      setOwnError('Enter a time like 10:15');
      emit('');
      return;
    }
    setOwnError(undefined);
    emit(v);
    setTyped(v);
  };
  const pick = (v: string) => {
    setOwnError(undefined);
    emit(v);
    setTyped(v);
    setOpen(false);
  };

  return (
    <Field id={ids.id} label={label} required={required} optional={optional} hint={hint} hintId={ids.hintId} error={shownError} errorId={ids.errorId} className={className}>
      <Popover.Root open={open} onOpenChange={setOpen}>
        <Popover.Anchor asChild>
          <span className={`${f.box} ${shownError ? f.invalid : ''}`}>
            <input
              id={ids.id}
              role="combobox"
              aria-expanded={open}
              aria-controls={listId}
              aria-autocomplete="none"
              aria-activedescendant={open && active >= 0 ? `${listId}-${active}` : undefined}
              aria-invalid={shownError ? true : undefined}
              aria-describedby={ids.describedBy}
              aria-required={required || undefined}
              className={`t-body-medium ${f.input}`}
              value={typed}
              placeholder={placeholder}
              inputMode="numeric"
              autoComplete="off"
              onChange={(e) => setTyped(e.target.value)}
              onBlur={(e) => {
                if (!listRef.current?.contains(e.relatedTarget as Node)) {
                  setOpen(false);
                  commit(e.target.value);
                }
              }}
              onKeyDown={(e) => {
                if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
                  e.preventDefault();
                  if (!open) show(nearest(typed));
                  else show(Math.max(0, Math.min(TIMES.length - 1, active + (e.key === 'ArrowDown' ? 1 : -1))));
                } else if (e.key === 'Enter') {
                  e.preventDefault();
                  if (open && active >= 0) pick(TIMES[active]);
                  else commit(typed);
                } else if (e.key === 'Escape' && open) {
                  e.preventDefault();
                  setOpen(false);
                }
              }}
            />
            <button
              type="button"
              tabIndex={-1}
              className={s.fieldButton}
              aria-label="Show times"
              onClick={() => (open ? setOpen(false) : show(nearest(typed)))}
            >
              <Icon name="Clock" size={20} />
            </button>
          </span>
        </Popover.Anchor>
        <Popover.Portal>
          <Popover.Content className={`${s.panel} ${s.timePanel}`} align="start" sideOffset={4} collisionPadding={8} onOpenAutoFocus={(e) => e.preventDefault()} onCloseAutoFocus={(e) => e.preventDefault()}>
            <ul id={listId} ref={listRef} role="listbox" aria-label={label} className={s.times}>
              {TIMES.map((t, i) => (
                <li
                  key={t}
                  id={`${listId}-${i}`}
                  role="option"
                  aria-selected={t === value}
                  className={[s.time, i === active && s.timeActive, t === value && s.timeSelected].filter(Boolean).join(' ')}
                  onMouseDown={(e) => e.preventDefault()}
                  onMouseEnter={() => setActive(i)}
                  onClick={() => pick(t)}
                >
                  <span className="t-body-medium tabular">{t}</span>
                  {t === value && <Icon name="Check" size={16} />}
                </li>
              ))}
            </ul>
          </Popover.Content>
        </Popover.Portal>
      </Popover.Root>
    </Field>
  );
}
