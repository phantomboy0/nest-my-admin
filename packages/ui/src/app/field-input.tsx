import { Suspense, lazy, type ReactNode } from 'react';
import type { FieldConstraints, FieldSchema } from '@nest-my-admin/core/contract';
import { DateInput, DateTimeInput } from '@/app/date-input';
import { FileInput } from '@/app/file-input';
import { ImageInput } from '@/app/image-input';
import { RelationInput, type RelationValue } from '@/app/relation-input';
import { ColorInput, JsonInput, MoneyInput, PlainTextarea, RadioInput, SwitchInput, TextInput } from '@/app/widgets/inputs';
import { Label } from '@/components/ui/label';
import { Select } from '@/components/ui/select';
import { useT } from '@/i18n';
import type { FormValue } from '@/lib/form-values';
import { describeError } from '@/lib/api';
import { useActionChoices } from '@/lib/queries';
import { enumLabel, widgetOf } from '@/lib/widgets';
import { cn } from '@/lib/utils';

interface FieldInputProps {
  /** The resource being edited (relation pickers load their options through it). */
  resource: string;
  field: FieldSchema;
  constraints?: FieldConstraints;
  value: FormValue | undefined;
  required: boolean;
  errors?: string[];
  /** The form's current values as JSON, for relation pickers whose options depend on them. */
  formValues?: string;
  onChange: (value: FormValue) => void;
  /** Told while the field is uploading files, so the form waits with saving. */
  onBusy?: (busy: boolean) => void;
  /** Start of the input's id (`field`): a form shown over another one (an action's dialog) needs ids of its own. */
  idPrefix?: string;
  /** Inside an inline: the parent resource, whose form values `formValues` carries as `_parent`. */
  parent?: string;
  /** The label is for screen readers only (a table inline names the column in its header). */
  hideLabel?: boolean;
  /** In an action's dialog: the action, whose endpoint gives the options of `choices` fields. */
  action?: string;
}

// Tiptap is only downloaded by forms that have a rich-text field.
const RichTextInput = lazy(() => import('@/app/rich-text-input'));

/** The rich-text editor, loaded on demand; `readOnly` shows stored HTML through the same (safe) document model. */
export function RichText(props: Parameters<typeof RichTextInput>[0]) {
  const t = useT();
  return (
    <Suspense fallback={<p className="text-sm text-muted-foreground">{t('editor.loading')}</p>}>
      <RichTextInput {...props} />
    </Suspense>
  );
}


/** One field of a form: its label, the widget (`field.widget`, else inferred from the type), help and errors. */
export function FieldInput({ resource, field, value, required, errors, constraints, formValues, onChange, onBusy, idPrefix = 'field', parent, hideLabel, action }: FieldInputProps) {
  const id = `${idPrefix}-${field.name}`;
  const errorId = `${id}-error`;
  const helpId = `${id}-help`;
  const invalid = (errors?.length ?? 0) > 0;
  const describedBy = [field.help ? helpId : undefined, invalid ? errorId : undefined].filter(Boolean).join(' ') || undefined;
  const aria = { 'aria-invalid': invalid ? (true as const) : undefined, 'aria-describedby': describedBy };
  const text = typeof value === 'string' ? value : '';
  const widget = field.type === 'relation' ? undefined : widgetOf(field, constraints);

  const labelText = (
    <>
      {field.label}
      {required && (
        <span aria-hidden className="text-destructive">
          *
        </span>
      )}
    </>
  );
  const label = <Label htmlFor={id} className={hideLabel ? 'sr-only' : undefined}>{labelText}</Label>;
  const help = field.help ? (
    // In a table cell (`hideLabel`) the column header shows the help once; each row keeps it for screen readers only.
    <p id={helpId} className={hideLabel ? 'sr-only' : 'text-sm text-muted-foreground'}>
      {field.help}
    </p>
  ) : null;
  const widgetProps = { id, field, value: text, onChange: (next: string) => onChange(next), aria };

  if (field.type === 'boolean') {
    const checked = value === true;
    return (
      <div className="flex flex-col gap-1.5">
        {/* In a table cell: as tall as the inputs beside it, so the box is in line with them. */}
        <div className={cn('flex items-center gap-2', hideLabel && 'min-h-9')}>
          {widget === 'switch' ? (
            <SwitchInput id={id} checked={checked} onChange={onChange} aria={aria} />
          ) : (
            <input id={id} type="checkbox" className="size-4 accent-primary" checked={checked} onChange={(e) => onChange(e.target.checked)} {...aria} />
          )}
          {label}
        </div>
        {help}
        <FieldErrors id={errorId} errors={errors} />
      </div>
    );
  }

  if (field.type === 'enum' && widget === 'radio') {
    return (
      <div className="flex flex-col gap-1.5">
        <RadioInput {...widgetProps} label={labelText} required={required} />
        {help}
        <FieldErrors id={errorId} errors={errors} />
      </div>
    );
  }

  let control: ReactNode;
  if (field.choices && action) {
    control = <ChoicesSelect id={id} resource={resource} action={action} field={field} value={text} onChange={onChange} aria={aria} />;
  } else if (field.type === 'relation') {
    control = (
      <RelationInput
        id={id}
        resource={resource}
        field={field}
        value={(value ?? null) as RelationValue}
        onChange={onChange}
        clearable={field.nullable}
        values={formValues}
        parent={parent}
        invalid={invalid}
        describedBy={describedBy}
      />
    );
  } else if (field.type === 'enum') {
    control = (
      <Select
        id={id}
        value={text}
        onValueChange={(next) => onChange(next)}
        placeholder={field.placeholder ?? '—'}
        options={[{ value: '', label: field.placeholder ?? '—' }, ...(field.enumValues ?? []).map((option) => ({ value: option, label: enumLabel(field, option) }))]}
        {...aria}
      />
    );
  } else {
    switch (widget) {
      case 'file':
        control = <FileInput id={id} resource={resource} field={field} value={value} onChange={onChange} onBusy={onBusy} aria={aria} />;
        break;
      case 'image':
        control = <ImageInput id={id} resource={resource} field={field} value={value} onChange={onChange} onBusy={onBusy} aria={aria} />;
        break;
      case 'richtext':
        control = <RichText id={id} resource={resource} field={field} value={text} onChange={onChange} onBusy={onBusy} invalid={invalid} describedBy={describedBy} />;
        break;
      case 'money':
        control = <MoneyInput {...widgetProps} />;
        break;
      case 'date':
        control = <DateInput id={id} live value={text} label={field.label} onChange={(next) => onChange(next)} {...aria} />;
        break;
      case 'datetime':
        control = <DateTimeInput id={id} value={text} label={field.label} onChange={(next) => onChange(next)} {...aria} />;
        break;
      case 'json':
        control = <JsonInput {...widgetProps} />;
        break;
      case 'textarea':
        control = <PlainTextarea {...widgetProps} />;
        break;
      case 'color':
        control = <ColorInput {...widgetProps} />;
        break;
      case 'password':
        control = <TextInput {...widgetProps} type="password" autoComplete="new-password" />;
        break;
      case 'slug':
        control = <TextInput {...widgetProps} dir="ltr" autoCapitalize="none" spellCheck={false} />;
        break;
      default:
        control = <TextInput {...widgetProps} {...inputProps(field, widget)} />;
    }
  }

  return (
    <div className="flex flex-col gap-1.5">
      {label}
      {control}
      {help}
      <FieldErrors id={errorId} errors={errors} />
    </div>
  );
}

/** Numeric fields use text inputs with inputMode: a controlled type="number" can drop focus on mobile keyboards. */
function inputProps(field: FieldSchema, widget: string | undefined): { type: string; inputMode?: 'decimal' | 'numeric' } {
  if (widget === 'email' || widget === 'url') return { type: widget };
  switch (field.type) {
    case 'number':
    case 'decimal':
      return { type: 'text', inputMode: 'decimal' };
    case 'bigint':
      return { type: 'text', inputMode: 'numeric' };
    case 'date':
      return { type: 'date' };
    case 'datetime':
      return { type: 'datetime-local' };
    default:
      return { type: 'text' };
  }
}

function FieldErrors({ id, errors }: { id: string; errors?: string[] }) {
  if (!errors?.length) return null;
  return (
    <p id={id} className="text-sm text-destructive">
      {errors.join(' ')}
    </p>
  );
}

/**
 * A dropdown whose options the server lists when the dialog opens (`@AdminAction({ choices })`). The value it
 * starts with (a default) is kept as an option while the list loads, so it is never silently dropped.
 */
function ChoicesSelect({ id, resource, action, field, value, onChange, aria }: { id: string; resource: string; action: string; field: FieldSchema; value: string; onChange: (value: FormValue) => void; aria: { 'aria-invalid'?: true; 'aria-describedby'?: string } }) {
  const t = useT();
  const choices = useActionChoices(resource, action, field.name);
  const items = choices.data?.items ?? [];
  const shown = value !== '' && !items.some((item) => item.value === value) ? [{ value, label: value }, ...items] : items;
  return (
    <div className="flex flex-col gap-1">
      <Select
        id={id}
        value={value}
        disabled={choices.isPending}
        aria-busy={choices.isPending || undefined}
        onValueChange={(next) => onChange(next)}
        placeholder={choices.isPending ? t('common.loading') : (field.placeholder ?? '—')}
        options={[{ value: '', label: field.placeholder ?? '—' }, ...shown]}
        {...aria}
      />
      {choices.isError && (
        <p role="alert" className="text-xs text-destructive">
          {t('action.choicesFailed', { error: describeError(choices.error) })}{' '}
          <button type="button" className="underline" onClick={() => void choices.refetch()}>
            {t('action.choicesRetry')}
          </button>
        </p>
      )}
    </div>
  );
}
