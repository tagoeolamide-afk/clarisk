// Feedback — Figma "Alert" (4 statuses × Default/Compact; no left strip, D-161), "Toast", "Empty state" (D-156: bare 32 px icon),
// "Tooltip", plus Spinner and Skeleton for the loading state every screen needs (D-157 state rules).
import { useEffect, useRef, useState, type ReactNode } from 'react';
import * as TooltipPrimitive from '@radix-ui/react-tooltip';
import { create } from 'zustand';
import { Icon } from '../icon/Icon';
import type { IconName } from '../icon/icons';
import s from './Feedback.module.css';

type Status = 'info' | 'success' | 'warning' | 'error';
const statusIcon: Record<Status, IconName> = { info: 'Info', success: 'Success', warning: 'Warning', error: 'Error' };

export function Alert({
  status = 'info',
  title,
  children,
  compact,
  action,
}: {
  status?: Status;
  title: ReactNode;
  children?: ReactNode;
  compact?: boolean;
  action?: ReactNode;
}) {
  return (
    <div className={`${s.alert} ${s[status]} ${compact ? s.compact : ''}`} role={status === 'error' ? 'alert' : 'status'}>
      <div className={s.body}>
        <Icon name={statusIcon[status]} size={20} className={s.icon} />
        <div className={s.text}>
          <p className={`t-body-medium-emphasized ${s.title}`}>{title}</p>
          {children && !compact && <div className="t-body-medium">{children}</div>}
          {action && <div className={s.action}>{action}</div>}
        </div>
      </div>
    </div>
  );
}

/* ── Toast ─────────────────────────────────────────────── */
type ToastItem = { id: number; status: 'success' | 'error' | 'info'; message: string; action?: { label: string; onClick: () => void } };

type ToastState = { toasts: ToastItem[]; show: (t: Omit<ToastItem, 'id'>) => void; dismiss: (id: number) => void };
let seq = 0;
export const useToasts = create<ToastState>((set) => ({
  toasts: [],
  show: (t) => set((st) => ({ toasts: [...st.toasts.slice(-2), { ...t, id: ++seq }] })),
  dismiss: (id) => set((st) => ({ toasts: st.toasts.filter((x) => x.id !== id) })),
}));
/** Call from anywhere: toast({ status: 'success', message: 'Update requested from Grace Eze' }). */
export const toast = (t: Omit<ToastItem, 'id'>) => useToasts.getState().show(t);

const toastIcon: Record<ToastItem['status'], IconName> = { success: 'Success', error: 'Error', info: 'Info' };

function ToastView({ t }: { t: ToastItem }) {
  const dismiss = useToasts((st) => st.dismiss);
  const [paused, setPaused] = useState(false);
  useEffect(() => {
    if (paused) return;
    const timer = window.setTimeout(() => dismiss(t.id), 6000);
    return () => window.clearTimeout(timer);
  }, [paused, t.id, dismiss]);
  return (
    <div
      className={`${s.toast} ${s[`t_${t.status}`]}`}
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocus={() => setPaused(true)}
      onBlur={() => setPaused(false)}
    >
      <Icon name={toastIcon[t.status]} size={20} className={s.toastIcon} />
      <p className={`t-body-medium ${s.toastMsg}`}>{t.message}</p>
      {t.action && (
        <button
          type="button"
          className={`t-label-medium ${s.toastAction}`}
          onClick={() => {
            t.action!.onClick();
            dismiss(t.id);
          }}
        >
          {t.action.label}
        </button>
      )}
      <button type="button" className={s.toastClose} aria-label="Dismiss" onClick={() => dismiss(t.id)}>
        <Icon name="Close" size={16} />
      </button>
    </div>
  );
}

/** Mounted once in the shell. A polite live region, so screen readers announce each toast without moving focus. */
export function Toaster() {
  const toasts = useToasts((st) => st.toasts);
  return (
    <div className={s.toaster} role="status" aria-live="polite">
      {toasts.map((t) => (
        <ToastView key={t.id} t={t} />
      ))}
    </div>
  );
}

/* ── Empty state ───────────────────────────────────────── */
export function EmptyState({ icon = 'Search', title, children, action }: { icon?: IconName; title: string; children?: ReactNode; action?: ReactNode }) {
  return (
    <div className={s.empty}>
      <Icon name={icon} size={32} className={s.emptyIcon} />
      <h3 className="t-title-small">{title}</h3>
      {children && <p className={`t-body-medium ${s.emptyBody}`}>{children}</p>}
      {action && <div className={s.emptyAction}>{action}</div>}
    </div>
  );
}

/* ── Tooltip ───────────────────────────────────────────── */
/**
 * Shows on hover and keyboard focus, dismisses with Escape (WCAG 1.4.13). Wrap one focusable element.
 * Rendered in a portal, so a table or dialog never clips it; it flips to stay on screen.
 */
export function Tooltip({ content, side = 'top', children, disabled }: { content: string; side?: 'top' | 'bottom' | 'right'; children: ReactNode; disabled?: boolean }) {
  const [open, setOpen] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);
  // Disabled: render the child alone, e.g. a nav link whose label is already on screen.
  if (disabled) return <>{children}</>;
  // Open for the pointer or keyboard focus only, not when a dialog moves focus to its Close button.
  const onOpenChange = (next: boolean) => {
    const el = trigger.current;
    if (next && el && !el.matches(':hover') && !el.matches(':focus-visible')) return;
    setOpen(next);
  };
  return (
    <TooltipPrimitive.Root open={open} onOpenChange={onOpenChange}>
      <TooltipPrimitive.Trigger asChild ref={trigger}>
        {children}
      </TooltipPrimitive.Trigger>
      <TooltipPrimitive.Portal>
        <TooltipPrimitive.Content side={side} sideOffset={6} collisionPadding={8} className={`t-body-small ${s.tip}`}>
          {content}
          <TooltipPrimitive.Arrow className={s.tipArrow} width={10} height={5} />
        </TooltipPrimitive.Content>
      </TooltipPrimitive.Portal>
    </TooltipPrimitive.Root>
  );
}

/** One per app: a short delay before the first tooltip, then instant while moving between controls. */
export const TooltipProvider = ({ children }: { children: ReactNode }) => (
  <TooltipPrimitive.Provider delayDuration={400} skipDelayDuration={300}>
    {children}
  </TooltipPrimitive.Provider>
);

/* ── Loading ───────────────────────────────────────────── */
export function Spinner({ label = 'Loading', size = 20 }: { label?: string; size?: 16 | 20 | 24 | 32 }) {
  return (
    <span className={s.spinner} role="status">
      <Icon name="Spinner" size={size} className={s.spin} />
      <span className="sr-only">{label}</span>
    </span>
  );
}

export function Skeleton({ width = '100%', height = 16, radius = 4 }: { width?: number | string; height?: number; radius?: number }) {
  return <span className={s.skeleton} style={{ width, height, borderRadius: radius }} aria-hidden="true" />;
}
