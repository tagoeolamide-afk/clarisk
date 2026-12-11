// Overlays — Figma "Modal" (Default/Destructive), the docked side Panel (triage, decision, AI; 400 px from
// layout/panel-width), and "Menu". All three trap focus, close with Escape, and return focus to their trigger.
import { useRef, type KeyboardEvent, type ReactNode } from 'react';
import * as Dialog from '@radix-ui/react-dialog';
import * as Popover from '@radix-ui/react-popover';
import { Button, IconButton } from './Button';
import s from './Overlay.module.css';

/**
 * Remembers what had focus when an overlay opened and puts focus back there when it closes (WCAG 2.4.3).
 * Radix does this itself only when it renders the trigger; our overlays are opened from many places.
 */
function useReturnFocus(open: boolean) {
  const opener = useRef<HTMLElement | null>(null);
  const wasOpen = useRef(false);
  if (open && !wasOpen.current && typeof document !== 'undefined') opener.current = document.activeElement as HTMLElement | null;
  wasOpen.current = open;
  return (e: Event) => {
    if (opener.current && document.contains(opener.current)) {
      e.preventDefault();
      opener.current.focus();
    }
  };
}

type ModalProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  children: ReactNode;
  confirmLabel?: string;
  onConfirm?: () => void;
  cancelLabel?: string;
  destructive?: boolean;
  confirmDisabled?: boolean;
  loading?: boolean;
  /** Line under the title. */
  subtitle?: ReactNode;
  /** Explains what happens next; sits left of the buttons (T01 Request update, T06 Escalate). */
  note?: ReactNode;
  /** Replaces the buttons, for view-only dialogs (T02 Outstanding actions). */
  footer?: ReactNode;
  /** Wider dialogs that hold a table (default 560). */
  width?: number;
};

/** Confirmations. Destructive actions are always confirmed here, with a red confirm button (DS rule). */
export function Modal({ open, onOpenChange, title, children, confirmLabel, onConfirm, cancelLabel = 'Cancel', destructive, confirmDisabled, loading, subtitle, note, footer, width }: ModalProps) {
  const returnFocus = useReturnFocus(open);
  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className={s.scrim} />
        <Dialog.Content className={s.modal} style={width ? { width: `min(${width}px, calc(100vw - 32px))` } : undefined} aria-describedby={undefined} onCloseAutoFocus={returnFocus}>
          <header className={s.modalHeader}>
            <div className={s.panelTitle}>
              <Dialog.Title className="t-title-large">{title}</Dialog.Title>
              {subtitle && <p className={`t-body-small ${s.muted}`}>{subtitle}</p>}
            </div>
            <Dialog.Close asChild>
              <IconButton icon="Close" size="sm" label="Close" />
            </Dialog.Close>
          </header>
          <div className={`t-body-medium ${s.modalBody}`}>{children}</div>
          <footer className={s.modalFooter}>
            {note && <p className={`t-body-small ${s.muted} ${s.footerNote}`}>{note}</p>}
            {footer ?? (
              <>
                <Dialog.Close asChild>
                  <Button variant="secondary">{cancelLabel}</Button>
                </Dialog.Close>
                <Button variant={destructive ? 'destructive' : 'primary'} onClick={onConfirm} disabled={confirmDisabled} loading={loading}>
                  {confirmLabel}
                </Button>
              </>
            )}
          </footer>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

type PanelProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  subtitle?: ReactNode;
  children: ReactNode;
  footer?: ReactNode;
  /** Wider panels for multi-step work (triage: 520). Defaults to the layout token (400). */
  width?: number;
};

/** Right-hand working panel (triage, decision, AI assistant). Full width on mobile. */
export function Panel({ open, onOpenChange, title, subtitle, children, footer, width }: PanelProps) {
  const returnFocus = useReturnFocus(open);
  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className={s.scrimLight} />
        <Dialog.Content className={s.panel} style={width ? { width: `min(${width}px, 100vw)` } : undefined} aria-describedby={undefined} onCloseAutoFocus={returnFocus}>
          <header className={s.panelHeader}>
            <div className={s.panelTitle}>
              <Dialog.Title className="t-title-large">{title}</Dialog.Title>
              {subtitle && <p className={`t-body-small ${s.muted}`}>{subtitle}</p>}
            </div>
            <Dialog.Close asChild>
              <IconButton icon="Close" size="sm" label="Close panel" />
            </Dialog.Close>
          </header>
          <div className={s.panelBody}>{children}</div>
          {footer && <footer className={s.panelFooter}>{footer}</footer>}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

export type MenuEntry = { label: string; onSelect: () => void; destructive?: boolean } | 'divider' | { note: string };

/** Overflow menu (the "More" icon button). Items close the menu when chosen. */
/** ARIA menu keys: arrows move between items (wrapping), Home and End jump, a letter jumps to the next item starting
 *  with it. Tab leaves the menu (Radix closes it); Escape closes and returns focus to the trigger. */
function onMenuKey(e: KeyboardEvent<HTMLDivElement>) {
  const items = Array.from(e.currentTarget.querySelectorAll<HTMLButtonElement>('[role="menuitem"]:not(:disabled)'));
  if (!items.length) return;
  const at = items.indexOf(document.activeElement as HTMLButtonElement);
  const go = (n: number) => {
    e.preventDefault();
    items[(n + items.length) % items.length].focus();
  };
  if (e.key === 'ArrowDown') go(at + 1);
  else if (e.key === 'ArrowUp') go(at < 0 ? items.length - 1 : at - 1);
  else if (e.key === 'Home') go(0);
  else if (e.key === 'End') go(items.length - 1);
  else if (e.key.length === 1 && /\S/.test(e.key) && !e.ctrlKey && !e.metaKey && !e.altKey) {
    const k = e.key.toLowerCase();
    const order = [...items.slice(at + 1), ...items.slice(0, at + 1)];
    const hit = order.find((b) => (b.textContent ?? '').trim().toLowerCase().startsWith(k));
    if (hit) go(items.indexOf(hit));
  }
}

export function Menu({ trigger, items, label }: { trigger: ReactNode; items: MenuEntry[]; label: string }) {
  return (
    <Popover.Root>
      <Popover.Trigger asChild>{trigger}</Popover.Trigger>
      <Popover.Portal>
        <Popover.Content className={s.menu} align="end" sideOffset={4} role="menu" aria-label={label} onKeyDown={onMenuKey}>
          {items.map((it, i) =>
            it === 'divider' ? (
              <hr key={i} className={s.divider} role="separator" />
            ) : 'note' in it ? (
              <p key={i} className={`t-body-small ${s.note}`} role="none">
                {it.note}
              </p>
            ) : (
              <Popover.Close asChild key={it.label}>
                <button type="button" role="menuitem" className={`t-body-medium ${s.menuItem} ${it.destructive ? s.danger : ''}`} onClick={it.onSelect}>
                  {it.label}
                </button>
              </Popover.Close>
            ),
          )}
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}
