import { icons, type IconName } from './icons';

type Props = {
  name: IconName;
  /** 16 (sm), 20 (md) or 24 (lg), matching size/icon/* in the design system. */
  size?: 16 | 20 | 24 | 12 | 14 | 32;
  className?: string;
  /** Give a label only when the icon carries meaning on its own; decorative icons stay hidden from screen readers. */
  label?: string;
};

export function Icon({ name, size = 20, className, label }: Props) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 20 20"
      fill="none"
      stroke="currentColor"
      className={className}
      role={label ? 'img' : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
      focusable="false"
      dangerouslySetInnerHTML={{ __html: icons[name] }}
    />
  );
}
