// Data display — Figma "Table header cell" / "Table cell" (vertical gridlines on every table, D-086),
// "Pagination", "Tab", "Card", "Key figure", "Breadcrumb" and "AI suggestion" (D-012, D-064, D-065).
import type { ReactNode, ThHTMLAttributes, TdHTMLAttributes, HTMLAttributes } from 'react';
import { Link } from 'react-router-dom';
import * as TabsPrimitive from '@radix-ui/react-tabs';
import type { IconName } from '../icon/icons';
import { Icon } from '../icon/Icon';
import { Button, IconButton } from './Button';
import { Flag } from './Badges';
import s from './Data.module.css';

/* ── Table ─────────────────────────────────────────────── */
export function Table({ caption, children, minWidth }: { caption: string; children: ReactNode; minWidth?: number }) {
  return (
    <div className={s.tableWrap} tabIndex={0} role="region" aria-label={caption}>
      <table className={s.table} style={minWidth ? { minWidth } : undefined}>
        <caption className="sr-only">{caption}</caption>
        {children}
      </table>
    </div>
  );
}

export type SortDir = 'ascending' | 'descending' | 'none';

type ThProps = ThHTMLAttributes<HTMLTableCellElement> & {
  align?: 'left' | 'right';
  /** Omit for "Not sortable". */
  sort?: SortDir;
  onSort?: () => void;
  width?: number | string;
};

export function Th({ children, align = 'left', sort, onSort, width, className, ...rest }: ThProps) {
  const sortable = sort !== undefined;
  return (
    <th
      scope="col"
      aria-sort={sortable && sort !== 'none' ? sort : undefined}
      className={`t-label-small-emphasized ${s.th} ${align === 'right' ? s.right : ''} ${className ?? ''}`}
      style={width ? { width } : undefined}
      {...rest}
    >
      {sortable ? (
        <button type="button" className={s.sortBtn} onClick={onSort}>
          {children}
          <Icon name={sort === 'none' ? 'SortBoth' : 'SortDesc'} size={16} className={sort === 'ascending' ? s.flip : undefined} />
        </button>
      ) : (
        children
      )}
    </th>
  );
}

export function Tr({ selected, className, ...rest }: HTMLAttributes<HTMLTableRowElement> & { selected?: boolean }) {
  return <tr className={`${s.tr} ${selected ? s.selected : ''} ${className ?? ''}`} aria-selected={selected || undefined} {...rest} />;
}

type CellType = 'text' | 'emphasis' | 'number' | 'link' | 'secondary' | 'badge';

export function Td({ type = 'text', className, ...rest }: TdHTMLAttributes<HTMLTableCellElement> & { type?: CellType }) {
  const style = type === 'emphasis' ? 't-body-medium-emphasized' : 't-body-medium';
  return <td className={`${style} ${s.td} ${s[`td_${type}`]} ${className ?? ''}`} {...rest} />;
}

/* ── Pagination ────────────────────────────────────────── */
function pageList(current: number, total: number): (number | '…')[] {
  if (total <= 7) return Array.from({ length: total }, (_, i) => i + 1);
  const set = new Set([1, total, current - 1, current, current + 1].filter((n) => n >= 1 && n <= total));
  const sorted = [...set].sort((a, b) => a - b);
  const out: (number | '…')[] = [];
  sorted.forEach((n, i) => {
    if (i && n - sorted[i - 1] > 1) out.push('…');
    out.push(n);
  });
  return out;
}

export function Pagination({
  page,
  pageSize,
  total,
  noun = 'incidents',
  onPage,
}: {
  page: number;
  pageSize: number;
  total: number;
  noun?: string;
  onPage: (p: number) => void;
}) {
  const pages = Math.max(1, Math.ceil(total / pageSize));
  const from = total ? (page - 1) * pageSize + 1 : 0;
  const to = Math.min(total, page * pageSize);
  return (
    <nav className={s.pagination} aria-label="Pagination">
      <p className={`t-body-medium ${s.muted}`}>
        Showing {from}–{to} of {total} {noun}
      </p>
      <div className={s.pages}>
        <IconButton icon="ChevronLeft" size="sm" label="Previous page" disabled={page <= 1} onClick={() => onPage(page - 1)} />
        {pageList(page, pages).map((p, i) =>
          p === '…' ? (
            <span key={`gap${i}`} className={`t-body-medium ${s.gap}`} aria-hidden="true">
              …
            </span>
          ) : (
            <button
              key={p}
              type="button"
              className={`t-label-medium ${s.page} ${p === page ? s.current : ''}`}
              aria-current={p === page ? 'page' : undefined}
              aria-label={`Page ${p}`}
              onClick={() => onPage(p)}
            >
              {p}
            </button>
          ),
        )}
        <IconButton icon="ChevronRight" size="sm" label="Next page" disabled={page >= pages} onClick={() => onPage(page + 1)} />
      </div>
    </nav>
  );
}

/* ── Tabs ──────────────────────────────────────────────── */
export type TabDef = { value: string; label: string; count?: number; icon?: IconName; content: ReactNode };

/** Arrow keys move between tabs (Radix); the selected tab can be driven from the URL (?tab=). */
export function Tabs({ tabs, value, onValueChange, label }: { tabs: TabDef[]; value: string; onValueChange: (v: string) => void; label: string }) {
  return (
    <TabsPrimitive.Root value={value} onValueChange={onValueChange} className={s.tabsRoot}>
      <TabsPrimitive.List className={s.tabList} aria-label={label}>
        {tabs.map((t) => (
          <TabsPrimitive.Trigger key={t.value} value={t.value} className={s.tab}>
            {t.icon && <Icon name={t.icon} size={16} />}
            <span className="t-label-medium">{t.label}</span>
            {t.count !== undefined && <span className={`t-label-small-emphasized ${s.tabCount}`}>{t.count}</span>}
          </TabsPrimitive.Trigger>
        ))}
      </TabsPrimitive.List>
      {tabs.map((t) => (
        <TabsPrimitive.Content key={t.value} value={t.value} className={s.tabPanel}>
          {t.content}
        </TabsPrimitive.Content>
      ))}
    </TabsPrimitive.Root>
  );
}

/* ── Card ──────────────────────────────────────────────── */
export function Card({
  title,
  actions,
  children,
  selected,
  headingLevel = 2,
  className,
}: {
  title?: ReactNode;
  actions?: ReactNode;
  children: ReactNode;
  selected?: boolean;
  headingLevel?: 2 | 3;
  className?: string;
}) {
  const H = `h${headingLevel}` as 'h2' | 'h3';
  return (
    <section className={`${s.card} ${selected ? s.cardSelected : ''} ${className ?? ''}`}>
      {title && (
        <header className={s.cardHeader}>
          <H className="t-title-small">{title}</H>
          {actions && <div className={s.cardActions}>{actions}</div>}
        </header>
      )}
      <div className={title ? s.cardBody : s.cardBodyBare}>{children}</div>
    </section>
  );
}

/* ── Key figure ────────────────────────────────────────── */
export function KeyFigure({
  label,
  value,
  context,
  attention,
  attentionLabel = 'Overdue',
  to,
}: {
  label: string;
  value: ReactNode;
  context?: ReactNode;
  attention?: boolean;
  attentionLabel?: string;
  /** Makes the whole figure a drill-down link. */
  to?: string;
}) {
  const inner = (
    <>
      <span className={`t-label-medium ${s.muted}`}>{label}</span>
      <span className={s.valueRow}>
        <span className="t-data-large tabular">{value}</span>
        {attention && <Flag flag="Overdue" label={attentionLabel} />}
      </span>
      {context && <span className={`t-body-small ${s.muted}`}>{context}</span>}
    </>
  );
  return to ? (
    <Link to={to} className={`${s.kpi} ${s.kpiLink}`}>
      {inner}
    </Link>
  ) : (
    <div className={s.kpi}>{inner}</div>
  );
}

/* ── Breadcrumb ────────────────────────────────────────── */
export function Breadcrumb({ items }: { items: { label: string; to?: string }[] }) {
  return (
    <nav aria-label="Breadcrumb">
      <ol className={s.crumbs}>
        {items.map((it, i) => (
          <li key={it.label} className="t-body-medium">
            {i > 0 && <Icon name="ChevronRight" size={16} className={s.crumbSep} />}
            {it.to && i < items.length - 1 ? (
              <Link to={it.to} className={s.crumbLink}>
                {it.label}
              </Link>
            ) : (
              <span aria-current="page" className={s.muted}>
                {it.label}
              </span>
            )}
          </li>
        ))}
      </ol>
    </nav>
  );
}

/* ── AI suggestion ─────────────────────────────────────── */
export type AIState = 'suggested' | 'accepted' | 'rejected';
const confBars = { Low: 1, Medium: 2, High: 3 } as const;

/** AI content is always labelled, shows its reason and confidence, and waits for a person (D-012, D-064). */
export function AISuggestion({
  field,
  value,
  reason,
  confidence = 'High',
  state = 'suggested',
  outcome,
  onAccept,
  onEdit,
  onReject,
  actions,
  children,
}: {
  field: string;
  value: ReactNode;
  reason: ReactNode;
  confidence?: keyof typeof confBars;
  state?: AIState;
  outcome?: string;
  onAccept?: () => void;
  onEdit?: () => void;
  onReject?: () => void;
  /** Replaces Accept · Edit · Reject (e.g. Link both · Review · Dismiss for recurrence). */
  actions?: ReactNode;
  /** A working view inside the card (edit, reject reason, confirm); replaces the buttons. */
  children?: ReactNode;
}) {
  return (
    <div className={s.ai} role="group" aria-label={`AI suggestion for ${field}`}>
      <div className={s.aiHeader}>
        <Icon name="Sparkle" size={16} />
        <span className="t-label-small-emphasized">AI suggestion</span>
        <span className={s.conf}>
          <span className={`t-label-small ${s.muted}`}>{confidence} confidence</span>
          <span className={s.confBars} aria-hidden="true">
            {[6, 8, 10].map((h, i) => (
              <span key={h} style={{ height: h, opacity: i < confBars[confidence] ? 1 : 0.3 }} />
            ))}
          </span>
        </span>
      </div>
      <p className={s.aiValue}>
        <span className={`t-body-medium ${s.muted}`}>{field}:</span> <span className="t-body-medium-emphasized">{value}</span>
      </p>
      <p className={`t-body-small ${s.muted}`}>{reason}</p>
      {children ? (
        children
      ) : state === 'suggested' && actions ? (
        <div className={s.aiActions}>{actions}</div>
      ) : state === 'suggested' ? (
        <div className={s.aiActions}>
          <Button variant="secondary" size="sm" icon="Check" onClick={onAccept}>
            Accept
          </Button>
          <Button variant="tertiary" size="sm" onClick={onEdit}>
            Edit
          </Button>
          <Button variant="tertiary" size="sm" onClick={onReject}>
            Reject
          </Button>
        </div>
      ) : (
        <p className={`t-body-small ${s.outcome} ${state === 'accepted' ? s.accepted : s.rejected}`}>
          <Icon name={state === 'accepted' ? 'Success' : 'Close'} size={16} />
          {outcome}
        </p>
      )}
    </div>
  );
}
