'use client';

import { useEffect, useState, type ReactNode } from 'react';
import { useForm, type FieldValues, type UseFormReturn, type DefaultValues } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import type { z } from 'zod';
import { CheckCircle2, Clock, Loader2, MessageCircle } from 'lucide-react';
import { formSchemas, type FormType } from '@/lib/validations/forms';
import { Button, buttonClasses } from '@/components/ui';
import { Honeypot } from './fields';
import { Turnstile, turnstileConfigured } from './Turnstile';
import { useProtectedSubmit } from './useProtectedSubmit';

type Props<T extends FormType> = {
  type: T;
  defaultValues?: DefaultValues<z.input<(typeof formSchemas)[T]>>;
  submitLabel: string;
  children: (form: UseFormReturn<z.input<(typeof formSchemas)[T]>>) => ReactNode;
  className?: string;
  compact?: boolean;
};

/**
 * Form wrapper used by every public form: React Hook Form + Zod validation, honeypot,
 * Turnstile (when configured), loading state, double-submit guard, cooldown and messages.
 */
export function Form<T extends FormType>({ type, defaultValues, submitLabel, children, className, compact }: Props<T>) {
  const schema = formSchemas[type];
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const form = useForm<any>({ resolver: zodResolver(schema as any), defaultValues, mode: 'onTouched' });
  const { state, submit } = useProtectedSubmit(type);
  const [honeypot, setHoneypot] = useState('');
  const [token, setToken] = useState<string | undefined>();

  useEffect(() => {
    if (state.status === 'error' && state.fieldErrors) {
      for (const [field, messages] of Object.entries(state.fieldErrors)) {
        if (messages?.[0]) form.setError(field, { message: messages[0] });
      }
    }
  }, [state, form]);

  if (state.status === 'success') {
    return (
      <div role="status" className="rounded-lg border border-line bg-tint p-6 text-center">
        <CheckCircle2 className="mx-auto h-10 w-10 text-success" aria-hidden />
        <p className="mt-3 font-medium text-ink">{state.message}</p>
        {state.whatsappUrl && (
          <a href={state.whatsappUrl} target="_blank" rel="noopener noreferrer" className={buttonClasses('whatsapp', 'md', 'mt-4')}>
            <MessageCircle className="h-4 w-4" aria-hidden /> Send on WhatsApp
          </a>
        )}
      </div>
    );
  }

  if (state.status === 'cooldown') {
    return (
      <div role="status" className="rounded-lg border border-line bg-muted p-6 text-center">
        <Clock className="mx-auto h-8 w-8 text-gold-text" aria-hidden />
        <p className="mt-3 text-sm text-ink-soft">
          Thank you! You can send another request after {state.minutesLeft} minute{state.minutesLeft === 1 ? '' : 's'}.
        </p>
      </div>
    );
  }

  const submitting = form.formState.isSubmitting;
  const waitingForBotCheck = turnstileConfigured && !token;

  return (
    <form
      noValidate
      className={className ?? (compact ? 'space-y-3' : 'space-y-4')}
      onSubmit={form.handleSubmit(async (values) => {
        await submit(values as Record<string, unknown>, { website: honeypot, turnstileToken: token });
      })}
    >
      <Honeypot name="website" value={honeypot} onChange={(e) => setHoneypot(e.target.value)} />
      {children(form as UseFormReturn<z.input<(typeof formSchemas)[T]> & FieldValues>)}
      <Turnstile onToken={setToken} />
      {state.status === 'error' && (
        <p role="alert" className="rounded-md bg-muted px-3 py-2 text-sm text-error">
          {state.message}
        </p>
      )}
      <Button type="submit" disabled={submitting || waitingForBotCheck} className={compact ? 'w-full' : 'w-full sm:w-auto'}>
        {submitting && <Loader2 className="h-4 w-4 animate-spin" aria-hidden />}
        {submitting ? 'Sending…' : submitLabel}
      </Button>
      {!compact && (
        <p className="text-xs text-ink-muted">
          By sending this form you agree to be contacted by SARA Gandevikar Jewellers about your request.
        </p>
      )}
    </form>
  );
}
