'use client';

import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import { CheckCircle2, KeyRound, Loader2, Lock, LogOut, Plus, ShieldCheck, XCircle } from 'lucide-react';
import { cn } from '@/lib/utils/cn';
import { buttonClasses } from '@/components/ui';
import { isCustomerBranch } from '@/config/branches';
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
import { AuthTabsPanel, RegisterPanel, SetMpinCard } from './SamruddhiAuthPanel';
import { Passbook } from './SamruddhiPassbook';
import { errorText, inputCls, Row } from './SamruddhiShared';

type Stage = 'loading' | 'guest' | 'needsName' | 'ready';
type Notice = { tone: 'success' | 'error' | 'info'; text: string } | null;

/** Online enrollment, Login/Register (OTP + MPIN), payment and "My Gold SIP" passbook for Sara Suvarna Samruddhi. */
export function SamruddhiEnrollment() {
  const [stage, setStage] = useState<Stage>('loading');
  const [customer, setCustomer] = useState<Customer | null>(null);
  const [schemes, setSchemes] = useState<SchemeSummary[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [statement, setStatement] = useState<Statement | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [showPinSetup, setShowPinSetup] = useState(false);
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
    async (registrationCompleted: boolean, options?: { note?: string; hasPin?: boolean }) => {
      const me = await goldSipApi.me();
      setCustomer({ ...me, ...(options?.hasPin !== undefined ? { hasPin: options.hasPin } : {}) });
      if (options?.note) setNotice({ tone: 'info', text: options.note });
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
      .then((me) => afterLogin(Boolean(me.registrationCompleted), { hasPin: me.hasPin }))
      .catch(() => setStage('guest'));
  }, [afterLogin]);

  const handleError = (err: unknown) => {
    if (err instanceof ApiError && err.status === 401) {
      setStage('guest');
      setCustomer(null);
      setShowPinSetup(false);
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
    setShowPinSetup(false);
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
          <div className="flex flex-wrap items-center gap-3 text-sm text-ink-soft">
            <span>
              {customer.fullName && customer.fullName !== 'SARA Royal Patron' ? `${customer.fullName} · ` : ''}
              {customer.phone}
            </span>
            {stage === 'ready' && (
              <button
                type="button"
                onClick={() => setShowPinSetup((v) => !v)}
                className="inline-flex items-center gap-1 text-primary hover:underline"
              >
                <KeyRound className="h-3.5 w-3.5" aria-hidden />
                {customer.hasPin ? 'Change MPIN' : 'Set MPIN'}
              </button>
            )}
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

      {showPinSetup && customer && stage === 'ready' && (
        <div className="mt-5 max-w-lg">
          <SetMpinCard
            hasPin={customer.hasPin}
            onSaved={() => {
              setCustomer({ ...customer, hasPin: true });
              setShowPinSetup(false);
              setNotice({ tone: 'success', text: '4-digit MPIN saved. You can now use it to log in on both the website and SARA mobile app.' });
            }}
            onCancel={() => setShowPinSetup(false)}
          />
        </div>
      )}

      <div className="mt-6">
        {stage === 'loading' && (
          <p className="flex items-center gap-2 text-sm text-ink-muted">
            <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> Loading…
          </p>
        )}
        {stage === 'guest' && <AuthTabsPanel onLoggedIn={(reg, opts) => afterLogin(reg, opts).catch(handleError)} />}
        {stage === 'needsName' && (
          <RegisterPanel
            onDone={() =>
              afterLogin(true, { note: 'Registration complete! Start your Gold SIP below.' })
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
              <EnrollForm
                hasExisting={schemes.length > 0}
                onClose={schemes.length > 0 ? () => setShowForm(false) : undefined}
                onEnrolled={(s) => enrolled(s).catch(handleError)}
                onError={handleError}
              />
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
    Promise.all([goldSipApi.config(), goldSipApi.branches().then((list) => list.filter(isCustomerBranch))])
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
