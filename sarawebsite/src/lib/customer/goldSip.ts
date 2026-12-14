/**
 * Browser helpers for online Gold SIP (Sara Suvarna Samruddhi) enrollment.
 * Every call goes to the same-origin /api/customer route, which keeps the login token in an
 * httpOnly cookie and forwards to the SARA backend.
 */

export type Customer = { id: string; fullName?: string | null; phone: string; registrationCompleted?: boolean; hasPin?: boolean };

export type Branch = { id: string; name: string; code?: string; city?: string };

export type SchemeConfig = {
  name: string;
  durationMonths: number;
  minInstallment: number;
  maxInstallment: number;
  allowedAmounts: number[];
  maturityBonusPercentage: number;
  termsVersion: string;
  termsText: string | null;
  cancellationPolicy: string | null;
};

export type SchemeSummary = {
  id: string;
  schemeNumber: string;
  status: string;
  monthlyInstallment: number;
  isAmountLocked: boolean;
  totalInstallmentsPaid: number;
  totalAmountPaid: number;
  totalGoldWeightGm: number;
  startDate: string | null;
  nextDueDate: string | null;
  maturityDate: string | null;
  branch?: { name: string; city?: string };
};

export type Installment = {
  installmentNumber: number;
  status: 'PAID' | 'PENDING' | 'CANCELLED';
  amount: number;
  paidAt: string | null;
  goldRatePer10Gm: number | null;
  goldWeightGm: number;
  receiptNumber: string | null;
  paymentMode?: string | null;
  cashierName?: string | null;
  transactionRef?: string | null;
  dueDate?: string;
  displayStatus?: 'PAID' | 'DUE' | 'GRACE' | 'OVERDUE' | 'UPCOMING' | 'CANCELLED';
};

export type MaturityBenefit = {
  installmentNumber: number;
  percentage: number;
  amount: number;
  creditDate: string;
  status: 'CREDITED' | 'EXPECTED' | 'FORFEITED';
};

export type PaymentAttempt = {
  id: string;
  installmentNumber: number;
  amount: number;
  paymentMode: string;
  gatewayOrderId: string;
  gatewayPaymentId: string | null;
  status: 'PENDING' | 'FAILED' | 'SUCCESSFUL' | 'REFUNDED' | 'REVERSED';
  failureReason: string | null;
  createdAt: string;
};

export type Passbook = {
  totalInstallments: number;
  installmentsPaid: number;
  progressPercent: number;
  totalAmountPaid: number;
  remainingAmount: number;
  totalGoldAccumulatedGm: number;
  currentGoldRatePer10Gm: number;
  currentGoldMarketValueINR: number;
  additionalMaturityBenefit80PctINR: number;
  totalEstimatedMaturityValueINR: number;
  isCompleted: boolean;
  isCancelled: boolean;
  nextDueDate: string | null;
  maturityDate: string | null;
  upcomingPayment: { installmentNumber: number; amount: number; dueDate: string; isDueNow: boolean; isLate?: boolean; opensAt?: string | null } | null;
  installments: Installment[];
  maturityBenefit?: MaturityBenefit;
  paymentAttempts?: PaymentAttempt[];
};

export type Statement = { scheme: SchemeSummary; passbook: Passbook };

export type RazorpayOrder = {
  orderId: string;
  amount: number;
  amountPaise: number;
  currency: string;
  keyId: string;
  isTestMode: boolean;
  installmentNumber: number;
  schemeNumber: string;
  customerName: string;
  customerPhone: string;
};

export class ApiError extends Error {
  status: number;

  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

function messageOf(data: unknown, fallback: string): string {
  const m = (data as { message?: unknown } | null)?.message;
  if (Array.isArray(m)) return m.join(' ');
  return typeof m === 'string' && m ? m : fallback;
}

async function call<T>(path: string, method: 'GET' | 'POST' = 'GET', body?: unknown): Promise<T> {
  const res = await fetch(`/api/customer/${path}`, {
    method,
    headers: { Accept: 'application/json', ...(method === 'POST' ? { 'Content-Type': 'application/json', 'x-sara-web': '1' } : {}) },
    body: method === 'POST' ? JSON.stringify(body ?? {}) : undefined,
    credentials: 'same-origin',
    cache: 'no-store',
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new ApiError(messageOf(data, 'Something went wrong. Please try again.'), res.status);
  return data as T;
}

/** Backend replies are `{ success, data }` or the bare object. */
function unwrap<T>(payload: unknown): T {
  const p = payload as { data?: unknown };
  return (p && typeof p === 'object' && 'data' in p ? p.data : payload) as T;
}

const PAYMENT_MODE_LABELS: Record<string, string> = {
  RAZORPAY: 'Online (Razorpay)',
  UPI: 'UPI',
  CARD: 'Card',
  NET_BANKING: 'Net Banking',
  BANK_TRANSFER: 'Bank Transfer',
  CASH: 'Showroom Cash',
  OTHER: 'Other',
};

/** Formats a backend PaymentMode enum into a readable label for the passbook table. */
export function formatPaymentMode(mode?: string | null): string {
  if (!mode) return '—';
  const key = mode.trim().toUpperCase();
  return PAYMENT_MODE_LABELS[key] ?? mode;
}

/** Validates a 10-digit Indian mobile number (6-9 start). */
export function isValidMobile10(phone: string): boolean {
  return /^[6-9]\d{9}$/.test(phone.trim());
}

/** Validates a 4-digit numeric MPIN. */
export function isValidMpin(pin: string): boolean {
  return /^\d{4}$/.test(pin.trim());
}

export const goldSipApi = {
  sendOtp: (phone: string) =>
    call<{ message?: string; hasPin?: boolean; registrationCompleted?: boolean }>('auth/send-otp', 'POST', { phone }),
  verifyOtp: (phone: string, otp: string) =>
    call<{ registrationCompleted: boolean; hasPin?: boolean; customer: Customer | null }>('auth/verify-otp', 'POST', { phone, otp }),
  loginPin: (phone: string, pin: string) =>
    call<{ registrationCompleted: boolean; hasPin?: boolean; customer: Customer | null }>('auth/login-pin', 'POST', { phone, pin }),
  setPin: (pin: string) => call<{ message?: string; hasPin?: boolean; customer: Customer | null }>('auth/set-pin', 'POST', { pin }),
  logout: () => call('auth/logout', 'POST'),
  me: async () => unwrap<Customer>(await call('auth/me')),
  register: (fullName: string, email?: string) => call('auth/register', 'POST', { full_name: fullName, ...(email ? { email } : {}) }),

  config: async () => unwrap<SchemeConfig>(await call('schemes/config')),
  branches: async () => {
    const data = unwrap<unknown>(await call('branches'));
    return (Array.isArray(data) ? data : []) as Branch[];
  },
  mySchemes: async () => {
    const data = unwrap<unknown>(await call('schemes/my-schemes'));
    return (Array.isArray(data) ? data : []) as SchemeSummary[];
  },
  statement: async (schemeId: string) => unwrap<Statement>(await call(`schemes/${schemeId}/statement`)),
  enroll: async (branchId: string, monthlyInstallment: number) =>
    unwrap<SchemeSummary>(
      await call('schemes/self-enroll', 'POST', { branch_id: branchId, monthly_installment: monthlyInstallment, terms_accepted: true }),
    ),
  initiatePayment: async (schemeId: string, installmentNumber: number) =>
    unwrap<RazorpayOrder>(
      await call('scheme-payments/initiate', 'POST', { scheme_id: schemeId, installment_number: installmentNumber, payment_mode: 'RAZORPAY' }),
    ),
  verifyPayment: async (v: { schemeId: string; installmentNumber: number; orderId: string; paymentId: string; signature: string }) =>
    unwrap<{ receiptNumber?: string; goldWeightCreditedGm?: number }>(
      await call('scheme-payments/verify', 'POST', {
        scheme_id: v.schemeId,
        installment_number: v.installmentNumber,
        razorpay_order_id: v.orderId,
        razorpay_payment_id: v.paymentId,
        razorpay_signature: v.signature,
        payment_mode: 'RAZORPAY',
      }),
    ),
  recordFailure: (schemeId: string, installmentNumber: number, orderId: string, reason: string) =>
    call('scheme-payments/record-failure', 'POST', {
      scheme_id: schemeId,
      installment_number: installmentNumber,
      gateway_order_id: orderId,
      failure_reason: reason.slice(0, 250),
    }),
  statementPdfLink: (schemeId: string) => call<{ url: string }>(`schemes/${schemeId}/statement/download-link`, 'POST'),
  receiptPdfLink: (schemeId: string, receiptNumber: string) =>
    call<{ url: string }>(`schemes/${schemeId}/receipts/${encodeURIComponent(receiptNumber)}/download-link`, 'POST'),
};

/* ---------- Razorpay Checkout (live mode) ---------- */

type RazorpaySuccess = { razorpay_order_id: string; razorpay_payment_id: string; razorpay_signature: string };

type RazorpayInstance = { open: () => void; on: (event: 'payment.failed', cb: (r: { error?: { description?: string } }) => void) => void };
declare global {
  interface Window {
    Razorpay?: new (options: Record<string, unknown>) => RazorpayInstance;
  }
}

let scriptPromise: Promise<void> | null = null;

function loadCheckoutScript(): Promise<void> {
  if (window.Razorpay) return Promise.resolve();
  scriptPromise ??= new Promise<void>((resolve, reject) => {
    const s = document.createElement('script');
    s.src = 'https://checkout.razorpay.com/v1/checkout.js';
    s.async = true;
    s.onload = () => resolve();
    s.onerror = () => {
      scriptPromise = null;
      reject(new Error('Could not load Razorpay checkout. Please check your connection and try again.'));
    };
    document.body.appendChild(s);
  });
  return scriptPromise;
}

export type CheckoutOutcome = { ok: true; payment: RazorpaySuccess } | { ok: false; reason: string };

/** Opens Razorpay Checkout for a backend-created order and resolves when the customer pays, fails or closes it. */
export async function openRazorpayCheckout(order: RazorpayOrder): Promise<CheckoutOutcome> {
  await loadCheckoutScript();
  return new Promise<CheckoutOutcome>((resolve) => {
    let settled = false;
    const done = (o: CheckoutOutcome) => {
      if (!settled) {
        settled = true;
        resolve(o);
      }
    };
    const rzp = new window.Razorpay!({
      key: order.keyId,
      order_id: order.orderId,
      amount: order.amountPaise,
      currency: order.currency,
      name: 'SARA Gandevikar Jewellers',
      description: `Gold SIP ${order.schemeNumber} · Installment ${order.installmentNumber}`,
      prefill: { name: order.customerName, contact: order.customerPhone },
      theme: { color: '#662d91' },
      handler: (payment: RazorpaySuccess) => done({ ok: true, payment }),
      modal: { ondismiss: () => done({ ok: false, reason: 'Customer closed the Razorpay checkout' }) },
    });
    rzp.on('payment.failed', (r) => done({ ok: false, reason: r.error?.description || 'Payment failed at Razorpay' }));
    rzp.open();
  });
}
