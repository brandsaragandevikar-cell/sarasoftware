import { Linking, Platform } from 'react-native';
import { api, BACKEND_URL } from './api';

export interface BranchItem {
  id: string;
  name: string;
  code: string;
  city: string;
  address?: string;
  phone?: string;
  whatsapp?: string | null;
  opening_hours?: string | null;
  map_url?: string | null;
  latitude?: number | null;
  longitude?: number | null;
  /** false = staff/CMS-only branch (hidden from customers) */
  show_on_website?: boolean;
}

export interface SchemeConfig {
  id: string;
  code: string;
  name: string;
  description: string | null;
  durationMonths: number;
  minInstallment: number;
  maxInstallment: number;
  installmentStep: number;
  allowedAmounts: number[];
  maturityBonusPercentage: number;
  metalPurity: string;
  dueDayStart: number;
  dueDayEnd: number;
  graceDayEnd: number;
  termsVersion: string;
  termsText: string | null;
  cancellationPolicy: string | null;
}

/** 22K rates for the Illustrative Gold Accumulation table (set in CMS > Website > Gold Rate Table). */
export interface GoldAccumulationMonth {
  month: number;
  rate_per_gram: number | null;
  rate_per_10g: number | null;
}

export interface GoldAccumulationRates {
  months: GoldAccumulationMonth[];
  updated_at: string | null;
}

export interface SchemeAttribution {
  openingSource: string;
  salesExecutiveName: string;
  employeeCode: string;
  actualEmployeeId: string | null;
}

export interface SchemeSummary {
  id: string;
  schemeNumber: string;
  status: string;
  /** MONTH_WINDOW = 1st-10th rule (older schemes); PAYMENT_DATE = first payment's date each month */
  scheduleRule?: 'MONTH_WINDOW' | 'PAYMENT_DATE';
  monthlyInstallment: number;
  isAmountLocked: boolean;
  totalInstallmentsPaid: number;
  totalAmountPaid: number;
  totalGoldWeightGm: number;
  termsAcceptedAt: string | null;
  termsVersion: string | null;
  startDate: string | null;
  nextDueDate: string | null;
  completedAt: string | null;
  maturityDate: string | null;
  maturedAt: string | null;
  bonusCreditedAt: string | null;
  bonusCreditedAmount: number | null;
  cancellationRequestedAt: string | null;
  cancellationReason: string | null;
  cancelledAt: string | null;
  refundEligibleAmount: number | null;
  createdAt: string;
  branch: BranchItem;
  attribution: SchemeAttribution;
  customer?: {
    id: string;
    name: string;
    phone: string;
  };
}

export interface InstallmentRecord {
  installmentNumber: number;
  status: 'PAID' | 'PENDING' | 'CANCELLED';
  amount: number;
  paidAt: string | null;
  goldRatePerGm: number | null;
  goldRatePer10Gm: number | null;
  goldWeightGm: number;
  receiptNumber: string | null;
  paymentMode: string | null;
  cashierName: string | null;
  transactionRef: string | null;
  /** Payment window for this installment (from the backend schedule; India time) */
  windowStartDate?: string;
  dueDate?: string;
  graceEndDate?: string;
  displayStatus?: 'PAID' | 'DUE' | 'GRACE' | 'OVERDUE' | 'UPCOMING' | 'CANCELLED';
}

/** Row 11 of the passbook: the showroom-paid maturity benefit. */
export interface MaturityBenefitInfo {
  installmentNumber: number;
  percentage: number;
  amount: number;
  creditDate: string;
  status: 'CREDITED' | 'EXPECTED' | 'FORFEITED';
}

export interface PaymentAttemptRecord {
  id: string;
  installmentNumber: number;
  amount: number;
  paymentMode: string;
  gatewayOrderId: string;
  gatewayPaymentId: string | null;
  status: 'PENDING' | 'FAILED' | 'SUCCESSFUL' | 'REFUNDED' | 'REVERSED';
  failureReason: string | null;
  createdAt: string;
}

export interface UpcomingPaymentInfo {
  installmentNumber: number;
  amount: number;
  windowStartDate: string;
  dueDate: string;
  graceEndDate: string;
  isDueNow: boolean;
  isInGracePeriod: boolean;
  isReminderDay10: boolean;
  /** PAYMENT_DATE schemes: past the 5-day window (can still pay) */
  isLate?: boolean;
  /** PAYMENT_DATE schemes: when the installment opens, if not open yet */
  opensAt?: string | null;
  reminderMessage: string | null;
}

export interface SchemePassbook {
  totalInstallments: number;
  installmentsPaid: number;
  installmentsRemaining: number;
  progressPercent: number;
  totalPayableAmount: number;
  totalAmountPaid: number;
  remainingAmount: number;
  totalGoldAccumulatedGm: number;
  rawGoldWeightGm: number;
  currentGoldRate22KPerGm: number;
  currentGoldRatePer10Gm: number;
  currentGoldMarketValueINR: number;
  additionalMaturityBenefit80PctINR: number;
  totalEstimatedMaturityValueINR: number;
  isCompleted: boolean;
  isMatured: boolean;
  isBonusCredited: boolean;
  bonusCreditedAt: string | null;
  bonusCreditedAmount: number | null;
  isCancelled: boolean;
  refundEligibleAmountINR: number;
  startDate: string | null;
  nextDueDate: string | null;
  maturityDate: string | null;
  upcomingPayment: UpcomingPaymentInfo | null;
  installments: InstallmentRecord[];
  maturityBenefit?: MaturityBenefitInfo;
  paymentAttempts: PaymentAttemptRecord[];
}

export interface RazorpayOrderInit {
  attemptId: string;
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
}

export const schemesApi = {
  /**
   * Customer-facing branches (CMS "Show on website & app" ticked). Staff screens pass
   * includeHidden to also get staff-only branches such as MAIN.
   */
  async getBranches(options: { includeHidden?: boolean } = {}): Promise<BranchItem[]> {
    const res = await api.get('/branches', options.includeHidden ? { params: { include_hidden: 'true' } } : undefined);
    const list: BranchItem[] = res.data?.data || res.data || [];
    return options.includeHidden ? list : list.filter((b) => b.show_on_website !== false);
  },

  async getGoldAccumulationRates(): Promise<GoldAccumulationRates | null> {
    const res = await api.get('/gold-accumulation-rates', { params: { months: 10 } });
    const data = res.data?.data ?? res.data;
    return data && Array.isArray(data.months) ? (data as GoldAccumulationRates) : null;
  },

  async getSchemeConfig(code = 'SUVARNA_SAMRUDDHI'): Promise<SchemeConfig> {
    const res = await api.get('/schemes/config', { params: { code } });
    return res.data?.data;
  },

  async selfEnroll(data: { branch_id: string; monthly_installment: number; terms_accepted: boolean }) {
    const res = await api.post('/schemes/self-enroll', data);
    return res.data;
  },

  async updatePreActivationAmount(schemeId: string, monthlyInstallment: number) {
    const res = await api.patch(`/schemes/${schemeId}/amount`, { monthly_installment: monthlyInstallment });
    return res.data;
  },

  async requestCancellation(schemeId: string, acknowledged: boolean, reason?: string) {
    const res = await api.post(`/schemes/${schemeId}/cancel-request`, { acknowledged, reason });
    return res.data;
  },

  async getMySchemes(): Promise<SchemeSummary[]> {
    const res = await api.get('/schemes/my-schemes');
    return res.data?.data || [];
  },

  async getSchemeStatement(
    schemeId: string
  ): Promise<{ scheme: SchemeSummary; customer: { id: string; name: string; phone: string }; passbook: SchemePassbook } | null> {
    const res = await api.get(`/schemes/${schemeId}/statement`);
    return res.data?.data || null;
  },

  async initiateRazorpayOrder(schemeId: string, installmentNumber: number, paymentMode = 'RAZORPAY'): Promise<RazorpayOrderInit> {
    const res = await api.post('/scheme-payments/initiate', {
      scheme_id: schemeId,
      installment_number: installmentNumber,
      payment_mode: paymentMode,
    });
    return res.data?.data;
  },

  async verifyRazorpayPayment(data: {
    scheme_id: string;
    installment_number: number;
    razorpay_order_id: string;
    razorpay_payment_id: string;
    razorpay_signature: string;
    payment_mode?: string;
  }) {
    const res = await api.post('/scheme-payments/verify', data);
    return res.data;
  },

  async recordPaymentFailure(data: {
    scheme_id: string;
    installment_number: number;
    gateway_order_id: string;
    failure_reason: string;
  }) {
    const res = await api.post('/scheme-payments/record-failure', data);
    return res.data;
  },

  /**
   * Download one installment receipt as PDF. The backend returns a short-lived signed link,
   * which is opened in the phone's browser (it saves the PDF) or a new tab on web.
   */
  async downloadReceiptPdf(schemeId: string, receiptNumber: string): Promise<void> {
    const res = await api.post(
      `/schemes/${schemeId}/receipts/${encodeURIComponent(receiptNumber)}/download-link`,
    );
    const link = res.data?.data as { url?: string; path?: string } | undefined;
    if (!link?.path && !link?.url) throw new Error('Receipt link not available');
    const url = link.url && /^https?:\/\//.test(link.url) ? link.url : `${BACKEND_URL}${link.path}`;
    if (Platform.OS === 'web') {
      window.open(url, '_blank', 'noopener');
      return;
    }
    await Linking.openURL(url);
  },

  /**
   * Download the full statement PDF. The backend returns a short-lived signed link, which is opened in the
   * phone's browser (it saves the PDF) or a new tab on web.
   */
  async downloadStatementPdf(schemeId: string, _schemeNumber?: string): Promise<void> {
    const res = await api.post(`/schemes/${schemeId}/statement/download-link`);
    const link = res.data?.data as { url?: string; path?: string } | undefined;
    if (!link?.path && !link?.url) throw new Error('Statement link not available');
    const url = link.url && /^https?:\/\//.test(link.url) ? link.url : `${BACKEND_URL}${link.path}`;
    if (Platform.OS === 'web') {
      window.open(url, '_blank', 'noopener');
      return;
    }
    await Linking.openURL(url);
  },

  async salesOpenScheme(data: {
    branch_id: string;
    monthly_installment: number;
    customer_phone?: string;
    customer_name?: string;
    customer_id?: string;
  }) {
    const res = await api.post('/schemes/sales-open', data);
    return res.data;
  },

  async searchSchemes(search: string, branchId?: string): Promise<SchemeSummary[]> {
    try {
      const res = await api.get('/schemes', { params: { search, branchId } });
      return res.data?.data || [];
    } catch {
      return [];
    }
  },

  async recordSchemePayment(data: {
    scheme_id: string;
    installment_number: number;
    amount: number;
    payment_mode: 'CASH' | 'UPI' | 'CARD' | 'BANK_TRANSFER' | 'OTHER';
    transaction_reference?: string;
    remarks?: string;
  }) {
    const res = await api.post('/scheme-payments', data);
    return res.data;
  },

  async getCashierHistory(params?: { branchId?: string; onlyMine?: boolean; date?: string }) {
    try {
      const res = await api.get('/scheme-payments/cashier-history', { params });
      return res.data;
    } catch {
      return { total: 0, totalCollectedAmount: 0, data: [] };
    }
  },

  async getManagerReports(params?: { branchId?: string; fyYear?: number }) {
    try {
      const res = await api.get('/staff/manager/reports', { params });
      return res.data?.data || null;
    } catch {
      return null;
    }
  },
};
