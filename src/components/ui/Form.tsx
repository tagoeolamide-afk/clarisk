// Form controls — Figma "Text input" (Text/Search/Date), "Textarea", "Select", "Checkbox", "Radio", "Toggle",
// "Choice card", "File upload" and "Filter chip". Every field wires label, hint and error to the control
// (aria-describedby / aria-invalid) so screen readers hear the same thing sighted users see.
import { useId, useRef, useState, type ReactNode, type Ref, type InputHTMLAttributes, type TextareaHTMLAttributes } from 'react';
import * as RadioGroupPrimitive from '@radix-ui/react-radio-group';
import * as SelectPrimitive from '@radix-ui/react-select';
import { Icon } from '../icon/Icon';
import { IconButton } from './Button';
import s from './Form.module.css';

/** `id` is optional: pass one when an error summary must link to the field. */
export type FieldShell = { label: string; required?: boolean; optional?: boolean; hint?: string; error?: string; className?: string; id?: string };

export function useFieldIds(error?: string, hint?: string, fixedId?: string) {
  const auto = useId();
  const id = fixedId ?? auto;
  const hintId = hint ? `${id}-hint` : undefined;
  const errorId = error ? `${id}-error` : undefined;
  return { id, hintId, errorId, describedBy: [errorId, hintId].filter(Boolean).join(' ') || undefined };
}

export function ErrorMessage({ id, children }: { id?: string; children: ReactNode }) {
  return (
    <p id={id} className={`t-body-small-emphasized ${s.error}`}>
      <Icon name="Error" size={16} />
      <span>{children}</span>
    </p>
  );
}

/** Label row, hint and error; error sits above the control (as in Figma) so it is read before the value. */
export function Field({ id, label, required, optional, hint, hintId, error, errorId, className, children, footer }: FieldShell & {
  id: string;
  hintId?: string;
  errorId?: string;
  children: ReactNode;
  footer?: ReactNode;
}) {
  return (
    <div className={`${s.field} ${className ?? ''}`}>
      <label htmlFor={id} className={`t-body-medium-emphasized ${s.label}`}>
        {label}
        {required && (
          <span className={s.req} aria-hidden="true">
            *
          </span>
        )}
        {required && <span className="sr-only"> (required)</span>}
        {optional && <span className={`t-body-medium ${s.optional}`}> (optional)</span>}
      </label>
      {hint && (
        <p id={hintId} className={`t-body-small ${s.hint}`}>
          {hint}
        </p>
      )}
      {error && <ErrorMessage id={errorId}>{error}</ErrorMessage>}
      {children}
      {footer}
    </div>
  );
}

type TextInputProps = FieldShell & Omit<InputHTMLAttributes<HTMLInputElement>, 'type'> & { type?: 'text' | 'search' | 'date' | 'time' | 'email' | 'password'; ref?: Ref<HTMLInputElement> };

export function TextInput({ id, label, required, optional, hint, error, className, type = 'text', disabled, ...rest }: TextInputProps) {
  const ids = useFieldIds(error, hint, id);
  return (
    <Field id={ids.id} label={label} required={required} optional={optional} hint={hint} hintId={ids.hintId} error={error} errorId={ids.errorId} className={className}>
      <span className={`${s.box} ${error ? s.invalid : ''} ${disabled ? s.disabled : ''}`}>
        {type === 'search' && <Icon name="Search" size={20} className={s.lead} />}
        <input
          id={ids.id}
          type={type}
          className={`t-body-medium ${s.input}`}
          aria-invalid={error ? true : undefined}
          aria-describedby={ids.describedBy}
          aria-required={required || undefined}
          disabled={disabled}
          {...rest}
        />
        {type === 'date' && <Icon name="Calendar" size={20} className={s.trail} />}
        {type === 'time' && <Icon name="Clock" size={20} className={s.trail} />}
      </span>
    </Field>
  );
}

type TextareaProps = FieldShell & TextareaHTMLAttributes<HTMLTextAreaElement> & { maxLength?: number };

export function Textarea({ id, label, required, optional, hint, error, className, maxLength = 2000, value, disabled, ...rest }: TextareaProps) {
  const ids = useFieldIds(error, hint, id);
  const length = typeof value === 'string' ? value.length : 0;
  return (
    <Field
      id={ids.id}
      label={label}
      required={required}
      optional={optional}
      hint={hint}
      hintId={ids.hintId}
      error={error}
      errorId={ids.errorId}
      className={className}
      footer={
        <p className={`t-utility-caption ${s.counter}`} aria-live="polite" aria-atomic="true">
          {length} / {maxLength}
        </p>
      }
    >
      <textarea
        id={ids.id}
        className={`t-body-medium ${s.box} ${s.textarea} ${error ? s.invalid : ''} ${disabled ? s.disabled : ''}`}
        aria-invalid={error ? true : undefined}
        aria-describedby={ids.describedBy}
        aria-required={required || undefined}
        maxLength={maxLength}
        value={value}
        disabled={disabled}
        {...rest}
      />
    </Field>
  );
}

type SelectProps = FieldShell & {
  /** Options with a `group` are listed under that group's heading, in the order the groups first appear. */
  options: { value: string; label: string; disabled?: boolean; group?: string }[];
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  disabled?: boolean;
  onBlur?: () => void;
};

/**
 * Our own listbox (Radix Select), styled to the Figma field and menus. Keyboard: Space, Enter or the arrows open it;
 * arrows move, typing a letter jumps, Enter chooses, Escape closes and keeps the value.
 */
type SelectOption = SelectProps['options'][number];
function groupOptions(options: SelectOption[]): [string, SelectOption[]][] {
  const out: [string, SelectOption[]][] = [];
  for (const o of options) {
    const g = o.group ?? '';
    const last = out.find(([k]) => k === g);
    if (last) last[1].push(o);
    else out.push([g, [o]]);
  }
  return out;
}
const item = (o: SelectOption) => (
  <SelectPrimitive.Item key={o.value} value={o.value} disabled={o.disabled} className={`t-body-medium ${s.option}`}>
    <SelectPrimitive.ItemText>{o.label}</SelectPrimitive.ItemText>
    <SelectPrimitive.ItemIndicator className={s.optionCheck}>
      <Icon name="Check" size={16} />
    </SelectPrimitive.ItemIndicator>
  </SelectPrimitive.Item>
);

export function Select({ id, label, required, optional, hint, error, className, options, placeholder = 'Choose', value, onChange, disabled, onBlur }: SelectProps) {
  const ids = useFieldIds(error, hint, id);
  return (
    <Field id={ids.id} label={label} required={required} optional={optional} hint={hint} hintId={ids.hintId} error={error} errorId={ids.errorId} className={className}>
      <SelectPrimitive.Root value={value} onValueChange={onChange} disabled={disabled} required={required}>
        <SelectPrimitive.Trigger
          id={ids.id}
          className={`t-body-medium ${s.box} ${s.selectTrigger} ${error ? s.invalid : ''} ${disabled ? s.disabled : ''}`}
          aria-invalid={error ? true : undefined}
          aria-describedby={ids.describedBy}
          aria-required={required || undefined}
          onBlur={onBlur}
        >
          <span className={s.selectValue}>
            <SelectPrimitive.Value placeholder={placeholder} />
          </span>
          <SelectPrimitive.Icon asChild>
            <Icon name="ChevronDown" size={20} className={s.selectChevron} />
          </SelectPrimitive.Icon>
        </SelectPrimitive.Trigger>
        <SelectPrimitive.Portal>
          <SelectPrimitive.Content position="popper" sideOffset={4} collisionPadding={8} className={s.listbox}>
            <SelectPrimitive.Viewport className={s.listboxViewport}>
              {groupOptions(options).map(([group, list], gi) =>
                group ? (
                  <SelectPrimitive.Group key={group}>
                    {gi > 0 && <SelectPrimitive.Separator className={s.optionSeparator} />}
                    <SelectPrimitive.Label className={`t-label-small ${s.optionGroup}`}>{group}</SelectPrimitive.Label>
                    {list.map(item)}
                  </SelectPrimitive.Group>
                ) : (
                  list.map(item)
                ),
              )}
            </SelectPrimitive.Viewport>
          </SelectPrimitive.Content>
        </SelectPrimitive.Portal>
      </SelectPrimitive.Root>
    </Field>
  );
}

export function Checkbox({
  label,
  checked,
  mixed,
  onChange,
  disabled,
}: {
  label: ReactNode;
  checked: boolean;
  mixed?: boolean;
  onChange: (checked: boolean) => void;
  disabled?: boolean;
}) {
  const ref = useRef<HTMLInputElement>(null);
  return (
    <label className={`${s.check} ${disabled ? s.checkDisabled : ''}`}>
      <input
        ref={(el) => {
          ref.current = el;
          if (el) el.indeterminate = !!mixed;
        }}
        type="checkbox"
        className={s.nativeCheck}
        checked={checked}
        disabled={disabled}
        onChange={(e) => onChange(e.target.checked)}
      />
      <span className={s.control} aria-hidden="true">
        <span className={`${s.cbox} ${checked || mixed ? s.cboxOn : ''}`}>
          {mixed ? <Icon name="Minus" size={16} /> : checked && <Icon name="Check" size={16} />}
        </span>
      </span>
      <span className="t-body-medium">{label}</span>
    </label>
  );
}

/**
 * The switch alone, for tables and toolbars where the label sits elsewhere (it is still read out: pass `label`).
 * `readOnly` draws the state without a control, e.g. a permission outside edit mode; `disabled` is the inactive look.
 */
export function Switch({ id, label, checked, onChange, disabled, readOnly }: { id?: string; label?: string; checked: boolean; onChange?: (v: boolean) => void; disabled?: boolean; readOnly?: boolean }) {
  if (readOnly || !onChange)
    return (
      <span role="img" aria-label={label ? `${label}: ${checked ? 'on' : 'off'}` : checked ? 'On' : 'Off'} className={`${s.track} ${s.trackStatic} ${checked ? s.trackOn : ''} ${disabled ? s.trackInactive : ''}`}>
        <span className={s.thumb} />
      </span>
    );
  return (
    <button
      id={id}
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      className={`${s.track} ${checked ? s.trackOn : ''}`}
      onClick={() => onChange(!checked)}
    >
      <span className={s.thumb} />
    </button>
  );
}

export function Toggle({ label, checked, onChange, disabled }: { label: ReactNode; checked: boolean; onChange: (v: boolean) => void; disabled?: boolean }) {
  const id = useId();
  return (
    <div className={`${s.toggleRow} ${disabled ? s.checkDisabled : ''}`}>
      <Switch id={id} checked={checked} onChange={onChange} disabled={disabled} />
      <label htmlFor={id} className="t-body-medium">
        {label}
      </label>
    </div>
  );
}

type Option = { value: string; label: string; example?: string; disabled?: boolean };

/** Radio group with roving arrow-key focus (Radix). `cards` renders each option as a Choice card. */
export function RadioGroup({
  id,
  legend,
  required,
  hint,
  error,
  options,
  value,
  onChange,
  cards,
  columns = 1,
}: Omit<FieldShell, 'label' | 'className' | 'id'> & {
  /** Given to the group; an error-summary link to it focuses the chosen (or first) option. */
  id?: string;
  legend: string;
  options: Option[];
  value: string;
  onChange: (v: string) => void;
  cards?: boolean;
  columns?: 1 | 2 | 3;
}) {
  const ids = useFieldIds(error, hint);
  return (
    <fieldset className={s.fieldset} aria-describedby={ids.describedBy}>
      <legend className={`t-body-medium-emphasized ${s.label}`}>
        {legend}
        {required && (
          <span className={s.req} aria-hidden="true">
            *
          </span>
        )}
        {required && <span className="sr-only"> (required)</span>}
      </legend>
      {hint && (
        <p id={ids.hintId} className={`t-body-small ${s.hint}`}>
          {hint}
        </p>
      )}
      {error && <ErrorMessage id={ids.errorId}>{error}</ErrorMessage>}
      <RadioGroupPrimitive.Root
        id={id}
        className={cards ? s.cards : s.radios}
        style={cards ? { gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))` } : undefined}
        value={value}
        onValueChange={onChange}
        aria-invalid={error ? true : undefined}
        aria-required={required || undefined}
      >
        {options.map((o) => {
          const optionId = `${ids.id}-${o.value}`;
          const on = value === o.value;
          const radio = (
            <span className={s.radioRow}>
              <span className={s.control} aria-hidden="true">
                <span className={`${s.rbox} ${on ? s.rboxOn : ''}`}>{on && <span className={s.rdot} />}</span>
              </span>
              <span className="t-body-medium">{o.label}</span>
            </span>
          );
          return (
            <RadioGroupPrimitive.Item
              key={o.value}
              id={optionId}
              value={o.value}
              disabled={o.disabled}
              className={cards ? `${s.card} ${on ? s.cardOn : ''}` : s.radioItem}
              aria-describedby={o.example ? `${optionId}-ex` : undefined}
            >
              {radio}
              {cards && o.example && (
                <span id={`${optionId}-ex`} className={`t-body-small ${s.example}`}>
                  {o.example}
                </span>
              )}
            </RadioGroupPrimitive.Item>
          );
        })}
      </RadioGroupPrimitive.Root>
    </fieldset>
  );
}

export type UploadedFile = { name: string; size: number };
type Rejected = UploadedFile & { reason: string };

export const fmtSize = (b: number) => (b >= 1024 * 1024 ? `${Number((b / 1024 / 1024).toFixed(1))} MB` : `${Math.max(1, Math.round(b / 1024))} KB`);
const ALLOWED = ['pdf', 'jpg', 'jpeg', 'png', 'docx', 'xlsx'];
const MAX = 10 * 1024 * 1024;
const MAX_FILES = 5;
const VIDEO = ['mp4', 'mov', 'avi', 'mkv', 'webm'];

/** Why a file can't be attached, and what to do instead (T03 Upload Error). */
export function uploadProblem(name: string, size: number): string | null {
  const ext = (name.split('.').pop() ?? '').toLowerCase();
  const tooBig = size > MAX;
  if (VIDEO.includes(ext))
    return `${name} is a video (${ext.toUpperCase()})${tooBig ? ' and is over 10 MB' : ''}. Upload a screenshot instead, or describe the footage and say where it’s kept.`;
  if (!ALLOWED.includes(ext)) return `${name} is a ${ext ? ext.toUpperCase() : 'file type'} file, which can’t be attached. Upload a PDF, JPG, PNG, DOCX or XLSX instead.`;
  if (tooBig) return `${name} is over 10 MB. Upload a smaller copy, or describe it and say where it’s kept.`;
  return null;
}

/**
 * Evidence upload (T03): PDF, JPG, PNG, DOCX or XLSX, up to 10 MB each, up to 5 files.
 * Desktop: drop zone. Under 768 px: Take photo and Upload file tiles (T03 Mobile).
 * A refused file stays in the list in red with the reason, so the person knows what happened to it.
 */
export function FileUpload({
  label = 'Evidence',
  hideLabel,
  hint = 'PDF, JPG, PNG, DOCX or XLSX · up to 10 MB each · up to 5 files',
  files,
  onChange,
  maxFiles = MAX_FILES,
}: {
  label?: string;
  hideLabel?: boolean;
  hint?: string;
  files: UploadedFile[];
  onChange: (files: UploadedFile[]) => void;
  maxFiles?: number;
}) {
  const inputId = useId();
  const [over, setOver] = useState(false);
  const [rejected, setRejected] = useState<Rejected[]>([]);
  const [limit, setLimit] = useState<string>();
  const add = (list: FileList | null) => {
    if (!list) return;
    const ok: UploadedFile[] = [];
    const bad: Rejected[] = [];
    let room = maxFiles - files.length;
    let overLimit = false;
    for (const f of Array.from(list)) {
      const problem = uploadProblem(f.name, f.size);
      if (problem) bad.push({ name: f.name, size: f.size, reason: problem });
      else if (room <= 0) overLimit = true;
      else {
        ok.push({ name: f.name, size: f.size });
        room--;
      }
    }
    setRejected(bad);
    setLimit(overLimit ? `You can attach up to ${maxFiles} files. Remove one to add another.` : undefined);
    if (ok.length) onChange([...files, ...ok]);
  };
  const errorText = [...rejected.map((r) => r.reason), limit].filter(Boolean).join(' ');
  const describedBy = `${inputId}-hint${errorText ? ` ${inputId}-error` : ''}`;
  const picker = (id: string, extra: InputHTMLAttributes<HTMLInputElement> = {}) => (
    <input
      id={id}
      type="file"
      multiple
      accept=".pdf,.jpg,.jpeg,.png,.docx,.xlsx"
      className={s.fileInput}
      aria-describedby={describedBy}
      onChange={(e) => {
        add(e.target.files);
        e.target.value = '';
      }}
      {...extra}
    />
  );
  return (
    <div className={s.field}>
      <p className={hideLabel ? 'sr-only' : `t-body-medium-emphasized ${s.label}`} id={`${inputId}-label`}>
        {label}
      </p>
      <p className={`t-body-small ${s.hint}`} id={`${inputId}-hint`}>
        {hint}
      </p>
      <div
        className={`${s.drop} ${over ? s.dropOver : ''} ${errorText ? s.dropError : ''}`}
        onDragOver={(e) => {
          e.preventDefault();
          setOver(true);
        }}
        onDragLeave={() => setOver(false)}
        onDrop={(e) => {
          e.preventDefault();
          setOver(false);
          add(e.dataTransfer.files);
        }}
      >
        <Icon name="Upload" size={24} className={s.dropIcon} />
        <span className={s.prompt}>
          <label htmlFor={inputId} className={`t-body-medium-emphasized ${s.choose}`}>
            Choose files
          </label>
          <span className="t-body-medium">or drag them here</span>
        </span>
        {picker(inputId)}
      </div>
      <div className={s.tiles}>
        <label className={s.tile}>
          <Icon name="Camera" size={24} />
          <span className="t-label-medium">Take photo</span>
          {picker(`${inputId}-camera`, { accept: 'image/*', capture: 'environment', multiple: false })}
        </label>
        <label className={s.tile}>
          <Icon name="Upload" size={24} />
          <span className="t-label-medium">Upload file</span>
          {picker(`${inputId}-tile`)}
        </label>
      </div>
      {(files.length > 0 || rejected.length > 0) && (
        <ul className={s.files} aria-label="Attached files">
          {files.map((f, i) => (
            <li key={`${f.name}-${i}`} className={s.file}>
              <Icon name="File" size={20} />
              <span className={s.fileText}>
                <span className="t-body-medium">{f.name}</span>
                <span className={`t-body-small ${s.hint}`}>{fmtSize(f.size)} · uploaded</span>
              </span>
              <IconButton icon="Trash" size="sm" label={`Remove ${f.name}`} onClick={() => onChange(files.filter((_, j) => j !== i))} />
            </li>
          ))}
          {rejected.map((f, i) => (
            <li key={`bad-${f.name}-${i}`} className={`${s.file} ${s.fileBad}`}>
              <Icon name="File" size={20} />
              <span className={s.fileText}>
                <span className="t-body-medium">{f.name}</span>
                <span className="t-body-small">{fmtSize(f.size)} · not uploaded</span>
              </span>
              <IconButton icon="Trash" size="sm" label={`Dismiss ${f.name}`} onClick={() => setRejected(rejected.filter((_, j) => j !== i))} />
            </li>
          ))}
        </ul>
      )}
      <div aria-live="polite">{errorText && <ErrorMessage id={`${inputId}-error`}>{errorText}</ErrorMessage>}</div>
    </div>
  );
}

/** Filter chip: shows the filter name, or "Name: value" once applied. Opens whatever menu the caller wires to onClick. */
export function FilterChip({ label, value, onClick, expanded }: { label: string; value?: string; onClick?: () => void; expanded?: boolean }) {
  return (
    <button type="button" className={`${s.chip} ${value ? s.chipOn : ''}`} onClick={onClick} aria-expanded={expanded} aria-haspopup="true">
      <span className="t-label-medium">{value ? `${label}: ${value}` : label}</span>
      <Icon name="ChevronDown" size={16} />
    </button>
  );
}
