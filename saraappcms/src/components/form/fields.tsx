import { useId, type ComponentProps, type ReactNode } from 'react';

/** Form boxes with a label above and the error below. Use with useZodForm: <TextField label="Name" {...form.register('name')} /> */
interface Common {
  label: string;
  error?: string;
}

const CONTROL =
  'w-full bg-canvas border border-fg/10 rounded-lg px-3 py-2 text-[14px] text-heading outline-none transition focus:border-info-500 focus:ring-1 focus:ring-info-500 aria-invalid:border-danger-500';

function Shell({ id, label, error, required, children }: Common & { id: string; required?: boolean; children: ReactNode }) {
  return (
    <div>
      <label htmlFor={id} className="block text-sm font-medium text-ink-400 mb-1.5">
        {label}
        {required && ' *'}
      </label>
      {children}
      {error && (
        <p id={`${id}-error`} role="alert" className="mt-1 text-sm text-danger-400">
          {error}
        </p>
      )}
    </div>
  );
}

/** Links the box to its label and its error. `required` only shows the star: the rules are in the schema. */
const linked = (id: string, error: string | undefined, required: boolean | undefined, className = '') => ({
  id,
  'aria-invalid': Boolean(error),
  'aria-describedby': error ? `${id}-error` : undefined,
  'aria-required': required,
  className: `${CONTROL} ${className}`,
});

export function TextField({ label, error, required, className, type = 'text', ...props }: ComponentProps<'input'> & Common) {
  const id = useId();
  return (
    <Shell id={id} label={label} error={error} required={required}>
      <input type={type} {...props} {...linked(id, error, required, className)} />
    </Shell>
  );
}

export function TextAreaField({ label, error, required, className, ...props }: ComponentProps<'textarea'> & Common) {
  const id = useId();
  return (
    <Shell id={id} label={label} error={error} required={required}>
      <textarea {...props} {...linked(id, error, required, className)} />
    </Shell>
  );
}

export function SelectField({ label, error, required, className, ...props }: ComponentProps<'select'> & Common) {
  const id = useId();
  return (
    <Shell id={id} label={label} error={error} required={required}>
      <select {...props} {...linked(id, error, required, className)} />
    </Shell>
  );
}
