import React, { useState, useEffect, useRef, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Image,
  TouchableOpacity,
  Linking,
  ScrollView,
  useWindowDimensions,
  TextInput,
  Alert,
  ActivityIndicator,
  Platform,
  Share,
} from 'react-native';
import { Colors, FontFamily } from '../theme/colors';
import {
  Phone,
  Sparkles,
  TrendingUp,
  Coins,
  Calendar,
  FileText,
  ChevronDown,
  ChevronUp,
  Award,
  Calculator,
  HelpCircle,
  Lock,
  Unlock,
  CreditCard,
  Download,
  AlertTriangle,
  RefreshCw,
  PlusCircle,
  Bell,
  XCircle,
} from 'lucide-react-native';
import { useAuthStore } from '../store/useAuthStore';
import { useSchemeReminderStore } from '../store/useSchemeReminderStore';
import {
  schemesApi,
  BranchItem,
  SchemeConfig,
  SchemeSummary,
  SchemePassbook,
  InstallmentRecord,
  RazorpayOrderInit,
  GoldAccumulationRates,
} from '../services/schemesApi';
import { productsApi } from '../services/productsApi';
import { useRouter, useFocusEffect } from 'expo-router';
import {
  SCHEME_STEPS,
  SCHEME_HIGHLIGHT_BENEFITS,
  SCHEME_TIMELINE_EXAMPLE,
  AIB_HISTORY_URL,
  ILLUSTRATIVE_MONTHLY_SAVINGS,
  ILLUSTRATIVE_TABLE_MONTHS,
  buildIllustrativeRows,
  SCHEME_FAQS,
  CONTACT_NUMBERS,
  DEFAULT_TODAY_RATE_PER_10GM,
  calculateSuvarnaSamruddhiBenefit,
} from '../constants/suvarna-samruddhi-data';
import { GoldSipEnrollmentSection } from './gold-sip/GoldSipEnrollmentSection';
import {
  RazorpayCheckoutModal,
  CancelSchemeModal,
  InstallmentReceiptModal,
} from './gold-sip/GoldSipModals';

const formatINR = (value: number): string => `₹${Math.round(value).toLocaleString('en-IN')}`;
const formatShortDate = (iso: string | null | undefined): string => {
  if (!iso) return 'Pending Activation';
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return '-';
  return dt.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
};

const STATUS_BADGE_MAP: Record<string, { label: string; bg: string; fg: string }> = {
  PAYMENT_PENDING: { label: 'Payment Pending', bg: '#FEF3C7', fg: '#92400E' },
  ACTIVE: { label: 'Active', bg: '#DCFCE7', fg: '#166534' },
  COMPLETED: { label: 'Completed', bg: '#DBEAFE', fg: '#1E40AF' },
  MATURED: { label: 'Matured', bg: '#F3E8FF', fg: '#6B21A8' },
  CANCELLATION_REQUESTED: { label: 'Cancellation Requested', bg: '#FFEDD5', fg: '#9A3412' },
  CANCELLED: { label: 'Cancelled', bg: '#FEE2E2', fg: '#991B1B' },
};

export function GoldSipDashboardScreen() {
  const router = useRouter();
  const scrollViewRef = useRef<ScrollView>(null);
  const [calculatorOffsetY, setCalculatorOffsetY] = useState<number>(0);
  const [enrollOffsetY, setEnrollOffsetY] = useState<number>(0);
  // Set when a button asks to jump to the "open Gold SIP" form; the scroll happens once the form has laid out
  const pendingScrollToFormRef = useRef(false);

  const { width: windowWidth } = useWindowDimensions();
  const bannerWidth = Math.max(280, (windowWidth > 0 ? windowWidth : 360) - 32);
  const bannerHeight = Math.round(bannerWidth / (1967 / 799));

  const { isAuthenticated } = useAuthStore();

  // Remote config & branches
  const [config, setConfig] = useState<SchemeConfig | null>(null);
  const [branches, setBranches] = useState<BranchItem[]>([]);
  const [loadingInit, setLoadingInit] = useState<boolean>(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [accumulationRates, setAccumulationRates] = useState<GoldAccumulationRates | null>(null);
  const [accumulationLoading, setAccumulationLoading] = useState<boolean>(true);

  // Enrollment form state (Predefined only — no free-text typing)
  const [selectedBranchId, setSelectedBranchId] = useState<string>('');
  const [selectedAmount, setSelectedAmount] = useState<number>(1000);
  const [termsAccepted, setTermsAccepted] = useState<boolean>(false);
  const [enrolling, setEnrolling] = useState<boolean>(false);
  const [showNewSipForm, setShowNewSipForm] = useState<boolean>(false);

  // Customer enrolled SIPs (supports multiple SIPs cleanly)
  const [mySchemes, setMySchemes] = useState<SchemeSummary[]>([]);
  const [selectedSchemeId, setSelectedSchemeId] = useState<string | null>(null);
  const [statementData, setStatementData] = useState<{
    scheme: SchemeSummary;
    customer: { id: string; name: string; phone: string };
    passbook: SchemePassbook;
  } | null>(null);
  const [loadingStatement, setLoadingStatement] = useState<boolean>(false);

  // Pre-activation amount change state
  const [editingPreLockAmount, setEditingPreLockAmount] = useState<boolean>(false);
  const [updatingAmount, setUpdatingAmount] = useState<boolean>(false);

  // Razorpay / Sandbox payment state
  const [activeOrder, setActiveOrder] = useState<RazorpayOrderInit | null>(null);
  const [activePaySchemeId, setActivePaySchemeId] = useState<string | null>(null);
  const [selectedPayMode, setSelectedPayMode] = useState<'RAZORPAY' | 'UPI' | 'CARD' | 'NET_BANKING'>('UPI');
  const [processingPayment, setProcessingPayment] = useState<boolean>(false);

  // Receipt & PDF state
  const [selectedReceiptInst, setSelectedReceiptInst] = useState<InstallmentRecord | null>(null);
  const [downloadingPdf, setDownloadingPdf] = useState<boolean>(false);

  // Cancellation modal state
  const [showCancelModal, setShowCancelModal] = useState<boolean>(false);
  const [cancelAck, setCancelAck] = useState<boolean>(false);
  const [cancelReason, setCancelReason] = useState<string>('');
  const [submittingCancel, setSubmittingCancel] = useState<boolean>(false);

  // Illustrative Calculator state (from HTML)
  const [calcMonthlyText, setCalcMonthlyText] = useState<string>('5000');
  const [calcRateText, setCalcRateText] = useState<string>(String(DEFAULT_TODAY_RATE_PER_10GM));
  const [liveRateSourceLabel, setLiveRateSourceLabel] = useState<string>('Default illustrative rate');
  const [openFaqIndex, setOpenFaqIndex] = useState<number | null>(0);

  const loadStatement = useCallback(async (schemeId: string) => {
    setLoadingStatement(true);
    try {
      const data = await schemesApi.getSchemeStatement(schemeId);
      setStatementData(data);
    } catch (err: any) {
      Alert.alert('Load Error', err.response?.data?.message || 'Unable to load Gold SIP ledger.');
    } finally {
      setLoadingStatement(false);
    }
  }, []);

  const loadMySchemes = useCallback(
    async (preferredSchemeId?: string) => {
      try {
        const list = await schemesApi.getMySchemes();
        setMySchemes(list);
        // Keep the header reminder banner and phone reminders in step with payments made here
        void useSchemeReminderStore.getState().refresh({ isAuthenticated: true, force: true });
        if (list.length > 0) {
          const targetId =
            preferredSchemeId && list.some((s) => s.id === preferredSchemeId)
              ? preferredSchemeId
              : list[0].id;
          setSelectedSchemeId(targetId);
          await loadStatement(targetId);
        } else {
          setSelectedSchemeId(null);
          setStatementData(null);
        }
      } catch (err: any) {
        setLoadError(err.response?.data?.message || 'Failed to load your Gold SIP accounts.');
      }
    },
    [loadStatement]
  );

  const loadInitialData = useCallback(async () => {
    setLoadingInit(true);
    setLoadError(null);
    try {
      const [cfg, branchList] = await Promise.all([
        schemesApi.getSchemeConfig('SUVARNA_SAMRUDDHI'),
        schemesApi.getBranches(),
      ]);
      setConfig(cfg);
      setBranches(branchList);
      if (branchList.length > 0) {
        setSelectedBranchId((prev) => prev || branchList[0].id);
      }
      if (cfg?.allowedAmounts?.length) {
        setSelectedAmount(cfg.allowedAmounts[0]);
      }

      // Fetch live 22K rate for illustrative calculator
      try {
        const rates = await productsApi.getLiveRates();
        const gold22k = rates.find(
          (r) => r.purity?.toUpperCase() === '22K' && r.metal.toLowerCase().includes('gold')
        );
        if (gold22k && gold22k.ratePerGram > 0) {
          // ratePerGram is per gram; the calculator works per 10 gm
          const normalized = Math.round(gold22k.ratePerGram * 10);
          setCalcRateText(String(normalized));
          setLiveRateSourceLabel(`Pre-filled from live 22K rate (₹${normalized.toLocaleString('en-IN')} / 10 gm)`);
        }
      } catch {
        // Keep fallback 13920 for illustrative calculator
      }
    } catch (err: any) {
      setLoadError(err.response?.data?.message || 'Unable to connect to Sara Gold SIP service. Please retry.');
    } finally {
      setLoadingInit(false);
    }
  }, []);

  useEffect(() => {
    const timer = setTimeout(() => {
      void loadInitialData();
    }, 0);
    return () => clearTimeout(timer);
  }, [loadInitialData]);

  // India-wide 22K monthly averages (All India Bullion) for the illustrative table
  useEffect(() => {
    let active = true;
    schemesApi
      .getGoldAccumulationRates()
      .then((data) => {
        if (active) setAccumulationRates(data);
      })
      .catch(() => {
        // Rows stay as "Rate unavailable"; no rate is guessed
      })
      .finally(() => {
        if (active) setAccumulationLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  useFocusEffect(
    useCallback(() => {
      let active = true;
      schemesApi
        .getBranches()
        .then((branchList) => {
          if (!active || branchList.length === 0) return;
          setBranches(branchList);
          setSelectedBranchId((prev) =>
            prev && branchList.some((b) => b.id === prev) ? prev : branchList[0].id
          );
        })
        .catch(() => {
          // Retain last loaded branches if offline
        });
      return () => {
        active = false;
      };
    }, [])
  );

  useEffect(() => {
    const timer = setTimeout(() => {
      if (isAuthenticated) {
        void loadMySchemes();
      } else {
        setMySchemes([]);
        setSelectedSchemeId(null);
        setStatementData(null);
      }
    }, 0);
    return () => clearTimeout(timer);
  }, [isAuthenticated, loadMySchemes]);

  const handleSelectSchemeTab = async (schemeId: string) => {
    setSelectedSchemeId(schemeId);
    setEditingPreLockAmount(false);
    await loadStatement(schemeId);
  };

  const handleOpenRazorpayForInstallment = async (schemeId: string, installmentNumber: number) => {
    try {
      const order = await schemesApi.initiateRazorpayOrder(schemeId, installmentNumber, 'RAZORPAY');
      setActivePaySchemeId(schemeId);
      setActiveOrder(order);
    } catch (err: any) {
      Alert.alert(
        'Payment Initiation Failed',
        err.response?.data?.message || 'Unable to create Razorpay order.'
      );
    }
  };

  const handleEnrollAndPay = async () => {
    if (!isAuthenticated) {
      router.push('/(auth)/login-phone');
      return;
    }
    if (!selectedBranchId) {
      Alert.alert('Branch Required', 'Please select your preferred showroom branch.');
      return;
    }
    if (!termsAccepted) {
      Alert.alert('Terms Required', 'Please accept the scheme terms and cancellation conditions to continue.');
      return;
    }

    setEnrolling(true);
    try {
      const res = await schemesApi.selfEnroll({
        branch_id: selectedBranchId,
        monthly_installment: selectedAmount,
        terms_accepted: true,
      });
      const newScheme: SchemeSummary = res.data;
      setShowNewSipForm(false);
      setTermsAccepted(false);
      await loadMySchemes(newScheme.id);
      await handleOpenRazorpayForInstallment(newScheme.id, 1);
    } catch (err: any) {
      Alert.alert('Enrollment Error', err.response?.data?.message || 'Enrollment failed.');
    } finally {
      setEnrolling(false);
    }
  };

  const handleVerifyRazorpaySuccess = async () => {
    if (!activeOrder || !activePaySchemeId) return;
    setProcessingPayment(true);
    try {
      const mockSig = `sig_${activeOrder.orderId}`;
      const payId = `pay_rzp_${Date.now()}`;
      const res = await schemesApi.verifyRazorpayPayment({
        scheme_id: activePaySchemeId,
        installment_number: activeOrder.installmentNumber,
        razorpay_order_id: activeOrder.orderId,
        razorpay_payment_id: payId,
        razorpay_signature: mockSig,
        payment_mode: selectedPayMode,
      });
      setActiveOrder(null);
      setActivePaySchemeId(null);
      await loadMySchemes(res.data?.schemeId || activePaySchemeId);
      Alert.alert(
        'Payment Successful',
        `Receipt ${res.data?.receiptNumber}: Credited ${res.data?.goldWeightCreditedGm?.toFixed(3)} gm (22K).`
      );
    } catch (err: any) {
      Alert.alert('Verification Failed', err.response?.data?.message || 'Could not verify payment.');
    } finally {
      setProcessingPayment(false);
    }
  };

  const handleSimulateRazorpayFailure = async () => {
    if (!activeOrder || !activePaySchemeId) return;
    setProcessingPayment(true);
    try {
      await schemesApi.recordPaymentFailure({
        scheme_id: activePaySchemeId,
        installment_number: activeOrder.installmentNumber,
        gateway_order_id: activeOrder.orderId,
        failure_reason: 'Customer cancelled or bank authorization failed in Razorpay checkout',
      });
      const schemeToReload = activePaySchemeId;
      setActiveOrder(null);
      setActivePaySchemeId(null);
      await loadMySchemes(schemeToReload);
      Alert.alert(
        'Payment Attempt Failed',
        'No gold weight was credited and your scheme remains open to retry or adjust before 1st payment.'
      );
    } catch (err: any) {
      Alert.alert('Error', err.response?.data?.message || 'Failed to record attempt.');
    } finally {
      setProcessingPayment(false);
    }
  };

  const handleChangePreLockAmount = async (newAmt: number) => {
    if (!selectedSchemeId) return;
    setUpdatingAmount(true);
    try {
      await schemesApi.updatePreActivationAmount(selectedSchemeId, newAmt);
      setEditingPreLockAmount(false);
      await loadMySchemes(selectedSchemeId);
    } catch (err: any) {
      Alert.alert('Cannot Update Amount', err.response?.data?.message || 'Update failed.');
    } finally {
      setUpdatingAmount(false);
    }
  };

  const handleDownloadStatementPdf = async () => {
    if (!statementData) return;
    setDownloadingPdf(true);
    try {
      // Opens a short-lived signed link; the phone's browser saves the PDF
      await schemesApi.downloadStatementPdf(statementData.scheme.id, statementData.scheme.schemeNumber);
    } catch (err: any) {
      Alert.alert('Download Error', err.response?.data?.message || 'Unable to download the PDF statement. Please try again.');
    } finally {
      setDownloadingPdf(false);
    }
  };

  const handleConfirmCancellation = async () => {
    if (!statementData || !cancelAck) return;
    setSubmittingCancel(true);
    try {
      const res = await schemesApi.requestCancellation(
        statementData.scheme.id,
        cancelAck,
        cancelReason.trim() || undefined
      );
      setShowCancelModal(false);
      setCancelAck(false);
      setCancelReason('');
      await loadMySchemes(statementData.scheme.id);
      Alert.alert('Cancellation Requested', res.message);
    } catch (err: any) {
      Alert.alert('Request Failed', err.response?.data?.message || 'Unable to submit cancellation.');
    } finally {
      setSubmittingCancel(false);
    }
  };

  const handleTopEnrollPress = () => {
    if (!isAuthenticated) {
      router.push('/(auth)/login-phone');
      return;
    }
    openNewSipForm();
  };

  const scrollToEnrollForm = (y: number) => {
    scrollViewRef.current?.scrollTo({ y: Math.max(0, y - 12), animated: true });
  };

  /** Show the "open Gold SIP" form and scroll down to it (waits for layout if it was hidden). */
  const openNewSipForm = () => {
    if (showNewSipForm || mySchemes.length === 0) {
      scrollToEnrollForm(enrollOffsetY);
      return;
    }
    pendingScrollToFormRef.current = true;
    setShowNewSipForm(true);
  };

  const scrollToCalculator = () => {
    scrollViewRef.current?.scrollTo({ y: Math.max(0, calculatorOffsetY - 12), animated: true });
  };

  // Interactive HTML illustrative calculator values
  const parsedCalcMonthly = Number(calcMonthlyText.replace(/[^0-9]/g, ''));
  const parsedCalcRate = Number(calcRateText.replace(/[^0-9.]/g, ''));
  const calcResult = calculateSuvarnaSamruddhiBenefit(parsedCalcMonthly, parsedCalcRate);
  const illustrativeRows = buildIllustrativeRows(accumulationRates?.months);
  const illustrativeTotalGold = illustrativeRows.reduce((sum, r) => sum + (r.goldWeightGm ?? 0), 0);
  const illustrativeUnavailable = illustrativeRows.filter((r) => r.ratePer10Gm === null).length;
  const illustrativeHasPartial = illustrativeRows.some((r) => r.status === 'partial');
  const illustrativeLastUpdated = accumulationRates?.last_synced_at
    ? new Date(accumulationRates.last_synced_at).toLocaleString('en-IN', {
        timeZone: 'Asia/Kolkata',
        day: 'numeric',
        month: 'short',
        year: 'numeric',
        hour: 'numeric',
        minute: '2-digit',
      }) + ' IST'
    : null;

  const activeScheme = statementData?.scheme || null;
  const activePassbook = statementData?.passbook || null;
  const allowedAmounts = config?.allowedAmounts || Array.from({ length: 20 }, (_, i) => (i + 1) * 1000);
  const statusBadge = activeScheme
    ? STATUS_BADGE_MAP[activeScheme.status] || {
        label: activeScheme.status,
        bg: '#E5E7EB',
        fg: '#374151',
      }
    : null;

  return (
    <ScrollView ref={scrollViewRef} style={styles.screen} contentContainerStyle={styles.container}>
      {/* Banner */}
      <View style={[styles.bannerCard, { height: bannerHeight }]}>
        <Image
          source={require('../../assets/images/scheme-banner-home/SARA-Suvarna-Samruddhi-Gold-Savings-Banner.png')}
          style={[styles.bannerImage, { height: bannerHeight }]}
          resizeMode="contain"
        />
      </View>

      {/* Hero Header */}
      <View style={styles.heroCard}>
        <Text style={styles.heroBrand}>✦ SARA JEWELLERS ✦</Text>
        <Text style={styles.heroTitle}>
          Sara Suvarna <Text style={styles.heroTitleGold}>Samruddhi</Text> — Gold SIP
        </Text>
        <Text style={styles.heroSubtitle}>
          Book 22K gold across 10 fixed monthly installments (same date every month) and enjoy an 80% showroom-paid maturity benefit.
        </Text>
        <View style={styles.heroButtonsRow}>
          <TouchableOpacity style={styles.heroCtaBtn} onPress={scrollToCalculator} activeOpacity={0.88}>
            <Text style={styles.heroCtaBtnText}>Calculate Golden Benefits →</Text>
          </TouchableOpacity>
          <TouchableOpacity style={styles.heroEnrollBtn} onPress={handleTopEnrollPress} activeOpacity={0.88}>
            <Text style={styles.heroEnrollBtnText}>
              {isAuthenticated && mySchemes.length > 0 ? '+ Open New Gold SIP' : 'Enroll in Scheme Now'}
            </Text>
          </TouchableOpacity>
        </View>
      </View>

      {/* Error / Retry State */}
      {loadError && (
        <View style={styles.errorBanner}>
          <AlertTriangle size={18} color={Colors.error} />
          <Text style={styles.errorBannerText}>{loadError}</Text>
          <TouchableOpacity onPress={loadInitialData} style={styles.retryPill}>
            <RefreshCw size={13} color="#FFF" />
            <Text style={styles.retryPillText}>Retry</Text>
          </TouchableOpacity>
        </View>
      )}

      {loadingInit && (
        <View style={styles.loadingBox}>
          <ActivityIndicator size="small" color={Colors.primary} />
          <Text style={styles.loadingText}>Loading live Sara Gold SIP rules...</Text>
        </View>
      )}

      {/* Enrolled Customer Gold SIP Switcher + 8-Section Dashboard */}
      {isAuthenticated && mySchemes.length > 0 && (
        <View style={styles.dashboardWrap}>
          {/* Multiple SIP Tabs */}
          <View style={styles.sipSwitcherHeader}>
            <View style={styles.sectionHeaderRow}>
              <Award size={18} color={Colors.gold} />
              <Text style={styles.sectionHeaderTitle}>My Gold SIPs ({mySchemes.length})</Text>
            </View>
            <TouchableOpacity
              style={styles.addSipBtn}
              onPress={() => (showNewSipForm ? setShowNewSipForm(false) : openNewSipForm())}
            >
              <PlusCircle size={15} color={Colors.primary} />
              <Text style={styles.addSipBtnText}>{showNewSipForm ? 'Hide Form' : 'New SIP'}</Text>
            </TouchableOpacity>
          </View>

          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.sipTabsScroll}>
            {mySchemes.map((s) => {
              const active = s.id === selectedSchemeId;
              return (
                <TouchableOpacity
                  key={s.id}
                  style={[styles.sipTabChip, active && styles.sipTabChipActive]}
                  onPress={() => handleSelectSchemeTab(s.id)}
                >
                  <Text style={[styles.sipTabNumber, active && styles.sipTabTextActive]}>
                    {s.schemeNumber}
                  </Text>
                  <Text style={[styles.sipTabSub, active && styles.sipTabSubActive]}>
                    {formatINR(s.monthlyInstallment)}/mo • {s.totalInstallmentsPaid}/10
                  </Text>
                </TouchableOpacity>
              );
            })}
          </ScrollView>

          {loadingStatement || !activeScheme || !activePassbook ? (
            <View style={styles.loadingBox}>
              <ActivityIndicator color={Colors.primary} />
              <Text style={styles.loadingText}>Loading verified SIP ledger...</Text>
            </View>
          ) : (
            <>
              {/* 1. SCHEME OVERVIEW */}
              <View style={styles.dashCard}>
                <View style={styles.dashHeader}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.dashEyebrow}>1. SCHEME OVERVIEW</Text>
                    <Text style={styles.dashTitle}>Sara Suvarna Samruddhi — Gold SIP</Text>
                    <Text style={styles.dashSchemeId}>
                      {activeScheme.schemeNumber} • {activeScheme.branch.name}
                    </Text>
                  </View>
                  {statusBadge && (
                    <View style={[styles.statusBadge, { backgroundColor: statusBadge.bg }]}>
                      <Text style={[styles.statusBadgeText, { color: statusBadge.fg }]}>
                        {statusBadge.label}
                      </Text>
                    </View>
                  )}
                </View>

                {/* Progress Bar */}
                <View style={styles.progressSection}>
                  <View style={styles.progressLabelsRow}>
                    <Text style={styles.progressLabel}>
                      Installment Progress: {activePassbook.installmentsPaid} / {activePassbook.totalInstallments}
                    </Text>
                    <Text style={styles.progressPct}>{activePassbook.progressPercent}%</Text>
                  </View>
                  <View style={styles.progressTrack}>
                    <View
                      style={[styles.progressFill, { width: `${activePassbook.progressPercent}%` }]}
                    />
                  </View>
                </View>

                {/* Locked / Pre-Activation Amount */}
                <View style={styles.lockRow}>
                  <View style={styles.lockLeft}>
                    {activeScheme.isAmountLocked ? (
                      <Lock size={14} color={Colors.primary} />
                    ) : (
                      <Unlock size={14} color={Colors.warning} />
                    )}
                    <Text style={styles.lockText}>
                      Monthly Installment: <Text style={styles.bold}>{formatINR(activeScheme.monthlyInstallment)}</Text>{' '}
                      ({activeScheme.isAmountLocked ? 'Locked after 1st payment' : 'Unlocked until 1st payment'})
                    </Text>
                  </View>
                  {!activeScheme.isAmountLocked && activeScheme.totalInstallmentsPaid === 0 && (
                    <TouchableOpacity onPress={() => setEditingPreLockAmount((p) => !p)}>
                      <Text style={styles.changeAmountLink}>
                        {editingPreLockAmount ? 'Done' : 'Change'}
                      </Text>
                    </TouchableOpacity>
                  )}
                </View>

                {editingPreLockAmount && !activeScheme.isAmountLocked && (
                  <View style={styles.preLockPicker}>
                    <Text style={styles.preLockHint}>Select new monthly SIP amount before 1st payment:</Text>
                    <View style={styles.preLockGrid}>
                      {allowedAmounts.map((amt) => (
                        <TouchableOpacity
                          key={amt}
                          style={[
                            styles.miniChip,
                            amt === activeScheme.monthlyInstallment && styles.miniChipActive,
                          ]}
                          disabled={updatingAmount}
                          onPress={() => handleChangePreLockAmount(amt)}
                        >
                          <Text
                            style={[
                              styles.miniChipText,
                              amt === activeScheme.monthlyInstallment && styles.miniChipTextActive,
                            ]}
                          >
                            ₹{amt.toLocaleString('en-IN')}
                          </Text>
                        </TouchableOpacity>
                      ))}
                    </View>
                  </View>
                )}

                <View style={styles.metricsGrid}>
                  <View style={styles.metricBox}>
                    <Text style={styles.metricLbl}>Total Paid</Text>
                    <Text style={styles.metricVal}>{formatINR(activePassbook.totalAmountPaid)}</Text>
                  </View>
                  <View style={styles.metricBox}>
                    <Text style={styles.metricLbl}>Remaining</Text>
                    <Text style={styles.metricVal}>{formatINR(activePassbook.remainingAmount)}</Text>
                  </View>
                  <View style={styles.metricBox}>
                    <Text style={styles.metricLbl}>Start Date</Text>
                    <Text style={styles.metricVal}>{formatShortDate(activePassbook.startDate)}</Text>
                  </View>
                  <View style={styles.metricBox}>
                    <Text style={styles.metricLbl}>
                      {activePassbook.isCompleted ? 'Maturity Date' : 'Next Due Date'}
                    </Text>
                    <Text style={styles.metricVal}>
                      {activePassbook.isCompleted
                        ? formatShortDate(activePassbook.maturityDate)
                        : activePassbook.upcomingPayment
                          ? formatShortDate(activePassbook.upcomingPayment.dueDate)
                          : '-'}
                    </Text>
                  </View>
                </View>
              </View>

              {/* 2. GOLD ACCUMULATION & BENEFITS */}
              <View style={styles.dashCard}>
                <Text style={styles.dashEyebrow}>2. GOLD ACCUMULATION & BENEFITS</Text>
                <Text style={styles.dashTitle}>Your Verified 22K Ledger</Text>

                {activePassbook.isCancelled ? (
                  <View style={styles.warningCard}>
                    <Text style={styles.warningCardTitle}>
                      {activeScheme.status === 'CANCELLATION_REQUESTED'
                        ? 'Cancellation Requested — Pending Admin Approval'
                        : 'Scheme Cancelled'}
                    </Text>
                    <Text style={styles.warningCardBody}>
                      Per scheme terms, accumulated gold weight and the 80% showroom benefit do not apply. Eligible principal refund (0% deductions):{' '}
                      <Text style={styles.bold}>{formatINR(activePassbook.refundEligibleAmountINR)}</Text>.
                    </Text>
                  </View>
                ) : (
                  <View style={styles.ledgerBox}>
                    <View style={styles.ledgerRow}>
                      <Text style={styles.ledgerLbl}>Total Customer Amount Paid</Text>
                      <Text style={styles.ledgerVal}>{formatINR(activePassbook.totalAmountPaid)}</Text>
                    </View>
                    <View style={styles.ledgerRow}>
                      <Text style={styles.ledgerLbl}>Accumulated 22K Gold Weight</Text>
                      <Text style={[styles.ledgerVal, { color: Colors.gold, fontWeight: '800' }]}>
                        {activePassbook.totalGoldAccumulatedGm.toFixed(3)} gm
                      </Text>
                    </View>
                    <View style={styles.ledgerRow}>
                      <Text style={styles.ledgerLbl}>Current 22K Gold Rate (per 10 gm)</Text>
                      <Text style={styles.ledgerVal}>
                        {formatINR(activePassbook.currentGoldRatePer10Gm)} / 10 gm
                      </Text>
                    </View>
                    <View style={styles.ledgerRow}>
                      <Text style={styles.ledgerLbl}>Current Value of Accumulated Gold</Text>
                      <Text style={styles.ledgerVal}>
                        {formatINR(activePassbook.currentGoldMarketValueINR)}
                      </Text>
                    </View>
                    <View style={styles.ledgerRow}>
                      <Text style={styles.ledgerLbl}>Gold Value Difference vs Paid</Text>
                      <Text style={styles.ledgerVal}>
                        {formatINR(activePassbook.currentGoldMarketValueINR - activePassbook.totalAmountPaid)}
                      </Text>
                    </View>
                    <View style={styles.ledgerRow}>
                      <Text style={[styles.ledgerLbl, { color: Colors.success, fontWeight: '700' }]}>
                        80% Showroom-Paid Benefit ({activePassbook.isBonusCredited ? 'Credited' : activeScheme.scheduleRule === 'PAYMENT_DATE' ? 'In the 11th month' : 'At 1st of month after maturity'})
                      </Text>
                      <Text style={[styles.ledgerVal, { color: Colors.success, fontWeight: '800' }]}>
                        +{formatINR(activePassbook.additionalMaturityBenefit80PctINR)}
                      </Text>
                    </View>
                    <View style={[styles.ledgerRow, { borderBottomWidth: 0, paddingTop: 10 }]}>
                      <Text style={styles.ledgerTotalLbl}>Total Estimated Scheme Value</Text>
                      <Text style={styles.ledgerTotalVal}>
                        {formatINR(activePassbook.totalEstimatedMaturityValueINR)}
                      </Text>
                    </View>
                  </View>
                )}
              </View>

              {/* 3. UPCOMING PAYMENT */}
              {activePassbook.upcomingPayment && (
                <View style={styles.dashCard}>
                  <Text style={styles.dashEyebrow}>3. UPCOMING PAYMENT</Text>
                  <View style={styles.upcomingHeader}>
                    <View>
                      <Text style={styles.upcomingTitle}>
                        Installment #{activePassbook.upcomingPayment.installmentNumber} of {activePassbook.totalInstallments}
                      </Text>
                      {activeScheme.scheduleRule === 'PAYMENT_DATE' ? (
                        activePassbook.upcomingPayment.installmentNumber > 1 && (
                          <Text style={styles.upcomingSub}>
                            Due {formatShortDate(activePassbook.upcomingPayment.windowStartDate)} · pay by{' '}
                            {formatShortDate(activePassbook.upcomingPayment.dueDate)}
                          </Text>
                        )
                      ) : (
                        <>
                          <Text style={styles.upcomingSub}>
                            Payable window: 1st – 10th (Due by {formatShortDate(activePassbook.upcomingPayment.dueDate)})
                          </Text>
                          <Text style={styles.upcomingGrace}>
                            Grace deadline: {formatShortDate(activePassbook.upcomingPayment.graceEndDate)} (15th)
                          </Text>
                        </>
                      )}
                    </View>
                    <Text style={styles.upcomingAmount}>
                      {formatINR(activePassbook.upcomingPayment.amount)}
                    </Text>
                  </View>

                  {activePassbook.upcomingPayment.reminderMessage && (
                    <View style={styles.reminderBanner}>
                      <Bell size={16} color="#92400E" />
                      <Text style={styles.reminderText}>
                        {activePassbook.upcomingPayment.reminderMessage}
                      </Text>
                    </View>
                  )}

                  <TouchableOpacity
                    style={styles.payNowBtn}
                    onPress={() =>
                      handleOpenRazorpayForInstallment(
                        activeScheme.id,
                        activePassbook.upcomingPayment!.installmentNumber
                      )
                    }
                    activeOpacity={0.88}
                  >
                    <CreditCard size={18} color="#FFF" />
                    <Text style={styles.payNowBtnText}>
                      Pay Installment #{activePassbook.upcomingPayment.installmentNumber} via Razorpay
                    </Text>
                  </TouchableOpacity>
                </View>
              )}

              {/* Completion / Maturity Banner when 10/10 paid */}
              {activePassbook.isCompleted && (
                <View style={styles.completedCard}>
                  <Text style={styles.completedTitle}>
                    {activePassbook.isMatured
                      ? 'Scheme Matured!'
                      : 'All 10 Installments Completed!'}
                  </Text>
                  <Text style={styles.completedBody}>
                    {activePassbook.isBonusCredited
                      ? `Your 80% showroom benefit (${formatINR(activePassbook.bonusCreditedAmount || activePassbook.additionalMaturityBenefit80PctINR)}) was credited on ${formatShortDate(activePassbook.bonusCreditedAt)}.`
                      : activeScheme.scheduleRule === 'PAYMENT_DATE'
                        ? `Your scheme matures on ${formatShortDate(activePassbook.maturityDate)}, and your 80% benefit (${formatINR(activePassbook.additionalMaturityBenefit80PctINR)}) is credited in the 11th month${activePassbook.maturityBenefit?.creditDate ? ` on ${formatShortDate(activePassbook.maturityBenefit.creditDate)}` : ''}.`
                        : `Your scheme updates to Matured on ${formatShortDate(activePassbook.maturityDate)} (last day of month), and your 80% benefit (${formatINR(activePassbook.additionalMaturityBenefit80PctINR)}) is credited on the 1st day of next month.`}
                  </Text>
                </View>
              )}

              {/* 4. PAYMENT HISTORY & ATTEMPTS */}
              <View style={styles.dashCard}>
                <Text style={styles.dashEyebrow}>4. PAYMENT HISTORY</Text>
                <Text style={styles.dashTitle}>10-Installment Schedule</Text>

                {activePassbook.installments.map((inst) => (
                  <View key={inst.installmentNumber} style={styles.instRow}>
                    <View style={styles.instLeft}>
                      <View
                        style={[
                          styles.instBadge,
                          inst.status === 'PAID' && styles.instBadgePaid,
                          inst.status === 'CANCELLED' && styles.instBadgeCancelled,
                        ]}
                      >
                        <Text
                          style={[
                            styles.instBadgeText,
                            inst.status === 'PAID' && { color: '#166534' },
                          ]}
                        >
                          #{inst.installmentNumber}
                        </Text>
                      </View>
                      <View>
                        <Text style={styles.instAmt}>{formatINR(inst.amount)}</Text>
                        {inst.status === 'PAID' ? (
                          <>
                            <Text style={styles.instMeta}>
                              {formatShortDate(inst.paidAt)} • {inst.paymentMode}
                            </Text>
                            <Text style={styles.instMeta}>
                              Rate: {formatINR(inst.goldRatePer10Gm || 0)}/10g • {inst.transactionRef || '-'}
                            </Text>
                          </>
                        ) : (
                          <Text style={styles.instPendingTxt}>
                            {inst.status === 'CANCELLED' ? 'Cancelled' : 'Due'}
                          </Text>
                        )}
                      </View>
                    </View>

                    <View style={styles.instRight}>
                      {inst.status === 'PAID' ? (
                        <>
                          <Text style={styles.instWeight}>+{inst.goldWeightGm.toFixed(3)} gm</Text>
                          <TouchableOpacity
                            onPress={() => setSelectedReceiptInst(inst)}
                            style={styles.receiptLinkBtn}
                          >
                            <FileText size={12} color={Colors.primary} />
                            <Text style={styles.receiptLinkText}>Receipt</Text>
                          </TouchableOpacity>
                        </>
                      ) : (
                        <Text style={styles.instDueTag}>{inst.status}</Text>
                      )}
                    </View>
                  </View>
                ))}

                {/* Gateway Payment Attempts (Failed / Pending / Refunded) */}
                {activePassbook.paymentAttempts.length > 0 && (
                  <View style={styles.attemptsWrap}>
                    <Text style={styles.attemptsTitle}>Payment Gateway Attempts Log</Text>
                    {activePassbook.paymentAttempts.map((att) => (
                      <View key={att.id} style={styles.attemptRow}>
                        <View style={{ flex: 1 }}>
                          <Text style={styles.attemptHeader}>
                            Inst #{att.installmentNumber} • {formatINR(att.amount)} •{' '}
                            <Text
                              style={{
                                color:
                                  att.status === 'FAILED'
                                    ? Colors.error
                                    : att.status === 'SUCCESSFUL'
                                      ? Colors.success
                                      : Colors.warning,
                              }}
                            >
                              {att.status}
                            </Text>
                          </Text>
                          <Text style={styles.attemptMeta}>
                            Order: {att.gatewayOrderId} • {formatShortDate(att.createdAt)}
                          </Text>
                          {att.failureReason && (
                            <Text style={styles.attemptReason}>{att.failureReason}</Text>
                          )}
                        </View>
                        {att.status === 'FAILED' && activePassbook.upcomingPayment && (
                          <TouchableOpacity
                            style={styles.retryAttemptBtn}
                            onPress={() =>
                              handleOpenRazorpayForInstallment(
                                activeScheme.id,
                                activePassbook.upcomingPayment!.installmentNumber
                              )
                            }
                          >
                            <Text style={styles.retryAttemptText}>Retry</Text>
                          </TouchableOpacity>
                        )}
                      </View>
                    ))}
                  </View>
                )}
              </View>

              {/* 5. DOWNLOAD COMPLETE STATEMENT (PDF) */}
              <View style={styles.dashCard}>
                <Text style={styles.dashEyebrow}>5. COMPLETE STATEMENT</Text>
                <Text style={styles.dashTitle}>Verified Backend PDF Statement</Text>
                <Text style={styles.sectionNote}>
                  Includes all installment dates, 22K gold rates, credited weights, gateway attempts, 80% benefit status, and generation timestamp.
                </Text>
                <TouchableOpacity
                  style={styles.pdfBtn}
                  onPress={handleDownloadStatementPdf}
                  disabled={downloadingPdf}
                >
                  {downloadingPdf ? (
                    <ActivityIndicator color="#FFF" />
                  ) : (
                    <>
                      <Download size={18} color="#FFF" />
                      <Text style={styles.pdfBtnText}>Download Complete Statement (PDF)</Text>
                    </>
                  )}
                </TouchableOpacity>
              </View>
            </>
          )}
        </View>
      )}

      {/* Pre-Enrollment / New SIP Form (Shown when unauthenticated, 0 schemes, or + Open New SIP toggled) */}
      {(!isAuthenticated || mySchemes.length === 0 || showNewSipForm) && (
        <View
          onLayout={(e) => {
            const y = e.nativeEvent.layout.y;
            setEnrollOffsetY(y);
            if (pendingScrollToFormRef.current) {
              pendingScrollToFormRef.current = false;
              scrollToEnrollForm(y);
            }
          }}
        >
          <GoldSipEnrollmentSection
            config={config}
            branches={branches}
            selectedBranchId={selectedBranchId}
            onSelectBranch={setSelectedBranchId}
            selectedAmount={selectedAmount}
            onSelectAmount={setSelectedAmount}
            termsAccepted={termsAccepted}
            onToggleTerms={() => setTermsAccepted((prev) => !prev)}
            enrolling={enrolling}
            isAuthenticated={isAuthenticated}
            onSubmitEnroll={handleEnrollAndPay}
            hasExistingSchemes={mySchemes.length > 0}
            onCloseForm={() => setShowNewSipForm(false)}
          />
        </View>
      )}

      {/* 6. SCHEME BENEFITS, ILLUSTRATIVE TABLE & INTERACTIVE CALCULATOR */}
      <View style={styles.sectionBlock}>
        <Text style={styles.sectionTitleCentered}>6. Scheme Benefits & How It Works</Text>
        <Text style={styles.sectionSubCentered}>Three simple steps towards your golden future.</Text>

        <View style={styles.stepsStack}>
          {SCHEME_STEPS.map((step, idx) => (
            <View key={step.number} style={styles.stepCard}>
              <View style={styles.stepIconBadge}>
                {idx === 0 && <Coins size={20} color={Colors.primary} />}
                {idx === 1 && <Calendar size={20} color={Colors.primary} />}
                {idx === 2 && <Sparkles size={20} color={Colors.goldDark} />}
              </View>
              <View style={styles.stepContent}>
                <Text style={styles.stepTitle}>
                  {step.number}. {step.title}
                </Text>
                <Text style={styles.stepDesc}>{step.description}</Text>
              </View>
            </View>
          ))}
        </View>
      </View>

      <View style={styles.benefitsHighlightBox}>
        <Text style={styles.benefitsHeading}>Why Choose Suvarna Samruddhi?</Text>
        <View style={styles.benefitsGrid}>
          {SCHEME_HIGHLIGHT_BENEFITS.map((b) => (
            <View key={b.label} style={styles.benefitTile}>
              <Text style={styles.benefitValue}>{b.value}</Text>
              <Text style={styles.benefitLabel}>{b.label}</Text>
            </View>
          ))}
        </View>
      </View>

      {/* Illustrative Table */}
      <View style={styles.sectionBlock}>
        <Text style={styles.sectionTitleCentered}>Illustrative Gold Accumulation Example</Text>
        <Text style={styles.sectionSubCentered}>
          Sample illustration based on ₹5,000 monthly savings for 10 months + 80% showroom-paid benefit.
        </Text>
        <Text style={styles.rateSourceDisclaimer}>
          <Text style={{ fontWeight: '700' }}>Note: </Text>
          The 22K Rate / 10 gm values are taken from{' '}
          <Text style={styles.rateSourceLink} onPress={() => Linking.openURL(AIB_HISTORY_URL)}>
            All India Bullion
          </Text>{' '}
          (India-wide historical data, monthly average). These figures are estimates for illustration only — there is
          no guarantee that you will receive the same return.
        </Text>

        <View style={styles.tableCard}>
          <View style={styles.tableHeaderRow}>
            <Text style={[styles.tableHeaderCell, { flex: 0.7 }]}>Month</Text>
            <Text style={[styles.tableHeaderCell, { flex: 1.1 }]}>Savings</Text>
            <Text style={[styles.tableHeaderCell, { flex: 1.2 }]}>22K / 10gm</Text>
            <Text style={[styles.tableHeaderCell, { flex: 1.1 }]}>22K Gold</Text>
          </View>

          {illustrativeRows.map((row, idx) => (
            <View key={row.month} style={[styles.tableRow, idx % 2 === 1 && styles.tableRowAlt]}>
              <View style={{ flex: 0.7, alignItems: 'center' }}>
                <Text style={[styles.tableCell, { fontWeight: '700' }]}>{row.month}</Text>
                {row.label ? <Text style={styles.tableMonthLabel}>{row.label}</Text> : null}
              </View>
              <Text style={[styles.tableCell, { flex: 1.1 }]}>{formatINR(row.monthlySavings)}</Text>
              {row.ratePer10Gm === null ? (
                <Text style={[styles.tableCell, styles.tableCellMuted, { flex: 1.2 }]}>
                  {accumulationLoading ? 'Loading…' : 'Rate unavailable'}
                </Text>
              ) : (
                <Text style={[styles.tableCell, { flex: 1.2 }]}>
                  {formatINR(row.ratePer10Gm)}
                  {row.status === 'partial' ? '*' : ''}
                </Text>
              )}
              <Text style={[styles.tableCell, { flex: 1.1, fontWeight: '700', color: Colors.primary }]}>
                {row.goldWeightGm === null ? '—' : `${row.goldWeightGm.toFixed(3)} gm`}
              </Text>
            </View>
          ))}

          <View style={styles.tableTotalRow}>
            <Text style={[styles.tableTotalCell, { flex: 1.8 }]}>
              Total Savings: {formatINR(ILLUSTRATIVE_MONTHLY_SAVINGS * ILLUSTRATIVE_TABLE_MONTHS)}
            </Text>
            <Text style={[styles.tableTotalCell, { flex: 2.3, textAlign: 'right' }]}>
              Total Gold:{' '}
              {illustrativeUnavailable === illustrativeRows.length
                ? accumulationLoading
                  ? '…'
                  : 'Rate unavailable'
                : `${illustrativeTotalGold.toFixed(3)} gm`}
              {illustrativeUnavailable > 0 && illustrativeUnavailable < illustrativeRows.length
                ? `\n(partial — ${illustrativeUnavailable} month${illustrativeUnavailable > 1 ? 's' : ''} without rate)`
                : ''}
            </Text>
          </View>
          <View style={styles.tableBonusRow}>
            <Text style={styles.tableBonusText}>80% Shop-Paid Benefit: ₹4,000</Text>
          </View>
        </View>
        <Text style={styles.rateSourceFootnote}>
          Source: All India Bullion — India-wide historical reference (24K/999 daily rates, 22K derived at 91.6%), not a
          Vadodara showroom rate.
          {illustrativeHasPartial ? ' * Current month: average of trading days published so far.' : ''}
          {illustrativeLastUpdated ? ` Last updated: ${illustrativeLastUpdated}.` : ''}
          {!accumulationLoading && !accumulationRates ? ' Rates could not be loaded right now; please try again later.' : ''}
        </Text>
      </View>

      {/* Interactive Calculator (clearly labeled Illustrative) */}
      <View
        style={styles.calculatorCard}
        onLayout={(e) => setCalculatorOffsetY(e.nativeEvent.layout.y)}
      >
        <View style={styles.cardHeader}>
          <Calculator size={20} color={Colors.primary} />
          <Text style={styles.cardTitle}>Interactive Benefit Calculator (Illustrative)</Text>
        </View>

        <Text style={styles.formLabel}>Sample Monthly Installment (₹)</Text>
        <View style={styles.inputWrapper}>
          <Text style={styles.rupeeSymbol}>₹</Text>
          <TextInput
            style={styles.customAmountInput}
            keyboardType="numeric"
            value={calcMonthlyText}
            onChangeText={setCalcMonthlyText}
            placeholder="5000"
            placeholderTextColor="#999"
          />
        </View>
        <Text style={styles.fieldHint}>Minimum ₹1,000, in multiples of ₹1,000.</Text>

        <Text style={[styles.formLabel, { marginTop: 12 }]}>Today&apos;s 22K Gold Rate (₹ per 10 grams)</Text>
        <View style={styles.inputWrapper}>
          <Text style={styles.rupeeSymbol}>₹</Text>
          <TextInput
            style={styles.customAmountInput}
            keyboardType="numeric"
            value={calcRateText}
            onChangeText={setCalcRateText}
            placeholder={String(DEFAULT_TODAY_RATE_PER_10GM)}
            placeholderTextColor="#999"
          />
        </View>
        <Text style={styles.fieldHint}>{liveRateSourceLabel}</Text>

        <View style={styles.trendStatusBox}>
          <TrendingUp size={15} color={Colors.primary} style={{ marginTop: 2 }} />
          <Text style={styles.trendStatusText}>
            Historical 22K trend changed by {calcResult.historicalGrowthPct.toFixed(2)}% across 11 observations ({calcResult.monthlyGrowthPct.toFixed(2)}%/mo compounded). Informational illustration only.
          </Text>
        </View>

        <View style={[styles.resultBox, { marginTop: 14 }]}>
          <Text style={styles.resultTitle}>Illustrative Scheme Projection</Text>
          {!calcResult.isValid ? (
            <Text style={styles.invalidCalcText}>
              Enter an installment ≥ ₹1,000 in multiples of ₹1,000 and a positive 22K rate.
            </Text>
          ) : (
            <>
              <View style={styles.resultRow}>
                <Text style={styles.resultLabel}>Total Amount Invested</Text>
                <Text style={styles.resultVal}>{formatINR(calcResult.totalPaid)}</Text>
              </View>
              <View style={styles.resultRow}>
                <Text style={styles.resultLabel}>Gold Accumulated (10 Payments)</Text>
                <Text style={styles.resultVal}>{calcResult.totalGoldWeightGm.toFixed(3)} gm</Text>
              </View>
              <View style={styles.resultRow}>
                <Text style={styles.resultLabel}>Gold Value at Entered Rate</Text>
                <Text style={styles.resultVal}>{formatINR(calcResult.maturityGoldValue)}</Text>
              </View>
              <View style={styles.resultRow}>
                <Text style={[styles.resultLabel, styles.gainText]}>80% Shop-Paid Benefit</Text>
                <Text style={[styles.resultVal, styles.gainText]}>{formatINR(calcResult.additionalBenefit)}</Text>
              </View>
              <View style={[styles.resultRow, styles.resultRowTotal]}>
                <Text style={styles.totalLabel}>Total Estimated Value</Text>
                <Text style={styles.totalVal}>{formatINR(calcResult.totalMaturityValue)}</Text>
              </View>
            </>
          )}
        </View>
      </View>

      {/* Timeline */}
      <View style={styles.sectionBlock}>
        <Text style={styles.sectionTitleCentered}>Understand Your Golden Growth</Text>
        <View style={styles.timelineGrid}>
          {SCHEME_TIMELINE_EXAMPLE.map((item) => (
            <View key={item.label} style={styles.timelineTile}>
              <Text style={styles.timelineValue}>{item.value}</Text>
              <Text style={styles.timelineLabel}>{item.label}</Text>
            </View>
          ))}
        </View>
      </View>

      {/* FAQs */}
      <View style={styles.sectionBlock}>
        <View style={[styles.cardHeader, { justifyContent: 'center' }]}>
          <HelpCircle size={20} color={Colors.primary} />
          <Text style={styles.sectionTitleCentered}>Frequently Asked Questions</Text>
        </View>
        <View style={styles.faqCard}>
          {SCHEME_FAQS.map((faq, idx) => {
            const isOpen = openFaqIndex === idx;
            return (
              <TouchableOpacity
                key={faq.question}
                style={[styles.faqItem, idx === SCHEME_FAQS.length - 1 && { borderBottomWidth: 0 }]}
                onPress={() => setOpenFaqIndex(isOpen ? null : idx)}
                activeOpacity={0.8}
              >
                <View style={styles.faqHeader}>
                  <Text style={styles.faqQuestion}>{faq.question}</Text>
                  {isOpen ? (
                    <ChevronUp size={18} color={Colors.primary} />
                  ) : (
                    <ChevronDown size={18} color={Colors.primary} />
                  )}
                </View>
                {isOpen && <Text style={styles.faqAnswer}>{faq.answer}</Text>}
              </TouchableOpacity>
            );
          })}
        </View>
      </View>

      {/* 7. CUSTOMER SUPPORT */}
      <View style={styles.contactCard}>
        <Text style={styles.dashEyebrow}>7. CUSTOMER SUPPORT</Text>
        <Text style={styles.contactTitle}>Need Help with Your Gold SIP?</Text>
        <Text style={styles.contactSub}>
          Speak directly with Sara Gandevikar Jewellers advisors for scheme support or redemption guidance.
        </Text>
        <View style={styles.contactButtonsRow}>
          {CONTACT_NUMBERS.map((phone) => (
            <TouchableOpacity
              key={phone}
              style={styles.contactPhoneBtn}
              onPress={() => Linking.openURL(`tel:${phone}`)}
              activeOpacity={0.85}
            >
              <Phone size={16} color="#FFF" />
              <Text style={styles.contactPhoneText}>{phone}</Text>
            </TouchableOpacity>
          ))}
        </View>
      </View>

      {/* 8. CANCEL / STOP SCHEME */}
      {isAuthenticated &&
        activeScheme &&
        (activeScheme.status === 'ACTIVE' || activeScheme.status === 'PAYMENT_PENDING') && (
          <View style={styles.cancelSectionCard}>
            <Text style={styles.dashEyebrow}>8. SCHEME MANAGEMENT</Text>
            <Text style={styles.cancelTitle}>Discontinue Gold SIP ({activeScheme.schemeNumber})</Text>
            <Text style={styles.cancelDesc}>
              You may request scheme cancellation at any time. Subject to Admin approval, you receive a full principal refund with zero deductions (forfeiting gold weight and the 80% benefit).
            </Text>
            <TouchableOpacity
              style={styles.cancelMySchemeBtn}
              onPress={() => setShowCancelModal(true)}
            >
              <XCircle size={16} color={Colors.error} />
              <Text style={styles.cancelMySchemeBtnText}>Cancel My Scheme</Text>
            </TouchableOpacity>
          </View>
        )}

      {/* Disclaimer */}
      <Text style={styles.disclaimerText}>
        *Illustrative tables and calculators are estimates only. Actual scheme accounting uses the verified 22K gold rate per 10 grams applied on each successful payment date. The 80% showroom-paid benefit applies after completing all 10 installments and is credited in the 11th month.
      </Text>

      {/* Modals */}
      <RazorpayCheckoutModal
        visible={!!activeOrder}
        order={activeOrder}
        selectedMode={selectedPayMode}
        onSelectMode={setSelectedPayMode}
        processing={processingPayment}
        onClose={() => {
          setActiveOrder(null);
          setActivePaySchemeId(null);
        }}
        onConfirmSuccess={handleVerifyRazorpaySuccess}
        onSimulateFailure={handleSimulateRazorpayFailure}
      />

      {activeScheme && (
        <CancelSchemeModal
          visible={showCancelModal}
          schemeNumber={activeScheme.schemeNumber}
          totalAmountPaid={activeScheme.totalAmountPaid}
          acknowledged={cancelAck}
          onToggleAck={() => setCancelAck((p) => !p)}
          reason={cancelReason}
          onChangeReason={setCancelReason}
          submitting={submittingCancel}
          onClose={() => setShowCancelModal(false)}
          onConfirmCancel={handleConfirmCancellation}
        />
      )}

      {activeScheme && (
        <InstallmentReceiptModal
          visible={!!selectedReceiptInst}
          schemeNumber={activeScheme.schemeNumber}
          installment={selectedReceiptInst}
          onClose={() => setSelectedReceiptInst(null)}
        />
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: Colors.background,
  },
  container: {
    padding: 16,
    paddingBottom: 44,
  },
  bannerCard: {
    width: '100%',
    borderRadius: 16,
    overflow: 'hidden',
    backgroundColor: '#0A0A0A',
    marginBottom: 16,
  },
  bannerImage: {
    width: '100%',
  },
  heroCard: {
    backgroundColor: '#FFF',
    borderRadius: 16,
    padding: 20,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: Colors.border,
    borderBottomWidth: 3,
    borderBottomColor: Colors.gold,
    marginBottom: 18,
  },
  heroBrand: {
    color: Colors.primary,
    fontSize: 12,
    fontWeight: '800',
    letterSpacing: 2.2,
    marginBottom: 6,
  },
  heroTitle: {
    fontFamily: FontFamily.bold,
    fontSize: 20,
    fontWeight: '700',
    color: Colors.primary,
    textAlign: 'center',
    marginBottom: 8,
  },
  heroTitleGold: {
    color: Colors.gold,
  },
  heroSubtitle: {
    fontFamily: FontFamily.regular,
    fontSize: 14,
    color: Colors.textSecondary,
    textAlign: 'center',
    lineHeight: 20,
    marginBottom: 16,
  },
  heroButtonsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    gap: 10,
  },
  heroCtaBtn: {
    backgroundColor: Colors.primary,
    paddingHorizontal: 16,
    paddingVertical: 11,
    borderRadius: 24,
  },
  heroCtaBtnText: {
    color: '#FFF',
    fontSize: 12,
    fontWeight: '700',
  },
  heroEnrollBtn: {
    backgroundColor: Colors.gold,
    paddingHorizontal: 16,
    paddingVertical: 11,
    borderRadius: 24,
  },
  heroEnrollBtnText: {
    color: '#FFF',
    fontSize: 12,
    fontWeight: '700',
  },
  errorBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FEF2F2',
    borderColor: '#FECACA',
    borderWidth: 1,
    borderRadius: 12,
    padding: 12,
    marginBottom: 16,
    gap: 8,
  },
  errorBannerText: {
    flex: 1,
    fontSize: 12,
    color: '#991B1B',
  },
  retryPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: Colors.error,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
  },
  retryPillText: {
    color: '#FFF',
    fontSize: 11,
    fontWeight: '700',
  },
  loadingBox: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 16,
  },
  loadingText: {
    fontSize: 12,
    color: Colors.textSecondary,
  },
  dashboardWrap: {
    marginBottom: 12,
  },
  sipSwitcherHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 10,
  },
  sectionHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  sectionHeaderTitle: {
    fontSize: 16,
    fontWeight: '800',
    color: Colors.text,
  },
  addSipBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 16,
    backgroundColor: Colors.primaryMuted,
  },
  addSipBtnText: {
    fontSize: 12,
    fontWeight: '700',
    color: Colors.primary,
  },
  sipTabsScroll: {
    marginBottom: 14,
  },
  sipTabChip: {
    backgroundColor: '#FFF',
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 9,
    marginRight: 10,
  },
  sipTabChipActive: {
    backgroundColor: Colors.primary,
    borderColor: Colors.primary,
  },
  sipTabNumber: {
    fontSize: 12,
    fontWeight: '800',
    color: Colors.primary,
  },
  sipTabTextActive: {
    color: '#FFF',
  },
  sipTabSub: {
    fontSize: 11,
    color: Colors.textSecondary,
    marginTop: 2,
  },
  sipTabSubActive: {
    color: Colors.goldLight,
  },
  dashCard: {
    backgroundColor: '#FFF',
    borderRadius: 16,
    padding: 16,
    borderWidth: 1,
    borderColor: Colors.border,
    marginBottom: 14,
  },
  dashEyebrow: {
    fontSize: 10,
    fontWeight: '800',
    color: Colors.gold,
    letterSpacing: 1.2,
    marginBottom: 4,
  },
  dashHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    gap: 8,
    marginBottom: 12,
  },
  dashTitle: {
    fontSize: 16,
    fontWeight: '800',
    color: Colors.primary,
  },
  dashSchemeId: {
    fontSize: 12,
    color: Colors.textSecondary,
    marginTop: 2,
  },
  statusBadge: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 12,
  },
  statusBadgeText: {
    fontSize: 11,
    fontWeight: '800',
  },
  progressSection: {
    marginBottom: 12,
  },
  progressLabelsRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 5,
  },
  progressLabel: {
    fontSize: 12,
    fontWeight: '700',
    color: Colors.text,
  },
  progressPct: {
    fontSize: 12,
    fontWeight: '800',
    color: Colors.primary,
  },
  progressTrack: {
    height: 8,
    borderRadius: 4,
    backgroundColor: Colors.surfaceSecondary,
    overflow: 'hidden',
  },
  progressFill: {
    height: '100%',
    backgroundColor: Colors.primary,
    borderRadius: 4,
  },
  lockRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: Colors.surfaceSecondary,
    padding: 10,
    borderRadius: 10,
    marginBottom: 12,
    gap: 8,
  },
  lockLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    flex: 1,
  },
  lockText: {
    fontSize: 12,
    color: Colors.text,
    flex: 1,
  },
  bold: {
    fontWeight: '800',
  },
  changeAmountLink: {
    fontSize: 12,
    fontWeight: '800',
    color: Colors.primary,
  },
  preLockPicker: {
    backgroundColor: '#FFF8E9',
    padding: 10,
    borderRadius: 10,
    marginBottom: 12,
  },
  preLockHint: {
    fontSize: 11,
    color: Colors.textSecondary,
    marginBottom: 8,
  },
  preLockGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  miniChip: {
    paddingHorizontal: 8,
    paddingVertical: 6,
    borderRadius: 6,
    backgroundColor: '#FFF',
    borderWidth: 1,
    borderColor: Colors.border,
  },
  miniChipActive: {
    backgroundColor: Colors.primary,
    borderColor: Colors.primary,
  },
  miniChipText: {
    fontSize: 11,
    fontWeight: '700',
    color: Colors.text,
  },
  miniChipTextActive: {
    color: '#FFF',
  },
  metricsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    gap: 8,
  },
  metricBox: {
    width: '48%',
    backgroundColor: Colors.surfaceSecondary,
    padding: 10,
    borderRadius: 10,
  },
  metricLbl: {
    fontSize: 11,
    color: Colors.textSecondary,
  },
  metricVal: {
    fontSize: 14,
    fontWeight: '800',
    color: Colors.text,
    marginTop: 2,
  },
  warningCard: {
    backgroundColor: '#FEF2F2',
    borderRadius: 10,
    padding: 12,
    borderWidth: 1,
    borderColor: '#FECACA',
    marginTop: 8,
  },
  warningCardTitle: {
    fontSize: 13,
    fontWeight: '800',
    color: '#991B1B',
    marginBottom: 4,
  },
  warningCardBody: {
    fontSize: 12,
    color: '#7F1D1D',
    lineHeight: 18,
  },
  ledgerBox: {
    backgroundColor: Colors.surfaceSecondary,
    borderRadius: 12,
    padding: 12,
    marginTop: 8,
    borderWidth: 1,
    borderColor: Colors.goldBorder,
  },
  ledgerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: 7,
    borderBottomWidth: 1,
    borderBottomColor: Colors.borderLight,
    gap: 8,
  },
  ledgerLbl: {
    flex: 1,
    fontSize: 12,
    color: Colors.textSecondary,
  },
  ledgerVal: {
    fontSize: 12,
    fontWeight: '700',
    color: Colors.text,
    textAlign: 'right',
  },
  ledgerTotalLbl: {
    flex: 1,
    fontSize: 13,
    fontWeight: '800',
    color: Colors.primary,
  },
  ledgerTotalVal: {
    fontSize: 15,
    fontWeight: '800',
    color: Colors.primary,
  },
  upcomingHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
    gap: 8,
  },
  upcomingTitle: {
    fontSize: 15,
    fontWeight: '800',
    color: Colors.primary,
  },
  upcomingSub: {
    fontSize: 12,
    color: Colors.textSecondary,
    marginTop: 2,
  },
  upcomingGrace: {
    fontSize: 11,
    color: Colors.warning,
    fontWeight: '600',
    marginTop: 2,
  },
  upcomingAmount: {
    fontSize: 20,
    fontWeight: '800',
    color: Colors.primary,
  },
  reminderBanner: {
    flexDirection: 'row',
    gap: 8,
    backgroundColor: '#FEF3C7',
    borderRadius: 10,
    padding: 10,
    marginBottom: 12,
  },
  reminderText: {
    flex: 1,
    fontSize: 11,
    color: '#92400E',
    lineHeight: 16,
    fontWeight: '600',
  },
  payNowBtn: {
    backgroundColor: Colors.primary,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 13,
    borderRadius: 10,
  },
  payNowBtnText: {
    color: '#FFF',
    fontSize: 14,
    fontWeight: '700',
  },
  completedCard: {
    backgroundColor: Colors.primaryDark,
    borderRadius: 14,
    padding: 16,
    marginBottom: 14,
  },
  completedTitle: {
    fontSize: 16,
    fontWeight: '800',
    color: Colors.goldLight,
    marginBottom: 6,
  },
  completedBody: {
    fontSize: 12,
    color: '#F3EDF7',
    lineHeight: 18,
  },
  instRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: Colors.borderLight,
  },
  instLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    flex: 1,
  },
  instBadge: {
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: '#F3F4F6',
    alignItems: 'center',
    justifyContent: 'center',
  },
  instBadgePaid: {
    backgroundColor: '#DCFCE7',
  },
  instBadgeCancelled: {
    backgroundColor: '#FEE2E2',
  },
  instBadgeText: {
    fontSize: 11,
    fontWeight: '800',
    color: '#6B7280',
  },
  instAmt: {
    fontSize: 13,
    fontWeight: '700',
    color: Colors.text,
  },
  instMeta: {
    fontSize: 11,
    color: Colors.textSecondary,
  },
  instPendingTxt: {
    fontSize: 11,
    color: Colors.warning,
    fontWeight: '600',
  },
  instRight: {
    alignItems: 'flex-end',
  },
  instWeight: {
    fontSize: 12,
    fontWeight: '800',
    color: Colors.gold,
  },
  receiptLinkBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    marginTop: 3,
  },
  receiptLinkText: {
    fontSize: 11,
    fontWeight: '700',
    color: Colors.primary,
  },
  instDueTag: {
    fontSize: 10,
    fontWeight: '700',
    color: Colors.textMuted,
  },
  attemptsWrap: {
    marginTop: 14,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: Colors.border,
  },
  attemptsTitle: {
    fontSize: 13,
    fontWeight: '800',
    color: Colors.text,
    marginBottom: 8,
  },
  attemptRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Colors.surfaceSecondary,
    borderRadius: 10,
    padding: 10,
    marginBottom: 8,
    gap: 8,
  },
  attemptHeader: {
    fontSize: 12,
    fontWeight: '700',
    color: Colors.text,
  },
  attemptMeta: {
    fontSize: 10,
    color: Colors.textSecondary,
    marginTop: 2,
  },
  attemptReason: {
    fontSize: 11,
    color: Colors.error,
    marginTop: 2,
  },
  retryAttemptBtn: {
    backgroundColor: Colors.primary,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 6,
  },
  retryAttemptText: {
    color: '#FFF',
    fontSize: 11,
    fontWeight: '700',
  },
  sectionNote: {
    fontSize: 12,
    color: Colors.textSecondary,
    lineHeight: 17,
    marginTop: 4,
    marginBottom: 12,
  },
  pdfBtn: {
    backgroundColor: Colors.gold,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 13,
    borderRadius: 10,
  },
  pdfBtnText: {
    color: '#FFF',
    fontSize: 14,
    fontWeight: '700',
  },
  sectionBlock: {
    marginBottom: 22,
  },
  sectionTitleCentered: {
    fontSize: 18,
    fontWeight: '800',
    color: Colors.primary,
    textAlign: 'center',
    marginBottom: 4,
  },
  sectionSubCentered: {
    fontSize: 13,
    color: Colors.textSecondary,
    textAlign: 'center',
    lineHeight: 18,
    marginBottom: 14,
  },
  stepsStack: {
    gap: 10,
  },
  stepCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFF',
    borderRadius: 14,
    padding: 14,
    borderWidth: 1,
    borderColor: Colors.border,
    gap: 12,
  },
  stepIconBadge: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: Colors.primaryMuted,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepContent: {
    flex: 1,
  },
  stepTitle: {
    fontSize: 14,
    fontWeight: '800',
    color: Colors.primary,
    marginBottom: 2,
  },
  stepDesc: {
    fontSize: 12,
    color: Colors.textSecondary,
    lineHeight: 17,
  },
  benefitsHighlightBox: {
    backgroundColor: Colors.surfaceSecondary,
    borderRadius: 16,
    padding: 16,
    borderWidth: 1,
    borderColor: Colors.goldBorder,
    marginBottom: 22,
  },
  benefitsHeading: {
    fontSize: 17,
    fontWeight: '800',
    color: Colors.primary,
    textAlign: 'center',
    marginBottom: 14,
  },
  benefitsGrid: {
    gap: 10,
  },
  benefitTile: {
    backgroundColor: '#FFF',
    borderRadius: 12,
    padding: 14,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: Colors.borderLight,
  },
  benefitValue: {
    fontFamily: FontFamily.bold,
    fontSize: 20,
    fontWeight: '700',
    color: Colors.primary,
  },
  benefitLabel: {
    fontFamily: FontFamily.regular,
    fontSize: 14,
    color: Colors.textSecondary,
    marginTop: 2,
    textAlign: 'center',
  },
  tableCard: {
    backgroundColor: '#FFF',
    borderRadius: 14,
    padding: 12,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  tableHeaderRow: {
    flexDirection: 'row',
    backgroundColor: Colors.primary,
    borderRadius: 8,
    paddingVertical: 10,
    paddingHorizontal: 8,
  },
  tableHeaderCell: {
    color: '#FFF',
    fontSize: 11,
    fontWeight: '700',
    textAlign: 'center',
  },
  tableRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 8,
    paddingHorizontal: 8,
    borderBottomWidth: 1,
    borderBottomColor: Colors.borderLight,
  },
  tableRowAlt: {
    backgroundColor: Colors.surfaceSecondary,
  },
  tableCell: {
    fontSize: 12,
    color: Colors.text,
    textAlign: 'center',
  },
  tableCellMuted: {
    fontSize: 10.5,
    color: Colors.textSecondary,
  },
  tableMonthLabel: {
    fontSize: 9.5,
    color: Colors.textSecondary,
    marginTop: 1,
  },
  rateSourceDisclaimer: {
    fontSize: 11,
    lineHeight: 16,
    color: Colors.textSecondary,
    marginBottom: 10,
    paddingHorizontal: 2,
  },
  rateSourceLink: {
    color: Colors.primary,
    textDecorationLine: 'underline',
    fontWeight: '600',
  },
  rateSourceFootnote: {
    fontSize: 10.5,
    lineHeight: 15,
    color: Colors.textSecondary,
    marginTop: 8,
    paddingHorizontal: 2,
  },
  tableTotalRow: {
    flexDirection: 'row',
    paddingVertical: 10,
    paddingHorizontal: 8,
    backgroundColor: Colors.primaryMuted,
    marginTop: 4,
    borderRadius: 6,
  },
  tableTotalCell: {
    fontSize: 12,
    fontWeight: '800',
    color: Colors.primary,
  },
  tableBonusRow: {
    paddingVertical: 8,
    paddingHorizontal: 8,
    backgroundColor: '#ECFDF5',
    borderRadius: 6,
    marginTop: 4,
    alignItems: 'center',
  },
  tableBonusText: {
    fontSize: 12,
    fontWeight: '800',
    color: Colors.success,
  },
  calculatorCard: {
    backgroundColor: '#FFF',
    borderRadius: 16,
    padding: 16,
    borderWidth: 1,
    borderColor: Colors.primaryBorder,
    marginBottom: 20,
  },
  cardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 14,
  },
  cardTitle: {
    fontSize: 16,
    fontWeight: '800',
    color: Colors.primary,
  },
  formLabel: {
    fontSize: 13,
    fontWeight: '700',
    color: Colors.text,
    marginBottom: 8,
  },
  inputWrapper: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: Colors.gold,
    borderRadius: 8,
    paddingHorizontal: 10,
    backgroundColor: '#FFF',
  },
  rupeeSymbol: {
    fontSize: 16,
    fontWeight: '700',
    color: Colors.text,
    marginRight: 4,
  },
  customAmountInput: {
    flex: 1,
    height: 40,
    fontSize: 15,
    fontWeight: '700',
    color: Colors.text,
  },
  fieldHint: {
    fontSize: 11,
    color: Colors.textSecondary,
    marginTop: 4,
  },
  trendStatusBox: {
    flexDirection: 'row',
    backgroundColor: Colors.primaryMuted,
    borderRadius: 8,
    padding: 10,
    marginTop: 14,
    gap: 8,
  },
  trendStatusText: {
    flex: 1,
    fontSize: 11,
    color: Colors.text,
    lineHeight: 16,
  },
  resultBox: {
    backgroundColor: Colors.surfaceSecondary,
    borderRadius: 12,
    padding: 14,
    borderWidth: 1,
    borderColor: Colors.goldBorder,
  },
  resultTitle: {
    fontSize: 14,
    fontWeight: '800',
    color: Colors.primary,
    marginBottom: 8,
  },
  resultRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 7,
    borderBottomWidth: 1,
    borderBottomColor: Colors.borderLight,
    gap: 10,
  },
  resultLabel: {
    flex: 1,
    fontSize: 12,
    color: Colors.textSecondary,
  },
  resultVal: {
    fontSize: 12,
    fontWeight: '700',
    color: Colors.text,
    textAlign: 'right',
  },
  gainText: {
    color: Colors.success,
    fontWeight: '700',
  },
  resultRowTotal: {
    borderBottomWidth: 0,
    paddingTop: 10,
  },
  totalLabel: {
    flex: 1,
    fontSize: 13,
    fontWeight: '800',
    color: Colors.primary,
  },
  totalVal: {
    fontSize: 15,
    fontWeight: '800',
    color: Colors.primary,
  },
  invalidCalcText: {
    fontSize: 12,
    color: Colors.error,
    fontWeight: '600',
  },
  timelineGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    gap: 10,
  },
  timelineTile: {
    width: '48%',
    backgroundColor: '#FFF',
    borderRadius: 12,
    padding: 14,
    borderWidth: 1,
    borderColor: Colors.border,
    alignItems: 'center',
  },
  timelineValue: {
    fontSize: 18,
    fontWeight: '800',
    color: Colors.primary,
  },
  timelineLabel: {
    fontSize: 12,
    color: Colors.textSecondary,
    textAlign: 'center',
    marginTop: 4,
  },
  faqCard: {
    backgroundColor: '#FFF',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: Colors.border,
    overflow: 'hidden',
  },
  faqItem: {
    padding: 14,
    borderBottomWidth: 1,
    borderBottomColor: Colors.borderLight,
  },
  faqHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 10,
  },
  faqQuestion: {
    flex: 1,
    fontSize: 13,
    fontWeight: '700',
    color: Colors.primary,
  },
  faqAnswer: {
    fontSize: 12,
    color: Colors.textSecondary,
    lineHeight: 18,
    marginTop: 8,
  },
  contactCard: {
    backgroundColor: Colors.surfaceSecondary,
    borderRadius: 16,
    padding: 20,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: Colors.goldBorder,
    marginBottom: 16,
  },
  contactTitle: {
    fontSize: 18,
    fontWeight: '800',
    color: Colors.primary,
    textAlign: 'center',
    marginBottom: 6,
  },
  contactSub: {
    fontSize: 13,
    color: Colors.textSecondary,
    textAlign: 'center',
    marginBottom: 14,
    lineHeight: 18,
  },
  contactButtonsRow: {
    flexDirection: 'row',
    gap: 10,
    flexWrap: 'wrap',
    justifyContent: 'center',
  },
  contactPhoneBtn: {
    backgroundColor: Colors.primary,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 10,
    gap: 6,
  },
  contactPhoneText: {
    color: '#FFF',
    fontSize: 14,
    fontWeight: '700',
  },
  cancelSectionCard: {
    backgroundColor: '#FFF',
    borderRadius: 16,
    padding: 16,
    borderWidth: 1,
    borderColor: '#FECACA',
    marginBottom: 18,
  },
  cancelTitle: {
    fontSize: 15,
    fontWeight: '800',
    color: Colors.error,
    marginBottom: 4,
  },
  cancelDesc: {
    fontSize: 12,
    color: Colors.textSecondary,
    lineHeight: 17,
    marginBottom: 12,
  },
  cancelMySchemeBtn: {
    borderWidth: 1,
    borderColor: Colors.error,
    borderRadius: 10,
    paddingVertical: 11,
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 6,
  },
  cancelMySchemeBtnText: {
    color: Colors.error,
    fontSize: 13,
    fontWeight: '700',
  },
  disclaimerText: {
    fontSize: 11,
    color: Colors.textMuted,
    textAlign: 'center',
    lineHeight: 16,
    paddingHorizontal: 6,
  },
});
