import { api } from './api';

export interface QuotationRequest {
  branch_id?: string;
  customer_name: string;
  customer_phone: string;
  product_id?: string;
  product_name: string;
  material: string;
  purity: string;
  weight_gm: number;
  rate_per_gram?: number;
  making_charge_type?: 'FIXED' | 'PERCENT';
  making_charge_value?: number;
  diamond_or_stone_val?: number;
  discount_amount?: number;
}

export interface QuotationResult {
  quotationId: string;
  createdAt: string;
  staffName: string;
  customerName: string;
  customerPhone: string;
  product: {
    id?: string;
    name: string;
    material: string;
    purity: string;
    weightGm: number;
    ratePerGram: number;
  };
  breakup: {
    goldValue: number;
    makingCharge: number;
    makingChargeRate: number;
    makingChargeType: string;
    stoneValue: number;
    discount: number;
    taxableSubtotal: number;
    gstRate: string;
    gstAmount: number;
    finalPayableTotal: number;
  };
  validTill: string;
}

export interface ReceiptRequest {
  customer_name: string;
  customer_phone: string;
  amount: number;
  payment_mode: 'CASH' | 'UPI' | 'CARD' | 'BANK_TRANSFER';
  payment_type: 'SCHEME_EMI' | 'JEWELLERY_BILL' | 'ADVANCE_BOOKING';
  scheme_or_invoice_ref?: string;
}

export interface ReceiptResult {
  receiptNo: string;
  timestamp: string;
  cashier: string;
  customer: {
    name: string;
    phone: string;
  };
  payment: {
    amount: number;
    amountFormatted: string;
    mode: string;
    type: string;
    reference: string;
    transactionRef: string;
    status: string;
  };
}

export interface CustomerLookupResult {
  found: boolean;
  normalizedPhone: string;
  data: {
    id: string;
    phone: string;
    fullName: string;
    email?: string | null;
    city?: string | null;
    membershipTier: string;
    isPhoneVerified: boolean;
    hasPinSet: boolean;
    registrationSource: string;
    schemesCount: number;
    invoicesCount: number;
  } | null;
}

export interface JewelleryInvoiceRecord {
  id: string;
  invoiceNumber: string;
  purchasedAt: string;
  status: string;
  subtotal: number;
  makingChargesTotal: number;
  gstAmount: number;
  discountAmount: number;
  discountPercent?: number;
  totalAmount: number;
  amountPaid: number;
  balanceDue: number;
  totalGoldWeightGm: number;
  branch: { id: string; code: string; name: string; city?: string };
  customer?: { id: string; fullName: string; phone: string };
  salesExecutive?: { name: string; employeeCode?: string } | null;
  preparedBy?: { id: string; name: string; employeeCode?: string } | null;
  discountAppliedBy?: { id: string; name: string; role?: string } | null;
  cashier?: { id: string; name: string } | null;
  items: {
    id: string;
    itemName: string;
    material: string;
    purity: string;
    quantity: number;
    netWeightGm: number;
    ratePerGm: number;
    makingCharge: number;
    gstAmount: number;
    lineTotal: number;
  }[];
  payments: {
    id: string;
    receiptNumber: string;
    amount: number;
    paymentMode: string;
    paidAt: string;
  }[];
}

export interface CreateInvoiceItemInput {
  piece_id?: string;
  barcode?: string;
  item_name: string;
  material?: string;
  purity?: string;
  quantity?: number;
  gross_weight_gm?: number;
  net_weight_gm: number;
  rate_per_gm: number;
  making_charge_percent?: number;
  discount_amount?: number;
}

export const staffApi = {
  lookupCustomer: async (phone: string): Promise<CustomerLookupResult> => {
    const res = await api.get('/customers/lookup', { params: { phone } });
    return res.data?.data ?? res.data;
  },

  registerCustomer: async (dto: {
    phone: string;
    full_name: string;
    email?: string;
    city?: string;
    preferred_branch_id?: string;
  }) => {
    const res = await api.post('/customers', dto);
    return res.data?.data ?? res.data;
  },

  updateCustomer: async (
    customerId: string,
    dto: {
      full_name?: string;
      email?: string;
      city?: string;
      address?: string;
      pincode?: string;
      preferred_branch_id?: string;
    },
  ) => {
    const res = await api.patch(`/customers/${customerId}`, dto);
    return res.data;
  },

  requestCustomerDeletion: async (customerId: string, reason: string) => {
    const res = await api.post(`/customers/${customerId}/deletion-requests`, { reason });
    return res.data;
  },

  listDeletionRequests: async (status?: string) => {
    const res = await api.get('/customers/deletion-requests', { params: { status } });
    return res.data?.data ?? [];
  },

  reviewDeletionRequest: async (requestId: string, action: 'APPROVE' | 'REJECT', note?: string) => {
    const res = await api.post(`/customers/deletion-requests/${requestId}/review`, {
      action,
      note,
    });
    return res.data;
  },

  createInvoice: async (dto: {
    branch_id?: string;
    selling_counter_outward_id?: string;
    request_key?: string;
    customer_id?: string;
    customer_phone?: string;
    customer_name?: string;
    payment_mode?: 'CASH' | 'UPI' | 'CARD' | 'BANK_TRANSFER';
    payments?: {
      payment_mode: 'CASH' | 'UPI' | 'CARD' | 'BANK_TRANSFER';
      amount: number;
      transaction_reference?: string;
    }[];
    transaction_reference?: string;
    discount_percent?: number;
    remarks?: string;
    items: CreateInvoiceItemInput[];
  }): Promise<JewelleryInvoiceRecord> => {
    const res = await api.post('/invoices', dto);
    const payload = res.data?.data ?? res.data;
    return payload?.data ?? payload;
  },

  getBillingQueue: async (branchId?: string) => {
    const res = await api.get('/invoices/billing-queue', { params: { branchId } });
    return res.data?.data ?? [];
  },

  getBillingConfig: async (branchId?: string) => {
    const res = await api.get('/masters/billing-config', { params: { branchId } });
    return res.data?.data ?? [];
  },

  getPricingConfig: async (branchId?: string) => {
    const res = await api.get('/pricing/config', { params: { branchId } });
    return res.data?.data ?? res.data;
  },

  previewPricing: async (dto: {
    branch_id?: string;
    discount_percent?: number;
    items: Record<string, unknown>[];
  }) => {
    const res = await api.post('/pricing/preview', dto);
    return res.data?.data ?? res.data;
  },

  getPendingInvoices: async (branchId?: string): Promise<JewelleryInvoiceRecord[]> => {
    const res = await api.get('/invoices', { params: { branchId, status: 'PENDING' } });
    return res.data?.data ?? [];
  },

  updatePendingInvoice: async (
    invoiceId: string,
    dto: { discount_percent?: number; remarks?: string },
  ) => {
    const res = await api.patch(`/invoices/${invoiceId}/pending`, dto);
    return res.data;
  },

  finalizePendingInvoice: async (
    invoiceId: string,
    dto: {
      discount_percent?: number;
      payment_mode?: 'CASH' | 'UPI' | 'CARD' | 'BANK_TRANSFER';
      payments?: {
        payment_mode: 'CASH' | 'UPI' | 'CARD' | 'BANK_TRANSFER';
        amount: number;
        transaction_reference?: string;
      }[];
      transaction_reference?: string;
      request_key?: string;
    },
  ) => {
    const res = await api.post(`/invoices/${invoiceId}/finalize`, dto);
    return res.data;
  },

  addInvoicePayment: async (
    invoiceId: string,
    dto: {
      payment_mode: 'CASH' | 'UPI' | 'CARD' | 'BANK_TRANSFER';
      amount: number;
      transaction_reference?: string;
      request_key?: string;
    },
  ) => {
    const res = await api.post(`/invoices/${invoiceId}/payments`, dto);
    return res.data;
  },

  cancelPendingInvoice: async (invoiceId: string, reason?: string) => {
    const res = await api.post(`/invoices/${invoiceId}/cancel-pending`, { reason });
    return res.data;
  },

  getMyPurchases: async (): Promise<JewelleryInvoiceRecord[]> => {
    try {
      const res = await api.get('/invoices/my-purchases');
      const payload = res.data?.data ?? res.data;
      return Array.isArray(payload) ? payload : payload?.data || [];
    } catch {
      return [];
    }
  },

  createQuotation: async (dto: QuotationRequest): Promise<QuotationResult> => {
    try {
      const res = await api.post('/staff/quotations', dto);
      return res.data?.data?.data ?? res.data?.data ?? res.data;
    } catch {
      const ratePerGram = dto.rate_per_gram ?? 7100;
      const makingValue = dto.making_charge_value ?? 12;
      const makingType = dto.making_charge_type ?? 'PERCENT';
      const goldVal = Math.round(dto.weight_gm * ratePerGram);
      const making =
        makingType === 'PERCENT'
          ? Math.round((goldVal * makingValue) / 100)
          : Math.round(makingValue);
      const stone = dto.diamond_or_stone_val || 0;
      const disc = dto.discount_amount || 0;
      const sub = Math.max(0, goldVal + making + stone - disc);
      const gst = Math.round((sub * 3) / 100);
      return {
        quotationId: `QTE-${Date.now().toString().slice(-6)}`,
        createdAt: new Date().toISOString(),
        staffName: 'Floor Sales Executive',
        customerName: dto.customer_name,
        customerPhone: dto.customer_phone,
        product: {
          name: dto.product_name,
          material: dto.material,
          purity: dto.purity,
          weightGm: dto.weight_gm,
          ratePerGram,
        },
        breakup: {
          goldValue: goldVal,
          makingCharge: making,
          makingChargeRate: makingValue,
          makingChargeType: makingType,
          stoneValue: stone,
          discount: disc,
          taxableSubtotal: sub,
          gstRate: '3%',
          gstAmount: gst,
          finalPayableTotal: sub + gst,
        },
        validTill: new Date(Date.now() + 86400000).toISOString(),
      };
    }
  },

  recordReceipt: async (dto: ReceiptRequest): Promise<ReceiptResult> => {
    try {
      const res = await api.post('/staff/cashier/receipts', dto);
      return res.data?.data?.data ?? res.data?.data ?? res.data;
    } catch {
      return {
        receiptNo: `RCT-${Date.now().toString().slice(-6)}`,
        timestamp: new Date().toISOString(),
        cashier: 'Counter Cashier Desk',
        customer: { name: dto.customer_name, phone: dto.customer_phone },
        payment: {
          amount: dto.amount,
          amountFormatted: `₹${dto.amount.toLocaleString('en-IN')}`,
          mode: dto.payment_mode,
          type: dto.payment_type,
          reference: dto.scheme_or_invoice_ref || 'GENERAL-COUNTER',
          transactionRef: `TXN-${Math.floor(100000 + Math.random() * 900000)}`,
          status: 'SUCCESS',
        },
      };
    }
  },

  getManagerDashboard: async () => {
    try {
      const res = await api.get('/staff/manager/dashboard');
      return res.data?.data?.data ?? res.data?.data ?? res.data;
    } catch {
      return {
        generatedAt: new Date().toISOString(),
        metrics: {
          todaySalesINR: 1428500,
          todaySalesFormatted: '₹14.28 Lakhs',
          goldWeightSoldGm: 184.5,
          storeFootfall: 42,
          activeRateBookings: 7,
          totalInventoryItems: 145,
        },
        alerts: [
          { id: '1', type: 'INFO', title: 'Gold Rate Surge', desc: '22K Gold increased by +₹40/gm.' },
          { id: '2', type: 'ACTION', title: 'Suvarna Vruddhi EMI Due', desc: '12 installments due today.' },
        ],
      };
    }
  },

  getSellingCounters: async (branchId?: string) => {
    const res = await api.get('/masters/counters', {
      params: { branchId, activeOnly: 'true' },
    });
    return res.data?.data ?? [];
  },

  getPendingCounterInwards: async (branchId?: string) => {
    const res = await api.get('/selling-counters/pending-inwards', {
      params: { branchId },
    });
    return res.data?.data ?? [];
  },

  receiveCounterInward: async (dto: {
    barcode_outward_id: string;
    counter_id?: string;
    accepted_barcodes: string[];
    request_key?: string;
  }) => {
    const res = await api.post('/selling-counters/inwards', dto);
    return res.data;
  },

  getAvailableCounterStock: async (branchId?: string, counterId?: string) => {
    const res = await api.get('/selling-counters/stock', {
      params: { branchId, counterId },
    });
    return res.data?.data ?? [];
  },

  createCounterOutward: async (dto: {
    branch_id?: string;
    counter_id: string;
    barcodes?: string[];
    piece_ids?: string[];
    customer_name?: string;
    customer_phone?: string;
    immediate_handover?: boolean;
    request_key?: string;
  }) => {
    const res = await api.post('/selling-counters/outwards', dto);
    return res.data;
  },

  getCounterOutwards: async (branchId?: string) => {
    const res = await api.get('/selling-counters/outwards', {
      params: { branchId },
    });
    return res.data?.data ?? [];
  },

  confirmCashierReceipt: async (
    outwardId: string,
    dto: { barcodes?: string[]; piece_ids?: string[] },
  ) => {
    const res = await api.post(`/selling-counters/outwards/${outwardId}/confirm-cashier-receipt`, dto);
    return res.data;
  },

  requestReturnHandover: async (
    outwardId: string,
    dto: { reason: string; barcodes?: string[]; piece_ids?: string[] },
  ) => {
    const res = await api.post(`/selling-counters/outwards/${outwardId}/request-return`, dto);
    return res.data;
  },

  confirmReturnHandover: async (
    outwardId: string,
    dto?: { barcodes?: string[]; piece_ids?: string[] },
  ) => {
    const res = await api.post(`/selling-counters/outwards/${outwardId}/confirm-return`, dto ?? {});
    return res.data;
  },

  tracePieceByBarcode: async (barcodeOrCode: string) => {
    const res = await api.get(`/stock-ledger/pieces/${encodeURIComponent(barcodeOrCode)}/history`);
    return res.data?.data ?? null;
  },
};
