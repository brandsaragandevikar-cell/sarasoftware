import React, { useState, useEffect, useCallback, useRef } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  TextInput,
  Modal,
  Alert,
  ActivityIndicator,
} from 'react-native';
import { Colors, FontFamily } from '../../theme/colors';
import { Header } from '../../components/Header';
import { useAuthStore } from '../../store/useAuthStore';
import { staffApi, QuotationResult } from '../../services/staffApi';
import { schemesApi, BranchItem, SchemeSummary } from '../../services/schemesApi';
import { useRouter, useFocusEffect } from 'expo-router';
import {
  formatIndianPhone,
  INDIAN_MOBILE_ERROR,
  isValidIndianMobile,
  normalizeIndianPhone,
} from '../../utils/phone';
import {
  Briefcase,
  Calculator,
  Receipt,
  QrCode,
  CheckCircle2,
  X,
  LogOut,
  Sparkles,
  Coins,
  UserCheck,
  Search,
  Calendar,
  ChevronRight,
  ShieldCheck,
} from 'lucide-react-native';
import { purityLabel } from '../../utils/purityLabel';

const makeIdempotencyKey = (prefix: string): string => `${prefix}-${Date.now()}`;

/** A typed number, or undefined when the field is empty. */
const typedNumber = (value: string): number | undefined => {
  const n = parseFloat(value);
  return Number.isFinite(n) && n >= 0 ? n : undefined;
};

export default function StaffHubScreen() {
  const router = useRouter();
  const { user, logout, refreshStaffProfile } = useAuthStore();
  const role = user?.role || 'SALES_EXECUTIVE';
  const isSalesExec = role === 'SALES_EXECUTIVE';
  const canChangePrice = ['SUPER_ADMIN', 'ADMIN', 'SUPERVISOR', 'MANAGER'].includes(role);
  const hasSpecialDayBilling =
    isSalesExec && Boolean(user?.specialPermissions?.includes('SPECIAL_DAY_BILLING'));

  // Navigation tab for Managers/Admins
  const [activeTab, setActiveTab] = useState<'SALES' | 'CASHIER' | 'MANAGER'>(
    role === 'CASHIER' ? 'CASHIER' : role === 'MANAGER' || role === 'ADMIN' || role === 'SUPER_ADMIN' ? 'MANAGER' : 'SALES'
  );

  // Sub-modes
  const [salesSubTab, setSalesSubTab] = useState<'SCHEME' | 'COUNTER' | 'BILL' | 'QUOTE'>('SCHEME');
  const [cashierSubTab, setCashierSubTab] = useState<'SCHEME_PAY' | 'PENDING_BILLS' | 'TODAY_RECEIPTS' | 'BILL'>('SCHEME_PAY');

  // Counter & Barcode Scan State (Assigned Branch/Counter)
  const [countersList, setCountersList] = useState<any[]>([]);
  const [selectedCounterId, setSelectedCounterId] = useState('');
  const [pendingTransfers, setPendingTransfers] = useState<any[]>([]);
  const [counterStock, setCounterStock] = useState<any[]>([]);
  const [counterOutwards, setCounterOutwards] = useState<any[]>([]);
  const [mobileImmediateHandover, setMobileImmediateHandover] = useState(true);
  const [selectedOutwardPieceIds, setSelectedOutwardPieceIds] = useState<string[]>([]);
  const [counterBarcodeInput, setCounterBarcodeInput] = useState('');
  const [tracedPieceInfo, setTracedPieceInfo] = useState<any | null>(null);
  const [counterLoading, setCounterLoading] = useState(false);

  // Shared data
  const [branches, setBranches] = useState<BranchItem[]>([]);

  // Customer Lookup & Quick Register State
  const [salesCustName, setSalesCustName] = useState('');
  const [salesCustPhone, setSalesCustPhone] = useState('');
  const [lookupBanner, setLookupBanner] = useState<string | null>(null);
  const [lookingUpCust, setLookingUpCust] = useState(false);
  const [lookedUpCustomer, setLookedUpCustomer] = useState<{
    id: string;
    fullName: string;
    phone: string;
    city?: string | null;
  } | null>(null);
  const [custEditCity, setCustEditCity] = useState('');
  const [custDeleteReason, setCustDeleteReason] = useState('');
  const [registeringCustOnly, setRegisteringCustOnly] = useState(false);
  const [salesBranchId, setSalesBranchId] = useState('');
  const [salesEmiAmount, setSalesEmiAmount] = useState<number>(1000);
  const [salesOpeningLoading, setSalesOpeningLoading] = useState(false);
  const [createdSchemeModal, setCreatedSchemeModal] = useState<any | null>(null);

  // Jewellery Bill Creation State
  const [billOutwards, setBillOutwards] = useState<any[]>([]);
  const [selectedBillOutwardId, setSelectedBillOutwardId] = useState('');
  const [billCustPhone, setBillCustPhone] = useState('');
  const [billCustName, setBillCustName] = useState('');
  const [billItemName, setBillItemName] = useState('22K Gold Jewellery');
  const [billPurity, setBillPurity] = useState('22K');
  const [billWeightGm, setBillWeightGm] = useState('10');
  const [billRatePerGm, setBillRatePerGm] = useState('');
  // Empty = the server uses today's rate and the pricing rules
  const [billMakingPct, setBillMakingPct] = useState('');
  const [billChangeReason, setBillChangeReason] = useState('');
  const [billPayMode, setBillPayMode] = useState<'UPI' | 'CASH' | 'CARD' | 'BANK_TRANSFER'>('UPI');
  const [billSplitEnabled, setBillSplitEnabled] = useState(false);
  const [billCashAmount, setBillCashAmount] = useState('');
  const [billSecondMode, setBillSecondMode] = useState<'UPI' | 'CARD' | 'BANK_TRANSFER'>('UPI');
  const [billSecondAmount, setBillSecondAmount] = useState('');
  const [billCreating, setBillCreating] = useState(false);

  // Sales Executive Quote State
  const [custName, setCustName] = useState('Ramesh Patel');
  const [custPhone, setCustPhone] = useState('+91 98980 45120');
  // A product code replaces name, weight, rate and making
  const [quoteSku, setQuoteSku] = useState('');
  const [productName, setProductName] = useState('Royal Antique 22K Gold Necklace');
  const [weightGm, setWeightGm] = useState('14.85');
  const [goldRate, setGoldRate] = useState('');
  const [makingPct, setMakingPct] = useState('');
  const [discount, setDiscount] = useState('500');
  const [quotationModal, setQuotationModal] = useState<QuotationResult | null>(null);
  const [quoteLoading, setQuoteLoading] = useState(false);

  // Cashier Scheme Payment State
  const [schemeSearchQuery, setSchemeSearchQuery] = useState('');
  const [searchingSchemes, setSearchingSchemes] = useState(false);
  const [searchedSchemes, setSearchedSchemes] = useState<SchemeSummary[]>([]);
  const [selectedScheme, setSelectedScheme] = useState<SchemeSummary | null>(null);
  const [payAmount, setPayAmount] = useState('1000');
  const [payMode, setPayMode] = useState<'CASH' | 'UPI' | 'CARD' | 'BANK_TRANSFER'>('CASH');
  const [payTxnRef, setPayTxnRef] = useState('');
  const [payRemarks, setPayRemarks] = useState('');
  const [recordingPayment, setRecordingPayment] = useState(false);
  const [schemeReceiptModal, setSchemeReceiptModal] = useState<any | null>(null);

  // Cashier Today's History & Pending Queue State
  const [cashierHistory, setCashierHistory] = useState<any[]>([]);
  const [historyTotal, setHistoryTotal] = useState(0);
  const [historyOnlyMine, setHistoryOnlyMine] = useState(true);
  const [loadingHistory, setLoadingHistory] = useState(false);
  const [pendingInvoicesList, setPendingInvoicesList] = useState<any[]>([]);
  const [cashierBillingOutwards, setCashierBillingOutwards] = useState<any[]>([]);
  const [deletionRequestsList, setDeletionRequestsList] = useState<any[]>([]);
  const [cashierMaxDiscountPct, setCashierMaxDiscountPct] = useState<number>(5);
  const [pendingDiscountInputs, setPendingDiscountInputs] = useState<Record<string, string>>({});
  const [pendingPayModes, setPendingPayModes] = useState<
    Record<string, 'CASH' | 'UPI' | 'CARD' | 'BANK_TRANSFER'>
  >({});
  const [pendingSplitEnabled, setPendingSplitEnabled] = useState<Record<string, boolean>>({});
  const [pendingCashSplits, setPendingCashSplits] = useState<Record<string, string>>({});
  const [pendingSecondModes, setPendingSecondModes] = useState<
    Record<string, 'UPI' | 'CARD' | 'BANK_TRANSFER'>
  >({});
  const [loadingPendingQueue, setLoadingPendingQueue] = useState(false);

  // Manager Reports State
  const [managerReports, setManagerReports] = useState<any | null>(null);
  const [loadingReports, setLoadingReports] = useState(false);
  const [selectedReportBranch, setSelectedReportBranch] = useState<string>('');

  const hasLoadedBranchesRef = useRef(false);

  const loadBranches = useCallback(async () => {
    const allList = await schemesApi.getBranches();
    const isGlobal = role === 'SUPER_ADMIN' || role === 'ADMIN';
    const assignedIds = new Set((user?.assignedBranches || []).map((b) => b.branchId));
    const scopedList =
      !isGlobal && assignedIds.size > 0
        ? allList.filter((b) => assignedIds.has(b.id))
        : allList;

    setBranches(scopedList);
    hasLoadedBranchesRef.current = true;
    if (scopedList.length > 0) {
      setSalesBranchId((prev) =>
        prev && scopedList.some((b) => b.id === prev) ? prev : scopedList[0].id
      );
      if (!isGlobal) {
        setSelectedReportBranch((prev) =>
          prev && scopedList.some((b) => b.id === prev) ? prev : scopedList[0].id
        );
      }
    }
  }, [role, user?.assignedBranches]);

  const loadBillOutwards = useCallback(async () => {
    if (!salesBranchId) return;
    try {
      const queue = await staffApi.getBillingQueue(salesBranchId);
      setBillOutwards(Array.isArray(queue) ? queue : []);
    } catch {
      setBillOutwards([]);
    }
  }, [salesBranchId]);

  const loadCashierPendingQueue = useCallback(async () => {
    setLoadingPendingQueue(true);
    try {
      const [pend, delReqs, cfgs, queue] = await Promise.all([
        staffApi.getPendingInvoices(salesBranchId || undefined).catch(() => []),
        staffApi.listDeletionRequests('PENDING').catch(() => []),
        staffApi.getBillingConfig(salesBranchId || undefined).catch(() => []),
        staffApi.getBillingQueue(salesBranchId || undefined).catch(() => []),
      ]);
      setPendingInvoicesList(Array.isArray(pend) ? pend : []);
      setDeletionRequestsList(Array.isArray(delReqs) ? delReqs : []);
      setCashierBillingOutwards(Array.isArray(queue) ? queue : []);
      if (Array.isArray(cfgs) && cfgs.length > 0) {
        const activeCfg = cfgs.find((c: any) => c.branch_id === salesBranchId) || cfgs[0];
        if (activeCfg?.cashier_max_discount_pct !== undefined) {
          setCashierMaxDiscountPct(activeCfg.cashier_max_discount_pct);
        }
      }
    } finally {
      setLoadingPendingQueue(false);
    }
  }, [salesBranchId]);

  const loadCashierHistory = useCallback(async () => {
    setLoadingHistory(true);
    try {
      const res = await schemesApi.getCashierHistory({
        onlyMine: historyOnlyMine,
        date: new Date().toISOString().slice(0, 10),
      });
      setCashierHistory(res.data || []);
      setHistoryTotal(res.totalCollectedAmount || 0);
    } finally {
      setLoadingHistory(false);
    }
  }, [historyOnlyMine]);

  const loadManagerReports = useCallback(async () => {
    setLoadingReports(true);
    try {
      const data = await schemesApi.getManagerReports({
        branchId: selectedReportBranch || undefined,
      });
      setManagerReports(data);
    } finally {
      setLoadingReports(false);
    }
  }, [selectedReportBranch]);

  useFocusEffect(
    useCallback(() => {
      void loadBranches();
      void refreshStaffProfile();
    }, [loadBranches, refreshStaffProfile])
  );

  useEffect(() => {
    let active = true;
    staffApi
      .getPricingConfig(salesBranchId || undefined)
      .then((cfg) => {
        if (!active || !cfg) return;
        if (cfg.billingConfig) {
          if (cfg.billingConfig.cashier_max_discount_pct !== undefined) {
            setCashierMaxDiscountPct(cfg.billingConfig.cashier_max_discount_pct);
          }
        }
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, [salesBranchId]);

  const loadCounterData = useCallback(async () => {
    if (!salesBranchId) return;
    setCounterLoading(true);
    try {
      const [ctrs, pend, stk, outs] = await Promise.all([
        staffApi.getSellingCounters(salesBranchId).catch(() => []),
        staffApi.getPendingCounterInwards(salesBranchId).catch(() => []),
        staffApi.getAvailableCounterStock(salesBranchId, selectedCounterId || undefined).catch(() => []),
        staffApi.getCounterOutwards(salesBranchId).catch(() => []),
      ]);
      setCountersList(ctrs);
      if (ctrs.length > 0 && !ctrs.some((c: any) => c.id === selectedCounterId)) {
        setSelectedCounterId(ctrs[0].id);
      }
      setPendingTransfers(pend);
      setCounterStock(stk);
      setCounterOutwards(outs);
    } finally {
      setCounterLoading(false);
    }
  }, [salesBranchId, selectedCounterId]);

  useEffect(() => {
    let active = true;
    const syncActiveTab = async () => {
      await Promise.resolve();
      if (!active) return;
      if (activeTab === 'CASHIER' && cashierSubTab === 'TODAY_RECEIPTS') {
        await loadCashierHistory();
      } else if (activeTab === 'CASHIER' && cashierSubTab === 'PENDING_BILLS') {
        await loadCashierPendingQueue();
      } else if (activeTab === 'MANAGER') {
        await loadManagerReports();
      } else if (activeTab === 'SALES' && salesSubTab === 'COUNTER') {
        await loadCounterData();
      } else if (activeTab === 'SALES' && salesSubTab === 'BILL') {
        await loadBillOutwards();
      }
    };
    void syncActiveTab();
    return () => {
      active = false;
    };
  }, [
    activeTab,
    cashierSubTab,
    salesSubTab,
    loadCashierHistory,
    loadManagerReports,
    loadCounterData,
    loadCashierPendingQueue,
    loadBillOutwards,
  ]);

  const handleLookupCustomer = async () => {
    if (!salesCustPhone.trim()) {
      Alert.alert('Mobile Required', 'Enter customer mobile number to search.');
      return;
    }
    setLookingUpCust(true);
    setLookupBanner(null);
    setLookedUpCustomer(null);
    try {
      const res = await staffApi.lookupCustomer(salesCustPhone.trim());
      if (res.found && res.data) {
        setSalesCustName(res.data.fullName || '');
        setCustEditCity(res.data.city || '');
        setLookedUpCustomer({
          id: res.data.id,
          fullName: res.data.fullName,
          phone: res.data.phone,
          city: res.data.city,
        });
        setLookupBanner(
          `Existing customer found (${res.data.registrationSource === 'SELF_APP' ? 'Mobile App' : 'Store'}): ${res.data.fullName} • ${res.data.schemesCount} schemes, ${res.data.invoicesCount} bills`,
        );
      } else {
        setLookupBanner('New customer — enter Full Name to register instantly.');
      }
    } catch {
      Alert.alert('Lookup Failed', 'Could not reach backend to look up customer.');
    } finally {
      setLookingUpCust(false);
    }
  };

  const handleUpdateLookedUpCustomer = async () => {
    if (!lookedUpCustomer) return;
    if (!salesCustName.trim()) {
      Alert.alert('Required Field', 'Customer Full Name cannot be empty.');
      return;
    }
    setRegisteringCustOnly(true);
    try {
      const res = await staffApi.updateCustomer(lookedUpCustomer.id, {
        full_name: salesCustName.trim(),
        city: custEditCity.trim() || undefined,
      });
      Alert.alert('Customer Updated', res.message || 'Customer details updated.');
      setLookedUpCustomer({ ...lookedUpCustomer, fullName: salesCustName.trim(), city: custEditCity.trim() });
    } catch (err: any) {
      Alert.alert('Update Blocked', err?.response?.data?.message || err?.message || 'Update failed.');
    } finally {
      setRegisteringCustOnly(false);
    }
  };

  const handleRequestCustomerDeletionMobile = async () => {
    if (!lookedUpCustomer) return;
    const reason = custDeleteReason.trim();
    if (!reason) {
      Alert.alert('Reason Required', 'Enter a reason before requesting customer deletion.');
      return;
    }
    try {
      const res = await staffApi.requestCustomerDeletion(lookedUpCustomer.id, reason);
      Alert.alert('Deletion Request Sent', res.message || 'Cashier will review this request.');
      setCustDeleteReason('');
    } catch (err: any) {
      Alert.alert('Request Failed', err?.response?.data?.message || err?.message || 'Could not submit request.');
    }
  };

  const handleRegisterCustomerOnly = async () => {
    if (!salesCustPhone.trim() || !salesCustName.trim()) {
      Alert.alert('Required Fields', 'Please enter both Customer Mobile Number and Full Name.');
      return;
    }
    if (!isValidIndianMobile(salesCustPhone)) {
      Alert.alert('Invalid Number', INDIAN_MOBILE_ERROR);
      return;
    }
    setRegisteringCustOnly(true);
    try {
      const res = await staffApi.registerCustomer({
        phone: normalizeIndianPhone(salesCustPhone),
        full_name: salesCustName.trim(),
        preferred_branch_id: salesBranchId || undefined,
      });
      Alert.alert(
        res.alreadyExists ? 'Existing Customer Linked' : 'Customer Registered',
        res.message || `Customer ${res.data?.fullName} saved.`,
      );
      setLookupBanner(`Linked patron: ${res.data?.fullName} (${formatIndianPhone(res.data?.phone)})`);
    } catch (err: any) {
      Alert.alert('Error', err?.response?.data?.message || err?.message || 'Could not register customer.');
    } finally {
      setRegisteringCustOnly(false);
    }
  };

  const handleCreateJewelleryBill = async () => {
    if (isSalesExec && !hasSpecialDayBilling) {
      Alert.alert('Permission OFF', 'Special-Day Billing is currently OFF. Contact Super Admin.');
      return;
    }

    if (isSalesExec) {
      const selectedOutward = billOutwards.find((o) => o.id === selectedBillOutwardId);
      if (!selectedOutward) {
        Alert.alert('Select Outward', 'Please select a Selling Counter Outward voucher first.');
        return;
      }
      const openUnreserved = (selectedOutward.items || []).filter(
        (i: any) =>
          (i.item_status === 'WITH_CASHIER' || i.item_status === 'AWAITING_CASHIER_RECEIPT') &&
          !i.piece?.pending_invoice_id,
      );
      if (openUnreserved.length === 0) {
        Alert.alert('No Pieces Available', 'All pieces on this outward are already reserved or billed.');
        return;
      }
      const effectivePhone = billCustPhone.trim() || selectedOutward.customer_phone || '';
      if (!effectivePhone || !isValidIndianMobile(effectivePhone)) {
        Alert.alert('Invalid Number', INDIAN_MOBILE_ERROR);
        return;
      }

      setBillCreating(true);
      try {
        const inv = await staffApi.createInvoice({
          branch_id: selectedOutward.branch_id || salesBranchId || undefined,
          selling_counter_outward_id: selectedOutward.id,
          request_key: makeIdempotencyKey(`mob-pend-${selectedOutward.id}`),
          customer_phone: normalizeIndianPhone(effectivePhone),
          customer_name: billCustName.trim() || selectedOutward.customer_name || undefined,
          items: openUnreserved.map((oi: any) => ({
            piece_id: oi.piece.id,
            barcode: oi.piece.barcode || undefined,
            item_name: oi.piece.item_name,
            material: oi.piece.material,
            purity: oi.piece.purity,
            quantity: 1,
            gross_weight_gm: oi.piece.gross_weight_gm,
            net_weight_gm: oi.piece.actual_net_weight_gm ?? oi.piece.net_gold_weight_gm,
          })),
        });
        Alert.alert(
          'Pending Invoice Submitted',
          `Pending Bill ${inv.invoiceNumber} (₹${inv.totalAmount.toLocaleString('en-IN')}) submitted for Cashier review & payment.`,
        );
        setSelectedBillOutwardId('');
        setBillCustPhone('');
        setBillCustName('');
        await loadBillOutwards();
      } catch (err: any) {
        Alert.alert('Submission Error', err?.response?.data?.message || err?.message || 'Failed to submit pending invoice.');
      } finally {
        setBillCreating(false);
      }
      return;
    }

    if (!billCustPhone.trim() || !billItemName.trim()) {
      Alert.alert('Required Fields', 'Enter customer mobile and jewellery item name.');
      return;
    }
    if (!isValidIndianMobile(billCustPhone)) {
      Alert.alert('Invalid Number', INDIAN_MOBILE_ERROR);
      return;
    }
    const wt = parseFloat(billWeightGm) || 0;
    if (wt <= 0) {
      Alert.alert('Validation Error', 'Enter a valid net weight.');
      return;
    }

    let directPaymentsPayload:
      | { payment_mode: 'CASH' | 'UPI' | 'CARD' | 'BANK_TRANSFER'; amount: number }[]
      | undefined;
    if (billSplitEnabled) {
      const cashAmt = parseFloat(billCashAmount) || 0;
      const secAmt = parseFloat(billSecondAmount) || 0;
      if (cashAmt <= 0 || secAmt <= 0) {
        Alert.alert('Split Payment Error', 'Enter positive Cash and Online/Card amounts.');
        return;
      }
      directPaymentsPayload = [
        { payment_mode: 'CASH', amount: cashAmt },
        { payment_mode: billSecondMode, amount: secAmt },
      ];
    }

    setBillCreating(true);
    try {
      const inv = await staffApi.createInvoice({
        branch_id: salesBranchId || undefined,
        customer_phone: normalizeIndianPhone(billCustPhone),
        customer_name: billCustName.trim() || undefined,
        ...(directPaymentsPayload ? { payments: directPaymentsPayload } : { payment_mode: billPayMode }),
        request_key: makeIdempotencyKey('mob-dir'),
        items: [
          {
            item_name: billItemName.trim(),
            material: 'GOLD',
            purity: billPurity.trim() || '22K',
            quantity: 1,
            net_weight_gm: wt,
            rate_per_gm: typedNumber(billRatePerGm),
            making_charge_percent: typedNumber(billMakingPct),
            override_reason: billChangeReason.trim() || undefined,
          },
        ],
      });
      Alert.alert(
        'Jewellery Bill Created',
        `Invoice ${inv.invoiceNumber} saved for ₹${inv.totalAmount.toLocaleString('en-IN')} at ${inv.branch.name}.`,
      );
      setBillCustPhone('');
      setBillCustName('');
      setBillCashAmount('');
      setBillSecondAmount('');
      setBillSplitEnabled(false);
    } catch (err: any) {
      Alert.alert('Billing Error', err?.response?.data?.message || err?.message || 'Failed to create invoice.');
    } finally {
      setBillCreating(false);
    }
  };

  const handleMobileApplyPendingDiscount = async (invoiceId: string) => {
    const raw = (pendingDiscountInputs[invoiceId] || '').trim();
    const pct = parseFloat(raw);
    if (Number.isNaN(pct) || pct < 0 || pct > 100) {
      Alert.alert('Invalid Discount', 'Enter a valid discount percentage (0 - 100).');
      return;
    }
    try {
      const res = await staffApi.updatePendingInvoice(invoiceId, { discount_percent: pct });
      Alert.alert('Discount Saved', res.message || 'Pending invoice updated.');
      await loadCashierPendingQueue();
    } catch (err: any) {
      Alert.alert('Discount Error', err?.response?.data?.message || err?.message || 'Could not apply discount.');
    }
  };

  const handleMobileFinalizePending = async (inv: any) => {
    const rawDisc = (pendingDiscountInputs[inv.id] || '').trim();
    const parsedDisc = rawDisc !== '' ? parseFloat(rawDisc) : undefined;
    const isSplit = Boolean(pendingSplitEnabled[inv.id]);
    const total = Number(inv.totalAmount || 0);

    try {
      if (isSplit) {
        const cashAmt = parseFloat(pendingCashSplits[inv.id] || '0');
        const remAmt = Math.round((total - cashAmt) * 100) / 100;
        if (Number.isNaN(cashAmt) || cashAmt <= 0 || remAmt <= 0) {
          Alert.alert(
            'Split Amount Invalid',
            `Enter Cash amount strictly between ₹1 and ₹${Math.max(1, total - 1).toLocaleString('en-IN')}.`,
          );
          return;
        }
        const secondMode = pendingSecondModes[inv.id] || 'UPI';
        const res = await staffApi.finalizePendingInvoice(inv.id, {
          discount_percent: parsedDisc,
          payments: [
            { payment_mode: 'CASH', amount: cashAmt },
            { payment_mode: secondMode, amount: remAmt },
          ],
          request_key: makeIdempotencyKey(`mob-fin-${inv.id}`),
        });
        Alert.alert(
          'Split Payment Finalized',
          res.message || `${inv.invoiceNumber} finalized (₹${cashAmt} CASH + ₹${remAmt} ${secondMode}).`,
        );
      } else {
        const mode = pendingPayModes[inv.id] || 'CASH';
        const res = await staffApi.finalizePendingInvoice(inv.id, {
          discount_percent: parsedDisc,
          payment_mode: mode,
          request_key: makeIdempotencyKey(`mob-fin-${inv.id}`),
        });
        Alert.alert('Invoice Finalized', res.message || `${inv.invoiceNumber} finalized.`);
      }
      await loadCashierPendingQueue();
    } catch (err: any) {
      Alert.alert('Finalize Failed', err?.response?.data?.message || err?.message || 'Failed to finalize.');
    }
  };

  const handleMobileCancelPending = async (inv: any) => {
    try {
      const res = await staffApi.cancelPendingInvoice(inv.id, 'Cancelled from Cashier Mobile');
      Alert.alert('Pending Cancelled', res.message || 'Reservations released.');
      await loadCashierPendingQueue();
    } catch (err: any) {
      Alert.alert('Cancel Failed', err?.response?.data?.message || err?.message || 'Cancel failed.');
    }
  };

  const handleMobileReviewDeletion = async (reqId: string, action: 'APPROVE' | 'REJECT') => {
    try {
      const res = await staffApi.reviewDeletionRequest(reqId, action);
      Alert.alert(action === 'APPROVE' ? 'Customer Deleted' : 'Request Rejected', res.message);
      await loadCashierPendingQueue();
    } catch (err: any) {
      Alert.alert('Review Error', err?.response?.data?.message || err?.message || 'Review failed.');
    }
  };

  const handleSalesOpenScheme = async () => {
    if (!salesCustPhone.trim()) {
      Alert.alert('Validation Error', 'Please enter customer mobile number');
      return;
    }
    if (!isValidIndianMobile(salesCustPhone)) {
      Alert.alert('Invalid Number', INDIAN_MOBILE_ERROR);
      return;
    }
    if (!salesBranchId) {
      Alert.alert('Validation Error', 'Please select a branch');
      return;
    }
    if (!salesEmiAmount || salesEmiAmount < 1000 || salesEmiAmount % 1000 !== 0) {
      Alert.alert('Validation Error', 'Monthly installment must be at least ₹1,000 and a multiple of ₹1,000');
      return;
    }

    setSalesOpeningLoading(true);
    try {
      const res = await schemesApi.salesOpenScheme({
        branch_id: salesBranchId,
        monthly_installment: salesEmiAmount,
        customer_phone: normalizeIndianPhone(salesCustPhone),
        customer_name: salesCustName.trim() || 'Walk-in Patron',
      });
      setSalesOpeningLoading(false);
      setCreatedSchemeModal(res.data);
      setSalesCustName('');
      setSalesCustPhone('');
    } catch (err: any) {
      setSalesOpeningLoading(false);
      const msg = err.response?.data?.message || err.message || 'Failed to open scheme';
      Alert.alert('Error', msg);
    }
  };

  const handleSearchSchemes = async () => {
    if (!schemeSearchQuery.trim()) {
      Alert.alert('Search', 'Please enter customer phone or scheme number');
      return;
    }
    setSearchingSchemes(true);
    const results = await schemesApi.searchSchemes(schemeSearchQuery.trim());
    setSearchingSchemes(false);
    setSearchedSchemes(results);
    if (results.length === 1) {
      handleSelectSchemeForPayment(results[0]);
    }
  };

  const handleSelectSchemeForPayment = (scheme: SchemeSummary) => {
    setSelectedScheme(scheme);
    setPayAmount(String(scheme.monthlyInstallment));
    setPayTxnRef('');
    setPayRemarks('');
  };

  const handleRecordSchemePayment = async () => {
    if (!selectedScheme) return;
    const nextInst = selectedScheme.totalInstallmentsPaid + 1;
    const amt = parseFloat(payAmount);

    if (amt !== selectedScheme.monthlyInstallment) {
      Alert.alert('Validation Error', `Amount must match fixed installment of ₹${selectedScheme.monthlyInstallment}`);
      return;
    }

    setRecordingPayment(true);
    try {
      const res = await schemesApi.recordSchemePayment({
        scheme_id: selectedScheme.id,
        installment_number: nextInst,
        amount: amt,
        payment_mode: payMode,
        transaction_reference: payTxnRef.trim() || undefined,
        remarks: payRemarks.trim() || undefined,
      });

      setRecordingPayment(false);
      setSchemeReceiptModal(res.data);
      setSelectedScheme(null);
      setSearchedSchemes([]);
      setSchemeSearchQuery('');
    } catch (err: any) {
      setRecordingPayment(false);
      const msg = err.response?.data?.message || err.message || 'Failed to record payment';
      Alert.alert('Payment Error', msg);
    }
  };

  const handleTraceOrScanBarcode = async () => {
    const code = counterBarcodeInput.trim().toUpperCase();
    if (!code) {
      Alert.alert('Barcode Required', 'Enter or scan a piece barcode.');
      return;
    }
    try {
      const trace = await staffApi.tracePieceByBarcode(code);
      setTracedPieceInfo(trace);
    } catch (err: any) {
      Alert.alert('Not Found', err?.response?.data?.message || `Barcode ${code} not found.`);
    }
  };

  const handleMobileReceiveTransfer = async (transfer: any) => {
    const pendingBarcodes = (transfer.items || [])
      .filter((i: any) => i.receiptStatus === 'PENDING')
      .map((i: any) => i.barcode);
    if (pendingBarcodes.length === 0) return;

    try {
      const res = await staffApi.receiveCounterInward({
        barcode_outward_id: transfer.id,
        counter_id: selectedCounterId || transfer.toCounter?.id,
        accepted_barcodes: pendingBarcodes,
        request_key: makeIdempotencyKey(`mob-cinw-${transfer.id}`),
      });
      Alert.alert('Counter Inward Posted', res.message || 'Pieces moved to Available at Counter');
      await loadCounterData();
    } catch (err: any) {
      Alert.alert('Inward Error', err?.response?.data?.message || err?.message || 'Failed to receive transfer');
    }
  };

  const toggleMobilePieceSelection = (pieceId: string) => {
    setSelectedOutwardPieceIds((prev) =>
      prev.includes(pieceId) ? prev.filter((id) => id !== pieceId) : [...prev, pieceId],
    );
  };

  const handleMobileHandoverPiece = async (singlePiece?: any) => {
    if (!selectedCounterId) {
      Alert.alert('Counter Required', 'Select your Selling Counter first.');
      return;
    }
    const pieceIds = singlePiece
      ? [singlePiece.id]
      : selectedOutwardPieceIds;
    if (pieceIds.length === 0) {
      Alert.alert('Select Pieces', 'Select or tap at least one piece to post Selling Counter Outward.');
      return;
    }
    try {
      const res = await staffApi.createCounterOutward({
        branch_id: salesBranchId,
        counter_id: selectedCounterId,
        piece_ids: pieceIds,
        immediate_handover: mobileImmediateHandover,
        request_key: makeIdempotencyKey('mob-cout'),
      });
      Alert.alert('Counter Outward Posted', res.message || `${pieceIds.length} piece(s) Pending Billing`);
      setSelectedOutwardPieceIds([]);
      await loadCounterData();
    } catch (err: any) {
      Alert.alert('Handover Error', err?.response?.data?.message || err?.message || 'Handover failed');
    }
  };

  const handleMobileConfirmCashierReceipt = async (outwardId: string, barcode: string) => {
    try {
      const res = await staffApi.confirmCashierReceipt(outwardId, { barcodes: [barcode] });
      Alert.alert('Cashier Receipt Confirmed', res.message || `${barcode} is now WITH_CASHIER`);
      await Promise.all([loadCounterData(), loadCashierPendingQueue()]);
    } catch (err: any) {
      Alert.alert('Receipt Confirm Error', err?.response?.data?.message || err?.message || 'Confirmation failed');
    }
  };

  const handleMobileRequestReturn = async (outwardId: string, barcode: string) => {
    try {
      const res = await staffApi.requestReturnHandover(outwardId, {
        barcodes: [barcode],
        reason: 'Customer partial/full cancellation at billing',
      });
      Alert.alert('Return Handover Recorded', res.message || 'Pending Sales Executive receipt at counter');
      await Promise.all([loadCounterData(), loadCashierPendingQueue()]);
    } catch (err: any) {
      Alert.alert('Return Request Error', err?.response?.data?.message || err?.message || 'Return request failed');
    }
  };

  const handleMobileConfirmReturn = async (outwardId: string, barcode?: string) => {
    try {
      const res = await staffApi.confirmReturnHandover(outwardId, barcode ? { barcodes: [barcode] } : undefined);
      Alert.alert('Physical Return Confirmed', res.message || 'Piece returned to Available at Counter');
      await loadCounterData();
    } catch (err: any) {
      Alert.alert('Confirm Return Error', err?.response?.data?.message || err?.message || 'Confirm return failed');
    }
  };

  const handleGenerateQuote = async () => {
    const sku = quoteSku.trim();
    const wt = parseFloat(weightGm);
    if (!sku && !wt) {
      Alert.alert('Validation Error', 'Please enter a valid weight');
      return;
    }
    if (!isValidIndianMobile(custPhone)) {
      Alert.alert('Invalid Number', INDIAN_MOBILE_ERROR);
      return;
    }
    setQuoteLoading(true);
    try {
      const result = await staffApi.createQuotation({
      branch_id: salesBranchId || undefined,
      customer_name: custName,
      customer_phone: normalizeIndianPhone(custPhone),
      ...(sku
        ? { product_sku: sku }
        : {
            product_name: productName,
            material: 'GOLD',
            purity: '22K',
            weight_gm: wt,
            rate_per_gram: typedNumber(goldRate),
            making_charge_type: 'PERCENT' as const,
            making_charge_value: typedNumber(makingPct),
          }),
      discount_amount: parseFloat(discount) || 0,
      });
      setQuotationModal(result);
    } catch (err: any) {
      Alert.alert('Quotation Error', err?.response?.data?.message || 'The quotation could not be made. Please check the connection.');
    } finally {
      setQuoteLoading(false);
    }
  };

  const handleLogout = () => {
    Alert.alert('Sign Out', 'Sign out of Staff Workstation?', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Sign Out',
        style: 'destructive',
        onPress: () => {
          logout();
          router.replace('/(tabs)');
        },
      },
    ]);
  };

  return (
    <View style={styles.container}>
      <Header />

      <ScrollView contentContainerStyle={styles.scrollBody} showsVerticalScrollIndicator={false}>
        {/* Staff Identity Card */}
        <View style={styles.staffCard}>
          <View style={styles.staffRow}>
            <View style={styles.avatarWrap}>
              <Briefcase size={22} color={Colors.gold} />
            </View>
            <View style={{ flex: 1 }}>
              <View style={styles.roleBadgeRow}>
                <Text style={styles.staffName}>{user?.fullName || 'Staff Member'}</Text>
                <View style={styles.badge}>
                  <Text style={styles.badgeText}>{role.replace(/_/g, ' ')}</Text>
                </View>
              </View>
              <Text style={styles.branchText}>
                📍 {user?.assignedBranches?.[0]
                  ? `${user.assignedBranches[0].name} (${user.assignedBranches[0].code})`
                  : 'SARA Network • Staff Terminal'}
              </Text>
            </View>
            <TouchableOpacity onPress={handleLogout} style={styles.logoutBtn}>
              <LogOut size={16} color="#DC2626" />
            </TouchableOpacity>
          </View>

          {/* Role View Switcher for Admins/Managers */}
          {(role === 'MANAGER' || role === 'ADMIN' || role === 'SUPER_ADMIN') && (
            <View style={styles.tabSwitch}>
              <TouchableOpacity
                style={[styles.switchBtn, activeTab === 'MANAGER' && styles.switchBtnActive]}
                onPress={() => setActiveTab('MANAGER')}
              >
                <Text style={[styles.switchText, activeTab === 'MANAGER' && styles.switchTextActive]}>
                  📊 Manager
                </Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.switchBtn, activeTab === 'SALES' && styles.switchBtnActive]}
                onPress={() => setActiveTab('SALES')}
              >
                <Text style={[styles.switchText, activeTab === 'SALES' && styles.switchTextActive]}>
                  👔 Sales
                </Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.switchBtn, activeTab === 'CASHIER' && styles.switchBtnActive]}
                onPress={() => setActiveTab('CASHIER')}
              >
                <Text style={[styles.switchText, activeTab === 'CASHIER' && styles.switchTextActive]}>
                  💳 Cashier
                </Text>
              </TouchableOpacity>
            </View>
          )}
        </View>

        {/* ════════════════════════════════════════════════════════════════
            1. SALES EXECUTIVE VIEW
        ════════════════════════════════════════════════════════════════ */}
        {activeTab === 'SALES' && (
          <View style={styles.sectionWrap}>
            <View style={styles.subTabRow}>
              <TouchableOpacity
                style={[styles.subTabBtn, salesSubTab === 'SCHEME' && styles.subTabBtnActive]}
                onPress={() => setSalesSubTab('SCHEME')}
              >
                <Coins size={15} color={salesSubTab === 'SCHEME' ? '#FFF' : Colors.text} />
                <Text style={[styles.subTabBtnText, salesSubTab === 'SCHEME' && styles.subTabBtnTextActive]}>
                  Scheme
                </Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.subTabBtn, salesSubTab === 'COUNTER' && styles.subTabBtnActive]}
                onPress={() => setSalesSubTab('COUNTER')}
              >
                <QrCode size={15} color={salesSubTab === 'COUNTER' ? '#FFF' : Colors.text} />
                <Text style={[styles.subTabBtnText, salesSubTab === 'COUNTER' && styles.subTabBtnTextActive]}>
                  Counter
                </Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.subTabBtn, salesSubTab === 'BILL' && styles.subTabBtnActive]}
                onPress={() => setSalesSubTab('BILL')}
              >
                <Receipt size={15} color={salesSubTab === 'BILL' ? '#FFF' : Colors.text} />
                <Text style={[styles.subTabBtnText, salesSubTab === 'BILL' && styles.subTabBtnTextActive]}>
                  New Bill
                </Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.subTabBtn, salesSubTab === 'QUOTE' && styles.subTabBtnActive]}
                onPress={() => setSalesSubTab('QUOTE')}
              >
                <Calculator size={15} color={salesSubTab === 'QUOTE' ? '#FFF' : Colors.text} />
                <Text style={[styles.subTabBtnText, salesSubTab === 'QUOTE' && styles.subTabBtnTextActive]}>
                  Quote
                </Text>
              </TouchableOpacity>
            </View>

            {salesSubTab === 'SCHEME' ? (
              <View style={styles.cardBox}>
                <View style={styles.cardBoxHeader}>
                  <Sparkles size={18} color={Colors.primary} />
                  <Text style={styles.cardBoxTitle}>Customer Onboarding & Scheme</Text>
                </View>
                <Text style={styles.cardBoxSubtitle}>
                  Lookup existing App/Store customers by phone, or register a new patron & open a scheme.
                </Text>

                {/* Quick Register / Customer Info */}
                <Text style={styles.fieldLabel}>Customer Mobile Number *</Text>
                <View style={styles.searchRow}>
                  <TextInput
                    style={[styles.textInput, { flex: 1, marginBottom: 0 }]}
                    placeholder="+91 98980 45120"
                    keyboardType="phone-pad"
                    value={salesCustPhone}
                    onChangeText={(t) => {
                      setSalesCustPhone(t);
                      setLookupBanner(null);
                    }}
                  />
                  <TouchableOpacity
                    style={styles.searchIconBtn}
                    onPress={handleLookupCustomer}
                    disabled={lookingUpCust}
                  >
                    {lookingUpCust ? <ActivityIndicator size="small" color="#FFF" /> : <Search size={18} color="#FFF" />}
                  </TouchableOpacity>
                </View>

                {lookupBanner && (
                  <View style={styles.attributionBox}>
                    <UserCheck size={15} color="#34D399" />
                    <Text style={styles.attributionBoxText}>{lookupBanner}</Text>
                  </View>
                )}

                <Text style={styles.fieldLabel}>Customer Full Name *</Text>
                <TextInput
                  style={styles.textInput}
                  placeholder="e.g. Bhavesh Shah"
                  value={salesCustName}
                  onChangeText={setSalesCustName}
                />

                {isSalesExec && !hasSpecialDayBilling ? (
                  <View style={[styles.attributionBox, { marginBottom: 14, borderColor: '#F59E0B' }]}>
                    <Text style={{ color: '#FDE68A', fontSize: 12 }}>
                      Customer creation &amp; editing require Super Admin to enable Special-Day Billing for your account.
                    </Text>
                  </View>
                ) : (
                  <>
                    {lookedUpCustomer ? (
                      <View style={{ marginBottom: 14, gap: 8 }}>
                        <Text style={styles.fieldLabel}>City (Edit Customer Details)</Text>
                        <TextInput
                          style={styles.textInput}
                          placeholder="Vadodara"
                          value={custEditCity}
                          onChangeText={setCustEditCity}
                        />
                        <TouchableOpacity
                          style={[styles.subTabBtn, { borderColor: Colors.goldDark }]}
                          onPress={handleUpdateLookedUpCustomer}
                          disabled={registeringCustOnly}
                        >
                          <Text style={[styles.subTabBtnText, { color: Colors.gold }]}>
                            Update Customer Details
                          </Text>
                        </TouchableOpacity>

                        {isSalesExec && hasSpecialDayBilling && (
                          <View style={{ marginTop: 6 }}>
                            <Text style={styles.fieldLabel}>Wrong / Duplicate Customer? Request Cashier Deletion</Text>
                            <View style={styles.searchRow}>
                              <TextInput
                                style={[styles.textInput, { flex: 1, marginBottom: 0 }]}
                                placeholder="Reason for deletion request..."
                                value={custDeleteReason}
                                onChangeText={setCustDeleteReason}
                              />
                              <TouchableOpacity
                                style={[styles.searchIconBtn, { backgroundColor: '#B45309' }]}
                                onPress={handleRequestCustomerDeletionMobile}
                              >
                                <Text style={{ color: '#FFF', fontSize: 11, fontWeight: '700' }}>Request</Text>
                              </TouchableOpacity>
                            </View>
                          </View>
                        )}
                      </View>
                    ) : (
                      <TouchableOpacity
                        style={[styles.subTabBtn, { marginBottom: 14, borderColor: Colors.goldDark }]}
                        onPress={handleRegisterCustomerOnly}
                        disabled={registeringCustOnly}
                      >
                        {registeringCustOnly ? (
                          <ActivityIndicator size="small" color={Colors.gold} />
                        ) : (
                          <Text style={[styles.subTabBtnText, { color: Colors.gold }]}>
                            Register / Link Customer Only (No Scheme Yet)
                          </Text>
                        )}
                      </TouchableOpacity>
                    )}
                  </>
                )}

                <Text style={styles.fieldLabel}>Select Showroom Branch *</Text>
                <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: 12 }}>
                  {branches.map((b) => (
                    <TouchableOpacity
                      key={b.id}
                      style={[styles.branchMiniChip, salesBranchId === b.id && styles.branchMiniChipActive]}
                      onPress={() => setSalesBranchId(b.id)}
                    >
                      <Text style={[styles.branchMiniChipText, salesBranchId === b.id && styles.branchMiniChipTextActive]}>
                        {b.name.replace(/SARA GANDEVIKAR JEWELLERS - /gi, '')}
                      </Text>
                    </TouchableOpacity>
                  ))}
                </ScrollView>

                <Text style={styles.fieldLabel}>Monthly Installment (Multiples of ₹1,000) *</Text>
                <View style={styles.amountChipsRow}>
                  {[1000, 2000, 3000, 5000].map((amt) => (
                    <TouchableOpacity
                      key={amt}
                      style={[styles.amtChip, salesEmiAmount === amt && styles.amtChipActive]}
                      onPress={() => setSalesEmiAmount(amt)}
                    >
                      <Text style={[styles.amtChipText, salesEmiAmount === amt && styles.amtChipTextActive]}>
                        ₹{amt.toLocaleString('en-IN')}
                      </Text>
                    </TouchableOpacity>
                  ))}
                </View>

                {/* Attribution Preview */}
                <View style={styles.attributionBox}>
                  <ShieldCheck size={16} color="#059669" />
                  <Text style={styles.attributionBoxText}>
                    Opening Source: Sales Executive • Attributed to: {user?.fullName || 'Sales Executive'}
                  </Text>
                </View>

                <TouchableOpacity
                  style={[styles.actionBtn, salesOpeningLoading && { opacity: 0.6 }]}
                  onPress={handleSalesOpenScheme}
                  disabled={salesOpeningLoading}
                >
                  {salesOpeningLoading ? (
                    <ActivityIndicator color="#FFF" />
                  ) : (
                    <>
                      <CheckCircle2 size={18} color="#FFF" />
                      <Text style={styles.actionBtnText}>Register & Open Scheme</Text>
                    </>
                  )}
                </TouchableOpacity>
              </View>
            ) : salesSubTab === 'COUNTER' ? (
              <View style={styles.cardBox}>
                <View style={styles.cardBoxHeader}>
                  <QrCode size={18} color={Colors.primary} />
                  <Text style={styles.cardBoxTitle}>Counter Scan, Receive & Handover</Text>
                </View>
                <Text style={styles.cardBoxSubtitle}>
                  Select your assigned Branch & Selling Counter to scan barcodes, receive MAIN transfers, or hand over pieces to Cashier.
                </Text>

                <Text style={styles.fieldLabel}>Selling Counter</Text>
                <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: 12 }}>
                  {countersList.map((c: any) => (
                    <TouchableOpacity
                      key={c.id}
                      style={[styles.branchMiniChip, selectedCounterId === c.id && styles.branchMiniChipActive]}
                      onPress={() => setSelectedCounterId(c.id)}
                    >
                      <Text
                        style={[
                          styles.branchMiniChipText,
                          selectedCounterId === c.id && styles.branchMiniChipTextActive,
                        ]}
                      >
                        {c.name} ({c.code})
                      </Text>
                    </TouchableOpacity>
                  ))}
                </ScrollView>

                <Text style={styles.fieldLabel}>Scan / Lookup Barcode</Text>
                <View style={styles.searchRow}>
                  <TextInput
                    style={[styles.textInput, { flex: 1, marginBottom: 0 }]}
                    placeholder="SG-2026-000001"
                    autoCapitalize="characters"
                    value={counterBarcodeInput}
                    onChangeText={setCounterBarcodeInput}
                  />
                  <TouchableOpacity style={styles.searchIconBtn} onPress={handleTraceOrScanBarcode}>
                    <Search size={18} color="#FFF" />
                  </TouchableOpacity>
                </View>

                {tracedPieceInfo?.piece && (
                  <View style={[styles.attributionBox, { marginTop: 10, flexDirection: 'column', alignItems: 'flex-start' }]}>
                    <Text style={{ color: Colors.gold, fontWeight: '700', fontSize: 13 }}>
                      {tracedPieceInfo.piece.barcode || tracedPieceInfo.piece.pieceCode} • {tracedPieceInfo.piece.currentStatus}
                    </Text>
                    <Text style={{ color: '#DDD', fontSize: 12 }}>
                      {tracedPieceInfo.piece.itemName} ({purityLabel(tracedPieceInfo.piece.purity)}) • Net {tracedPieceInfo.piece.netGoldWeightGm}g
                    </Text>
                  </View>
                )}

                {counterLoading ? (
                  <ActivityIndicator color={Colors.gold} style={{ marginVertical: 16 }} />
                ) : (
                  <>
                    <Text style={[styles.fieldLabel, { marginTop: 14 }]}>
                      Pending Transfers from MAIN ({pendingTransfers.length})
                    </Text>
                    {pendingTransfers.map((tr: any) => (
                      <View key={tr.id} style={styles.schemeSearchResultCard}>
                        <View style={{ flex: 1 }}>
                          <Text style={styles.searchResultSchemeNo}>{tr.voucherNumber}</Text>
                          <Text style={styles.searchResultSub}>
                            {tr.toCounter?.code} • {tr.pendingPieces} pending of {tr.expectedPieces}
                          </Text>
                        </View>
                        <TouchableOpacity
                          style={[styles.amtChip, styles.amtChipActive]}
                          onPress={() => handleMobileReceiveTransfer(tr)}
                        >
                          <Text style={styles.amtChipTextActive}>Receive All</Text>
                        </TouchableOpacity>
                      </View>
                    ))}

                    <Text style={[styles.fieldLabel, { marginTop: 14 }]}>
                      Custody Handover Mode
                    </Text>
                    <View style={{ flexDirection: 'row', gap: 8, marginBottom: 10 }}>
                      <TouchableOpacity
                        style={[styles.amtChip, mobileImmediateHandover && styles.amtChipActive]}
                        onPress={() => setMobileImmediateHandover(true)}
                      >
                        <Text style={mobileImmediateHandover ? styles.amtChipTextActive : styles.amtChipText}>
                          Immediate → Cashier
                        </Text>
                      </TouchableOpacity>
                      <TouchableOpacity
                        style={[styles.amtChip, !mobileImmediateHandover && styles.amtChipActive]}
                        onPress={() => setMobileImmediateHandover(false)}
                      >
                        <Text style={!mobileImmediateHandover ? styles.amtChipTextActive : styles.amtChipText}>
                          Deferred → Cashier Scan
                        </Text>
                      </TouchableOpacity>
                    </View>

                    <Text style={[styles.fieldLabel, { marginTop: 6 }]}>
                      Available at Counter ({counterStock.length})
                    </Text>
                    {counterStock.map((pc: any) => {
                      const selected = selectedOutwardPieceIds.includes(pc.id);
                      return (
                        <View key={pc.id} style={styles.schemeSearchResultCard}>
                          <TouchableOpacity
                            style={{ flex: 1 }}
                            onPress={() => toggleMobilePieceSelection(pc.id)}
                          >
                            <Text style={styles.searchResultSchemeNo}>
                              {selected ? '☑ ' : '☐ '}
                              {pc.barcode || pc.pieceCode}
                            </Text>
                            <Text style={styles.searchResultCustName}>{pc.itemName}</Text>
                            <Text style={styles.searchResultSub}>
                              {purityLabel(pc.purity)} • Net {pc.netGoldWeightGm}g
                            </Text>
                          </TouchableOpacity>
                          <TouchableOpacity
                            style={[styles.amtChip, styles.amtChipActive]}
                            onPress={() => handleMobileHandoverPiece(pc)}
                          >
                            <Text style={styles.amtChipTextActive}>Post Outward</Text>
                          </TouchableOpacity>
                        </View>
                      );
                    })}

                    {selectedOutwardPieceIds.length > 0 && (
                      <TouchableOpacity
                        style={[styles.amtChip, styles.amtChipActive, { alignSelf: 'stretch', marginTop: 8, paddingVertical: 10 }]}
                        onPress={() => handleMobileHandoverPiece()}
                      >
                        <Text style={[styles.amtChipTextActive, { textAlign: 'center' }]}>
                          Post Batch Outward ({selectedOutwardPieceIds.length} piece(s))
                        </Text>
                      </TouchableOpacity>
                    )}

                    <Text style={[styles.fieldLabel, { marginTop: 16 }]}>
                      Counter Outwards, Cashier Scans & Returns ({counterOutwards.length})
                    </Text>
                    {counterOutwards.slice(0, 8).map((out: any) => (
                      <View key={out.id} style={[styles.schemeSearchResultCard, { flexDirection: 'column', alignItems: 'stretch', gap: 6 }]}>
                        <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                          <Text style={styles.searchResultSchemeNo}>{out.voucher_number}</Text>
                          <Text style={styles.searchResultSub}>{out.status}</Text>
                        </View>
                        {(out.items || []).map((it: any) => (
                          <View key={it.id} style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 6 }}>
                            <View style={{ flex: 1 }}>
                              <Text style={{ color: '#FFF', fontSize: 12, fontWeight: '600' }}>
                                {it.barcode_snapshot} • {it.item_status}
                              </Text>
                              {it.return_receipt_number ? (
                                <Text style={{ color: '#FBBF24', fontSize: 11 }}>
                                  Return: {it.return_receipt_number}
                                </Text>
                              ) : null}
                            </View>
                            <View style={{ flexDirection: 'row', gap: 6 }}>
                              {it.item_status === 'AWAITING_CASHIER_RECEIPT' && (
                                <TouchableOpacity
                                  style={styles.amtChip}
                                  onPress={() => handleMobileConfirmCashierReceipt(out.id, it.barcode_snapshot)}
                                >
                                  <Text style={styles.amtChipText}>Cashier Scan</Text>
                                </TouchableOpacity>
                              )}
                              {(it.item_status === 'WITH_CASHIER' || it.item_status === 'AWAITING_CASHIER_RECEIPT') && (
                                <TouchableOpacity
                                  style={styles.amtChip}
                                  onPress={() => handleMobileRequestReturn(out.id, it.barcode_snapshot)}
                                >
                                  <Text style={styles.amtChipText}>Return</Text>
                                </TouchableOpacity>
                              )}
                              {(it.item_status === 'RETURN_REQUESTED' || it.item_status === 'WITH_CASHIER') && (
                                <TouchableOpacity
                                  style={[styles.amtChip, styles.amtChipActive]}
                                  onPress={() => handleMobileConfirmReturn(out.id, it.barcode_snapshot)}
                                >
                                  <Text style={styles.amtChipTextActive}>Confirm Return</Text>
                                </TouchableOpacity>
                              )}
                            </View>
                          </View>
                        ))}
                      </View>
                    ))}
                  </>
                )}
              </View>
            ) : salesSubTab === 'BILL' ? (
              <View style={styles.cardBox}>
                <Text style={styles.cardBoxTitle}>
                  {isSalesExec ? 'Special-Day Pending Invoice Preparation' : 'Record Jewellery Purchase'}
                </Text>
                <Text style={styles.cardBoxSubtitle}>
                  {isSalesExec
                    ? 'Select a Selling Counter Outward to submit a PENDING invoice (Cashier handles discount & payment).'
                    : 'Saved under customer\'s cross-branch profile and your branch.'}
                </Text>

                {isSalesExec && !hasSpecialDayBilling ? (
                  <View style={[styles.attributionBox, { marginTop: 8, borderColor: '#F59E0B' }]}>
                    <Text style={{ color: '#FDE68A', fontSize: 12 }}>
                      Special-Day Billing is currently OFF for your account. Ask Super Admin to turn it ON in Users &amp; Staff before preparing invoices.
                    </Text>
                  </View>
                ) : (
                  <>
                    {isSalesExec && (
                      <>
                        <Text style={styles.fieldLabel}>Select Selling Counter Outward *</Text>
                        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: 12 }}>
                          {billOutwards.map((out: any) => (
                            <TouchableOpacity
                              key={out.id}
                              style={[
                                styles.branchMiniChip,
                                selectedBillOutwardId === out.id && styles.branchMiniChipActive,
                              ]}
                              onPress={() => {
                                setSelectedBillOutwardId(out.id);
                                if (out.customer_phone) setBillCustPhone(out.customer_phone);
                                if (out.customer_name) setBillCustName(out.customer_name);
                              }}
                            >
                              <Text
                                style={[
                                  styles.branchMiniChipText,
                                  selectedBillOutwardId === out.id && styles.branchMiniChipTextActive,
                                ]}
                              >
                                {out.voucher_number} ({out.items?.length || 0} pcs)
                              </Text>
                            </TouchableOpacity>
                          ))}
                        </ScrollView>
                      </>
                    )}

                    <Text style={styles.fieldLabel}>Customer Mobile *</Text>
                    <TextInput
                      style={styles.textInput}
                      placeholder="+91 98980 45120"
                      keyboardType="phone-pad"
                      value={billCustPhone}
                      onChangeText={setBillCustPhone}
                    />
                    <Text style={styles.fieldLabel}>Customer Name (if new)</Text>
                    <TextInput
                      style={styles.textInput}
                      placeholder="e.g. Ramesh Patel"
                      value={billCustName}
                      onChangeText={setBillCustName}
                    />

                    {!isSalesExec && (
                      <>
                        <Text style={styles.fieldLabel}>Jewellery Item Name *</Text>
                        <TextInput style={styles.textInput} value={billItemName} onChangeText={setBillItemName} />
                        <View style={styles.inputRow}>
                          <View style={{ flex: 1, marginRight: 8 }}>
                            <Text style={styles.fieldLabel}>Net Wt (gm)</Text>
                            <TextInput
                              style={styles.textInput}
                              value={billWeightGm}
                              onChangeText={setBillWeightGm}
                              keyboardType="numeric"
                            />
                          </View>
                          <View style={{ flex: 1 }}>
                            <Text style={styles.fieldLabel}>Purity</Text>
                            <TextInput style={styles.textInput} value={billPurity} onChangeText={setBillPurity} />
                          </View>
                        </View>
                      </>
                    )}

                    {/* Only a manager may change a price; everyone else bills at today's rate and rules */}
                    {canChangePrice && (
                      <>
                        <View style={styles.inputRow}>
                          <View style={{ flex: 1, marginRight: 8 }}>
                            <Text style={styles.fieldLabel}>Rate ₹/gm (empty = today)</Text>
                            <TextInput
                              style={styles.textInput}
                              value={billRatePerGm}
                              onChangeText={setBillRatePerGm}
                              keyboardType="numeric"
                            />
                          </View>
                          <View style={{ flex: 1 }}>
                            <Text style={styles.fieldLabel}>Making % (empty = rule)</Text>
                            <TextInput
                              style={styles.textInput}
                              value={billMakingPct}
                              onChangeText={setBillMakingPct}
                              keyboardType="numeric"
                            />
                          </View>
                        </View>
                        {(billRatePerGm.trim() !== '' || billMakingPct.trim() !== '') && (
                          <>
                            <Text style={styles.fieldLabel}>Reason for the changed price *</Text>
                            <TextInput style={styles.textInput} value={billChangeReason} onChangeText={setBillChangeReason} maxLength={300} />
                          </>
                        )}
                      </>
                    )}

                    {!isSalesExec && (
                      <>
                        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 4 }}>
                          <Text style={styles.fieldLabel}>Payment Mode</Text>
                          <TouchableOpacity
                            style={[styles.amtChip, billSplitEnabled && styles.amtChipActive]}
                            onPress={() => setBillSplitEnabled((prev) => !prev)}
                          >
                            <Text style={[styles.amtChipText, billSplitEnabled && styles.amtChipTextActive]}>
                              {billSplitEnabled ? 'Split: Cash + Online' : 'Switch to Split'}
                            </Text>
                          </TouchableOpacity>
                        </View>
                        {!billSplitEnabled ? (
                          <View style={styles.payModeRow}>
                            {(['UPI', 'CASH', 'CARD', 'BANK_TRANSFER'] as const).map((m) => (
                              <TouchableOpacity
                                key={m}
                                style={[styles.payModeBtn, billPayMode === m && styles.payModeBtnActive]}
                                onPress={() => setBillPayMode(m)}
                              >
                                <Text style={[styles.payModeBtnText, billPayMode === m && styles.payModeBtnTextActive]}>
                                  {m}
                                </Text>
                              </TouchableOpacity>
                            ))}
                          </View>
                        ) : (
                          <View style={{ gap: 8, marginBottom: 10 }}>
                            <View style={styles.inputRow}>
                              <View style={{ flex: 1, marginRight: 8 }}>
                                <Text style={styles.fieldLabel}>Cash Amount (₹)</Text>
                                <TextInput
                                  style={styles.textInput}
                                  placeholder="e.g. 50000"
                                  keyboardType="numeric"
                                  value={billCashAmount}
                                  onChangeText={setBillCashAmount}
                                />
                              </View>
                              <View style={{ flex: 1 }}>
                                <Text style={styles.fieldLabel}>{billSecondMode} Amount (₹)</Text>
                                <TextInput
                                  style={styles.textInput}
                                  placeholder="e.g. 25000"
                                  keyboardType="numeric"
                                  value={billSecondAmount}
                                  onChangeText={setBillSecondAmount}
                                />
                              </View>
                            </View>
                            <View style={styles.payModeRow}>
                              {(['UPI', 'CARD', 'BANK_TRANSFER'] as const).map((m) => (
                                <TouchableOpacity
                                  key={m}
                                  style={[styles.payModeBtn, billSecondMode === m && styles.payModeBtnActive]}
                                  onPress={() => setBillSecondMode(m)}
                                >
                                  <Text style={[styles.payModeBtnText, billSecondMode === m && styles.payModeBtnTextActive]}>
                                    {m}
                                  </Text>
                                </TouchableOpacity>
                              ))}
                            </View>
                          </View>
                        )}
                      </>
                    )}

                    <TouchableOpacity
                      style={[styles.actionBtn, billCreating && { opacity: 0.6 }]}
                      onPress={handleCreateJewelleryBill}
                      disabled={billCreating}
                    >
                      {billCreating ? (
                        <ActivityIndicator color="#FFF" />
                      ) : (
                        <>
                          <Receipt size={18} color="#FFF" />
                          <Text style={styles.actionBtnText}>
                            {isSalesExec ? 'Submit Pending Invoice (For Cashier)' : 'Create Jewellery Bill'}
                          </Text>
                        </>
                      )}
                    </TouchableOpacity>
                  </>
                )}
              </View>
            ) : (
              /* Quotation Calculator */
              <View style={styles.cardBox}>
                <View style={styles.inputRow}>
                  <View style={{ flex: 1, marginRight: 8 }}>
                    <Text style={styles.fieldLabel}>Customer Name</Text>
                    <TextInput style={styles.textInput} value={custName} onChangeText={setCustName} />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.fieldLabel}>Phone</Text>
                    <TextInput
                      style={styles.textInput}
                      value={custPhone}
                      onChangeText={setCustPhone}
                      keyboardType="phone-pad"
                    />
                  </View>
                </View>
                <Text style={styles.fieldLabel}>Product Code (empty = custom order)</Text>
                <TextInput
                  style={styles.textInput}
                  value={quoteSku}
                  onChangeText={(code) => {
                    // The example discount of the form must not lower a product's price unnoticed
                    if (!quoteSku.trim() && code.trim()) setDiscount('');
                    setQuoteSku(code);
                    setQuotationModal(null);
                  }}
                  placeholder="e.g. SVR-101"
                  autoCapitalize="characters"
                  autoCorrect={false}
                />
                {!quoteSku.trim() && (
                  <>
                    <Text style={styles.fieldLabel}>Product Name</Text>
                    <TextInput style={styles.textInput} value={productName} onChangeText={setProductName} />
                    <View style={styles.inputRow}>
                      <View style={{ flex: 1, marginRight: 8 }}>
                        <Text style={styles.fieldLabel}>Weight (gm)</Text>
                        <TextInput style={styles.textInput} value={weightGm} onChangeText={setWeightGm} keyboardType="numeric" />
                      </View>
                      <View style={{ flex: 1 }}>
                        <Text style={styles.fieldLabel}>22K Rate (empty = today)</Text>
                        <TextInput style={styles.textInput} value={goldRate} onChangeText={setGoldRate} keyboardType="numeric" />
                      </View>
                    </View>
                  </>
                )}
                <View style={styles.inputRow}>
                  {!quoteSku.trim() && (
                    <View style={{ flex: 1, marginRight: 8 }}>
                      <Text style={styles.fieldLabel}>Making % (empty = rule)</Text>
                      <TextInput style={styles.textInput} value={makingPct} onChangeText={setMakingPct} keyboardType="numeric" />
                    </View>
                  )}
                  <View style={{ flex: 1 }}>
                    <Text style={styles.fieldLabel}>Discount (₹)</Text>
                    <TextInput style={styles.textInput} value={discount} onChangeText={setDiscount} keyboardType="numeric" />
                  </View>
                </View>
                <TouchableOpacity
                  style={[styles.actionBtn, quoteLoading && { opacity: 0.6 }]}
                  onPress={handleGenerateQuote}
                  disabled={quoteLoading}
                >
                  {quoteLoading ? (
                    <ActivityIndicator color="#FFF" />
                  ) : (
                    <Text style={styles.actionBtnText}>Calculate Live Quotation</Text>
                  )}
                </TouchableOpacity>
                {quotationModal && (
                  <View style={[styles.schemeSearchResultCard, { flexDirection: 'column', alignItems: 'stretch', marginTop: 12 }]}>
                    <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                      <Text style={styles.searchResultSchemeNo}>{quotationModal.quotationId}</Text>
                      <Text style={{ color: '#FBBF24', fontWeight: '800' }}>
                        ₹{quotationModal.breakup.finalPayableTotal.toLocaleString('en-IN')}
                      </Text>
                    </View>
                    <Text style={styles.searchResultSub}>{quotationModal.product.name}</Text>
                    <Text style={styles.searchResultSub}>
                      {quotationModal.fixedPrice
                        ? `Fixed price, GST included • Without GST: ₹${quotationModal.breakup.taxableSubtotal.toLocaleString('en-IN')}`
                        : `Metal: ₹${quotationModal.breakup.goldValue.toLocaleString('en-IN')} • Making: ₹${quotationModal.breakup.makingCharge.toLocaleString('en-IN')}`}
                      {!quotationModal.fixedPrice && quotationModal.breakup.stoneValue > 0 &&
                        ` • Stones: ₹${quotationModal.breakup.stoneValue.toLocaleString('en-IN')}`}
                      {` • GST: ₹${quotationModal.breakup.gstAmount.toLocaleString('en-IN')}`}
                    </Text>
                  </View>
                )}
              </View>
            )}
          </View>
        )}

        {/* ════════════════════════════════════════════════════════════════
            2. CASHIER VIEW
        ════════════════════════════════════════════════════════════════ */}
        {activeTab === 'CASHIER' && (
          <View style={styles.sectionWrap}>
            <View style={styles.subTabRow}>
              <TouchableOpacity
                style={[styles.subTabBtn, cashierSubTab === 'SCHEME_PAY' && styles.subTabBtnActive]}
                onPress={() => setCashierSubTab('SCHEME_PAY')}
              >
                <Receipt size={16} color={cashierSubTab === 'SCHEME_PAY' ? '#FFF' : Colors.text} />
                <Text style={[styles.subTabBtnText, cashierSubTab === 'SCHEME_PAY' && styles.subTabBtnTextActive]}>
                  Scheme EMI
                </Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.subTabBtn, cashierSubTab === 'PENDING_BILLS' && styles.subTabBtnActive]}
                onPress={() => setCashierSubTab('PENDING_BILLS')}
              >
                <ShieldCheck size={16} color={cashierSubTab === 'PENDING_BILLS' ? '#FFF' : Colors.text} />
                <Text style={[styles.subTabBtnText, cashierSubTab === 'PENDING_BILLS' && styles.subTabBtnTextActive]}>
                  Pending Bills
                </Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.subTabBtn, cashierSubTab === 'TODAY_RECEIPTS' && styles.subTabBtnActive]}
                onPress={() => setCashierSubTab('TODAY_RECEIPTS')}
              >
                <Calendar size={16} color={cashierSubTab === 'TODAY_RECEIPTS' ? '#FFF' : Colors.text} />
                <Text style={[styles.subTabBtnText, cashierSubTab === 'TODAY_RECEIPTS' && styles.subTabBtnTextActive]}>
                  Receipts
                </Text>
              </TouchableOpacity>
            </View>

            {cashierSubTab === 'PENDING_BILLS' ? (
              <View style={styles.cardBox}>
                <Text style={styles.cardBoxTitle}>Pending Bills, Counter Scans &amp; Deletions</Text>
                <Text style={styles.cardBoxSubtitle}>
                  Cashier discount limit: {cashierMaxDiscountPct}% (higher discount requires Manager/Admin).
                </Text>
                {loadingPendingQueue ? (
                  <ActivityIndicator color={Colors.primary} style={{ marginVertical: 18 }} />
                ) : (
                  <>
                    <Text style={[styles.fieldLabel, { marginTop: 8 }]}>
                      Pending Invoices ({pendingInvoicesList.length})
                    </Text>
                    {pendingInvoicesList.map((inv: any) => {
                      const activeMode = pendingPayModes[inv.id] || 'CASH';
                      const isSplit = Boolean(pendingSplitEnabled[inv.id]);
                      const totalAmt = Number(inv.totalAmount || 0);
                      const cashVal = parseFloat(pendingCashSplits[inv.id] || '0') || 0;
                      const remVal = Math.max(0, Math.round((totalAmt - cashVal) * 100) / 100);
                      const secondMode = pendingSecondModes[inv.id] || 'UPI';

                      return (
                        <View
                          key={inv.id}
                          style={[styles.schemeSearchResultCard, { flexDirection: 'column', alignItems: 'stretch', gap: 8 }]}
                        >
                          <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                            <Text style={styles.searchResultSchemeNo}>{inv.invoiceNumber}</Text>
                            <Text style={{ color: '#FBBF24', fontWeight: '700' }}>
                              ₹{totalAmt.toLocaleString('en-IN')}
                            </Text>
                          </View>
                          <Text style={styles.searchResultSub}>
                            {inv.customer?.fullName || 'Patron'} • Prep by: {inv.preparedBy?.name || 'Sales Exec'}
                          </Text>
                          <View style={styles.searchRow}>
                            <TextInput
                              style={[styles.textInput, { flex: 1, marginBottom: 0 }]}
                              placeholder={`Disc % (Max ${cashierMaxDiscountPct}%)`}
                              keyboardType="numeric"
                              value={pendingDiscountInputs[inv.id] ?? (inv.discountPercent ? String(inv.discountPercent) : '')}
                              onChangeText={(t) =>
                                setPendingDiscountInputs((prev) => ({ ...prev, [inv.id]: t }))
                              }
                            />
                            <TouchableOpacity
                              style={styles.searchIconBtn}
                              onPress={() => handleMobileApplyPendingDiscount(inv.id)}
                            >
                              <Text style={{ color: '#FFF', fontSize: 11, fontWeight: '700' }}>Apply %</Text>
                            </TouchableOpacity>
                          </View>

                          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                            <Text style={styles.searchResultSub}>
                              {isSplit ? 'Split Payment (Cash + Online/Card)' : 'Single Payment Mode'}
                            </Text>
                            <TouchableOpacity
                              style={[styles.amtChip, isSplit && styles.amtChipActive]}
                              onPress={() =>
                                setPendingSplitEnabled((prev) => ({ ...prev, [inv.id]: !prev[inv.id] }))
                              }
                            >
                              <Text style={[styles.amtChipText, isSplit && styles.amtChipTextActive]}>
                                {isSplit ? 'Split ON' : 'Split Cash + Online'}
                              </Text>
                            </TouchableOpacity>
                          </View>

                          {!isSplit ? (
                            <View style={styles.payModeRow}>
                              {(['CASH', 'UPI', 'CARD', 'BANK_TRANSFER'] as const).map((m) => (
                                <TouchableOpacity
                                  key={m}
                                  style={[styles.payModeBtn, activeMode === m && styles.payModeBtnActive]}
                                  onPress={() => setPendingPayModes((prev) => ({ ...prev, [inv.id]: m }))}
                                >
                                  <Text style={[styles.payModeBtnText, activeMode === m && styles.payModeBtnTextActive]}>
                                    {m}
                                  </Text>
                                </TouchableOpacity>
                              ))}
                            </View>
                          ) : (
                            <View style={{ gap: 6 }}>
                              <View style={styles.inputRow}>
                                <View style={{ flex: 1, marginRight: 8 }}>
                                  <Text style={styles.fieldLabel}>Cash Paid (₹)</Text>
                                  <TextInput
                                    style={[styles.textInput, { marginBottom: 0 }]}
                                    placeholder="e.g. 25000"
                                    keyboardType="numeric"
                                    value={pendingCashSplits[inv.id] || ''}
                                    onChangeText={(t) =>
                                      setPendingCashSplits((prev) => ({ ...prev, [inv.id]: t }))
                                    }
                                  />
                                </View>
                                <View style={{ flex: 1, justifyContent: 'center' }}>
                                  <Text style={styles.fieldLabel}>Balance via {secondMode}</Text>
                                  <Text style={{ color: '#34D399', fontWeight: '800', fontSize: 15 }}>
                                    ₹{remVal.toLocaleString('en-IN')}
                                  </Text>
                                </View>
                              </View>
                              <View style={styles.payModeRow}>
                                {(['UPI', 'CARD', 'BANK_TRANSFER'] as const).map((m) => (
                                  <TouchableOpacity
                                    key={m}
                                    style={[styles.payModeBtn, secondMode === m && styles.payModeBtnActive]}
                                    onPress={() => setPendingSecondModes((prev) => ({ ...prev, [inv.id]: m }))}
                                  >
                                    <Text style={[styles.payModeBtnText, secondMode === m && styles.payModeBtnTextActive]}>
                                      {m}
                                    </Text>
                                  </TouchableOpacity>
                                ))}
                              </View>
                            </View>
                          )}

                          <View style={{ flexDirection: 'row', gap: 8, justifyContent: 'flex-end' }}>
                            <TouchableOpacity
                              style={styles.amtChip}
                              onPress={() => handleMobileCancelPending(inv)}
                            >
                              <Text style={styles.amtChipText}>Cancel</Text>
                            </TouchableOpacity>
                            <TouchableOpacity
                              style={[styles.amtChip, styles.amtChipActive]}
                              onPress={() => handleMobileFinalizePending(inv)}
                            >
                              <Text style={styles.amtChipTextActive}>Collect &amp; Finalize</Text>
                            </TouchableOpacity>
                          </View>
                        </View>
                      );
                    })}
                    {pendingInvoicesList.length === 0 && (
                      <Text style={styles.emptyText}>No pending invoices right now.</Text>
                    )}

                    <Text style={[styles.fieldLabel, { marginTop: 14 }]}>
                      Counter Outwards Awaiting Scan / Billing ({cashierBillingOutwards.length})
                    </Text>
                    {cashierBillingOutwards.map((outw: any) => (
                      <View
                        key={outw.id}
                        style={[styles.schemeSearchResultCard, { flexDirection: 'column', alignItems: 'stretch', gap: 6 }]}
                      >
                        <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                          <Text style={styles.searchResultSchemeNo}>{outw.voucher_number}</Text>
                          <Text style={styles.searchResultSub}>{outw.counter?.name || 'Counter'}</Text>
                        </View>
                        {(outw.items || []).map((oi: any) => (
                          <View
                            key={oi.id}
                            style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}
                          >
                            <View style={{ flex: 1 }}>
                              <Text style={styles.searchResultCustName}>
                                {oi.piece?.barcode || oi.piece?.item_name}
                              </Text>
                              <Text style={styles.searchResultSub}>
                                {oi.item_status}
                                {oi.piece?.pending_invoice_id ? ' • RESERVED' : ''}
                              </Text>
                            </View>
                            <View style={{ flexDirection: 'row', gap: 6 }}>
                              {oi.item_status === 'AWAITING_CASHIER_RECEIPT' && oi.piece?.barcode && (
                                <TouchableOpacity
                                  style={[styles.amtChip, styles.amtChipActive]}
                                  onPress={() => handleMobileConfirmCashierReceipt(outw.id, oi.piece.barcode)}
                                >
                                  <Text style={styles.amtChipTextActive}>Confirm Scan</Text>
                                </TouchableOpacity>
                              )}
                              {(oi.item_status === 'WITH_CASHIER' || oi.item_status === 'AWAITING_CASHIER_RECEIPT') &&
                                !oi.piece?.pending_invoice_id &&
                                oi.piece?.barcode && (
                                  <TouchableOpacity
                                    style={styles.amtChip}
                                    onPress={() => handleMobileRequestReturn(outw.id, oi.piece.barcode)}
                                  >
                                    <Text style={styles.amtChipText}>Return</Text>
                                  </TouchableOpacity>
                                )}
                            </View>
                          </View>
                        ))}
                      </View>
                    ))}
                    {cashierBillingOutwards.length === 0 && (
                      <Text style={styles.emptyText}>No counter outwards waiting at billing desk.</Text>
                    )}

                    <Text style={[styles.fieldLabel, { marginTop: 14 }]}>
                      Customer Deletion Requests ({deletionRequestsList.length})
                    </Text>
                    {deletionRequestsList.map((dr: any) => (
                      <View key={dr.id} style={styles.schemeSearchResultCard}>
                        <View style={{ flex: 1 }}>
                          <Text style={styles.searchResultSchemeNo}>{dr.customer_phone}</Text>
                          <Text style={styles.searchResultCustName}>{dr.customer_name || 'Patron'}</Text>
                          <Text style={styles.searchResultSub}>
                            {dr.reason} • By {dr.requested_by?.name}
                          </Text>
                        </View>
                        <View style={{ flexDirection: 'row', gap: 6 }}>
                          <TouchableOpacity
                            style={styles.amtChip}
                            onPress={() => handleMobileReviewDeletion(dr.id, 'REJECT')}
                          >
                            <Text style={styles.amtChipText}>Reject</Text>
                          </TouchableOpacity>
                          <TouchableOpacity
                            style={[styles.amtChip, styles.amtChipActive]}
                            onPress={() => handleMobileReviewDeletion(dr.id, 'APPROVE')}
                          >
                            <Text style={styles.amtChipTextActive}>Delete</Text>
                          </TouchableOpacity>
                        </View>
                      </View>
                    ))}
                  </>
                )}
              </View>
            ) : cashierSubTab === 'SCHEME_PAY' ? (
              <View style={styles.cardBox}>
                <Text style={styles.cardBoxTitle}>Search Customer or Scheme</Text>
                <View style={styles.searchRow}>
                  <TextInput
                    style={[styles.textInput, { flex: 1, marginBottom: 0 }]}
                    placeholder="Enter phone or SSS-..."
                    value={schemeSearchQuery}
                    onChangeText={setSchemeSearchQuery}
                  />
                  <TouchableOpacity style={styles.searchIconBtn} onPress={handleSearchSchemes}>
                    <Search size={18} color="#FFF" />
                  </TouchableOpacity>
                </View>

                {searchingSchemes && (
                  <ActivityIndicator color={Colors.primary} style={{ marginTop: 10 }} />
                )}

                {/* Searched Schemes List */}
                {searchedSchemes.length > 0 && !selectedScheme && (
                  <View style={{ marginTop: 12 }}>
                    <Text style={styles.fieldLabel}>Select Scheme to Receive Payment:</Text>
                    {searchedSchemes.map((s) => (
                      <TouchableOpacity
                        key={s.id}
                        style={styles.schemeSearchResultCard}
                        onPress={() => handleSelectSchemeForPayment(s)}
                      >
                        <View>
                          <Text style={styles.searchResultSchemeNo}>{s.schemeNumber}</Text>
                          <Text style={styles.searchResultCustName}>
                            {s.customer?.name} ({formatIndianPhone(s.customer?.phone)})
                          </Text>
                          <Text style={styles.searchResultSub}>
                            {s.branch.name} • {s.totalInstallmentsPaid} / 10 Paid
                          </Text>
                        </View>
                        <ChevronRight size={18} color={Colors.primary} />
                      </TouchableOpacity>
                    ))}
                  </View>
                )}

                {/* Active Payment Entry Form */}
                {selectedScheme && (
                  <View style={styles.paymentEntryBox}>
                    <View style={styles.paymentEntryHeader}>
                      <Text style={styles.paymentEntrySchemeNo}>{selectedScheme.schemeNumber}</Text>
                      <TouchableOpacity onPress={() => setSelectedScheme(null)}>
                        <X size={18} color="#777" />
                      </TouchableOpacity>
                    </View>

                    <Text style={styles.payCustText}>
                      Customer: {selectedScheme.customer?.name} ({formatIndianPhone(selectedScheme.customer?.phone)})
                    </Text>

                    <View style={styles.installmentHighlightBox}>
                      <Text style={styles.installmentHighlightLabel}>
                        Next Installment: #{selectedScheme.totalInstallmentsPaid + 1} of 10
                      </Text>
                      <Text style={styles.installmentHighlightAmount}>
                        ₹{selectedScheme.monthlyInstallment.toLocaleString('en-IN')}
                      </Text>
                    </View>

                    <Text style={styles.fieldLabel}>Payment Mode</Text>
                    <View style={styles.payModeRow}>
                      {(['CASH', 'UPI', 'CARD', 'BANK_TRANSFER'] as const).map((m) => (
                        <TouchableOpacity
                          key={m}
                          style={[styles.payModeBtn, payMode === m && styles.payModeBtnActive]}
                          onPress={() => setPayMode(m)}
                        >
                          <Text style={[styles.payModeBtnText, payMode === m && styles.payModeBtnTextActive]}>
                            {m}
                          </Text>
                        </TouchableOpacity>
                      ))}
                    </View>

                    <Text style={styles.fieldLabel}>Transaction / Reference # (if UPI / Card)</Text>
                    <TextInput
                      style={styles.textInput}
                      placeholder="e.g. UPI-202611-987654"
                      value={payTxnRef}
                      onChangeText={setPayTxnRef}
                    />

                    <Text style={styles.fieldLabel}>Remarks</Text>
                    <TextInput
                      style={styles.textInput}
                      placeholder="Optional remarks"
                      value={payRemarks}
                      onChangeText={setPayRemarks}
                    />

                    <TouchableOpacity
                      style={[styles.actionBtn, recordingPayment && { opacity: 0.6 }]}
                      onPress={handleRecordSchemePayment}
                      disabled={recordingPayment}
                    >
                      {recordingPayment ? (
                        <ActivityIndicator color="#FFF" />
                      ) : (
                        <>
                          <Receipt size={18} color="#FFF" />
                          <Text style={styles.actionBtnText}>
                            Record Payment & Generate Receipt
                          </Text>
                        </>
                      )}
                    </TouchableOpacity>
                  </View>
                )}
              </View>
            ) : (
              /* Today's Receipts History */
              <View style={styles.cardBox}>
                <View style={styles.historyFilterRow}>
                  <Text style={styles.cardBoxTitle}>Today&apos;s Collections</Text>
                  <View style={styles.toggleRow}>
                    <TouchableOpacity
                      style={[styles.toggleBtn, historyOnlyMine && styles.toggleBtnActive]}
                      onPress={() => setHistoryOnlyMine(true)}
                    >
                      <Text style={[styles.toggleBtnText, historyOnlyMine && styles.toggleBtnTextActive]}>My Desk</Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                      style={[styles.toggleBtn, !historyOnlyMine && styles.toggleBtnActive]}
                      onPress={() => setHistoryOnlyMine(false)}
                    >
                      <Text style={[styles.toggleBtnText, !historyOnlyMine && styles.toggleBtnTextActive]}>All Branch</Text>
                    </TouchableOpacity>
                  </View>
                </View>

                <View style={styles.historyTotalBanner}>
                  <Text style={styles.historyTotalLabel}>Total Collected Today</Text>
                  <Text style={styles.historyTotalAmount}>₹{historyTotal.toLocaleString('en-IN')}</Text>
                </View>

                {loadingHistory ? (
                  <ActivityIndicator color={Colors.primary} style={{ marginVertical: 20 }} />
                ) : cashierHistory.length === 0 ? (
                  <Text style={styles.emptyText}>No scheme payments recorded yet today.</Text>
                ) : (
                  cashierHistory.map((item) => (
                    <View key={item.id} style={styles.historyItemRow}>
                      <View>
                        <Text style={styles.historyReceiptNo}>{item.receiptNumber}</Text>
                        <Text style={styles.historyCust}>{item.customerName} • {item.schemeNumber}</Text>
                        <Text style={styles.historySub}>
                          Inst #{item.installmentNumber} • {item.paymentMode} • Cashier: {item.cashierName}
                        </Text>
                      </View>
                      <View style={{ alignItems: 'flex-end' }}>
                        <Text style={styles.historyAmount}>₹{item.amount.toLocaleString('en-IN')}</Text>
                        <Text style={styles.historyGold}>+{item.goldWeightCreditedGm.toFixed(3)} g</Text>
                      </View>
                    </View>
                  ))
                )}
              </View>
            )}
          </View>
        )}

        {/* ════════════════════════════════════════════════════════════════
            3. MANAGER VIEW (Indian Financial Year Reports)
        ════════════════════════════════════════════════════════════════ */}
        {activeTab === 'MANAGER' && (
          <View style={styles.sectionWrap}>
            <View style={styles.cardBox}>
              <View style={styles.reportHeaderRow}>
                <View>
                  <Text style={styles.cardBoxTitle}>Scheme Performance Reports</Text>
                  <Text style={styles.fyBadgeText}>
                    🗓️ {managerReports?.financialYear || 'Indian Financial Year (1 Apr - 31 Mar)'}
                  </Text>
                </View>
              </View>

              {/* Branch Filter */}
              <Text style={[styles.fieldLabel, { marginTop: 10 }]}>Filter Showroom Branch</Text>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: 14 }}>
                <TouchableOpacity
                  style={[styles.branchMiniChip, !selectedReportBranch && styles.branchMiniChipActive]}
                  onPress={() => setSelectedReportBranch('')}
                >
                  <Text style={[styles.branchMiniChipText, !selectedReportBranch && styles.branchMiniChipTextActive]}>
                    All Branches
                  </Text>
                </TouchableOpacity>
                {branches.map((b) => (
                  <TouchableOpacity
                    key={b.id}
                    style={[styles.branchMiniChip, selectedReportBranch === b.id && styles.branchMiniChipActive]}
                    onPress={() => setSelectedReportBranch(b.id)}
                  >
                    <Text style={[styles.branchMiniChipText, selectedReportBranch === b.id && styles.branchMiniChipTextActive]}>
                      {b.code} ({b.city})
                    </Text>
                  </TouchableOpacity>
                ))}
              </ScrollView>

              {loadingReports || !managerReports ? (
                <ActivityIndicator color={Colors.primary} style={{ marginVertical: 20 }} />
              ) : (
                <>
                  {/* KPI Summary Cards */}
                  <View style={styles.kpiGrid}>
                    <View style={styles.kpiCard}>
                      <Text style={styles.kpiLabel}>TOTAL SCHEMES OPENED</Text>
                      <Text style={styles.kpiVal}>{managerReports.summary.totalSchemesOpened}</Text>
                      <Text style={styles.kpiSub}>
                        Self: {managerReports.summary.selfEnrollmentCount} • Sales: {managerReports.summary.salesExecutiveAssistedCount}
                      </Text>
                    </View>

                    <View style={styles.kpiCard}>
                      <Text style={styles.kpiLabel}>TOTAL SCHEME COLLECTION</Text>
                      <Text style={styles.kpiVal}>{managerReports.summary.totalCollectedFormatted}</Text>
                      <Text style={styles.kpiSub}>{managerReports.summary.totalPaymentReceipts} Receipts</Text>
                    </View>

                    <View style={styles.kpiCard}>
                      <Text style={styles.kpiLabel}>ACCUMULATED GOLD</Text>
                      <Text style={[styles.kpiVal, { color: Colors.goldDark }]}>
                        {managerReports.summary.totalGoldGramsAccumulated} gm
                      </Text>
                      <Text style={styles.kpiSub}>22K Purity Locked</Text>
                    </View>

                    <View style={styles.kpiCard}>
                      <Text style={styles.kpiLabel}>ENROLLED PATRONS</Text>
                      <Text style={styles.kpiVal}>{managerReports.summary.uniquePatronsCount}</Text>
                      <Text style={styles.kpiSub}>Active Customers</Text>
                    </View>
                  </View>

                  {/* Sales Executive Opening Performance */}
                  <Text style={[styles.cardBoxTitle, { marginTop: 18, marginBottom: 8 }]}>
                    Sales Executive Performance
                  </Text>
                  {managerReports.salesExecutivePerformance.map((se: any) => (
                    <View key={se.employeeId} style={styles.performanceRow}>
                      <View>
                        <Text style={styles.perfName}>{se.name}</Text>
                        <Text style={styles.perfCode}>{se.employeeCode}</Text>
                      </View>
                      <View style={{ alignItems: 'flex-end' }}>
                        <Text style={styles.perfCount}>{se.schemesOpened} Schemes</Text>
                        <Text style={styles.perfSub}>
                          EMI Value: ₹{se.totalFirstInstallmentValue.toLocaleString('en-IN')}
                        </Text>
                      </View>
                    </View>
                  ))}

                  {/* Cashier Collection Performance */}
                  <Text style={[styles.cardBoxTitle, { marginTop: 18, marginBottom: 8 }]}>
                    Cashier Collection Performance
                  </Text>
                  {managerReports.cashierPerformance.map((c: any) => (
                    <View key={c.employeeId} style={styles.performanceRow}>
                      <View>
                        <Text style={styles.perfName}>{c.name}</Text>
                        <Text style={styles.perfCode}>{c.employeeCode}</Text>
                      </View>
                      <View style={{ alignItems: 'flex-end' }}>
                        <Text style={styles.perfCount}>₹{c.totalCollectionINR.toLocaleString('en-IN')}</Text>
                        <Text style={styles.perfSub}>{c.receiptsCount} Receipts • {c.totalGoldWeightGm} gm</Text>
                      </View>
                    </View>
                  ))}
                </>
              )}
            </View>
          </View>
        )}
      </ScrollView>

      {/* Digital Receipt Modal */}
      {schemeReceiptModal && (
        <Modal visible={!!schemeReceiptModal} transparent animationType="fade">
          <View style={styles.modalOverlay}>
            <View style={styles.receiptModalContent}>
              <CheckCircle2 size={40} color="#16a34a" />
              <Text style={styles.receiptTitle}>Payment Receipt Generated</Text>
              <Text style={styles.receiptNoText}>{schemeReceiptModal.receiptNumber}</Text>

              <View style={styles.receiptDetailsBox}>
                <View style={styles.receiptRow}>
                  <Text style={styles.receiptLabel}>Customer</Text>
                  <Text style={styles.receiptVal}>{schemeReceiptModal.customerName}</Text>
                </View>
                <View style={styles.receiptRow}>
                  <Text style={styles.receiptLabel}>Scheme No</Text>
                  <Text style={styles.receiptVal}>{schemeReceiptModal.schemeNumber}</Text>
                </View>
                <View style={styles.receiptRow}>
                  <Text style={styles.receiptLabel}>Installment</Text>
                  <Text style={styles.receiptVal}>#{schemeReceiptModal.installmentNumber} of 11</Text>
                </View>
                <View style={styles.receiptRow}>
                  <Text style={styles.receiptLabel}>Amount Received</Text>
                  <Text style={[styles.receiptVal, { fontWeight: '800' }]}>
                    ₹{schemeReceiptModal.amount.toLocaleString('en-IN')}
                  </Text>
                </View>
                <View style={styles.receiptRow}>
                  <Text style={styles.receiptLabel}>22K Gold Rate</Text>
                  <Text style={styles.receiptVal}>₹{schemeReceiptModal.goldRatePerGm}/gm</Text>
                </View>
                <View style={styles.receiptRow}>
                  <Text style={styles.receiptLabel}>Gold Weight Credited</Text>
                  <Text style={[styles.receiptVal, { color: Colors.goldDark, fontWeight: '800' }]}>
                    +{schemeReceiptModal.goldWeightCreditedGm.toFixed(3)} gm
                  </Text>
                </View>
                <View style={styles.receiptRow}>
                  <Text style={styles.receiptLabel}>Total Accumulated Gold</Text>
                  <Text style={[styles.receiptVal, { fontWeight: '800' }]}>
                    {schemeReceiptModal.totalGoldAccumulatedGm.toFixed(3)} gm
                  </Text>
                </View>
                <View style={styles.receiptRow}>
                  <Text style={styles.receiptLabel}>Cashier</Text>
                  <Text style={styles.receiptVal}>
                    {schemeReceiptModal.cashier.name} ({schemeReceiptModal.cashier.employeeCode})
                  </Text>
                </View>
              </View>

              <TouchableOpacity
                style={styles.receiptCloseBtn}
                onPress={() => setSchemeReceiptModal(null)}
              >
                <Text style={styles.receiptCloseBtnText}>Done</Text>
              </TouchableOpacity>
            </View>
          </View>
        </Modal>
      )}

      {/* Scheme Opening Success Modal */}
      {createdSchemeModal && (
        <Modal visible={!!createdSchemeModal} transparent animationType="fade">
          <View style={styles.modalOverlay}>
            <View style={styles.receiptModalContent}>
              <CheckCircle2 size={40} color="#16a34a" />
              <Text style={styles.receiptTitle}>Scheme Opened Successfully!</Text>
              <Text style={styles.receiptNoText}>{createdSchemeModal.schemeNumber}</Text>
              <Text style={styles.receiptSubtitle}>
                {createdSchemeModal.branch.name}
              </Text>

              <View style={styles.receiptDetailsBox}>
                <View style={styles.receiptRow}>
                  <Text style={styles.receiptLabel}>Customer</Text>
                  <Text style={styles.receiptVal}>{createdSchemeModal.customer?.name}</Text>
                </View>
                <View style={styles.receiptRow}>
                  <Text style={styles.receiptLabel}>Monthly EMI</Text>
                  <Text style={styles.receiptVal}>₹{createdSchemeModal.monthlyInstallment.toLocaleString('en-IN')}</Text>
                </View>
                <View style={styles.receiptRow}>
                  <Text style={styles.receiptLabel}>Opening Source</Text>
                  <Text style={styles.receiptVal}>{createdSchemeModal.attribution.openingSource}</Text>
                </View>
                <View style={styles.receiptRow}>
                  <Text style={styles.receiptLabel}>Sales Executive</Text>
                  <Text style={styles.receiptVal}>{createdSchemeModal.attribution.salesExecutiveName}</Text>
                </View>
              </View>

              <TouchableOpacity
                style={styles.receiptCloseBtn}
                onPress={() => setCreatedSchemeModal(null)}
              >
                <Text style={styles.receiptCloseBtnText}>Close</Text>
              </TouchableOpacity>
            </View>
          </View>
        </Modal>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#0F0F0F',
  },
  scrollBody: {
    padding: 16,
    paddingBottom: 40,
  },
  staffCard: {
    backgroundColor: '#1E1E1E',
    borderRadius: 16,
    padding: 16,
    borderWidth: 1,
    borderColor: 'rgba(212, 175, 55, 0.25)',
    marginBottom: 16,
  },
  staffRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  avatarWrap: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: 'rgba(212, 175, 55, 0.15)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  roleBadgeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  staffName: {
    fontSize: 16,
    fontWeight: '800',
    color: '#FFF',
  },
  badge: {
    backgroundColor: 'rgba(212, 175, 55, 0.2)',
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 6,
  },
  badgeText: {
    color: Colors.gold,
    fontSize: 11,
    fontWeight: '700',
  },
  branchText: {
    fontSize: 12,
    color: '#888',
    marginTop: 2,
  },
  logoutBtn: {
    padding: 8,
  },
  tabSwitch: {
    flexDirection: 'row',
    backgroundColor: '#121212',
    borderRadius: 10,
    padding: 4,
    marginTop: 14,
    gap: 4,
  },
  switchBtn: {
    flex: 1,
    paddingVertical: 8,
    alignItems: 'center',
    borderRadius: 8,
  },
  switchBtnActive: {
    backgroundColor: '#2A2A2A',
  },
  switchText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#888',
  },
  switchTextActive: {
    color: '#FFF',
    fontWeight: '800',
  },
  sectionWrap: {
    gap: 14,
  },
  subTabRow: {
    flexDirection: 'row',
    gap: 8,
  },
  subTabBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#1E1E1E',
    paddingVertical: 10,
    borderRadius: 10,
    gap: 6,
    borderWidth: 1,
    borderColor: '#333',
  },
  subTabBtnActive: {
    backgroundColor: Colors.primary,
    borderColor: Colors.primary,
  },
  subTabBtnText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#AAA',
  },
  subTabBtnTextActive: {
    color: '#FFF',
  },
  cardBox: {
    backgroundColor: '#1A1A1A',
    borderRadius: 14,
    padding: 16,
    borderWidth: 1,
    borderColor: '#2E2E2E',
  },
  cardBoxHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 4,
  },
  cardBoxTitle: {
    fontFamily: FontFamily.bold,
    fontSize: 20,
    fontWeight: '700',
    color: '#FFF',
  },
  cardBoxSubtitle: {
    fontFamily: FontFamily.regular,
    fontSize: 14,
    color: '#888',
    marginBottom: 14,
  },
  fieldLabel: {
    fontFamily: FontFamily.semibold,
    fontSize: 14,
    fontWeight: '600',
    color: '#BBB',
    marginBottom: 6,
  },
  textInput: {
    fontFamily: FontFamily.regular,
    backgroundColor: '#111',
    borderWidth: 1,
    borderColor: '#333',
    borderRadius: 8,
    paddingHorizontal: 12,
    height: 40,
    color: '#FFF',
    fontSize: 14,
    marginBottom: 12,
  },
  inputRow: {
    flexDirection: 'row',
  },
  branchMiniChip: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 16,
    backgroundColor: '#262626',
    marginRight: 6,
    borderWidth: 1,
    borderColor: '#3A3A3A',
  },
  branchMiniChipActive: {
    backgroundColor: Colors.primary,
    borderColor: Colors.primary,
  },
  branchMiniChipText: {
    fontSize: 11,
    fontWeight: '600',
    color: '#AAA',
  },
  branchMiniChipTextActive: {
    color: '#FFF',
  },
  amountChipsRow: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 14,
  },
  amtChip: {
    flex: 1,
    paddingVertical: 8,
    alignItems: 'center',
    borderRadius: 8,
    backgroundColor: '#262626',
    borderWidth: 1,
    borderColor: '#3A3A3A',
  },
  amtChipActive: {
    backgroundColor: Colors.goldDark,
    borderColor: Colors.goldDark,
  },
  amtChipText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#AAA',
  },
  amtChipTextActive: {
    color: '#FFF',
  },
  attributionBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#062817',
    padding: 10,
    borderRadius: 8,
    marginBottom: 14,
  },
  attributionBoxText: {
    fontSize: 11,
    color: '#34D399',
    fontWeight: '600',
    flex: 1,
  },
  actionBtn: {
    backgroundColor: Colors.primary,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 12,
    borderRadius: 10,
    gap: 8,
  },
  actionBtnText: {
    color: '#FFF',
    fontSize: 14,
    fontWeight: '800',
  },
  searchRow: {
    flexDirection: 'row',
    gap: 8,
    alignItems: 'center',
    marginBottom: 10,
  },
  searchIconBtn: {
    backgroundColor: Colors.primary,
    padding: 12,
    borderRadius: 8,
  },
  schemeSearchResultCard: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: '#222',
    padding: 12,
    borderRadius: 8,
    marginBottom: 8,
    borderWidth: 1,
    borderColor: '#333',
  },
  searchResultSchemeNo: {
    fontSize: 14,
    fontWeight: '800',
    color: Colors.gold,
  },
  searchResultCustName: {
    fontSize: 12,
    fontWeight: '600',
    color: '#FFF',
    marginTop: 2,
  },
  searchResultSub: {
    fontSize: 11,
    color: '#888',
    marginTop: 2,
  },
  paymentEntryBox: {
    backgroundColor: '#222',
    padding: 14,
    borderRadius: 10,
    marginTop: 10,
    borderWidth: 1,
    borderColor: Colors.primary,
  },
  paymentEntryHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 4,
  },
  paymentEntrySchemeNo: {
    fontSize: 15,
    fontWeight: '800',
    color: Colors.gold,
  },
  payCustText: {
    fontSize: 12,
    color: '#BBB',
    marginBottom: 12,
  },
  installmentHighlightBox: {
    backgroundColor: '#151515',
    padding: 12,
    borderRadius: 8,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 14,
  },
  installmentHighlightLabel: {
    fontSize: 12,
    color: '#AAA',
  },
  installmentHighlightAmount: {
    fontSize: 16,
    fontWeight: '800',
    color: '#FFF',
  },
  payModeRow: {
    flexDirection: 'row',
    gap: 6,
    marginBottom: 12,
  },
  payModeBtn: {
    flex: 1,
    paddingVertical: 8,
    alignItems: 'center',
    borderRadius: 6,
    backgroundColor: '#181818',
    borderWidth: 1,
    borderColor: '#333',
  },
  payModeBtnActive: {
    backgroundColor: Colors.primary,
    borderColor: Colors.primary,
  },
  payModeBtnText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#888',
  },
  payModeBtnTextActive: {
    color: '#FFF',
  },
  historyFilterRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },
  toggleRow: {
    flexDirection: 'row',
    backgroundColor: '#111',
    borderRadius: 6,
    padding: 2,
  },
  toggleBtn: {
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 4,
  },
  toggleBtnActive: {
    backgroundColor: '#333',
  },
  toggleBtnText: {
    fontSize: 11,
    color: '#888',
  },
  toggleBtnTextActive: {
    color: '#FFF',
    fontWeight: '700',
  },
  historyTotalBanner: {
    backgroundColor: '#262626',
    padding: 12,
    borderRadius: 8,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },
  historyTotalLabel: {
    fontSize: 12,
    color: '#AAA',
  },
  historyTotalAmount: {
    fontSize: 16,
    fontWeight: '800',
    color: Colors.gold,
  },
  historyItemRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: '#262626',
  },
  historyReceiptNo: {
    fontSize: 13,
    fontWeight: '800',
    color: Colors.gold,
  },
  historyCust: {
    fontSize: 12,
    color: '#FFF',
    marginTop: 2,
  },
  historySub: {
    fontSize: 10,
    color: '#777',
    marginTop: 2,
  },
  historyAmount: {
    fontSize: 13,
    fontWeight: '700',
    color: '#FFF',
  },
  historyGold: {
    fontSize: 11,
    fontWeight: '700',
    color: Colors.goldDark,
    marginTop: 2,
  },
  emptyText: {
    color: '#777',
    textAlign: 'center',
    marginVertical: 20,
    fontSize: 13,
  },
  reportHeaderRow: {
    marginBottom: 6,
  },
  fyBadgeText: {
    fontSize: 12,
    color: Colors.gold,
    fontWeight: '700',
    marginTop: 2,
  },
  kpiGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginTop: 10,
  },
  kpiCard: {
    width: '48%',
    backgroundColor: '#222',
    padding: 12,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#333',
  },
  kpiLabel: {
    fontSize: 10,
    fontWeight: '700',
    color: '#888',
    marginBottom: 4,
  },
  kpiVal: {
    fontSize: 16,
    fontWeight: '800',
    color: '#FFF',
  },
  kpiSub: {
    fontSize: 10,
    color: '#AAA',
    marginTop: 4,
  },
  performanceRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: '#222',
    padding: 10,
    borderRadius: 8,
    marginBottom: 6,
  },
  perfName: {
    fontSize: 13,
    fontWeight: '700',
    color: '#FFF',
  },
  perfCode: {
    fontSize: 10,
    color: Colors.gold,
  },
  perfCount: {
    fontSize: 13,
    fontWeight: '800',
    color: '#FFF',
  },
  perfSub: {
    fontSize: 10,
    color: '#888',
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.7)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 20,
  },
  receiptModalContent: {
    backgroundColor: '#1E1E1E',
    borderRadius: 16,
    padding: 22,
    alignItems: 'center',
    width: '100%',
    maxWidth: 360,
    borderWidth: 1,
    borderColor: Colors.primary,
  },
  receiptTitle: {
    fontSize: 17,
    fontWeight: '800',
    color: '#FFF',
    marginTop: 10,
  },
  receiptNoText: {
    fontSize: 15,
    fontWeight: '800',
    color: Colors.gold,
    marginTop: 4,
  },
  receiptSubtitle: {
    fontSize: 12,
    color: '#888',
    marginTop: 2,
    marginBottom: 12,
  },
  receiptDetailsBox: {
    backgroundColor: '#141414',
    padding: 12,
    borderRadius: 10,
    width: '100%',
    marginTop: 10,
    gap: 8,
  },
  receiptRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  receiptLabel: {
    fontSize: 12,
    color: '#888',
  },
  receiptVal: {
    fontSize: 12,
    fontWeight: '600',
    color: '#FFF',
  },
  receiptCloseBtn: {
    backgroundColor: Colors.primary,
    width: '100%',
    paddingVertical: 12,
    borderRadius: 8,
    alignItems: 'center',
    marginTop: 16,
  },
  receiptCloseBtnText: {
    color: '#FFF',
    fontSize: 14,
    fontWeight: '700',
  },
});
