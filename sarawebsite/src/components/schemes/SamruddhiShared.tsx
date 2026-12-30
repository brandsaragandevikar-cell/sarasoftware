'use client';

import { useState, type ReactNode } from 'react';
import { Eye, EyeOff } from 'lucide-react';
import { Input } from '@/components/ui/input';
import { cn } from '@/lib/utils/cn';

/** The boxes of the Gold SIP pages have larger text and a lighter line than those of the forms. */
export const sipBox = 'border-line px-3 text-base';

export function errorText(err: unknown): string {
  return err instanceof Error ? err.message : 'Something went wrong. Please try again.';
}

export function formatDate(iso?: string | null): string {
  if (!iso) return '—';
  const d = new Date(iso);
  return Number.isNaN(d.getTime())
    ? '—'
    : d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Asia/Kolkata' });
}

export function Row({
  label,
  value,
  highlight,
  strong,
}: {
  label: string;
  value: ReactNode;
  highlight?: boolean;
  strong?: boolean;
}) {
  return (
    <div className="flex justify-between gap-4 py-2">
      <dt className={cn(highlight ? 'text-success' : 'text-ink-soft', strong && 'font-semibold text-primary')}>{label}</dt>
      <dd className={cn('text-right font-semibold', highlight ? 'text-success' : strong ? 'text-primary' : 'text-ink')}>{value}</dd>
    </div>
  );
}

/** 10-digit Indian mobile input with +91 prefix. */
export function MobileField({
  value,
  onChange,
  disabled,
  autoFocus,
}: {
  value: string;
  onChange: (digits: string) => void;
  disabled?: boolean;
  autoFocus?: boolean;
}) {
  return (
    <label className="block">
      <span className="text-sm font-medium text-ink">Mobile number</span>
      <span className="mt-1.5 flex">
        <span className="inline-flex items-center rounded-l-md border border-r-0 border-line bg-tint px-3 text-sm text-ink-soft">+91</span>
        <Input
          inputMode="numeric"
          autoComplete="tel-national"
          maxLength={10}
          value={value}
          disabled={disabled}
          autoFocus={autoFocus}
          onChange={(e) => onChange(e.target.value.replace(/\D/g, '').slice(0, 10))}
          placeholder="10-digit mobile number"
          className={cn(sipBox, 'rounded-l-none')}
          required
        />
      </span>
    </label>
  );
}

/** 4-digit numeric MPIN input with a show/hide visibility toggle. */
export function MpinField({
  label,
  value,
  onChange,
  required,
  hint,
  autoComplete = 'off',
}: {
  label: string;
  value: string;
  onChange: (digits: string) => void;
  required?: boolean;
  hint?: string;
  autoComplete?: string;
}) {
  const [visible, setVisible] = useState(false);

  return (
    <label className="block">
      <span className="text-sm font-medium text-ink">{label}</span>
      <span className="relative mt-1.5 block">
        <Input
          type={visible ? 'text' : 'password'}
          inputMode="numeric"
          autoComplete={autoComplete}
          maxLength={4}
          value={value}
          onChange={(e) => onChange(e.target.value.replace(/\D/g, '').slice(0, 4))}
          placeholder="4-digit PIN"
          className={cn(sipBox, 'pr-11 tracking-[0.35em]')}
          required={required}
        />
        <button
          type="button"
          onClick={() => setVisible((v) => !v)}
          aria-label={visible ? `Hide ${label}` : `Show ${label}`}
          className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-1.5 text-ink-muted hover:text-primary"
        >
          {visible ? <EyeOff className="h-4 w-4" aria-hidden /> : <Eye className="h-4 w-4" aria-hidden />}
        </button>
      </span>
      {hint && <span className="mt-1 block text-xs text-ink-muted">{hint}</span>}
    </label>
  );
}
