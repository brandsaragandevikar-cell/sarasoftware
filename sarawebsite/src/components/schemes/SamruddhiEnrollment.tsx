'use client';

import { useCallback, useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { CheckCircle2, Download, Loader2, Lock, LogOut, Plus, ShieldCheck, Smartphone, XCircle } from 'lucide-react';
import { cn } from '@/lib/utils/cn';
import { buttonClasses } from '@/components/ui';
import { formatINR } from '@/config/schemes';
import {
  ApiError,
  goldSipApi,
  openRazorpayCheckout,
  type Branch,
  type Customer,
  type RazorpayOrder,
  type SchemeConfig,
  type SchemeSummary,
  type Statement,
} from '@/lib/customer/goldSip';

type Stage = 'loading' | 'guest' | 'needsName' | 'ready';
type Notice = { tone: 'success' | 'error' | 'info'; text: string } | null;

const inputCls =
  'h-11 w-full rounded-md border border-line bg-surface px-3 text-ink outline-none focus:border-primary focus:ring-2 focus:ring-primary/20 disabled:opacity-60';

function errorText(err: unknown): string {
  return err instanceof Error ? err.message : 'Something went wrong. Please try again.';
}

function formatDate(iso?: string | null): string {
  if (!iso) return '—';
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? '—' : d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Asia/Kolkata' });
}

/** Online enrollment, payment and "My Gold SIP" passbook for Sara Suvarna Samruddhi. */
export function SamruddhiEnrollment() {
  const [stage, setStage] = useState<Stage>('loading');
  const [customer, setCustomer] = useState<Customer | null>(null);
  const [schemes, setSchemes] = useState<SchemeSummary[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [statement, setStatement] = useState<Statement | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [notice, setNotice] = useState<Notice>(null);
  const [sandboxOrder, setSandboxOrder] = useState<{ order: RazorpayOrder; schemeId: string } | null>(null);
  const [paying, setPaying] = useState(false);

  const loadSchemes = useCallback(async (focusId?: string) => {
    const list = await goldSipApi.mySchemes();
    setSchemes(list);
    const id = focusId ?? list[0]?.id ?? null;
    setSelectedId(id);
    setStatement(id ? await goldSipApi.statement(id) : null);
    if (list.length === 0) setShowForm(true);
  }, []);

  const afterLogin = useCallback(
    async (registrationCompleted: boolean) => {
      const me = await goldSipApi.me();
      setCustomer(me);
      if (!registrationCompleted && !me.registrationCompleted) {
        setStage('needsName');
        return;
      }
      await loadSchemes();
      setStage('ready');
    },
    [loadSchemes],
  );

  useEffect(() => {
    goldSipApi
      .me()
      .then((me) => afterLogin(Boolean(me.registrationCompleted)))
      .catch(() => setStage('guest'));
  }, [afterLogin]);

  const handleError = (err: unknown) => {
    if (err instanceof ApiError && err.status === 401) {
      setStage('guest');
      setCustomer(null);
      setNotice({ tone: 'info', text: 'Your session has ended. Please log in again.' });
      return;
    }
    setNotice({ tone: 'error', text: errorText(err) });
  };

  const selectScheme = async (id: string) => {
    setSelectedId(id);
    setShowForm(false);
    try {
      setStatement(await goldSipApi.statement(id));
    } catch (err) {
      handleError(err);
    }
  };

  const logout = async () => {
    await goldSipApi.logout().catch(() => undefined);
    setCustomer(null);
    setSchemes([]);
    setStatement(null);
    setSelectedId(null);
    setNotice(null);
    setStage('guest');
  };

  /* ----- Payment ----- */

  const finishPayment = async (schemeId: string, order: RazorpayOrder, payment: { paymentId: string; signature: string }) => {
    const res = await goldSipApi.verifyPayment({
      schemeId,
      installmentNumber: order.installmentNumber,
      orderId: order.orderId,
      paymentId: payment.paymentId,
      signature: payment.signature,
    });
    await loadSchemes(schemeId);
    setNotice({
      tone: 'success',
      text: `Payment successful. Receipt ${res.receiptNumber ?? ''}: ${res.goldWeightCreditedGm?.toFixed(3) ?? '—'} gm of 22K gold credited.`,
    });
  };

  const failPayment = async (schemeId: string, order: RazorpayOrder, reason: string) => {
    await goldSipApi.recordFailure(schemeId, order.installmentNumber, order.orderId, reason).catch(() => undefined);
    await loadSchemes(schemeId);
    setNotice({ tone: 'error', text: 'Payment was not completed. No gold was credited. You can try again any time.' });
  };

  const pay = async (schemeId: string, installmentNumber: number) => {
    setNotice(null);
    setPaying(true);
    try {
      const order = await goldSipApi.initiatePayment(schemeId, installmentNumber);
      if (order.isTestMode) {
        setSandboxOrder({ order, schemeId });
        return;
      }
      const outcome = await openRazorpayCheckout(order);
      if (outcome.ok) {
        await finishPayment(schemeId, order, { paymentId: outcome.payment.razorpay_payment_id, signature: outcome.payment.razorpay_signature });
      } else {
        await failPayment(schemeId, order, outcome.reason);
      }
    } catch (err) {
      handleError(err);
    } finally {
      setPaying(false);
    }
  };

  const confirmSandbox = async (success: boolean) => {
    if (!sandboxOrder) return;
    const { order, schemeId } = sandboxOrder;
    setPaying(true);
    try {
      if (success) {
        await finishPayment(schemeId, order, { paymentId: `pay_rzp_${Date.now()}`, signature: `sig_${order.orderId}` });
      } else {
        await failPayment(schemeId, order, 'Customer cancelled the sandbox payment');
      }
    } catch (err) {
      handleError(err);
    } finally {
      setSandboxOrder(null);
      setPaying(false);
    }
  };

  const enrolled = async (scheme: SchemeSummary) => {
    setShowForm(false);
    await loadSchemes(scheme.id);
    await pay(scheme.id, 1);
  };

  return (
    <div id="enroll" className="scroll-mt-28 rounded-lg border border-line bg-surface p-6 shadow-card sm:p-8">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="text-xs font-medium uppercase tracking-[var(--tracking-wide)] text-gold-text">Online Gold SIP</p>
          <h2 className="mt-1 text-xl sm:text-2xl">{stage === 'ready' && schemes.length > 0 ? 'My Gold SIP' : 'Start Your Gold SIP Online'}</h2>
        </div>
        {customer && stage !== 'guest' && (
          <div className="flex items-center gap-3 text-sm text-ink-soft">
            <span>
              {customer.fullName && customer.fullName !== 'SARA Royal Patron' ? `${customer.fullName} · ` : ''}
              {customer.phone}
            </span>
            <button type="button" onClick={logout} className="inline-flex items-center gap-1 text-primary hover:underline">
              <LogOut className="h-4 w-4" aria-hidden /> Log out
            </button>
          </div>
        )}
      </div>

      {notice && (
        <p
          role="status"
          className={cn(
            'mt-5 flex items-start gap-2 rounded-md p-3 text-sm',
            notice.tone === 'success' && 'bg-success/10 text-success',
            notice.tone === 'error' && 'bg-error/10 text-error',
            notice.tone === 'info' && 'bg-tint text-ink-soft',
          )}
        >
          {notice.tone === 'success' ? <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" aria-hidden /> : <XCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />}
          {notice.text}
        </p>
      )}

      <div className="mt-6">
        {stage === 'loading' && (
          <p className="flex items-center gap-2 text-sm text-ink-muted">
            <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> Loading…
          </p>
        )}
        {stage === 'guest' && <LoginPanel onLoggedIn={(reg) => afterLogin(reg).catch(handleError)} />}
        {stage === 'needsName' && (
          <RegisterPanel
            onDone={() =>
              afterLogin(true)
                .then(() => setStage('ready'))
                .catch(handleError)
            }
          />
        )}
        {stage === 'ready' && (
          <div className="space-y-6">
            {schemes.length > 0 && (
              <div className="flex flex-wrap gap-2">
                {schemes.map((s) => (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => selectScheme(s.id)}
                    className={cn(
                      'rounded-full border px-4 py-2 text-sm',
                      s.id === selectedId && !showForm ? 'border-primary bg-primary text-on-primary' : 'border-line hover:border-primary',
                    )}
                  >
                    {s.schemeNumber} · {formatINR(s.monthlyInstallment)}/mo
                  </button>
                ))}
                <button
                  type="button"
                  onClick={() => setShowForm(true)}
                  className={cn('inline-flex items-center gap-1 rounded-full border px-4 py-2 text-sm', showForm ? 'border-primary text-primary' : 'border-dashed border-line-strong')}
                >
                  <Plus className="h-4 w-4" aria-hidden /> Open New Gold SIP
                </button>
              </div>
            )}

            {showForm ? (
              <EnrollForm hasExisting={schemes.length > 0} onClose={schemes.length > 0 ? () => setShowForm(false) : undefined} onEnrolled={(s) => enrolled(s).catch(handleError)} onError={handleError} />
            ) : (
              statement && <Passbook statement={statement} paying={paying} onPay={pay} onError={handleError} />
            )}
          </div>
        )}
      </div>

      {sandboxOrder && <SandboxDialog order={sandboxOrder.order} busy={paying} onConfirm={() => confirmSandbox(true)} onFail={() => confirmSandbox(false)} />}
    </div>
  );
}

/* ---------- Login: mobile number + OTP ---------- */

function LoginPanel({ onLoggedIn }: { onLoggedIn: (registrationCompleted: boolean) => Promise<void> | void }) {
  const [phone, setPhone] = useState('');
  const [otp, setOtp] = useState('');
  const [otpSent, setOtpSent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [info, setInfo] = useState('');

  const send = async (e?: FormEvent) => {
    e?.preventDefault();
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

  const verify = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      const res = await goldSipApi.verifyOtp(phone, otp);
      await onLoggedIn(res.registrationCompleted);
    } catch (err) {
      setError(errorText(err));
      setBusy(false);
    }
  };

  return (
    <div className="max-w-md">
      <p className="flex items-start gap-2 text-sm text-ink-soft">
        <Smartphone className="mt-0.5 h-4 w-4 shrink-0 text-primary" aria-hidden />
        Log in with your mobile number to enroll, pay installments online and see your Gold SIP passbook. Use the same number as in the SARA app.
      </p>
      {!otpSent ? (
        <form onSubmit={send} className="mt-5 space-y-3">
          <label className="block">
            <span className="text-sm font-medium">Mobile number</span>
            <span className="mt-1.5 flex">
              <span className="inline-flex items-center rounded-l-md border border-r-0 border-line bg-tint px-3 text-sm text-ink-soft">+91</span>
              <input
                inputMode="numeric"
                autoComplete="tel-national"
                maxLength={10}
                value={phone}
                onChange={(e) => setPhone(e.target.value.replace(/\D/g, '').slice(0, 10))}
                placeholder="10-digit mobile number"
                className={cn(inputCls, 'rounded-l-none')}
                required
              />
            </span>
          </label>
          <button type="submit" disabled={busy || phone.length !== 10} className={buttonClasses('primary')}>
            {busy && <Loader2 className="h-4 w-4 animate-spin" aria-hidden />} Send OTP
          </button>
        </form>
      ) : (
        <form onSubmit={verify} className="mt-5 space-y-3">
          {info && <p className="text-sm text-ink-soft">{info}</p>}
          <label className="block">
            <span className="text-sm font-medium">6-digit OTP</span>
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
              {busy && <Loader2 className="h-4 w-4 animate-spin" aria-hidden />} Verify & Continue
            </button>
            <button
              type="button"
              onClick={() => {
                setOtpSent(false);
                setOtp('');
              }}
              className="text-sm text-primary hover:underline"
            >
              Change number
            </button>
            <button type="button" disabled={busy} onClick={() => send()} className="text-sm text-primary hover:underline disabled:opacity-50">
              Resend OTP
            </button>
          </div>
        </form>
      )}
      {error && <p className="mt-3 text-sm text-error">{error}</p>}
    </div>
  );
}

/* ---------- First-time customers: name ---------- */

function RegisterPanel({ onDone }: { onDone: () => void }) {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      await goldSipApi.register(name.trim(), email.trim() || undefined);
      onDone();
    } catch (err) {
      setError(errorText(err));
      setBusy(false);
    }
  };

  return (
    <form onSubmit={submit} className="max-w-md space-y-3">
      <p className="text-sm text-ink-soft">Welcome to SARA! Please tell us your name to complete registration.</p>
      <label className="block">
        <span className="text-sm font-medium">Full name</span>
        <input value={name} onChange={(e) => setName(e.target.value)} minLength={2} required className={cn(inputCls, 'mt-1.5')} autoComplete="name" />
      </label>
      <label className="block">
        <span className="text-sm font-medium">Email (optional)</span>
        <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} className={cn(inputCls, 'mt-1.5')} autoComplete="email" />
      </label>
      <button type="submit" disabled={busy || name.trim().length < 2} className={buttonClasses('primary')}>
        {busy && <Loader2 className="h-4 w-4 animate-spin" aria-hidden />} Continue
      </button>
      {error && <p className="text-sm text-error">{error}</p>}
    </form>
  );
}

/* ---------- New Gold SIP form ---------- */

function EnrollForm({
  hasExisting,
  onClose,
  onEnrolled,
  onError,
}: {
  hasExisting: boolean;
  onClose?: () => void;
  onEnrolled: (s: SchemeSummary) => void;
  onError: (err: unknown) => void;
}) {
  const [config, setConfig] = useState<SchemeConfig | null>(null);
  const [branches, setBranches] = useState<Branch[]>([]);
  const [branchId, setBranchId] = useState('');
  const [amount, setAmount] = useState(0);
  const [accepted, setAccepted] = useState(false);
  const [busy, setBusy] = useState(false);
  const onErrorRef = useRef(onError);
  onErrorRef.current = onError;

  useEffect(() => {
    Promise.all([goldSipApi.config(), goldSipApi.branches()])
      .then(([cfg, br]) => {
        setConfig(cfg);
        setBranches(br);
        setAmount(cfg.allowedAmounts?.[0] ?? 1000);
      })
      .catch((err) => onErrorRef.current(err));
  }, []);

  if (!config) {
    return (
      <p className="flex items-center gap-2 text-sm text-ink-muted">
        <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> Loading scheme options…
      </p>
    );
  }

  const months = config.durationMonths || 10;
  const bonusPct = config.maturityBonusPercentage || 80;
  const bonus = Math.round((amount * bonusPct) / 100);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!branchId || !accepted) return;
    setBusy(true);
    try {
      onEnrolled(await goldSipApi.enroll(branchId, amount));
    } catch (err) {
      onError(err);
      setBusy(false);
    }
  };

  return (
    <form onSubmit={submit} className="space-y-6">
      <div className="flex items-center justify-between">
        <h3 className="font-body text-lg font-semibold text-primary">{hasExisting ? 'Open Another Gold SIP' : 'Start Your Gold SIP'}</h3>
        {onClose && (
          <button type="button" onClick={onClose} className="text-sm text-primary hover:underline">
            Close
          </button>
        )}
      </div>

      <label className="block max-w-md">
        <span className="text-sm font-medium">1. Select preferred showroom branch</span>
        <select value={branchId} onChange={(e) => setBranchId(e.target.value)} required className={cn(inputCls, 'mt-1.5')}>
          <option value="">Select a showroom branch</option>
          {branches.map((b) => (
            <option key={b.id} value={b.id}>
              {b.name}
              {b.city ? ` (${b.city})` : ''}
            </option>
          ))}
        </select>
      </label>

      <fieldset>
        <legend className="text-sm font-medium">
          2. Choose monthly installment ({formatINR(config.minInstallment)} – {formatINR(config.maxInstallment)})
        </legend>
        <div className="mt-2 flex flex-wrap gap-2">
          {config.allowedAmounts.map((a) => (
            <button
              key={a}
              type="button"
              aria-pressed={a === amount}
              onClick={() => setAmount(a)}
              className={cn('rounded-full border px-4 py-2 text-sm', a === amount ? 'border-primary bg-primary text-on-primary' : 'border-line hover:border-primary')}
            >
              {formatINR(a)}
            </button>
          ))}
        </div>
      </fieldset>

      <div className="rounded-lg border border-gold/40 bg-tint p-5">
        <h4 className="font-body text-sm font-semibold uppercase tracking-wide text-primary">Enrollment Confirmation Summary</h4>
        <dl className="mt-3 divide-y divide-line text-sm">
          <Row label="Monthly Installment" value={formatINR(amount)} />
          <Row label="Number of Customer Installments" value={`${months} Months`} />
          <Row label="Total Payable by Customer" value={formatINR(amount * months)} />
          <Row label="Payment Window" value="Same date every month (5-day window)" />
          <Row label={`${bonusPct}% Showroom-Paid Benefit`} value={`+${formatINR(bonus)}`} highlight />
        </dl>
        <p className="mt-4 flex gap-2 text-xs text-ink-soft">
          <Lock className="mt-0.5 h-3.5 w-3.5 shrink-0 text-primary" aria-hidden />
          Amount locks after the 1st payment. Your 1st payment date becomes your monthly date (e.g. 12th): each installment opens on that date and
          should be paid within 5 days. A missed installment can still be paid later. Discontinuing early refunds only the principal paid —
          accumulated gold weight and the {bonusPct}% benefit do not apply.
        </p>
      </div>

      {(config.termsText || config.cancellationPolicy) && (
        <details className="rounded-md border border-line p-4 text-sm">
          <summary className="cursor-pointer font-medium text-primary">Read full scheme terms ({config.termsVersion})</summary>
          {config.termsText && <p className="mt-3 whitespace-pre-line text-ink-soft">{config.termsText}</p>}
          {config.cancellationPolicy && <p className="mt-3 whitespace-pre-line text-ink-soft">{config.cancellationPolicy}</p>}
        </details>
      )}

      <label className="flex items-start gap-3 text-sm">
        <input type="checkbox" checked={accepted} onChange={(e) => setAccepted(e.target.checked)} className="mt-0.5 h-4 w-4 accent-[var(--color-primary)]" />
        <span>
          I have read and accept the Sara Suvarna Samruddhi Gold SIP terms ({config.termsVersion || 'v1.0'}) and cancellation conditions.
        </span>
      </label>

      <button type="submit" disabled={busy || !branchId || !accepted} className={buttonClasses('primary', 'lg')}>
        {busy && <Loader2 className="h-4 w-4 animate-spin" aria-hidden />} Enroll & Pay 1st Installment ({formatINR(amount)})
      </button>
    </form>
  );
}

/* ---------- Passbook for one Gold SIP ---------- */

const statusStyles: Record<string, string> = {
  PAID: 'bg-success/10 text-success',
  DUE: 'bg-primary/10 text-primary',
  GRACE: 'bg-warning/15 text-warning',
  OVERDUE: 'bg-error/10 text-error',
  UPCOMING: 'bg-muted text-ink-muted',
  CANCELLED: 'bg-muted text-ink-muted',
  PENDING: 'bg-muted text-ink-muted',
};

function Passbook({
  statement,
  paying,
  onPay,
  onError,
}: {
  statement: Statement;
  paying: boolean;
  onPay: (schemeId: string, installment: number) => void;
  onError: (err: unknown) => void;
}) {
  const { scheme, passbook } = statement;
  const upcoming = passbook.upcomingPayment;
  const [downloading, setDownloading] = useState('');

  const openLink = async (key: string, get: () => Promise<{ url: string }>) => {
    setDownloading(key);
    try {
      const { url } = await get();
      window.open(url, '_blank', 'noopener');
    } catch (err) {
      onError(err);
    } finally {
      setDownloading('');
    }
  };

  const metrics: [string, string][] = [
    ['Monthly Installment', formatINR(scheme.monthlyInstallment)],
    ['Installments Paid', `${passbook.installmentsPaid} / ${passbook.totalInstallments}`],
    ['Total Paid', formatINR(passbook.totalAmountPaid)],
    ['22K Gold Accumulated', `${passbook.totalGoldAccumulatedGm.toFixed(3)} gm`],
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center gap-3 text-sm">
        <span className="font-semibold text-primary">{scheme.schemeNumber}</span>
        <span className="rounded-full bg-tint px-3 py-1 text-xs font-medium">{scheme.status.replace(/_/g, ' ')}</span>
        {scheme.branch?.name && <span className="text-ink-muted">{scheme.branch.name}</span>}
      </div>

      <dl className="grid grid-cols-2 gap-3 md:grid-cols-4">
        {metrics.map(([label, value]) => (
          <div key={label} className="rounded-lg border border-line bg-tint/50 p-4">
            <dt className="text-xs text-ink-muted">{label}</dt>
            <dd className="mt-1 font-semibold text-ink">{value}</dd>
          </div>
        ))}
      </dl>

      <div className="h-2 overflow-hidden rounded-full bg-muted" aria-label={`${passbook.progressPercent}% complete`}>
        <div className="h-full bg-gold-gradient" style={{ width: `${Math.min(100, passbook.progressPercent)}%` }} />
      </div>

      {passbook.isCancelled ? (
        <p className="rounded-md bg-muted p-4 text-sm text-ink-soft">This Gold SIP has been cancelled.</p>
      ) : upcoming ? (
        <div className="flex flex-wrap items-center justify-between gap-4 rounded-lg border border-primary/30 bg-primary/5 p-5">
          <div>
            <p className="text-sm font-semibold text-primary">
              Installment {upcoming.installmentNumber} · {formatINR(upcoming.amount)}
            </p>
            <p className="mt-1 text-xs text-ink-soft">
              {upcoming.opensAt && !upcoming.isDueNow ? `Opens on ${formatDate(upcoming.opensAt)}` : `Due by ${formatDate(upcoming.dueDate)}`}
              {upcoming.isLate ? ' · Late, you can still pay now' : ''}
            </p>
          </div>
          <button type="button" disabled={paying} onClick={() => onPay(scheme.id, upcoming.installmentNumber)} className={buttonClasses('primary')}>
            {paying && <Loader2 className="h-4 w-4 animate-spin" aria-hidden />} Pay {formatINR(upcoming.amount)} Now
          </button>
        </div>
      ) : passbook.isCompleted ? (
        <p className="flex items-center gap-2 rounded-md bg-success/10 p-4 text-sm text-success">
          <CheckCircle2 className="h-4 w-4" aria-hidden /> All {passbook.totalInstallments} installments completed. Maturity date:{' '}
          {formatDate(passbook.maturityDate)}.
        </p>
      ) : null}

      <div className="rounded-lg border border-gold/40 p-5">
        <h3 className="font-body text-sm font-semibold uppercase tracking-wide text-primary">Gold Accumulation & Benefits</h3>
        <dl className="mt-3 divide-y divide-line text-sm">
          <Row label="Current 22K Gold Rate (per 10 gm)" value={formatINR(passbook.currentGoldRatePer10Gm)} />
          <Row label="Current Value of Accumulated Gold" value={formatINR(passbook.currentGoldMarketValueINR)} />
          <Row label="80% Showroom-Paid Benefit" value={formatINR(passbook.additionalMaturityBenefit80PctINR)} highlight />
          <Row label="Total Estimated Scheme Value" value={formatINR(passbook.totalEstimatedMaturityValueINR)} strong />
        </dl>
      </div>

      <div>
        <h3 className="font-body text-sm font-semibold uppercase tracking-wide text-primary">Installment Schedule</h3>
        <div className="mt-3 overflow-x-auto rounded-lg border border-line">
          <table className="w-full min-w-[560px] text-sm">
            <thead className="bg-tint text-left text-xs text-ink-muted">
              <tr>
                <th scope="col" className="px-3 py-2 font-medium">#</th>
                <th scope="col" className="px-3 py-2 font-medium">Status</th>
                <th scope="col" className="px-3 py-2 font-medium">Due / Paid</th>
                <th scope="col" className="px-3 py-2 font-medium">Amount</th>
                <th scope="col" className="px-3 py-2 font-medium">22K Gold</th>
                <th scope="col" className="px-3 py-2 font-medium">Receipt</th>
              </tr>
            </thead>
            <tbody>
              {passbook.installments.map((i) => {
                const status = i.displayStatus ?? i.status;
                return (
                  <tr key={i.installmentNumber} className="border-t border-line">
                    <td className="px-3 py-2 font-semibold">{i.installmentNumber}</td>
                    <td className="px-3 py-2">
                      <span className={cn('rounded-full px-2 py-0.5 text-xs font-medium', statusStyles[status] ?? statusStyles.PENDING)}>{status}</span>
                    </td>
                    <td className="px-3 py-2">{formatDate(i.paidAt ?? i.dueDate)}</td>
                    <td className="px-3 py-2">{formatINR(i.amount)}</td>
                    <td className="px-3 py-2">{i.goldWeightGm > 0 ? `${i.goldWeightGm.toFixed(3)} gm` : '—'}</td>
                    <td className="px-3 py-2">
                      {i.receiptNumber ? (
                        <button
                          type="button"
                          disabled={downloading === i.receiptNumber}
                          onClick={() => openLink(i.receiptNumber!, () => goldSipApi.receiptPdfLink(scheme.id, i.receiptNumber!))}
                          className="text-primary hover:underline disabled:opacity-50"
                        >
                          PDF
                        </button>
                      ) : (
                        '—'
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      <button
        type="button"
        disabled={downloading === 'statement'}
        onClick={() => openLink('statement', () => goldSipApi.statementPdfLink(scheme.id))}
        className={buttonClasses('outline')}
      >
        {downloading === 'statement' ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : <Download className="h-4 w-4" aria-hidden />}
        Download Complete Statement (PDF)
      </button>
      <p className="text-xs text-ink-muted">To change the amount before the 1st payment or to discontinue a Gold SIP, please use the SARA app or call us.</p>
    </div>
  );
}

function Row({ label, value, highlight, strong }: { label: string; value: ReactNode; highlight?: boolean; strong?: boolean }) {
  return (
    <div className="flex justify-between gap-4 py-2">
      <dt className={cn(highlight ? 'text-success' : 'text-ink-soft', strong && 'font-semibold text-primary')}>{label}</dt>
      <dd className={cn('text-right font-semibold', highlight ? 'text-success' : strong ? 'text-primary' : 'text-ink')}>{value}</dd>
    </div>
  );
}

/* ---------- Sandbox payment (backend has no Razorpay keys yet) ---------- */

function SandboxDialog({ order, busy, onConfirm, onFail }: { order: RazorpayOrder; busy: boolean; onConfirm: () => void; onFail: () => void }) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[var(--bg-overlay)] p-4" role="dialog" aria-modal="true" aria-labelledby="sandbox-title">
      <div className="w-full max-w-sm rounded-lg bg-surface p-6 shadow-hover">
        <p className="flex items-center gap-2 text-xs font-medium uppercase tracking-wide text-gold-text">
          <ShieldCheck className="h-4 w-4" aria-hidden /> Test mode
        </p>
        <h3 id="sandbox-title" className="mt-2 text-lg">
          Gold SIP Payment (Sandbox)
        </h3>
        <dl className="mt-4 divide-y divide-line text-sm">
          <Row label="Gold SIP" value={order.schemeNumber} />
          <Row label="Installment" value={order.installmentNumber} />
          <Row label="Amount" value={formatINR(order.amount)} strong />
        </dl>
        <p className="mt-4 text-xs text-ink-soft">
          Online payments are in test mode (no Razorpay keys on the server yet). Confirming credits 22K gold and creates a receipt.
        </p>
        <div className="mt-5 flex flex-col gap-2">
          <button type="button" disabled={busy} onClick={onConfirm} className={buttonClasses('primary')}>
            {busy && <Loader2 className="h-4 w-4 animate-spin" aria-hidden />} Confirm Payment
          </button>
          <button type="button" disabled={busy} onClick={onFail} className={buttonClasses('ghost')}>
            Cancel Payment
          </button>
        </div>
      </div>
    </div>
  );
}
