'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import type { FormType } from '@/lib/validations/forms';
import { site } from '@/config/site';

export type SubmitState =
  | { status: 'idle' }
  | { status: 'success'; message: string; whatsappUrl?: string }
  | { status: 'error'; message: string; fieldErrors?: Record<string, string[]> }
  | { status: 'cooldown'; minutesLeft: number };

const cooldownKey = (type: FormType) => `sara-form-cooldown:${type}`;

function newKey(): string {
  return typeof crypto !== 'undefined' && 'randomUUID' in crypto
    ? crypto.randomUUID()
    : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`;
}

/**
 * Client-side protections shared by every form:
 * - page-load timestamp for the server's time check
 * - a fresh idempotency key per submission attempt (duplicates are ignored server-side)
 * - a cooldown after success (default 5 minutes, stored in localStorage)
 * - guards against double submission while a request is in flight
 */
export function useProtectedSubmit(type: FormType) {
  const startedAt = useRef<number>(Date.now());
  const idempotencyKey = useRef<string>(newKey());
  const inFlight = useRef(false);
  const [state, setState] = useState<SubmitState>({ status: 'idle' });

  const checkCooldown = useCallback((): number => {
    try {
      const until = Number(localStorage.getItem(cooldownKey(type)) || 0);
      const left = until - Date.now();
      return left > 0 ? Math.ceil(left / 60000) : 0;
    } catch {
      return 0;
    }
  }, [type]);

  useEffect(() => {
    startedAt.current = Date.now();
    const minutesLeft = checkCooldown();
    if (minutesLeft > 0) setState({ status: 'cooldown', minutesLeft });
  }, [checkCooldown]);

  const submit = useCallback(
    async (values: Record<string, unknown>, extras: { website?: string; turnstileToken?: string } = {}) => {
      if (inFlight.current) return;
      const minutesLeft = checkCooldown();
      if (minutesLeft > 0) {
        setState({ status: 'cooldown', minutesLeft });
        return;
      }
      inFlight.current = true;
      try {
        const res = await fetch('/api/forms', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            type,
            values,
            website: extras.website ?? '',
            startedAt: startedAt.current,
            idempotencyKey: idempotencyKey.current,
            turnstileToken: extras.turnstileToken,
          }),
        });
        const data = (await res.json().catch(() => ({}))) as {
          ok?: boolean;
          message?: string;
          whatsappUrl?: string;
          fieldErrors?: Record<string, string[]>;
          duplicate?: boolean;
        };
        if (res.ok && data.ok) {
          try {
            localStorage.setItem(cooldownKey(type), String(Date.now() + site.formCooldownMinutes * 60000));
          } catch {
            /* storage unavailable */
          }
          setState({ status: 'success', message: data.message ?? 'Thank you!', whatsappUrl: data.whatsappUrl });
          return;
        }
        if (!data.duplicate) idempotencyKey.current = newKey(); // allow a corrected retry
        setState({
          status: 'error',
          message: data.message ?? 'Something went wrong. Please try again or WhatsApp us.',
          fieldErrors: data.fieldErrors,
        });
      } catch {
        idempotencyKey.current = newKey();
        setState({ status: 'error', message: 'Network error. Please check your connection and try again.' });
      } finally {
        inFlight.current = false;
      }
    },
    [type, checkCooldown],
  );

  return { state, submit, setState };
}
