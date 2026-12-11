// Filter button + menu (Review queue, Actions, Dashboard, Register). Shows "Label: value" and a selected tint while
// filtering. `clearable` adds the × that removes the filter in one step (T01 filtered chips).
import { Icon } from '../icon/Icon';
import { Menu } from './Overlay';
import { Tooltip } from './Feedback';
import s from './FilterMenu.module.css';

export function FilterMenu({
  label,
  value,
  options,
  onChange,
  disabled,
  clearable,
  allLabel = 'All',
}: {
  label: string;
  value: string;
  options: string[];
  onChange: (v: string) => void;
  disabled?: boolean;
  clearable?: boolean;
  /** The "no filter" entry, e.g. "All time" for Period. */
  allLabel?: string;
}) {
  const shown = value || (allLabel !== 'All' ? allLabel : '');
  const trigger = (
    <button
      type="button"
      className={`t-label-medium ${s.filter} ${value ? s.filterOn : ''} ${clearable && value ? s.joined : ''}`}
      disabled={disabled}
      aria-label={`${label}: ${value || allLabel}`}
    >
      {shown ? `${label}: ${shown}` : label}
      {!(clearable && value) && <Icon name="ChevronDown" size={16} />}
    </button>
  );
  if (disabled) return trigger;
  const menu = <Menu label={label} trigger={trigger} items={[{ label: allLabel, onSelect: () => onChange('') }, 'divider', ...options.map((o) => ({ label: o, onSelect: () => onChange(o) }))]} />;
  if (!(clearable && value)) return menu;
  return (
    <span className={s.chip}>
      {menu}
      <Tooltip content={`Remove ${label}: ${value}`}>
        <button type="button" className={s.clear} aria-label={`Remove ${label}: ${value}`} onClick={() => onChange('')}>
          <Icon name="Close" size={16} />
        </button>
      </Tooltip>
    </span>
  );
}
