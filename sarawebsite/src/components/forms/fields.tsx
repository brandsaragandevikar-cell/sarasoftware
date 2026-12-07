'use client';

import type { ComponentProps, ReactNode } from 'react';
import { forwardRef, useId } from 'react';
import { cn } from '@/lib/utils/cn';

const control =
  'w-full rounded-md border border-line-strong bg-surface px-3.5 text-sm text-ink placeholder:text-ink-muted transition-colors focus:border-primary focus:outline-none focus:ring-2 focus:ring-[var(--focus-ring)]/20 aria-[invalid=true]:border-error';

function FieldShell({
  id,
  label,
  error,
  hint,
  required,
  children,
}: {
  id: string;
  label: string;
  error?: string;
  hint?: string;
  required?: boolean;
  children: ReactNode;
}) {
  return (
    <div className="space-y-1.5">
      <label htmlFor={id} className="block text-sm font-medium text-ink">
        {label}
        {required && <span className="text-error"> *</span>}
      </label>
      {children}
      {hint && !error && (
        <p id={`${id}-hint`} className="text-xs text-ink-muted">
          {hint}
        </p>
      )}
      {error && (
        <p id={`${id}-error`} role="alert" className="text-xs text-error">
          {error}
        </p>
      )}
    </div>
  );
}

type Common = { label: string; error?: string; hint?: string };

export const Input = forwardRef<HTMLInputElement, ComponentProps<'input'> & Common>(function Input(
  { label, error, hint, className, required, ...props },
  ref,
) {
  const id = useId();
  return (
    <FieldShell id={id} label={label} error={error} hint={hint} required={required}>
      <input
        ref={ref}
        id={id}
        aria-invalid={Boolean(error)}
        aria-describedby={error ? `${id}-error` : hint ? `${id}-hint` : undefined}
        className={cn(control, 'h-11', className)}
        {...props}
      />
    </FieldShell>
  );
});

export const PhoneInput = forwardRef<HTMLInputElement, ComponentProps<'input'> & Common>(function PhoneInput(
  { label, error, hint, required, ...props },
  ref,
) {
  const id = useId();
  return (
    <FieldShell id={id} label={label} error={error} hint={hint ?? '10-digit mobile number'} required={required}>
      <div className="flex">
        <span className="inline-flex items-center rounded-l-md border border-r-0 border-line-strong bg-muted px-3 text-sm text-ink-soft">
          +91
        </span>
        <input
          ref={ref}
          id={id}
          type="tel"
          inputMode="numeric"
          autoComplete="tel-national"
          maxLength={14}
          aria-invalid={Boolean(error)}
          aria-describedby={error ? `${id}-error` : `${id}-hint`}
          className={cn(control, 'h-11 rounded-l-none')}
          {...props}
        />
      </div>
    </FieldShell>
  );
});

export const Textarea = forwardRef<HTMLTextAreaElement, ComponentProps<'textarea'> & Common>(function Textarea(
  { label, error, hint, className, required, rows = 4, ...props },
  ref,
) {
  const id = useId();
  return (
    <FieldShell id={id} label={label} error={error} hint={hint} required={required}>
      <textarea
        ref={ref}
        id={id}
        rows={rows}
        aria-invalid={Boolean(error)}
        aria-describedby={error ? `${id}-error` : hint ? `${id}-hint` : undefined}
        className={cn(control, 'py-2.5', className)}
        {...props}
      />
    </FieldShell>
  );
});

export const Select = forwardRef<
  HTMLSelectElement,
  ComponentProps<'select'> & Common & { options: readonly string[] | { label: string; value: string }[]; placeholder?: string }
>(function Select({ label, error, hint, options, placeholder = 'Select…', required, className, ...props }, ref) {
  const id = useId();
  return (
    <FieldShell id={id} label={label} error={error} hint={hint} required={required}>
      <select
        ref={ref}
        id={id}
        aria-invalid={Boolean(error)}
        aria-describedby={error ? `${id}-error` : hint ? `${id}-hint` : undefined}
        className={cn(control, 'h-11', className)}
        {...props}
      >
        <option value="">{placeholder}</option>
        {options.map((o) =>
          typeof o === 'string' ? (
            <option key={o} value={o}>
              {o}
            </option>
          ) : (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ),
        )}
      </select>
    </FieldShell>
  );
});

export const DatePicker = forwardRef<HTMLInputElement, ComponentProps<'input'> & Common>(function DatePicker(props, ref) {
  const today = new Date().toISOString().slice(0, 10);
  return <Input ref={ref} type="date" min={today} {...props} />;
});

/** Hidden field that real visitors never see or fill (bots often do). */
export const Honeypot = forwardRef<HTMLInputElement, ComponentProps<'input'>>(function Honeypot(props, ref) {
  return (
    <div aria-hidden="true" className="absolute -left-[9999px] h-px w-px overflow-hidden">
      <label>
        Website
        <input ref={ref} type="text" tabIndex={-1} autoComplete="off" {...props} />
      </label>
    </div>
  );
});
