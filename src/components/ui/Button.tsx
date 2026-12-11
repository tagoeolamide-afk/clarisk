// Button, Icon button, Link and Button with badge — Figma "Button" (4 types × 2 sizes × 5 states),
// "Icon button", "Link" and "Button with badge". Hover/pressed/focus/disabled come from CSS states.
import { forwardRef, type ButtonHTMLAttributes, type ReactNode } from 'react';
import { Link as RouterLink } from 'react-router-dom';
import { Icon } from '../icon/Icon';
import type { IconName } from '../icon/icons';
import { CountBadge } from './Badges';
import { Tooltip } from './Feedback';
import s from './Button.module.css';

export type ButtonType = 'primary' | 'secondary' | 'tertiary' | 'destructive';
type Size = 'md' | 'sm';

type ButtonProps = Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'type'> & {
  variant?: ButtonType;
  size?: Size;
  icon?: IconName;
  iconRight?: IconName;
  /** Shows a spinner, keeps the width, and blocks repeat clicks (double-submit guard). */
  loading?: boolean;
  /** Renders a router link styled as a button. */
  to?: string;
  type?: 'button' | 'submit' | 'reset';
};

const cx = (...c: (string | false | undefined)[]) => c.filter(Boolean).join(' ');

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  { variant = 'primary', size = 'md', icon, iconRight, loading, to, className, children, disabled, type = 'button', onClick, ...rest },
  ref,
) {
  const cls = cx(s.btn, s[variant], size === 'sm' && s.sm, loading && s.loading, className);
  const iconSize = size === 'sm' ? 16 : 20;
  const inner = (
    <>
      {loading ? <Icon name="Spinner" size={iconSize} className={s.spin} /> : icon && <Icon name={icon} size={iconSize} />}
      <span>{children}</span>
      {iconRight && !loading && <Icon name={iconRight} size={iconSize} />}
    </>
  );
  if (to && !disabled) {
    return (
      <RouterLink to={to} className={cls}>
        {inner}
      </RouterLink>
    );
  }
  return (
    <button
      ref={ref}
      type={type}
      className={cls}
      disabled={disabled}
      aria-busy={loading || undefined}
      onClick={loading ? (e) => e.preventDefault() : onClick}
      {...rest}
    >
      {inner}
    </button>
  );
});

type IconButtonProps = Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'type'> & {
  icon: IconName;
  /** Required: an icon-only button needs an accessible name. Also shown as the native tooltip. */
  label: string;
  variant?: 'secondary' | 'tertiary';
  size?: Size;
};

export const IconButton = forwardRef<HTMLButtonElement, IconButtonProps>(function IconButton(
  { icon, label, variant = 'tertiary', size = 'md', className, ...rest },
  ref,
) {
  // The label is also the tooltip (our own, not the browser's title text).
  return (
    <Tooltip content={label}>
      <button ref={ref} type="button" aria-label={label} className={cx(s.iconBtn, s[`i_${variant}`], size === 'sm' && s.iconSm, className)} {...rest}>
        <Icon name={icon} size={20} />
      </button>
    </Tooltip>
  );
});

type LinkProps = { to?: string; href?: string; external?: boolean; children: ReactNode; className?: string; onClick?: () => void };

/** Text link. Internal routes use `to`; `external` adds the icon and opens in a new tab with a hidden notice. */
export function TextLink({ to, href, external, children, className, onClick }: LinkProps) {
  const cls = cx(s.link, className);
  const content = (
    <>
      {children}
      {external && (
        <>
          <Icon name="ExternalLink" size={16} />
          <span className="sr-only"> (opens in a new tab)</span>
        </>
      )}
    </>
  );
  if (to) {
    return (
      <RouterLink to={to} className={cls} onClick={onClick}>
        {content}
      </RouterLink>
    );
  }
  if (href) {
    return (
      <a href={href} className={cls} target={external ? '_blank' : undefined} rel={external ? 'noreferrer' : undefined}>
        {content}
      </a>
    );
  }
  return (
    <button type="button" className={cx(cls, s.linkButton)} onClick={onClick}>
      {content}
    </button>
  );
}

/** "View outstanding actions (5)": a secondary sm button carrying a count. The count is read out with the label. */
export function ButtonWithBadge({ children, count, onClick }: { children: ReactNode; count: number; onClick?: () => void }) {
  return (
    <button type="button" className={cx(s.btn, s.secondary, s.sm, s.withBadge)} onClick={onClick}>
      <span>{children}</span>
      {count > 0 ? <CountBadge count={count} tone="attention" /> : <CountBadge count={0} tone="neutral" />}
    </button>
  );
}
