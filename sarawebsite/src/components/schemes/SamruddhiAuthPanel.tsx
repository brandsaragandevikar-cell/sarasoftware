'use client';

import { useEffect, useState, type FormEvent } from 'react';
import { KeyRound, Loader2, Smartphone, UserPlus } from 'lucide-react';
import { cn } from '@/lib/utils/cn';
import { buttonClasses } from '@/components/ui';
import { goldSipApi, isValidMobile10, isValidMpin } from '@/lib/customer/goldSip';
import { errorText, inputCls, MobileField, MpinField } from './SamruddhiShared';

type AuthTab = 'login' | 'register';
type LoginMethod = 'mpin' | 'otp';

/**
 * Unified Login (Existing User: 4-digit MPIN or 6-digit OTP) and Register (New User: OTP + profile)
 * panel for Sara Suvarna Samruddhi Gold SIP and Passbook access.
 */
export function AuthTabsPanel({
  onLoggedIn,
}: {
  onLoggedIn: (registrationCompleted: boolean, options?: { note?: string; hasPin?: boolean }) => Promise<void> | void;
}) {
  const [tab, setTab] = useState<AuthTab>('login');
  const [loginMethod, setLoginMethod] = useState<LoginMethod>('mpin');
  const [phone, setPhone] = useState('');
  const [pin, setPin] = useState('');
  const [otp, setOtp] = useState('');
  const [otpSent, setOtpSent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [info, setInfo] = useState('');

  useEffect(() => {
    const q = new URLSearchParams(window.location.search).get('tab');
    if (q === 'register') setTab('register');
    else if (q === 'login') setTab('login');
  }, []);

  const switchTab = (next: AuthTab) => {
    setTab(next);
    setOtpSent(false);
    setOtp('');
    setPin('');
    setError('');
    setInfo('');
  };

  const switchLoginMethod = (method: LoginMethod) => {
    setLoginMethod(method);
    setOtpSent(false);
    setOtp('');
    setError('');
    setInfo('');
  };

  const submitMpin = async (e: FormEvent) => {
    e.preventDefault();
    if (!isValidMobile10(phone) || !isValidMpin(pin)) return;
    setError('');
    setBusy(true);
    try {
      const res = await goldSipApi.loginPin(phone, pin);
      await onLoggedIn(res.registrationCompleted, { hasPin: true });
    } catch (err) {
      setError(errorText(err));
      setBusy(false);
    }
  };

  const sendOtp = async (e?: FormEvent) => {
    e?.preventDefault();
    if (!isValidMobile10(phone)) return;
    setError('');
    setBusy(true);
    try {
      const res = await goldSipApi.sendOtp(phone);
      setOtpSent(true);
      setInfo(res.message || `OTP sent to +91 ${phone}.`);
    } catch (err) {
      setError(errorText(err));
    } finally {
      setBusy(false);
    }
  };

  const verifyOtp = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      const res = await goldSipApi.verifyOtp(phone, otp);
      const note =
        tab === 'register' && res.registrationCompleted
          ? 'This mobile number is already registered. Loaded your Gold SIP passbook and schemes.'
          : undefined;
      await onLoggedIn(res.registrationCompleted, { note, hasPin: res.hasPin });
    } catch (err) {
      setError(errorText(err));
      setBusy(false);
    }
  };

  const showOtpForm = tab === 'register' || loginMethod === 'otp';

  return (
    <div className="max-w-lg">
      <div role="tablist" aria-label="Gold SIP account options" className="grid grid-cols-2 gap-2 rounded-lg bg-tint p-1">
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'login'}
          onClick={() => switchTab('login')}
          className={cn(
            'flex items-center justify-center gap-2 rounded-md px-3 py-2.5 text-sm font-medium transition-colors',
            tab === 'login' ? 'bg-surface text-primary shadow-card' : 'text-ink-soft hover:text-primary',
          )}
        >
          <KeyRound className="h-4 w-4 shrink-0" aria-hidden />
          <span>Existing User Login</span>
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'register'}
          onClick={() => switchTab('register')}
          className={cn(
            'flex items-center justify-center gap-2 rounded-md px-3 py-2.5 text-sm font-medium transition-colors',
            tab === 'register' ? 'bg-surface text-primary shadow-card' : 'text-ink-soft hover:text-primary',
          )}
        >
          <UserPlus className="h-4 w-4 shrink-0" aria-hidden />
          <span>New User Register</span>
        </button>
      </div>

      <p className="mt-4 flex items-start gap-2 text-sm text-ink-soft">
        <Smartphone className="mt-0.5 h-4 w-4 shrink-0 text-primary" aria-hidden />
        {tab === 'login'
          ? 'Already registered on the SARA app or showroom? Sign in to view your Gold SIP passbook, payment history and pay installments.'
          : 'New to SARA? Verify your mobile number to register and open a Gold SIP. Your passbook syncs automatically with the SARA mobile app.'}
      </p>

      {tab === 'login' && (
        <div className="mt-4 flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => switchLoginMethod('mpin')}
            className={cn(
              'rounded-full border px-3.5 py-1.5 text-xs font-medium transition-colors',
              loginMethod === 'mpin' ? 'border-primary bg-primary text-on-primary' : 'border-line text-ink-soft hover:border-primary',
            )}
          >
            4-digit MPIN
          </button>
          <button
            type="button"
            onClick={() => switchLoginMethod('otp')}
            className={cn(
              'rounded-full border px-3.5 py-1.5 text-xs font-medium transition-colors',
              loginMethod === 'otp' ? 'border-primary bg-primary text-on-primary' : 'border-line text-ink-soft hover:border-primary',
            )}
          >
            6-digit OTP
          </button>
        </div>
      )}

      {!showOtpForm ? (
        <form onSubmit={submitMpin} className="mt-5 space-y-4">
          <MobileField value={phone} onChange={setPhone} disabled={busy} />
          <MpinField
            label="4-digit MPIN"
            value={pin}
            onChange={setPin}
            required
            autoComplete="current-password"
            hint="Use the same 4-digit MPIN you created in the SARA mobile app or on this website."
          />
          <div className="flex flex-wrap items-center gap-4">
            <button type="submit" disabled={busy || !isValidMobile10(phone) || !isValidMpin(pin)} className={buttonClasses('primary')}>
              {busy && <Loader2 className="h-4 w-4 animate-spin" aria-hidden />} Login & View Passbook
            </button>
            <button type="button" onClick={() => switchLoginMethod('otp')} className="text-sm text-primary hover:underline">
              Forgot MPIN or not set? Use OTP
            </button>
          </div>
        </form>
      ) : !otpSent ? (
        <form onSubmit={sendOtp} className="mt-5 space-y-4">
          <MobileField value={phone} onChange={setPhone} disabled={busy} />
          <button type="submit" disabled={busy || !isValidMobile10(phone)} className={buttonClasses('primary')}>
            {busy && <Loader2 className="h-4 w-4 animate-spin" aria-hidden />} Send OTP
          </button>
        </form>
      ) : (
        <form onSubmit={verifyOtp} className="mt-5 space-y-4">
          {info && <p className="text-sm text-ink-soft">{info}</p>}
          <label className="block">
            <span className="text-sm font-medium text-ink">6-digit OTP</span>
            <input
              inputMode="numeric"
              autoComplete="one-time-code"
              maxLength={6}
              value={otp}
              onChange={(e) => setOtp(e.target.value.replace(/\D/g, '').slice(0, 6))}
              className={cn(inputCls, 'mt-1.5 tracking-[0.4em]')}
              required
              autoFocus
            />
          </label>
          <div className="flex flex-wrap items-center gap-4">
            <button type="submit" disabled={busy || otp.length !== 6} className={buttonClasses('primary')}>
              {busy && <Loader2 className="h-4 w-4 animate-spin" aria-hidden />}
              {tab === 'register' ? 'Verify & Continue' : 'Verify & Login'}
            </button>
            <button
              type="button"
              onClick={() => {
                setOtpSent(false);
                setOtp('');
                setError('');
              }}
              className="text-sm text-primary hover:underline"
            >
              Change number
            </button>
            <button type="button" disabled={busy} onClick={() => sendOtp()} className="text-sm text-primary hover:underline disabled:opacity-50">
              Resend OTP
            </button>
          </div>
        </form>
      )}

      {error && (
        <div role="alert" className="mt-3 space-y-2 text-sm text-error">
          <p>{error}</p>
          {tab === 'login' && loginMethod === 'mpin' && (
            <button type="button" onClick={() => switchLoginMethod('otp')} className="text-xs font-medium text-primary underline">
              Switch to 6-digit OTP login with this number
            </button>
          )}
        </div>
      )}
    </div>
  );
}

/* ---------- First-time customers: complete registration (+ optional 4-digit MPIN) ---------- */

export function RegisterPanel({ onDone }: { onDone: () => void }) {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [pin, setPin] = useState('');
  const [confirmPin, setConfirmPin] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (pin && !isValidMpin(pin)) {
      setError('MPIN must be exactly 4 digits.');
      return;
    }
    if (pin && pin !== confirmPin) {
      setError('MPIN and confirmation do not match.');
      return;
    }
    setBusy(true);
    setError('');
    try {
      await goldSipApi.register(name.trim(), email.trim() || undefined);
      if (pin) await goldSipApi.setPin(pin);
      onDone();
    } catch (err) {
      setError(errorText(err));
      setBusy(false);
    }
  };

  return (
    <form onSubmit={submit} className="max-w-md space-y-4">
      <p className="text-sm text-ink-soft">
        Welcome to SARA! Enter your name to complete registration. Optionally set a 4-digit MPIN for fast login on both the website and SARA app.
      </p>
      <label className="block">
        <span className="text-sm font-medium text-ink">Full name</span>
        <input value={name} onChange={(e) => setName(e.target.value)} minLength={2} required className={cn(inputCls, 'mt-1.5')} autoComplete="name" />
      </label>
      <label className="block">
        <span className="text-sm font-medium text-ink">Email (optional)</span>
        <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} className={cn(inputCls, 'mt-1.5')} autoComplete="email" />
      </label>
      <div className="grid gap-3 sm:grid-cols-2">
        <MpinField label="Set 4-digit MPIN (optional)" value={pin} onChange={setPin} autoComplete="new-password" />
        {pin.length > 0 && (
          <MpinField label="Confirm MPIN" value={confirmPin} onChange={setConfirmPin} required autoComplete="new-password" />
        )}
      </div>
      <button type="submit" disabled={busy || name.trim().length < 2} className={buttonClasses('primary')}>
        {busy && <Loader2 className="h-4 w-4 animate-spin" aria-hidden />} Complete Registration & Continue
      </button>
      {error && <p className="text-sm text-error">{error}</p>}
    </form>
  );
}

/* ---------- Inline MPIN setup / update for logged-in users ---------- */

export function SetMpinCard({
  hasPin,
  onSaved,
  onCancel,
}: {
  hasPin?: boolean;
  onSaved: () => void;
  onCancel: () => void;
}) {
  const [pin, setPin] = useState('');
  const [confirmPin, setConfirmPin] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!isValidMpin(pin)) {
      setError('MPIN must be exactly 4 digits.');
      return;
    }
    if (pin !== confirmPin) {
      setError('MPIN and confirmation do not match.');
      return;
    }
    setBusy(true);
    setError('');
    try {
      await goldSipApi.setPin(pin);
      onSaved();
    } catch (err) {
      setError(errorText(err));
      setBusy(false);
    }
  };

  return (
    <form onSubmit={submit} className="rounded-lg border border-primary/25 bg-tint/60 p-4 space-y-3">
      <div className="flex items-center justify-between gap-2">
        <p className="text-sm font-medium text-primary">{hasPin ? 'Change 4-digit MPIN' : 'Set a 4-digit MPIN for faster login'}</p>
        <button type="button" onClick={onCancel} className="text-xs text-ink-muted hover:text-primary">
          Cancel
        </button>
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <MpinField label="New 4-digit MPIN" value={pin} onChange={setPin} required autoComplete="new-password" />
        <MpinField label="Confirm MPIN" value={confirmPin} onChange={setConfirmPin} required autoComplete="new-password" />
      </div>
      <button type="submit" disabled={busy || !isValidMpin(pin) || pin !== confirmPin} className={buttonClasses('primary', 'sm')}>
        {busy && <Loader2 className="h-4 w-4 animate-spin" aria-hidden />} Save MPIN
      </button>
      {error && <p className="text-xs text-error">{error}</p>}
    </form>
  );
}
